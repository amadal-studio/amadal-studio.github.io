'use strict';
// Projects live in IndexedDB on this device. Project files (.amadal) are separate, explicit copies.
const APP_VERSION='0.10.3';
let dbReady=null;
function openDb(){
 return dbReady??=new Promise((ok,fail)=>{
  let r=indexedDB.open('amadal-studio',1);
  r.onupgradeneeded=()=>{
   let d=r.result;
   d.createObjectStore('projects',{keyPath:'pid'});d.createObjectStore('media',{keyPath:'key'});d.createObjectStore('cache',{keyPath:'key'});
   d.createObjectStore('versions',{keyPath:'n',autoIncrement:true}).createIndex('pid','pid')
  };
  // Let a newer version of the app in another tab upgrade the database.
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbReady=null};ok(r.result)};
  r.onerror=()=>{dbReady=null;fail(r.error)}
 })
}
async function dbRun(store,kind,job){
 let d=await openDb();
 return new Promise((ok,fail)=>{
  let tx=d.transaction(store,kind),r=job(tx.objectStore(store));
  tx.oncomplete=()=>ok(r?.result);tx.onerror=tx.onabort=()=>fail(tx.error||Error('Storage failed'))
 })
}
const dbGet=(s,k)=>dbRun(s,'readonly',o=>o.get(k)),dbPut=(s,v)=>dbRun(s,'readwrite',o=>o.put(v)),dbDel=(s,k)=>dbRun(s,'readwrite',o=>o.delete(k)),dbAll=s=>dbRun(s,'readonly',o=>o.getAll()),dbClear=s=>dbRun(s,'readwrite',o=>o.clear());

/* ---------- autosave ---------- */
let saveTimer=0,unsaved=false,saving=null,lastVersion=0,fileHandle=null,release=null,readOnly=false;
function saveNote(text,bad){let el=$('saveState');el.textContent=text;el.className=bad?'bad':''}
let lockedSnapshot=null;
function makeLocalCopy(){
 let old=P.pid;
 P.pid=uid();P.name+=' (tab copy)';fileHandle=null;lastVersion=0;
 for(let stack of [undo,redo])for(let i=0;i<stack.length;i++){
  let v=JSON.parse(stack[i]);if(v.pid===old){v.pid=P.pid;v.name=P.name;stack[i]=JSON.stringify(v)}
 }
 $('project').value=P.name;$('binName').textContent='Project: '+P.name;
 lockedSnapshot=null;claim(P.pid);say('Editing a separate copy • original open in another tab')
}
function persist(){
 warmFonts();
 if(readOnly){
  let state=JSON.stringify(P);
  if(lockedSnapshot===null){lockedSnapshot=state;return}
  if(lockedSnapshot===state)return;
  makeLocalCopy()
 }
 unsaved=true;saveNote('Saving…');
 clearTimeout(saveTimer);saveTimer=setTimeout(flush,350)
}
async function flush(){
 clearTimeout(saveTimer);
 if(saving)await saving;
 if(!unsaved||readOnly)return !unsaved;
 unsaved=false;
 let data=JSON.stringify(P),row={pid:P.pid,name:P.name,updated:Date.now(),clips:P.clips.length,data,handle:fileHandle};
 saving=(async()=>{
  try{
   await dbPut('projects',row);
   try{localStorage.setItem('amadal-last',row.pid)}catch{}
   if(Date.now()-lastVersion>180000){lastVersion=Date.now();await keepVersion(row)}
   if(!unsaved)saveNote('Saved on this device');return true
  }catch(e){
   unsaved=true;saveNote(e?.name==='QuotaExceededError'?'Not saved • storage is full':'Not saved • use Save',true);return false
  }finally{saving=null}
 })();
 return saving
}
async function keepVersion({pid,name,updated,data,keep}){
 let rows=(await dbAll('versions')).filter(v=>v.pid===pid);
 let last=rows.at(-1);if(last?.data===data)return keep&&!last.keep?dbPut('versions',{...last,name,keep}):undefined;
 await dbPut('versions',{pid,name,updated,data,...(keep?{keep}:{})});
 for(let old of rows.filter(v=>!v.keep).slice(0,-9))await dbDel('versions',old.n)
}
addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
addEventListener('beforeunload',e=>{if(unsaved||rendering){flush();e.preventDefault()}});
// One tab edits a project at a time, so two tabs cannot overwrite each other.
let claimed=null;
async function claim(pid){
 if(pid===claimed)return;
 release?.();release=null;readOnly=false;claimed=pid;
 if(!navigator.locks)return;
 let mine=await new Promise(ok=>navigator.locks.request('amadal-project-'+pid,{ifAvailable:true},lock=>{ok(!!lock);return lock&&new Promise(done=>release=done)}).catch(()=>ok(true)));
 if(!mine){readOnly=true;claimed=null;lockedSnapshot=null;saveNote('Other tab open • edits will save as a copy',true)}
}

/* ---------- opening projects ---------- */
async function openProject(p,handle=null){
 pause();
 if(!await flush()&&!confirm('The current project could not be saved on this device. Replace it anyway?'))return false;
 endTitle(false);
 for(let [key,v] of [...players])closePlayer(key,v);
 undo=[];redo=[];marked.clear();keySel.clear();openTracks.clear();t=0;id=null;fileHandle=handle;lastVersion=0;
 src.key&&closeSource(true);cutSel=null;P=p;P.pid??=uid();await claim(P.pid);
 id=P.clips[0]?.id;refresh();renderBin();
 await restoreMedia();for(let a of assets.values())findProxy(a);
 return true
}
const blank=async p=>{if(await openProject(p))say('The previous project is under Projects')};
$('fresh').onclick=()=>openStart();
$('demo').onclick=()=>{let keep=P;example();let demo=P;P=keep;id=null;blank(demo)};
// A linked project opens as a new local copy, so it cannot overwrite the one it came from.
function replace(p){p.pid=uid();return blank(p)}
async function openFile(file,handle){
 let p;try{p=JSON.parse(await file.text());validate(p)}catch{return say('This is not an Amadal project, or it is damaged')}
 let saved=p.pid&&await dbGet('projects',p.pid).catch(()=>null);
 // The device copy may hold newer work than the file, so opening the file never overwrites it.
 if(saved&&saved.data!==JSON.stringify(p))p.pid=uid();
 if(await openProject(p,handle))missing()
}
$('open').onclick=async()=>{
 if(!window.showOpenFilePicker)return $('fileopen').click();
 try{let [h]=await showOpenFilePicker({types:[{description:'Amadal project',accept:{'application/json':['.amadal','.json']}}]});openFile(await h.getFile(),h)}catch(e){if(e.name!=='AbortError')$('fileopen').click()}
};
$('fileopen').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)openFile(f)};

/* ---------- project files ---------- */
const projectBlob=()=>new Blob([JSON.stringify(P,null,2)],{type:'application/json'}),fileName=()=>P.name.replace(/[^\p{L}\p{M}\d ._-]/gu,'').replace(/ +/g,' ').replace(/^[. ]+|[. ]+$/g,'')||'Untitled';
async function writeProject(handle){
 let w=await handle.createWritable();
 try{await w.write(projectBlob());await w.close()}catch(e){await w.abort().catch(()=>{});throw e}
 if(readOnly)makeLocalCopy();fileHandle=handle;unsaved=true;await flush();say('Saved to '+handle.name+' • keep your original media')
}
async function saveProject(as=false){
 try{
  if(!as&&fileHandle&&await fileHandle.requestPermission({mode:'readwrite'})==='granted')return await writeProject(fileHandle);
  if(window.showSaveFilePicker)return await writeProject(await showSaveFilePicker({suggestedName:fileName()+'.amadal',types:[{description:'Amadal project',accept:{'application/json':['.amadal']}}]}))
 }catch(e){
  if(e.name==='AbortError')return say('Save cancelled');
  if(!['SecurityError','NotAllowedError','TypeError'].includes(e.name))return say('Could not save the file: '+e.message)
 }
 download(projectBlob(),fileName()+'.amadal');say('Downloaded a project file • keep your original media')
}
async function saveHere(){
 if(!P||rendering)return;
 if(readOnly)makeLocalCopy();
 lastVersion=0;unsaved=true;
 if(await flush())saveNote('Saved here · '+new Date().toLocaleTimeString())
}
$('save').title='Save on this device (Ctrl+S) • Save as file (Ctrl+Shift+S)';
$('save').onclick=saveHere;
// Some embedded browsers deliver a native copy command without a keydown.
let copiedAt=-Infinity;
function saveWithCopy(e,native){
 let el=e.target?.matches?e.target:document.activeElement;
 if(!P||rendering||e.shiftKey||e.altKey||e.repeat||el?.isContentEditable||el?.matches?.('textarea,select,input:not([type=range]):not([type=checkbox])')||document.querySelector('dialog[open]'))return;
 if(native&&performance.now()-copiedAt<300)return;
 copiedAt=performance.now();
 if(native&&!window.getSelection()?.toString()){
  if(selectedKeys().length)copyKeys();else if(group().length){keyClipboard=null;clipboardEdit('c')}
 }
 saveHere()
}
window.addEventListener('copy',e=>saveWithCopy(e,true),true);
window.addEventListener('keyup',e=>{if((e.ctrlKey||e.metaKey)&&(e.code==='KeyC'||e.key.toLowerCase()==='c'))saveWithCopy(e,true)},true);
window.addEventListener('keydown',e=>{
 if(!P||rendering||!(e.ctrlKey||e.metaKey)||e.altKey||$('modal').open)return;
 let k=e.key.toLowerCase();
 if(k==='s'||e.code==='KeyS'){
  e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
  if(e.shiftKey)return saveProject(true);
  if(e.target.matches?.('input,textarea,[contenteditable=true]'))e.target.blur();
  saveHere()
 }else if(k==='c'||e.code==='KeyC')saveWithCopy(e,false)
},true);

/* ---------- projects and storage panel ---------- */
const size=n=>n>2**30?(n/2**30).toFixed(1)+' GB':n>2**20?(n/2**20).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const when=d=>new Date(d).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
async function projectsPanel(){
 let rows=(await dbAll('projects').catch(()=>[])).sort((a,b)=>b.updated-a.updated);
 $('projectRows').innerHTML=rows.map(r=>'<div class=row><span class=grow dir=auto>'+esc(r.name)+(r.pid===P.pid?' <small>(open)</small>':'')+'<br><small>'+when(r.updated)+' · '+r.clips+' clips</small></span>'+(r.pid===P.pid?'':'<button data-open="'+r.pid+'">Open</button><button data-delete="'+r.pid+'">Delete</button>')+'</div>').join('')||'<small>Nothing saved yet.</small>';
 let {quota,usage}=await navigator.storage?.estimate?.()||{},kept=await navigator.storage?.persisted?.();
 $('storageInfo').textContent=(quota?size(usage)+' used of about '+size(quota)+' available to this app. ':'')+(kept?'The browser will keep this data.':'The browser may clear this data if the disk fills up, so save project files of important work.');
 appInfo()
}
$('projects').onclick=async()=>{await flush();$('versionRows').innerHTML='';await projectsPanel();$('projectsPanel').showModal()};
$('projectsPanel').onclick=async e=>{
 let d=e.target.dataset,panel=$('projectsPanel');
 if(d.act==='close')panel.close();
 if(d.act==='saveas')saveProject(true);
 if(d.act==='copy')download(projectBlob(),fileName()+'.amadal');
 if(d.act==='restore'){
  let rows=(await dbAll('versions')).filter(v=>v.pid===P.pid).reverse();
  $('versionRows').innerHTML=rows.map(v=>'<div class=row><span class=grow>'+when(v.updated)+'</span><button data-version="'+v.n+'">Open as a copy</button></div>').join('')||'<small>No earlier versions yet.</small>'
 }
 if(d.version){let v=await dbGet('versions',+d.version),p=JSON.parse(v.data);p.pid=uid();p.name+=' (restored)';panel.close();openProject(p)}
 if(d.open){let r=await dbGet('projects',d.open),p=JSON.parse(r.data);await keepOriginal(r,p).catch(()=>{});panel.close();await openProject(p,r.handle||null)}
 if(d.delete&&confirm('Delete this project from this device? Project files you saved elsewhere stay.')){
  await dbDel('projects',d.delete);for(let v of await dbAll('versions'))if(v.pid===d.delete)await dbDel('versions',v.n);projectsPanel()
 }
 if(d.act==='caches'){
  await dbClear('cache');for(let n of ['proxies','exports'])await (await navigator.storage.getDirectory()).removeEntry(n,{recursive:true}).catch(()=>{});
  for(let a of assets.values()){a.strip=null;delete a.proxy}renderBin();timeline();projectsPanel()
 }
 if(d.act==='media'&&confirm('Forget all stored media on this device? Your original files stay where they are, but projects will ask you to relink them.')){await dbClear('media');for(let a of assets.values())a.kept='session';renderBin();projectsPanel()}
};

// A project last saved by an older version is kept as it was, once, before this version saves over it.
async function keepOriginal(r,p){
 if(p.fps!==undefined||(await dbAll('versions')).some(v=>v.pid===r.pid&&v.keep))return;
 await keepVersion({...r,name:r.name+' (before 0.10)',keep:true})
}
let firstVisit=false;
async function firstProject(){
 let read=async()=>{
  try{let pid=localStorage.getItem('amadal-last'),r=pid&&await dbGet('projects',pid);if(r){let p=JSON.parse(r.data);validate(p);await keepOriginal(r,p).catch(()=>{});fileHandle=r.handle||null;return p}}catch{}
  // First start of this version: take over the project the old version kept, and leave that copy untouched.
  try{let p=JSON.parse(localStorage.getItem(cacheKey));validate(p);return p}catch{}
 };
 P=await read();if(!P){P=project();firstVisit=true}
 P.pid??=uid();await claim(P.pid)
}

// The same faces are used by canvas, templates, and the encoder.
const studioFaces=new Map([["Almarai",["almarai","Almarai-Regular.ttf","Almarai-Bold.ttf"]],["Amiri",["amiri","Amiri-Regular.ttf","Amiri-Bold.ttf"]],["Cairo",["cairo","Cairo[slnt,wght].ttf"]],["Changa",["changa","Changa[wght].ttf"]],["El Messiri",["elmessiri","ElMessiri[wght].ttf"]],["Marhey",["marhey","Marhey[wght].ttf"]],["Noto Kufi Arabic",["notokufiarabic","NotoKufiArabic[wght].ttf"]],["Noto Naskh Arabic",["notonaskharabic","NotoNaskhArabic[wght].ttf"]],["Noto Sans Arabic",["notosansarabic","NotoSansArabic[wdth,wght].ttf"]],["Readex Pro",["readexpro","ReadexPro[HEXP,wght].ttf"]],["Reem Kufi",["reemkufi","ReemKufi[wght].ttf"]],["Tajawal",["tajawal","Tajawal-Regular.ttf","Tajawal-Bold.ttf"]]]),faceJobs=new Map(),faceBytes=new Map();
const faceRoot='https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/';
for(let family of studioFaces.keys())FONTS[family]='عربي · '+family;
function projectFaces(page=P){
 return [...new Set([page,...(page.tabs||[])].flatMap(s=>s.clips.map(c=>c.font)).filter(f=>studioFaces.has(f)))]
}
async function getTypeface(dir,file){
 const key='arabic-v1/'+dir+'/'+file;
 if(faceBytes.has(key))return faceBytes.get(key);
 let cached=await dbGet('cache',key).catch(()=>null),blob=cached?.blob;
 if(!blob){
  let r=await fetch(faceRoot+dir+'/'+encodeURIComponent(file),{referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Font download failed');
  blob=await r.blob();await dbPut('cache',{key,blob}).catch(()=>{})
 }
 faceBytes.set(key,blob);return blob
}
function ensureFace(family){
 if(!studioFaces.has(family))return Promise.resolve(true);
 if(faceJobs.has(family))return faceJobs.get(family);
 let [dir,...files]=studioFaces.get(family);
 let job=(async()=>{
  let faces=await Promise.all(files.map(async(file,i)=>{
   let weight=files.length>1?(i?'700':'400'):'100 900';
   let data=await getTypeface(dir,file);
   return new FontFace(family,await data.arrayBuffer(),{weight}).load()
  }));
  for(let face of faces)document.fonts.add(face);
  getTypeface(dir,'OFL.txt').catch(()=>{});
  if(P&&!rendering)draw();return true
 })().catch(()=>{faceJobs.delete(family);say(family+' unavailable • reconnect to load the font');return false});
 faceJobs.set(family,job);return job
}
function warmFonts(){for(let name of projectFaces())if(!faceJobs.has(name))ensureFace(name)}
document.addEventListener('change',e=>{
 let el=e.target;
 if(el.tagName==='SELECT'&&studioFaces.has(el.value)){
  el.style.fontFamily='"'+el.value+'",sans-serif';ensureFace(el.value)
 }
},true);
function decorateFonts(node){
 for(let select of node.querySelectorAll('select')){
  if(select.dataset.families||!Array.from(select.options).some(o=>studioFaces.has(o.value)))continue;
  select.dataset.families='1';
  let value=select.value,group=document.createElement('optgroup');group.label='العربية · Arabic';
  for(let o of [...select.options])if(studioFaces.has(o.value)){
   o.textContent=o.value;o.style.fontFamily='"'+o.value+'",sans-serif';group.append(o)
  }
  select.prepend(group);select.value=value;
  if(studioFaces.has(value))select.style.fontFamily='"'+value+'",sans-serif'
 }
}
new MutationObserver(records=>{
 for(let r of records)for(let n of r.addedNodes)if(n.nodeType===1){
  if(n.tagName==='SELECT')decorateFonts(n.parentElement||n);else if(n.querySelector('select'))decorateFonts(n)
 }
}).observe(document.body,{childList:true,subtree:true});
$('projectRows').insertAdjacentHTML('afterend','<h4>CLIENT ARCHIVE</h4><p class="row"><button id="packClient">Archive project…</button><button id="unpackClient">Open archive…</button></p><small id="packState" role="status">Editable project, original media and a Renders folder. Choose an archive folder to reopen it.</small><h4>ARABIC FONTS</h4><button id="cacheArabic">Get 12 fonts for offline use</button> <small id="faceState" role="status"></small>');
$('cacheArabic').onclick=async()=>{
 $('cacheArabic').disabled=true;
 try{
  let n=0;
  for(let name of studioFaces.keys()){
   $('faceState').textContent=name+'…';
   if(await ensureFace(name)){let [dir,...files]=studioFaces.get(name);try{await getTypeface(dir,'OFL.txt');if((await Promise.all([...files,'OFL.txt'].map(f=>dbGet('cache','arabic-v1/'+dir+'/'+f)))).every(row=>row?.blob))n++}catch{}}
  }
  $('faceState').textContent=n+' / 12 ready offline'
 }finally{$('cacheArabic').disabled=false}
};

// A single-file backup for browsers without folder access. Media stays in Blob parts.
async function portableBackup(page,files,video,label){
 let chunks=[],entries=[];
 function add(blob,name,kind){entries.push({name,kind,size:blob.size,type:blob.type});chunks.push(blob)}
 for(let f of files)add(f,f.name,'media');
 for(let family of projectFaces(page)){
  let [dir,...names]=studioFaces.get(family);
  for(let n of [...names,'OFL.txt'])add(await getTypeface(dir,n),dir+'/'+n,'font')
 }
 if(video)add(video.file,video.name,'render');
 let header=new Blob([JSON.stringify({format:'AmadalArchive1',page,entries})]);
 if(header.size>64000000)throw Error('Project metadata is too large');
 let length=new ArrayBuffer(4);new DataView(length).setUint32(0,header.size);
 download(new Blob([length,header,...chunks],{type:'application/octet-stream'}),label+'.amadalpack');
 packMsg('Archive download started · '+files.length+' media files'+(video?' and render':''))
}
async function openPortable(file){
 let n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
 if(!n||n>64000000||n+4>file.size)throw Error('Bad archive header');
 let {format,page,entries}=JSON.parse(await file.slice(4,4+n).text());
 if(format!=='AmadalArchive1'||!Array.isArray(entries))throw Error('Unknown archive');
 validate(page);let offset=n+4,media=[],fonts=[],movie;
 for(let row of entries){
  if(!Number.isSafeInteger(row.size)||row.size<0||row.size>file.size-offset)throw Error('Incomplete archive');
  let b=file.slice(offset,offset+row.size,row.type);offset+=row.size;
  if(row.kind==='media'&&/^(image|video|audio)\//.test(b.type))media.push(new File([b],row.name,{type:b.type}));
  if(row.kind==='font'&&[...studioFaces.values()].some(([d,...names])=>[...names,'OFL.txt'].some(n=>d+'/'+n===row.name)))fonts.push([row.name,b]);
  if(row.kind==='render'&&/^video\/(mp4|webm)$/.test(b.type))movie=b
 }
 if(offset!==file.size)throw Error('Bad archive length');
 for(let [name,b] of fonts)faceBytes.set('arabic-v1/'+name,b);
 for(let f of media){let a=await loadAsset(f);await keepReference(a,null)}
 page.pid=uid();page.name+=' (archive)';$('projectsPanel').close();
 if(await openProject(page)){
  await flush();say('Archive opened as a local copy');
  if(movie&&confirm('Download the archived render too?'))download(movie,fileName()+(movie.type==='video/mp4'?'.mp4':'.webm'))
 }
}
const archiveInput=document.createElement('input');archiveInput.type='file';archiveInput.accept='.amadalpack';
archiveInput.onchange=async()=>{
 let f=archiveInput.files[0];archiveInput.value='';if(!f)return;
 packingClient=true;packMsg('Opening archive…');
 try{await openPortable(f)}catch(e){packMsg('Cannot open this archive · '+e.message)}finally{packingClient=false}
};
$('unpackClient').insertAdjacentHTML('afterend','<button id="unpackFile">Open .amadalpack</button>');
$('unpackFile').onclick=()=>archiveInput.click();
if(!window.showDirectoryPicker){
 $('unpackClient').hidden=true;$('packClient').textContent='Download archive';
 packMsg('One .amadalpack file with your project and media. Keep it to edit again.')
}
async function archiveWrite(dir,name,blob){
 let handle=await dir.getFileHandle(name,{create:true}),writer=await handle.createWritable();
 try{await blob.stream().pipeTo(writer)}catch(err){await writer.abort().catch(()=>{});throw err}
 if((await handle.getFile()).size!==blob.size)throw Error('Incomplete copy: '+name)
}
const packMsg=text=>$('packState').textContent=text;
async function archiveClient(){

 let page=structuredClone(P),keys=[...new Set([...(page.media||[]).map(a=>a.key),...usedKeys()])];
 if([page,...page.tabs].some(s=>s.clips.some(c=>c.offline)))return packMsg('Relink offline clips before archiving.');
 let files=keys.map(key=>assets.get(key)?.file),lost=keys.filter((k,i)=>!files[i]);
 if(lost.length)return packMsg('Relink '+lost.length+' missing media file(s) first · '+lost[0].split('|')[0]);
 let label=fileName().slice(0,65)+' - '+new Date().toISOString().slice(0,10)+' - '+uid().slice(0,8);
 let video=typeof finished!=='undefined'&&finished&&finished.owner===P.pid&&finished.signature===JSON.stringify(P)?finished:null;
 if(!window.showDirectoryPicker)return portableBackup(page,files,video,label);
 let parent=await showDirectoryPicker({mode:'readwrite',id:'amadal-clients'});
 try{await parent.getDirectoryHandle(label);throw Error('Folder exists. Please try again.')}catch(e){if(e.name!=='NotFoundError')throw e}
 let folder=await parent.getDirectoryHandle(label,{create:true});
 let media=await folder.getDirectoryHandle('Media',{create:true}),renders=await folder.getDirectoryHandle('Renders',{create:true});
 let manifest={format:1,media:[],fonts:[]};
 for(let [i,file] of files.entries()){
  packMsg('Copying '+(i+1)+' / '+files.length+' · '+file.name);
  let dir=String(i+1).padStart(4,'0'),sub=await media.getDirectoryHandle(dir,{create:true});
  await archiveWrite(sub,file.name,file);
  manifest.media.push({key:keys[i],name:file.name,dir,size:file.size,type:file.type})
 }
 let fonts=projectFaces(page);
 if(fonts.length){
  let directory=await folder.getDirectoryHandle('Fonts',{create:true});
  for(let family of fonts){
   let [dir,...names]=studioFaces.get(family),target=await directory.getDirectoryHandle(dir,{create:true});
   for(let name of [...names,'OFL.txt'])await archiveWrite(target,name,await getTypeface(dir,name));
   manifest.fonts.push(family)
  }
 }
 if(video){packMsg('Copying render…');await archiveWrite(renders,video.name,video.file)}
 await archiveWrite(folder,'Project.amadal',new Blob([JSON.stringify(page,null,2)]));
 await archiveWrite(folder,'Archive.json',new Blob([JSON.stringify(manifest,null,2)]));
 packMsg('Saved · '+label+' · '+files.length+' media files · '+(video?'render included':'export the finished video into Renders'))
}
async function readArchive(){
 if(!window.showDirectoryPicker)return packMsg('Use Chrome or Edge on desktop to open an archive.');
 let root=await showDirectoryPicker({mode:'read',id:'amadal-clients'});
 let read=async name=>JSON.parse(await (await (await root.getFileHandle(name)).getFile()).text());
 let manifest=await read('Archive.json'),page=await read('Project.amadal');validate(page);
 if(manifest.format!==1||!Array.isArray(manifest.media))throw Error('Unknown archive format');
 let media=await root.getDirectoryHandle('Media'),list=[];
 for(let item of manifest.media){
  if(!/^\d+$/.test(item.dir))throw Error('Invalid media folder');
  let handle=await (await media.getDirectoryHandle(item.dir)).getFileHandle(item.name);
  let file=await handle.getFile();
  if(file.size!==item.size||mediaKey(file)!==item.key)throw Error('File has changed: '+item.name);
  if(!file.type&&/^(video|image|audio)\//.test(item.type))file=new File([file],file.name,{type:item.type});
  if(!/^(video|image|audio)\//.test(file.type))throw Error('Unsupported media: '+file.name);
  list.push({handle,file})
 }
 for(let family of manifest.fonts||[]){
  if(!studioFaces.has(family)||faceJobs.has(family))continue;
  let [dir,...names]=studioFaces.get(family),sub=await (await root.getDirectoryHandle('Fonts')).getDirectoryHandle(dir);
  for(let name of [...names,'OFL.txt']){
   let key='arabic-v1/'+dir+'/'+name;
   if(!faceBytes.has(key))faceBytes.set(key,await (await sub.getFileHandle(name)).getFile())
  }
 }
 for(let [i,{file,handle}] of list.entries()){
  packMsg('Opening '+(i+1)+' / '+list.length);
  let a=await loadAsset(file);await keepReference(a,handle)
 }
 page.pid=uid();page.name+=' (archive)';$('projectsPanel').close();
 if(await openProject(page)){await flush();say('Archive opened as a local copy')}
}
let packingClient=false;
for(let [button,action] of [['packClient',archiveClient],['unpackClient',readArchive]]){
 $(button).onclick=async()=>{
  if(packingClient||rendering)return;
  packingClient=true;$('packClient').disabled=$('unpackClient').disabled=true;
  try{await action()}catch(e){packMsg(e.name==='AbortError'?'Cancelled':e.name==='NotFoundError'?'Missing files. Select the folder containing Archive.json and Project.amadal.':'Archive not completed · '+e.message)}
  finally{packingClient=false;$('packClient').disabled=$('unpackClient').disabled=false}
 }
}
$('projectsPanel').addEventListener('cancel',e=>{if(packingClient)e.preventDefault()});
$('projectsPanel').addEventListener('click',e=>{if(packingClient&&e.target.closest('button'))e.stopImmediatePropagation()},true);
addEventListener('beforeunload',e=>{if(packingClient)e.preventDefault()});

addEventListener('DOMContentLoaded',()=>{
 const exportWithMedia=runExport;
 runExport=async place=>{
  let needed=projectFaces();
  if(needed.length){
   let ready=await Promise.all(needed.map(ensureFace));
   if(!$('modal').open)return;
   if(ready.includes(false))return exportNote('Font unavailable: '+needed[ready.indexOf(false)]+'. Reconnect before exporting.')
  }
  let before=finished,owner=P.pid;
  await exportWithMedia(place);
  if(finished&&finished!==before&&owner===P.pid){
   finished.owner=owner;finished.signature=JSON.stringify(P)
  }
 };
});
