'use strict';
// Graph editor: one property's value curve with draggable keys and Bezier handles, or its speed.
let graphOpen=false,graphPath=null,graphView='value',graphFit=false,graphBox=null;
$('graphToggle').onclick=()=>{
 graphOpen=!graphOpen;$('graph').hidden=!graphOpen;$('tracks').hidden=graphOpen;
 $('graphToggle').className=graphOpen?'on':'';$('graphToggle').setAttribute('aria-pressed',graphOpen);
 timeline()
};
$('graphSide').onclick=e=>{
 let d=e.target.dataset;
 if(d.view){graphView=d.view;for(let b of $('graphSide').querySelectorAll('[data-view]'))b.className=b===e.target?'on':''}
 else if(d.fit!==undefined){graphFit=!graphFit;e.target.className=graphFit?'on':''}
 else if(d.path){graphPath=d.path;keySel.clear();inspect()}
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
const speedAt=(p,u)=>{let h=1/600;return (keyValue(p.keys[p.k],0,u+h)-keyValue(p.keys[p.k],0,u-h))/(2*h)*p.unit};
function drawGraph(){
 let svg=$('plot'),p=graphProp(),c=selected(),W=svg.clientWidth,H=svg.clientHeight;
 $('graphList').innerHTML=c&&!track(c).lock?keyedPaths(c).map(k=>'<button data-path="'+k+'" class="'+(k===graphPath?'on':'')+'">'+esc(propTitle(propOf(c,k)))+'</button>').join('')||'<small>Click ◇ next to a property to animate it. Its curve appears here.</small>':'<small>Select a clip.</small>';
 if(!p||!W){svg.innerHTML='';graphBox=null;return}
 let a=p.keys[p.k],speed=graphView==='speed',at=k=>k[0]+p.zero,l=0,r=c.len;
 if(graphFit&&a.length>1){l=at(a[0]);r=at(a.at(-1));let pad=(r-l)*.08;l-=pad;r+=pad}
 let steps=Math.min(600,Math.max(80,Math.round(W/3))),pts=[];
 for(let i=0;i<=steps;i++){let z=l+(r-l)*i/steps;pts.push([z,speed?speedAt(p,z-p.zero):keyValue(a,0,z-p.zero)*p.unit])}
 let box=motionDrag?.graph&&graphBox;
 if(!box){
  let ys=pts.map(q=>q[1]);if(!speed)for(let k of a)ys.push(k[1]*p.unit);
  let lo=Math.min(...ys),hi=Math.max(...ys),pad=(hi-lo)*.22||Math.max(1,Math.abs(hi)*.1);
  box={l,r,lo:lo-pad,hi:hi+pad,W,H,L:52,T:10,R:16,B:22}
 }
 graphBox=box;
 let X=z=>box.L+(z-box.l)/(box.r-box.l)*(W-box.L-box.R),Y=v=>box.T+(box.hi-v)/(box.hi-box.lo)*(H-box.T-box.B);
 let step=(span,n)=>{let s=10**Math.floor(Math.log10(span/n));return [1,2,5,10].map(q=>q*s).find(q=>span/q<=n)||10*s},html='';
 let sv=step(box.hi-box.lo,Math.max(3,H/38)),st=step(box.r-box.l,Math.max(3,W/80));
 for(let v=Math.ceil(box.lo/sv)*sv;v<=box.hi;v+=sv)html+='<line class=grid x1="'+box.L+'" x2="'+(W-box.R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="4" y="'+(Y(v)+3)+'">'+num(v,sv<1?2:0)+(speed?'/s':'')+'</text>';
 for(let z=Math.ceil(box.l/st-1e-9)*st;z<=box.r;z+=st)html+='<line class=grid y1="'+box.T+'" y2="'+(H-box.B)+'" x1="'+X(z)+'" x2="'+X(z)+'"/><text x="'+(X(z)-8)+'" y="'+(H-7)+'">'+num(z)+'s</text>';
 let d=pts.map(([z,v],i)=>(i?'L':'M')+X(z).toFixed(1)+' '+Y(v).toFixed(1)).join('');
 html+='<path class=curve d="'+d+'"/><path class=hit d="'+d+'"/><line id=graphNow class=now y1="'+box.T+'" y2="'+(H-box.B)+'"/>';
 if(!speed)a.forEach((k,i)=>{
  let next=a[i+1];if(!next||!(keySel.has(k)||keySel.has(next))||easeOf(k)==='Hold')return;
  let b=curveOf(k),span=next[0]-k[0],rise=(next[1]-k[1])*p.unit;
  for(let [h,from] of [[0,k],[2,next]]){
   let x=X(at(k)+b[h]*span),y=Y(k[1]*p.unit+b[h+1]*rise);
   html+='<line class=arm x1="'+X(at(from))+'" y1="'+Y(from[1]*p.unit)+'" x2="'+x+'" y2="'+y+'"/><circle class=grip data-grip="'+h+'" data-seg="'+i+'" cx="'+x+'" cy="'+y+'" r=6 />'
  }
 });
 a.forEach((k,i)=>{let x=X(at(k)),y=Y(speed?speedAt(p,k[0]+1/300):k[1]*p.unit);html+='<rect class="k'+(keySel.has(k)?' on':'')+'" data-gk="'+i+'" x="'+(x-5)+'" y="'+(y-5)+'" width=10 height=10 transform="rotate('+(easeOf(k)==='Hold'?0:45)+' '+x+' '+y+')"/>'});
 svg.innerHTML=html;graphPlayhead()
}
function graphPlayhead(){
 let el=$('graphNow'),c=selected(),b=graphBox;if(!el||!c||!b)return;
 let x=b.L+(t-c.start-b.l)/(b.r-b.l)*(b.W-b.L-b.R);
 el.setAttribute('x1',x);el.setAttribute('x2',x);el.style.display=x<b.L-1||x>b.W-b.R+1?'none':''
}
function graphPoint(e){
 let q=$('plot').getBoundingClientRect(),b=graphBox;
 return [b.l+(e.clientX-q.left-b.L)/(b.W-b.L-b.R)*(b.r-b.l),b.hi-(e.clientY-q.top-b.T)/(b.H-b.T-b.B)*(b.hi-b.lo)]
}
$('plot').onpointerdown=e=>{
 let p=graphProp();if(!p||!graphBox||e.button)return;
 pause();e.preventDefault();
 let a=p.keys[p.k],d=e.target.dataset,c=p.c,[z,v]=graphPoint(e);
 if(d.grip!==undefined){motionDrag={graph:'grip',c,path:p.path,k:a[d.seg],next:a[+d.seg+1],h:+d.grip,x:e.clientX,y:e.clientY};return}
 if(d.gk!==undefined){
  let k=a[d.gk];
  if(e.shiftKey||e.ctrlKey||e.metaKey)keySel.has(k)?keySel.delete(k):keySel.add(k);
  else if(!keySel.has(k)){keySel.clear();keySel.add(k)}
  let list=selectedKeys(c);
  if(list.length)motionDrag={graph:'keys',c,path:p.path,x:e.clientX,y:e.clientY,from:[z,v],lead:keySel.has(k)?k:list[0].k,zero:p.zero,list:list.map(q=>({...q,z:q.k[0],v:q.k[1]}))};
  seek(c.start+p.zero+k[0]);inspect();drawGraph();return
 }
 if(e.detail===2&&graphView==='value'){
  let u=round(clamp(z,0,c.len));t=c.start+u;remember();
  if(!a.some(k=>Math.abs(k[0]+p.zero-u)<.016))splitKey(a,u-p.zero,propValue(p));
  a.sort((x,y)=>x[0]-y[0]);keySel.clear();keySel.add(a.find(k=>Math.abs(k[0]+p.zero-u)<.016));refresh();return
 }
 if(!e.shiftKey)keySel.clear();
 seek(c.start+clamp(z,0,c.len));inspect();drawGraph()
};
function graphMove(e,m){
 let p=propOf(m.c,m.path),[z,v]=graphPoint(e);
 if(m.graph==='grip'){
  let {k,next,h}=m,b=[...curveOf(k)],rise=(next[1]-k[1])*p.unit;
  b[h]=clamp((z-p.zero-k[0])/(next[0]-k[0]));
  // A flat segment has no height to scale a handle by, so only its time moves.
  if(Math.abs(rise)>1e-9)b[h+1]=clamp((v-k[1]*p.unit)/rise,-3,4);
  if(e.shiftKey)b[h+1]=h?1:0;
  k[2]={e:'Bezier',b};return
 }
 let dz=z-m.from[0],dv=v-m.from[1];
 if(e.shiftKey)if(Math.abs(e.clientX-m.x)>Math.abs(e.clientY-m.y))dv=0;else dz=0;
 dragKeys(m,dz);
 if(graphView==='value')for(let a of m.list)if(a.p.path===m.path)a.k[1]=clamp(a.v+dv/p.unit,p.min,p.max);
 t=clamp(m.c.start+m.lead[0]+m.zero,0,end())
}
new ResizeObserver(()=>{if(graphOpen)drawGraph()}).observe($('plot'));
