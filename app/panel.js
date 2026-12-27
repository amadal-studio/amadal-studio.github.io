'use strict';
// Effect Controls, the Effects library, layer lanes in the timeline and keyframe selection.
const keySel=new Set(),openTracks=new Set(),groupOpen=new Map();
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
function moveEffectStart(f,start){let d=start-f.start;if(f.len!=null)f.len=Math.max(1/30,f.len-d);f.keys=shiftKeys(f.keys,d);f.start=start}

/* ---------- effects library ---------- */
function librarySearch(){
 let q=$('fxSearch').value.trim().toLowerCase(),match=n=>n.toLowerCase().includes(q);
 let item=(n,tag)=>match(n)?'<button class=fxItem draggable=true data-fx="'+esc(n)+'"><small>'+tag+'</small> '+esc(n)+'</button>':'';
 let act=(n,k)=>match(n)?'<button data-clear="'+k+'"><small>×</small> '+n+'</button>':'';
 let looks=LOOKS.map(n=>item(n,'FX')).join('')+act('Reset look','look'),motions=MOTIONS.map(n=>item(n,'↗')).join('')+act('Remove motion','motion');
 $('fxResults').innerHTML=(looks&&'<h4>LOOK</h4>'+looks)+(motions&&'<h4>MOTION</h4>'+motions)||'<small>No matches</small>'
}
$('fxSearch').oninput=librarySearch;
$('fxResults').onclick=e=>{
 // The second click of a double-click is not a second effect.
 let b=e.target.closest('button');if(!b||e.detail>1)return;
 if(b.dataset.clear)clearEffects(group(),b.dataset.clear==='look');else applyEffect(b.dataset.fx,group())
};
const FXMIME='application/x-amadal-effect';
$('fxResults').ondragstart=e=>{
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
function propRow(c,path){
 let p=propOf(c,path),a=p.keys[p.k]||[],label=esc(p.label);
 return '<div class=prop data-row="'+path+'"><button class="watch '+(a.length?'on':'')+'" data-watch="'+path+'" title="Turn animation on or off">◴</button><span data-scrub="'+path+'" title="'+label+' • drag to change">'+label+'</span><input aria-label="'+label+'" id="prop'+path+'" type=number step=any data-path="'+path+'" value="'+num(propValue(p)*p.unit)+'"><button data-prev="'+path+'" title="Previous key">‹</button><button class=diamond data-key="'+path+'" title="Add or remove a key at the playhead">◇</button><button data-next="'+path+'" title="Next key">›</button><button data-reset="'+path+'" title="Reset value and keys">↺</button><div class=lane data-lane="'+path+'">'+keyDots(p,z=>100*z/c.len+'%')+'</div></div>'
}
function groupBox(name,body,open=true){return '<details data-g="'+name+'" '+(groupOpen.get(name)??open?'open':'')+'><summary>'+name+'</summary>'+body+'</details>'}
function effectBox(c,f){
 let d=FX[f.type],end=effectEnd(c,f),tool=(act,sign,title)=>'<button data-act="'+act+'" title="'+title+'" aria-label="'+title+' '+esc(f.name)+'">'+sign+'</button>';
 let time=(k,label,v,extra='')=>'<label>'+label+'<input type=number step=.1 data-ft="'+k+'" value="'+v+'" '+extra+'></label>';
 return '<details class="fx'+(f.on?'':' off')+'" data-g="fx'+f.id+'" data-fx="'+f.id+'" '+(groupOpen.get('fx'+f.id)??true?'open':'')+'><summary><input type=checkbox data-act=toggle aria-label="Enable '+esc(f.name)+'" '+(f.on?'checked':'')+'><b>'+esc(f.name)+'</b>'+tool('up','▲','Move up')+tool('down','▼','Move down')+tool('dup','⧉','Duplicate')+tool('copy','Copy','Copy effect')+tool('reset','↺','Reset')+tool('del','✕','Delete')+'</summary><div class=body>'+
 (d?'<div class=laneRow><div class=laneBox data-box="'+f.id+'">'+spanBar(c,f,z=>100*z/c.len+'%')+'</div></div><div class=fxTime>'+time('start','Start s',num(f.start,3))+time('len','Duration',num(end-f.start,3))+time('end','End',num(end,3))+time('fadeIn','Fade in',num(f.fadeIn),'min=0')+time('fadeOut','Fade out',num(f.fadeOut),'min=0')+'</div>'+
 '<div class=row><label class=grow title="Outside its time range the effect keeps its first or last state"><input type=checkbox data-ft=hold '+(f.hold?'checked':'')+'> Hold before and after</label>'+(f.len!=null?'<button data-act=full>Whole clip</button>':'')+(d.params.progress?'<button data-dir=in>In</button><button data-dir=out>Out</button><button data-dir=both>In + Out</button>':'')+'</div>'+
 Object.keys(d.params).map(k=>propRow(c,f.id+'.'+k)).join(''):'<small>This effect needs a newer version of Amadal Studio.</small>')+'</div></details>'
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
function keyBar(c){
 let list=selectedKeys(c);if(!list.length)return '';
 let {p,k}=list[0],one=list.length===1,ease=list.every(a=>easeOf(a.k)===easeOf(k))?easeOf(k):'';
 return '<div id=keyBar><div class=row><b class=grow>'+(one?esc((p.fx?p.fx.name+' · ':'')+p.label):list.length+' keys selected')+'</b><button data-keys=copy>Copy</button><button data-keys=del>Delete</button></div><div class=row>'+(one?'<label>Time s <input type=number step=.001 data-kt=time value="'+num(k[0]+p.zero,3)+'"></label><label>Frame <input type=number step=1 data-kt=frame value="'+Math.round((k[0]+p.zero)*30)+'"></label><label>Value <input type=number step=any data-kt=value value="'+num(k[1]*p.unit,3)+'"></label>':'')+'<label>Curve <select data-kt=ease>'+(ease?'':'<option value="">Mixed</option>')+EASES.map(e=>'<option '+(e===ease?'selected':'')+'>'+e+'</option>').join('')+'</select></label></div></div>'
}
function inspect(){
 let c=selected(),b=$('inspector'),top=b.scrollTop;
 $('autoKey').className=P.auto?'on':'';$('autoKey').setAttribute('aria-pressed',!!P.auto);
 if(!c||track(c).lock){b.innerHTML='<h3>Effect Controls</h3><small>Select a clip to edit it.</small>';return}
 let input=(k,label,type='number',attrs='')=>'<label>'+label+'<input id="prop'+k+'" data-k="'+k+'" type="'+type+'" '+attrs+' value="'+esc(c[k])+'" dir="auto"></label>';
 let html='<h3>Effect Controls · '+esc(c.kind)+'</h3>'+keyBar(c)+(c.ref?'<button data-open-nest="1">Open '+esc(c.label)+'</button>':'')+
 groupBox('Clip & timing','<div class=pair>'+input('start','Start (s)','number','step=".1" min="0"')+input('len','Duration','number','step=".1" min=".03"')+'</div>',false)+
 (['text','counter'].includes(c.kind)?input('text',c.kind==='text'?'Text':'Suffix','text')+(c.kind==='counter'?input('value','Target')+propRow(c,'count'):'')+input('size','Font size'):'')+(['text','counter','shape','path','solid'].includes(c.kind)?input('color','Fill','color'):'');
 if(usable(c)){
  let parents=P.clips.filter(a=>a!==c&&usable(a)&&!followsClip(a,c.id));
  html+=groupBox('Motion','<div class=row><label class=grow><input type=checkbox data-k=uniform '+(c.uniform?'checked':'')+'> Uniform Scale</label></div>'+['x','y','scale',...(c.uniform?[]:['wide']),'angle','ax','ay'].map(k=>propRow(c,k)).join('')+
   (parents.length||c.link?'<label>Parent<select data-parent><option value="">None</option>'+parents.map(a=>'<option value="'+a.id+'" '+(c.link?.id===a.id?'selected':'')+'>'+esc(track(a).name+' · '+clipName(a))+'</option>').join('')+'</select></label>':''))+
  groupBox('Opacity',propRow(c,'opacity')+'<label>Blend mode<select data-k="blend">'+['source-over','multiply','screen','overlay','soft-light','darken','lighten','difference','lighter'].map(m=>'<option value="'+m+'" '+(c.blend===m?'selected':'')+'>'+(m==='source-over'?'Normal':m)+'</option>').join('')+'</select></label>');
  let changed=ks=>ks.some(k=>c[k]!==def[k]||c.keys[k]?.length);
  let look=['light','contrast','sat','blur','soft'];
  html+='<div id=fxTools><b>Effects</b><select data-addfx aria-label="Add effect"><option value="">＋ Add effect…</option><optgroup label="Look">'+LOOKS.map(n=>'<option>'+esc(n)+'</option>').join('')+'</optgroup><optgroup label="Motion">'+MOTIONS.map(n=>'<option>'+esc(n)+'</option>').join('')+'</optgroup></select>'+(c.fx.length?'<button data-fxall=copy>Copy all</button>':'')+(effectClipboard.length?'<button data-fxall=paste>Paste</button>':'')+(c.fx.length?'<button data-fxall=preview>▶ Preview</button>':'')+'</div>'+
  (c.fx.map(f=>effectBox(c,f)).join('')||'<small>Drag an effect here, or onto the clip. Effects run from top to bottom.</small>')+
  groupBox('Color & blur',look.map(k=>propRow(c,k)).join(''),c.kind==='adjust'||changed(look))+
  groupBox('Crop & mask','<div class=row><button data-mask=draw>Pen mask</button><button data-mask=rect>Rectangle</button><button data-mask=ellipse>Ellipse</button><button data-mask=clear>Clear</button></div>'+['left','top','right','bottom',...(c.maskShape?['mx','my','mw','mh']:[])].map(k=>propRow(c,k)).join(''),!!(c.mask||c.maskShape)||changed(['left','top','right','bottom']))
 }
 html+=(c.file&&['audio','video'].includes(c.kind)?groupBox('Time Remapping',propRow(c,'rate'),false):'')+(c.pictureOnly?'<small>Picture only</small>':['bars','leader','video','audio','nest'].includes(c.kind)?groupBox('Audio',propRow(c,'volume')+(c.kind==='video'?'<button data-separate="1">Separate audio</button>':'')):'');
 b.innerHTML=html;b.scrollTop=top;showValues()
}
const clipName=c=>c.label||(c.kind==='text'?c.text:c.kind);
// Follow the playhead without rebuilding the panel.
function showValues(){
 let c=selected();if(!c)return;
 let b=$('inspector'),u=t-c.start;
 b.style.setProperty('--at',100*clamp(u/c.len)+'%');
 for(let el of b.querySelectorAll('.prop')){
  let p=propOf(c,el.dataset.row);if(!p)continue;
  let input=el.children[2],a=p.keys[p.k];
  if(document.activeElement!==input)input.value=num(propValue(p)*p.unit);
  el.children[4].textContent=a?.some(k=>Math.abs(k[0]+p.zero-u)<.016)?'◆':'◇'
 }
 if(graphOpen)graphPlayhead()
}
function commitProp(p,shown){
 let v=clamp(shown/p.unit,p.min,p.max);if(!Number.isFinite(v)||Math.abs(v-propValue(p))<1e-9)return;
 if(p.path==='rate'&&!P.auto&&!p.c.keys.rate?.length)p.c.len=Math.max(1/30,round(p.c.len*p.c.rate/v));
 writeProp(p,v)
}
$('inspector').onchange=e=>{
 let el=e.target,c=selected(),d=el.dataset;if(!c)return;
 let v=el.type==='number'?+el.value:el.type==='checkbox'?el.checked:el.value;
 if(el.type==='number'&&(el.value===''||!Number.isFinite(v)))return inspect();
 if(d.act==='toggle')return;
 if(d.addfx!==undefined){if(v)applyEffect(v,[c]);return}
 if(d.parent!==undefined){remember();if(!linkClip(c,v))say('That would make a loop');refresh();return}
 if(d.kt)return editKeys(d.kt,v);
 remember();
 if(d.path)commitProp(propOf(c,d.path),v);
 else if(d.ft){
  let f=c.fx.find(f=>f.id===el.closest('[data-fx]').dataset.fx);
  if(d.ft==='hold')f.hold=v;
  if(d.ft==='start'){if(f.len==null&&v>=c.len-1/30)v=c.len-1/30;moveEffect(c,f,round(v))}
  // An effect cannot last longer than its clip.
  if(d.ft==='len')f.len=clamp(round(v),1/30,Math.max(1/30,c.len-f.start));
  if(d.ft==='end')f.len=clamp(round(v-f.start),1/30,Math.max(1/30,c.len-f.start));
  if(d.ft==='fadeIn'||d.ft==='fadeOut')f[d.ft]=Math.max(0,v)
 }else if(d.k){
  if(d.k==='len')v=clamp(round(v),1/30,c.limit?(c.limit-c.offset)*100/c.rate:86400);
  if(d.k==='start')v=Math.max(0,round(v));
  if(d.k==='size')v=clamp(v,1,2000);
  c[d.k]=v
 }
 refresh()
};
// Typing a new start moves the whole effect, keys included.
function moveEffect(c,f,start){f.start=start}
$('inspector').addEventListener('toggle',e=>{if(e.target.dataset?.g)groupOpen.set(e.target.dataset.g,e.target.open)},true);
$('inspector').onclick=e=>{
 let c=selected(),b=e.target.closest('button,input[data-act]');if(!c||!b)return;
 let d=b.dataset,f=c.fx.find(f=>f.id===b.closest('[data-fx]')?.dataset.fx);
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
 if(d.separate){
  if(assets.get(c.file)?.sound===false)return say('No audio track');
  pause();remember();let a=splitSound(c);chooseGroup([c,a],c.id);refresh();return
 }
 if(d.mask){
  if(d.mask==='draw')return chooseTool('mask');
  remember();delete c.mask;delete c.maskShape;
  if(d.mask!=='clear'){c.maskShape=d.mask;Object.assign(c,{mx:50,my:50,mw:60,mh:60});for(let k of ['mx','my','mw','mh'])delete c.keys[k];groupOpen.set('Crop & mask',true)}
  refresh();return
 }
 propAction(c,d)
};
function propAction(c,d){
 let path=d.prev||d.next||d.reset||d.watch||d.key;if(!path)return;
 let p=propOf(c,path),a=p.keys[p.k]||[],u=t-c.start-p.zero;
 if(d.prev||d.next){let k=d.prev?a.findLast(k=>k[0]<u-.016):a.find(k=>k[0]>u+.016);if(k)seek(c.start+p.zero+k[0]);return}
 if(d.watch&&a.length&&!confirm('Remove '+p.label+' keyframes and keep the current value?'))return;
 remember();
 if(d.key){
  let i=a.findIndex(k=>Math.abs(k[0]-u)<.016);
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
 let lane=e.target.closest('.lane,.laneBox');if(!lane)return;
 let b=lane.getBoundingClientRect();
 if(!startLaneDrag(e,c,b.width/c.len))seek(c.start+clamp((e.clientX-b.left)/b.width)*c.len)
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
 return [...base,...fields.filter(k=>keyed.has(k)&&!base.includes(k)).map(k=>k),...c.fx.flatMap(f=>['fx:'+f.id,...Object.keys(FX[f.type]?.params||{}).map(k=>f.id+'.'+k).filter(k=>keyed.has(k))])]
}
function trackTops(){
 let y=RULER;
 return P.tracks.map(r=>{let at=y,c=laneClip(r);y+=TRACK+(c?lanePaths(c).length*LANE:0);return at})
}
function laneRows(r){
 let c=laneClip(r);if(!c)return '';
 let left=NAMES+c.start*px,w=c.len*px,at=z=>z*px+'px';
 return lanePaths(c).map(path=>{
  let f=path.startsWith('fx:')&&c.fx.find(f=>f.id===path.slice(3)),p=f?null:propOf(c,path);
  return '<div class="laneRow'+(f?' fxRow':'')+'" data-owner="'+c.id+'"><div class=name>'+(f?'<span title="'+esc(f.name)+'">ƒ '+esc(f.name)+'</span>':'<span title="'+esc(p.label)+'">'+esc(p.label)+'</span><button class=diamond data-key="'+path+'" title="Add or remove a key at the playhead">◇</button>')+'</div><div class=laneBox style="left:'+left+'px;width:'+w+'px">'+(f?spanBar(c,f,at):keyDots(p,at))+'</div></div>'
 }).join('')
}
function clipKeyTimes(c){
 return [...new Set(keyedPaths(c).flatMap(path=>{let p=propOf(c,path);return p.keys[p.k].map(k=>num(k[0]+p.zero,3))}))].filter(z=>z>=0&&z<=c.len)
}
function laneDown(e){
 let d=e.target.dataset;
 if(d.open){openTracks.has(d.open)?openTracks.delete(d.open):openTracks.add(d.open);timeline();return true}
 let row=e.target.closest('.laneRow');if(!row)return false;
 let c=P.clips.find(a=>a.id===row.dataset.owner);if(!c||track(c).lock)return true;
 pause();
 if(id!==c.id){marked.clear();id=c.id;keySel.clear();inspect();draw()}
 if(d.key){propAction(c,d);return true}
 if(e.target.closest('.name'))return true;
 if(startLaneDrag(e,c,px))return true;
 // Empty lane: drag a box around keys, or click to move the playhead.
 let b=$('inner').getBoundingClientRect();
 motionDrag={kind:'box',c,x:e.clientX,y:e.clientY,base:e.shiftKey||e.ctrlKey||e.metaKey?[...keySel]:[],at:(e.clientX-b.left-NAMES)/px};
 return true
}
function startLaneDrag(e,c,scale){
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
 let list=selectedKeys(c);
 motionDrag={kind:'keys',c,x:e.clientX,scale,list:list.map(a=>({...a,z:a.k[0]})),lead:k,zero:p.zero};
 seek(c.start+k[0]+p.zero);inspect();timeline();return true
}
const snapFrame=(c,z)=>{let near=t-c.start;return $('snap').checked&&Math.abs(z-near)*px<6?near:round(z)};
function dragKeys(m,d){
 // Keys cannot pass or land on a key that is not moving with them.
 let lead=m.list.find(a=>a.k===m.lead)||m.list[0],z=round(lead.z+m.zero+d)-m.zero;d=z-lead.z;
 for(let a of m.list)d=clamp(d,-a.z-a.p.zero,m.c.len-a.z-a.p.zero);
 let moving=new Set(m.list.map(a=>a.k));
 for(let a of m.list)if(a.p.keys[a.p.k].some(k=>!moving.has(k)&&Math.abs(k[0]-a.z-d)<.016))return false;
 for(let a of m.list)a.k[0]=a.z+d;
 for(let a of m.list)a.p.keys[a.p.k].sort((x,y)=>x[0]-y[0]);
 return true
}
function motionMove(e){
 let m=motionDrag,dx=e.clientX-m.x;
 if(!m.moved&&Math.hypot(dx,e.clientY-(m.y??e.clientY))<3)return;
 if(m.kind==='box'){m.moved=true;return boxKeys(e,m)}
 if(!m.moved){m.moved=true;remember()}
 if(m.graph)graphMove(e,m);
 else if(m.kind==='value'){
  let p=propOf(m.c,m.path);commitProp(p,m.v+dx*m.step*(e.shiftKey?10:e.altKey?.1:1));draw();timeline();return
 }else if(m.kind==='anchor')anchorMove(e,m);
 else if(m.kind==='keys'){if(dragKeys(m,dx/m.scale))t=clamp(m.c.start+m.lead[0]+m.zero,0,end())}
 else if(m.kind==='span'){
  let {c,f,o}=m,d=dx/m.scale;
  if(m.side==='left'){Object.assign(f,structuredClone(o));moveEffectStart(f,Math.min(m.end-1/30,snapFrame(c,Math.max(0,o.start+d))))}
  else if(m.side==='right'){let z=snapFrame(c,clamp(m.end+d,Math.max(0,o.start)+1/30,c.len));f.len=z>=c.len-.001&&o.len==null?null:z-o.start}
  else{let len=m.end-o.start;f.len=o.len==null&&d<=0&&o.start+d>=0?len:o.len??len;f.start=snapFrame(c,clamp(o.start+d,Math.min(o.start,0),c.len-1/30))}
 }
 draw();timeline();inspect()
}
function motionUp(e){
 let m=motionDrag;motionDrag=null;
 if(m.kind==='box'){
  $('inner').querySelector('.marquee')?.remove();
  if(!m.moved){keySel.clear();seek(m.at)}
  inspect();timeline();return
 }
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
  let i=list.findIndex(q=>Math.abs(q[0]-z)<.015);if(i>=0)list.splice(i,1);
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
  if(!dragKeys(m,(what==='frame'?v/30:v)-k[0]-p.zero))say('There is already a key at that time');
  t=p.c.start+p.zero+k[0]
 }
 refresh()
}
function setEase(k,e){k[2]=e==='Bezier'?{e,b:[...curveOf(k)]}:{e}}
// Delete, copy and paste act on keys while keys are selected.
function motionKey(e,key){
 let ctrl=e.ctrlKey||e.metaKey;
 if(ctrl&&key==='v'&&keyClipboard&&(keySel.size||!copiedClips.length)){pasteKeys();return true}
 if(ctrl&&key==='c'){if(selectedKeys().length){copyKeys();return true}keyClipboard=null}
 if(!selectedKeys().length)return false;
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
 let s=val(c,'scale')/100,r=val(c,'angle')*Math.PI/180,lx=(nx-ax)/100*h.w*s*(c.uniform?1:val(c,'wide')/100),ly=(ny-ay)/100*h.h*s;
 let next={ax:nx,ay:ny,x:px0+(lx*Math.cos(r)-ly*Math.sin(r))*100/stageW,y:py0+(lx*Math.sin(r)+ly*Math.cos(r))*100/stageH};
 for(let k in next)if(Math.abs(next[k]-val(c,k))>1e-6)writeProp(propOf(c,k),next[k])
}
