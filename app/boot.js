'use strict';
// Runs last, when every part of the editor is loaded.
try{let q=localStorage.getItem('amadal-quality');if(['1','0.5','0.25'].includes(q)){quality=+q;$('quality').value=q}}catch{}
$('quality').onchange=e=>{quality=+e.target.value;try{localStorage.setItem('amadal-quality',e.target.value)}catch{}setStage();draw()};
(async()=>{
 librarySearch();
 await firstProject();
 id=P.clips[0]?.id;layoutPanels();refresh();setSpace(space,true);renderBin();$('toolv').className='on';
 document.body.inert=false;loadLibrary();
 await restoreMedia();for(let a of assets.values())findProxy(a);
 // Ask once per start for storage that is not cleared automatically. A refusal changes nothing else.
 navigator.storage?.persist?.().catch(()=>{});
 startOffline();if(firstVisit)openStart(true)
})();
