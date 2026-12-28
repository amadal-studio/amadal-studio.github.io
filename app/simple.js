'use strict';
// Simple: the everyday controls as sliders, and ready-made animations. It edits the same values as Advanced,
// so switching between the two never changes the picture.
let simpleOn=true;try{simpleOn=localStorage.getItem('amadal-simple')!=='0'}catch{}
function setSimple(on){simpleOn=on;try{localStorage.setItem('amadal-simple',on?'1':'0')}catch{}inspect()}

/* ---------- sliders ---------- */
// The sound that belongs to a clip: itself, or the one linked to its picture.
const soundOf=c=>c.kind==='audio'||c.kind==='nest'||c.kind==='video'&&!c.pictureOnly?c:pairOf(c).find(a=>a.kind==='audio')||null;
function slideTarget(c,key){
 if(key==='@size')return {get:()=>c.size,set:v=>{c.size=clamp(v,1,2000)},def:96};
 if(key==='@rate')return {get:()=>val(c,'rate'),set:v=>setSpeed(c,v),late:true,def:100,keyed:c.keys.rate?.length};
 if(key==='@in'||key==='@out')return {get:()=>animOf(c,key.slice(1))?.time||0,set:v=>setAnimTime(c,key.slice(1),v),late:true,def:.6};
 if(key==='@cut')return {get:()=>c.cut.len,set:()=>{},def:.5};
 let owner=key==='volume'?soundOf(c):c,p=owner&&propOf(owner,key);if(!p)return null;
 return {get:()=>propValue(p)*p.unit,set:v=>{v=clamp(v/p.unit,p.min,p.max);if(Number.isFinite(v))writeProp(p,v)},def:p.def*p.unit,keyed:p.keys[p.k]?.length}
}
const slider=(c,key,label,min,max,step=1)=>{
 let a=slideTarget(c,key);if(!a)return '';let v=num(a.get());
 return '<label class="sl'+(a.keyed?' keyed':'')+'" title="'+esc(label)+(a.keyed?' • animated: a change adds a key at the playhead':' • double-click the name to reset')+'"><span data-slreset="'+key+'">'+esc(label)+'</span><input type=range data-sl="'+key+'" min='+min+' max='+max+' step='+step+' value="'+v+'" aria-label="'+esc(label)+'"><input type=number data-sl="'+key+'" step=any value="'+v+'" aria-label="'+esc(label)+' value"></label>'
};
let slideEdit=null;
function simpleInput(el,c){
 let key=el.dataset.sl;if(!key)return false;if(el.type!=='range')return true;
 let a=slideTarget(c,key);if(!a)return true;
 el.nextElementSibling.value=num(+el.value);if(a.late)return true;
 if(slideEdit!==el){pause();remember();slideEdit=el}
 a.set(+el.value);draw();return true
}
function simpleChange(el,c){
 let key=el.dataset.sl;if(!key)return false;
 let a=slideTarget(c,key),v=+el.value;if(!a||el.value===''||!Number.isFinite(v))return inspect(),true;
 if(slideEdit!==el){remember();a.set(v)}
 slideEdit=null;refresh();return true
}
function simpleValues(c){
 for(let el of $('inspector').querySelectorAll('[data-sl]')){
  if(document.activeElement===el&&(el.type==='number'||slideEdit===el))continue;
  let a=slideTarget(c,el.dataset.sl);if(a)el.value=num(a.get())
 }
}
// Arrow keys move a focused slider instead of the playhead.
$('inspector').addEventListener('keydown',e=>{if(e.target.dataset.sl&&/^(Arrow|Home|End|Page)/.test(e.key))e.stopPropagation()});
$('inspector').addEventListener('dblclick',e=>{let key=e.target.dataset.slreset,c=selected(),a=key&&c&&slideTarget(c,key);if(a){e.preventDefault();remember();a.set(a.def);refresh()}});

// Speed changes the length, so picture and sound change together and later clips on their tracks make room.
function setSpeed(c,v){
 v=clamp(v,25,400);if(!Number.isFinite(v))return;
 if(c.keys.rate?.length){for(let a of pairOf(c))if(a.file)writeProp(propOf(a,'rate'),v);return}
 let own=pairOf(c).filter(a=>a.file),old=c.start+c.len,lanes=new Set(own.map(a=>a.track)),k=c.rate/v;
 if(Math.abs(k-1)<1e-9)return;
 let later=withPairs(P.clips.filter(a=>!own.includes(a)&&lanes.has(a.track)&&a.start>=old-near())).filter(a=>!own.includes(a)&&!track(a).lock);
 for(let a of own){a.len=Math.max(tick(),round(a.len*a.rate/v));a.rate=v}
 let d=c.start+c.len-old;for(let a of later)a.start=Math.max(0,round(a.start+d))
}

/* ---------- ready-made animations ---------- */
const ANIMS={
 in:['Fade','Rise','Drop','Pop','Zoom out','Slide left','Slide right','Focus','Tilt','Unfold','Elastic','Wipe right','Curtain','Iris'],
 out:['Fade','Rise','Drop','Pop','Zoom out','Slide left','Slide right','Focus','Tilt','Unfold','Wipe right','Curtain','Iris'],
 loop:['Push','Pan left','Pan right','Float','Pulse','Rock']
};
const ANIM_NAMES={Focus:'Blur',Push:'Slow zoom','Wipe right':'Wipe'};
const TEXT_IN={'Typewriter':{as:'type',by:'char'},'Word by word':{as:'rise',by:'word'},'Line by line':{as:'mask',by:'line'},'Soft words':{as:'fade',by:'word'}};
let animTab='in',animClip=null;
// The animation a clip has at one end: {name, time, f}. Text reveals count as an entrance.
function animOf(c,role){
 let f=c.fx.find(f=>f.role===role);if(f)return {name:f.name,time:moveLen(f),f};
 let a=c.kind==='text'&&role==='in'&&c.keys.reveal;
 if(a?.length===2&&!a[0][0]&&!a[0][1]&&a[1][1]===100){let name=Object.keys(TEXT_IN).find(k=>TEXT_IN[k].as===(c.as||'rise')&&TEXT_IN[k].by===(c.by||'word'));if(name)return {name,time:a[1][0]}}
 return null
}
const animRoom=(c,role)=>Math.max(tick(),c.len-(animOf(c,role==='in'?'out':'in')?.time||0));
function putAnim(c,role,name,time){
 let old=animOf(c,role);time=clamp(round(time??old?.time??(role==='in'&&TEXT_IN[name]?1:role==='in'?.6:.5)),tick(),animRoom(c,role));
 c.fx=c.fx.filter(f=>f.role!==role);if(old&&!old.f){delete c.keys.reveal;c.reveal=100}
 if(!name)return;
 if(role==='in'&&TEXT_IN[name]){Object.assign(c,TEXT_IN[name]);
  // A single line too wide for the frame is squeezed while it stands still; revealed bit by bit it has to wrap instead.
  if(!val(c,'wrap')&&!c.keys.wrap?.length){g.save();setType(c);if(c.text.split('\n').some(s=>g.measureText(s).width>.94*stageW))c.wrap=Math.round(.88*stageW);g.restore()}
  c.reveal=100;c.keys.reveal=[[0,0,{e:'Linear'}],[time,100,{e:'Linear'}]];return}
 let f=makeEffect(name,c.len,time);f.role=role;
 if(role==='out'){let curve=f.keys.progress[0][2];f.keys.progress=[[0,100,curve.e==='Bezier'?{e:'Bezier',b:mirror(curve.b)}:curve],[time,0,{e:'Linear'}]]}
 c.fx.push(f);pinRoles(c)
}
function setAnim(role,name){
 let rows=group().filter(c=>usable(c)&&c.kind!=='adjust'&&!track(c).lock&&(!TEXT_IN[name]||c.kind==='text'));if(!rows.length)return;
 pause();remember();for(let c of rows)putAnim(c,role,name);refresh();
 let c=selected();if(name&&c)previewAnim(c,role);
 say((name?(ANIM_NAMES[name]||name)+(role==='out'?' at the end':role==='in'?' at the start':' all along'):'Animation removed')+(rows.length>1?' • '+rows.length+' clips':''))
}
function setAnimTime(c,role,v){
 let a=animOf(c,role);if(!a||!(v>0))return;v=clamp(round(v),tick(),animRoom(c,role));
 if(a.f){a.f.keys.progress.at(-1)[0]=v;pinRoles(c)}else c.keys.reveal[1][0]=v
}
function previewAnim(c,role){
 let time=animOf(c,role)?.time||0;pause();
 if(role==='out'){t=Math.max(c.start,c.start+c.len-time-.4);previewEnd=c.start+c.len-tick()}
 else{t=c.start;previewEnd=t+Math.min(c.len-tick(),role==='loop'?2.6:time+.5)}
 play()
}
// A tile shows its animation on a plain card, drawn by the same effect code as the video.
function paintTile(el,u){
 let name=el.dataset.anim,role=el.dataset.role,q=el.getContext('2d'),W=1280,H=720,k=el.width/W,time=.7,span=role==='loop'?2.6:1.5;
 q.setTransform(1,0,0,1,0,0);q.clearRect(0,0,el.width,el.height);
 u=u==null?(role==='loop'?.65:role==='out'?span-time*.55:time*.3):u%span;
 if(TEXT_IN[name]){
  let part=clamp(u/time),style=TEXT_IN[name];q.setTransform(k,0,0,k,0,0);q.fillStyle='#e9f7ff';q.font='bold 210px "Segoe UI",Arial';q.textBaseline='middle';q.textAlign='left';
  if(style.as==='type'){q.fillText('Abcd'.slice(0,Math.ceil(part*4))+'|',330,H/2);return}
  ['Ab','cd'].forEach((s,i)=>{let a=clamp(part*2-i);q.save();if(style.as==='mask'){q.beginPath();q.rect(0,H/2-130,W,260);q.clip()}q.globalAlpha=style.as==='mask'?1:a;q.fillText(s,330+i*330,H/2+(style.as==='fade'?0:(1-a)*(style.as==='mask'?270:130)));q.restore()});return
 }
 let c={fx:[],keys:{},kind:'solid',len:span};putAnim(c,role,name,time);
 let s=runEffects(c,u,{x:W/2,y:H/2,a:0,sx:1,sy:1,alpha:1,ops:[]},W,H),blur=0;
 for(let op of s.ops){if(op.clip){q.setTransform(k,0,0,k,0,0);q.beginPath();op.clip(q);q.clip()}blur+=op.blur||0}
 q.setTransform(k,0,0,k,0,0);q.globalAlpha=s.alpha;if(blur)q.filter='blur('+blur*k*2.5+'px)';
 q.translate(s.x,s.y);q.rotate(s.a);q.scale(s.sx,s.sy);q.fillStyle='#7ddcf0';q.beginPath();q.roundRect(-330,-190,660,380,46);q.fill();
 q.fillStyle='#1c4658';q.font='bold 220px "Segoe UI",Arial';q.textAlign='center';q.textBaseline='middle';q.fillText('Aa',0,14);
 q.globalAlpha=1;q.filter='none'
}
function paintTiles(){for(let el of $('inspector').querySelectorAll('canvas[data-anim]'))paintTile(el)}
let liveTile=null;
function runTile(){
 if(!liveTile?.el.isConnected)return liveTile=null;
 let el=liveTile.el,q=el.getContext('2d');q.save();paintTile(el,(performance.now()-liveTile.at)/1000);q.restore();requestAnimationFrame(runTile)
}
function overTile(e){
 let el=e.target.closest?.('.animTiles button')?.querySelector('canvas');if(el===liveTile?.el)return;
 let was=liveTile;liveTile=el?{el,at:performance.now()}:null;if(was)tileRest(was.el);if(el&&!was)runTile()
}
function tileRest(el){let q=el.getContext('2d');q.reset?.();paintTile(el)}
$('inspector').addEventListener('pointerover',overTile);$('inspector').addEventListener('focusin',overTile);
$('inspector').addEventListener('pointerleave',()=>{let was=liveTile;liveTile=null;if(was)tileRest(was.el)});

/* ---------- the panel ---------- */
const LOOK_CHIPS=[['Original',{light:100,contrast:100,sat:100}],...['Black & white','Warm contrast','Soft matte','Deep contrast'].map(n=>[n,{light:100,contrast:100,sat:100,...PRESETS[n].p}])];
const chip=(on,attr,label)=>'<button '+attr+' class="'+(on?'on':'')+'">'+label+'</button>';
const simpleSeg='<span class=seg><button data-simple=1 class=on aria-pressed=true>Simple</button><button data-simple=0 title="Keyframes, graph, masks and exact values">Advanced</button></span>';
function animCard(c){
 let role=animTab,now=animOf(c,role),list=[...(c.kind==='text'&&role==='in'?Object.keys(TEXT_IN):[]),...ANIMS[role]];
 let tabs=[['in','Start'],['out','End'],['loop','All along']].map(([k,l])=>'<button data-animtab='+k+' class="'+(k===role?'on':'')+'" aria-pressed='+(k===role)+'>'+l+(animOf(c,k)?' •':'')+'</button>').join('');
 let extra=now?role!=='loop'?slider(c,'@'+role,'Duration s',.1,num(Math.max(.2,Math.min(4,animRoom(c,role)))),.05):mainParams(now.f).filter(k=>k!=='direction').map(k=>animSlider(c,now.f,k)).join(''):'';
 return card(c,'Animation','<span class=seg>'+tabs+'</span><div class=animTiles><button data-anim="" class="'+(now?'':'on')+'"><canvas width=128 height=72></canvas>None</button>'+list.map(n=>'<button data-anim="'+n+'" class="'+(now?.name===n?'on':'')+'"><canvas width=128 height=72 data-anim="'+n+'" data-role='+role+'></canvas>'+(ANIM_NAMES[n]||n)+'</button>').join('')+'</div>'+extra+(now?'<div class=row><button data-animplay='+role+'>▶ Preview</button></div>':''))
}
function animSlider(c,f,k){let [label,d,min,max]=FX[f.type].params[k];return slider(c,f.id+'.'+k,label.replace(/ (px|°)$/,''),Math.max(min,d<0?-3*Math.abs(d):0),num(Math.min(max,Math.max(3*Math.abs(d),k==='period'?8:10))),k==='period'?.1:1)}
function cutCard(c){
 let list=touching(c.track),end=list.find(q=>q.a===c),start=list.find(q=>q.b===c);if(!start&&!end)return '';
 let row=(q,label)=>q?'<div class=row><span class=grow>'+label+'</span><button data-cutpick="'+q.b.id+'">'+(q.b.cut?CUTS[q.b.cut.type].icon+' '+CUTS[q.b.cut.type].label:'＋ Add')+'</button></div>':'';
 return card(c,'Transition',row(start,'With the clip before')+row(end,'With the clip after'))
}
function simplePanel(c){
 if(animClip!==c.id){animClip=c.id;animTab='in'}
 let u=useOf(c),look=usable(c)&&!['chart'].includes(c.kind),sound=soundOf(c),file=c.file&&c.kind!=='image';
 let field=(k,label,type='text')=>'<label>'+label+'<input data-k="'+k+'" type='+type+' dir=auto value="'+esc(c[k]??'')+'"></label>';
 let html='<div id=ecHead><div class=row><h3 dir=auto title="Effect Controls">'+esc(clipName(c))+'</h3>'+simpleSeg+'</div></div><div class=simple>'+(graphOpen?'':keyBar(c))+(u?templateCard(u):'')+(c.ref&&!u?.clip?'<button data-open-nest="1">Open '+esc(c.label)+'</button>':'');
 if(['text','counter'].includes(c.kind))html+=card(c,'Text',(c.kind==='text'?'<label>Text<textarea id=proptext data-k=text rows=2 dir=auto>'+esc(c.text)+'</textarea></label>':'<div class=pair>'+field('value','Number','number')+field('text','After it')+'</div>')+
  '<div class=pair><label>Font<select data-k=font>'+fontList(c).map(([v,n])=>'<option value="'+v+'" '+((c.font||'')===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+field('color','Colour','color')+'</div>'+slider(c,'@size','Letter size',12,300));
 if(c.kind==='shape')html+=card(c,'Shape','<div class=pair>'+(openShape(c)?'':field('color','Fill','color'))+field('line','Stroke','color')+'</div>'+slider(c,'lw','Stroke width',0,60)+(isLine(c)||!propOf(c,'height')?'':slider(c,'width','Width',10,num(stageW))+slider(c,'height','Height',10,num(stageH))));
 if(['path','solid'].includes(c.kind))html+=field('color','Fill','color');
 if(c.kind==='chart')html+='<small>The data and colours of a chart are under Advanced.</small>';
 if(usable(c)&&c.kind!=='adjust'){
  html+=card(c,'Size & place',(['image','video','nest','art'].includes(c.kind)?'<div class=chips><button data-place=fit title="Show the whole picture">Fit</button><button data-place=fill title="Cover the whole frame">Fill the frame</button><button data-place=centre>Centre</button></div>':'<div class=chips><button data-place=centre>Centre</button></div>')+
   slider(c,'scale','Size %',5,300)+slider(c,'angle','Rotate °',-180,180)+slider(c,'opacity','Opacity %',0,100)+'<small>Drag it on the picture to move it.</small>')+animCard(c)+cutCard(c)
 }
 if(look)html+=card(c,'Colour','<div class=chips>'+LOOK_CHIPS.map(([n,v],i)=>chip(Object.keys(v).every(k=>Math.abs(val(c,k)-v[k])<.01),'data-look='+i,n)).join('')+'</div>'+slider(c,'light','Brightness',0,200)+slider(c,'contrast','Contrast',0,200)+slider(c,'sat','Saturation',0,200)+slider(c,'blur','Blur',0,60),'',c.kind==='adjust'||['light','contrast','sat','blur'].some(k=>c[k]!==def[k]||c.keys[k]?.length));
 if(file)html+=card(c,'Speed','<div class=chips>'+[[50,'0.5×'],[100,'Normal'],[150,'1.5×'],[200,'2×'],[300,'3×']].map(([v,n])=>chip(Math.abs(val(c,'rate')-v)<.01,'data-speed='+v,n)).join('')+'</div>'+slider(c,'@rate','Speed %',25,400));
 if(sound&&!(sound.kind==='video'&&assets.get(sound.file)?.sound===false))html+=card(c,'Sound',slider(c,'volume','Volume %',0,200));
 let rest=c.fx.filter(f=>!f.role);
 if(rest.length)html+=card(c,'Effects',rest.map(f=>'<div data-fx="'+f.id+'"><div class=row><label class=grow><input type=checkbox data-act=toggle '+(f.on?'checked':'')+'> '+esc(f.name)+'</label><button data-act=del title="Delete" aria-label="Delete '+esc(f.name)+'">✕</button></div>'+(FX[f.type]?mainParams(f).filter(k=>k!=='direction').map(k=>animSlider(c,f,k)).join(''):'')+'</div>').join(''));
 queueMicrotask(paintTiles);return html+'</div>'
}
function simpleClick(c,d){
 if(d.simple!==undefined){setSimple(d.simple==='1');return true}
 if(d.animtab){animTab=d.animtab;inspect();return true}
 if(d.anim!==undefined){setAnim(animTab,d.anim);return true}
 if(d.animplay){previewAnim(c,d.animplay);return true}
 if(d.look){remember();for(let [k,v] of Object.entries(LOOK_CHIPS[d.look][1]))writeProp(propOf(c,k),v);refresh();return true}
 if(d.speed){remember();setSpeed(c,+d.speed);refresh();return true}
 if(d.place){placeClip(c,d.place);return true}
 return !!d.cutpick
}
function placeClip(c,how){
 let set=(k,v)=>writeProp(propOf(c,k),v);pause();remember();set('x',50);set('y',50);
 if(how!=='centre'){sequenceList=[P,...P.tabs];let [w,h]=sourceSize(c,c.kind==='art'?art:c.ref?null:assets.get(c.file)?.el,stageW,stageH);set('scale',how==='fit'?100*Math.min(stageW/w,stageH/h):Math.ceil(1e3*Math.max(stageW/w,stageH/h))/10)}
 refresh()
}
