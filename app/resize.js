'use strict';
// Smart Resize: another format of the open sequence, as a new sequence.
// Fixed rules, no guessing: backgrounds cover the new frame; layers that touch move together as one block; each block
// keeps its place between the margins, shrinks only if it is too wide or tall, and side-by-side blocks stack if they would collide.
const scaleKeys=(c,k,f)=>{c[k]=f(c[k]);for(let q of c.keys[k]||[])q[1]=f(q[1])};
function resizePages(pages,W,H,rules={}){
 let out=pages.map(p=>structuredClone(p)),page=out[0],W1=page.w,H1=page.h,keep=[P,t,stageW,stageH,sequenceList,g],scratch=document.createElement('canvas').getContext('2d'),k0=Math.min(W,H)/Math.min(W1,H1);
 try{
  P=page;stageW=W1;stageH=H1;sequenceList=out;g=scratch;let boxes=[];
  for(let c of page.clips){
   normalize(c);if(c.kind==='audio'||c.link?.id)continue;t=c.start+c.len/2;
   let v=c.file&&assets.get(c.file)?.el||(c.kind==='art'?art:null),[w,h]=sourceSize(c,v,W1,H1),m=ownMatrix(c,w,h),q=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>m.transformPoint(new DOMPoint(x*w,y*h))),l=Math.min(...q.map(p=>p.x)),r=Math.max(...q.map(p=>p.x)),top=Math.min(...q.map(p=>p.y)),b=Math.max(...q.map(p=>p.y));
   let rule=rules[c.id]||'auto',covers=l<=W1*.04&&r>=W1*.96&&top<=H1*.04&&b>=H1*.96;
   if(rule==='hide'){c.gone=true;continue}
   boxes.push({c,v,w,h,l,r,t:top,b,rule,fill:rule==='fill'||rule==='auto'&&covers&&c.kind!=='text'})
  }
  let blocks=[];
  for(let a of boxes)if(!a.fill){
   let touch=blocks.filter(q=>a.rule!=='alone'&&q.list.some(b=>b.l<a.r&&a.l<b.r&&b.t<a.b&&a.t<b.b&&b.c.start<a.c.start+a.c.len-.01&&a.c.start<b.c.start+b.c.len-.01)),one={list:[a,...touch.flatMap(q=>q.list)]};
   blocks=blocks.filter(q=>!touch.includes(q)).concat(one)
  }
  let mx=W*.06,my=H*.07;
  for(let q of blocks){
   let ls=q.list;q.l=Math.min(...ls.map(a=>a.l));q.r=Math.max(...ls.map(a=>a.r));q.t=Math.min(...ls.map(a=>a.t));q.b=Math.max(...ls.map(a=>a.b));let w=q.r-q.l,h=q.b-q.t,c=ls[0].c;q.k=Math.min(k0,(W-2*mx)/w,(H-2*my)/h);
   if(ls.some(a=>a.rule==='keep'))q.k=k0;
   // One long line of text wraps before it shrinks.
   if(ls.length===1&&c.kind==='text'&&q.k<k0*.9&&!c.text.includes('\n')&&!c.wrap&&c.text.trim().includes(' ')&&Math.ceil(w*k0/(W-2*mx)*1.12)<=3){c.wrap=(W-2*mx)/(k0*val(c,'scale')/100);q.k=k0;let s=sourceSize(c,null,W1,H1),z=val(c,'scale')/100;w=s[0]*z;h=s[1]*z;let cx=(q.l+q.r)/2,cy=(q.t+q.b)/2;q.l=cx-w/2;q.r=cx+w/2;q.t=cy-h/2;q.b=cy+h/2}
   let part=(lo,size,full)=>full-size<1?.5:clamp(lo/(full-size)),fit=(p,size,full,m)=>size>=full-2*m?(full-size)/2:clamp(p*(full-size),m,full-m-size);
   q.nl=fit(part(q.l,w,W1),w*q.k,W,mx);q.nt=fit(part(q.t,h,H1),h*q.k,H,my);q.w=w;q.h=h
  }
  let live=(a,b)=>a.list.some(x=>b.list.some(y=>x.c.start<y.c.start+y.c.len-.01&&y.c.start<x.c.start+x.c.len-.01)),hit=(a,b)=>a.nl<b.nl+b.w*b.k-1&&b.nl<a.nl+a.w*a.k-1&&a.nt<b.nt+b.h*b.k-1&&b.nt<a.nt+a.h*a.k-1;
  let clash=new Set();for(let a of blocks)for(let b of blocks)if(a!==b&&live(a,b)&&hit(a,b))clash.add(a).add(b);
  if(clash.size){
   let list=[...clash].sort((a,b)=>a.t-b.t||a.l-b.l),gap=H*.025,rows=[];
   // Blocks that never appear together can share a place.
   for(let q of list){let r=rows.find(r=>r.every(o=>!live(o,q)));if(r)r.push(q);else rows.push([q])}
   let tall=()=>rows.reduce((s,r)=>s+Math.max(...r.map(q=>q.h*q.k)),0)+gap*(rows.length-1),over=tall()/(H-2*my);if(over>1)for(let q of list)q.k/=over;
   let y=(H-tall())/2;for(let r of rows){let h=Math.max(...r.map(q=>q.h*q.k));for(let q of r){q.nl=(W-q.w*q.k)/2;q.nt=y+(h-q.h*q.k)/2}y+=h+gap}
  }
  for(let q of blocks)for(let {c} of q.list){
   scaleKeys(c,'x',v=>((v*W1/100-(q.l+q.r)/2)*q.k+q.nl+q.w*q.k/2)*100/W);scaleKeys(c,'y',v=>((v*H1/100-(q.t+q.b)/2)*q.k+q.nt+q.h*q.k/2)*100/H);
   stageW=W;stageH=H;let framed=['image','video','nest','solid','bars','leader'].includes(c.kind)&&!val(c,'boxW')?q.list.find(a=>a.c===c):null,fix=framed?framed.w/sourceSize(c,framed.v,W,H)[0]:1;stageW=W1;stageH=H1;
   scaleKeys(c,'scale',v=>v*q.k*fix);for(let f of c.fx)if('offset' in f.p)scaleKeys({get offset(){return f.p.offset},set offset(v){f.p.offset=v},keys:f.keys},'offset',v=>v*q.k)
  }
  for(let a of boxes)if(a.fill){
   let c=a.c,over=Math.max(1,Math.min((a.r-a.l)/W1,(a.b-a.t)/H1)),child=c.ref&&out.find(s=>s.sid===c.ref);
   if(child&&c.frame!=='parent'){if(child.w===W&&child.h===H)continue;let i=out.indexOf(child),sub=resizePages([child,...out.filter(s=>s!==child&&s!==page)],W,H);out[i]=sub[0];for(let s of sub.slice(1)){let j=out.findIndex(o=>o.sid===s.sid);if(j>0)out[j]=s}continue}
   if(c.kind==='shape'){scaleKeys(c,'width',v=>v*W/W1);scaleKeys(c,'height',v=>v*H/H1);continue}
   if(['image','video'].includes(c.kind)){
    if(val(c,'boxW')){scaleKeys(c,'boxW',v=>v*W/W1);scaleKeys(c,'boxH',v=>v*H/H1);continue}
    let r=a.w/a.h,nw=Math.min(W,H*r),nh=nw/r,z=Math.max(W/nw,H/nh)*over*100/val(c,'scale');scaleKeys(c,'scale',v=>v*z)
   }
  }
  page.clips=page.clips.filter(c=>!c.gone);page.w=W;page.h=H;page.ratio=ratioName(W,H);return out
 }finally{[P,t,stageW,stageH,sequenceList,g]=keep}
}
let variant=null;
const variantSize=k=>{let r=RATIOS[k],s=Math.min(P.w,P.h);return r[0]>=r[1]?[even(s*r[0]/r[1]),s]:[s,even(s*r[1]/r[0])]};
function openResize(){
 if(!P.clips.length)return say('This sequence is empty');pause();variant={rules:{}};
 $('rzRatio').innerHTML=[['land','16:9 landscape'],['port','9:16 vertical'],['sq','1:1 square'],['four','4:5 social']].filter(([k])=>k!==P.ratio).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('');$('rzRatio').value=P.ratio==='port'?'land':'port';
 $('rzList').innerHTML=P.clips.filter(c=>c.kind!=='audio'&&!c.link?.id).map(c=>'<div class=row><span class=grow dir=auto>'+esc(clipName(c))+'</span><select data-rule="'+c.id+'" aria-label="Rule"><option value=auto>Automatic</option><option value=fill>Fill the frame</option><option value=keep>Keep its size</option><option value=alone>Place on its own</option><option value=hide>Leave out</option></select></div>').join('');
 $('rzAt').max=end();$('rzAt').value=Math.min(end(),t||end()/2);resizeShow();$('resizeBox').showModal()
}
function resizeShow(){
 let [w,h]=variantSize($('rzRatio').value);variant.pages=resizePages(pagesUnder(P),w,h,variant.rules);
 let q=$('rzView'),k=Math.min(420/w,380/h);q.width=even(w*k*2);q.height=even(h*k*2);q.style.width=w*k+'px';renderPage(variant.pages,Math.min(+$('rzAt').value,end()-tick()),q,'#090b10');$('rzSize').textContent=w+' × '+h+' · '+P.fps+' fps'
}
$('rzRatio').onchange=()=>resizeShow();$('rzAt').oninput=resizeShow;$('rzList').onchange=e=>{variant.rules[e.target.dataset.rule]=e.target.value;resizeShow()};$('rzCancel').onclick=()=>$('resizeBox').close();
$('resizeForm').onsubmit=e=>{
 e.preventDefault();let pages=clonePages(variant.pages),main=pages[0],k=$('rzRatio').value,name=P.sequence+' '+RATIOS[k].join(':');$('resizeBox').close();
 let n=1;main.sequence=name;while([P,...P.tabs].some(s=>s.sequence===main.sequence))main.sequence=name+' ('+(++n)+')';
 for(let key of ['tabs','media','name','pid','version','auto'])delete main[key];
 remember();P.tabs.push(...pages);let steps=undo.length;swap(P.tabs.indexOf(main)+1);undo.length=Math.min(undo.length,steps);say(main.sequence+' created • the original is unchanged')
};
$('variant').onclick=openResize;
