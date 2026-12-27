'use strict';
// Vector shapes. Every shape stays numbers: size, corner radius, fill, stroke and trim are properties with their own keys.
// A free path is {closed, pts:[[x, y, inX, inY, outX, outY], …]}; handles are offsets from their point, in pixels at c.base size.
const SHAPES={rect:['Rectangle','M3 5H21V19H3Z'],round:['Rounded rectangle','M7 5H17Q21 5 21 9V15Q21 19 17 19H7Q3 19 3 15V9Q3 5 7 5Z'],ellipse:['Ellipse','M12 5C17 5 21 8 21 12S17 19 12 19 3 16 3 12 7 5 12 5Z'],triangle:['Triangle','M12 4L21 20H3Z'],polygon:['Polygon','M12 3L21 9.5L17.5 20H6.5L3 9.5Z'],star:['Star','M12 3L14.6 9.2L21 9.7L16 14L17.6 20.5L12 17L6.4 20.5L8 14L3 9.7L9.4 9.2Z'],line:['Line','M4 20L20 4'],arrow:['Arrow','M4 20L20 4M11 4H20V13'],bubble:['Speech bubble','M5 4H19Q21 4 21 6V14Q21 16 19 16H12L7 21V16H5Q3 16 3 14V6Q3 4 5 4Z']};
// Properties that only some layers have. [label, default, min, max]
const KIND={
 shape:{width:['Width px',650,1,8000],height:['Height px',240,1,8000],rad:['Corner radius',0,0,4000],r1:['Top left',0,0,4000],r2:['Top right',0,0,4000],r3:['Bottom right',0,0,4000],r4:['Bottom left',0,0,4000],fillA:['Fill opacity %',100,0,100],lw:['Stroke width',0,0,400],lineA:['Stroke opacity %',100,0,100],dash:['Dash length',0,0,1000],gap:['Dash gap',0,0,1000],sides:['Sides',6,3,24],tips:['Points',5,3,40],inner:['Inner radius %',45,1,100],from:['Trim start %',0,0,100],to:['Trim end %',100,0,100],shift:['Trim offset %',0,-1000,1000],head:['Tip size',0,0,600],shadow:['Shadow',0,0,300]}
};
const kindDef=c=>KIND[c.kind];
const isLine=c=>c.shape==='line'||c.shape==='arrow',openShape=c=>isLine(c)||(c.shape==='path'&&!c.paths.some(p=>p.closed));

const ROUND=.5522847498;
// Outline as subpaths of cubic segments: {closed, pts} like a free path.
function shapeOutline(c,w,h){
 let X=w/2,Y=h/2,corner=list=>[{closed:true,pts:list.map(([x,y])=>[x,y,0,0,0,0])}],ring=(n,at)=>Array.from({length:n},(_,i)=>{let a=-Math.PI/2+i*2*Math.PI/n,k=at?.(i)??1;return [X*k*Math.cos(a),Y*k*Math.sin(a)]});
 switch(c.shape){
  case 'ellipse':{let a=X*ROUND,b=Y*ROUND;return [{closed:true,pts:[[0,-Y,-a,0,a,0],[X,0,0,-b,0,b],[0,Y,a,0,-a,0],[-X,0,0,b,0,-b]]}]}
  case 'triangle':return corner([[0,-Y],[X,Y],[-X,Y]]);
  case 'polygon':return corner(ring(Math.round(clamp(val(c,'sides'),3,24))));
  case 'star':{let n=Math.round(clamp(val(c,'tips'),3,40)),q=val(c,'inner')/100;return corner(ring(n*2,i=>i%2?q:1))}
  case 'line':case 'arrow':return [{closed:false,pts:[[-X,0,0,0,0,0],[X,0,0,0,0,0]]}];
  case 'bubble':{let b=Y-h*.22;return corner([[-X,-Y],[X,-Y],[X,b],[-X+w*.36,b],[-X+w*.16,Y],[-X+w*.18,b],[-X,b]])}
  case 'path':{let kx=w/c.base[0],ky=h/c.base[1];return c.paths.map(p=>({closed:p.closed,pts:p.pts.map(q=>q.map((v,i)=>v*(i%2?ky:kx)))}))}
 }
 return corner([[-X,-Y],[X,-Y],[X,Y],[-X,Y]])
}
// Round sharp corners. A radius too large for its edges is reduced, like the corners of a rounded rectangle.
function roundCorners(path,radii){
 let p=path.pts,n=p.length,sharp=i=>p[i].slice(2).every(v=>!v);
 if(!path.closed||n<3)return path;
 let reach=p.map((q,i)=>{
  let r=radii(i);if(!r||!sharp(i))return 0;
  let a=p[(i+n-1)%n],b=p[(i+1)%n],u=[a[0]-q[0],a[1]-q[1]],v=[b[0]-q[0],b[1]-q[1]],cos=(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)||1);
  return r/Math.tan(Math.acos(clamp(cos,-1,1))/2)||0
 }),edge=i=>Math.hypot(p[(i+1)%n][0]-p[i][0],p[(i+1)%n][1]-p[i][1]),fit=1;
 for(let i=0;i<n;i++){let need=reach[i]+reach[(i+1)%n];if(need>edge(i))fit=Math.min(fit,edge(i)/need)}
 let pts=[];
 p.forEach((q,i)=>{
  let d=reach[i]*fit;if(d<.01)return pts.push(q);
  let a=p[(i+n-1)%n],b=p[(i+1)%n],la=Math.hypot(a[0]-q[0],a[1]-q[1]),lb=Math.hypot(b[0]-q[0],b[1]-q[1]),ua=[(a[0]-q[0])/la,(a[1]-q[1])/la],ub=[(b[0]-q[0])/lb,(b[1]-q[1])/lb];
  let half=Math.acos(clamp(ua[0]*ub[0]+ua[1]*ub[1],-1,1))/2,turn=Math.PI-2*half,k=4/3*Math.tan(turn/4)*d*Math.tan(half);
  pts.push([q[0]+ua[0]*d,q[1]+ua[1]*d,0,0,-ua[0]*k,-ua[1]*k],[q[0]+ub[0]*d,q[1]+ub[1]*d,-ub[0]*k,-ub[1]*k,0,0])
 });
 return {closed:true,pts}
}
function shapePaths(c,w,h){
 let paths=shapeOutline(c,w,h);if(isLine(c)||c.shape==='ellipse')return paths;
 let rad=val(c,'rad'),four=c.corners&&c.shape==='rect'&&['r1','r2','r3','r4'].map(k=>val(c,k));
 // The three points of a speech bubble's tail stay sharp.
 return rad>0||four?paths.map(p=>roundCorners(p,i=>four?four[i]:c.shape==='bubble'&&i>2&&i<6?0:rad)):paths
}
function trace(q,paths){
 for(let {closed,pts} of paths){
  pts.forEach((p,i)=>{if(!i)return q.moveTo(p[0],p[1]);let a=pts[i-1];curveTo(q,a,p)});
  if(closed&&pts.length>1){curveTo(q,pts.at(-1),pts[0]);q.closePath()}
 }
}
const curveTo=(q,a,b)=>a[4]||a[5]||b[2]||b[3]?q.bezierCurveTo(a[0]+a[4],a[1]+a[5],b[0]+b[2],b[1]+b[3],b[0],b[1]):q.lineTo(b[0],b[1]);
// Straight pieces with running lengths, for trimming a stroke and for things that travel along it.
function flatten(paths){
 let total=0,lines=[];
 for(let {closed,pts} of paths){
  let line=[[pts[0][0],pts[0][1],total]];
  for(let i=1;i<pts.length+(closed?1:0);i++){
   let a=pts[i-1],b=pts[i%pts.length],bent=a[4]||a[5]||b[2]||b[3],n=bent?28:1;
   for(let j=1;j<=n;j++){
    let s=j/n,r=1-s,at=k=>r**3*a[k]+3*r*r*s*(a[k]+a[4+k])+3*r*s*s*(b[k]+b[2+k])+s**3*b[k],p=line.at(-1),x=at(0),y=at(1);
    total+=Math.hypot(x-p[0],y-p[1]);line.push([x,y,total])
   }
  }
  lines.push(line)
 }
 return {lines,total}
}
function cutLines({lines,total},a,b){
 let out=[],A=a*total,B=b*total;
 for(let line of lines){
  let part=[];
  for(let i=1;i<line.length;i++){
   let p=line[i-1],q=line[i],span=q[2]-p[2];if(q[2]<A||p[2]>B||!span)continue;
   let at=d=>{let f=(d-p[2])/span;return [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f]};
   if(!part.length)part.push(at(Math.max(A,p[2])));part.push(at(Math.min(B,q[2])))
  }
  if(part.length>1)out.push(part)
 }
 return out
}
function drawShape(c,w,h,k){
 let paths=shapePaths(c,w,h),line=openShape(c),lw=val(c,'lw')||(line?6:0),alpha=g.globalAlpha,shadow=val(c,'shadow'),head=val(c,'head');
 if(shadow){g.shadowColor='#00081a70';g.shadowBlur=shadow*k;g.shadowOffsetY=shadow*.35*k}
 if(!line&&val(c,'fillA')>0){
  g.globalAlpha=alpha*val(c,'fillA')/100;g.fillStyle=c.color;
  if(c.color2){let a=(c.grad??90)*Math.PI/180,x=Math.cos(a)*w/2,y=Math.sin(a)*h/2,q=g.createLinearGradient(-x,-y,x,y);q.addColorStop(0,c.color);q.addColorStop(1,c.color2);g.fillStyle=q}
  g.beginPath();
  if(c.shape==='rect')g.roundRect(-w/2,-h/2,w,h,c.corners?['r1','r2','r3','r4'].map(n=>val(c,n)):val(c,'rad'));else trace(g,paths);
  g.fill('evenodd');g.shadowColor='transparent'
 }
 if(!lw)return;
 let from=val(c,'from')/100,to=val(c,'to')/100,shift=val(c,'shift')/100;
 g.globalAlpha=alpha*val(c,'lineA')/100;g.strokeStyle=g.fillStyle=c.line;g.lineWidth=lw;g.lineJoin='round';g.lineCap=c.cap||'round';
 let dash=val(c,'dash');if(dash>0)g.setLineDash([dash,val(c,'gap')||dash]);
 let tip=head>0&&(c.marker||(c.shape==='arrow'?'arrow':''));
 if(from<=0&&to>=1&&!shift&&!tip){g.beginPath();trace(g,paths);g.stroke();return}
 if(to<=from)return;
 let flat=flatten(paths),a=from+shift,len=Math.min(1,to-from);a-=Math.floor(a);if(!shift&&from<1)a=from;
 let parts=cutLines(flat,a,Math.min(1,a+len));if(a+len>1+1e-9)parts.push(...cutLines(flat,0,a+len-1));
 let last=parts.at(-1);if(!last)return;
 // An arrow's line stops inside its head, so the point stays sharp.
 let end=last.at(-1),from2=last.findLast(p=>Math.hypot(p[0]-end[0],p[1]-end[1])>Math.max(1,head*.35))||last[0],turn=Math.atan2(end[1]-from2[1],end[0]-from2[0]);
 if(tip==='arrow')last[last.length-1]=[end[0]-Math.cos(turn)*head*.5,end[1]-Math.sin(turn)*head*.5];
 g.beginPath();for(let p of parts)p.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0],q[1]));g.stroke();
 if(tip){
  g.setLineDash([]);g.beginPath();
  if(tip==='dot')g.arc(end[0],end[1],head/2,0,7);
  else{g.translate(...end);g.rotate(turn);g.moveTo(0,0);g.lineTo(-head,-head*.55);g.lineTo(-head*.82,0);g.lineTo(-head,head*.55);g.closePath()}
  g.fill()
 }
}
const validPaths=c=>c.shape!=='path'||(c.base?.length===2&&c.base.every(v=>finite(v)&&v>0)&&Array.isArray(c.paths)&&c.paths.length>0&&c.paths.every(p=>p.pts?.length>1&&p.pts.length<5000&&p.pts.every(q=>q.length===6&&q.every(finite))));
const validKind=c=>Object.keys(kindDef(c)||{}).every(k=>c[k]===undefined||finite(c[k])||k==='points')&&(c.kind!=='chart'||c.chart in CHARTS&&validData(c.data))&&(c.kind!=='shape'||((c.shape===undefined||c.shape==='path'||c.shape in SHAPES)&&validPaths(c)));

/* ---------- shape tool ---------- */
let shapeKind='rect';
try{let k=localStorage.getItem('amadal-shape');if(SHAPES[k])shapeKind=k}catch{}
function shapeMenu(){
 $('shapeMenu').innerHTML=Object.entries(SHAPES).map(([k,[name,d]])=>'<button data-shape="'+k+'" class="'+(k===shapeKind?'on':'')+'"><svg viewBox="0 0 24 24" width=17 height=17><path fill=none stroke=currentColor stroke-width=1.8 stroke-linejoin=round d="'+d+'"/></svg>'+name+'</button>').join('')+'<button data-pen=1><svg viewBox="0 0 24 24" width=17 height=17><path fill=none stroke=currentColor stroke-width=1.8 d="'+toolsMap.p[1]+'"/></svg>Pen / Bézier path</button><button data-svg=1><svg viewBox="0 0 24 24" width=17 height=17><path fill=none stroke=currentColor stroke-width=1.8 d="M12 16V4M7 9L12 4L17 9M4 20H20"/></svg>Import SVG path…</button>';
 $('toolr').querySelector('path').setAttribute('d',SHAPES[shapeKind][1]);$('toolr').title=SHAPES[shapeKind][0]+' (R) • drag on the canvas, Shift keeps proportions'
}
$('shapeMenu').onclick=e=>{
 let b=e.target.closest('button');if(!b)return;$('shapeMenu').hidePopover();
 if(b.dataset.pen)return chooseTool('p');if(b.dataset.svg)return $('svgFile').click();
 shapeKind=b.dataset.shape;try{localStorage.setItem('amadal-shape',shapeKind)}catch{}shapeMenu();chooseTool('r')
};
$('shapeMore').onclick=()=>{
 let b=$('toolr').getBoundingClientRect(),m=$('shapeMenu');m.togglePopover();
 m.style.left=b.right+6+'px';m.style.top=clamp(b.top-140,8,innerHeight-m.offsetHeight-8)+'px'
};
// The rectangle being dragged out, as {x, y, w, h, angle} in stage pixels.
function dragShape({from:[x,y],to:[a,b],shift,alt,kind}){
 let dx=a-x,dy=b-y;
 if(kind==='line'||kind==='arrow'){
  let r=Math.hypot(dx,dy),n=Math.atan2(dy,dx);if(shift)n=Math.round(n/(Math.PI/12))*Math.PI/12;
  return {x:x+Math.cos(n)*r/2,y:y+Math.sin(n)*r/2,w:r,h:20,angle:n*180/Math.PI}
 }
 if(shift){let s=Math.max(Math.abs(dx),Math.abs(dy));dx=s*(Math.sign(dx)||1);dy=s*(Math.sign(dy)||1)}
 return alt?{x,y,w:Math.abs(dx)*2,h:Math.abs(dy)*2,angle:0}:{x:x+dx/2,y:y+dy/2,w:Math.abs(dx),h:Math.abs(dy),angle:0}
}
function newShape(kind,o={}){
 let line=kind==='line'||kind==='arrow';
 return {shape:kind==='round'?'rect':kind,rad:kind==='round'?Math.round(Math.min(o.width||400,o.height||400)*.18):kind==='bubble'?24:0,color:'#64d5e9',line:'#ffffff',lw:line?8:0,head:kind==='arrow'?44:0,...o}
}
function finishShape(d){
 let s=dragShape(d);
 // A plain click makes a shape of a useful size.
 if(Math.hypot(d.to[0]-d.from[0],d.to[1]-d.from[1])<6){let u=Math.min(stageW,stageH);Object.assign(s,{x:d.from[0],y:d.from[1],w:u*.32,h:['line','arrow'].includes(d.kind)?20:['rect','round','bubble'].includes(d.kind)?u*.2:u*.32,angle:0})}
 let n=v=>Math.max(1,Math.round(v));
 chooseTool('v');add(clip('shape',0,t,5,newShape(d.kind,{x:s.x*100/stageW,y:s.y*100/stageH,width:n(s.w),height:n(s.h),angle:num(s.angle)})))
}

/* ---------- pen ---------- */
let pen=[],penClosed=false;
const viewScale=()=>stageW/(cv.getBoundingClientRect().width||stageW);
const pathShape=()=>{let c=selected();return c?.kind==='shape'&&c.shape==='path'&&!track(c).lock&&active(c)?hits.find(h=>h.c===c):null};
function penDown(e,x,y){
 let z=viewScale(),h=!pen.length&&pathShape();
 if(h){
  let grab=pathGrab(h,x,y,9*z);
  if(grab){
   if(e.altKey&&grab.part===0){
    let p=h.c.paths[grab.i];if(h.c.paths.length===1&&p.pts.length<3)return say('A path needs two points');
    remember();p.pts.splice(grab.j,1);if(p.pts.length<2)h.c.paths.splice(grab.i,1);refresh();return
   }
   motionDrag={kind:'pathPoint',c:h.c,h,...grab,x:e.clientX,y:e.clientY};return
  }
 }
 if(pen.length>2&&Math.hypot(pen[0][0]-x,pen[0][1]-y)<11*z){penClosed=true;return finishPath()}
 let p=[x,y,0,0,0,0];pen.push(p);toolDrag={pen:p};draw()
}
function penMove(d,e){let [x,y]=point(e),p=d.pen;p[4]=x-p[0];p[5]=y-p[1];p[2]=-p[4];p[3]=-p[5];if(Math.hypot(p[4],p[5])<4*viewScale())p.fill(0,2);draw()}
// Which point (part 0) or handle (2 in, 4 out) of a path is under the pointer.
function pathGrab(h,x,y,reach){
 let c=h.c,kx=h.w/c.base[0],ky=h.h/c.base[1],best=null;
 c.paths.forEach((p,i)=>p.pts.forEach((q,j)=>{for(let part of [0,4,2]){
  if(part&&!q[part]&&!q[part+1])continue;
  let s=h.m.transformPoint(new DOMPoint((q[0]+(part?q[part]:0))*kx,(q[1]+(part?q[part+1]:0))*ky)),d=Math.hypot(s.x-x,s.y-y);
  if(d<reach&&(!best||d<best.d))best={i,j,part,d}
 }}));return best
}
function pathPointMove(e,m){
 let {c,h}=m,[x,y]=point(e),p=h.m.inverse().transformPoint(new DOMPoint(x,y)),q=c.paths[m.i].pts[m.j],u=p.x*c.base[0]/h.w,v=p.y*c.base[1]/h.h;
 if(!m.part&&!e.altKey){q[0]=u;q[1]=v;return}
 let k=m.part||4;q[k]=u-q[0];q[k+1]=v-q[1];if(!m.part||!e.altKey){q[6-k]=-q[k];q[7-k]=-q[k+1]}
}
function bounds(paths){let {lines}=flatten(paths),xs=lines.flat().map(p=>p[0]),ys=lines.flat().map(p=>p[1]);return [xs,ys].map(a=>a.reduce(([l,h],v)=>[Math.min(l,v),Math.max(h,v)],[Infinity,-Infinity]))}
// Free paths from stage coordinates into a layer of their own size.
function pathLayer(paths,o={}){
 let [[l,r],[a,b]]=bounds(paths),x=(l+r)/2,y=(a+b)/2,w=Math.max(6,r-l),h=Math.max(6,b-a);
 return newShape('path',{x:x*100/stageW,y:y*100/stageH,width:w,height:h,base:[w,h],paths:paths.map(p=>({closed:!!p.closed,pts:p.pts.map(q=>[q[0]-x,q[1]-y,...q.slice(2)])})),lw:6,cap:'round',...o})
}
function finishPen(){
 let pts=pen,closed=penClosed;pen=[];penClosed=false;
 if(pts.length>1)add(clip('shape',0,t,5,pathLayer([{closed,pts}],closed?{lw:0}:{})))
}
// After editing points, let the layer's box follow the outline without moving the picture.
function refitPath(c){
 let [[l,r],[a,b]]=bounds(c.paths),ox=(l+r)/2,oy=(a+b)/2,w=Math.max(6,r-l),h=Math.max(6,b-a),kx=val(c,'width')/c.base[0],ky=val(c,'height')/c.base[1];
 if(c.keys.width?.length||c.keys.height?.length||c.ax!==50||c.ay!==50||c.keys.x?.length||c.keys.y?.length)return;
 let s=val(c,'scale')/100,n=val(c,'angle')*Math.PI/180,dx=ox*kx*s*(c.uniform?1:val(c,'wide')/100),dy=oy*ky*s*(c.uniform?1:val(c,'high')/100);
 for(let p of c.paths)for(let q of p.pts){q[0]-=ox;q[1]-=oy}
 c.width=w*kx;c.height=h*ky;c.base=[w,h];c.x+=(dx*Math.cos(n)-dy*Math.sin(n))*100/stageW;c.y+=(dx*Math.sin(n)+dy*Math.cos(n))*100/stageH
}

/* ---------- handles on the canvas ---------- */
const sizable=h=>h&&h.c.kind==='shape'&&!track(h.c).lock&&tool==='v';
function shapeHandles(h){
 let c=h.c,X=h.w/2,Y=h.h/2,z=viewScale()/Math.max(.05,Math.hypot(h.m.a,h.m.b));
 if(isLine(c))return [['end',-X,0,-1],['end',X,0,1]];
 let list=[];for(let sx of [-1,0,1])for(let sy of [-1,0,1])if(sx||sy)list.push(['size',sx*X,sy*Y,sx,sy]);
 if(['rect','bubble','triangle','polygon','star'].includes(c.shape)&&Math.min(X,Y)>22*z){
  let at=(r,sx,sy)=>{let d=Math.max(16*z,Math.min(r,X,Y));return [sx*(X-d),sy*(Y-d)]};
  if(c.corners&&c.shape==='rect')[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sy],i)=>list.unshift(['radius',...at(val(c,'r'+(i+1)),sx,sy),sx,sy,'r'+(i+1)]));
  else if(c.shape==='rect'||c.shape==='bubble')list.unshift(['radius',...at(val(c,'rad'),1,-1),1,-1,'rad']);
  else list.unshift(['radius',0,-Y+Math.max(24*z,Math.min(val(c,'rad'),Y)),0,-1,'rad'])
 }
 return list
}
function shapeDown(e){
 let h=hits.find(a=>a.c.id===id);if(!sizable(h)||marked.size>1)return false;
 let [x,y]=point(e),z=viewScale(),hit=shapeHandles(h).find(q=>{let s=h.m.transformPoint(new DOMPoint(q[1],q[2]));return Math.hypot(s.x-x,s.y-y)<(q[0]==='radius'?8:9)*z});
 if(!hit)return false;
 pause();motionDrag={kind:'shape',c:h.c,h:{...h},q:hit,x:e.clientX,y:e.clientY,own:ownMatrix(h.c,h.w,h.h),start:{w:h.w,h:h.h,angle:val(h.c,'angle')}};return true
}
const spot=c=>new DOMMatrix().translate(val(c,'x')*stageW/100,val(c,'y')*stageH/100).rotate(val(c,'angle')).scale(...ownScale(c));
const ownMatrix=(c,w,h)=>spot(c).translate((.5-val(c,'ax')/100)*w,(.5-val(c,'ay')/100)*h);
function shapeMove(e,m){
 let {c,h,q,own,start}=m,p=h.m.inverse().transformPoint(new DOMPoint(...point(e))),next={};
 if(q[0]==='radius'){
  let X=h.w/2,Y=h.h/2,r=q[3]?Math.min(X-p.x*q[3],Y-p.y*q[4]):p.y+Y;next[q[5]]=clamp(r,0,Math.min(X,Y))
 }else if(q[0]==='end'){
  let far=own.transformPoint(new DOMPoint(-q[1],0)),to=own.transformPoint(new DOMPoint(p.x,p.y)),n=Math.atan2((to.y-far.y)*q[3],(to.x-far.x)*q[3]),len=Math.hypot(to.x-far.x,to.y-far.y);
  if(e.shiftKey){n=Math.round(n/(Math.PI/12))*Math.PI/12;to={x:far.x+Math.cos(n)*len*q[3],y:far.y+Math.sin(n)*len*q[3]}}
  next={width:Math.max(1,len/ownScale(c)[0]),angle:start.angle+((n*180/Math.PI-start.angle+540)%360+360)%360-180,x:(far.x+to.x)/2,y:(far.y+to.y)/2,place:true}
 }else{
  let [,hx,hy,sx,sy]=q,w=sx?Math.max(1,e.altKey?Math.abs(p.x)*2:(p.x+h.w/2*sx)*sx):h.w,k=sy?Math.max(1,e.altKey?Math.abs(p.y)*2:(p.y+h.h/2*sy)*sy):h.h;
  if(e.shiftKey&&sx&&sy){let f=Math.max(w/h.w,k/h.h);w=h.w*f;k=h.h*f}
  let mid=own.transformPoint(e.altKey?new DOMPoint(0,0):new DOMPoint(sx*(w-h.w)/2,sy*(k-h.h)/2));
  next={width:w,height:k,x:mid.x,y:mid.y,place:true}
 }
 let write=(k,v)=>{if(Math.abs(v-val(c,k))>1e-6)writeProp(propOf(c,k),v)};
 for(let k of ['width','height','angle','rad','r1','r2','r3','r4'])if(k in next)write(k,next[k]);
 if(next.place){
  // Keep the opposite side still, wherever the anchor point is.
  let [w,hh]=sourceSize(c),at=ownMatrix(c,w,hh);write('x',val(c,'x')+(next.x-at.e)*100/stageW);write('y',val(c,'y')+(next.y-at.f)*100/stageH)
 }
}
function shapeGuide(){
 let z=viewScale(),h=hits.find(a=>a.c.id===id);
 if(toolDrag?.shape){let s=dragShape(toolDrag),c=clip('shape',0,t,1,newShape(toolDrag.shape,{width:s.w,height:s.h}));c.track=P.tracks[0].id;normalize(c);g.save();g.translate(s.x,s.y);g.rotate(s.angle*Math.PI/180);g.lineWidth=2*z;g.beginPath();trace(g,shapePaths(c,Math.max(1,s.w),Math.max(1,s.h)));g.stroke();g.restore()}
 let dots=(list,m=new DOMMatrix(),kx=1,ky=1)=>list.forEach(p=>{
  let q=p.pts.map(a=>{let at=(x,y)=>m.transformPoint(new DOMPoint(x*kx,y*ky));return [at(a[0],a[1]),a[2]||a[3]?at(a[0]+a[2],a[1]+a[3]):null,a[4]||a[5]?at(a[0]+a[4],a[1]+a[5]):null]});
  g.lineWidth=1.5*z;for(let [o,i,u] of q){for(let k of [i,u])if(k){g.beginPath();g.moveTo(o.x,o.y);g.lineTo(k.x,k.y);g.stroke();g.beginPath();g.arc(k.x,k.y,4*z,0,7);g.fillStyle='#10151e';g.fill();g.stroke()}g.fillStyle='#fff';g.fillRect(o.x-4*z,o.y-4*z,8*z,8*z);g.strokeRect(o.x-4*z,o.y-4*z,8*z,8*z)}
 });
 if(pen.length){g.lineWidth=2*z;g.beginPath();trace(g,[{closed:false,pts:pen}]);g.stroke();dots([{pts:pen}])}
 else if(tool==='p'){let q=pathShape();if(q)dots(q.c.paths,q.m,q.w/q.c.base[0],q.h/q.c.base[1])}
 if(!sizable(h)||titleEdit||marked.size>1)return;
 g.lineWidth=1.5*z;
 for(let q of shapeHandles(h)){
  let s=h.m.transformPoint(new DOMPoint(q[1],q[2]));g.beginPath();
  if(q[0]==='radius'){g.arc(s.x,s.y,5*z,0,7);g.fillStyle='#ffcb63'}else{g.rect(s.x-4*z,s.y-4*z,8*z,8*z);g.fillStyle='#fff'}
  g.fill();g.strokeStyle='#17425a';g.stroke()
 }
 g.strokeStyle='#62d7fc'
}

/* ---------- SVG paths ---------- */
// Read path data into editable Bézier points. Only outlines are taken from the file: no scripts, links, styles or images.
function parsePath(d){
 let n=d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[],i=0,out=[],cur=null,x=0,y=0,cmd='',last='',cx=0,cy=0;
 let next=()=>+n[i++],flag=()=>{let v=n[i];if(v.length>1&&/^[01]/.test(v)){n[i]=v.slice(1);return +v[0]}i++;return +v};
 let line=(a,b)=>{cur.pts.push([a,b,0,0,0,0]);x=a;y=b},bend=(a,b,c,e,X,Y)=>{let p=cur.pts.at(-1);p[4]=a-x;p[5]=b-y;cur.pts.push([X,Y,c-X,e-Y,0,0]);cx=c;cy=e;x=X;y=Y};
 while(i<n.length){
  if(/[a-z]/i.test(n[i]))cmd=n[i++];else if(!cmd)return [];
  let r=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),ox=r?x:0,oy=r?y:0;
  if(C==='Z'){if(cur){cur.closed=true;let a=cur.pts[0],b=cur.pts.at(-1);if(cur.pts.length>2&&Math.hypot(a[0]-b[0],a[1]-b[1])<.01){a[2]=b[2];a[3]=b[3];cur.pts.pop()}x=a[0];y=a[1];cur=null}last=C;cmd='';continue}
  if(C==='M'){x=ox+next();y=oy+next();cur={closed:false,pts:[[x,y,0,0,0,0]]};out.push(cur);cmd=r?'l':'L';last=C;continue}
  if(!cur){cur={closed:false,pts:[[x,y,0,0,0,0]]};out.push(cur)}
  if(C==='L')line(ox+next(),oy+next());
  else if(C==='H')line(ox+next(),y);else if(C==='V')line(x,oy+next());
  else if(C==='C')bend(ox+next(),oy+next(),ox+next(),oy+next(),ox+next(),oy+next());
  else if(C==='S'){let [a,b]=/[CS]/.test(last)?[2*x-cx,2*y-cy]:[x,y];bend(a,b,ox+next(),oy+next(),ox+next(),oy+next())}
  else if(C==='Q'||C==='T'){let [a,b]=C==='Q'?[ox+next(),oy+next()]:/[QT]/.test(last)?[2*x-cx,2*y-cy]:[x,y],X=ox+next(),Y=oy+next();bend(x+(a-x)*2/3,y+(b-y)*2/3,X+(a-X)*2/3,Y+(b-Y)*2/3,X,Y);cx=a;cy=b}
  else if(C==='A'){
   let rx=Math.abs(next()),ry=Math.abs(next()),rot=next()*Math.PI/180,big=flag(),sweep=flag(),X=ox+next(),Y=oy+next();
   if(!rx||!ry||(X===x&&Y===y)){line(X,Y);last=C;continue}
   let co=Math.cos(rot),si=Math.sin(rot),dx=(x-X)/2,dy=(y-Y)/2,u=co*dx+si*dy,v=co*dy-si*dx,grow=Math.sqrt(Math.max(1,u*u/(rx*rx)+v*v/(ry*ry)));rx*=grow;ry*=grow;
   let q=(big===sweep?-1:1)*Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*v*v-ry*ry*u*u)/(rx*rx*v*v+ry*ry*u*u))),a=q*rx*v/ry,b=-q*ry*u/rx,mx=co*a-si*b+(x+X)/2,my=si*a+co*b+(y+Y)/2;
   let t0=Math.atan2((v-b)/ry,(u-a)/rx),t1=Math.atan2((-v-b)/ry,(-u-a)/rx),turn=t1-t0;if(sweep&&turn<0)turn+=2*Math.PI;if(!sweep&&turn>0)turn-=2*Math.PI;
   let parts=Math.ceil(Math.abs(turn)/(Math.PI/2)-1e-6),f=turn/parts,k=4/3*Math.tan(f/4),at=(n,s=1,z=0)=>{let e=Math.cos(n)*s-z*Math.sin(n),h=Math.sin(n)*s+z*Math.cos(n);return [mx+co*rx*e-si*ry*h,my+si*rx*e+co*ry*h]};
   for(let j=0;j<parts;j++){let s=t0+j*f,e=s+f;bend(...at(s,1,k),...at(e,1,-k),...at(e))}
  }else return [];
  last=C
 }
 let sane=out.filter(p=>p.pts.length>1&&p.pts.every(q=>q.every(Number.isFinite)));return sane
}
function parseSvg(text){
 let doc=new DOMParser().parseFromString(text,'image/svg+xml');if(doc.querySelector('parsererror'))return [];
 let host=document.createElementNS('http://www.w3.org/2000/svg','svg'),out=[],v=(e,k)=>+e.getAttribute(k)||0;
 for(let e of doc.querySelectorAll('path,polyline,polygon,line,rect,circle,ellipse')){
  if(e.closest('defs,clipPath,mask,symbol'))continue;
  let n=e.localName,d=n==='path'?e.getAttribute('d')||'':n==='line'?`M${v(e,'x1')} ${v(e,'y1')}L${v(e,'x2')} ${v(e,'y2')}`:n==='rect'?`M${v(e,'x')} ${v(e,'y')}h${v(e,'width')}v${v(e,'height')}h${-v(e,'width')}z`:n==='circle'||n==='ellipse'?(()=>{let rx=v(e,'rx')||v(e,'r'),ry=v(e,'ry')||v(e,'r'),x=v(e,'cx'),y=v(e,'cy');return `M${x} ${y-ry}A${rx} ${ry} 0 0 1 ${x} ${y+ry}A${rx} ${ry} 0 0 1 ${x} ${y-ry}z`})():'M'+(e.getAttribute('points')||'')+(n==='polygon'?'z':'');
  let m=new DOMMatrix();for(let p=e;p?.getAttribute;p=p.parentElement){let q=p.getAttribute('transform');if(q){let s=document.createElementNS('http://www.w3.org/2000/svg','g');s.setAttribute('transform',q);host.append(s);let b=s.transform.baseVal.consolidate()?.matrix;if(b)m=new DOMMatrix([b.a,b.b,b.c,b.d,b.e,b.f]).multiply(m)}}
  for(let p of parsePath(d)){p.pts=p.pts.map(q=>{let o=m.transformPoint(new DOMPoint(q[0],q[1])),h=(a,b)=>[a*m.a+b*m.c,a*m.b+b*m.d];return [o.x,o.y,...h(q[2],q[3]),...h(q[4],q[5])]});out.push(p)}
 }
 return out.reduce((s,p)=>s+p.pts.length,0)<=5000?out:[]
}
$('svgFile').onchange=async e=>{
 let f=e.target.files[0];e.target.value='';if(!f)return;
 let paths=f.size<4e6?parseSvg(await f.text()):[];if(!paths.length)return say('No usable outlines in this SVG, or it is too complex');
 let [[l,r],[a,b]]=bounds(paths),k=Math.min(stageW*.6/Math.max(1,r-l),stageH*.6/Math.max(1,b-a));
 for(let p of paths)p.pts=p.pts.map(q=>q.map((v,i)=>v*k+(i===0?stageW/2-(l+r)/2*k:i===1?stageH/2-(a+b)/2*k:0)));
 let c=selected();
 // With a path selected, the file replaces its outline and keeps its animation.
 if(c?.kind==='shape'&&c.shape==='path'&&!track(c).lock&&confirm('Replace the outline of the selected path? Cancel adds a new layer instead.')){
  let n=pathLayer(paths);remember();let fit=Math.min(c.width/n.base[0],c.height/n.base[1]);Object.assign(c,{paths:n.paths,base:n.base,width:n.base[0]*fit,height:n.base[1]*fit});return refresh()
 }
 let filled=paths.some(p=>p.closed);add(clip('shape',0,t,5,pathLayer(paths,{lw:filled?0:6,label:f.name.replace(/\.svg$/i,'')})))
};
shapeMenu();
