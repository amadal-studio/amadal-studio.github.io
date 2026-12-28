'use strict';
// Keyframes, effect instances and clip upgrades. Preview and export both evaluate through this file.
//
// A key is [time, value, {e:ease, b:[x1,y1,x2,y2]}]. The ease describes the curve from this key to the next one;
// b holds the handles of a Bezier segment, as fractions of the segment's time and value.
// Base property keys are timed from the clip start. Effect keys are timed from the effect start,
// so moving an effect inside its clip moves its animation with it.
const EASES=['Linear','Smooth','Hold','Bezier'];
const EASE_OUT=[1/3,1,2/3,1],EASE_IN=[1/3,0,2/3,0];
const CURVES={Linear:[1/3,1/3,2/3,2/3],Smooth:[1/3,0,2/3,1]};
const easeOf=key=>key[2]?.e||'Smooth';
const curveOf=key=>easeOf(key)==='Bezier'?key[2].b:CURVES[easeOf(key)]||CURVES.Linear;

function solveCurve([x1,,x2],f){
 if(x1===1/3&&x2===2/3)return f;
 let lo=0,hi=1,s=f;
 for(let i=0;i<40;i++){
  let x=3*(1-s)**2*s*x1+3*(1-s)*s*s*x2+s**3;
  if(Math.abs(x-f)<1e-9)break;
  if(x<f)lo=s;else hi=s;
  s=(lo+hi)/2
 }
 return s
}
function curveAt(b,f){
 let s=solveCurve(b,f);
 return 3*(1-s)**2*s*b[1]+3*(1-s)*s*s*b[3]+s**3
}
function easeAt(key,f){
 let e=easeOf(key);
 return e==='Hold'?(f<1?0:1):e==='Linear'?f:e==='Smooth'?f*f*(3-2*f):f>=1?1:curveAt(key[2].b,f)
}
function keyValue(a,base,u){
 if(!a?.length)return base;
 let i=a.findIndex(p=>p[0]>=u);
 if(i<0)return a.at(-1)[1];
 if(i===0)return a[0][1];
 let l=a[i-1],r=a[i];
 return l[1]+(r[1]-l[1])*easeAt(l,(u-l[0])/(r[0]-l[0]))
}
// Add a key without changing the shape of the animation around it.
function splitKey(a,u,value){
 let i=a.findIndex(p=>p[0]>u),l=a[i-1],r=a[i];
 if(!l||!r||['Linear','Hold'].includes(easeOf(l))||l[1]===r[1]){
  let e=l?easeOf(l):'Smooth';
  return a.push([u,value,e==='Bezier'?{e,b:[...l[2].b]}:{e}])
 }
 let b=curveOf(l),s=solveCurve(b,(u-l[0])/(r[0]-l[0])),mix=(p,q)=>[p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s];
 let p1=[b[0],b[1]],p2=[b[2],b[3]],a1=mix([0,0],p1),m=mix(p1,p2),c2=mix(p2,[1,1]),a2=mix(a1,m),c1=mix(m,c2),[x,y]=mix(a2,c1);
 let safe=n=>Number.isFinite(n)?n:1/3;
 l[2]={e:'Bezier',b:[a1[0]/x,a1[1]/y,a2[0]/x,a2[1]/y].map(safe)};
 a.push([u,value,{e:'Bezier',b:[(c1[0]-x)/(1-x),(c1[1]-y)/(1-y),(c2[0]-x)/(1-x),(c2[1]-y)/(1-y)].map(safe)}])
}

// Handles as slope (units per second) and influence (share of the segment), on the segment after or before key i.
const sides={
 out(a,i){let k=a[i],n=a[i+1];if(!n||easeOf(k)==='Hold')return null;let b=curveOf(k),span=n[0]-k[0],rise=n[1]-k[1];return {slope:b[0]>1e-6?rise*b[1]/(span*b[0]):Math.abs(b[1])>1e-6?Infinity*Math.sign(rise*b[1]):0,pull:b[0]}},
 in(a,i){let k=a[i-1],n=a[i];if(!k||easeOf(k)==='Hold')return null;let b=curveOf(k),span=n[0]-k[0],rise=n[1]-k[1];return {slope:b[2]<1-1e-6?rise*(1-b[3])/(span*(1-b[2])):Math.abs(1-b[3])>1e-6?Infinity*Math.sign(rise*(1-b[3])):0,pull:1-b[2]}}
};
function setSide(a,i,side,slope,pull){
 let k=side==='out'?a[i]:a[i-1],n=side==='out'?a[i+1]:a[i];if(!k||!n)return;
 let b=[...curveOf(k)],rise=n[1]-k[1],y=Math.abs(rise)>1e-9?clamp(slope*(n[0]-k[0])*pull/rise,-20,20):pull;
 if(side==='out'){b[0]=pull;b[1]=y}else{b[2]=1-pull;b[3]=1-y}
 let same=e=>CURVES[e].every((v,j)=>Math.abs(v-b[j])<1e-6),split=k[2]?.split;
 k[2]=same('Linear')?{e:'Linear'}:same('Smooth')?{e:'Smooth'}:{e:'Bezier',b};if(split)k[2].split=true
}
// The two handles of a key move together while they form a straight line, unless they were separated.
function linked(a,i){
 let l=sides.in(a,i),r=sides.out(a,i);if(!l||!r||a[i][2]?.split)return false;
 return l.slope===r.slope||Math.abs(l.slope-r.slope)<1e-3*Math.max(1,Math.abs(l.slope),Math.abs(r.slope))
}
const KEY_EASES={easy:'Easy Ease',in:'Ease In',out:'Ease Out',linear:'Linear',hold:'Hold',auto:'Auto Bézier'};
function easeKey(a,i,kind){
 let k=a[i],prev=a[i-1],next=a[i+1],before=prev&&easeOf(prev)!=='Hold',chord=(p,q)=>(q[1]-p[1])/(q[0]-p[0]);
 if(kind==='hold'){k[2]={e:'Hold'};return}
 if(kind!=='in'&&easeOf(k)==='Hold')k[2]={e:'Linear'};
 delete k[2]?.split;
 if(kind==='easy'||kind==='in')before&&setSide(a,i,'in',0,1/3);
 if(kind==='easy'||kind==='out')setSide(a,i,'out',0,1/3);
 if(kind==='linear'){if(before)setSide(a,i,'in',chord(prev,k),1/3);if(next)setSide(a,i,'out',chord(k,next),1/3)}
 // Auto Bézier: pass through the key in the direction of its neighbours, and stay level at a peak.
 if(kind==='auto'){let s=prev&&next?((k[1]-prev[1])*(next[1]-k[1])<=0?0:chord(prev,next)):0;if(before)setSide(a,i,'in',s,1/3);if(next)setSide(a,i,'out',s,1/3)}
}

// Effect definitions. A parameter is [label, default, min, max].
// run() receives the layer state s, the evaluated parameters p, the effect amount m (its fade in/out) and the frame size.
const progress=['Progress %',100,0,100],fade=['Fade with progress %',100,0,100];
const residual=p=>{let left=1-p/100;return Math.sign(left)*Math.abs(left)**(4/3)};
const appear=(s,p,m)=>{s.alpha*=clamp(1-p.fade/100*(1-p.progress/100)*m)};
const cosine=d=>{let v=Math.cos(d*Math.PI/180);return Math.abs(v)<1e-12?0:v},sine=d=>{let v=Math.sin(d*Math.PI/180);return Math.abs(v)<1e-12?0:v};
function resize(s,kx,ky=kx){
 s.sx*=kx;s.sy*=ky;
 // An effect below this one in the stack is scaled together with the layer.
 for(let op of s.ops)if(op.blur)op.blur*=Math.sqrt(Math.abs(kx*ky))
}
const look=(name,v,m)=>{let n=100+(v-100)*m;return n===100?null:{css:name+'('+n+'%)'}};
const FX={
 slide:{label:'Slide',params:{progress,direction:['Direction °',180,-360,360],distance:['Distance % of width',28,0,300],fade},
  run(s,p,m,W){let q=residual(p.progress)*p.distance/100*W*m;s.x-=cosine(p.direction)*q;s.y-=sine(p.direction)*q;appear(s,p,m)}},
 lift:{label:'Rise / Drop',params:{progress,offset:['Offset Y px',110,-3000,3000],fade},
  run(s,p,m){s.y+=p.offset*residual(p.progress)*m;appear(s,p,m)}},
 pop:{label:'Scale / Pop',params:{progress,from:['Start scale %',66,0,1000],fade},
  run(s,p,m){resize(s,1+(p.from/100-1)*residual(p.progress)*m);appear(s,p,m)}},
 elastic:{label:'Elastic',params:{progress,amount:['Intensity %',60,0,150],bounce:['Bounce speed',10,0,60],fade},
  run(s,p,m){let f=p.progress/100;resize(s,1-p.amount/100*Math.cos(p.bounce*f)*(1-f)**3*m);s.alpha*=clamp(1-p.fade/100*(1-f)**3*m)}},
 push:{label:'Push',params:{progress,amount:['Zoom by %',12,-90,500]},
  run(s,p,m){resize(s,1+p.amount/100*p.progress/100*m)}},
 unfold:{label:'Unfold',params:{progress,amount:['Fold %',100,0,100],fade},
  run(s,p,m){resize(s,1,1-p.amount/100*residual(p.progress)*m);appear(s,p,m)}},
 focus:{label:'Blur / Focus',params:{progress,radius:['Blur radius px',18,0,200],fade},
  run(s,p,m){let b=Math.max(0,p.radius*residual(p.progress)*m);if(b)s.ops.push({blur:b});appear(s,p,m)}},
 tilt:{label:'Tilt',params:{progress,angle:['Angle °',-13.7509870831,-360,360],offset:['Offset Y px',80,-3000,3000],fade},
  run(s,p,m){let q=residual(p.progress)*m;s.a+=p.angle*Math.PI/180*q;s.y+=p.offset*q;appear(s,p,m)}},
 float:{label:'Float',params:{amount:['Height px',32,0,1000],period:['Cycle (s)',2.6,.1,60]},
  run(s,p,m,W,H,age){s.y-=p.amount*Math.sin(2*Math.PI*age/p.period)*m}},
 rock:{label:'Rock',params:{amount:['Angle °',4.0107045659,0,180],period:['Cycle (s)',2.6,.1,60]},
  run(s,p,m,W,H,age){s.a+=p.amount*Math.PI/180*Math.sin(2*Math.PI*age/p.period)*m}},
 pulse:{label:'Pulse',params:{amount:['Scale by %',5,0,100],period:['Cycle (s)',2.6,.1,60]},
  run(s,p,m,W,H,age){resize(s,1+p.amount/100*Math.sin(2*Math.PI*age/p.period)*m)}},
 pan:{label:'Pan',params:{progress,direction:['Direction °',180,-360,360],distance:['Distance % of width',15,0,200],zoom:['Zoom by %',16,0,300]},
  run(s,p,m,W){resize(s,1+p.zoom/100*m);let q=(.5-p.progress/100)*p.distance/100*W*m;s.x-=cosine(p.direction)*q;s.y-=sine(p.direction)*q}},
 wipe:{label:'Wipe',params:{progress,direction:['Direction °',0,-360,360]},
  run(s,p,m,W,H){
   let r=1-(1-clamp(p.progress/100))*m,cx=cosine(p.direction),sy=sine(p.direction),l=Math.abs(cx)*W+Math.abs(sy)*H,d=Math.abs(cx)*H+Math.abs(sy)*W;
   clipStage(s,g=>{
    if(cx===1)return g.rect(0,0,W*r,H);
    if(cx===-1)return g.rect(W*(1-r),0,W*r,H);
    let at=(u,v)=>[W/2+cx*u-sy*v,H/2+sy*u+cx*v];
    [[-l/2,-d/2],[-l/2+l*r,-d/2],[-l/2+l*r,d/2],[-l/2,d/2]].forEach(([u,v],i)=>g[i?'lineTo':'moveTo'](...at(u,v)));g.closePath()
   })}},
 curtain:{label:'Curtain',params:{progress},
  run(s,p,m,W,H){let r=1-(1-clamp(p.progress/100))*m;clipStage(s,g=>g.rect(W*(1-r)/2,0,W*r,H))}},
 iris:{label:'Iris',params:{progress},
  run(s,p,m,W,H){let r=1-(1-clamp(p.progress/100))*m,{x,y}=s;clipStage(s,g=>g.arc(x,y,Math.hypot(W,H)*r,0,2*Math.PI))}},
 color:{label:'Color',params:{light:['Brightness %',100,0,300],contrast:['Contrast %',100,0,300],sat:['Saturation %',100,0,300]},
  run(s,p,m){s.ops.push(...[look('brightness',p.light,m),look('contrast',p.contrast,m),look('saturate',p.sat,m)].filter(Boolean))}},
 blur:{label:'Blur',params:{radius:['Blur radius px',12,0,200]},
  run(s,p,m){if(p.radius*m>0)s.ops.push({blur:p.radius*m})}},
 letterbox:{label:'Letterbox',params:{top:['Top %',12,0,100],bottom:['Bottom %',12,0,100]},
  run(s,p,m){let a=p.top/100*m,b=p.bottom/100*m;s.ops.push({local:(g,w,h)=>g.rect(-w/2,(a-.5)*h,w,Math.max(0,1-a-b)*h)})}},
 ghost:{label:'Ghost',params:{amount:['Opacity %',48,0,100]},
  run(s,p,m){s.alpha*=clamp(1-(1-p.amount/100)*m)}}
};
function clipStage(s,path){s.ops.push({clip:path,at:{x:s.x,y:s.y,a:s.a,sx:s.sx,sy:s.sy}})}

// Library entries: a name, the effect it creates and its starting values.
const turn=(type,p,curve)=>({type,p,curve});
const PRESETS={
 'Black & white':turn('color',{sat:0}),'Warm contrast':turn('color',{light:106,contrast:119,sat:138}),'Soft matte':turn('color',{contrast:82,sat:82,light:108}),
 'Deep contrast':turn('color',{contrast:145,light:90}),'Defocus':turn('blur',{radius:12}),'Letterbox':turn('letterbox',{top:12,bottom:12}),'Ghost':turn('ghost',{amount:48}),
 'Rise':turn('lift',{offset:110},'out'),'Fade':turn('lift',{offset:0},'out'),'Pop':turn('pop',{from:66},'out'),'Push':turn('push',{amount:12},'whole'),
 'Slide left':turn('slide',{direction:180,distance:28},'out'),'Slide right':turn('slide',{direction:0,distance:28},'out'),'Drop':turn('lift',{offset:-180},'out'),
 'Elastic':turn('elastic',{amount:60},'Linear'),'Unfold':turn('unfold',{},'out'),'Focus':turn('focus',{radius:18},'out'),'Tilt':turn('tilt',{},'out'),'Zoom out':turn('pop',{from:155},'out'),
 'Wipe right':turn('wipe',{direction:0},'Smooth'),'Wipe left':turn('wipe',{direction:180},'Smooth'),'Curtain':turn('curtain',{},'Smooth'),'Iris':turn('iris',{},'Smooth'),
 'Float':turn('float',{}),'Pulse':turn('pulse',{}),'Rock':turn('rock',{}),'Pan left':turn('pan',{direction:180},'whole'),'Pan right':turn('pan',{direction:0},'whole')
};
const LOOKS=Object.keys(PRESETS).slice(0,7),MOTIONS=Object.keys(PRESETS).slice(7);
// What the old "Intensity" setting scaled in each effect.
const STRENGTH={slide:'distance',lift:'offset',pop:'from',elastic:'amount',push:'amount',focus:'radius',tilt:'angle',float:'amount',rock:'amount',pulse:'amount',pan:'distance'};
const defaults=type=>Object.fromEntries(Object.entries(FX[type].params).map(([k,d])=>[k,d[1]]));
function progressKeys(curve,len){
 let shape=curve==='out'?{e:'Bezier',b:[...EASE_OUT]}:{e:curve==='whole'?'Linear':curve};
 return [[0,0,shape],[len,100,{e:'Linear'}]]
}
function makeEffect(name,len,seconds=.65){
 let {type,p,curve}=PRESETS[name],f={id:uid(),type,name,on:true,start:0,len:null,fadeIn:0,fadeOut:0,hold:false,p:{...defaults(type),...p},keys:{}};
 if(curve)f.keys.progress=progressKeys(curve,curve==='whole'?len:Math.min(len,seconds));
 return f
}

// Old projects stored one motion preset name per clip and one easing for all of its keys.
// Rebuild both as an effect instance and per-key easing that render the same picture.
function upgradeClip(c){
 if(c.schema===2)return c;
 let ease=['Smooth','Linear','Hold'].includes(c.ease)?c.ease:'Smooth',whole=c.duration||c.len,phase=c.phase||0;
 for(let a of Object.values(c.keys))for(let k of a)k[2]??={e:ease};
 c.fx??=[];
 if(PRESETS[c.motion]&&MOTIONS.includes(c.motion)){
  let speed=c.speed||.65,power=(c.power??100)/100,f=makeEffect(c.motion,whole,speed),k=STRENGTH[f.type];
  f.start=-phase;
  if(f.type==='pop')f.p.from=100+(f.p.from-100)*power;else if(k)f.p[k]*=power;
  if(f.type==='tilt')f.p.offset*=power;
  if(f.type==='pan')f.p.zoom*=power;
  if(f.p.period)f.p.period=speed*4;
  c.fx.unshift(f)
 }
 // The counter used to count up on its own for three seconds; those are ordinary keys now.
 if(c.kind==='counter')c.keys.count=[[-phase,0,{e:'Bezier',b:[...EASE_OUT]}],[3-phase,100,{e:'Linear'}]];
 delete c.motion;delete c.speed;delete c.power;delete c.ease;delete c.auto;delete c.phase;delete c.duration;
 c.schema=2;
 return c
}
const effectEnd=(c,f)=>f.len==null?c.len:f.start+f.len;
function runEffects(c,u,s,W,H){
 for(let f of c.fx||[]){
  let def=FX[f.type],stop=effectEnd(c,f),at=u;
  if(!def||!f.on)continue;
  if(u<f.start||(f.len!=null&&u>=stop-1e-6)){
   if(!f.hold)continue;
   at=clamp(u,f.start,stop)
  }
  let m=1,p={};
  if(f.fadeIn>0)m*=clamp((at-f.start)/f.fadeIn);
  if(f.fadeOut>0)m*=clamp((stop-at)/f.fadeOut);
  for(let k in def.params)p[k]=keyValue(f.keys[k],f.p[k],at-f.start);
  def.run(s,p,m,W,H,at-f.start)
 }
 return s
}

// Timing edits. Keys outside the visible part of a clip are kept, so a trim or split never changes the curve.
const shiftKeys=(keys,d)=>Object.fromEntries(Object.entries(keys).map(([k,a])=>[k,a.map(p=>[p[0]-d,p[1],structuredClone(p[2])])]));
function pinFades(c){for(let f of c.fx)if(f.len==null&&f.fadeOut>0)f.len=c.len-f.start}
// An effect with a role belongs to one end of its clip and follows that end when the clip is trimmed:
// 'in' to the start, 'out' to the end, 'loop' to the whole clip.
const moveLen=f=>f.keys.progress?.at(-1)?.[0]||0;
function pinRoles(c){
 for(let f of c.fx)if(!f.role)continue;
 else if(f.keys.progress?.length&&(f.keys.progress.length!==2||f.keys.progress[0][0])||!['in','out','loop'].includes(f.role))delete f.role;
 else if(f.role==='in'||f.role==='loop'&&moveLen(f)){f.start=0;if(f.role==='loop')f.keys.progress.at(-1)[0]=c.len}
 else if(f.role==='out')f.start=c.len-moveLen(f)
}
// After a cut neither half may animate at the new edge. An animation the cut goes through becomes an ordinary effect.
function halveRoles(left,right,at){
 let keep=(f,done)=>done?false:(delete f.role,true),whole=f=>f.role==='loop'&&moveLen(f);
 left.fx=left.fx.filter(f=>f.role==='out'?keep(f,at<=f.start+1e-6):!whole(f)||keep(f));
 right.fx=right.fx.filter(f=>f.role==='in'?keep(f,-f.start>=moveLen(f)-1e-6):!whole(f)||keep(f))
}
function freshEffects(c){for(let f of c.fx)f.id=uid();delete c.cut;return c}

// Parenting: a child follows its parent's position, scale and rotation from the moment it was linked.
const ownScale=c=>{let s=val(c,'scale')/100;return [s*(c.uniform?1:val(c,'wide')/100),s*(c.uniform?1:val(c,'high')/100)]};
function layerMatrix(c,u){
 let s=val(c,'scale',u)/100;
 return new DOMMatrix().translate(val(c,'x',u)*stageW/100,val(c,'y',u)*stageH/100).rotate(val(c,'angle',u)).scale(s*(c.uniform?1:val(c,'wide',u)/100),s*(c.uniform?1:val(c,'high',u)/100))
}
function worldMatrix(c,at,depth=0){
 let own=layerMatrix(c,at-c.start),up=parentMatrix(c,at,depth);
 return up?up.multiply(own):own
}
function parentMatrix(c,at=t,depth=0){
 if(!c.link||depth>40)return null;
 let inv=new DOMMatrix(c.link.inv),p=c.link.id&&P.clips.find(a=>a.id===c.link.id);
 return p?worldMatrix(p,at,depth+1).multiply(inv):inv
}
const matrixList=m=>[m.a,m.b,m.c,m.d,m.e,m.f];
function followsClip(c,id,depth=0){
 if(c.id===id)return true;
 let p=c.link?.id&&P.clips.find(a=>a.id===c.link.id);
 return !!p&&depth<40&&followsClip(p,id,depth+1)
}
function linkClip(c,id){
 let p=P.clips.find(a=>a.id===id);
 if(!p){if(c.link)c.link={id:null,inv:matrixList(parentMatrix(c))};if(c.link?.inv.every((v,i)=>Math.abs(v-[1,0,0,1,0,0][i])<1e-6))delete c.link;return true}
 if(followsClip(p,c.id))return false;
 let inv=worldMatrix(p,t).inverse();
 if(!Number.isFinite(inv.a))return false;
 c.link={id,inv:matrixList(inv.multiply(parentMatrix(c)||new DOMMatrix()))};
 return true
}
// Before clips leave a sequence, freeze children where they are instead of letting them jump.
function releaseLinks(leaving){
 for(let c of P.clips)if(c.link?.id&&leaving.some(a=>a.id===c.link.id)!==leaving.includes(c))c.link={id:null,inv:matrixList(parentMatrix(c))}
}
function remapLinks(copies,from){
 let ids=new Map(from.map((c,i)=>[c.id,copies[i].id]));
 for(let c of copies)if(ids.has(c.link?.id))c.link.id=ids.get(c.link.id);
 from.forEach((c,i)=>{if(c.cut&&ids.has(c.cut.from))copies[i].cut={...c.cut,id:uid(),from:ids.get(c.cut.from)}});
 return copies
}

// One handle for every animatable value: "x" on the clip, or "<effect id>.<parameter>".
const baseLimits={ax:[0,100],ay:[0,100],left:[0,100],top:[0,100],right:[0,100],bottom:[0,100],soft:[0,100],opacity:[0,100],contrast:[0,300],light:[0,300],sat:[0,300],rate:[25,400],wide:[1,2000],high:[1,2000],mr:[0,4000],blur:[0,80],scale:[1,2000],volume:[0,200],count:[0,100],mx:[-100,200],my:[-100,200],mw:[0,400],mh:[0,400]};
function propOf(c,path){
 let dot=path.indexOf('.');
 if(dot<0){
  let own=Object.hasOwn(KIND[c.kind]||{},path)&&KIND[c.kind][path];
  if(own)return {c,path,k:path,vals:c,keys:c.keys,zero:0,label:own[0],def:own[1],min:own[2],max:own[3],unit:1,group:'kind'};
  if(!fields.includes(path))return null;
  let [min,max]=baseLimits[path]||[-1e6,1e6];
  return {c,path,k:path,vals:c,keys:c.keys,zero:0,label:controls[path],def:def[path],min,max,unit:units(c,path),group:'base'}
 }
 let f=c.fx.find(a=>a.id===path.slice(0,dot)),k=path.slice(dot+1),d=FX[f?.type]?.params[k];
 return d?{c,path,k,vals:f.p,keys:f.keys,zero:f.start,label:d[0],def:PRESETS[f.name]?.p[k]??d[1],min:d[2],max:d[3],unit:1,group:f.id,fx:f}:null
}
const propValue=(p,u=t-p.c.start)=>keyValue(p.keys[p.k],p.vals[p.k],u-p.zero);
const allPaths=c=>[...fields,...Object.keys(KIND[c.kind]||{}),...c.fx.flatMap(f=>Object.keys(FX[f.type]?.params||{}).map(k=>f.id+'.'+k))];
const keyedPaths=c=>allPaths(c).filter(k=>{let p=propOf(c,k);return p.keys[p.k]?.length});
let newEase='Smooth';
// Animated properties always record at the playhead. Auto Key also arms static properties.
function writeProp(p,value,force=false){
 let u=round(clamp(t-p.c.start,0,p.c.len))-p.zero,a=p.keys[p.k],hit=a?.find(k=>Math.abs(k[0]-u)<near());
 if(hit){hit[1]=value;return}
 // A canvas move edits Position as a pair. If only one axis was armed, keep
 // the other axis at its old value at each previous position key.
 let paired=!force&&!a?.length&&drag?.pos&&(p.path==='x'||p.path==='y')&&p.keys[p.k==='x'?'y':'x'];
 if(paired?.length){
  a=p.keys[p.k]=paired.filter(k=>Math.abs(k[0]-u)>=near()).map(k=>[k[0],p.vals[p.k],{e:newEase}])
 }
 if(!force&&!P.auto&&!a?.length&&!paired?.length){p.vals[p.k]=value;return}
 a=p.keys[p.k]??=[];
 if(a.length&&Math.abs(value-propValue(p))<1e-9)splitKey(a,u,value);
 else{
  let first=Math.max(0,p.zero)-p.zero;
  if(!force&&!a.length&&!paired?.length&&u>first+near())a.push([first,p.vals[p.k],{e:newEase}]);
  a.push([u,value,{e:newEase}])
 }
 a.sort((x,y)=>x[0]-y[0])
}

const finite=v=>typeof v==='number'&&Number.isFinite(v),safeId=v=>/^[\w-]+$/.test(v);
const validKeys=keys=>Object.values(keys).every(a=>Array.isArray(a)&&a.every(k=>finite(k[0])&&finite(k[1])&&(k[2]==null||(EASES.includes(k[2].e)&&(k[2].e!=='Bezier'||(k[2].b?.length===4&&k[2].b.every(finite)))))));
function validEffects(c){
 return (c.fx||[]).every(f=>safeId(f.id)&&typeof f.type==='string'&&finite(f.start)&&(f.len==null||finite(f.len))&&f.p&&f.keys&&validKeys(f.keys)&&(!FX[f.type]||(f.p={...defaults(f.type),...f.p},Object.values(f.p).every(finite))))
 &&(!c.link||((c.link.id==null||safeId(c.link.id))&&c.link.inv?.length===6&&c.link.inv.every(finite)))
}
