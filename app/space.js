'use strict';
// Two arrangements of the same panels, their sizes, and the Source Monitor. Nothing here is part of the project.
const SPACES={edit:{label:'Editing',tab:'projectBin'},motion:{label:'Motion',tab:'graphicBin',graph:true}};
let space='edit',layouts={edit:{},motion:{}};
try{let q=JSON.parse(localStorage.getItem('amadal-space'));if(SPACES[q?.space])space=q.space;for(let k in SPACES)if(q?.layouts?.[k])layouts[k]=q.layouts[k]}catch{}
const keepSpace=()=>{try{localStorage.setItem('amadal-space',JSON.stringify({space,layouts}))}catch{}};
const mainBox=document.querySelector('main');
function layoutPanels(){
 let l=layouts[space],base=space==='motion'?{l:236,r:380,b:Math.round(innerHeight*.4)}:{l:clamp(innerWidth*.21,250,340),r:clamp(innerWidth*.29,330,520),b:Math.max(innerHeight*.36,Math.min(250,innerHeight*.45))};
 let w=mainBox.clientWidth,h=mainBox.clientHeight,L=clamp(l.l??base.l,150,w*.45),R=clamp(l.r??base.r,300,w*.5);if(L+R>w-190)L=Math.max(150,w-190-R);
 let B=clamp(l.b??base.b,170,h-170);
 mainBox.style.gridTemplateColumns=L+'px minmax(0,1fr) '+R+'px';mainBox.style.gridTemplateRows='minmax(0,1fr) '+B+'px';
 $('sizeL').style.cssText='left:'+(L-1)+'px;bottom:'+(B+4)+'px';$('sizeR').style.cssText='right:'+(R-1)+'px;bottom:'+(B+4)+'px';$('sizeB').style.cssText='bottom:'+(B-1)+'px'
}
function setSpace(k,first=false){
 if(!first){layouts[space].tab=['projectBin','fxBin','graphicBin'].find(n=>!$(n).hidden);layouts[space].graph=graphOpen}
 space=k;document.body.dataset.space=k;for(let b of $('spaces').querySelectorAll('[data-space]'))b.className=b.dataset.space===k?'on':'';
 layoutPanels();let l=layouts[k];showLibrary(l.tab||SPACES[k].tab);
 let c=selected();if(k==='motion'&&c)openTracks.add(c.track);
 openGraph(l.graph??!!SPACES[k].graph?undefined:null);keepSpace();draw()
}
$('spaces').onclick=e=>{
 let b=e.target.closest('button'),d=b?.dataset;if(d?.space&&d.space!==space)setSpace(d.space);
 if(d?.reset){layouts[space]={};let k=space;setSpace(k,true);say(SPACES[k].label+' workspace reset')}
};
for(let [n,k] of [['sizeL','l'],['sizeR','r'],['sizeB','b']]){
 let el=$(n);
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);el.from=[e.clientX,e.clientY,k==='l'?$('library').offsetWidth:k==='r'?$('inspector').offsetWidth:$('bottom').offsetHeight]};
 el.onpointermove=e=>{if(!el.from)return;let [x,y,v]=el.from;layouts[space][k]=Math.round(v+(k==='l'?e.clientX-x:k==='r'?x-e.clientX:y-e.clientY));layoutPanels()};
 el.onpointerup=el.onpointercancel=()=>{if(!el.from)return;el.from=null;keepSpace();timeline();inspect();draw()};
 el.ondblclick=()=>{delete layouts[space][k];layoutPanels();keepSpace();timeline();inspect();draw()}
}
addEventListener('resize',layoutPanels);

/* ---------- Source Monitor ---------- */
const src={key:null,el:null,t:0,focus:false};
const srcItem=()=>P.media.find(m=>m.key===src.key),srcSpan=(m=srcItem())=>{let a=assets.get(m.key),l=clamp(m.in??0,0,a.len),r=clamp(m.out??a.len,0,a.len);return r>l?[l,r]:[0,a.len]};
function openSource(key){
 let a=assets.get(key);if(!a)return say('Relink this file first');if(a.kind==='image')return say('Images have no time to trim • drag them to the timeline');
 pause();closeSource(true);src.key=key;src.focus=true;
 let v=src.el=document.createElement(a.kind);v.src=a.kind==='video'&&a.proxy||a.url;v.preload='auto';v.playsInline=true;
 v.ontimeupdate=v.onseeked=v.onloadeddata=()=>sourcePaint();v.onended=v.onpause=v.onplay=()=>sourcePaint();
 $('sourceScreen').replaceChildren(v,...(a.kind==='audio'?[Object.assign(document.createElement('canvas'),{id:'sourceWave',width:900,height:220})]:[]));
 $('source').hidden=false;$('sourceName').textContent=a.name;
 for(let b of $('source').querySelectorAll('[data-take]')){let part=b.dataset.take;b.hidden=part==='video'&&a.kind==='audio'||part==='both'&&(a.kind==='audio'||a.sound===false)||part==='audio'&&a.sound===false}
 layoutPanels();draw();sourceSeek(srcItem().in??0);if(a.kind==='audio')sourceWave(a)
}
function closeSource(quiet){if(src.el){src.el.pause();src.el.removeAttribute('src');src.el.load()}src.el=src.key=null;src.focus=false;$('source').hidden=true;if(!quiet)draw()}
function sourceSeek(u){let a=assets.get(src.key);if(!a)return;src.t=clamp(round(u),0,a.len);src.el.pause();src.el.currentTime=Math.min(src.t+.001,a.len);sourcePaint()}
function sourcePaint(){
 let a=assets.get(src.key),m=a&&srcItem();if(!m)return;let v=src.el;if(!v.paused)src.t=v.currentTime;let [l,r]=srcSpan(m),at=x=>100*x/a.len+'%';
 if(!v.paused&&m.out!=null&&v.currentTime>=r){v.pause();src.t=r}
 $('sourceHead').style.left=at(src.t);$('sourceBand').style.left=at(l);$('sourceBand').style.width=at(r-l);
 if(document.activeElement!==$('sourceTime'))$('sourceTime').value=stamp(src.t);$('sourceLen').textContent='/ '+stamp(a.len)+(m.in!=null||m.out!=null?'  ·  selected '+stamp(r-l):'');
 $('sourcePlay').textContent=v.paused?'▶':'Ⅱ';if(!v.paused)requestAnimationFrame(sourcePaint)
}
async function sourceWave(a){
 for(let i=0;!a.strip&&i<60;i++){wantStrip(a);await new Promise(r=>setTimeout(r,150))}
 let c=$('sourceWave'),p=a.strip?.peaks;if(!c||!p||src.key!==a.key)return;let q=c.getContext('2d');q.fillStyle='#8ff0d8';
 for(let x=0;x<900;x++){let i=Math.floor(x/900*a.len*PEAKS),j=Math.max(i+1,Math.floor((x+1)/900*a.len*PEAKS)),m=0;for(let k=i;k<j;k++)m=Math.max(m,p[k]||0);let h=Math.max(1,m/255*210);q.fillRect(x,110-h/2,1,h)}
}
// In and Out stay with the file in the project, so the choice survives a restart.
function sourceMark(k){
 let m=srcItem(),a=assets.get(src.key);if(!m)return;
 if(k==='clear'){delete m.in;delete m.out}else{let u=round(src.t);m[k]=k==='out'?Math.min(u||tick(),a.len):Math.min(u,a.len-tick());if(k==='in'&&m.out!=null&&m.out<=m.in)delete m.out;if(k==='out'&&m.in!=null&&m.in>=m.out)delete m.in}
 persist();sourcePaint()
}
function sourcePlay(){let v=src.el;if(!v)return;pause();if(!v.paused)return v.pause();let [l,r]=srcSpan();if(src.t>=r-.02)v.currentTime=l;v.play().catch(()=>say('Cannot play this file'))}
function sourceTake(part,at=t,lane){let [l,r]=srcSpan();insertMedia(src.key,part,at,lane,[l,r])}
$('source').addEventListener('pointerdown',()=>src.focus=true);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#source'))src.focus=false},true);
$('sourceBar').onpointerdown=e=>{e.preventDefault();$('sourceBar').setPointerCapture(e.pointerId);let b=$('sourceBar').getBoundingClientRect(),a=assets.get(src.key),go=e=>sourceSeek((e.clientX-b.left)/b.width*a.len);go(e);$('sourceBar').onpointermove=go;$('sourceBar').onpointerup=$('sourceBar').onpointercancel=()=>$('sourceBar').onpointermove=null};
$('source').onclick=e=>{
 let b=e.target.closest('button'),d=b?.dataset;if(!d)return;
 if(d.src==='close')closeSource();if(d.src==='play')sourcePlay();if(['in','out','clear'].includes(d.src))sourceMark(d.src);
 if(d.src==='back')sourceSeek(src.t-tick());if(d.src==='next')sourceSeek(src.t+tick());if(d.take)sourceTake(d.take)
};
$('source').ondragstart=e=>{let part=e.target.dataset?.take;if(!part)return;e.dataTransfer.setData('application/x-amadal-media',src.key);e.dataTransfer.setData('application/x-amadal-span',JSON.stringify({part,span:srcSpan()}));e.dataTransfer.effectAllowed='copy'};
timeField($('sourceTime'),sourceSeek);
// Shortcuts go to the Source Monitor while it was the last panel used.
function sourceKey(key){
 if(!src.focus||!src.key)return false;
 let f={' ':sourcePlay,i:()=>sourceMark('in'),o:()=>sourceMark('out'),arrowleft:()=>sourceSeek(src.t-tick()),arrowright:()=>sourceSeek(src.t+tick()),home:()=>sourceSeek(0),end:()=>sourceSeek(1e9),escape:()=>closeSource()}[key];
 if(!f)return false;f();return true
}
