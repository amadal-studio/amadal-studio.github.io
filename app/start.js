'use strict';
// The start of a video: choose a shape, choose files, and get them on the timeline in order.
const SHAPES_OF_VIDEO=[['port',1080,1920,'9:16','TikTok, Reels, Shorts'],['land',1920,1080,'16:9','YouTube'],['four',1080,1350,'4:5','Instagram post'],['sq',1080,1080,'1:1','Square']];
const startBox=document.createElement('dialog');startBox.id='startBox';document.body.append(startBox);
let startShape='port';try{let k=localStorage.getItem('amadal-shape');if(SHAPES_OF_VIDEO.some(s=>s[0]===k))startShape=k}catch{}
function openStart(first=false){
 if(rendering)return;pause();endTitle(true);
 startBox.innerHTML='<div class=row><h3 class=grow>New video</h3>'+(first?'':'<button data-start=close>Cancel</button>')+'</div><div class=tiles role=group aria-label="Shape of the video">'+SHAPES_OF_VIDEO.map(([k,w,h,name,use])=>'<button data-shape='+k+'><i style="width:'+Math.round(w/1920*62)+'px;height:'+Math.round(h/1920*62)+'px"></i><b>'+name+'</b><small>'+use+'</small></button>').join('')+'</div>'+
 '<button class="blue big" data-start=files>＋ Choose videos, pictures and sound</button><div class=row><button data-start=empty>Start empty</button><button data-start=demo>Open the demo</button><span class=grow></span>'+(first?'':'<small>Your current project stays under Projects.</small>')+'</div>';
 markShape();startBox.showModal()
}
function markShape(){for(let b of startBox.querySelectorAll('[data-shape]')){let on=b.dataset.shape===startShape;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}}
function shapedProject(){
 let [k,w,h]=SHAPES_OF_VIDEO.find(s=>s[0]===startShape),p=project(),d=seqDefault();
 try{localStorage.setItem('amadal-shape',k)}catch{}
 return Object.assign(p,{w,h,ratio:k,fps:d.fps})
}
startBox.onclick=async e=>{
 let d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.shape){startShape=d.shape;return markShape()}
 if(d.start==='close')return startBox.close();
 if(d.start==='empty'){startBox.close();return blank(shapedProject())}
 if(d.start==='demo'){startBox.close();return $('demo').click()}
 if(d.start==='files')pickMedia(false,beginVideo)
};
async function beginVideo(files,handles=[]){
 if(!files.length)return;
 startBox.close();if(!await openProject(shapedProject()))return;
 let page=P;await ingest(files,false,handles);if(P!==page)return;
 layOut(P.media.map(m=>m.key),false)
}
// Pictures and videos go end to end after what is already there; music starts with the first of them.
function layOut(keys,undoable=true){
 let list=keys.map(k=>assets.get(k)).filter(Boolean),shots=list.filter(a=>a.kind!=='audio'),sounds=list.filter(a=>a.kind==='audio');if(!list.length)return;
 pause();if(undoable)remember();
 let rows=P.tracks.filter(r=>r.type==='V'&&!r.lock&&!r.mute),lane=rows.at(-1)||newTrack(),tail=r=>Math.max(0,...P.clips.filter(c=>c.track===r.id).map(c=>c.start+c.len));
 let begin=round(tail(lane)),at=begin,added=[];
 for(let a of shots){
  let len=a.kind==='video'?Math.max(tick(),Math.floor(a.len*fps()+1e-3)/fps()):a.len,c=clip(a.kind,0,at,len,{file:a.key,label:a.name,limit:a.kind==='image'?null:a.len,track:lane.id,pictureOnly:a.kind==='video'});
  P.clips.push(c);added.push(c);if(a.kind==='video'&&a.sound!==false)splitSound(c);at=round(at+len)
 }
 for(let a of sounds){
  let len=shots.length?Math.min(a.len,at-begin):a.len;
  let c=clip('audio',0,begin,len,{file:a.key,label:a.name,limit:a.len,track:availableLane(begin,len,null,'A').id});c.pair=null;P.clips.push(c);added.push(c)
 }
 marked.clear();id=added[0].id;t=begin;refresh();fitSequence();
 say(added.length+(added.length>1?' files':' file')+' on the timeline'+(shots.length>1?' • ＋ between two clips adds a transition':''))
}
$('layAll').onclick=()=>{
 let used=new Set(P.clips.map(c=>c.file)),fresh=P.media.map(m=>m.key).filter(k=>assets.has(k)&&!used.has(k));
 if(!fresh.length)return say('Every file is on the timeline already');layOut(fresh)
};
