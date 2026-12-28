'use strict';
// Graph editor for the same keys the timeline and Effect Controls show. The value view plots the property itself;
// the speed view plots its exact rate of change. Both can be edited: points, handles, and the usual key eases.
let graphOpen=false,graphPath=null,graphView='value',graphBox=null,graphTime=null,graphRange=null;
const graphWith=new Set(),GRAPH_INK=['#72d6ed','#ff9d85','#93e08c','#ffcb63','#c9a7ff','#ff8fc7','#a8c0ff','#d8e36b'];
const inkOf=path=>{let k=path.split('.').at(-1),fixed={x:1,y:2,scale:0,wide:1,high:2,angle:3,opacity:4}[k];return GRAPH_INK[fixed??[...k].reduce((n,c)=>n+c.charCodeAt(0),0)%GRAPH_INK.length]};
function openGraph(path){
 graphOpen=path!==null;if(path){if(path!==graphPath)graphTime=graphRange=null;graphPath=path}
 $('graph').hidden=!graphOpen;document.body.classList.toggle('graphOn',graphOpen);
 $('graphToggle').className=graphOpen?'on':'';$('graphToggle').setAttribute('aria-pressed',graphOpen);
 timeline();inspect();if(path)drawGraph()
}
$('graphToggle').onclick=()=>openGraph(graphOpen?null:undefined);
$('graphBack').onclick=()=>openGraph(null);
$('graphSide').onclick=e=>{
 let b=e.target.closest('button'),d=b?.dataset||{};
 if(d.view){graphView=d.view;graphRange=null;for(let q of $('graphSide').querySelectorAll('[data-view]'))q.className=q===b?'on':''}
 else if(d.with){graphWith.has(d.with)?graphWith.delete(d.with):graphWith.add(d.with)}
 else if(d.path){if(e.ctrlKey||e.metaKey||e.shiftKey){if(graphPath&&d.path!==graphPath)graphWith.has(d.path)?graphWith.delete(d.path):graphWith.add(d.path)}else{graphPath=d.path;graphRange=null;keySel.clear();inspect()}}
 else return;
 drawGraph()
};
const propTitle=p=>(p.fx?p.fx.name+' · ':'')+p.label;
function graphProp(){
 let c=selected();if(!c||track(c).lock)return null;
 let paths=keyedPaths(c);
 if(!paths.includes(graphPath))graphPath=paths[0]||null;
 return graphPath&&propOf(c,graphPath)
}
// Points along one segment, from the curve itself: [time, value, speed] in shown units.
function segmentPoints(p,i,n=40){
 let a=p.keys[p.k],k=a[i],q=a[i+1],span=q[0]-k[0],rise=(q[1]-k[1])*p.unit,z=k[0]+p.zero,v=k[1]*p.unit;
 if(easeOf(k)==='Hold')return [[z,v,0],[z+span,v,0],[z+span,v+rise,0]];
 let [x1,y1,x2,y2]=curveOf(k),out=[];
 for(let j=0;j<=n;j++){
  let s=j/n,r=1-s,x=3*r*r*s*x1+3*r*s*s*x2+s**3,y=3*r*r*s*y1+3*r*s*s*y2+s**3;
  let dx=3*r*r*x1+6*r*s*(x2-x1)+3*s*s*(1-x2),dy=3*r*r*y1+6*r*s*(y2-y1)+3*s*s*(1-y2);
  out.push([z+x*span,v+y*rise,dx>1e-4?dy/dx*rise/span:dy===0?0:null])
 }
 return out
}
function curvePoints(p,l,r){
 let a=p.keys[p.k],first=a[0],last=a.at(-1),out=[];
 if(l<first[0]+p.zero)out.push([[l,first[1]*p.unit,0],[first[0]+p.zero,first[1]*p.unit,0]]);
 for(let i=0;i<a.length-1;i++)if(a[i+1][0]+p.zero>=l&&a[i][0]+p.zero<=r)out.push(segmentPoints(p,i));
 if(r>last[0]+p.zero)out.push([[last[0]+p.zero,last[1]*p.unit,0],[r,last[1]*p.unit,0]]);
 return out
}
// Keep a single compact row; exact numeric editing is a secondary view.
let numericKey=null;
const graphIcons={
 easy:'M3 19C14 19 10 5 21 5',
 in:'M3 19Q12 5 21 5',
 out:'M3 19Q15 19 21 5',
 linear:'M3 19L21 5',hold:'M3 19H15V5H21',
 auto:'M3 18C11 18 13 6 21 6M3 13L21 11M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 values:'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M10 4V8M16 10V14M8 16V20',
 back:'M20 12H4M10 6L4 12L10 18',
 del:'M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',
 link:'M10 14L14 10M9 11L6 14A3 3 0 0 0 10 18L13 15M11 9L14 6A3 3 0 0 1 18 10L15 13',
 unlink:'M8 12L5 15A3 3 0 0 0 9 19L12 16M12 8L15 5A3 3 0 0 1 19 9L16 12M4 4L20 20',
 plus:'M5 12H19M12 5V19',minus:'M5 12H19',
 keys:'M3 6V18M21 6V18M7 12L12 7L17 12L12 17Z',
 fit:'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14'
};
const graphButton=(icon,attr,label)=>'<button type="button" '+attr+' title="'+esc(label)+'" aria-label="'+esc(label)+'"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+graphIcons[icon]+'"/></svg></button>';
const compactGraphStyle=document.createElement('style');
compactGraphStyle.textContent=`
#graphBar{box-sizing:border-box;height:36px;min-height:36px;flex:0 0 36px;gap:3px;padding:3px 6px;overflow-y:hidden;scrollbar-width:thin;align-items:center}
#graphBar button{display:grid;place-items:center;padding:0;width:27px;height:26px;border-radius:5px;background:transparent;color:#aebfd1}
#graphBar button:hover,#graphBar button:focus-visible{background:#293c50;color:#91e7ff}
#graphBar button[data-keys]:hover{color:#ff918d;background:#47262d}
#graphBar .gSep{width:1px;height:15px;background:#354353;margin:0 3px;flex:none}
#graphBar label{display:flex;gap:4px;align-items:center}
#graphBar input{width:72px}
#graphBar button svg{pointer-events:none}
#graphBar button[data-ease]{color:#a7d6e5}
#graphBar button[data-values]{color:#ffce78}
#graphBar button[data-values]:first-child{margin-right:2px}
#graphBar .grow{flex:1;min-width:0}
`;
document.head.append(compactGraphStyle);
function graphBarUI(p){
 let c=selected(),all=selectedKeys(c),list=all.filter(q=>q.p.path===graphPath),a=p?.keys[p.k],one=list.length===1&&all.length===1,i=one?a.indexOf(list[0].k):-1,both=i>0&&i<a.length-1;
 let bar=$('graphBar'),html='',sep='<span class="gSep"></span>';
 if(!one||numericKey!==list[0].k)numericKey=null;
 if(numericKey){
  bar.innerHTML=graphButton('back','data-values','Back to curves')+keyFields(p,numericKey);
  return
 }
 if(list.length){
  html=Object.entries(KEY_EASES).map(([k,v])=>graphButton(k,'data-ease="'+k+'"',v+({easy:' (F9)',in:' (Shift+F9)',out:' (Ctrl+F9)'}[k]||''))).join('')+sep;
  if(both)html+=graphButton(linked(a,i)?'unlink':'link','data-link',linked(a,i)?'Separate handles':'Link handles');
  if(one)html+=graphButton('values','data-values','Time / Frame / Value');
  html+=graphButton('del','data-keys=del','Delete selected keys')
 }
 bar.innerHTML=html+'<span class=grow></span>'+graphButton('plus','data-zoom=in','Zoom in')+graphButton('minus','data-zoom=out','Zoom out')+graphButton('keys','data-zoom=keys','Zoom to keys')+graphButton('fit','data-zoom=fit','Fit clip')
}
function drawGraph(){
 let svg=$('plot'),p=graphProp(),c=selected(),W=svg.clientWidth,H=svg.clientHeight,keyed=c&&!track(c).lock?keyedPaths(c):[];
 $('graphList').innerHTML=keyed.map(k=>'<div class="gRow'+(k===graphPath?' on':'')+'"><button class=swatch data-with="'+k+'" style="--c:'+inkOf(k)+'" title="Show with the selected property">'+(k===graphPath||graphWith.has(k)?'●':'○')+'</button><button data-path="'+k+'" title="'+esc(propTitle(propOf(c,k)))+'">'+esc(propTitle(propOf(c,k)))+'</button></div>').join('')||'<small>'+(c?'Click ∿ next to a property to animate it. Its curve appears here.':'Select a clip.')+'</small>';
 if(!document.activeElement?.matches?.('#graphBar input'))graphBarUI(p);
 if(!p||!W){svg.innerHTML='';graphBox=null;return}
 let a=p.keys[p.k],speed=graphView==='speed',at=k=>k[0]+p.zero,column=speed?2:1;
 let [l,r]=graphTime||[Math.min(0,at(a[0])),Math.max(c.len,at(a.at(-1)))];if(r-l<1e-6)r=l+1;
 let main=curvePoints(p,l,r),box=motionDrag?.graph&&graphBox;
 // Properties in the same unit share the axis; the others are drawn to their own height.
 let others=[...graphWith].filter(k=>k!==graphPath&&keyed.includes(k)).map(k=>{let q=propOf(c,k);return {q,k,pts:curvePoints(q,l,r),same:['x','y'].includes(k)&&['x','y'].includes(graphPath)||['wide','high','scale'].includes(k)&&['wide','high','scale'].includes(graphPath)}});
 let bounds=list=>{let ys=list.flat().map(q=>q[column]).filter(v=>v!=null&&Math.abs(v)<1e7);let lo=Math.min(...ys),hi=Math.max(...ys),pad=(hi-lo)*.18||Math.max(1,Math.abs(hi)*.1);return [lo-pad,hi+pad]};
 if(!box){
  let [lo,hi]=graphRange||bounds([...main,...others.filter(o=>o.same).flatMap(o=>o.pts)]);
  box={l,r,lo,hi,W,H,L:58,T:24,R:14,B:10}
 }
 graphBox=box;
 let X=z=>box.L+(z-box.l)/(box.r-box.l)*(W-box.L-box.R),Y=(v,lo=box.lo,hi=box.hi)=>clamp(box.T+(hi-v)/(hi-lo)*(H-box.T-box.B),-4000,H+4000);
 let nice=(span,n)=>{let s=10**Math.floor(Math.log10(span/n));return [1,2,5,10].map(q=>q*s).find(q=>span/q<=n)||10*s},html='<defs><clipPath id=plotClip><rect x="'+box.L+'" y="'+box.T+'" width="'+Math.max(0,W-box.L-box.R)+'" height="'+Math.max(0,H-box.T-box.B)+'"/></clipPath></defs>';
 let sv=nice(box.hi-box.lo,Math.max(2,H/34)),st=[1,2,5,10].map(n=>n/fps()).concat(.5,1,2,5,10,30,60,120,300,600).find(s=>s/(box.r-box.l)*(W-box.L-box.R)>=58)||1200;
 html+='<rect class=axis x=0 y=0 width="'+W+'" height="'+(box.T-2)+'"/>';
 for(let v=Math.ceil(box.lo/sv)*sv;v<=box.hi;v+=sv)html+='<line class=grid x1="'+box.L+'" x2="'+(W-box.R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="4" y="'+(Y(v)+3)+'">'+num(v,sv<1?2:0)+(speed?'/s':'')+'</text>';
 for(let i=Math.ceil(box.l/st-1e-6);i*st<=box.r+1e-6;i++)html+='<line class=grid y1="'+box.T+'" y2="'+(H-box.B)+'" x1="'+X(i*st)+'" x2="'+X(i*st)+'"/><text x="'+(X(i*st)+3)+'" y="14">'+(st<1?stamp(i*st):fmt(i*st))+'</text>';
 let path=(parts,lo,hi)=>parts.map(q=>{let on=false;return q.map(s=>{if(s[column]==null){on=false;return ''}let cmd=on?'L':'M';on=true;return cmd+X(s[0]).toFixed(1)+' '+Y(s[column],lo,hi).toFixed(1)}).join('')}).join('');
 html+='<g clip-path="url(#plotClip)">';
 for(let o of others){let [lo,hi]=o.same?[box.lo,box.hi]:bounds(o.pts);html+='<path class=other style="stroke:'+inkOf(o.k)+'" d="'+path(o.pts,lo,hi)+'"/>'}
 let d=path(main);html+='<path class=curve style="stroke:'+inkOf(graphPath)+'" d="'+d+'"/><path class=hit d="'+d+'"/></g>';
 html+='<line id=graphNow class=now y1=0 y2="'+(H-box.B)+'"/><line id=graphHit class=nowHit y1=0 y2="'+(H-box.B)+'"/><path id=graphHead class=nowHead d="M-6 0H6V7L0 13L-6 7Z"/>';
 // Handles of the selected keys, on both sides.
 a.forEach((k,i)=>{
  if(!keySel.has(k))return;
  for(let side of ['in','out']){
   let s=sides[side](a,i);if(!s)continue;
   let n=side==='out'?a[i+1]:a[i-1],reach=(n[0]-k[0])*s.pull,x=X(at(k)+reach),flat=Math.abs(n[1]-k[1])<1e-9,slope=Number.isFinite(s.slope)?s.slope:0;
   let y=speed?Y(slope*p.unit):Y((k[1]+slope*reach)*p.unit),y0=speed?y:Y(k[1]*p.unit);
   html+='<line class=arm x1="'+X(at(k))+'" y1="'+y0+'" x2="'+x+'" y2="'+y+'"/><circle class=grip data-grip="'+side+'" data-key="'+i+'" cx="'+x+'" cy="'+y+'" r=6 ><title>'+(flat?'Both keys have the same value: only the timing of this handle can change':'Drag to shape the curve. Alt separates the two handles, Shift levels it')+'</title></circle>'
  }
 });
 a.forEach((k,i)=>{
  let x=X(at(k)),l=sides.in(a,i),r=sides.out(a,i),s=r||l,v=speed?(s&&Number.isFinite(s.slope)?s.slope:0)*p.unit:k[1]*p.unit,y=Y(v);if(x<box.L-6||x>W-box.R+6)return;
  if(speed&&l&&r&&Number.isFinite(l.slope)&&Math.abs(l.slope-r.slope)>1e-6)html+='<circle class=in data-gk="'+i+'" data-side=in cx="'+x+'" cy="'+Y(l.slope*p.unit)+'" r=4.5 />';
  html+='<rect class="k'+(keySel.has(k)?' on':'')+'" data-gk="'+i+'" x="'+(x-5)+'" y="'+(y-5)+'" width=10 height=10 transform="rotate('+(easeOf(k)==='Hold'?0:45)+' '+x+' '+y+')"/>'
 });
 if(motionDrag?.graph==='box'&&motionDrag.box){let [x,y,w,h]=motionDrag.box;html+='<rect class=ink x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>'}
 svg.innerHTML=html;graphPlayhead()
}
const unitName=p=>['x','y'].includes(p.k)&&!p.fx?' (px)':/%/.test(p.label)?'':/°/.test(p.label)?'':'';
function graphPlayhead(){
 let c=selected(),b=graphBox;if(!$('graphNow')||!c||!b)return;
 let x=b.L+(t-c.start-b.l)/(b.r-b.l)*(b.W-b.L-b.R),out=x<b.L-1||x>b.W-b.R+1;
 for(let n of ['graphNow','graphHit']){let el=$(n);el.setAttribute('x1',x);el.setAttribute('x2',x);el.style.display=out?'none':''}
 $('graphHead').setAttribute('transform','translate('+x+' 0)');$('graphHead').style.display=out?'none':''
}
function graphPoint(e){
 let q=$('plot').getBoundingClientRect(),b=graphBox;
 return [b.l+(e.clientX-q.left-b.L)/(b.W-b.L-b.R)*(b.r-b.l),b.hi-(e.clientY-q.top-b.T)/(b.H-b.T-b.B)*(b.hi-b.lo)]
}
let lastPlot={};
$('plot').onpointerdown=e=>{
 let p=graphProp();if(!p||!graphBox)return;
 e.preventDefault();let c=p.c,[z,v]=graphPoint(e),d=e.target.dataset,a=p.keys[p.k];
 if(e.button===1||e.button===0&&tool==='h'){hold(e);pause();motionDrag={graph:'pan',c,x:e.clientX,y:e.clientY,b:{...graphBox}};return}
 if(e.button)return;
 if(e.target.matches('.axis,.nowHead,.nowHit')){let b=graphBox,q=$('plot').getBoundingClientRect();return startScrub(e,$('plot'),x=>c.start+clamp(b.l+(x-q.left-b.L)/(b.W-b.L-b.R)*(b.r-b.l),0,c.len))}
 document.activeElement?.blur?.();hold(e);pause();
 if(d.grip){
  let i=+d.key,k=a[i];motionDrag={graph:'grip',c,path:p.path,k,side:d.grip,both:linked(a,i),x:e.clientX,y:e.clientY};return
 }
 if(d.gk!==undefined){
  let k=a[d.gk];
  if(e.shiftKey||e.ctrlKey||e.metaKey)keySel.has(k)?keySel.delete(k):keySel.add(k);
  else if(!keySel.has(k)){keySel.clear();keySel.add(k)}
  let list=selectedKeys(c),i=+d.gk;
  if(list.length)motionDrag={graph:graphView==='speed'?'speed':'keys',c,path:p.path,x:e.clientX,y:e.clientY,from:[z,v],k,side:d.side,both:linked(a,i),lead:keySel.has(k)?k:list[0].k,solo:e.shiftKey||e.ctrlKey||e.metaKey?null:k,zero:p.zero,list:list.map(q=>({...q,z:q.k[0],v:q.k[1]}))};
  t=clamp(round(c.start+p.zero+k[0]),0,end());draw();inspect();timeline();drawGraph();return
 }
 let again=e.timeStamp-lastPlot.at<400&&Math.abs(lastPlot.x-e.clientX)<5;lastPlot={x:e.clientX,at:e.timeStamp};
 if(again&&graphView==='value'){
  let u=round(clamp(z,0,c.len));lastPlot={};t=c.start+u;remember();
  if(!a.some(k=>Math.abs(k[0]+p.zero-u)<near()))splitKey(a,u-p.zero,propValue(p));
  a.sort((x,y)=>x[0]-y[0]);keySel.clear();keySel.add(a.find(k=>Math.abs(k[0]+p.zero-u)<near()));refresh();return
 }
 // Click an empty place to move the playhead, or drag a box around keys.
 let q=$('plot').getBoundingClientRect();
 motionDrag={graph:'box',c,path:p.path,x:e.clientX,y:e.clientY,ox:e.clientX-q.left,oy:e.clientY-q.top,at:c.start+clamp(z,0,c.len),base:e.shiftKey||e.ctrlKey||e.metaKey?[...keySel]:[]}
};
function graphMove(e,m){
 let p=propOf(m.c,m.path||graphPath),[z,v]=graphBox?graphPoint(e):[0,0];
 if(m.graph==='pan'){let b=m.b,dz=(e.clientX-m.x)/(b.W-b.L-b.R)*(b.r-b.l),dv=(e.clientY-m.y)/(b.H-b.T-b.B)*(b.hi-b.lo);graphTime=[b.l-dz,b.r-dz];graphRange=[b.lo+dv,b.hi+dv];return}
 let a=p.keys[p.k];
 if(m.graph==='grip'||m.graph==='speed'){
  let i=a.indexOf(m.k),k=m.k,s=sides[m.side||(sides.out(a,i)?'out':'in')](a,i);if(!s)return;
  let side=m.side||(sides.out(a,i)?'out':'in'),n=side==='out'?a[i+1]:a[i-1],span=Math.abs(n[0]-k[0]),dir=side==='out'?1:-1,pull=s.pull,slope=Number.isFinite(s.slope)?s.slope:0;
  if(m.graph==='grip'){pull=clamp(dir*(z-p.zero-k[0])/span,.001,1);slope=graphView==='speed'?v/p.unit:(v/p.unit-k[1])/(dir*pull*span)}else slope=v/p.unit;
  if(e.shiftKey)slope=0;
  if(e.altKey&&m.both){m.both=false;k[2]={...(k[2]||{e:'Smooth'}),split:true}}
  setSide(a,i,side,slope,pull);
  if(m.both){let o=side==='out'?'in':'out',q=sides[o](a,i);if(q)setSide(a,i,o,slope,q.pull)}
  if(Math.abs(n[1]-k[1])<1e-9)say('These two keys have the same value, so only timing can change');
  return
 }
 let dz=z-m.from[0],dv=v-m.from[1];
 if(e.shiftKey)if(Math.abs(e.clientX-m.x)>Math.abs(e.clientY-m.y))dv=0;else dz=0;
 dragKeys(m,dz);
 for(let q of m.list)if(q.p.path===m.path)q.k[1]=clamp(q.v+dv/p.unit,p.min,p.max);
 t=clamp(m.c.start+m.lead[0]+m.zero,0,end())
}
function graphBoxMove(e,m){
 let q=$('plot').getBoundingClientRect(),x=e.clientX-q.left,y=e.clientY-q.top,l=Math.min(x,m.ox),top=Math.min(y,m.oy),r=Math.max(x,m.ox),b=Math.max(y,m.oy),a=propOf(m.c,m.path).keys[propOf(m.c,m.path).k];
 m.box=[l,top,r-l,b-top];keySel.clear();for(let k of m.base)keySel.add(k);
 for(let el of $('plot').querySelectorAll('rect.k')){let kx=+el.getAttribute('x')+5,ky=+el.getAttribute('y')+5;if(kx>=l&&kx<=r&&ky>=top&&ky<=b)keySel.add(a[el.dataset.gk])}
 drawGraph()
}
function graphBoxEnd(m){if(!m.moved){keySel.clear();t=clamp(round(m.at),0,end());draw()}inspect();timeline()}
$('plot').addEventListener('wheel',e=>{
 let c=selected(),b=graphBox;if(!c||!b)return;e.preventDefault();
 let [z,v]=graphPoint(e),k=1.18**Math.sign(e.deltaY||e.deltaX);
 if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){let d=(e.deltaX||e.deltaY)/b.W*(b.r-b.l);graphTime=[b.l+d,b.r+d]}
 else if(e.ctrlKey||e.metaKey||e.altKey)graphRange=[v-(v-b.lo)*k,v+(b.hi-v)*k];
 else zoomGraph(k,z);
 graphBox=null;drawGraph()
},{passive:false});
function zoomGraph(k,z){let b=graphBox;graphTime=(b.r-b.l)*k<3/fps()?[b.l,b.r]:[z-(z-b.l)*k,z+(b.r-z)*k]}
$('graphBar').onclick=e=>{
 let b=e.target.closest('button'),d=b?.dataset,p=graphProp();if(!d||!p)return;let a=p.keys[p.k],c=p.c;
 if(d.values!==undefined){numericKey=numericKey?null:selectedKeys(c)[0]?.k;graphBarUI(p);return}
 b.blur();
 if(d.ease)return easeKeys(d.ease);
 if(d.keys==='del')return deleteKeys();
 if(d.link!==undefined){
  let k=selectedKeys(c)[0]?.k,i=a.indexOf(k);if(i<1)return;remember();
  if(linked(a,i))k[2]={...(k[2]||{e:'Smooth'}),split:true};
  else{let l=sides.in(a,i),r=sides.out(a,i);delete k[2]?.split;if(l&&r){let s=[l.slope,r.slope].map(v=>Number.isFinite(v)?v:0),m=(s[0]+s[1])/2;setSide(a,i,'in',m,l.pull);setSide(a,i,'out',m,r.pull)}}
  return refresh()
 }
 if(d.zoom==='fit')graphTime=graphRange=null;
 if(d.zoom==='keys'){let q=[a[0][0]+p.zero,a.at(-1)[0]+p.zero],pad=(q[1]-q[0])*.08||.5;graphTime=[q[0]-pad,q[1]+pad];graphRange=null}
 if(d.zoom==='in'||d.zoom==='out')zoomGraph(d.zoom==='in'?.6:1/.6,clamp(t-c.start,graphBox.l,graphBox.r));
 graphBox=null;drawGraph()
};
$('graphBar').onchange=e=>{let k=e.target.dataset.kt,v=+e.target.value;if(k&&e.target.value!==''&&Number.isFinite(v)){e.target.blur();editKeys(k,v)}};
$('graphBar').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')e.target.blur();if(e.key==='Escape'&&numericKey){numericKey=null;graphBarUI(graphProp())}};
new ResizeObserver(()=>{if(graphOpen&&P)drawGraph()}).observe($('plot'));
