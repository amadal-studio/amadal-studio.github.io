'use strict';
// Project media: import, references that survive a restart, relinking, waveforms, thumbnails and proxies.
// Original files are never changed or uploaded. Where the browser allows it, only a reference to the file is kept.
const COPY_LIMIT=300*2**20,mediaKey=f=>f.name+'|'+f.size;
const libs=new Map();
function loadLib(name,global){
 if(window[global])return Promise.resolve(window[global]);
 if(!libs.has(name))libs.set(name,new Promise((ok,fail)=>{
  let s=document.createElement('script');s.src='lib/'+name;
  s.onload=()=>ok(window[global]);s.onerror=()=>{libs.delete(name);fail(Error('A part of the app is not available offline yet. Connect once and reload.'))};
  document.head.append(s)
 }));
 return libs.get(name)
}
const mediaLib=()=>loadLib('mediabunny-1.66.8.min.js','Mediabunny');
async function openMedia(blob){let M=await mediaLib();return new M.Input({formats:M.ALL_FORMATS,source:new M.BlobSource(blob)})}

async function loadAsset(f){
 let k=f.type.split('/')[0],key=mediaKey(f);
 if(assets.has(key))return assets.get(key);
 let url=URL.createObjectURL(f),el=document.createElement(k==='image'?'img':k);
 try{
  await new Promise((res,rej)=>{el.onerror=rej;el[k==='image'?'onload':'onloadedmetadata']=res;el.preload='metadata';el.src=url});
  let len=k==='image'?5:el.duration;if(!Number.isFinite(len)||len<=0)throw Error();
  let sound=k==='video'?await hasSound(f,el):k==='audio';
  // Two imports of one file can overlap; the first one to finish wins.
  if(assets.has(key)){URL.revokeObjectURL(url);return assets.get(key)}
  let a={key,url,el,len,sound,kind:k,name:f.name,file:f,strip:null};assets.set(key,a);return a
 }catch(e){URL.revokeObjectURL(url);throw e}
}
function listMedia(a){
 let old=P.media.find(m=>m.key===a.key),item={...(old?.in!=null?{in:old.in}:{}),...(old?.out!=null?{out:old.out}:{}),key:a.key,name:a.name,kind:a.kind,len:a.len,sound:a.sound},i=P.media.findIndex(m=>m.key===a.key);
 if(i<0)P.media.push(item);else P.media[i]=item
}
async function ingest(files,only=false,handles=[]){
 let failed=[];
 for(let [i,f] of files.entries()){
  if(!['image','audio','video'].includes(f.type.split('/')[0])){failed.push(f.name);continue}
  try{
   let a=await loadAsset(f);
   if(only){
    // The same name with a different size is a new version of a missing file: point its clips here.
    let old=missingKeys().find(k=>k!==a.key&&k.slice(0,k.lastIndexOf('|'))===a.name);
    if(old&&!P.media.some(m=>m.key===a.key))repoint(old,a);
    relinkOffline(f,a.key,a.kind,a.len)
   }
   listMedia(a);await keepReference(a,handles[i])
  }catch{failed.push(f.name)}
 }
 persist();if(only)refresh();
 renderBin();showLibrary('projectBin');missing();draw();
 if(failed.length)say('Unsupported: '+failed.join(', '))
}
function repoint(old,a){
 for(let page of [P,...P.tabs])for(let c of page.clips)if(c.file===old){c.file=a.key;if(a.kind!=='image'){c.limit=a.len;c.offset=Math.min(c.offset,Math.max(0,a.len-tick()))}}
 P.media=P.media.filter(m=>m.key!==old)
}
// Remember how to find this file again. A file handle costs nothing; without one, small files are copied to this device.
async function keepReference(a,handle){
 try{
  let old=await dbGet('media',a.key);
  if(!handle&&old){a.kept=old.handle?'link':'copy';return}
  if(handle){await dbPut('media',{key:a.key,name:a.name,type:a.file.type,handle});a.kept='link';return}
  let {quota=0,usage=0}=await navigator.storage?.estimate?.()||{};
  if(a.file.size>COPY_LIMIT||a.file.size>(quota-usage)*.5){a.kept='session';return}
  await dbPut('media',{key:a.key,name:a.name,type:a.file.type,blob:a.file});a.kept='copy'
 }catch{a.kept='session'}
}
const usedKeys=()=>[...new Set([P,...(P.tabs||[])].flatMap(p=>p.clips).filter(c=>c.file&&!c.offline).map(c=>c.file))];
const missingKeys=()=>[...new Set([...P.media.map(m=>m.key),...usedKeys()])].filter(k=>!assets.has(k));
let locked=[];
// Reopen the project's files. ask is true only inside a click, because the browser may show a permission prompt.
async function restoreMedia(ask=false){
 let page=P;locked=[];
 for(let key of missingKeys()){
  try{
   let r=await dbGet('media',key),file=r?.blob;
   if(r?.handle){
    let state=await r.handle.queryPermission({mode:'read'});
    if(state!=='granted'&&ask)state=await r.handle.requestPermission({mode:'read'});
    if(state!=='granted'){locked.push(key);continue}
    file=await r.handle.getFile();if(mediaKey(file)!==key)continue
   }
   if(!file)continue;
   if(!file.name||mediaKey(file)!==key)file=new File([file],r.name,{type:r.type});
   let a=await loadAsset(file);a.kept=r.handle?'link':'copy';
   if(P===page)listMedia(a)
  }catch{}
 }
 if(P.pid===page.pid){renderBin();missing();timeline();draw()}
}
$('reconnect').onclick=()=>restoreMedia(true);

// then() receives the chosen files instead of the media bin.
let pickThen=null;
async function pickMedia(only,then=null){
 mode=only;pickThen=then;const take=then||((files,handles)=>ingest(files,only,handles));
 if(!window.showOpenFilePicker)return $('files').click();
 try{
  let handles=await showOpenFilePicker({multiple:true,types:[{description:'Media',accept:{'video/*':['.mp4','.mov','.m4v','.webm','.mkv'],'audio/*':['.mp3','.wav','.m4a','.aac','.ogg','.flac'],'image/*':['.png','.jpg','.jpeg','.webp','.gif','.svg','.avif']}}]});
  var picked=[await Promise.all(handles.map(h=>h.getFile())),handles]
 }catch(e){if(e.name==='AbortError')return;return $('files').click()}
 await take(...picked)
}
$('drop').onclick=()=>pickMedia(false);$('relink').onclick=()=>pickMedia(true);
$('files').onchange=e=>{let files=[...e.target.files],then=pickThen;pickThen=null;e.target.value='';if(then)then(files,[]);else ingest(files,mode)};
async function dropFiles(data){
 let files=[...data.files],jobs=[...data.items].filter(i=>i.kind==='file').map(i=>i.getAsFileSystemHandle?.().catch(()=>null));
 let handles=await Promise.all(jobs),byName=new Map(handles.filter(h=>h?.kind==='file').map(h=>[h.name,h]));
 let project=files.find(f=>/\.amadal$/i.test(f.name));
 if(project)return openFile(project,byName.get(project.name));
 ingest(files,false,files.map(f=>byName.get(f.name)))
}

function renderBin(){
 $('assets').innerHTML='';
 for(let m of P.media)addMediaRow(m.key,assets.get(m.key)||m,!assets.has(m.key));
 $('layAll').hidden=!P.media.some(m=>assets.has(m.key));
 $('reconnect').hidden=!locked.length;$('reconnect').textContent='Reconnect '+locked.length+(locked.length>1?' files':' file')
}
function addMediaRow(key,a,gone){
 let row=document.createElement('div');row.className='sourceRow'+(gone?' missing':'');row.draggable=!gone;
 let video=a.kind==='video',both=video&&a.sound!==false,big=video&&!gone&&(a.el.videoWidth>1920||a.file.size>150*2**20);
 row.innerHTML='<div class="sourceInfo">'+(a.kind==='image'&&!gone?'<img draggable="false" src="'+a.url+'">':'')+'<span dir="auto">'+esc(a.name)+'</span></div><small>'+fmt(a.len)+' · '+(video?(a.sound===null?'Audio unknown':both?'Video + audio':'Video only'):esc(a.kind))+(gone?(locked.includes(key)?' · needs permission':' · file missing'):a.kept==='session'?' · relink after restart':'')+(a.proxy?' · proxy':'')+'</small>'+
 (gone?'':'<div class="sourceActions"><button data-part="both" title="Insert at playhead">'+(both?'＋ V + A':'＋ Add')+'</button>'+(both?'<button data-part="video" title="Insert picture only">Video</button><button data-part="audio" title="Insert sound only">Audio</button>':'')+(big&&!a.proxy?'<button data-proxy=1 title="Make a small copy for smoother preview. Export uses the original.">Proxy</button>':'')+'</div>');
 row.title=a.name+(gone?' · Use Relink files to find it':a.kind==='image'?' · Drag to timeline':' · Drag to timeline, or double-click to choose a part');
 row.onclick=e=>{let b=e.target.closest('button');if(b?.dataset.proxy)makeProxy(a,b);else if(b?.dataset.part)insertMedia(key,b.dataset.part)};
 row.ondblclick=e=>{if(!gone&&!e.target.closest('button'))openSource(key)};
 row.ondragstart=e=>{e.dataTransfer.setData('application/x-amadal-media',key);e.dataTransfer.effectAllowed='copy'};
 $('assets').append(row)
}

/* ---------- players ---------- */
function closePlayer(key,v){v.pause();v.gain?.disconnect();v.removeAttribute('src');v.load();players.delete(key)}
// Each cut has its own media element. Keep the ones on screen plus a few recent ones.
function trimPlayers(){
 if(players.size<=10)return;
 for(let [key,v] of players)if(!playing||usedPlayers.has(key))v.waiting=false;
 for(let [key,v] of players){if(players.size<=10)break;if(!usedPlayers.has(key)&&!v.waiting)closePlayer(key,v)}
}
// Open and position the next clips shortly before their cut.
function preroll(){
 for(let c of P.clips){
  if(!c.file||c.kind==='image'||c.start<=t||c.start-(c.cut?cutParts(c.cut)[0]:0)>t+1.2||track(c).mute)continue;
  let now=t,was=playing;t=c.start;playing=false;
  try{media(c);let v=players.get(c.id);if(v)v.waiting=true}finally{t=now;playing=was}
 }
}

/* ---------- waveforms and thumbnails ---------- */
const PEAKS=50,THUMB=64,stripQueue=[];let stripBusy=false;
function wantStrip(a){if(a.strip||a.kind==='image'||stripQueue.includes(a))return;stripQueue.push(a);runStrips()}
async function runStrips(){
 if(stripBusy)return;stripBusy=true;
 while(stripQueue.length){
  let a=stripQueue[0];
  try{
   let saved=await dbGet('cache',a.key);
   if(saved&&(saved.peaks||saved.v===2||a.sound===false)){a.strip={peaks:saved.peaks,step:saved.step,sheet:saved.sheet&&await createImageBitmap(saved.sheet)}}
   else a.strip=await makeStrip(a)
  }catch{a.strip={}}
  stripQueue.shift();paintStrips()
 }
 stripBusy=false
}
const idle=async()=>{while(playing||rendering)await new Promise(r=>setTimeout(r,400))};
async function makeStrip(a){
 let M=await mediaLib(),input=await openMedia(a.file),strip={},record={key:a.key,v:2};a.strip=strip;
 try{
  let video=a.kind==='video'&&await input.getPrimaryVideoTrack(),sound=a.sound!==false&&await input.getPrimaryAudioTrack();
  // A picture this browser cannot decode must not cost the clip its waveform.
  if(video)try{if(await video.canDecode()){
   let n=Math.min(40,Math.max(1,Math.ceil(a.len/2))),h=36,sheet=new OffscreenCanvas(THUMB*n,h),g2=sheet.getContext('2d'),i=0;
   for await(let q of new M.CanvasSink(video,{width:THUMB,height:h,fit:'cover',poolSize:1}).canvasesAtTimestamps(Array.from({length:n},(_,i)=>i*a.len/n))){await idle();if(q)g2.drawImage(q.canvas,i*THUMB,0);i++}
   record.step=strip.step=a.len/n;record.sheet=await sheet.convertToBlob({type:'image/jpeg',quality:.7});strip.sheet=await createImageBitmap(record.sheet);paintStrips()
  }}catch{}
  if(sound&&await sound.canDecode()){
   let peaks=strip.peaks=new Uint8Array(Math.ceil(a.len*PEAKS)+1),n=0;
   for await(let {buffer,timestamp} of new M.AudioBufferSink(sound).buffers()){
    let d=buffer.getChannelData(0),sr=buffer.sampleRate;
    for(let i=0;i<d.length;i+=3){let j=Math.floor((timestamp+i/sr)*PEAKS),v=Math.min(255,Math.abs(d[i])*255);if(j>=0&&v>peaks[j])peaks[j]=v}
    if(++n%200===0){await idle();paintStrips()}
   }
   record.peaks=peaks
  }
 }finally{input.dispose?.()}
 dbPut('cache',record).catch(()=>{});return strip
}
// Draw only the part of each clip that is on screen.
function paintStrips(){
 let view=$('tracks'),left=view.scrollLeft;
 for(let el of $('inner').querySelectorAll('canvas.strip')){
  let c=P.clips.find(a=>a.id===el.dataset.strip),a=assets.get(c?.file);if(!a||a.kind==='image')continue;
  if(!a.strip){wantStrip(a);continue}
  let x0=NAMES+c.start*px,l=Math.max(0,left-x0),r=Math.min(c.len*px,left+view.clientWidth-x0),w=Math.ceil(r-l);if(w<2)continue;
  let H=trackH(track(c))-7,tw=Math.round(THUMB*H/32);el.width=w;el.height=H;el.style.left=l+'px';el.style.width=w+'px';
  let q=el.getContext('2d'),steady=!c.keys.rate?.length,source=x=>steady?c.offset+(x+l)/px*c.rate/100:rateTime(c,(x+l)/px);
  if(c.kind==='video'&&a.strip.sheet){
   let count=a.strip.sheet.width/THUMB,first=Math.floor(l/tw)*tw-l;
   for(let x=first;x<w;x+=tw){let i=clamp(Math.floor(source(x+tw/2)/a.strip.step),0,count-1);q.drawImage(a.strip.sheet,i*THUMB,0,THUMB,36,x,0,tw,H)}
  }else if(c.kind==='audio'&&a.strip.peaks){
   q.fillStyle='#8ff0d8';
   for(let x=0;x<w;x++){let i=Math.floor(source(x)*PEAKS),j=Math.max(i+1,Math.floor(source(x+1)*PEAKS)),m=0;for(let k=i;k<j;k++)m=Math.max(m,a.strip.peaks[k]||0);let h=Math.max(1,m/255*(H-4));q.fillRect(x,(H-h)/2,1,h)}
  }
 }
}

/* ---------- proxies ---------- */
async function proxyFolder(){return (await navigator.storage.getDirectory()).getDirectoryHandle('proxies',{create:true})}
const proxyName=a=>encodeURIComponent(a.key).slice(-180)+'.mp4';
async function findProxy(a){
 if(a.kind!=='video'||a.proxy)return;
 try{a.proxy=URL.createObjectURL(await (await (await proxyFolder()).getFileHandle(proxyName(a))).getFile())}catch{}
}
async function makeProxy(a,button){
 button.disabled=true;let handle;
 try{
  let M=await mediaLib(),folder=await proxyFolder(),input=await openMedia(a.file);handle=await folder.getFileHandle(proxyName(a)+'.part',{create:true});
  let out=new M.Output({format:new M.Mp4OutputFormat({fastStart:false}),target:new M.StreamTarget(await handle.createWritable(),{chunked:true})});
  let job=await M.Conversion.init({input,output:out,tracks:'primary',video:{width:960,codec:'avc',bitrate:2e6,keyFrameInterval:.5},audio:{discard:true},showWarnings:false});
  if(!job.isValid)throw Error('This video cannot be converted here');
  job.onProgress=p=>button.textContent=Math.round(p*100)+'%';
  await job.execute();
  let file=await handle.getFile(),done=await folder.getFileHandle(proxyName(a),{create:true}),w=await done.createWritable();
  await file.stream().pipeTo(w);await folder.removeEntry(handle.name);
  a.proxy=URL.createObjectURL(await done.getFile());
  for(let [key,v] of [...players])if(v.src===a.url)closePlayer(key,v);
  renderBin();draw();say('Proxy ready • export uses the original')
 }catch(e){say('Proxy failed: '+e.message);button.disabled=false;button.textContent='Proxy'}
}
