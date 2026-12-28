'use strict';
// Effect Controls, the Effects library, layer lanes in the timeline and keyframe selection.
const keySel=new Set(),openTracks=new Set(),groupOpen=new Map(),moreOpen=new Set();
let motionDrag=null,effectClipboard=[],keyClipboard=null;
const LANE=22,RULER=25,TRACK=39,NAMES=105;
const usable=c=>!['audio','clear'].includes(c.kind);
const num=(v,d=2)=>+(+v).toFixed(d);

/* ---------- effect instances ---------- */
function applyEffect(name,rows){
 rows=rows.filter(c=>usable(c)&&!track(c).lock);
 if(!rows.length)return say('Select an unlocked visual clip');
 pause();remember();
 for(let c of rows){let f=makeEffect(name,c.len);c.fx.push(f);groupOpen.set('fx'+f.id,true)}
 for(let c of rows)openTracks.add(c.track);
 refresh();say(name+' added to '+rows.length+(rows.length>1?' clips':' clip'))
}
function clearEffects(rows,looks){
 rows=rows.filter(c=>usable(c)&&!track(c).lock);if(!rows.length)return say('Select a visual clip');
 pause();remember();
 for(let c of rows){
  c.fx=c.fx.filter(f=>looks?!LOOKS.includes(f.name):!MOTIONS.includes(f.name));
  if(looks)for(let k of ['light','contrast','sat','blur','opacity','top','bottom']){c[k]=def[k];delete c.keys[k]}
 }
 refresh();say(looks?'Look reset':'Motion effects removed')
}
function effectAction(c,f,act){
 let i=c.fx.indexOf(f);
 if(act==='copy'){effectClipboard=[structuredClone(f)];inspect();return say('Copied '+f.name)}
 remember();
 if(act==='up'&&i>0)c.fx.splice(i-1,0,...c.fx.splice(i,1));
 if(act==='down'&&i<c.fx.length-1)c.fx.splice(i+1,0,...c.fx.splice(i,1));
 if(act==='dup'){let copy={...structuredClone(f),id:uid()};c.fx.splice(i+1,0,copy)}
 if(act==='del')c.fx.splice(i,1);
 if(act==='reset')Object.assign(f,makeEffect(f.name,c.len),{id:f.id,on:f.on});
 if(act==='toggle')f.on=!f.on;
 refresh()
}
function pasteEffects(rows){
 if(!effectClipboard.length)return say('Copy an effect first');
 rows=rows.filter(c=>usable(c)&&!track(c).lock);if(!rows.length)return;
 remember();for(let c of rows)c.fx.push(...effectClipboard.map(f=>({...structuredClone(f),id:uid()})));
 refresh();say('Pasted to '+rows.length+(rows.length>1?' clips':' clip'))
}
// Write ordinary progress keys for an entrance, an exit or both.
function directEffect(c,f,how){
 let end=Math.min(effectEnd(c,f),c.len)-f.start,old=f.keys.progress||[],d=Math.min(end/(how==='both'?2:1),Math.abs((old[1]?.[0]??.65)-(old[0]?.[0]??0))||.65),out=[1/3,0,2/3,0];
 let a=how!=='out'?[[0,0,{e:'Bezier',b:[...EASE_OUT]}],[d,100,{e:'Hold'}]]:[];
 if(how!=='in')a.push([end-d,100,{e:'Bezier',b:out}],[end,0,{e:'Linear'}]);
 if(how==='both'&&end-d-d<.02)a.splice(1,1);
 remember();f.keys.progress=a;refresh()
}
// Keep the animation where it is when only the start of an effect moves.
function moveEffectStart(f,start){let d=start-f.start;if(f.len!=null)f.len=Math.max(tick(),f.len-d);f.keys=shiftKeys(f.keys,d);f.start=start}

/* ---------- effects library ---------- */
function librarySearch(){
 let q=$('fxSearch').value.trim().toLowerCase(),match=n=>n.toLowerCase().includes(q);
 let item=(n,tag)=>match(n)?'<button class=fxItem draggable=true data-fx="'+esc(n)+'"><small>'+tag+'</small> '+esc(n)+'</button>':'';
 let act=(n,k)=>match(n)?'<button data-clear="'+k+'"><small>×</small> '+n+'</button>':'';
 let looks=LOOKS.map(n=>item(n,'FX')).join('')+act('Reset look','look'),motions=MOTIONS.map(n=>item(n,'↗')).join('')+act('Remove motion','motion');
 let cuts=Object.entries(CUTS).filter(([,k])=>match(k.label)).map(([k,d])=>'<button class=fxItem draggable=true data-cutadd="'+k+'"><small>'+d.icon+'</small> '+d.label+'</button>').join('');
 $('fxResults').innerHTML=(cuts&&'<h4>TRANSITIONS</h4><p>Drag onto a cut where two clips touch, or click to use the cut nearest the playhead.</p>'+cuts)+(looks&&'<h4>LOOK</h4>'+looks)+(motions&&'<h4>MOTION</h4>'+motions)||'<small>No matches</small>'
}
$('fxSearch').oninput=librarySearch;
$('fxResults').onclick=e=>{
 // The second click of a double-click is not a second effect.
 let b=e.target.closest('button');if(!b||e.detail>1)return;
 if(b.dataset.cutadd)applyCut(b.dataset.cutadd);else if(b.dataset.clear)clearEffects(group(),b.dataset.clear==='look');else applyEffect(b.dataset.fx,group())
};
const FXMIME='application/x-amadal-effect';
$('fxResults').ondragstart=e=>{
 let k=e.target.closest?.('[data-cutadd]')?.dataset.cutadd;if(k){e.dataTransfer.setData(CUTMIME,k);e.dataTransfer.effectAllowed='copy';e.target.classList.add('dragging');return}
 let n=e.target.closest?.('[data-fx]')?.dataset.fx;if(!n)return;
 e.dataTransfer.setData(FXMIME,n);e.dataTransfer.effectAllowed='copy';e.target.classList.add('dragging')
};
$('fxResults').ondragend=e=>e.target.classList?.remove('dragging');
let dropNodes=[];
function markDrop(nodes){for(let n of dropNodes)n.classList.remove('dropOk');dropNodes=(nodes||[]).filter(Boolean);for(let n of dropNodes)n.classList.add('dropOk')}
// Which clips would receive an effect dropped here: the clip under the pointer, or the whole selection if it is part of one.
function dropTargets(e){
 let el=e.target.closest?.('.clip,#board,#inspector'),c;
 if(!el)return [];
 if(el.id==='board'){let [x,y]=point(e);c=[...hits].reverse().find(a=>!track(a.c).lock&&localPoint(a,x,y).every(n=>Math.abs(n)<=.5))?.c}
 else c=el.id==='inspector'?selected():P.clips.find(a=>a.id===el.dataset.id);
 if(!c||track(c).lock||!usable(c))return [];
 let rows=group();
 return (rows.length>1&&rows.includes(c)?rows:[c]).filter(usable)
}
function effectOver(e){
 if(!e.dataTransfer?.types.includes(FXMIME))return;
 let rows=dropTargets(e);
 e.dataTransfer.dropEffect=rows.length?'copy':'none';
 markDrop([...rows.map(c=>$('inner').querySelector('[data-id="'+c.id+'"]')),rows.length&&e.target.closest('#board,#inspector')])
}
function effectDrop(e){
 let name=e.dataTransfer.getData(FXMIME);if(!name)return false;
 let rows=dropTargets(e);
 if(!Object.hasOwn(PRESETS,name)||!rows.length){say('Drop the effect on an unlocked visual clip');return true}
 if(rows.length===1)chooseGroup(rows,rows[0].id);
 if(!active(rows[0]))t=rows[0].start;
 applyEffect(name,rows);return true
}

/* ---------- Effect Controls ---------- */
const keyShape=k=>easeOf(k)==='Hold'?' hold':'';
function keyDots(p,scale){
 let a=p.keys[p.k]||[];
 return a.map((k,i)=>{let z=k[0]+p.zero;return z<-.001||z>p.c.len+.001?'':'<i class="kf'+keyShape(k)+(keySel.has(k)?' on':'')+'" data-kf="'+i+'" data-path="'+p.path+'" style="left:'+scale(z)+'" title="'+num(k[1]*p.unit)+' at '+num(z)+' s"></i>'}).join('')
}
/* What each card shows is split in two: the everyday controls, and the rest behind its More button. */
const keepPanel=()=>{try{localStorage.setItem('amadal-panel',JSON.stringify({open:[...groupOpen].filter(([k])=>!k.startsWith('fx')),more:[...moreOpen]}))}catch{}};
try{let q=JSON.parse(localStorage.getItem('amadal-panel'));for(let [k,v] of q?.open||[])groupOpen.set(k,!!v);for(let k of q?.more||[])moreOpen.add(k)}catch{}
const ecAt=z=>'calc(('+z+' - var(--a))*var(--k)*1%)';
function propRow(c,path){
 let p=propOf(c,path),a=p.keys[p.k]||[],label=esc(p.label),keyed=a.length>0;
 return '<div class="prop'+(keyed?'':' off')+(path===graphPath?' active':'')+'" data-row="'+path+'"><button class="watch '+(keyed?'on':'')+'" data-watch="'+path+'" title="Turn animation on or off">◴</button><span data-scrub="'+path+'" title="'+label+' • drag to change">'+label+'</span><input aria-label="'+label+'" id="prop'+path+'" type=number step=any data-path="'+path+'" value="'+num(propValue(p)*p.unit)+'"><button data-prev="'+path+'" title="Previous key">‹</button><button class=diamond data-key="'+path+'" title="Add or remove a key at the playhead">◇</button><button data-next="'+path+'" title="Next key">›</button><button class="curveBtn'+(keyed?' on':'')+'" data-curve="'+path+'" title="'+(keyed?'Open the curve of '+label:'Animate '+label+' and open its curve')+'">∿</button><button data-reset="'+path+'" title="Reset value and keys">↺</button><div class=lane data-lane="'+path+'">'+keyDots(p,ecAt)+'</div></div>'
}
const rows=(c,list)=>list.map(k=>propRow(c,k)).join('');
function card(c,name,basic,more='',open=true){
 let adv=more&&moreOpen.has(name),on=groupOpen.get(name)??open;
 return '<details class=card data-g="'+name+'" data-was="'+(on?1:0)+'" '+(on?'open':'')+'><summary><b>'+name+'</b>'+(more?'<button class="more'+(adv?' on':'')+'" data-more="'+name+'" aria-pressed='+!!adv+'>'+(adv?'Less':'More')+'</button>':'')+'</summary><div class=body>'+basic+(adv?more:'')+'</div></details>'
}
// The parameters an effect shows before More is pressed.
const MAIN={color:['light','contrast','sat'],letterbox:['top','bottom'],blur:['radius'],ghost:['amount'],unfold:['amount'],float:['amount','period'],rock:['amount','period'],pulse:['amount','period']};
const mainParams=f=>{let all=FX[f.type].params;return [...new Set([...(MAIN[f.type]||[STRENGTH[f.type]]),'direction'])].filter(k=>all[k])};
const mirror=b=>[1-b[2],1-b[3],1-b[0],1-b[1]],sameCurve=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<.01);
const FX_EASES={'Ease out':EASE_OUT,'Ease in and out':CURVES.Smooth,'Ease in':EASE_IN,Linear:CURVES.Linear,Overshoot:[.34,1.56,.64,1]};
// An effect's animation, read from its progress keys: how long one move takes and how it eases.
function fxMove(f){
 let a=f.keys.progress;if(!a||a.length<2)return null;
 let segs=[];for(let i=0;i<a.length-1;i++)if(a[i][1]!==a[i+1][1])segs.push(i);if(!segs.length)return null;
 let curve=i=>{let b=easeOf(a[i])==='Hold'?null:curveOf(a[i]);return b&&(a[i+1][1]<a[i][1]?mirror(b):b)},first=curve(segs[0]);
 let ease=first&&segs.every(i=>curve(i)&&sameCurve(curve(i),first))?Object.keys(FX_EASES).find(k=>sameCurve(FX_EASES[k],first)):null;
 return {a,segs,time:a[segs[0]+1][0]-a[segs[0]][0],ease}
}
function quickEdit(c,f,what,v){
 let m=fxMove(f);if(!m)return;remember();
 if(what==='ease'){if(FX_EASES[v])for(let i of m.segs){let b=m.a[i+1][1]<m.a[i][1]?mirror(FX_EASES[v]):[...FX_EASES[v]];m.a[i][2]=v==='Linear'?{e:'Linear'}:v==='Ease in and out'?{e:'Smooth'}:{e:'Bezier',b}}}
 else{
  // An entrance keeps its start and an exit keeps its end; other parameters stretch along with them.
  let end=Math.min(effectEnd(c,f),c.len)-f.start,n=m.segs.length,want=clamp(round(v),tick(),Math.max(tick(),end/n));
  let falling=m.a[1][1]<m.a[0][1],from=m.a[0][0],to=m.a.at(-1)[0];
  if(n===1){let k=want/m.time,pin=falling?to:from;for(let list of Object.values(f.keys))for(let q of list)if(q[0]>=from-.001&&q[0]<=to+.001)q[0]=pin+(q[0]-pin)*k}
  else{m.a[m.segs[0]+1][0]=m.a[m.segs[0]][0]+want;m.a[m.segs.at(-1)][0]=m.a[m.segs.at(-1)+1][0]-want;m.a.sort((x,y)=>x[0]-y[0])}
 }
 refresh()
}
function effectBox(c,f){
 let d=FX[f.type],end=effectEnd(c,f),key='fx:'+f.type,adv=moreOpen.has(key),on=groupOpen.get('fx'+f.id)??c.fx.length<4;
 let tool=(act,sign,title)=>'<button data-act="'+act+'" title="'+title+'" aria-label="'+title+' '+esc(f.name)+'">'+sign+'</button>';
 let time=(k,label,v,extra='')=>'<label>'+label+'<input type=number step=.1 data-ft="'+k+'" value="'+v+'" '+extra+'></label>',m=d&&fxMove(f),main=d?mainParams(f):[],rest=d?Object.keys(d.params).filter(k=>!main.includes(k)&&k!=='progress'):[];
 return '<details class="fx'+(f.on?'':' off')+'" data-g="fx'+f.id+'" data-was="'+(on?1:0)+'" data-fx="'+f.id+'" '+(on?'open':'')+'><summary><input type=checkbox data-act=toggle aria-label="Enable '+esc(f.name)+'" '+(f.on?'checked':'')+'><b>'+esc(f.name)+'</b><button class="more'+(adv?' on':'')+'" data-more="'+key+'" aria-pressed='+adv+'>'+(adv?'Less':'More')+'</button>'+tool('del','✕','Delete')+'</summary><div class=body>'+
 (d?'<div class=laneRow title="When the effect is active. Drag it, or its ends."><div class=laneBox data-box="'+f.id+'">'+spanBar(c,f,ecAt)+'</div></div>'+
 (d.params.progress?'<div class=quick>'+(m?'<label>Duration (s)<input type=number step=.05 min=.03 data-quick=time value="'+num(m.time,3)+'"></label><label>Easing<select data-quick=ease>'+(m.ease?'':'<option>Custom curve</option>')+Object.keys(FX_EASES).map(k=>'<option '+(k===m.ease?'selected':'')+'>'+k+'</option>').join('')+'</select></label>':'')+'</div><div class=row><span class=seg><button data-dir=in title="Animate at the start">In</button><button data-dir=out title="Animate at the end">Out</button><button data-dir=both>In + Out</button></span></div>':'')+
 rows(c,main.map(k=>f.id+'.'+k))+(d.params.progress?propRow(c,f.id+'.progress'):'')+
 (adv?rows(c,rest.map(k=>f.id+'.'+k))+'<div class=fxTime>'+time('start','Start s',num(f.start,3))+time('len','Duration',num(end-f.start,3))+time('end','End',num(end,3))+time('fadeIn','Fade in',num(f.fadeIn),'min=0')+time('fadeOut','Fade out',num(f.fadeOut),'min=0')+'</div>'+
 '<div class=row><label class=grow title="Outside its time range the effect keeps its first or last state"><input type=checkbox data-ft=hold '+(f.hold?'checked':'')+'> Hold before and after</label>'+(f.len!=null?'<button data-act=full>Whole clip</button>':'')+'</div><div class=row>'+tool('up','▲','Move up')+tool('down','▼','Move down')+tool('dup','Duplicate','Duplicate')+tool('copy','Copy','Copy effect')+tool('reset','Reset','Reset')+'</div>':'')
 :'<small>This effect needs a newer version of Amadal Studio.</small>')+'</div></details>'
}
function spanBar(c,f,scale){
 let a=clamp(f.start,0,c.len),b=clamp(effectEnd(c,f),0,c.len);
 return '<div class="span'+(f.on?'':' off')+'" data-span="'+f.id+'" style="left:'+scale(a)+';width:calc('+scale(b)+' - '+scale(a)+')"><i data-side=left style="left:0"></i>'+esc(f.name)+'<i data-side=right style="right:0"></i></div>'
}
function selectedKeys(c=selected()){
 let list=[];
 if(c&&keySel.size)for(let path of allPaths(c)){let p=propOf(c,path);for(let k of p.keys[p.k]||[])if(keySel.has(k))list.push({p,k})}
 return list
}
const easeButtons=()=>'<span class=easeRow>'+Object.entries(KEY_EASES).map(([k,v])=>'<button data-ease="'+k+'" title="'+v+' for the selected keys'+({easy:' (F9)',in:' (Shift+F9)',out:' (Ctrl+F9)'}[k]||'')+'">'+v+'</button>').join('')+'</span>';
const keyFields=(p,k)=>'<label>Time s <input type=number step=.001 data-kt=time value="'+num(k[0]+p.zero,3)+'"></label><label>Frame <input type=number step=1 data-kt=frame value="'+Math.round((k[0]+p.zero)*fps())+'"></label><label>Value <input type=number step=any data-kt=value value="'+num(k[1]*p.unit,3)+'"></label>';
function keyBar(c){
 let list=selectedKeys(c);if(!list.length)return '';
 let {p,k}=list[0],one=list.length===1,ease=list.every(a=>easeOf(a.k)===easeOf(k))?easeOf(k):'';
 return '<div id=keyBar><div class=row><b class=grow>'+(one?esc((p.fx?p.fx.name+' · ':'')+p.label):list.length+' keys selected')+'</b><button data-curve="'+p.path+'">∿ Graph</button><button data-keys=copy>Copy</button><button data-keys=del>Delete</button></div><div class=row>'+(one?keyFields(p,k):'')+'<label>Curve to next key <select data-kt=ease>'+(ease?'':'<option value="">Mixed</option>')+EASES.map(e=>'<option '+(e===ease?'selected':'')+'>'+e+'</option>').join('')+'</select></label></div>'+easeButtons()+'</div>'
}

/* ---------- the clip's own time ruler ---------- */
const ecView={id:null,a:0,b:1};
function ecRange(c){
 if(ecView.id!==c.id||ecView.b>c.len+1e-6&&ecView.a>0||ecView.whole)Object.assign(ecView,{id:c.id,a:0,b:c.len,whole:true});
 return [ecView.a,Math.min(ecView.b,c.len)]
}
function setEcRange(c,a,b){
 let min=Math.min(c.len,4/fps()),w=clamp(b-a,min,c.len);a=clamp(a,0,c.len-w);
 Object.assign(ecView,{id:c.id,a,b:a+w,whole:w>=c.len-1e-6});ecPaint(c)
}
function ecZoom(c,k,at=t-c.start){let [a,b]=ecRange(c);at=clamp(at,a,b);setEcRange(c,at-(at-a)*k,at+(b-at)*k)}
function ecPaint(c){
 let b=$('inspector'),[l,r]=ecRange(c),w=$('ecRuler')?.clientWidth;if(!w)return;
 b.style.setProperty('--a',l);b.style.setProperty('--k',100/(r-l));
 let step=[1,2,5,10].map(n=>n/fps()).concat(.5,1,2,5,10,15,30,60,120,300,600).find(s=>s/(r-l)*w>=52)||1200,html='';
 for(let i=Math.ceil(l/step-1e-6);i*step<=r+1e-6;i++)html+='<span style="--z:'+i*step+'">'+(step<1?stamp(i*step):fmt(i*step))+'</span>';
 $('ecRuler').innerHTML=html+'<b title="Drag to move the playhead"></b>';
 let bar=$('ecNav').firstChild;bar.style.left=100*l/c.len+'%';bar.style.width=100*(r-l)/c.len+'%'
}
function navDown(e,c){
 e.preventDefault();let b=$('ecNav').getBoundingClientRect(),[l,r]=ecRange(c),side=e.target.dataset.end;
 motionDrag={kind:'nav',c,l,r,side,x:e.clientX,scale:b.width/c.len};try{$('inspector').setPointerCapture(e.pointerId)}catch{}
}
function navMove(e,m){let d=(e.clientX-m.x)/m.scale;setEcRange(m.c,m.side==='r'?m.l:Math.min(m.l+d,m.side==='l'?m.r-4/fps():Infinity),m.side==='l'?m.r:Math.max(m.r+d,m.side==='r'?m.l+4/fps():-Infinity))}
$('inspector').addEventListener('wheel',e=>{
 let c=selected(),lane=e.target.closest('.lane,.laneBox,#ecRuler,#ecNav');if(!c||!lane||!(e.ctrlKey||e.metaKey||e.shiftKey||e.deltaX))return;
 e.preventDefault();let [l,r]=ecRange(c),b=$('ecRuler').getBoundingClientRect();
 if(e.ctrlKey||e.metaKey)ecZoom(c,1.2**Math.sign(e.deltaY),l+(e.clientX-b.left)/b.width*(r-l));
 else{let d=(e.deltaX||e.deltaY)/b.width*(r-l);setEcRange(c,l+d,r+d)}
},{passive:false});
const markActive=()=>{for(let el of $('inspector').querySelectorAll('.prop'))el.classList.toggle('active',el.dataset.row===graphPath)};
const hasMore=()=>['Motion','Shape','Text','Clip & timing'].concat(Object.keys(FX).map(k=>'fx:'+k));
// Buttons that change the panel, not the project.
function panelClick(e,c,d){
 if(d.more){e.preventDefault();moreOpen.has(d.more)?moreOpen.delete(d.more):moreOpen.add(d.more);if(!d.more.startsWith('fx:'))groupOpen.set(d.more,true);else groupOpen.set('fx'+e.target.closest('[data-fx]').dataset.fx,true);keepPanel();inspect();return true}
 if(d.level){moreOpen.clear();if(d.level==='all')for(let k of hasMore())moreOpen.add(k);keepPanel();inspect();return true}
 if(d.panel==='reset'){moreOpen.clear();groupOpen.clear();keepPanel();inspect();say('Effect Controls layout reset');return true}
 if(d.ec){d.ec==='fit'?setEcRange(c,0,c.len):ecZoom(c,d.ec==='in'?.6:1/.6);return true}
 if(d.ease){easeKeys(d.ease);return true}
 if(d.curve){
  let p=propOf(c,d.curve);
  if(!p.keys[p.k]?.length){remember();writeProp(p,propValue(p),true);refresh();say('Added a key • move the playhead and add another to make a curve')}
  openGraph(d.curve);return true
 }
 return false
}
function inspect(){
 let c=selected(),b=$('inspector'),top=b.scrollTop;
 $('autoKey').className=P.auto?'on':'';$('autoKey').setAttribute('aria-pressed',!!P.auto);
 if(c&&cutSel===c.id&&c.cut){b.innerHTML=cutPanel(c);return}
 if(!c||track(c).lock){b.innerHTML='<div id=ecHead><h3>Effect Controls</h3></div><small>'+(c?'This track is locked.':'Select a clip to edit it.')+'</small>';return}
 if(simpleOn){b.innerHTML=simplePanel(c);b.scrollTop=top;showValues();return}
 let input=(k,label,type='number',attrs='')=>'<label>'+label+'<input id="prop'+k+'" data-k="'+k+'" type="'+type+'" '+attrs+' value="'+esc(c[k])+'" dir="auto"></label>',check=(k,label)=>'<label class=grow><input type=checkbox data-k="'+k+'" '+(c[k]?'checked':'')+'> '+label+'</label>',pick=(k,label,list)=>'<label>'+label+'<select data-k="'+k+'">'+list.map(([v,n])=>'<option value="'+v+'" '+(String(c[k]??list[0][0])===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label>';
 let u=useOf(c),all=hasMore().every(k=>moreOpen.has(k));
 let html='<div id=ecHead><div class=row><h3 title="Effect Controls">'+esc(clipName(c))+'</h3><span class=seg><button data-simple=1>Simple</button><button data-simple=0 class=on aria-pressed=true>Advanced</button></span><button data-level="'+(all?'basic':'all')+'" title="Show or hide the less common settings of every group">'+(all?'Less':'All')+'</button><button data-panel=reset title="Reset this panel to its default layout" aria-label="Reset panel layout">↺</button></div>'+
 '<div class=row><input id=ecTime aria-label="Playhead time" title="Playhead time. Type m:ss:frames, seconds, or +10 frames" autocomplete=off><small class=grow id=ecLocal></small><button data-ec=out title="Zoom out (Ctrl+wheel)">−</button><button data-ec=in title="Zoom in (Ctrl+wheel)">＋</button><button data-ec=fit title="Show the whole clip">Fit</button></div><div id=ecRuler></div><div id=ecNav title="Drag to scroll, drag the ends to zoom"><i><u data-end=l style="left:0"></u><u data-end=r style="right:0"></u></i></div></div>'+
 (graphOpen?'':keyBar(c))+(u?templateCard(u):'')+(c.ref&&!u?.clip?'<button data-open-nest="1">Open '+esc(c.label)+'</button>':'');
 if(['text','counter'].includes(c.kind))html+=card(c,'Text',(c.kind==='text'?'<label>Text<textarea id=proptext data-k=text rows=2 dir=auto>'+esc(c.text)+'</textarea></label>':input('text','Suffix','text')+input('value','Target')+propRow(c,'count'))+'<div class=pair>'+input('size','Font size')+input('color','Fill','color')+'</div>'+(c.kind==='text'&&(c.keys.reveal?.length||c.reveal<100)?propRow(c,'reveal'):''),textMore(c,input,check,pick));
 if(c.kind==='shape'){
  let line=openShape(c),r=c.shape==='rect',strokes='<div class=pair>'+input('line','Stroke','color')+(line?'<span></span>':'')+'</div>'+propRow(c,'lw');
  html+=card(c,'Shape',(line?'':'<div class=pair>'+input('color','Fill','color')+input('line','Stroke','color')+'</div>')+(line?strokes:'')+rows(c,isLine(c)?['width',...(c.shape==='arrow'?['head']:[])]:['width','height',...(c.shape==='polygon'?['sides']:c.shape==='star'?['tips','inner']:[]),...(['ellipse','path'].includes(c.shape)||c.corners&&r?[]:['rad']),...(c.corners&&r?['r1','r2','r3','r4']:[]),'lw'].filter(k=>!line||k!=='lw'))+(c.shape==='path'?'<div class=row><button data-path-edit=1>Edit points</button><small>Alt-click removes a point</small></div>':''),
   (r?'<div class=row>'+check('corners','Individual corners')+'</div>':'')+rows(c,[...(line?[]:['fillA']),'lineA','dash','gap','from','to','shift',...(c.shape==='arrow'?[]:['head']),'shadow'])+'<div class=pair>'+pick('cap','Line ends',[['round','Round'],['butt','Flat'],['square','Square']])+pick('marker','Tip',c.shape==='arrow'?[['arrow','Arrow'],['dot','Dot']]:[['','None'],['dot','Dot'],['arrow','Arrow']])+'</div>'+(line?'':'<div class=row><label class=grow><input type=checkbox data-fill2 '+(c.color2?'checked':'')+'> Gradient</label></div>'+(c.color2?'<div class=pair>'+input('color2','Second colour','color')+pick('grad','Direction',[['90','Down'],['0','Right'],['45','Diagonal']])+'</div>':'')))
 }
 if(c.kind==='chart')html+=chartCard(c,input,pick);
 if(['image','video'].includes(c.kind))html+=frameCard(c);
 if(['path','solid'].includes(c.kind))html+=input('color','Fill','color');
 if(usable(c)){
  let parents=P.clips.filter(a=>a!==c&&usable(a)&&!followsClip(a,c.id));
  html+=card(c,'Motion',rows(c,['x','y','scale',...(c.uniform?[]:['wide','high']),'angle','opacity']),
   '<div class=row>'+check('uniform','Link Scale X and Y')+'</div>'+rows(c,['ax','ay'])+
   (parents.length||c.link?'<label>Parent<select data-parent><option value="">None</option>'+parents.map(a=>'<option value="'+a.id+'" '+(c.link?.id===a.id?'selected':'')+'>'+esc(track(a).name+' · '+clipName(a))+'</option>').join('')+'</select></label>':'')+
   '<label>Blend mode<select data-k="blend">'+['source-over','multiply','screen','overlay','soft-light','darken','lighten','difference','lighter'].map(m=>'<option value="'+m+'" '+(c.blend===m?'selected':'')+'>'+(m==='source-over'?'Normal':m)+'</option>').join('')+'</select></label>'+(c.kind==='nest'?'<label class=row><input type=checkbox data-nestframe '+(c.frame==='parent'?'checked':'')+'> Use this sequence’s frame instead of its own</label>':''));
  let changed=ks=>ks.some(k=>c[k]!==def[k]||c.keys[k]?.length);
  let look=['light','contrast','sat','blur','soft'],crop=['left','top','right','bottom'];
  html+='<div id=fxTools><b>Effects</b><select data-addfx aria-label="Add effect"><option value="">＋ Add effect…</option><optgroup label="Look">'+LOOKS.map(n=>'<option>'+esc(n)+'</option>').join('')+'</optgroup><optgroup label="Motion">'+MOTIONS.map(n=>'<option>'+esc(n)+'</option>').join('')+'</optgroup></select>'+(c.fx.length?'<button data-fxall=copy>Copy all</button>':'')+(effectClipboard.length?'<button data-fxall=paste>Paste</button>':'')+(c.fx.length?'<button data-fxall=preview>▶ Preview</button>':'')+'</div>'+
  (c.fx.map(f=>effectBox(c,f)).join('')||'<small>Drag an effect here, or onto the clip. Effects run from top to bottom.</small>')+
  card(c,'Color & blur',rows(c,look),'',c.kind==='adjust'||changed(look))+
  card(c,'Crop & mask','<div class=row><button data-mask=draw>Pen mask</button><button data-mask=rect>Rectangle</button><button data-mask=ellipse>Ellipse</button><button data-mask=clear>Clear</button></div>'+rows(c,[...crop,...(c.maskShape?['mx','my','mw','mh',...(c.maskShape==='rect'?['mr']:[])]:[])]),'',!!(c.mask||c.maskShape)||changed(crop))
 }
 html+=(c.file&&['audio','video'].includes(c.kind)?card(c,'Time Remapping',propRow(c,'rate'),'',!!c.keys.rate?.length):'')+(c.pictureOnly?'<small>Picture only</small>':['bars','leader','video','audio','nest'].includes(c.kind)?card(c,'Audio',propRow(c,'volume')+(c.kind==='video'?'<button data-separate="1">Separate audio</button>':'')):'')+
 card(c,'Clip & timing','<div class=pair>'+input('start','Start (s)','number','step=".1" min="0"')+input('len','Duration (s)','number','step=".1" min=".02"')+'</div>');
 b.innerHTML=html;b.scrollTop=top;timeField($('ecTime'),jumpTo);ecPaint(c);showValues()
}
const fontList=c=>{let own=c.font&&!FONTS[c.font]?[[c.font,c.font]]:[];return [...Object.entries(FONTS),...own,...(window.kitFonts?.()||[])].filter(([k],i,a)=>a.findIndex(b=>b[0]===k)===i).map(([k,v])=>[esc(k),esc(v)])};
function textMore(c,input,check,pick){
 return '<div class=pair>'+pick('font','Font',fontList(c))+pick('weight','Weight',[['bold','Bold'],['normal','Regular'],['300','Light'],['600','Semibold'],['900','Black']])+'</div><div class=pair>'+pick('align','Align',[['center','Center'],['left','Start'],['right','End']])+(c.kind==='text'?pick('as','Reveal style',Object.entries(REVEAL_AS)):pick('format','Number style',[['','Plain'],['odo','Rolling digits'],['time','Time m:ss']]))+'</div>'+
 (c.kind==='text'?'<div class=pair>'+pick('by','Reveal by',Object.entries(REVEAL_BY))+'<label>Accent<input type=color data-k=hot value="'+(c.hot||'#ffcb63')+'"></label></div>'+rows(c,['reveal','spacing','lead','wrap']):'<div class=pair>'+'<label>From<input type=number data-k=low value="'+(c.low||0)+'"></label><label>Decimals<input type=number min=0 max=4 data-k=dec value="'+(c.dec||0)+'"></label><label>Prefix<input data-k=pre value="'+esc(c.pre||'')+'"></label></div>'+rows(c,['spacing']))+
 '<div class=row><label class=grow><input type=checkbox data-k=shade '+(c.shade===false?'':'checked')+'> Shadow</label>'+(c.kind==='text'?check('caret','Cursor'):check('tight','No space before the suffix'))+'</div>'
}
const clipName=c=>c.label||(c.kind==='text'?c.text:c.kind==='shape'?(c.shape==='path'?'Path':SHAPES[c.shape]?.[0]||'Shape'):c.kind);
// Follow the playhead without rebuilding the panel.
function showValues(){
 let c=selected();if(!c)return;if(simpleOn)return simpleValues(c);
 let b=$('inspector'),u=t-c.start;
 b.style.setProperty('--now',u);
 if($('ecTime')&&document.activeElement!==$('ecTime')){$('ecTime').value=stamp(t);$('ecLocal').textContent=u>=0&&u<=c.len+1e-6?'Clip '+stamp(u)+' / '+stamp(c.len):'Outside the clip'}
 for(let el of b.querySelectorAll('.prop')){
  let p=propOf(c,el.dataset.row);if(!p)continue;
  let input=el.children[2],a=p.keys[p.k];
  if(document.activeElement!==input)input.value=num(propValue(p)*p.unit);
  el.children[4].textContent=a?.some(k=>Math.abs(k[0]+p.zero-u)<near())?'◆':'◇'
 }
 if(graphOpen)graphPlayhead()
}
function commitProp(p,shown){
 let v=clamp(shown/p.unit,p.min,p.max);if(!Number.isFinite(v)||Math.abs(v-propValue(p))<1e-9)return;
 if(p.path==='rate'&&!P.auto&&!p.c.keys.rate?.length)p.c.len=Math.max(tick(),round(p.c.len*p.c.rate/v));
 writeProp(p,v)
}
let colorEdit=null;
$('inspector').oninput=e=>{let el=e.target,c=selected();if(c&&simpleInput(el,c))return;if(el.type!=='color'||!c||!el.dataset.k)return;if(colorEdit!==el){remember();colorEdit=el}c[el.dataset.k]=el.value;draw()};
$('inspector').onchange=e=>{
 let el=e.target,c=selected(),d=el.dataset;if(!c||el.id==='ecTime')return;
 if(d.cd)return editChart(el);
 if(simpleChange(el,c))return;
 if(templateChange(el))return;
 if(el.type==='color'&&colorEdit===el){colorEdit=null;return refresh()}
 let v=el.type==='number'?+el.value:el.type==='checkbox'?el.checked:el.value;
 if(el.type==='number'&&(el.value===''||!Number.isFinite(v)))return inspect();
 if(d.act==='toggle')return;
 if(d.addfx!==undefined){if(v)applyEffect(v,[c]);return}
 if(d.nestframe!==undefined){remember();if(v)c.frame='parent';else delete c.frame;return refresh()}
 if(d.parent!==undefined){remember();if(!linkClip(c,v))say('That would make a loop');refresh();return}
 if(d.cutk)return cutEdit(d.cutk,v);
 if(d.kt)return editKeys(d.kt,v);
 if(d.quick)return quickEdit(c,c.fx.find(f=>f.id===el.closest('[data-fx]').dataset.fx),d.quick,v);
 if(d.fill2!==undefined){remember();if(v)c.color2='#2b6cb0';else delete c.color2;return refresh()}
 remember();
 if(d.path)commitProp(propOf(c,d.path),v);
 else if(d.ft){
  let f=c.fx.find(f=>f.id===el.closest('[data-fx]').dataset.fx);delete f.role;
  if(d.ft==='hold')f.hold=v;
  if(d.ft==='start'){if(f.len==null&&v>=c.len-tick())v=c.len-tick();moveEffect(c,f,round(v))}
  // An effect cannot last longer than its clip.
  if(d.ft==='len')f.len=clamp(round(v),tick(),Math.max(tick(),c.len-f.start));
  if(d.ft==='end')f.len=clamp(round(v-f.start),tick(),Math.max(tick(),c.len-f.start));
  if(d.ft==='fadeIn'||d.ft==='fadeOut')f[d.ft]=Math.max(0,v)
 }else if(d.k){
  if(d.k==='len')v=clamp(round(v),tick(),c.limit?(c.limit-c.offset)*100/c.rate:86400);
  if(d.k==='start')v=Math.max(0,round(v));
  if(d.k==='size')v=clamp(v,1,2000);
  if(d.k==='dec')v=clamp(Math.round(v),0,4);
  if(d.k==='corners'&&v&&!c.corners)for(let k of ['r1','r2','r3','r4']){c[k]=val(c,'rad');delete c.keys[k]}
  c[d.k]=v
 }
 refresh()
};
// Typing a new start moves the whole effect, keys included.
function moveEffect(c,f,start){f.start=start}
$('inspector').addEventListener('toggle',e=>{let g=e.target.dataset?.g;if(g&&(groupOpen.get(g)??e.target.dataset.was==='1')!==e.target.open){groupOpen.set(g,e.target.open);keepPanel()}},true);
$('inspector').onclick=e=>{
 let c=selected(),b=e.target.closest('button,input[data-act]');if(!c||!b)return;
 let d=b.dataset,f=c.fx.find(f=>f.id===b.closest('[data-fx]')?.dataset.fx);
 if(d.cutdo)return cutAction(d.cutdo);
 if(d.cd){if(d.addRow||d.dropRow!==undefined)editChart(b);return}
 if(templateClick(e,c,d))return;
 if(d.boxed){let [w,h]=sourceSize(c,assets.get(c.file)?.el,stageW,stageH);remember();c.boxW=Math.round(w);c.boxH=Math.round(h);return refresh()}
 if(simpleClick(c,d))return;
 if(panelClick(e,c,d))return;
 if(f&&(d.dir||['dup','reset','full'].includes(d.act)))delete f.role;
 if(d.act){
  if(d.act!=='toggle')e.preventDefault();
  if(d.act==='full'){remember();f.len=null;refresh();return}
  return effectAction(c,f,d.act)
 }
 if(d.dir)return directEffect(c,f,d.dir);
 if(d.fxall==='copy'){effectClipboard=structuredClone(c.fx);inspect();return say('Copied '+c.fx.length+' effect(s)')}
 if(d.fxall==='paste')return pasteEffects(group());
 if(d.fxall==='preview')return preview(c);
 if(d.keys==='copy')return copyKeys();
 if(d.keys==='del')return deleteKeys();
 if(d.openNest)return enterNest(c);
 if(d.pathEdit)return chooseTool('p');
 if(d.separate){
  if(assets.get(c.file)?.sound===false)return say('No audio track');
  chooseGroup([c]);return toggleLink()
 }
 if(d.mask){
  if(d.mask==='draw')return chooseTool('mask');
  remember();delete c.mask;delete c.maskShape;
  if(d.mask!=='clear'){c.maskShape=d.mask;Object.assign(c,{mx:50,my:50,mw:60,mh:60});for(let k of ['mx','my','mw','mh'])delete c.keys[k];groupOpen.set('Crop & mask',true);if(d.mask==='rect')c.mr=0}
  refresh();return
 }
 propAction(c,d)
};
function propAction(c,d){
 let path=d.prev||d.next||d.reset||d.watch||d.key;if(!path)return;
 let p=propOf(c,path),a=p.keys[p.k]||[],u=t-c.start-p.zero;
 if(d.prev||d.next){let k=d.prev?a.findLast(k=>k[0]<u-near()):a.find(k=>k[0]>u+near());if(k)seek(c.start+p.zero+k[0]);return}
 if(d.watch&&a.length&&!confirm('Remove '+p.label+' keyframes and keep the current value?'))return;
 remember();
 if(d.key){
  let i=a.findIndex(k=>Math.abs(k[0]-u)<near());
  if(i<0)writeProp(p,propValue(p),true);
  else{if(a.length===1){p.vals[p.k]=a[0][1];delete p.keys[p.k]}else a.splice(i,1)}
 }else if(d.reset||a.length){p.vals[p.k]=d.reset?p.def:propValue(p);delete p.keys[p.k]}
 else writeProp(p,propValue(p),true);
 refresh()
}
$('inspector').onpointerdown=e=>{
 let c=selected();if(!c||track(c).lock||e.button)return;
 if(e.target.dataset.scrub){
  let p=propOf(c,e.target.dataset.scrub);pause();e.preventDefault();
  motionDrag={kind:'value',c,path:p.path,x:e.clientX,v:propValue(p)*p.unit,step:Math.max(.01,Math.min(4,(p.max-p.min)*p.unit/600))};return
 }
 if(e.target.closest('#ecNav'))return navDown(e,c);
 let row=e.target.closest('.prop');if(row&&graphPath!==row.dataset.row){graphPath=row.dataset.row;markActive();if(graphOpen)drawGraph()}
 let lane=e.target.closest('.lane,.laneBox,#ecRuler');if(!lane)return;
 e.preventDefault();
 let b=lane.getBoundingClientRect(),[l,r]=ecRange(c),scale=b.width/(r-l);
 if(!startLaneDrag(e,c,scale))startScrub(e,$('inspector'),x=>c.start+clamp(l+(x-b.left)/scale,0,c.len))
};
$('autoKey').onclick=()=>{remember();P.auto=!P.auto;refresh();say(P.auto?'Auto Key on • changes add keys at the playhead':'Auto Key off')};

/* ---------- layer lanes in the timeline ---------- */
function laneClip(r){
 if(!openTracks.has(r.id))return null;
 let rows=P.clips.filter(c=>c.track===r.id);
 return rows.find(c=>c.id===id)||rows.find(active)||rows[0]||null
}
function lanePaths(c){
 let base=c.kind==='audio'?['volume']:['x','y','scale','angle','opacity'],keyed=new Set(keyedPaths(c));
 return [...base,...[...fields,...Object.keys(KIND[c.kind]||{})].filter(k=>keyed.has(k)&&!base.includes(k)),...c.fx.flatMap(f=>['fx:'+f.id,...Object.keys(FX[f.type]?.params||{}).map(k=>f.id+'.'+k).filter(k=>keyed.has(k))])]
}
function trackTops(){
 let y=RULER;
 return P.tracks.map(r=>{let at=y,c=laneClip(r);y+=trackH(r)+(c?lanePaths(c).length*LANE:0);return at})
}
function laneRows(r){
 let c=laneClip(r);if(!c)return '';
 let left=NAMES+c.start*px,w=c.len*px,at=z=>z*px+'px';
 return lanePaths(c).map(path=>{
  let f=path.startsWith('fx:')&&c.fx.find(f=>f.id===path.slice(3)),p=f?null:propOf(c,path);
  return '<div class="laneRow'+(f?' fxRow':'')+'" data-owner="'+c.id+'"'+(f?'':' data-path="'+path+'"')+'><div class=name>'+(f?'<span title="'+esc(f.name)+'">ƒ '+esc(f.name)+'</span>':'<span title="'+esc(p.label)+'">'+esc(p.label)+'</span><button class=diamond data-key="'+path+'" title="Add or remove a key at the playhead">◇</button>')+'</div><div class=laneBox style="left:'+left+'px;width:'+w+'px">'+(f?spanBar(c,f,at):keyDots(p,at))+'</div></div>'
 }).join('')
}
function clipKeyTimes(c){
 return [...new Set(keyedPaths(c).flatMap(path=>{let p=propOf(c,path);return p.keys[p.k].map(k=>num(k[0]+p.zero,3))}))].filter(z=>z>=0&&z<=c.len)
}
// Keep receiving this pointer even when it leaves the panel or the panel is rebuilt under it.
function hold(e){let box=e.target.closest('#tracks,#inspector,#plot');try{box?.setPointerCapture(e.pointerId)}catch{}}
function laneDown(e){
 let d=e.target.dataset;
 if(d.open){openTracks.has(d.open)?openTracks.delete(d.open):openTracks.add(d.open);timeline();return true}
 let row=e.target.closest('.laneRow');if(!row)return false;
 let c=P.clips.find(a=>a.id===row.dataset.owner);if(!c||track(c).lock)return true;
 pause();
 if(id!==c.id){marked.clear();id=c.id;keySel.clear();inspect();draw()}
 if(d.key){propAction(c,d);return true}
 let path=e.target.closest('.name')&&row.dataset.path;if(path){graphPath=path;if(graphOpen)drawGraph();markActive()}
 if(e.target.closest('.name'))return true;
 if(startLaneDrag(e,c,px))return true;
 // Empty lane: drag a box around keys, or click to move the playhead.
 let b=$('inner').getBoundingClientRect();
 motionDrag={kind:'box',c,x:e.clientX,y:e.clientY,base:e.shiftKey||e.ctrlKey||e.metaKey?[...keySel]:[],at:(e.clientX-b.left-NAMES)/px};
 return true
}
let lastKey={};
function startLaneDrag(e,c,scale){
 hold(e);
 let span=e.target.closest('[data-span]'),i=e.target.dataset.kf;
 if(span){
  pause();let f=c.fx.find(f=>f.id===span.dataset.span);
  motionDrag={kind:'span',c,f,o:structuredClone(f),end:effectEnd(c,f),side:e.target.dataset.side,x:e.clientX,scale};
  groupOpen.set('fx'+f.id,true);return true
 }
 if(i===undefined)return false;
 pause();
 let p=propOf(c,e.target.dataset.path),k=p.keys[p.k][i];
 if(e.shiftKey||e.ctrlKey||e.metaKey){keySel.has(k)?keySel.delete(k):keySel.add(k);inspect();timeline();return true}
 if(!keySel.has(k)){keySel.clear();keySel.add(k)}
 graphPath=p.path;
 // Two presses on one key open its curve.
 if(lastKey.k===k&&e.timeStamp-lastKey.at<450){lastKey={};openGraph(p.path);seek(c.start+k[0]+p.zero);return true}
 lastKey={k,at:e.timeStamp};
 let list=selectedKeys(c);
 motionDrag={kind:'keys',c,x:e.clientX,scale,list:list.map(a=>({...a,z:a.k[0]})),lead:k,solo:k,zero:p.zero};
 seek(c.start+k[0]+p.zero);inspect();timeline();return true
}
const snapFrame=(c,z)=>{let near=t-c.start;return $('snap').checked&&Math.abs(z-near)*px<6?near:round(z)};
function dragKeys(m,d){
 // Keys cannot pass or land on a key that is not moving with them.
 let lead=m.list.find(a=>a.k===m.lead)||m.list[0],z=round(lead.z+m.zero+d)-m.zero;d=z-lead.z;
 for(let a of m.list)d=clamp(d,-a.z-a.p.zero,m.c.len-a.z-a.p.zero);
 let moving=new Set(m.list.map(a=>a.k));
 for(let a of m.list)if(a.p.keys[a.p.k].some(k=>!moving.has(k)&&Math.abs(k[0]-a.z-d)<near()))return false;
 for(let a of m.list)a.k[0]=a.z+d;
 for(let a of m.list)a.p.keys[a.p.k].sort((x,y)=>x[0]-y[0]);
 return true
}
function motionMove(e){
 let m=motionDrag,dx=e.clientX-m.x;
 if(!m.moved&&Math.hypot(dx,e.clientY-(m.y??e.clientY))<3)return;
 if(m.kind==='box'){m.moved=true;return boxKeys(e,m)}
 if(m.graph==='box'){m.moved=true;return graphBoxMove(e,m)}
 if(m.graph==='pan'){graphMove(e,m);graphBox=null;return drawGraph()}
 if(!m.moved){m.moved=true;if(m.kind!=='nav')remember()}
 if(m.graph)graphMove(e,m);
 else if(m.kind==='value'){
  let p=propOf(m.c,m.path);commitProp(p,m.v+dx*m.step*(e.shiftKey?10:e.altKey?.1:1));draw();timeline();return
 }else if(m.kind==='anchor')anchorMove(e,m);
 else if(m.kind==='nav')return navMove(e,m);
 else if(m.kind==='cut')cutMove(e,m);
 else if(m.kind==='shape')shapeMove(e,m);
 else if(m.kind==='pathPoint')pathPointMove(e,m);
 else if(m.kind==='keys'){if(dragKeys(m,dx/m.scale))t=clamp(m.c.start+m.lead[0]+m.zero,0,end())}
 else if(m.kind==='span'){
  let {c,f,o}=m,d=dx/m.scale;delete o.role;delete f.role;
  if(m.side==='left'){Object.assign(f,structuredClone(o));moveEffectStart(f,Math.min(m.end-tick(),snapFrame(c,Math.max(0,o.start+d))))}
  else if(m.side==='right'){let z=snapFrame(c,clamp(m.end+d,Math.max(0,o.start)+tick(),c.len));f.len=z>=c.len-.001&&o.len==null?null:z-o.start}
  else{let len=m.end-o.start;f.len=o.len==null&&d<=0&&o.start+d>=0?len:o.len??len;f.start=snapFrame(c,clamp(o.start+d,Math.min(o.start,0),c.len-tick()))}
 }
 draw();timeline();inspect()
}
function motionUp(e){
 let m=motionDrag;motionDrag=null;
 if(m.graph==='box')return graphBoxEnd(m);
 if(m.graph==='pan')return;
 if(m.kind==='box'){
  $('inner').querySelector('.marquee')?.remove();
  if(!m.moved){keySel.clear();seek(m.at)}
  inspect();timeline();return
 }
 if(m.kind==='nav')return;
 if(m.kind==='pathPoint'&&m.moved)refitPath(m.c);
 // A plain click on one of several selected keys selects just that key.
 if(!m.moved&&m.solo){keySel.clear();keySel.add(m.solo)}
 if(m.moved)refresh();else{inspect();timeline()}
}
function boxKeys(e,m){
 let l=Math.min(m.x,e.clientX),r=Math.max(m.x,e.clientX),a=Math.min(m.y,e.clientY),b=Math.max(m.y,e.clientY),box=$('inner').getBoundingClientRect();
 keySel.clear();for(let k of m.base)keySel.add(k);
 for(let el of $('inner').querySelectorAll('.laneRow[data-owner="'+m.c.id+'"] .kf')){
  let q=el.getBoundingClientRect(),x=(q.left+q.right)/2,y=(q.top+q.bottom)/2;
  if(x>=l&&x<=r&&y>=a&&y<=b)keySel.add(propOf(m.c,el.dataset.path).keys[propOf(m.c,el.dataset.path).k][el.dataset.kf])
 }
 timeline();
 $('inner').insertAdjacentHTML('beforeend','<div class=marquee style="left:'+(l-box.left)+'px;top:'+(a-box.top)+'px;width:'+(r-l)+'px;height:'+(b-a)+'px"></div>')
}

/* ---------- selected keys ---------- */
function deleteKeys(){
 let list=selectedKeys();if(!list.length)return;
 remember();
 for(let {p,k} of list){let a=p.keys[p.k],i=a?.indexOf(k)??-1;if(i<0)continue;if(a.length===1){p.vals[p.k]=k[1];delete p.keys[p.k]}else a.splice(i,1)}
 keySel.clear();refresh();say(list.length+(list.length>1?' keys':' key')+' deleted')
}
function copyKeys(){
 let list=selectedKeys();if(!list.length)return;
 let first=Math.min(...list.map(a=>a.k[0]+a.p.zero));
 keyClipboard=list.map(({p,k})=>({path:p.path,type:p.fx?.type,param:p.k,at:k[0]+p.zero-first,key:structuredClone(k)}));
 say(list.length+(list.length>1?' keys':' key')+' copied')
}
function pasteKeys(){
 let c=selected();if(!c||track(c).lock)return;
 let u=round(clamp(t-c.start,0,c.len)),jobs=[];
 for(let a of keyClipboard){
  // Same property on this clip, or the same parameter of the same kind of effect.
  let p=propOf(c,a.path);if(!p&&a.type){let f=c.fx.find(f=>f.type===a.type);if(f)p=propOf(c,f.id+'.'+a.param)}
  if(p&&u+a.at<=c.len+.001)jobs.push([p,a])
 }
 if(!jobs.length)return say('This clip has no matching property');
 remember();keySel.clear();
 for(let [p,a] of jobs){
  let list=p.keys[p.k]??=[],z=u+a.at-p.zero,k=structuredClone(a.key);k[0]=z;
  let i=list.findIndex(q=>Math.abs(q[0]-z)<near());if(i>=0)list.splice(i,1);
  list.push(k);list.sort((x,y)=>x[0]-y[0]);keySel.add(k)
 }
 refresh();say(jobs.length+(jobs.length>1?' keys':' key')+' pasted')
}
function editKeys(what,v){
 let list=selectedKeys();if(!list.length)return;
 remember();
 if(what==='ease'){if(v)for(let a of list)setEase(a.k,v);newEase=v&&v!=='Bezier'?v:newEase}
 else if(what==='value')list[0].k[1]=clamp(v/list[0].p.unit,list[0].p.min,list[0].p.max);
 else{
  let {p,k}=list[0],m={c:p.c,lead:k,zero:p.zero,list:[{p,k,z:k[0]}]};
  if(!dragKeys(m,(what==='frame'?v/fps():v)-k[0]-p.zero))say('There is already a key at that time');
  t=p.c.start+p.zero+k[0]
 }
 refresh()
}
// One of KEY_EASES, applied to every selected key.
function easeKeys(kind){
 let list=selectedKeys();if(!list.length)return say('Select a key first');
 remember();for(let {p,k} of list)easeKey(p.keys[p.k],p.keys[p.k].indexOf(k),kind);refresh()
}
function setEase(k,e){k[2]=e==='Bezier'?{e,b:[...curveOf(k)]}:{e}}
// Delete, copy and paste act on keys while keys are selected.
function motionKey(e,key){
 let ctrl=e.ctrlKey||e.metaKey;
 if(ctrl&&key==='v'&&keyClipboard&&(keySel.size||!copiedClips.length)){pasteKeys();return true}
 if(ctrl&&key==='c'){if(selectedKeys().length){copyKeys();return true}keyClipboard=null}
 if(key==='escape'&&graphOpen&&!selectedKeys().length){openGraph(null);return true}
 if(!selectedKeys().length)return false;
 if(key==='f9'){easeKeys(e.shiftKey?'in':ctrl?'out':'easy');return true}
 if(key==='delete'||key==='backspace'){deleteKeys();return true}
 if(key==='escape'){keySel.clear();inspect();timeline();return true}
 return false
}

/* ---------- on-canvas selection and anchor point ---------- */
function selectionGuide(){
 let h=hits.find(a=>a.c.id===id);if(!h||titleEdit)return;
 let z=stageW/(cv.getBoundingClientRect().width||stageW),q=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>h.m.transformPoint(new DOMPoint(x*h.w,y*h.h)));
 g.lineWidth=1.5*z;g.beginPath();q.forEach((p,i)=>g[i?'lineTo':'moveTo'](p.x,p.y));g.closePath();g.stroke();
 g.beginPath();g.arc(h.px,h.py,5*z,0,2*Math.PI);g.moveTo(h.px-9*z,h.py);g.lineTo(h.px+9*z,h.py);g.moveTo(h.px,h.py-9*z);g.lineTo(h.px,h.py+9*z);g.strokeStyle=tool==='q'?'#ffcb63':'#62d7fc';g.stroke();
 g.strokeStyle='#62d7fc'
}
function anchorDown(e){
 let h=hits.find(a=>a.c.id===id),c=h?.c;
 if(!c||track(c).lock)return say('Select a layer first');
 motionDrag={kind:'anchor',c,x:e.clientX,y:e.clientY,from:point(e),h,start:['ax','ay','x','y'].map(k=>val(c,k))}
}
// Move the pivot and compensate the position, so the picture itself stays still.
function anchorMove(e,m){
 let {c,h}=m,[x,y]=point(e),inv=h.m.inverse(),a=inv.transformPoint(new DOMPoint(...m.from)),b=inv.transformPoint(new DOMPoint(x,y));
 let [ax,ay,px0,py0]=m.start,nx=clamp(ax+(b.x-a.x)/h.w*100,0,100),ny=clamp(ay+(b.y-a.y)/h.h*100,0,100);
 let s=val(c,'scale')/100,r=val(c,'angle')*Math.PI/180,lx=(nx-ax)/100*h.w*s*(c.uniform?1:val(c,'wide')/100),ly=(ny-ay)/100*h.h*s*(c.uniform?1:val(c,'high')/100);
 let next={ax:nx,ay:ny,x:px0+(lx*Math.cos(r)-ly*Math.sin(r))*100/stageW,y:py0+(lx*Math.sin(r)+ly*Math.cos(r))*100/stageH};
 for(let k in next)if(Math.abs(next[k]-val(c,k))>1e-6)writeProp(propOf(c,k),next[k])
}
