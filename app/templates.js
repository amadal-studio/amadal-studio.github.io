'use strict';
// Smart Templates: ordinary sequences plus a list of variables. A variable is typed data that points at safe fields
// of named layers; nothing in a template is ever executed. Inserting one always makes an independent copy.
const TYPES=['text','number','color','image','font','choice','data','path'];
const validArt=x=>!!x&&validPaths({shape:'path',base:x.base,paths:x.paths});
const CATS={num:'Numbers',text:'Text',img:'Images',path:'Signature / Path',info:'Infographics',me:'My Templates'};
const FREE_FIELDS=new Set(['text','color','color2','line','hot','font','weight','pre','unit','size','value','low','dec','file','label','format','data','chart','align','paths','by','as','cap']);
// "text", a numeric property such as "to", "key:to:-1" for the value of its last key and "keytime:to:-1" for that key's time.
const canBind=path=>typeof path==='string'&&(FREE_FIELDS.has(path)||Object.hasOwn(def,path)||Object.values(KIND).some(k=>Object.hasOwn(k,path))||/^key(time)?:\w+:-?\d+$/.test(path)&&canBind(path.split(':')[1])||/^fx:\w+:\w+$/.test(path));
function cleanValue(v,x){
 if(v.type==='number'){x=+x;return Number.isFinite(x)?clamp(x,v.min??-1e9,v.max??1e9):v.value}
 if(v.type==='color')return hexColor(x)?x:v.value;
 if(v.type==='data')return validData(x)?x.map(({label,value,color})=>({label,value,...(color?{color}:{})})):v.value;
 if(v.type==='path')return validArt(x)?{base:x.base,paths:x.paths}:v.value;
 if(v.type==='choice')return v.options.some(o=>o[0]===x)?x:v.value;
 return String(x??'').slice(0,v.type==='text'?2000:300)
}
function bindTo(c,b,v,x){
 if(typeof x==='number'&&v.type==='number')x=x*(b.mul??1)+(b.add??0);
 if(b.path.startsWith('key:')){let [,k,i]=b.path.split(':'),a=c.keys[k];if(a?.length&&finite(x))a.at(+i)[1]=x;return}
 if(b.path.startsWith('keytime:')){
  let [,k,i]=b.path.split(':'),a=c.keys[k];if(!a?.length||!finite(x))return;i=+i<0?a.length+ +i:+i;if(!a[i])return;
  a[i][0]=clamp(x,i?a[i-1][0]+.01:-1e6,a[i+1]?a[i+1][0]-.01:1e6);return
 }
 if(b.path.startsWith('fx:')){let [,type,k]=b.path.split(':');for(let f of c.fx)if(f.type===type&&k in f.p&&finite(x))f.p[k]=x;return}
 if(b.path==='file'){
  let a=assets.get(x);c.file=x||undefined;if(!x)delete c.file;
  if(a&&a.kind!=='audio'){c.kind=a.kind;c.limit=a.kind==='image'?null:a.len;c.offset=0;if(a.kind==='video')c.pictureOnly=true}else c.kind='image';return
 }
 if(v.type==='data'){if(b.path==='data')c.data=structuredClone(x);else if(b.path==='value')c.value=x.reduce((s,a)=>s+a.value,0);return}
 // New artwork keeps the place and the box of the old one.
 if(b.path==='paths'){if(c.shape!=='path')return;let f=Math.min(c.width/x.base[0],c.height/x.base[1]);Object.assign(c,structuredClone(x),{width:x.base[0]*f,height:x.base[1]*f});return}
 if(typeof c[b.path]==='number'&&!finite(x)){x=+x;if(!finite(x))return}
 c[b.path]=x
}
function setVar(u,v,x){v.value=cleanValue(v,x);for(let b of v.to)for(let c of u.clips)if(c.part===b.part)bindTo(c,b,v,v.value)}
// Project and template files come from outside, so their variables are checked before anything uses them.
const validUse=u=>!!u&&typeof u.name==='string'&&safeId(u.id||'')&&Array.isArray(u.vars)&&u.vars.length<=200&&u.vars.every(v=>v&&TYPES.includes(v.type)&&typeof v.label==='string'&&['min','max'].every(k=>v[k]===undefined||finite(v[k]))&&Array.isArray(v.to)&&v.to.every(b=>b&&typeof b.part==='string'&&canBind(b.path)&&(b.mul===undefined||finite(b.mul))&&(b.add===undefined||finite(b.add)))&&(v.type==='number'?finite(v.value):v.type==='color'?hexColor(v.value):v.type==='data'?validData(v.value):v.type==='path'?validArt(v.value):typeof v.value==='string')&&(v.type!=='choice'||Array.isArray(v.options)&&v.options.every(o=>Array.isArray(o)&&o.length===2&&o.every(s=>typeof s==='string'))));
function cleanUses(pages){for(let p of pages){if(p.use&&!validUse(p.use))delete p.use;for(let k in p.uses)if(!validUse(p.uses[k])||!p.clips.some(c=>c.use===k))delete p.uses[k];if(p.uses&&!Object.keys(p.uses).length)delete p.uses}}
// The template a clip or the open sequence belongs to: its variables and the layers they reach.
function useOf(c){
 let child=c?.ref&&[P,...P.tabs].find(s=>s.sid===c.ref);if(child?.use)return {use:child.use,page:child,clips:child.clips,clip:c};
 if(c?.use&&P.uses?.[c.use])return {use:P.uses[c.use],page:P,clips:P.clips.filter(a=>a.use===c.use)};
 if(P.use)return {use:P.use,page:P,clips:P.clips};
 return null
}

/* ---------- pages ---------- */
// Layers are listed from back to front. Each gets its own track.
function makePage(layers,{w,h,fps,len,name}){
 let page={sid:uid(),sequence:name,w,h,fps,bg:null,ratio:ratioName(w,h),marks:[],inAt:null,outAt:null,loop:false,tracks:[],clips:[]},keep=P;P=page;
 try{for(let q of layers){let r={id:uid(),type:'V',name:'V1'};page.tracks.unshift(r);let {kind='shape',at=0,for:span,fx=[],...o}=q,c=clip(kind,0,at,span??len-at,{schema:2,fx:[],keys:{},...o});c.track=r.id;c.fx=[...c.fx,...fx.map(f=>makeTemplateEffect(f,c.len))];normalize(c);page.clips.push(c)}}finally{P=keep}
 numberRows(page);page.tracks.push(laneRow('A'));return page
}
// ['Rise', delay, seconds, {parameters}, 'in' | 'out' | 'both']
function makeTemplateEffect([name,delay=0,time=.6,p={},how='in'],len){
 let f=makeEffect(name,len,time);Object.assign(f.p,p);let a=f.keys.progress;if(!a||PRESETS[name].curve==='whole')return f;
 let shape=a[0][2],back={e:'Bezier',b:[...EASE_IN]};a[0][0]=delay;a[1][0]=delay+time;a[1][2]={e:'Linear'};
 if(how==='out')f.keys.progress=[[len-time,100,back],[len,0,{e:'Linear'}]];
 if(how==='both')a.push([len-time*.8,100,back],[len,0,{e:'Linear'}]);
 return f
}
// A copy with its own ids. seqs maps the ids of nested sequences that were copied with it.
function clonePage(page,seqs=new Map()){
 let q=structuredClone(page),ids=new Map(),lanes=new Map();q.sid=uid();seqs.set(page.sid,q.sid);
 for(let r of q.tracks){let n=uid();lanes.set(r.id,n);r.id=n}
 for(let c of q.clips){let n=uid();ids.set(c.id,n);c.id=n;c.track=lanes.get(c.track);for(let f of c.fx||[])f.id=uid()}
 for(let c of q.clips){if(c.link?.id)c.link.id=ids.get(c.link.id)??null;if(c.cut){c.cut.id=uid();c.cut.from=ids.get(c.cut.from)||c.cut.from}}
 return q
}
function clonePages(pages){let seqs=new Map(),out=pages.map(p=>clonePage(p,seqs));for(let p of out)for(let c of p.clips)if(seqs.has(c.ref))c.ref=seqs.get(c.ref);return out}
const pagesUnder=(page,all=[P,...P.tabs],seen=new Set())=>{if(!page||seen.has(page.sid))return [];seen.add(page.sid);return [page,...page.clips.flatMap(c=>c.ref?pagesUnder(all.find(s=>s.sid===c.ref),all,seen):[])]};
// Duplicating a template composition also copies its contents, so editing one never changes the other.
function ownCopies(rows){
 let uses=new Map();
 for(let c of rows)if(c.use){
  if(!uses.has(c.use)){let u=[P,...P.tabs].find(p=>p.uses?.[c.use])?.uses[c.use],n=uid();uses.set(c.use,u?n:null);if(u)(P.uses??={})[n]=structuredClone(u)}
  c.use=uses.get(c.use);if(!c.use)delete c.use
 }
 for(let c of rows){let child=c.ref&&P.tabs.find(s=>s.sid===c.ref);if(!child?.use)continue;let pages=clonePages(pagesUnder(child));P.tabs.push(...pages);c.ref=pages[0].sid}
 return rows
}

/* ---------- drawing a page that is not open ---------- */
let stillFrame=false;
function renderPage(pages,at,canvas,back='#10151e'){
 let page=pages[0],keep=[P,t,g,hits,stageW,stageH,sequenceList,renderPath,playing,stillFrame,titleEdit];
 try{
  P=page;t=at;stageW=page.w;stageH=page.h;hits=[];sequenceList=pages;renderPath='still/';playing=false;stillFrame=true;titleEdit=null;g=canvas.getContext('2d');
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.fillStyle=page.bg||back;g.fillRect(0,0,canvas.width,canvas.height);paintScene(0,null)
 }finally{[P,t,g,hits,stageW,stageH,sequenceList,renderPath,playing,stillFrame,titleEdit]=keep}
}

/* ---------- library ---------- */
let mine=[],kits=[],favourites=new Set(),tplCat='all',insertAs='comp';
try{favourites=new Set(JSON.parse(localStorage.getItem('amadal-favourites'))||[]);insertAs=localStorage.getItem('amadal-insert')==='layers'?'layers':'comp'}catch{}
let libDb=null;
// A database of its own: templates and brand kits outlive any project and older versions of the app can still open theirs.
function libRun(kind,job){
 libDb??=new Promise((ok,fail)=>{let r=indexedDB.open('amadal-library',1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
 return libDb.then(d=>new Promise((ok,fail)=>{let tx=d.transaction('items',kind),r=job(tx.objectStore('items'));tx.oncomplete=()=>ok(r?.result);tx.onerror=tx.onabort=()=>fail(tx.error)}))
}
const libPut=x=>libRun('readwrite',o=>o.put(x)),libDel=id=>libRun('readwrite',o=>o.delete(id));
async function loadLibrary(){
 let all=await libRun('readonly',o=>o.getAll()).catch(()=>[]);
 mine=all.filter(x=>x.kind==='template');kits=all.filter(x=>x.kind==='brand');
 for(let k of kits)await loadKitFonts(k);renderTemplates();renderKits()
}
const allTemplates=()=>[...BUILTINS,...mine],findTemplate=id=>allTemplates().find(x=>x.id===id);
// Built-in templates are laid out for the frame they are inserted into; saved ones are resized to it.
function templatePages(tpl,w=1920,h=1080,rate=30){
 if(tpl.build){
  let vars=[],one=(id,label,type,value,o={})=>{let v={id,label,type,value,to:[],...o};vars.push(v);return v},made=tpl.build({W:w,H:h,u:Math.min(w,h)/1080,tall:h>w*1.1,add:one});
  let page=makePage(made,{w,h,fps:rate,len:tpl.len,name:tpl.name});page.use={id:tpl.id,ver:tpl.ver||1,name:tpl.name,vars};
  let u={clips:page.clips};for(let v of vars)setVar(u,v,v.value);return [page]
 }
 let pages=clonePages(tpl.pages),page=pages[0];
 if(Math.abs(page.w/page.h-w/h)>.01)pages=resizePages(pages,w,h);
 pages[0].fps=rate;pages[0].sequence=tpl.name;pages[0].use={id:tpl.id,ver:tpl.ver,name:tpl.name,vars:structuredClone(tpl.vars)};return pages
}
function addTemplate(id,at=t,lane){
 let tpl=findTemplate(id);if(!tpl)return;pause();at=Math.max(0,round(at));
 let pages=templatePages(tpl,P.w,P.h,P.fps),page=pages[0],len=round(Math.max(tick(),sequenceEnd(page)));
 remember();let rows;
 if(insertAs==='comp'){
  P.tabs.push(...pages);let c=clip('nest',0,at,len,{ref:page.sid,label:tpl.name});
  c.track=lane&&lane.type==='V'&&!lane.lock&&!P.clips.some(a=>a.track===lane.id&&a.start<at+len-.001&&a.start+a.len>at+.001)?lane.id:topLane(at,len).id;P.clips.push(c);rows=[c]
 }else{
  P.tabs.push(...pages.slice(1));let use=uid();(P.uses??={})[use]=page.use;
  rows=[...page.tracks].filter(r=>r.type==='V').reverse().flatMap(r=>page.clips.filter(c=>c.track===r.id));
  for(let c of rows){c.start+=at;c.use=use;c.track=topLane(c.start,c.len).id;P.clips.push(c)}
 }
 chooseGroup(rows,rows.at(-1).id);if(t<at||t>=at+len)t=at;refresh();$('tracks').scrollTop=0;say('Added '+tpl.name+(insertAs==='comp'?' • change it in Effect Controls':''))
}
// The highest free track above everything already playing at that time.
function topLane(at,len){
 let first=P.tracks.findIndex(r=>P.clips.some(a=>a.track===r.id&&a.start<at+len-.001&&a.start+a.len>at+.001));
 return P.tracks.slice(0,first<0?P.tracks.length:first).reverse().find(r=>r.type==='V'&&!r.lock&&!r.mute)||newTrack()
}

/* ---------- library cards: still thumbnails, one moving preview at a time ---------- */
const thumbs=new Map(),stagePages=new Map();
const thumbPages=tpl=>{let k=tpl.id+':'+(tpl.ver||1);if(!stagePages.has(k)){if(stagePages.size>12)stagePages.delete(stagePages.keys().next().value);stagePages.set(k,templatePages(tpl))}return stagePages.get(k)};
const thumbQueue=[];let thumbBusy=0,moving=null;
const thumbSeen=new IntersectionObserver(list=>{for(let e of list)if(e.isIntersecting){thumbSeen.unobserve(e.target);thumbQueue.push(e.target);thumbBusy||=requestIdleCallback(thumbWork,{timeout:400})}});
function thumbWork(idle){
 thumbBusy=0;
 while(thumbQueue.length){
  let el=thumbQueue.shift(),tpl=findTemplate(el.dataset.tpl);if(!tpl||!el.isConnected)continue;
  let k=tpl.id+':'+(tpl.ver||1),cvs=el.querySelector('canvas'),q=thumbs.get(k);
  if(!q){q=document.createElement('canvas');q.width=256;q.height=144;try{renderPage(thumbPages(tpl),tpl.poster??tpl.len*.55,q)}catch(e){console.error(tpl.id,e)}thumbs.set(k,q)}
  cvs.getContext('2d').drawImage(q,0,0);if(idle.timeRemaining()<6)break
 }
 if(thumbQueue.length)thumbBusy=requestIdleCallback(thumbWork,{timeout:400})
}
function playCard(el,force){
 stopCard();let tpl=findTemplate(el?.dataset.tpl);if(!tpl||playing||rendering||(!force&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
 let pages=thumbPages(tpl),cvs=el.querySelector('canvas'),from=performance.now(),span=Math.min(3,tpl.len),last=-1;moving={el,tpl,raf:0};let mine=moving;
 let step=now=>{
  if(moving!==mine||!el.isConnected||document.hidden||playing)return stopCard();
  let u=((now-from)/1000)%(span+.6),n=Math.floor(Math.min(u,span-.01)*24);if(n!==last){last=n;renderPage(pages,n/24,cvs)}mine.raf=requestAnimationFrame(step)
 };mine.raf=requestAnimationFrame(step)
}
function stopCard(){
 let m=moving;moving=null;if(!m)return;cancelAnimationFrame(m.raf);let q=thumbs.get(m.tpl.id+':'+(m.tpl.ver||1));if(q)m.el.querySelector('canvas').getContext('2d').drawImage(q,0,0)
}
function renderTemplates(){
 let q=$('tplSearch').value.trim().toLowerCase(),list=allTemplates().filter(x=>(tplCat==='all'||tplCat==='fav'?tplCat==='all'||favourites.has(x.id):x.cat===tplCat||tplCat==='me'&&mine.includes(x))&&(x.name+' '+(x.tags||'')+' '+(CATS[x.cat]||x.cat||'')).toLowerCase().includes(q));
 stopCard();$('tplCats').innerHTML=[['all','All'],['fav','★'],...Object.entries(CATS)].map(([k,n])=>'<button data-cat="'+k+'" class="'+(k===tplCat?'on':'')+'"'+(k==='fav'?' title="Favourites" aria-label="Favourites"':'')+'>'+n+'</button>').join('');
 $('templates').innerHTML=list.map(x=>'<div class=tpl data-tpl="'+x.id+'"><button class=tplMain draggable=true data-add-tpl="'+x.id+'" title="Click to add at the playhead, or drag to the timeline"><canvas width=256 height=144></canvas><span dir=auto>'+esc(x.name)+'</span></button><button class="tplStar'+(favourites.has(x.id)?' on':'')+'" data-star="'+x.id+'" title="Favourite" aria-label="Favourite '+esc(x.name)+'">★</button><button class=tplPlay data-play="'+x.id+'" title="Play preview" aria-label="Play preview of '+esc(x.name)+'">▶</button>'+(x.pages?'<button class=tplMenu data-edit-tpl="'+x.id+'" title="Rename, export, delete" aria-label="Manage '+esc(x.name)+'">⋯</button>':'')+'</div>').join('')||'<small>'+(tplCat==='me'?'Select layers or a nested sequence, then press Save selection.':'Nothing here yet.')+'</small>';
 for(let el of $('templates').querySelectorAll('.tpl'))thumbSeen.observe(el);
 $('insertAs').value=insertAs
}
$('tplSearch').oninput=renderTemplates;
$('tplCats').onclick=e=>{let k=e.target.dataset.cat;if(k){tplCat=k;renderTemplates()}};
$('insertAs').onchange=e=>{insertAs=e.target.value;try{localStorage.setItem('amadal-insert',insertAs)}catch{}};
$('templates').addEventListener('pointerover',e=>{let el=e.target.closest('.tpl');if(el&&moving?.el!==el&&e.pointerType!=='touch')playCard(el)});
$('templates').addEventListener('pointerleave',stopCard);
$('templates').addEventListener('focusin',e=>{let el=e.target.closest('.tpl');if(el&&e.target.matches(':focus-visible'))playCard(el)});
$('templates').addEventListener('focusout',stopCard);
$('templates').onclick=e=>{
 let b=e.target.closest('button'),d=b?.dataset;if(!d)return;
 if(d.addTpl){if(e.detail<2)addTemplate(d.addTpl)}
 if(d.play)playCard(b.closest('.tpl'),true);
 if(d.star){favourites.has(d.star)?favourites.delete(d.star):favourites.add(d.star);try{localStorage.setItem('amadal-favourites',JSON.stringify([...favourites]))}catch{}b.classList.toggle('on');if(tplCat==='fav')renderTemplates()}
 if(d.editTpl)manageTemplate(findTemplate(d.editTpl))
};
const TPLMIME='application/x-amadal-template';
$('templates').ondragstart=e=>{let k=e.target.closest?.('[data-add-tpl]')?.dataset.addTpl;if(k){stopCard();e.dataTransfer.setData(TPLMIME,k);e.dataTransfer.effectAllowed='copy'}};
function templateDrop(e){
 let k=e.dataTransfer.getData(TPLMIME);if(!k)return false;let row=e.target.closest?.('#tracks,#board');if(!row)return true;
 let r=P.tracks.find(r=>r.id===e.target.closest('.track')?.dataset.r);addTemplate(k,row.id==='board'?t:timelineTime(e.clientX),r);return true
}

/* ---------- controls of an inserted template ---------- */
const varField=(v,i,clips)=>{
 let chart=v.type==='data'&&clips.find(c=>c.kind==='chart'&&v.to.some(b=>b.part===c.part)),id='data-var="'+i+'"',l=esc(v.label);
 if(v.type==='text')return '<label>'+l+'<textarea rows="'+Math.min(4,String(v.value).split('\n').length)+'" dir=auto '+id+'>'+esc(v.value)+'</textarea></label>';
 if(v.type==='number')return '<label>'+l+'<input type=number step=any '+(v.min!=null?'min='+v.min:'')+' '+(v.max!=null?'max='+v.max:'')+' '+id+' value="'+v.value+'"></label>';
 if(v.type==='color')return '<label>'+l+'<input type=color '+id+' value="'+esc(v.value)+'"></label>';
 if(v.type==='font')return '<label>'+l+'<select '+id+'>'+fontList({font:v.value}).map(([k,n])=>'<option value="'+k+'" '+(k===esc(v.value)?'selected':'')+'>'+n+'</option>').join('')+'</select></label>';
 if(v.type==='choice')return '<label>'+l+'<select '+id+'>'+v.options.map(([k,n])=>'<option value="'+esc(k)+'" '+(k===v.value?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
 if(v.type==='image')return '<label>'+l+'<span class=row><select '+id+'><option value="">Sample picture</option>'+P.media.filter(m=>m.kind!=='audio').map(m=>'<option value="'+esc(m.key)+'" '+(m.key===v.value?'selected':'')+'>'+esc(m.name)+'</option>').join('')+(v.value&&!P.media.some(m=>m.key===v.value)?'<option selected value="'+esc(v.value)+'">Missing: '+esc(v.value.split('|')[0])+'</option>':'')+'</select><button data-pick-image="'+i+'">Choose…</button></span></label>';
 if(v.type==='path')return '<label>'+l+'<span class=row><button data-pick-art="'+i+'">Replace with an SVG…</button></span></label>';
 return '<div class=dataRows>'+l+dataRows(v.value,'data-var="'+i+'"',chart?j=>dataColor({...chart,data:v.value},j):undefined)+'</div>'
};
function templateCard(u){
 let more=moreOpen.has('Template'),roles=u.use.vars.filter(v=>v.brand),small=v=>['number','color','choice'].includes(v.type),html='',run=[];
 let flush=()=>{for(let i=0;i<run.length;i+=2)html+='<div class=pair>'+run.slice(i,i+2).join('')+'</div>';run=[]};
 u.use.vars.forEach((v,i)=>{if(small(v))run.push(varField(v,i,u.clips));else{flush();html+=varField(v,i,u.clips)}});flush();
 return '<details class="card tplCard" data-g=Template data-was=1 '+(groupOpen.get('Template')??true?'open':'')+'><summary><b dir=auto>Template · '+esc(u.use.name)+'</b><button class="more'+(more?' on':'')+'" data-more=Template>'+(more?'Less':'More')+'</button></summary><div class=body>'+html+
 '<label>Duration (s)<input type=number min=.1 step=.1 data-uselen=1 value="'+num(u.clip?u.clip.len:Math.max(...u.clips.map(c=>c.start+c.len))-Math.min(...u.clips.map(c=>c.start)),3)+'"></label>'+
 (roles.length&&kits.length?'<div class=row><select id=useKit aria-label="Brand kit">'+kits.map(k=>'<option value="'+k.id+'">'+esc(k.name)+'</option>').join('')+'</select><button data-apply-kit=1 title="Only the linked fields below change">Apply brand kit</button></div>':'')+
 (more?(roles.length?'<small>Linked to brand kits:</small>'+u.use.vars.map((v,i)=>v.brand?'<label class=check><input type=checkbox data-brandlink="'+i+'" '+(v.free?'':'checked')+'> '+esc(v.label)+' <small>('+BRAND_ROLES[v.brand]+')</small></label>':'').join(''):'')+'<p class=row><button data-tpl-save=1>Save as a new template</button></p>':'')+
 (u.clip?'<p class=row><button data-open-nest=1>Edit layers and keys</button></p>':'')+'</div></details>'
}
function editVar(el){
 let u=useOf(selected()),d=el.dataset,v=u?.use.vars[d.var];if(!v)return;
 let x=v.type==='data'?editRows(v.value,el):el.value;if(x===null||v.type==='number'&&x==='')return inspect();
 remember();setVar(u,v,x);if(v.len)setUseLength(u,v.value,true);else refresh()
}
function setUseLength(u,len,quiet){
 len=Math.max(tick(),round(len));if(!quiet)remember();let inside=u.page!==P,from=inside?0:Math.min(...u.clips.map(c=>c.start)),old=Math.max(...u.clips.map(c=>c.start+c.len))-from,d=len+(u.clip&&inside?u.clip.offset:0)-old;
 // Layers that stay to the end are stretched and their exits move with it; entrances keep their timing.
 for(let c of u.clips)if(Math.abs(c.start+c.len-from-old)<tick()*1.5){
  let was=c.len;c.len=Math.max(tick(),was+d);
  for(let [keys,z] of [[c.keys,0],...c.fx.map(f=>[f.keys,f.start])])for(let a of Object.values(keys)){
   let i=a.findIndex(k=>k[0]+z>was*.6);if(i<1||Math.abs(a.at(-1)[0]+z-was)>.05)continue;
   for(let j=i;j<a.length;j++)a[j][0]=Math.max(a[j-1][0]+.001,a[j][0]+c.len-was)
  }
 }
 if(u.clip&&inside)u.clip.len=len;refresh()
}
let imageFor=null,artFor=null;
$('artFile').onchange=async e=>{
 let f=e.target.files[0],a=artFor;e.target.value='';artFor=null;if(!f||!a)return;
 let paths=f.size<4e6?parseSvg(await f.text()):[];if(!paths.length)return say('No usable outlines in this SVG, or it is too complex');
 let u=useOf(selected());if(u?.use.id!==a.use.id)return;let {base,paths:own}=pathLayer(paths);remember();setVar(u,u.use.vars[a.i],{base,paths:own});refresh()
};
$('slotFile').onchange=async e=>{
 let f=e.target.files[0],u=imageFor;e.target.value='';imageFor=null;if(!f||!u)return;await ingest([f]);showLibrary(document.body.dataset.space==='motion'?'graphicBin':'projectBin');
 let a=assets.get(mediaKey(f));if(!a||a.kind==='audio')return say('Choose a picture or video');let now=useOf(selected());if(now?.use!==u.use&&now?.use.id!==u.use.id)return;
 remember();setVar(now,now.use.vars[u.i],a.key);refresh()
};

/* ---------- saving a template ---------- */
let building=null;
const varGuess=c=>{
 let out=[],name=clipName(c).slice(0,30),put=(label,type,path,o={})=>out.push({label,type,to:[{part:c.part,path}],value:path==='file'?'':structuredClone(c[path]),...o});
 if(c.kind==='text')put(name||'Text','text','text',{on:true});
 if(c.kind==='counter'){put('Value','number','value',{on:true});put('Unit','text','text',{on:true})}
 if(c.kind==='chart'){put('Data','data','data',{on:true});put('Unit','text','unit')}
 if(['image','video'].includes(c.kind)&&(c.file||c.slot!==undefined))put('Picture: '+(c.label||'image').replace(/\.\w+$/,'').slice(0,24),'image','file',{on:true,brand:/logo/i.test(c.label||'')?'logo':undefined});
 if(['text','counter','shape','solid','chart'].includes(c.kind)&&!openShape(c))put('Colour of '+name,'color','color',{on:c.kind!=='chart',brand:['text','counter','chart'].includes(c.kind)?'text':'accent'});
 if(c.shape==='path')out.push({label:'Artwork of '+name,type:'path',to:[{part:c.part,path:'paths'}],value:{base:c.base,paths:c.paths}});
 if(c.kind==='shape'&&(openShape(c)||c.lw>0))put('Stroke of '+name,'color','line',{brand:'accent'});
 if(['text','counter'].includes(c.kind)){put('Size of '+name,'number','size',{min:4,max:800});put('Font of '+name,'font','font',{brand:'titleFont',value:c.font||''})}
 return out
};
function saveTemplateDialog(){
 let rows=group();if(!rows.length)return say('Select layers or a nested sequence first');pause();
 let one=rows.length===1&&rows[0].ref&&P.tabs.find(s=>s.sid===rows[0].ref),pages;
 if(one)pages=clonePages(pagesUnder(one));
 else{
  let first=Math.min(...rows.map(c=>c.start)),lanes=P.tracks.filter(r=>rows.some(c=>c.track===r.id));
  let page={...formatOf(P),sid:P.sid,sequence:'Template',bg:null,marks:[],inAt:null,outAt:null,loop:false,tracks:structuredClone(lanes),clips:structuredClone(rows)};
  for(let c of page.clips){c.start-=first;delete c.use;if(c.link?.id&&!rows.some(a=>a.id===c.link.id))c.link={id:null,inv:matrixList(parentMatrix(P.clips.find(a=>a.id===c.id)))}}
  pages=clonePages([page,...rows.flatMap(c=>c.ref?pagesUnder(P.tabs.find(s=>s.sid===c.ref)):[]).filter((p,i,a)=>a.findIndex(q=>q.sid===p.sid)===i)])
 }
 let main=pages[0],used=one?.use||useOf(rows[0])?.use,old=used&&mine.find(x=>x.id===used.id);delete main.use;delete main.uses;
 let taken=new Set();for(let c of main.clips){let n=c.part&&!taken.has(c.part)?c.part:null;for(let i=1;!n;i++)if(!taken.has('layer'+i))n='layer'+i;taken.add(n);c.part=n}
 let vars=main.clips.flatMap(varGuess),had=(used?.vars||[]).filter(v=>v.to.some(b=>main.clips.some(c=>c.part===b.part)));
 // Variables of the template it came from are offered first, with their links to several layers.
 vars=[...structuredClone(had).map(v=>({...v,on:true})),...vars.filter(v=>!had.some(h=>h.to.some(b=>b.part===v.to[0].part&&b.path===v.to[0].path)))];
 building={pages,vars,old};$('tbName').value=old?.name||one?.sequence||clipName(rows[0]).slice(0,40);$('tbCat').innerHTML=Object.entries(CATS).filter(([k])=>k!=='me').map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('');$('tbCat').value=old?.cat||BUILTINS.find(b=>b.id===used?.id)?.cat||'text';
 $('tbVars').innerHTML=vars.map((v,i)=>'<div class=row><input type=checkbox data-tv="'+i+'" '+(v.on?'checked':'')+' aria-label="Expose"><input data-tn="'+i+'" value="'+esc(v.label)+'" dir=auto maxlength=60 aria-label="Name"><small>'+({text:'text',number:'number',color:'colour',image:'picture slot',font:'font',data:'data',choice:'choice',path:'artwork'})[v.type]+'</small></div>').join('')||'<small>These layers have nothing to expose. The template will still work.</small>';
 $('tbUpdate').hidden=!old;$('builder').showModal();$('tbName').select()
}
$('saveTpl').onclick=saveTemplateDialog;$('tbCancel').onclick=()=>$('builder').close();
async function finishTemplate(update){
 let b=building,name=$('tbName').value.trim();if(!b||!name)return $('tbName').focus();
 let vars=b.vars.flatMap((v,i)=>$('tbVars').querySelector('[data-tv="'+i+'"]').checked?[{...v,id:'v'+i,label:$('tbVars').querySelector('[data-tn="'+i+'"]').value.trim()||v.label}]:[]);
 // An exposed picture becomes an empty slot, so the template does not depend on this project's files.
 let n=0;for(let v of vars){delete v.on;delete v.free;if(v.type==='image'){v.value='';for(let c of b.pages[0].clips)if(v.to.some(q=>q.part===c.part&&q.path==='file')){delete c.file;c.kind='image';c.limit=null;delete c.pictureOnly;c.slot=n;c.label=v.label;if(!val(c,'boxW')){let k=Math.min(b.pages[0].w/16,b.pages[0].h/9);c.boxW=16*k;c.boxH=9*k}}n++}}
 let x={id:update?b.old.id:uid(),kind:'template',v:1,ver:update?b.old.ver+1:1,name,cat:$('tbCat').value,len:sequenceEnd(b.pages[0]),pages:b.pages,vars};
 try{await libPut(x)}catch{return say('Could not save the template on this device')}
 mine=[...mine.filter(a=>a.id!==x.id),x];building=null;$('builder').close();tplCat='me';showLibrary('graphicBin');renderTemplates();say('Saved '+name+' to My Templates')
}
$('builderForm').onsubmit=e=>{e.preventDefault();finishTemplate(e.submitter?.id==='tbUpdate')};

function manageTemplate(x){
 let m=$('tplPanel');m.innerHTML='<b dir=auto>'+esc(x.name)+'</b><label>Name<input id=tmName dir=auto maxlength=80 value="'+esc(x.name)+'"></label><label>Category<select id=tmCat>'+Object.entries(CATS).filter(([k])=>k!=='me').map(([k,n])=>'<option value="'+k+'" '+(k===x.cat?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p class=row><button data-tm=dup>Duplicate</button><button data-tm=export>Export file</button><button data-tm=del>Delete</button></p>';
 m.onchange=async()=>{x.name=$('tmName').value.trim()||x.name;x.cat=$('tmCat').value;await libPut(x);renderTemplates()};
 m.onclick=async e=>{let a=e.target.dataset.tm;if(!a)return;
  if(a==='export')download(new Blob([templateFile(x)],{type:'application/json'}),x.name.replace(/[^\p{L}\p{M}\d ._-]/gu,'')+'.amadal-template');
  if(a==='dup'){let c={...structuredClone(x),id:uid(),ver:1,name:x.name+' copy'};await libPut(c);mine.push(c)}
  if(a==='del'){if(!confirm('Delete this template? Copies already in your projects stay.'))return;await libDel(x.id);mine=mine.filter(q=>q.id!==x.id)}
  m.hidePopover();renderTemplates()};
 m.showPopover()
}
// Exported templates name no local files; pictures that were not exposed ask to be relinked by name.
const templateFile=x=>JSON.stringify({type:'amadal-template',v:1,id:x.id,ver:x.ver,name:x.name,cat:x.cat,len:x.len,vars:x.vars,pages:x.pages},null,1);
function readTemplate(text){
 let bad=why=>{throw Error(why)};if(text.length>8e6)bad('it is too large');let x;try{x=JSON.parse(text)}catch{bad('it is damaged')}
 if(x?.type!=='amadal-template'||x.v!==1)bad('it is not an Amadal template');
 if(!safeId(x.id||'')||typeof x.name!=='string'||!Array.isArray(x.pages)||!x.pages.length||x.pages.length>40||!Array.isArray(x.vars)||x.vars.length>200)bad('it is incomplete');
 for(let p of x.pages){if(!safeId(p.sid||'')||!validSide(p.w)||!validSide(p.h)||!RATES.includes(p.fps)||p.bg!=null&&!hexColor(p.bg))bad('its format is not valid');try{validate({...p,version:1,tabs:null})}catch{bad('one of its layers is not valid')}for(let c of p.clips){c.fx??=[];if(c.part!==undefined&&!/^[\w-]{1,40}$/.test(c.part)||c.ref&&!x.pages.some(q=>q.sid===c.ref))bad('one of its layers is not valid')}delete p.use;delete p.uses}
 let parts=x.pages[0].clips.map(c=>c.part);
 x.vars=x.vars.map((v,i)=>{
  if(!v||!TYPES.includes(v.type)||typeof v.label!=='string'||!Array.isArray(v.to)||!v.to.every(b=>parts.includes(b.part)&&canBind(b.path)&&(b.mul===undefined||finite(b.mul))&&(b.add===undefined||finite(b.add)))||v.type==='choice'&&!(Array.isArray(v.options)&&v.options.every(o=>Array.isArray(o)&&o.length===2&&o.every(s=>typeof s==='string')))||v.type==='data'&&!validData(v.value)||v.type==='path'&&!validArt(v.value)||v.type==='color'&&!hexColor(v.value))bad('variable '+(i+1)+' is not valid');
  let q={id:'v'+i,label:v.label.slice(0,60),type:v.type,value:v.type==='image'?'':v.value,to:v.to.map(({part,path,mul,add})=>({part,path,...(mul!==undefined?{mul}:{}),...(add!==undefined?{add}:{})}))};
  for(let k of ['min','max'])if(finite(v[k]))q[k]=v[k];if(v.options)q.options=v.options;if(v.len===true)q.len=true;if(BRAND_ROLES[v.brand])q.brand=v.brand;q.value=cleanValue(q,q.value)??'';return q
 });
 return {id:x.id,kind:'template',v:1,ver:Number.isInteger(x.ver)&&x.ver>0?x.ver:1,name:x.name.slice(0,80),cat:CATS[x.cat]?x.cat:'text',len:sequenceEnd(x.pages[0]),pages:x.pages,vars:x.vars}
}
$('loadTpl').onclick=()=>$('tplFile').click();
$('tplFile').onchange=async e=>{
 let done=[];for(let f of [...e.target.files])try{
  let text=await f.text();if(/"type"\s*:\s*"amadal-brand"/.test(text.slice(0,400))){await importKit(text);done.push(f.name);continue}
  let x=readTemplate(text);if(findTemplate(x.id)&&!confirm('You already have this template. Replace it? Cancel keeps both.'))x.id=uid();
  await libPut(x);mine=[...mine.filter(a=>a.id!==x.id),x];thumbs.clear();stagePages.clear();done.push(x.name)
 }catch(err){say('Could not import '+f.name+': '+err.message)}
 e.target.value='';if(done.length){tplCat='me';renderTemplates();say('Imported '+done.join(', '))}
};

/* ---------- brand kits ---------- */
const BRAND_ROLES={primary:'Primary colour',secondary:'Secondary colour',accent:'Accent colour',text:'Text colour',background:'Background colour',titleFont:'Title font',bodyFont:'Body font',logo:'Logo'};
const brandColors=['primary','secondary','accent','text','background'];
const toData=f=>new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function loadKitFonts(k){
 for(let f of k.files||[])try{let face=new FontFace(f.family,await (await fetch(f.data)).arrayBuffer());await face.load();document.fonts.add(face)}catch{}
}
window.kitFonts=()=>kits.flatMap(k=>(k.files||[]).map(f=>[f.family,f.family+' ('+k.name+')']));
function renderKits(){
 $('kits').innerHTML=kits.map(k=>'<div class="row kit"><span class=swatches>'+brandColors.map(c=>'<i style="background:'+esc(k.colors[c])+'"></i>').join('')+'</span><b class=grow dir=auto>'+esc(k.name)+'</b><button data-kit="'+k.id+'">Edit</button></div>').join('')||'<small>Save a client’s colours, fonts and logo once, then apply them to templates.</small>'
}
let kitNow=null;
function editKit(k){
 kitNow=k?structuredClone(k):{id:uid(),kind:'brand',v:1,name:'Brand '+(kits.length+1),colors:{primary:'#1b3a57',secondary:'#64d5e9',accent:'#ffcb63',text:'#ffffff',background:'#0f1722'},titleFont:'',bodyFont:'',files:[],logo:null};
 kitForm();$('kitDelete').hidden=$('kitExport').hidden=!k;$('kitBox').showModal()
}
function kitForm(){
 let k=kitNow,fonts=v=>[...fontList({font:v}),...k.files.map(f=>[esc(f.family),esc(f.family)])].filter(([a],i,l)=>l.findIndex(b=>b[0]===a)===i).map(([a,n])=>'<option value="'+a+'" '+(a===esc(v)?'selected':'')+'>'+n+'</option>').join('');
 $('kitBody').innerHTML='<label>Name<input data-kf=name dir=auto maxlength=60 value="'+esc(k.name)+'"></label><div class=kitColors>'+brandColors.map(c=>'<label>'+BRAND_ROLES[c].replace(' colour','')+'<input type=color data-kc="'+c+'" value="'+k.colors[c]+'"></label>').join('')+'</div><div class=pair><label>Title font<select data-kf=titleFont>'+fonts(k.titleFont)+'</select></label><label>Body font<select data-kf=bodyFont>'+fonts(k.bodyFont)+'</select></label></div><p class=row><button type=button data-kb=font>Add font file…</button><button type=button data-kb=logo>'+(k.logo?'Change logo…':'Add logo…')+'</button>'+(k.logo?'<img alt="Logo" src="'+k.logo.data+'"><button type=button data-kb=nologo>Remove</button>':'')+'</p><small>Kept on this device only. Add only fonts and logos you are allowed to use.</small>'
}
$('newKit').onclick=e=>{e.preventDefault();editKit()};$('kits').onclick=e=>{let k=kits.find(k=>k.id===e.target.dataset.kit);if(k)editKit(k)};
$('kitBody').onchange=e=>{let d=e.target.dataset;if(d.kf)kitNow[d.kf]=e.target.value;if(d.kc)kitNow.colors[d.kc]=e.target.value};
$('kitBody').onclick=e=>{let a=e.target.dataset.kb;if(a==='nologo'){kitNow.logo=null;kitForm()}else if(a){$('kitFile').accept=a==='font'?'.ttf,.otf,.woff,.woff2':'image/png,image/jpeg,image/webp,image/svg+xml';$('kitFile').dataset.what=a;$('kitFile').click()}};
$('kitFile').onchange=async e=>{
 let f=e.target.files[0];e.target.value='';if(!f||!kitNow)return;if(f.size>8e6)return say('Use a file under 8 MB');
 if(e.target.dataset.what==='logo')kitNow.logo={name:f.name,type:f.type,data:await toData(f)};
 else{let family=cleanFont(f.name.replace(/\.\w+$/,'')),x={family,data:await toData(f)};try{let face=new FontFace(family,await f.arrayBuffer());await face.load();document.fonts.add(face)}catch{return say('This font file cannot be read')}kitNow.files=[...kitNow.files.filter(a=>a.family!==family),x];kitNow.titleFont||=family}
 kitForm()
};
$('kitForm').onsubmit=async e=>{e.preventDefault();kitNow.name=kitNow.name.trim()||'Brand';await libPut(kitNow);kits=[...kits.filter(k=>k.id!==kitNow.id),kitNow];$('kitBox').close();$('kitCard').open=true;renderKits();inspect();say('Brand kit saved')};
$('kitCancel').onclick=()=>$('kitBox').close();
$('kitDelete').onclick=async()=>{if(!confirm('Delete this brand kit? Templates that already use it keep their colours.'))return;await libDel(kitNow.id);kits=kits.filter(k=>k.id!==kitNow.id);$('kitBox').close();renderKits();inspect()};
$('kitExport').onclick=()=>{let {id,name,colors,titleFont,bodyFont,files,logo}=kitNow;download(new Blob([JSON.stringify({type:'amadal-brand',v:1,id,name,colors,titleFont,bodyFont,files,logo})],{type:'application/json'}),name.replace(/[^\p{L}\p{M}\d ._-]/gu,'')+'.amadal-brand')};
async function importKit(text){
 let x=JSON.parse(text),data=v=>typeof v==='string'&&/^data:[\w.+/-]*;base64,[A-Za-z0-9+/=]*$/.test(v);
 if(x.v!==1||!safeId(x.id||'')||typeof x.name!=='string'||!brandColors.every(c=>hexColor(x.colors?.[c]))||!(x.files||[]).every(f=>typeof f.family==='string'&&data(f.data))||x.logo&&!data(x.logo.data))throw Error('it is not a valid brand kit');
 let k={id:kits.some(k=>k.id===x.id)?uid():x.id,kind:'brand',v:1,name:x.name.slice(0,60),colors:Object.fromEntries(brandColors.map(c=>[c,x.colors[c]])),titleFont:cleanFont(x.titleFont||''),bodyFont:cleanFont(x.bodyFont||''),files:(x.files||[]).map(f=>({family:cleanFont(f.family),data:f.data})),logo:x.logo?{name:String(x.logo.name).slice(0,120),type:String(x.logo.type),data:x.logo.data}:null};
 await libPut(k);kits.push(k);await loadKitFonts(k);renderKits()
}
async function applyKit(u,k){
 let list=u.use.vars.filter(v=>v.brand&&!v.free),logo=null;if(!list.length)return say('No linked fields in this template');
 if(k.logo&&list.some(v=>v.brand==='logo'))try{let b=await (await fetch(k.logo.data)).blob(),a=await loadAsset(new File([b],k.logo.name,{type:k.logo.type}));listMedia(a);await keepReference(a);renderBin();logo=a.key}catch{say('The logo could not be read')}
 remember();for(let v of list){let x=v.brand==='logo'?logo:v.brand.endsWith('Font')?k[v.brand]:k.colors[v.brand];if(x!=null)setVar(u,v,x)}
 refresh();say(k.name+' applied to '+list.length+' linked fields')
}

/* ---------- clicks from Effect Controls ---------- */
function templateClick(e,c,d){
 let u=useOf(c);if(!u)return false;
 if(d.var!==undefined&&(d.addRow||d.dropRow!==undefined)){editVar(e.target.closest('button'));return true}
 if(d.pickImage!==undefined){imageFor={use:u.use,i:+d.pickImage};$('slotFile').click();return true}
 if(d.pickArt!==undefined){artFor={use:u.use,i:+d.pickArt};$('artFile').click();return true}
 if(d.applyKit){applyKit(u,kits.find(k=>k.id===$('useKit').value));return true}
 if(d.tplSave){saveTemplateDialog();return true}
 return false
}
function templateChange(el){
 let d=el.dataset,u=useOf(selected());if(!u)return false;
 if(d.var!==undefined){editVar(el);return true}
 if(d.uselen){if(+el.value>0)setUseLength(u,+el.value);return true}
 if(d.brandlink!==undefined){remember();let v=u.use.vars[d.brandlink];if(el.checked)delete v.free;else v.free=true;refresh();return true}
 return el.id==='useKit'
}
