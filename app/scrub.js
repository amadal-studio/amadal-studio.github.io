'use strict';
// One playhead, moved the same way from the main timeline, Effect Controls and the graph.
// The pointer is captured by a panel that is never rebuilt, so a drag cannot be lost, and nothing here
// touches the project: no keys, no undo steps.
let scrub=null;
const HEAD=5;
// timeAt turns a pointer X into sequence time. click, if given, runs instead when the pointer never moves.
function startScrub(e,box,timeAt,click){
 // A value still being typed belongs to the frame it was typed on.
 document.activeElement?.blur?.();
 endTitle(true);pause();
 scrub={box,timeAt,click,x:e.clientX,from:e.clientX,snap:e.shiftKey,pointer:e.pointerId,next:0};
 try{box.setPointerCapture(e.pointerId)}catch{}
 document.body.classList.add('scrubbing');
 if(!click)scrubNow()
}
function snapTimes(){
 let c=selected();
 return [0,end(),...P.clips.flatMap(c=>[c.start,c.start+c.len]),...P.marks.map(m=>m.at),...(c?clipKeyTimes(c).map(z=>c.start+z):[])]
}
function scrubNow(){
 let s=scrub;if(!s)return;
 cancelAnimationFrame(s.next);s.next=0;
 let u=s.timeAt(s.x);
 if(s.snap){let reach=Math.abs(s.timeAt(s.x+9)-u),best=snapTimes().filter(a=>Math.abs(a-u)<=reach).sort((a,b)=>Math.abs(a-u)-Math.abs(b-u))[0];u=best??u}
 u=clamp(round(u),0,end());if(u!==t){t=u;draw()}
 // Holding the pointer past the edge of the timeline keeps scrolling it.
 if(s.box===$('tracks')){
  let b=s.box.getBoundingClientRect(),over=s.x>b.right-12?s.x-b.right+12:s.x<b.left+NAMES?s.x-b.left-NAMES:0;
  if(over&&(over>0?t<end():s.box.scrollLeft>0)){s.box.scrollLeft+=clamp(over/3,-40,40);s.next=requestAnimationFrame(scrubNow)}
 }
}
function scrubMove(e){
 let s=scrub;s.x=e.clientX;s.snap=e.shiftKey;
 if(s.click){if(Math.abs(s.x-s.from)<3)return;s.click=null}
 s.next||=requestAnimationFrame(scrubNow)
}
function scrubEnd(){
 let s=scrub;if(!s)return;
 if(!s.click)scrubNow();
 scrub=null;cancelAnimationFrame(s.next);document.body.classList.remove('scrubbing');
 try{s.box.releasePointerCapture(s.pointer)}catch{}
 s.click?.()
}
const timelineTime=x=>(x-$('inner').getBoundingClientRect().left-NAMES)/px;
// Handles that sit under the playhead line win over it.
const GRIPS='.cut,[data-kf],[data-edge],[data-side],.key,.cue,button,.name';
const onHead=e=>tool!=='c'&&tool!=='h'&&Math.abs(e.clientX-$('inner').getBoundingClientRect().left-NAMES-t*px)<=HEAD&&!e.target.closest(GRIPS);
function headDown(e){
 if(e.button||!onHead(e))return false;
 let c=P.clips.find(a=>a.id===e.target.closest('.clip')?.dataset.id),lane=e.target.closest('.laneRow');
 startScrub(e,$('tracks'),timelineTime,c&&!track(c).lock?()=>{chooseGroup([c],c.id);paintGroup()}:lane?()=>{}:null);return true
}
$('tracks').addEventListener('pointermove',e=>{if(!e.buttons&&P)$('tracks').classList.toggle('atHead',onHead(e))});
window.addEventListener('pointercancel',e=>{if(scrub)scrubEnd();else window.onpointerup(e)});
$('scrub').onpointerdown=()=>pause();
timeField($('clock'),jumpTo);
