'use strict';
// Transitions belong to an edit, not to a clip: they show two neighbours at once around their cut.
// The incoming clip stores {id, type, from: outgoing clip, len, align, ease, dir, color}. Neither clip is trimmed or moved.
const CUTS={
 dissolve:{label:'Cross dissolve',icon:'◐'},fadeColor:{label:'Fade through colour',icon:'◼',color:'#000000'},wipe:{label:'Directional wipe',icon:'▤',dir:0},
 mask:{label:'Circle mask reveal',icon:'◎'},push:{label:'Push',icon:'⇥',dir:180},slide:{label:'Slide over',icon:'▣',dir:180},zoom:{label:'Zoom match',icon:'⤢'},
 whip:{label:'Whip pan',icon:'≫',dir:180,len:.5},blur:{label:'Blur',icon:'◌',len:.6},punch:{label:'Zoom punch',icon:'◉',len:.5},
 spin:{label:'Spin',icon:'↻',len:.7},glitch:{label:'Glitch',icon:'▚',len:.4},leak:{label:'Light leak',icon:'☀',color:'#ff8a3c',len:.9},
 audio:{label:'Audio crossfade',icon:'♫',sound:true}
};
const CUT_ALIGN={center:'Centred on the cut',start:'Starts at the cut',end:'Ends at the cut'},CUT_EASES={'Ease in and out':'Smooth',Linear:'Linear','Ease out':'out','Ease in':'in'};
const DIRS=[[0,'Right'],[90,'Down'],[180,'Left'],[270,'Up']];
const CUTMIME='application/x-amadal-cut';let cutSel=null;
const cutParts=(k,rate=fps())=>{let n=Math.max(1,Math.round(k.len*rate)),a=k.align==='start'?0:k.align==='end'?n:Math.floor(n/2);return [a/rate,(n-a)/rate]};
const cutPair=(page,b)=>{let a=page.clips.find(c=>c.id===b.cut?.from);return a&&a.track===b.track&&Math.abs(a.start+a.len-b.start)<.45/(page.fps||30)?a:null};
// Transitions on screen now. Their clips are drawn together instead of one by one.
function liveCuts(){
 let out=[];
 for(let b of P.clips)if(b.cut){
  let a=cutPair(P,b);if(!a)continue;let [before,after]=cutParts(b.cut);
  if(t<b.start-before-1e-6||t>=b.start+after-1e-6)continue;
  let r=track(b);if(r.mute||(P.tracks.some(r=>r.solo)&&!r.solo))continue;
  let k=CUTS[b.cut.type],e=b.cut.ease||'Smooth',key=e==='out'?[0,0,{e:'Bezier',b:EASE_OUT}]:e==='in'?[0,0,{e:'Bezier',b:EASE_IN}]:[0,0,{e}];
  if(k)out.push({k:b.cut,a,b,p:easeAt(key,clamp((t-b.start+before)/(before+after)))})
 }
 return out
}
// Beyond a clip's trimmed ends the source keeps running as long as it has frames; then its edge frame holds.
const sequenceEnd=s=>Math.max(0,...s.clips.map(c=>c.start+c.len));
function sourceAt(c){
 let u=t-c.start,s=rateTime(c,u);if(u>=0&&u<c.len)return s;
 let child=c.ref&&sequenceList.find(q=>q.sid===c.ref),top=child?sequenceEnd(child)-1/child.fps:c.limit?c.limit-.02:Infinity;
 return clamp(s,0,Math.max(0,top))
}
const soundThere=c=>{let s=rateTime(c,t-c.start),child=c.ref&&sequenceList.find(q=>q.sid===c.ref);return s>=0&&s<(child?sequenceEnd(child):c.limit||Infinity)};
// Equal-power gain while two sounds overlap.
function cutGain(c,cuts=liveCuts()){
 let x=cuts.find(x=>x.a===c||x.b===c);if(!x||c.kind!=='audio')return 1;
 return Math.sin(Math.PI/2*(x.b===c?x.p:1-x.p))
}
const cutSurfaces=[];
function cutSurface(i,like){
 let s=cutSurfaces[i+=level*4]??=document.createElement('canvas');
 if(s.width!==like.width||s.height!==like.height){s.width=like.width;s.height=like.height}
 let q=s.getContext('2d');q.setTransform(1,0,0,1,0,0);q.globalAlpha=1;q.globalCompositeOperation='source-over';q.filter='none';q.clearRect(0,0,s.width,s.height);return q
}
function paintCut(x,depth){
 let scene=g,{k,p}=x,now=t;
 let layer=(c,i)=>{
  normalize(c);let v=c.ref?nestedFrame(c,depth):c.file?media(c):art;level=depth;
  g=cutSurface(i,scene.canvas);
  // Keys and effects hold their first or last state outside the clip.
  t=clamp(now,c.start,c.start+c.len-1e-4);try{paintLayer(c,v,t-c.start)}finally{t=now;g=scene}
  return cutSurfaces[level*4+i]
 };
 let A=layer(x.a,0),B=layer(x.b,1),q=cutSurface(2,scene.canvas);
 mixCut(q,A,B,k,p,()=>cutSurface(3,scene.canvas));
 scene.save();scene.setTransform(1,0,0,1,0,0);scene.drawImage(q.canvas,0,0);scene.restore()
}
// The average of n pictures, drawn one over the other.
function mean(q,n,draw){q.globalCompositeOperation='source-over';for(let i=0;i<n;i++){q.globalAlpha=1/(i+1);draw(i)}q.globalAlpha=1}
// One moment of a transition between two finished pictures. The preview tiles use it too.
function mixCut(q,A,B,k,p,spare){
 let W=q.canvas.width,H=q.canvas.height,n=(k.dir||0)*Math.PI/180,cx=Math.round(Math.cos(n)),cy=Math.round(Math.sin(n));
 q.save();
 if(k.type==='dissolve'){q.globalAlpha=1-p;q.drawImage(A,0,0);q.globalCompositeOperation='lighter';q.globalAlpha=p;q.drawImage(B,0,0)}
 else if(k.type==='fadeColor'){q.drawImage(p<.5?A:B,0,0);q.globalCompositeOperation='source-atop';q.globalAlpha=1-Math.abs(p*2-1);q.fillStyle=k.color||'#000000';q.fillRect(0,0,W,H)}
 else if(k.type==='wipe'||k.type==='mask'){
  let r=new Path2D();
  if(k.type==='mask')r.arc(W/2,H/2,Math.hypot(W,H)/2*p,0,7);else r.rect(cx<0?W*(1-p):0,cy<0?H*(1-p):0,cx?W*p:W,cy?H*p:H);
  q.save();q.clip(r);q.drawImage(B,0,0);q.restore();let rest=new Path2D(r);rest.rect(-1,-1,W+2,H+2);q.clip(rest,'evenodd');q.drawImage(A,0,0)
 }else if(k.type==='push'||k.type==='slide'){
  let u=cx*W,v=cy*H;if(k.type==='push')q.drawImage(A,u*p,v*p);else q.drawImage(A,0,0);q.drawImage(B,-u*(1-p),-v*(1-p))
 }else if(k.type==='zoom'){
  let put=(s,z,a)=>{q.globalAlpha=a;q.drawImage(s,W/2*(1-z),H/2*(1-z),W*z,H*z)};
  put(A,1+.9*p,1-clamp((p-.3)/.4));q.globalCompositeOperation='lighter';put(B,.55+.45*p,clamp((p-.3)/.4))
}else if(p<=0||p>=1)q.drawImage(p<.5?A:B,0,0);
 else if(k.type==='whip'){
  // Motion blur: a few copies far apart, then the same picture a few times close together. The middle is the fastest moment.
  let n=12,trail=.3*Math.sin(Math.PI*p),u=cx*W,v=cy*H,far=spare();
  mean(far,n,i=>{let d=clamp(p+trail*((i+.5)/n-.5)),x=Math.round(u*d),y=Math.round(v*d);far.drawImage(A,x,y);far.drawImage(B,x-u,y-v)});
  mean(q,6,i=>{let d=trail/n*[0,1,-1,2,-2,3][i]/6;q.drawImage(far.canvas,Math.round(u*d),Math.round(v*d))})
 }else if(k.type==='blur'){
  let r=.03*W*Math.sin(Math.PI*p),z=1+4*r/Math.min(W,H),put=(s,a)=>{q.globalAlpha=a;q.drawImage(s,W/2*(1-z),H/2*(1-z),W*z,H*z)},m=clamp((p-.3)/.4);
  q.filter='blur('+r+'px)';put(A,1-m);q.globalCompositeOperation='lighter';put(B,m)
 }else if(k.type==='punch'){
  // The outgoing shot rushes in, the incoming one lands from a little too close.
  let first=p<.5,f=first?p*2:2-p*2,n=8,z=1+(first?1.1:.45)*f*f,streak=.16*f*f,far=spare(),put=(q,s,y)=>q.drawImage(s,W/2*(1-y),H/2*(1-y),W*y,H*y);
  mean(far,n,i=>put(far,first?A:B,z+streak*i/n));mean(q,4,i=>put(q,far.canvas,1+streak/n*i/4))
 }else if(k.type==='spin'){
  // Always enlarged enough to keep the corners of the frame covered.
  let first=p<.5,n=10,trail=.35*Math.sin(Math.PI*p),turn=Math.PI/2*(first?p:p-1),far=spare(),pic=first?A:B;
  let put=(q,s,a,z)=>{q.setTransform(1,0,0,1,W/2,H/2);q.rotate(a);q.scale(z,z);q.drawImage(s,-W/2,-H/2);q.setTransform(1,0,0,1,0,0)};
  mean(far,n,i=>{let a=turn+trail*(i/(n-1)-.5);put(far,pic,a,Math.abs(Math.cos(a))+Math.max(W/H,H/W)*Math.abs(Math.sin(a)))});
  mean(q,5,i=>put(q,far.canvas,trail/n*[0,1,-1,2,-2][i]/5,1))
 }else if(k.type==='glitch'){
  let power=Math.sin(Math.PI*p),beat=Math.floor(p*9),rnd=i=>{let v=Math.sin(beat*127.1+i*311.7)*43758.5453;return v-Math.floor(v)},pic=rnd(99)<p?B:A,split=.018*W*power*(.4+rnd(7));
  let one=spare(),slices=c=>{for(let i=0,y=0;y<H;i++){let h=Math.ceil(H*(.03+.13*rnd(i+20))),d=rnd(i+50)<.55*power?(rnd(i+80)-.5)*.3*W*power:0;d=Math.round(d+(c-1)*split);h=Math.min(h,H-y);for(let o of [0,d>0?-W:W])one.drawImage(pic,0,y,W,h,d+o,y,W,h);y+=h}};
  // Red, green and blue slip apart; the layer keeps its own transparency.
  q.globalCompositeOperation='lighter';
  ['#ff0000','#00ff00','#0000ff'].forEach((tint,c)=>{
   one.globalCompositeOperation='source-over';one.fillStyle='#000';one.fillRect(0,0,W,H);slices(c);
   one.globalCompositeOperation='multiply';one.fillStyle=tint;one.fillRect(0,0,W,H);q.drawImage(one.canvas,0,0)
  });
  one.globalCompositeOperation='source-over';one.clearRect(0,0,W,H);slices(1);q.globalCompositeOperation='destination-in';q.drawImage(one.canvas,0,0)
 }else if(k.type==='leak'){
  let m=clamp((p-.3)/.4),power=Math.sin(Math.PI*p),R=Math.max(W,H);q.globalAlpha=1-m;q.drawImage(A,0,0);q.globalCompositeOperation='lighter';q.globalAlpha=m;q.drawImage(B,0,0);
  for(let [x,y,size,a] of [[-.25+1.4*p,.25,.6,.85],[1.2-1.2*p,.9,.5,.55],[.1+.9*p,.6,.3,.35]]){
   let l=q.createRadialGradient(x*W,y*H,0,x*W,y*H,size*R),c=/^#[0-9a-f]{6}$/i.test(k.color)?k.color:'#ff8a3c';l.addColorStop(0,'#fff3d6');l.addColorStop(.25,c);l.addColorStop(1,c+'00');q.globalAlpha=a*power;q.fillStyle=l;q.fillRect(0,0,W,H)
  }
 }else q.drawImage(p<.5?A:B,0,0);
 q.restore()
}

/* ---------- editing ---------- */
const cuttable=c=>!['adjust','clear'].includes(c.kind);
// How much source is missing outside the two clips, in seconds.
function cutShort(a,b){
 let [before,after]=cutParts(b.cut),lack=(c,need,tail)=>{
  if(!c.limit&&!c.ref)return 0;let child=c.ref&&[P,...P.tabs].find(s=>s.sid===c.ref),top=child?sequenceEnd(child):c.limit;
  return Math.max(0,need-(tail?top-rateTime(c,c.len):c.offset)/(val(c,'rate',tail?c.len:0)/100))
 };
 return [lack(a,after,true),lack(b,before,false)]
}
const cutRoom=(a,b,k)=>{let n=Math.max(tick(),k.align==='start'?b.len:k.align==='end'?a.len:2*Math.min(a.len,b.len));return Math.floor(n*fps()+1e-6)/fps()};
// Every place on a track where one clip ends and the next begins.
function touching(lane){
 let rows=P.clips.filter(c=>c.track===lane&&cuttable(c)).sort((a,b)=>a.start-b.start);
 return rows.slice(1).map((b,i)=>({a:rows[i],b})).filter(({a,b})=>Math.abs(a.start+a.len-b.start)<near())
}
function editNear(r,at,reach=Infinity){
 let best=null;
 for(let b of P.clips)if(b.track===r.id&&cuttable(b)){
  let a=P.clips.find(a=>a!==b&&a.track===r.id&&cuttable(a)&&Math.abs(a.start+a.len-b.start)<near());
  if(a&&Math.abs(b.start-at)<=reach&&(!best||Math.abs(b.start-at)<Math.abs(best.b.start-at)))best={a,b}
 }
 return best
}
const newCut=(type,a,b)=>{
 let def=CUTS[type],k={id:uid(),type,from:a.id,len:Math.max(tick(),round(Math.min(def.len||(def.sound?.5:1),2*Math.min(a.len,b.len)))),align:'center',ease:'Smooth'};
 if(def.dir!==undefined)k.dir=def.dir;if(def.color)k.color=def.color;return k
};
function addCut(type,edit){
 let {a,b}=edit,def=CUTS[type],sound=laneKind(b)==='A';
 if(!!def.sound!==sound)return say(def.sound?'Audio crossfade goes on a cut between two sounds':'Use Audio crossfade on sound tracks');
 pause();remember();b.cut=newCut(type,a,b);
 cutSel=b.id;id=b.id;marked.clear();keySel.clear();refresh();
 let short=cutShort(a,b).some(v=>v>.001);say(def.label+' added'+(short?' • one clip has no spare source, so its edge frame holds':''))
}
function applyCut(type){
 let c=selected(),r=c&&track(c),lanes=r?[r]:P.tracks.filter(r=>r.type===(CUTS[type].sound?'A':'V')),best=null;
 if(r&&(r.type==='A')!==!!CUTS[type].sound)lanes=P.tracks.filter(r=>r.type===(CUTS[type].sound?'A':'V'));
 for(let r of lanes)if(!r.lock){let q=editNear(r,t);if(q&&(!best||Math.abs(q.b.start-t)<Math.abs(best.b.start-t)))best=q}
 if(!best)return say('Put two clips end to end on one track first');
 addCut(type,best)
}
function cutDrop(e){
 let type=e.dataTransfer.getData(CUTMIME);if(!type)return false;
 let row=e.target.closest?.('.track'),r=P.tracks.find(r=>r.id===row?.dataset.r);if(!r||!Object.hasOwn(CUTS,type)||r.lock)return say('Drop it on a cut in an unlocked track'),true;
 let at=timelineTime(e.clientX),el=e.target.closest('.clip'),c=P.clips.find(c=>c.id===el?.dataset.id),best=editNear(r,at,Math.max(24/px,c?c.len/2:0));
 if(!best)say('Drop it on a cut where two clips touch');else addCut(type,best);return true
}
function cutOver(e){
 if(!e.dataTransfer?.types.includes(CUTMIME))return false;
 let row=e.target.closest?.('.track'),r=P.tracks.find(r=>r.id===row?.dataset.r),q=r&&!r.lock&&editNear(r,timelineTime(e.clientX),1e9);
 e.dataTransfer.dropEffect=q?'copy':'none';markDrop(q?[q.a,q.b].map(c=>$('inner').querySelector('[data-id="'+c.id+'"]')):[]);return true
}
// A transition ends when its two clips stop touching.
function cleanCuts(pages){
 let gone=0;for(let page of pages)for(let b of page.clips)if(b.cut&&(!CUTS[b.cut.type]||!cutPair(page,b))){delete b.cut;gone++}
 if(gone)say(gone>1?gone+' transitions removed: their clips no longer touch':'Transition removed: its clips no longer touch')
}
const validCut=c=>!c.cut||(typeof c.cut.type==='string'&&safeId(c.cut.id)&&safeId(c.cut.from)&&finite(c.cut.len)&&c.cut.len>0&&c.cut.align in CUT_ALIGN);
function cutBars(r){
 return P.clips.filter(b=>b.cut&&b.track===r.id&&cutPair(P,b)).map(b=>{
  let [x,y]=cutParts(b.cut),short=cutShort(cutPair(P,b),b).some(v=>v>.3);
  return '<div class="cut'+(cutSel===b.id?' on':'')+(short?' short':'')+'" data-cut="'+b.id+'" title="'+CUTS[b.cut.type].label+(short?' • an edge frame holds: not enough spare source':'')+'" style="left:'+(NAMES+(b.start-x)*px)+'px;width:'+Math.max(9,(x+y)*px)+'px"><i data-side=left></i><span>'+CUTS[b.cut.type].icon+'</span><i data-side=right></i></div>'
 }).join('')+(r.lock?'':touching(r.id).filter(({a,b})=>!b.cut&&Math.min(a.len,b.len)*px>=26).map(({b})=>
  '<button class=cutAdd data-cutnew="'+b.id+'" title="Add a transition here" aria-label="Add a transition between these clips" style="left:'+(NAMES+b.start*px)+'px">＋</button>').join(''))
}
function cutDown(e){
 let el=e.target.closest('.cut');if(!el){if(e.target.closest('.cutAdd'))return true;if(cutSel){cutSel=null}return false}
 let b=P.clips.find(c=>c.id===el.dataset.cut);if(track(b).lock)return true;
 hold(e);pause();cutSel=id=b.id;marked.clear();keySel.clear();
 motionDrag={kind:'cut',c:b,o:{...b.cut},side:e.target.dataset.side,x:e.clientX};inspect();timeline();return true
}
function cutMove(e,m){
 let b=m.c,a=cutPair(P,b),d=(e.clientX-m.x)/px,k=b.cut;if(!a)return;
 if(m.side){let grow=(m.side==='left'?-d:d)*(m.o.align==='center'?2:1);if(m.o.align==='start'&&m.side==='left'||m.o.align==='end'&&m.side==='right')return;k.len=clamp(round(m.o.len+grow),tick(),cutRoom(a,b,k))}
 else k.align=d*px>14?'start':d*px<-14?'end':m.o.align
}
function cutPanel(b){
 let k=b.cut,def=CUTS[k.type],a=cutPair(P,b),[x,y]=cutShort(a,b),options=(list,v)=>list.map(([n,l])=>'<option value="'+n+'" '+(String(n)===String(v)?'selected':'')+'>'+l+'</option>').join('');
 let visual=!def.sound,more=touching(b.track).length,easy=simpleOn;
 return '<div id=ecHead><div class=row><h3>Transition · '+def.label+'</h3></div></div><details class=card open><summary><b>'+esc(clipName(a))+' ▸ '+esc(clipName(b))+'</b></summary><div class=body>'+(visual?'<label>Type<select data-cutk=type>'+options(Object.entries(CUTS).filter(([,q])=>!q.sound).map(([n,q])=>[n,q.label]),k.type)+'</select></label>':'')+
 '<div class=pair><label>Duration (s)<input type=number min=.02 step=.1 data-cutk=len value="'+num(k.len,3)+'"></label>'+(easy?'':'<label>Frames<input type=number min=1 step=1 data-cutk=frames value="'+Math.round(k.len*fps())+'"></label>')+'</div>'+(easy?'':'<label>Alignment<select data-cutk=align>'+options(Object.entries(CUT_ALIGN),k.align)+'</select></label>')+
 (visual&&!easy?'<label>Easing<select data-cutk=ease>'+options(Object.entries(CUT_EASES).map(([l,v])=>[v,l]),k.ease)+'</select></label>':'')+(def.dir!==undefined?'<label>Direction<select data-cutk=dir>'+options(DIRS,k.dir)+'</select></label>':'')+(def.color?'<label>Colour<input type=color data-cutk=color value="'+esc(k.color||def.color)+'"></label>':'')+
 '<p class=row><button data-cutdo=preview>▶ Preview</button>'+(visual?'<button data-cutpick="'+b.id+'">Change…</button>':'')+(more>1?'<button data-cutdo=all title="Give every cut on '+track(b).name+' this transition">Use on all '+more+' cuts</button>':'')+'<button data-cutdo=remove>Remove</button></p>'+(x>.001||y>.001?'<small class=warn>'+[x>.001&&esc(clipName(a))+(def.sound?' is silent for ':' holds its last frame for ')+num(x)+' s',y>.001&&esc(clipName(b))+(def.sound?' is silent for ':' holds its first frame for ')+num(y)+' s'].filter(Boolean).join('; ')+', because there is no spare source there. Trim the clips or shorten the transition to avoid it.</small>':'')+'</div></details>'
}
function cutEdit(what,v){
 let b=P.clips.find(c=>c.id===cutSel);if(!b?.cut)return;let a=cutPair(P,b),k=b.cut;remember();
 if(what==='type'){k.type=v;if(CUTS[v].dir!==undefined)k.dir??=CUTS[v].dir;if(CUTS[v].color)k.color??=CUTS[v].color}
 else if(what==='len'||what==='frames')k.len=v>0?round(what==='frames'?v/fps():v)||tick():k.len;
 else k[what]=what==='dir'?+v:v;
 k.len=clamp(k.len,tick(),cutRoom(a,b,k));refresh()
}
function cutAction(what){
 let b=P.clips.find(c=>c.id===cutSel);if(!b?.cut)return;
 if(what==='all')return cutEverywhere(b.cut.type,b,b.cut);
 if(what==='remove'){remember();delete b.cut;cutSel=null;refresh();return say('Transition removed')}
 let [x,y]=cutParts(b.cut);pause();t=Math.max(0,b.start-x-.5);previewEnd=b.start+y+.5;play()
}

/* ---------- choosing a transition ---------- */
// Same transition on every cut of the track. Neighbouring transitions never run into each other.
function cutEverywhere(type,like,k){
 let list=touching(like.track);if(!list.length)return;
 k??={};pause();remember();
 for(let {a,b} of list){let q={...newCut(type,a,b),...(k.type?{len:k.len,align:k.align,ease:k.ease,...(k.dir!==undefined?{dir:k.dir}:{}),...(k.color?{color:k.color}:{})}:{})};q.len=Math.max(tick(),round(Math.min(q.len,a.len,b.len)));b.cut=q}
 cutSel=id=like.id;marked.clear();keySel.clear();refresh();say(CUTS[type].label+' on '+list.length+(list.length>1?' cuts':' cut')+' • Undo takes them all back')
}
const picker=document.createElement('div');picker.id='cutPicker';picker.className='pop';picker.popover='auto';document.body.append(picker);
let picking=null;
function openPicker(target,near){
 let b=P.clips.find(c=>c.id===target),edit=b&&touching(b.track).find(q=>q.b===b);if(!edit||rendering)return;
 if(laneKind(b)==='A')return addCut('audio',edit);
 pause();let n=touching(b.track).length,twin=soundTwins(edit);
 picker.innerHTML='<div class=row><b class=grow>'+(b.cut?'Change the transition':'Choose a transition')+'</b>'+(b.cut?'<button data-pickcut="">None</button>':'')+'</div><div id=cutTiles>'+Object.entries(CUTS).filter(([,k])=>!k.sound).map(([k,d])=>'<button data-pickcut="'+k+'" class="'+(b.cut?.type===k?'on':'')+'"><canvas width=160 height=90></canvas>'+d.label+'</button>').join('')+'</div>'+
 (n>1?'<label class=check><input type=checkbox id=cutAll> Use on all '+n+' cuts of '+track(b).name+'</label>':'')+(twin?'<label class=check><input type=checkbox id=cutSound> Blend the sound too</label>':'');
 let [w,h]=stageW>stageH?[160,Math.round(160*stageH/stageW)]:[Math.round(120*stageW/stageH),120];
 for(let c of picker.querySelectorAll('canvas')){c.width=w;c.height=h}
 picker.showPopover();let box=near.getBoundingClientRect(),W=picker.offsetWidth,H=picker.offsetHeight;
 picker.style.left=clamp(box.left+box.width/2-W/2,8,Math.max(8,innerWidth-W-8))+'px';picker.style.top=clamp(box.top-H-8,8,Math.max(8,innerHeight-H-8))+'px';
 let job=picking={edit,page:P,pics:['#2f6f8f','#b8743c'].map(ink=>{let c=document.createElement('canvas');c.width=w;c.height=h;let q=c.getContext('2d');q.fillStyle=ink;q.fillRect(0,0,w,h);return c}),began:performance.now()};
 job.spare=document.createElement('canvas');job.spare.width=w;job.spare.height=h;tilesTurn();
 // The two real pictures at this cut replace the plain colours when they are ready.
 for(let [i,c,at] of [[0,edit.a,edit.b.start-tick()],[1,edit.b,edit.b.start]])clipStill(c,at,w,h).then(pic=>{if(pic&&picking===job)job.pics[i]=pic}).catch(()=>{})
}
picker.addEventListener('toggle',e=>{if(e.newState==='closed')picking=null});
function tilesTurn(){
 let job=picking;if(!job)return;requestAnimationFrame(tilesTurn);
 let now=performance.now();if(now-(job.last||0)<33)return;job.last=now;
 let p=clamp(((now-job.began)/1000%2.1-.45)/.9);
 for(let el of picker.querySelectorAll('[data-pickcut] canvas')){
  let type=el.parentNode.dataset.pickcut,q=el.getContext('2d');q.clearRect(0,0,el.width,el.height);
  mixCut(q,...job.pics,{type,dir:CUTS[type].dir,color:CUTS[type].color},easeAt([0,0,{e:'Smooth'}],p),()=>{let q=job.spare.getContext('2d');q.globalCompositeOperation='source-over';q.clearRect(0,0,job.spare.width,job.spare.height);return q})
 }
}
// One clip alone at one moment, small.
async function clipStill(c,at,w,h){
 let page=P,reader=null,v=c.kind==='image'?assets.get(c.file)?.el:c.kind==='art'?art:null;
 let run=(size,body)=>{
  let el=document.createElement('canvas');el.width=size[0];el.height=size[1];let keep=[t,g,hits,sequenceList,renderPath,stillFrame,playing];
  try{sequenceList=[P,...P.tabs];renderPath='still/';stillFrame=true;playing=false;hits=[];t=clamp(at,c.start,c.start+c.len-1e-4);g=el.getContext('2d');body()}finally{[t,g,hits,sequenceList,renderPath,stillFrame,playing]=keep}
  return el
 };
 try{
  if(c.kind==='video'){let a=assets.get(c.file);if(!a)return null;let from;run([2,2],()=>from=sourceAt(c));reader=await new FrameReader(a).open();v=await reader.frame(from)}
  if(P!==page)return null;
  return run([w,h],()=>paintLayer(c,c.ref?nestedFrame(c,0):v,t-c.start))
 }finally{await reader?.close().catch(()=>{})}
}
// The sounds linked to both pictures of a cut, when they touch as well.
function soundTwins({a,b}){
 let x=pairOf(a).find(c=>c.kind==='audio'),y=pairOf(b).find(c=>c.kind==='audio');
 return x&&y&&x!==y&&touching(y.track).find(q=>q.a===x&&q.b===y)
}
picker.onclick=e=>{
 let type=e.target.closest('[data-pickcut]')?.dataset.pickcut,job=picking;if(type===undefined||!job)return;
 let {a,b}=job.edit,all=$('cutAll')?.checked,sound=$('cutSound')?.checked;picker.hidePopover();
 if(!P.clips.includes(b)||!P.clips.includes(a))return;
 if(!type){cutSel=b.id;return cutAction('remove')}
 let edits=all?touching(b.track):[{a,b}],twins=sound?edits.map(soundTwins).filter(Boolean):[];
 if(all)cutEverywhere(type,b);
 else{pause();remember();let was=b.cut,k=newCut(type,a,b);if(was)Object.assign(k,{id:was.id,len:clamp(was.len,tick(),cutRoom(a,b,was)),align:was.align,ease:was.ease});b.cut=k;cutSel=id=b.id;marked.clear();keySel.clear();refresh();say(CUTS[type].label+' added')}
 for(let q of twins)if(!q.b.cut){q.b.cut=newCut('audio',q.a,q.b);q.b.cut.len=Math.max(tick(),Math.min(q.b.cut.len,b.cut.len))}
 if(twins.length)refresh();
 cutAction('preview')
};
document.addEventListener('click',e=>{let b=e.target.closest?.('[data-cutnew],[data-cutpick]');if(b)openPicker(b.dataset.cutnew||b.dataset.cutpick,b)})
