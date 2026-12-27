'use strict';
// Offline, frame-exact export. Every frame goes through paint(), the same renderer the preview uses.
// Sound is mixed here from the original files. Nothing leaves the device.
// FPS and BLOCK follow the sequence being exported. 48000 divides evenly by every supported rate.
const RATE=48000;let FPS=30,BLOCK=RATE/FPS,exportScale=1;
let exportFrames=null,finished=null;

// List what is on screen and audible at the current time, following nested sequences like paintScene does.
// Pictures follow each nested sequence's own frame rate. Sound does not: it stays continuous, so out.exact skips that step.
function gatherMedia(depth,only,out){
 let cuts=liveCuts();
 for(let r of P.tracks)for(let c of P.clips){
  if(c.track!==r.id||(only&&only!==r.type)||!(active(c)||cuts.some(x=>x.a===c||x.b===c)))continue;
  normalize(c);
  let gain=renderGain*val(c,'volume')/100*cutGain(c,cuts),u=t-c.start,key=renderPath+c.id,speed=renderRate*val(c,'rate')/100;
  if(c.kind==='bars'||(c.kind==='leader'&&Math.abs(u+c.offset-8)<.055))out.tone+=gain;
  if(c.ref){
   let child=sequenceList.find(s=>s.sid===c.ref);if(!child||depth>=12||renderPath.includes('/'+child.sid+'/'))continue;
   let audioOnly=c.kind==='audio',prev=[P,t,renderPath,renderGain,renderRate];
   try{
    let local=sourceAt(c);if(!out.exact)local=childTime(child,local);renderGain=gain;renderRate=speed;renderPath+='/'+child.sid+'/'+c.id+'/';P=child;t=local;
    gatherMedia(depth+1,audioOnly?'A':c.onlyPart?null:'V',out)
   }finally{[P,t,renderPath,renderGain,renderRate]=prev}
  }else if(c.file&&c.kind!=='image'){
   let at=sourceAt(c);
   if(c.kind==='video')out.video.push({key,file:c.file,at});
   if(!c.pictureOnly&&soundThere(c)&&assets.get(c.file)?.sound!==false)out.sound.push({key,file:c.file,at,speed,gain})
  }
 }
 return out
}

class FrameReader{
 constructor(a){this.a=a}
 async open(){
  let M=await mediaLib();this.input=await openMedia(this.a.file);
  let track=await this.input.getPrimaryVideoTrack();
  if(track&&await track.canDecode()){this.sink=new M.CanvasSink(track,{alpha:true,poolSize:4});this.first=await track.getFirstTimestamp();return this}
  // Formats the frame decoder cannot read may still play in a video element: seek it frame by frame.
  this.el=document.createElement('video');this.el.muted=true;this.el.preload='auto';this.el.src=this.a.url;
  await new Promise((ok,fail)=>{this.el.onloadeddata=ok;this.el.onerror=()=>fail(Error('Cannot read '+this.a.name))});return this
 }
 async frame(at){
  if(this.el){
   if(Math.abs(this.el.currentTime-at)>.002){let done=new Promise(ok=>this.el.onseeked=ok);this.el.currentTime=at+.001;await done}
   return this.el
  }
  at=Math.max(at,this.first)+1e-4;
  if(!this.now||at<this.now.timestamp||at>this.now.timestamp+3){
   await this.frames?.return();this.frames=this.sink.canvases(at);this.now=(await this.frames.next()).value||this.now;this.next=(await this.frames.next()).value
  }
  while(this.next&&this.next.timestamp<=at){this.now=this.next;this.next=(await this.frames.next()).value}
  return this.now?.canvas
 }
 async close(){await this.frames?.return();this.input?.dispose?.();if(this.el){this.el.removeAttribute('src');this.el.load()}}
}

// Windowed-sinc table for sample rate conversion.
const TAPS=16,PHASES=512,SINC=(()=>{
 let a=new Float32Array((PHASES+1)*TAPS);
 for(let p=0;p<=PHASES;p++)for(let i=0;i<TAPS;i++){let x=i-TAPS/2+1-p/PHASES,w=.5+.5*Math.cos(Math.PI*x/(TAPS/2));a[p*TAPS+i]=(Math.abs(x)<1e-9?1:Math.sin(Math.PI*x)/(Math.PI*x))*(Math.abs(x)<TAPS/2?w:0)}
 return a
})();
class SoundReader{
 constructor(a){this.a=a;this.last=[0,0]}
 async open(){
  let M=await mediaLib();this.input=await openMedia(this.a.file);
  let track=await this.input.getPrimaryAudioTrack();
  if(!track){if(this.a.sound===true)throw Error('Cannot read the sound of '+this.a.name);this.silent=true;return this}
  if(!await track.canDecode())throw Error('This browser cannot decode the sound of '+this.a.name);
  this.sink=new M.AudioBufferSink(track);this.sr=await track.getSampleRate();return this
 }
 // Hold source samples [from, to) in memory and forget what is behind them.
 async hold(from,to){
  from=Math.floor(from);to=Math.ceil(to);
  if(!this.data||from<this.base||from>this.stop+this.sr*2){
   await this.chunks?.return();this.base=Math.max(0,from-64);this.stop=this.base;this.data=[new Float32Array(this.sr*4),new Float32Array(this.sr*4)];
   this.chunks=this.sink.buffers(Math.max(0,this.base/this.sr-.05));this.done=false
  }
  while(this.stop<to&&!this.done){
   let {value,done}=await this.chunks.next();if(done){this.done=true;break}
   let b=value.buffer,at=Math.round(value.timestamp*this.sr),n=b.length;
   if(at+n<=this.base)continue;
   if(at+n-this.base>this.data[0].length){
    let keep=Math.max(this.base,Math.min(from-this.sr/4|0,this.stop)),cut=keep-this.base,need=Math.max(this.data[0].length,(at+n-keep)*2);
    this.data=this.data.map(d=>{let q=new Float32Array(need);q.set(d.subarray(cut,this.stop-this.base));return q});this.base=keep
   }
   for(let ch=0;ch<2;ch++){
    let s=b.getChannelData(Math.min(ch,b.numberOfChannels-1)),skip=Math.max(0,this.base-at);
    this.data[ch].set(skip?s.subarray(skip):s,at+skip-this.base)
   }
   this.stop=at+n
  }
 }
 sample(ch,pos){
  let i=Math.floor(pos),d=this.data[ch],o=i-this.base;
  if(i===pos)return d[o]||0;
  let p=Math.round((pos-i)*PHASES)*TAPS,v=0;o-=TAPS/2-1;
  for(let j=0;j<TAPS;j++)v+=(d[o+j]||0)*SINC[p+j];
  return v
 }
 // Add one block to the mix, sliding from the previous gain to this one.
 async mix(out,at,speed,gain){
  if(this.silent)return;
  let g0=this.gain??gain,step=(gain-g0)/BLOCK,ratio=this.sr/RATE;this.gain=gain;
  if(Math.abs(speed-1)<1e-6){
   let p=at*this.sr;if(Math.abs(p-Math.round(p))<1e-3)p=Math.round(p);
   await this.hold(p-TAPS,p+BLOCK*ratio+TAPS);this.tail=null;
   for(let ch=0;ch<2;ch++)for(let i=0;i<BLOCK;i++)out[ch][i]+=this.sample(ch,p+i*ratio)*(g0+step*i);
   return
  }
  // Other speeds keep their pitch, as the preview player does: overlap short grains at the best matching offset.
  let parts=BLOCK>1200?2:1,H=BLOCK/parts,sweep=400,span=(2*H+2*sweep)*ratio+2*TAPS;
  await this.hold(at*this.sr-span,(at+speed/FPS)*this.sr+span);
  for(let part=0;part<parts;part++){
   let want=(at+speed*part*H/RATE)*this.sr,best=0,score=-Infinity;
   if(this.tail!=null)for(let d=-sweep;d<=sweep;d+=8){
    let s=0,e=1e-6;
    for(let i=0;i<H;i+=8){let x=this.data[0][Math.round(want+(d+i)*ratio)-this.base]||0,y=this.data[0][Math.round(this.tail+i*ratio)-this.base]||0;s+=x*y;e+=x*x}
    s/=Math.sqrt(e);if(s>score){score=s;best=d}
   }
   let from=want+best*ratio;
   for(let ch=0;ch<2;ch++)for(let i=0;i<H;i++){
    let w=this.tail==null?1:.5-.5*Math.cos(Math.PI*(i+.5)/H),v=this.sample(ch,from+i*ratio)*w;
    if(w<1)v+=this.sample(ch,this.tail+i*ratio)*(1-w);
    let k=part*H+i;out[ch][k]+=v*(g0+step*k)
   }
   this.tail=from+H*ratio
  }
 }
 async close(){await this.chunks?.return();this.input?.dispose?.()}
}

// Browsers disagree on the colour range they encode canvases with. Convert here to ordinary Rec. 709 video levels,
// so the file looks the same in Premiere, phones and web players. Output is NV12: brightness rows, then paired colour rows.
class VideoLevels{
 constructor(canvas){
  this.canvas=canvas;let W=this.W=canvas.width,H=this.H=canvas.height;this.data=new Uint8Array(W*H*1.5);
  let c=this.surface=new OffscreenCanvas(W/4,H*1.5),gl=c.getContext('webgl2',{antialias:false,depth:false});
  if(!gl||W%4)return;
  let part=(type,code)=>{let q=gl.createShader(type);gl.shaderSource(q,'#version 300 es\nprecision highp float;precision highp int;'+code);gl.compileShader(q);return q},prog=gl.createProgram();
  gl.attachShader(prog,part(gl.VERTEX_SHADER,'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'));
  gl.attachShader(prog,part(gl.FRAGMENT_SHADER,`uniform sampler2D s;uniform int h;out vec4 o;const vec3 k=vec3(.2126,.7152,.0722);
   vec3 p(int x,int y){return texelFetch(s,ivec2(x,y),0).rgb;}
   vec2 uv(int x,int y){vec3 c=(p(x,y)+p(x+1,y)+p(x,y+1)+p(x+1,y+1))*.25;float l=dot(c,k);return (128.+224.*vec2((c.b-l)/1.8556,(c.r-l)/1.5748))/255.;}
   void main(){int x=int(gl_FragCoord.x)*4,y=int(gl_FragCoord.y);
    if(y<h)o=(16.+219.*vec4(dot(p(x,y),k),dot(p(x+1,y),k),dot(p(x+2,y),k),dot(p(x+3,y),k)))/255.;
    else{y=(y-h)*2;o=vec4(uv(x,y),uv(x+2,y));}}`));
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return;
  gl.useProgram(prog);gl.uniform1i(gl.getUniformLocation(prog,'h'),H);gl.viewport(0,0,W/4,H*1.5);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
  this.gl=gl
 }
 frame(time,duration){
  let {gl,W,H,data}=this;
  if(gl&&!gl.isContextLost()){
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.canvas);gl.drawArrays(gl.TRIANGLES,0,3);gl.readPixels(0,0,W/4,H*1.5,gl.RGBA,gl.UNSIGNED_BYTE,data)
  }else{
   let p=this.canvas.getContext('2d').getImageData(0,0,W,H).data;
   for(let i=0,j=0;i<W*H;i++,j+=4)data[i]=16.5+(p[j]*.2126+p[j+1]*.7152+p[j+2]*.0722)*219/255;
   for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){let a=(y*W+x)*4,b=a+W*4,m=n=>(p[a+n]+p[a+n+4]+p[b+n]+p[b+n+4])/4,q=m(0),e=m(2),l=q*.2126+m(1)*.7152+e*.0722,o=W*H+y/2*W+x;data[o]=128.5+(e-l)/1.8556*224/255;data[o+1]=128.5+(q-l)/1.5748*224/255}
  }
  return new VideoFrame(data,{format:'NV12',codedWidth:W,codedHeight:H,timestamp:Math.round(time*1e6),duration:Math.round(duration*1e6),colorSpace:{primaries:'bt709',transfer:'bt709',matrix:'bt709',fullRange:false}})
 }
 close(){this.gl?.getExtension('WEBGL_lose_context')?.loseContext()}
}

async function pickFormat(w,h,bits,sound){
 let M=await mediaLib(),video=async c=>await M.canEncodeVideo(c,{width:w,height:h,bitrate:bits});
 if(await video('avc')){
  if(sound&&!await M.canEncodeAudio('aac',{numberOfChannels:2,sampleRate:RATE,bitrate:192000})){
   // Chrome on some systems has no AAC encoder; this one ships with the app.
   (await loadLib('mediabunny-aac-encoder-1.66.8.min.js','MediabunnyAacEncoder')).registerAacEncoder()
  }
  return {ext:'mp4',type:'video/mp4',video:'avc',audio:'aac',label:'MP4 · H.264'+(sound?' · AAC':''),format:o=>new M.Mp4OutputFormat(o)}
 }
 if(await M.canEncodeVideo('avc',{width:1920,height:1080,bitrate:bits}))throw Error('This browser cannot encode H.264 video at '+w+' × '+h+'. Choose Half under Size to export at '+even(w/2)+' × '+even(h/2)+'.');
 for(let c of ['vp9','vp8'])if(await video(c))return {ext:'webm',type:'video/webm',video:c,audio:'opus',label:'WebM · '+c.toUpperCase()+(sound?' · Opus':'')+' (this browser has no H.264 encoder)',format:()=>new M.WebMOutputFormat()};
 throw Error('This browser cannot encode video. Use a current version of Chrome or Edge.')
}
const allClips=()=>{let seen=new Set(),walk=p=>!p||seen.has(p)?[]:(seen.add(p),p.clips.flatMap(c=>c.ref?[c,...walk([P,...P.tabs].find(s=>s.sid===c.ref))]:[c]));return walk(P)};
const hasAudio=()=>allClips().some(c=>c.kind==='audio'||['bars','leader'].includes(c.kind)||(c.kind==='video'&&!c.pictureOnly&&assets.get(c.file)?.sound!==false));
// The chosen quality is for 1080p at 30 fps; bigger or faster pictures get more.
const exportSize=()=>[even(stageW*exportScale),even(stageH*exportScale)];
const exportBits=()=>{let [w,h]=exportSize();return Math.round($('exportRate').value*1e6*Math.max(1,w*h*P.fps/(1920*1080*30))**.75)};
const exportSpan=()=>$('exportRange').value==='io'?rangeBounds():[0,end()];

// Give the page a turn. Unlike a timer this is not slowed down when the tab is in the background.
const breathe=()=>new Promise(ok=>{let c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();ok()};c.port2.postMessage(0)});
async function renderVideo(writable,span,bits,format,onProgress){
 FPS=P.fps;BLOCK=RATE/FPS;
 let M=await mediaLib(),[a,b]=span,total=Math.max(1,Math.round((b-a)*FPS)),sound=hasAudio();
 let target=writable?new M.StreamTarget(writable,{chunked:true,chunkSize:4*2**20}):new M.BufferTarget();
 let out=new M.Output({format:format.format({fastStart:writable?'reserve':'in-memory'}),target});
 let levels=new VideoLevels(cv),picture=new M.VideoSampleSource({codec:format.video,bitrate:bits,keyFrameInterval:2}),voice=sound&&new M.AudioSampleSource({codec:format.audio,bitrate:192000});
 out.addVideoTrack(picture,{frameRate:FPS,maximumPacketCount:total+8});
 if(voice)out.addAudioTrack(voice,{maximumPacketCount:Math.ceil(total*BLOCK/960)+64});
 let readers=new Map(),tone={level:0,phase:0},rest=performance.now();
 let reader=async(kind,m)=>{
  let key=kind+m.key,r=readers.get(key);
  if(!r){let a=assets.get(m.file);if(!a)throw Error('Missing media • use Relink files');r=await new (kind==='v'?FrameReader:SoundReader)(a).open();readers.set(key,r)}
  r.used=true;return r
 };
 try{
  await out.start();
  for(let n=0;n<total;n++){
   if(stopRender)break;
   t=a+n/FPS;sequenceList=[P,...P.tabs];
   let need=gatherMedia(0,null,{video:[],sound:[],tone:0}),heard=voice?gatherMedia(0,null,{video:[],sound:[],tone:0,exact:true}):need;
   for(let r of readers.values())r.used=false;
   exportFrames=new Map();
   for(let m of need.video)exportFrames.set(m.key,await (await reader('v',m)).frame(m.at));
   paint();
   let shot=new M.VideoSample(levels.frame(n/FPS,1/FPS),{timestamp:n/FPS,duration:1/FPS});await picture.add(shot);shot.close();
   if(voice){
    let mix=[new Float32Array(BLOCK),new Float32Array(BLOCK)],level=Math.min(.25,heard.tone);
    for(let m of heard.sound)await (await reader('a',m)).mix(mix,m.at,m.speed,m.gain);
    if(level||tone.level>1e-4)for(let i=0;i<BLOCK;i++){tone.level+=(level-tone.level)/192;tone.phase+=2*Math.PI*1000/RATE;let v=Math.sin(tone.phase)*tone.level;mix[0][i]+=v;mix[1][i]+=v}
    let data=new Float32Array(BLOCK*2);for(let ch=0;ch<2;ch++)for(let i=0;i<BLOCK;i++)data[ch*BLOCK+i]=clamp(mix[ch][i],-1,1);
    let s=new M.AudioSample({data,format:'f32-planar',numberOfChannels:2,sampleRate:RATE,timestamp:n/FPS});
    await voice.add(s);s.close()
   }
   for(let [key,r] of readers)if(!r.used){await r.close();readers.delete(key)}
   if(performance.now()-rest>60){onProgress((n+1)/total);await breathe();rest=performance.now()}
  }
  if(stopRender){await out.cancel();return null}
  onProgress(1);await out.finalize();
  return writable?true:new Blob([target.buffer],{type:format.type})
 }catch(e){if(!['canceled','finalized'].includes(out.state))await out.cancel().catch(()=>{});throw e}
 finally{for(let r of readers.values())await r.close().catch(()=>{});exportFrames=null;levels.close()}
}
// The muxer writes to this; the file itself is closed or thrown away by the caller.
const sinkFor=w=>new WritableStream({write:c=>w.write(c)});

async function runExport(place){
 let before=t,span=exportSpan(),bits=exportBits(),started=performance.now(),file=null,handle=null,name;
 pause();endTitle(true);await flush();
 try{
  let format=await pickFormat(...exportSize(),bits,hasAudio());name=fileName()+'.'+format.ext;
  if(place){
   // The browser's own dialog comes first, so cancelling it costs nothing.
   try{handle=await showSaveFilePicker({suggestedName:name,types:[{description:format.ext.toUpperCase()+' video',accept:{[format.type]:['.'+format.ext]}}]})}
   catch(e){return exportNote(e.name==='AbortError'?'Cancelled. Nothing was rendered or downloaded.':'The browser did not open its save window. Use Download directly instead.')}
  }else{
   try{let dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('exports',{create:true});for await(let old of dir.keys())await dir.removeEntry(old).catch(()=>{});handle=await dir.getFileHandle('render.'+format.ext,{create:true})}catch{handle=null}
   if(!handle?.createWritable){handle=null;if(span[1]-span[0]>300&&!confirm('This browser has to keep the whole video in memory. That may fail for long videos. Continue?'))return}
  }
  exportBusy(true);rendering=true;stopRender=false;setStage();
  for(let a of allClips().filter(c=>c.kind==='image').map(c=>assets.get(c.file)))await a?.el.decode().catch(()=>{});
  let w=await handle?.createWritable(),result;
  try{
   result=await renderVideo(w&&sinkFor(w),span,bits,format,p=>{
    $('progress').value=p;let s=(performance.now()-started)/1000;
    $('exportStatus').textContent='Rendering '+Math.round(p*100)+'%'+(p>.02&&p<1?' · about '+fmt(Math.ceil(s/p-s))+' left':'')
   });
   if(!result)await w?.abort();else await w?.close()
  }catch(e){await w?.abort().catch(()=>{});throw e}
  if(!result)return exportNote('Cancelled. No file was saved.');
  file=handle?await handle.getFile():result;
  finished={file,name,type:format.type,ext:format.ext};
  if(!place)download(file,name);
  exportNote((place?'Saved to '+handle.name:'Downloaded '+name)+' · '+size(file.size)+' · '+format.label+' · '+exportSize().join('×')+' · '+fmt(span[1]-span[0])+' · rendered in '+fmt((performance.now()-started)/1000));
  say('Export complete')
 }catch(e){exportNote('Export failed: '+(e.name==='QuotaExceededError'?'not enough free space on this device':e.message));console.error(e)}
 finally{exportFrames=null;rendering=false;exportBusy(false);$('exportRange').disabled=P.inAt==null&&P.outAt==null;t=before;setStage();draw()}
}
function exportNote(text){$('exportStatus').textContent=text}
function exportBusy(on){
 document.body.classList.toggle('busy',on);
 for(let k of ['start','exportTo','exportRange','exportRate','exportScale'])$(k).disabled=on;
 $('cancel').textContent=on?'Cancel':'Close';$('start').textContent=finished&&!on?'Download again':'Download directly';
 $('exportTo').hidden=!window.showSaveFilePicker
}
$('export').onclick=async()=>{
 pause();
 if(!end())return say('Add something to the timeline first');
 if(missing())return;
 let io=P.inAt!=null||P.outAt!=null;$('exportRange').disabled=!io;$('exportRange').value='all';
 finished=null;$('progress').value=0;exportNote('');exportBusy(false);$('exportRange').disabled=!io;
 $('exportScale').value='1';exportScale=1;$('modal').showModal();checkFormat()
};
async function checkFormat(){
 $('message').textContent='Checking formats…';$('start').disabled=$('exportTo').disabled=true;
 try{let f=await pickFormat(...exportSize(),exportBits(),hasAudio()),[a,b]=exportSpan();$('message').textContent=f.label+' · '+exportSize().join('×')+' · '+P.fps+' fps · '+fmt(b-a);$('start').disabled=$('exportTo').disabled=false}
 catch(e){$('message').textContent=e.message}
}
// A finished render is kept until this window closes, so saving it again never renders it again.
$('start').onclick=()=>{if(finished){download(finished.file,finished.name);exportNote('Downloaded '+finished.name+' again')}else runExport(false)};
$('exportTo').onclick=async()=>{
 if(!finished)return runExport(true);
 let {file,name,type,ext}=finished,w;
 try{
  let handle=await showSaveFilePicker({suggestedName:name,types:[{description:ext.toUpperCase()+' video',accept:{[type]:['.'+ext]}}]});
  exportBusy(true);w=await handle.createWritable();await file.stream().pipeTo(w);exportNote('Saved to '+handle.name)
 }catch(e){exportNote(e.name==='AbortError'?'Cancelled. The finished video is still here.':'Could not save there: '+e.message+' The finished video is still here.')}
 exportBusy(false)
};
$('exportRange').onchange=$('exportRate').onchange=$('exportScale').onchange=()=>{exportScale=+$('exportScale').value;finished=null;exportNote('');$('progress').value=0;exportBusy(false);$('exportRange').disabled=P.inAt==null&&P.outAt==null;checkFormat()};
$('cancel').onclick=()=>{if(rendering)stopRender=true;else $('modal').close()};
$('modal').oncancel=e=>{if(rendering){e.preventDefault();stopRender=true}};
