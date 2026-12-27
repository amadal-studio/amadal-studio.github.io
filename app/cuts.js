'use strict';
// Transitions belong to an edit, not to a clip: they show two neighbours at once around their cut.
// The incoming clip stores {id, type, from: outgoing clip, len, align, ease, dir, color}. Neither clip is trimmed or moved.
const CUTS={
 dissolve:{label:'Cross dissolve',icon:'◐'},fadeColor:{label:'Fade through colour',icon:'◼',color:'#000000'},wipe:{label:'Directional wipe',icon:'▤',dir:0},
 mask:{label:'Circle mask reveal',icon:'◎'},push:{label:'Push',icon:'⇥',dir:180},slide:{label:'Slide over',icon:'▣',dir:180},zoom:{label:'Zoom match',icon:'⤢'},audio:{label:'Audio crossfade',icon:'♫',sound:true}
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
 let s=cutSurfaces[i+=level*3]??=document.createElement('canvas');
 if(s.width!==like.width||s.height!==like.height){s.width=like.width;s.height=like.height}
 let q=s.getContext('2d');q.setTransform(1,0,0,1,0,0);q.globalAlpha=1;q.globalCompositeOperation='source-over';q.filter='none';q.clearRect(0,0,s.width,s.height);return q
}
function paintCut(x,depth){
 let scene=g,W=scene.canvas.width,H=scene.canvas.height,{k,p}=x,now=t;
 let layer=(c,i)=>{
  normalize(c);let v=c.ref?nestedFrame(c,depth):c.file?media(c):art;level=depth;
  g=cutSurface(i,scene.canvas);
  // Keys and effects hold their first or last state outside the clip.
  t=clamp(now,c.start,c.start+c.len-1e-4);try{paintLayer(c,v,t-c.start)}finally{t=now;g=scene}
  return cutSurfaces[level*3+i]
 };
 let A=layer(x.a,0),B=layer(x.b,1),q=cutSurface(2,scene.canvas),n=(k.dir||0)*Math.PI/180,cx=Math.round(Math.cos(n)),cy=Math.round(Math.sin(n));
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
 }else q.drawImage(p<.5?A:B,0,0);
 q.restore();scene.save();scene.setTransform(1,0,0,1,0,0);scene.drawImage(q.canvas,0,0);scene.restore()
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
function editNear(r,at,reach=Infinity){
 let best=null;
 for(let b of P.clips)if(b.track===r.id&&cuttable(b)){
  let a=P.clips.find(a=>a!==b&&a.track===r.id&&cuttable(a)&&Math.abs(a.start+a.len-b.start)<near());
  if(a&&Math.abs(b.start-at)<=reach&&(!best||Math.abs(b.start-at)<Math.abs(best.b.start-at)))best={a,b}
 }
 return best
}
function addCut(type,edit){
 let {a,b}=edit,def=CUTS[type],sound=laneKind(b)==='A';
 if(!!def.sound!==sound)return say(def.sound?'Audio crossfade goes on a cut between two sounds':'Use Audio crossfade on sound tracks');
 pause();remember();b.cut={id:uid(),type,from:a.id,len:round(Math.min(sound?.5:1,2*Math.min(a.len,b.len))),align:'center',ease:'Smooth'};if(def.dir!==undefined)b.cut.dir=def.dir;if(def.color)b.cut.color=def.color;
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
  let [x,y]=cutParts(b.cut),short=cutShort(cutPair(P,b),b).some(v=>v>.001);
  return '<div class="cut'+(cutSel===b.id?' on':'')+(short?' short':'')+'" data-cut="'+b.id+'" title="'+CUTS[b.cut.type].label+(short?' • an edge frame holds: not enough spare source':'')+'" style="left:'+(NAMES+(b.start-x)*px)+'px;width:'+Math.max(9,(x+y)*px)+'px"><i data-side=left></i><span>'+CUTS[b.cut.type].icon+'</span><i data-side=right></i></div>'
 }).join('')
}
function cutDown(e){
 let el=e.target.closest('.cut');if(!el){if(cutSel){cutSel=null}return false}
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
 let visual=!def.sound;
 return '<div id=ecHead><div class=row><h3>Transition · '+def.label+'</h3></div></div><details class=card open><summary><b>'+esc(clipName(a))+' ▸ '+esc(clipName(b))+'</b></summary><div class=body>'+(visual?'<label>Type<select data-cutk=type>'+options(Object.entries(CUTS).filter(([,q])=>!q.sound).map(([n,q])=>[n,q.label]),k.type)+'</select></label>':'')+
 '<div class=pair><label>Duration (s)<input type=number min=.02 step=.1 data-cutk=len value="'+num(k.len,3)+'"></label><label>Frames<input type=number min=1 step=1 data-cutk=frames value="'+Math.round(k.len*fps())+'"></label></div><label>Alignment<select data-cutk=align>'+options(Object.entries(CUT_ALIGN),k.align)+'</select></label>'+
 (visual?'<label>Easing<select data-cutk=ease>'+options(Object.entries(CUT_EASES).map(([l,v])=>[v,l]),k.ease)+'</select></label>':'')+(def.dir!==undefined?'<label>Direction<select data-cutk=dir>'+options(DIRS,k.dir)+'</select></label>':'')+(k.type==='fadeColor'?'<label>Colour<input type=color data-cutk=color value="'+esc(k.color||'#000000')+'"></label>':'')+
 '<p class=row><button data-cutdo=preview>▶ Preview</button><button data-cutdo=remove>Remove</button></p>'+(x>.001||y>.001?'<small class=warn>'+[x>.001&&esc(clipName(a))+(def.sound?' is silent for ':' holds its last frame for ')+num(x)+' s',y>.001&&esc(clipName(b))+(def.sound?' is silent for ':' holds its first frame for ')+num(y)+' s'].filter(Boolean).join('; ')+', because there is no spare source there. Trim the clips or shorten the transition to avoid it.</small>':'')+'</div></details>'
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
 if(what==='remove'){remember();delete b.cut;cutSel=null;refresh();return say('Transition removed')}
 let [x,y]=cutParts(b.cut);pause();t=Math.max(0,b.start-x-.5);previewEnd=b.start+y+.5;play()
}
