'use strict';
// Align, distribute, snapping guides and staggered animation for selected layers.
const guidePrefs={snap:true,safe:false,social:false};let guideLines=[];
try{Object.assign(guidePrefs,JSON.parse(localStorage.getItem('amadal-guides')))}catch{}
function boundsOf(h){
 let q=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>h.m.transformPoint(new DOMPoint(x*h.w,y*h.h))),xs=q.map(p=>p.x),ys=q.map(p=>p.y);
 return {l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)}
}
const boxOf=c=>{let h=hits.find(h=>h.c===c);return h&&boundsOf(h)};
const depthOf=(c,n=0)=>{let p=c.link?.id&&P.clips.find(a=>a.id===c.link.id);return p&&n<40?1+depthOf(p,n+1):0};
// Move a layer by stage pixels, whatever its parent does to its coordinates.
function nudge(c,dx,dy){
 let m=parentMatrix(c)?.inverse();if(m)[dx,dy]=[m.a*dx+m.c*dy,m.b*dx+m.d*dy];
 if(Math.abs(dx)>1e-6)writeProp(propOf(c,'x'),val(c,'x')+dx*100/stageW);if(Math.abs(dy)>1e-6)writeProp(propOf(c,'y'),val(c,'y')+dy*100/stageH)
}
function alignLayers(how,to=$('alignTo').value){
 pause();paint();let rows=group().filter(c=>usable(c)&&c.kind!=='adjust'&&boxOf(c)).sort((a,b)=>depthOf(a)-depthOf(b)),skipped=group().length-rows.length;
 if(!rows.length)return say('Select unlocked layers that are visible at the playhead');
 if(how==='anchor'){remember();for(let c of rows){centreAnchor(c);paint()}refresh();return say('Anchor centred')}
 let spread=how==='spreadX'||how==='spreadY';
 if(spread&&rows.length<3)return say('Select at least three layers to distribute');
 if(to==='selection'&&rows.length<2&&!spread)return say('Select at least two layers, or align to the frame');
 let boxes=rows.map(boxOf),all={l:Math.min(...boxes.map(b=>b.l)),r:Math.max(...boxes.map(b=>b.r)),t:Math.min(...boxes.map(b=>b.t)),b:Math.max(...boxes.map(b=>b.b))};
 if(to!=='selection'&&!spread)all={l:0,r:stageW,t:0,b:stageH};
 remember();
 let move=(c,b,dx,dy)=>{// Parents move first, so read each child's place again.
  let now=(paint(),boxOf(c));nudge(c,b.l+dx-now.l,b.t+dy-now.t)};
 if(spread){
  let [lo,hi]=how==='spreadX'?['l','r']:['t','b'],list=rows.map((c,i)=>({c,b:boxes[i]})).sort((p,q)=>p.b[lo]+p.b[hi]-q.b[lo]-q.b[hi]),room=all[hi]-all[lo]-list.reduce((s,a)=>s+a.b[hi]-a.b[lo],0),gap=room/(list.length-1),at=all[lo],plan=new Map();
  for(let a of list){plan.set(a.c,at-a.b[lo]);at+=a.b[hi]-a.b[lo]+gap}
  rows.forEach((c,i)=>move(c,boxes[i],how==='spreadX'?plan.get(c):0,how==='spreadY'?plan.get(c):0))
 }else rows.forEach((c,i)=>{let b=boxes[i];move(c,b,how==='left'?all.l-b.l:how==='right'?all.r-b.r:how==='centre'?(all.l+all.r-b.l-b.r)/2:0,how==='top'?all.t-b.t:how==='bottom'?all.b-b.b:how==='middle'?(all.t+all.b-b.t-b.b)/2:0)});
 refresh();say(rows.length+' aligned'+(skipped?' • '+skipped+' not visible here':''))
}
function centreAnchor(c){
 let h=hits.find(h=>h.c===c);if(!h)return;let [sx,sy]=ownScale(c),r=val(c,'angle')*Math.PI/180,lx=(50-val(c,'ax'))/100*h.w*sx,ly=(50-val(c,'ay'))/100*h.h*sy;
 let next={ax:50,ay:50,x:val(c,'x')+(lx*Math.cos(r)-ly*Math.sin(r))*100/stageW,y:val(c,'y')+(lx*Math.sin(r)+ly*Math.cos(r))*100/stageH};
 for(let k in next)if(Math.abs(next[k]-val(c,k))>1e-6)writeProp(propOf(c,k),next[k])
}
// While a layer is dragged: pull its edges and centre to the frame and to the other layers.
function snapMove(d,dx,dy,off){
 guideLines=[];if(off||!guidePrefs.snap||!d.box)return [dx,dy];
 let reach=7*viewScale(),b=d.box,fit=(marks,at)=>{let best=null;for(let m of marks)for(let e of at)if(Math.abs(m-e)<=reach&&(!best||Math.abs(m-e)<Math.abs(best.d)))best={d:m-e,m};return best};
 let x=fit(d.marksX,[b.l+dx,(b.l+b.r)/2+dx,b.r+dx]),y=fit(d.marksY,[b.t+dy,(b.t+b.b)/2+dy,b.b+dy]);
 if(x){dx+=x.d;guideLines.push([x.m,0,x.m,stageH])}if(y){dy+=y.d;guideLines.push([0,y.m,stageW,y.m])}
 return [dx,dy]
}
function snapPrepare(d,moving){
 let others=hits.filter(h=>!moving.includes(h.c)&&!['adjust','art'].includes(h.c.kind)).map(boundsOf);d.box=boxOf(d.c);
 d.marksX=[0,stageW/2,stageW,...others.flatMap(b=>[b.l,(b.l+b.r)/2,b.r])];d.marksY=[0,stageH/2,stageH,...others.flatMap(b=>[b.t,(b.t+b.b)/2,b.b])]
}
function arrangeGuides(){
 let z=viewScale();
 if(guideLines.length&&drag){g.save();g.strokeStyle='#ff6fae';g.lineWidth=1.2*z;for(let [a,b,c,d] of guideLines){g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()}g.restore()}
 let frame=(l,t,r,b,color)=>{g.strokeStyle=color;g.strokeRect(l*stageW,t*stageH,(r-l)*stageW,(b-t)*stageH)};
 g.save();g.lineWidth=1.2*z;g.setLineDash([7*z,5*z]);
 if(guidePrefs.safe){frame(.05,.05,.95,.95,'#ffffff88');frame(.1,.1,.9,.9,'#ffcb63aa')}
 if(guidePrefs.social)frame(.06,.12,.86,.8,'#93e08ccc');
 g.restore();
 for(let c of group())if(marked.size>1&&c.id!==id){let h=hits.find(h=>h.c===c);if(!h)continue;let q=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>h.m.transformPoint(new DOMPoint(x*h.w,y*h.h)));g.lineWidth=1.5*z;g.strokeStyle='#62d7fc99';g.beginPath();q.forEach((p,i)=>g[i?'lineTo':'moveTo'](p.x,p.y));g.closePath();g.stroke()}
}
$('alignPanel').onclick=e=>{let how=e.target.closest('[data-align]')?.dataset.align;if(how)alignLayers(how)};
$('alignPanel').onchange=e=>{let k=e.target.dataset.guide;if(!k)return;guidePrefs[k]=e.target.checked;try{localStorage.setItem('amadal-guides',JSON.stringify(guidePrefs))}catch{}draw()};
for(let el of $('alignPanel').querySelectorAll('[data-guide]'))el.checked=guidePrefs[el.dataset.guide];

/* ---------- stagger ---------- */
let stag=null;
const stagField=k=>$('sg'+k),stagNew=['Rise','Fade','Pop','Slide left','Slide right','Drop','Unfold','Focus','Elastic','Tilt','Curtain'];
function openStagger(){
 let rows=group().filter(usable);if(rows.length<2)return say('Select two or more visual layers first');
 pause();let tops=P.tracks.map(r=>r.id);rows=[...rows].sort((a,b)=>a.start-b.start||tops.indexOf(a.track)-tops.indexOf(b.track));
 stag={rows,was:new Map(rows.map(c=>[c.id,structuredClone(c.fx)])),t};
 stagField('Anim').innerHTML='<option value="">Their own effects</option>'+stagNew.map(n=>'<option>'+n+'</option>').join('');stagField('Anim').value=rows.some(c=>c.fx.length)?'':'Rise';
 stagOrder();$('staggerPanel').showPopover();stagShow()
}
const stagOrder=()=>{stagField('List').innerHTML=stag.rows.map((c,i)=>'<div class=row><b>'+(i+1)+'</b><span class=grow dir=auto>'+esc(clipName(c))+'</span><button data-up="'+i+'" title="Earlier" '+(i?'':'disabled')+'>▲</button><button data-down="'+i+'" title="Later" '+(i<stag.rows.length-1?'':'disabled')+'>▼</button></div>').join('')};
function stagDelays(){
 let n=stag.rows.length,v=Math.max(0,+stagField('Value').value||0),unit=stagField('Unit').value==='f'?1/fps():1,move=+stagField('Time').value||.65,mode=stagField('Mode').value;
 let gap=mode==='each'?v*unit:mode==='total'?v*unit/(n-1):move*(1-clamp(v/100,0,.95)),order=stag.rows.map((c,i)=>stagField('Order').value==='reverse'?n-1-i:i);
 return order.map(i=>round(i*gap))
}
function stagPut(){
 let name=stagField('Anim').value,move=clamp(+stagField('Time').value||.65,tick(),30),delays=stagDelays(),late=0;
 stag.rows.forEach((c,i)=>{
  let fx=structuredClone(stag.was.get(c.id)),at=(stagField('Head').checked?Math.max(0,round(stag.t)-c.start):0)+delays[i],room=c.len-tick();if(at>room){at=Math.max(0,room);late++}
  // The clip stays where it is; its animation starts later and holds its first state until then.
  if(name){let f=makeEffect(name,c.len,move);f.start=at;f.hold=true;fx.push(f)}
  else{let first=Math.min(...fx.filter(f=>Object.values(f.keys).some(a=>a.length)).map(f=>f.start));if(Number.isFinite(first))for(let f of fx)if(Object.values(f.keys).some(a=>a.length)){f.start+=at-first;f.hold=true}}
  c.fx=fx
 });
 stagField('Note').textContent=late?late+' layers are too short for their delay and start at their last frame.':'Delays: '+delays.map(d=>stamp(d)).join(', ');return delays
}
function stagShow(){
 let m=stagField('Mode').value;stagField('Unit').hidden=m==='overlap';stagField('ValueName').textContent=m==='each'?'Between layers':m==='total'?'Whole spread':'Overlap %';
 stagPut();timeline();draw()
}
function stagStop(keep){
 let s=stag;if(!s)return;stag=null;pause();
 let made=new Map(s.rows.map(c=>[c.id,c.fx]));for(let c of s.rows)c.fx=s.was.get(c.id);
 if(keep){remember();for(let c of s.rows){c.fx=made.get(c.id);for(let f of c.fx)f.id=uid();openTracks.add(c.track)}}
 t=s.t;refresh();if(keep)say('Staggered '+s.rows.length+' layers')
}
$('staggerPanel').ontoggle=e=>{if(e.newState==='closed')stagStop(false)};
$('staggerPanel').onchange=e=>{if(stag&&e.target.id?.startsWith('sg'))stagShow()};
$('staggerPanel').onclick=e=>{
 let d=e.target.dataset;if(!stag)return;
 if(d.up||d.down){let i=+(d.up??d.down),j=i+(d.up?-1:1);[stag.rows[i],stag.rows[j]]=[stag.rows[j],stag.rows[i]];stagOrder();stagShow()}
 if(d.stag==='preview'){let from=Math.min(...stag.rows.map(c=>c.start)),max=Math.max(...stag.rows.map((c,i)=>c.start+stagDelays()[i]));pause();t=stagField('Head').checked?stag.t:from;previewEnd=Math.min(end(),max+(+stagField('Time').value||.65)+(stagField('Head').checked?stag.t-from:0)+.6);play()}
 if(d.stag==='apply'){stagStop(true);$('staggerPanel').hidePopover()}
 if(d.stag==='cancel')$('staggerPanel').hidePopover()
};
$('stagger').onclick=openStagger;
