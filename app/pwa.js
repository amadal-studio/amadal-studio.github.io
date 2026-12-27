'use strict';
// Install, offline status and updates. The service worker itself is sw.js in the site root.
let offlineReady=false,waiting=null,installEvent=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});
addEventListener('appinstalled',()=>{installEvent=null;$('install').hidden=true;say('Installed')});
$('install').onclick=async()=>{await installEvent?.prompt();installEvent=null;$('install').hidden=true};
// "Offline ready" is only shown after every file of this version was found in the cache.
async function checkOffline(){
 offlineReady=false;
 let worker=navigator.serviceWorker?.controller;
 if(worker)offlineReady=await new Promise(ok=>{let c=new MessageChannel();c.port1.onmessage=e=>ok(e.data===true);worker.postMessage('verify',[c.port2]);setTimeout(()=>ok(false),8000)});
 appInfo()
}
function appInfo(){
 $('appInfo').textContent='Version '+APP_VERSION+' · '+(offlineReady?'Offline ready':!navigator.serviceWorker||!isSecureContext||location.protocol==='file:'?'Offline install needs the website version':navigator.onLine?'Preparing for offline use…':'Not stored for offline use yet')+(navigator.onLine?'':' · You are offline. Editing and export work; only installing and updates need a connection.');
 $('projects').textContent=waiting?'Projects · update':offlineReady?'Projects ✓':'Projects';
 $('offline').textContent=offlineReady?'Offline ready':'';
 $('update').hidden=!waiting
}
addEventListener('online',appInfo);addEventListener('offline',appInfo);
// An update waits until the person asks for it, never during an export, and only after the project is saved.
$('update').onclick=async()=>{
 if(rendering)return say('Finish or cancel the export first');
 pause();endTitle(true);
 if(!await flush())return say('The project could not be saved, so the update was not started');
 navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
 waiting.postMessage('activate')
};
async function startOffline(){
 appInfo();
 if(!navigator.serviceWorker||location.protocol==='file:')return;
 try{
  let first=!navigator.serviceWorker.controller,reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
  let watch=()=>{if(reg.waiting&&navigator.serviceWorker.controller){waiting=reg.waiting;say('An update is ready • open Projects to install it');appInfo()}};
  reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',watch));watch();
  if(first)navigator.serviceWorker.addEventListener('controllerchange',checkOffline,{once:true});
  await navigator.serviceWorker.ready;await checkOffline();
  setInterval(()=>{if(navigator.onLine)reg.update().catch(()=>{})},3600000)
 }catch(e){console.warn('Offline mode is not available',e)}
}
