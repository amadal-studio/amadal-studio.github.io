'use strict';
// Projects live in IndexedDB on this device. Project files (.amadal) are separate, explicit copies.
const APP_VERSION='0.10.0';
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
function persist(){
 if(readOnly)return;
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
 if(!mine){readOnly=true;claimed=null;saveNote('Open in another tab • not saving here',true)}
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
$('fresh').onclick=()=>blank(project());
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
 fileHandle=handle;unsaved=true;await flush();say('Saved to '+handle.name+' • keep your original media')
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
$('save').onclick=()=>saveProject();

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
async function firstProject(){
 let read=async()=>{
  try{let pid=localStorage.getItem('amadal-last'),r=pid&&await dbGet('projects',pid);if(r){let p=JSON.parse(r.data);validate(p);await keepOriginal(r,p).catch(()=>{});fileHandle=r.handle||null;return p}}catch{}
  // First start of this version: take over the project the old version kept, and leave that copy untouched.
  try{let p=JSON.parse(localStorage.getItem(cacheKey));validate(p);return p}catch{}
 };
 P=await read();if(!P)example();
 P.pid??=uid();await claim(P.pid)
}
