'use strict';
// Linked picture and sound, the In to Out range, and track heights.

/* ---------- linked picture and sound ---------- */
// Clips that share c.pair are selected, moved, trimmed and cut together. null means the person unlinked them.
let soloPick=null;
const pairOf=c=>c.pair?P.clips.filter(a=>a.pair===c.pair&&(a===c||!track(a).lock)):[c];
const withPairs=rows=>[...new Set(rows.flatMap(c=>c.id===soloPick&&rows.length===1?[c]:pairOf(c)))];
function pickClip(c,alone){chooseGroup(alone?[c]:pairOf(c),c.id);soloPick=alone?c.id:null}
// Copies and right halves link to each other, never to the clips they came from.
function rePair(rows){
 let ids=new Map();
 for(let c of rows)if(c.pair){if(!ids.has(c.pair))ids.set(c.pair,rows.filter(a=>a.pair===c.pair).length>1?uid():null);}
 for(let c of rows)if(c.pair)c.pair=ids.get(c.pair);
 return rows
}
// Projects made before links existed: picture and sound of one file that still sit together become linked.
function pairPage(page){
 for(let c of page.clips)if(c.pair!=null&&!(typeof c.pair==='string'&&safeId(c.pair)))delete c.pair;
 let sounds=page.clips.filter(c=>c.pair===undefined&&c.kind==='audio'&&(c.file||c.ref));if(!sounds.length)return;
 for(let c of page.clips)if(c.pair===undefined&&(c.kind==='video'&&c.pictureOnly||c.kind==='nest')){
  let a=sounds.find(a=>a.pair===undefined&&a.file===c.file&&a.ref===c.ref&&['start','len','offset'].every(k=>Math.abs((a[k]||0)-(c[k]||0))<1e-6));
  if(a)a.pair=c.pair='p'+c.id
 }
}
// What the button would do to the selection.
function linkState(){
 let rows=group();
 if(rows.some(c=>pairOf(c).length>1))return 'unlink';
 if(rows.length===1&&rows[0].kind==='video'&&!rows[0].pictureOnly&&assets.get(rows[0].file)?.sound!==false)return 'separate';
 return new Set(rows.map(laneKind)).size>1?'link':null
}
function linkUI(){
 let k=linkState(),b=$('linkClips');b.disabled=!k;b.textContent=k==='link'?'Link':'Unlink';
 b.title=(k==='link'?'Link the selected picture and sound':'Separate picture and sound, to edit each alone')+' (Ctrl+L) • Alt+click picks one side without unlinking'
}
function toggleLink(){
 let k=linkState(),rows=group();if(!k||rendering)return say('Select a clip with picture and sound first');
 pause();remember();
 if(k==='link'){let n=uid();for(let c of rows)c.pair=n;refresh();return say('Linked • they move and cut together')}
 let c=selected();
 if(k==='separate')splitSound(c);
 for(let a of k==='separate'?pairOf(c):withPairs(rows))a.pair=null;
 chooseGroup([c]);refresh();say('Unlinked • picture and sound now move separately')
}
$('linkClips').onclick=toggleLink;

/* ---------- pointer work on the timeline's own handles ---------- */
let bar=null,lastTall=null;
function barDown(e){
 let d=e.target.dataset;
 if(d.range){setRange(d.range);return true}
 // A mark sits exactly under the playhead that made it; the playhead stays the easier one to grab.
 if(e.button||!d.io&&!d.tall||d.io&&onHead(e))return false;
 hold(e);pause();
 if(d.tall){
  let again=lastTall?.id===d.tall&&e.timeStamp-lastTall.at<450,r=P.tracks.find(r=>r.id===d.tall),h=trackH(r)>TRACK?TRACK:96;lastTall=again?null:{id:d.tall,at:e.timeStamp};
  if(again){setHeights(q=>q===r||e.shiftKey&&q.type===r.type,()=>h);return true}
 }
 bar=d.tall?{tall:d.tall,y:e.clientY,h:trackH(P.tracks.find(r=>r.id===d.tall))}:{io:d.io,x:e.clientX,from:rangeBounds()};
 return true
}
function barMove(e){
 if(bar.tall){
  let h=clamp(bar.h+e.clientY-bar.y,MINTRACK,MAXTRACK);if(!bar.changed&&Math.abs(h-bar.h)<2)return;bar.changed=true;
  let r=P.tracks.find(r=>r.id===bar.tall);for(let q of P.tracks)if(q===r||e.shiftKey&&q.type===r.type)q.h=Math.round(h);
  timeline();return
 }
 if(!bar.changed){if(Math.abs(e.clientX-bar.x)<2)return;remember();bar.changed=true}
 let [a,b]=bar.from,d=(e.clientX-bar.x)/px,edges=bar.io==='move'?[a,b]:[bar.io==='in'?a:b];
 if($('snap').checked!==(e.ctrlKey||e.metaKey)){
  let best=7/px,fix=0;for(let u of [t,...snapTimes()])for(let v of edges)if(Math.abs(u-v-d)<best){best=Math.abs(u-v-d);fix=u-v-d}d+=fix
 }
 if(bar.io==='move'){d=clamp(d,-a,end()-b);P.inAt=round(a+d);P.outAt=round(b+d)}
 else if(bar.io==='in')P.inAt=round(clamp(a+d,0,b-tick()));
 else P.outAt=round(clamp(b+d,a+tick(),end()));
 timeline()
}
function barUp(){let b=bar;bar=null;if(b.changed)lastTall=null;if(b.changed)b.tall?persist():refresh()}

/* ---------- In to Out ---------- */
const rangeOn=()=>{let [a,b]=rangeBounds();return (P.inAt!=null||P.outAt!=null)&&b>a};
function rangeBar(){
 if(!rangeOn())return '';let [a,b]=rangeBounds(),w=(b-a)*px;
 return '<div class=ioBand title="In to Out  '+stamp(b-a)+'" style="left:'+(NAMES+a*px)+'px;width:'+w+'px"><i data-io=in title="In  '+stamp(a)+'"></i>'+(w>54?'<b data-io=move title="Move the range  '+stamp(b-a)+'"></b>':'')+'<i data-io=out title="Out  '+stamp(b)+'"></i></div>'
}
function rangeShade(){
 if(!rangeOn())return '';let [a,b]=rangeBounds();
 return '<div id=ioShade style="left:'+(NAMES+a*px)+'px;width:'+(b-a)*px+'px"></div>'
}
// X marks the clip under the playhead, / marks the selection.
function markSpan(rows){
 if(!rows.length)return say('No clip to mark');
 pause();remember();P.inAt=round(Math.min(...rows.map(c=>c.start)));P.outAt=round(Math.max(...rows.map(c=>c.start+c.len)));refresh()
}
function timelineKey(e,key){
 let ctrl=e.ctrlKey||e.metaKey;
 if(ctrl&&!e.altKey&&!e.shiftKey&&key==='l'){toggleLink();return true}
 if(ctrl&&e.shiftKey&&!e.altKey&&key==='x'){setRange('clear');return true}
 if(ctrl||e.altKey)return false;
 if(e.shiftKey&&key==='i'){jumpTo(rangeBounds()[0]);return true}
 if(e.shiftKey&&key==='o'){jumpTo(rangeBounds()[1]);return true}
 if(e.shiftKey)return false;
 if(key==='x'){let c=selected(),under=P.clips.filter(c=>t>=c.start&&t<c.start+c.len);markSpan(under.includes(c)?[c]:under.slice(-1));return true}
 if(key==='/'){markSpan(group());return true}
 return false
}

/* ---------- track heights ---------- */
// Scroll so that the picture and its sound are both in view; if they cannot both fit, the picture wins.
function showLanes(rows){
 let box=$('tracks'),tops=trackTops(),at=rows.map(c=>P.tracks.indexOf(track(c))),top=Math.min(...at.map(i=>tops[i]))-RULER,bottom=Math.max(...at.map(i=>tops[i]+trackH(P.tracks[i])));
 box.scrollTop=Math.min(top,Math.max(box.scrollTop,bottom+6-box.clientHeight))
}
const MINTRACK=25,MAXTRACK=240,trackH=r=>clamp(Number(r.h)||TRACK,MINTRACK,MAXTRACK);
function setHeights(pick,change){for(let r of P.tracks)if(pick(r))r.h=Math.round(clamp(change(trackH(r)),MINTRACK,MAXTRACK));timeline();persist()}
// Alt+wheel over a track name changes that track; with Shift, every track of its type.
$('tracks').addEventListener('wheel',e=>{
 let r=e.altKey&&P?.tracks.find(r=>r.id===e.target.closest('.track')?.dataset.r);if(!r||!e.target.closest('.name'))return;
 e.preventDefault();let d=e.deltaY||e.deltaX;setHeights(q=>q===r||e.shiftKey&&q.type===r.type,h=>h-Math.sign(d)*12)
},{passive:false});
