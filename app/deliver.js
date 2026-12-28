'use strict';
// Export presets and the look over the video before it is rendered.
const PLACES=[['tiktok','TikTok','port'],['reels','Reels','port'],['shorts','Shorts','port'],['youtube','YouTube','land'],['post','Instagram post','four']];
let goal='';
const deliver=document.createElement('div');deliver.innerHTML='<div id=exportPlaces class=chips role=group aria-label="Where the video goes"></div><p id=placeNote></p><div id=exportChecks></div>';$('message').after(deliver);
const placeScale=()=>Math.min(1,1080/Math.min(stageW,stageH));
function showPlaces(){
 $('exportPlaces').innerHTML=PLACES.map(([k,name,shape])=>'<button data-place-for='+k+' class="'+(goal===k?'on':'')+'" aria-pressed='+(goal===k)+'>'+name+' <small>'+RATIOS[shape].join(':')+'</small></button>').join('');
 let q=PLACES.find(p=>p[0]===goal),own=$('exportScale').querySelector('[data-own]');
 $('placeNote').innerHTML=!q?'':P.ratio===q[2]?'<small>'+exportSize().join(' × ')+', ready to upload to '+q[1]+'.</small>':'<small class=warn>This video is '+aspect(P.w,P.h)+' and '+q[1]+' uses '+RATIOS[q[2]].join(':')+'.</small> <button data-reshape='+q[2]+'>Make a '+RATIOS[q[2]].join(':')+' version…</button>';
 if(own&&exportScale!==+own.value)own.remove()
}
function choosePlace(k){
 goal=k;let q=PLACES.find(p=>p[0]===k);
 if(P.ratio===q[2]){
  let scale=placeScale(),list=$('exportScale');
  if(![...list.options].some(o=>+o.value===scale))list.insertAdjacentHTML('beforeend','<option data-own=1 value="'+scale+'">'+even(stageW*scale)+' × '+even(stageH*scale)+'</option>');
  list.value=[...list.options].find(o=>+o.value===scale).value;$('exportRate').value='12';list.onchange()
 }
 showPlaces()
}
deliver.onclick=e=>{
 let d=e.target.closest('button')?.dataset;if(!d||rendering)return;
 if(d.placeFor)return choosePlace(d.placeFor);
 if(d.reshape){$('modal').close();openResize();if($('resizeBox').open){$('rzRatio').value=d.reshape;resizeShow()}return}
 if(d.goto){$('modal').close();if(d.clip){let c=P.clips.find(c=>c.id===d.clip);if(c)chooseGroup([c],c.id)}jumpTo(+d.goto);refresh()}
};
// Moments where the video shows nothing but the background.
function emptySpans(){
 let solo=P.tracks.some(r=>r.solo),shows=c=>{let r=track(c);return r.type==='V'&&!r.mute&&(!solo||r.solo)&&!['adjust','clear'].includes(c.kind)},at=0,out=[],stop=end();
 for(let c of P.clips.filter(shows).sort((a,b)=>a.start-b.start)){if(c.start-at>near())out.push([at,c.start]);at=Math.max(at,c.start+c.len)}
 if(stop-at>near())out.push([at,stop]);return out
}
// Titles that run over the edge of the frame while they stand still in the middle of their clip.
function cutTitles(){
 let keep=[t,g,hits,sequenceList],out=[],q=document.createElement('canvas');q.width=192;q.height=Math.round(192*stageH/stageW);
 try{
  g=q.getContext('2d');sequenceList=[P,...P.tabs];
  for(let c of P.clips)if(c.kind==='text'&&!track(c).mute&&c.text.trim()){
   t=c.start+c.len/2;hits=[];paintLayer(c,null,c.len/2);let h=hits[0];if(!h)continue;
   let xs=[],ys=[];for(let [x,y] of [[-.5,-.4],[.5,-.4],[.5,.4],[-.5,.4]]){let a=h.m.transformPoint(new DOMPoint(x*h.w,y*h.h));xs.push(a.x);ys.push(a.y)}
   if(Math.min(...xs)<-2||Math.max(...xs)>stageW+2||Math.min(...ys)<-2||Math.max(...ys)>stageH+2)out.push(c)
  }
 }finally{[t,g,hits,sequenceList]=keep}
 return out
}
function videoChecks(){
 let out=[],add=(text,at,c)=>out.push({text,at,c}),solo=P.tracks.filter(r=>r.solo),used=r=>P.clips.some(c=>c.track===r.id);
 if(P.clips.some(c=>laneKind(c)==='V'))for(let [a,b] of emptySpans())add((b>=end()-near()?'The picture ends before the sound: ':'Nothing on screen: ')+num(b-a,1)+' s from '+fmt(a),a);
 for(let c of cutTitles())add('A title runs outside the frame: “'+esc(c.text.split('\n')[0].slice(0,30))+'”',c.start+c.len/2,c);
 if(solo.length)add('Only '+solo.map(r=>r.name).join(', ')+(solo.length>1?' are':' is')+' heard and seen, because Solo is on',0);
 for(let r of P.tracks)if(r.mute&&used(r))add('Track '+r.name+' is switched off',Math.min(...P.clips.filter(c=>c.track===r.id).map(c=>c.start)));
 for(let b of P.clips)if(b.cut&&laneKind(b)==='V'){let a=cutPair(P,b),lack=a?Math.max(...cutShort(a,b)):0;if(lack>.3)add('A transition holds a still picture for '+num(lack,1)+' s, because the clip has no spare video',b.start,b)}
 return out
}
function showChecks(){
 let list=videoChecks();
 $('exportChecks').innerHTML=list.length?'<b>Look at these first</b> <small>You can still export.</small>'+list.slice(0,6).map(q=>'<div class=row><span class=grow dir=auto>'+q.text+'</span><button data-goto="'+q.at+'" data-clip="'+(q.c?.id||'')+'">Show</button></div>').join('')+(list.length>6?'<small>and '+(list.length-6)+' more</small>':''):'<small class=ok>✓ No gaps, cut titles or switched-off tracks.</small>'
}
const openExport=$('export').onclick;
$('export').onclick=async()=>{await openExport();if(!$('modal').open)return;$('exportScale').querySelector('[data-own]')?.remove();goal='';showChecks();choosePlace(PLACES.find(p=>p[2]===P.ratio)?.[0]||PLACES[0][0]);if(!PLACES.some(p=>p[2]===P.ratio)){goal='';showPlaces()}};
