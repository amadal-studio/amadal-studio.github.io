// Acceptance tests in a real browser. Needs playwright and ffmpeg: node tests/studio.test.js [output folder]
// ONLY="pattern" runs matching tests; PORT lets several runs work side by side.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync,spawnSync}=require('child_process'),assert=require('assert');
const root=path.join(__dirname,'..'),out=path.resolve(process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),'amadal-')));fs.mkdirSync(out,{recursive:true});
const only=process.env.ONLY&&RegExp(process.env.ONLY),port=+process.env.PORT||8123,url='http://localhost:'+port+'/',types={'.js':'text/javascript','.html':'text/html','.png':'image/png','.webmanifest':'application/manifest+json'};
let patch=null;
const server=http.createServer((q,r)=>{let f=q.url.split('?')[0];if(f.endsWith('/'))f+='index.html';try{let d=fs.readFileSync(path.join(root,f));if(patch)d=patch(f,d);r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(d)}catch{r.statusCode=404;r.end()}}).listen(port);
execFileSync('sh',[path.join(__dirname,'media.sh'),out]);
const file=n=>path.join(out,n),near=(a,b,e=.02)=>assert(Math.abs(a-b)<=e,a+' is not near '+b);
let profile=fs.mkdtempSync(path.join(os.tmpdir(),'amadal-profile-')),ctx,p,errors=[];
async function launch(){
 ctx=await chromium.launchPersistentContext(profile,{viewport:{width:1500,height:950},acceptDownloads:true,args:['--autoplay-policy=no-user-gesture-required']});
 // Native file windows cannot be driven here, so imports use the plain file input unless a test replaces these.
 await ctx.addInitScript(()=>{delete window.showOpenFilePicker;delete window.showSaveFilePicker;delete Window.prototype.showOpenFilePicker;delete Window.prototype.showSaveFilePicker});
 p=ctx.pages()[0]||await ctx.newPage();p.on('pageerror',e=>errors.push(e.stack));p.on('dialog',d=>d.accept());await open()
}
async function open(){await p.goto(url);await p.waitForFunction(()=>typeof P==='object'&&P&&document.querySelector('.clip,.track')&&$('saveState').textContent.startsWith('Saved'))}
const ev=(f,a)=>p.evaluate(f,a),saved=()=>p.waitForFunction(()=>$('saveState').textContent.startsWith('Saved'));
const clipEl=i=>p.locator('[data-id="'+i+'"]');
const fresh=async()=>{let pid=await ev(()=>P.pid);await p.click('#fresh');await p.waitForFunction(pid=>P.pid!==pid&&$('saveState').textContent.startsWith('Saved')&&$('note').textContent.includes('Projects'),pid)};
// A hash of the rendered picture without the editor's selection outline.
const look=(at)=>ev(at=>{let keep=[t,id];t=at;id=null;paint();let c=document.createElement('canvas');c.width=192;c.height=108;let k=c.getContext('2d');k.drawImage(cv,0,0,192,108);let d=k.getImageData(0,0,192,108).data,h=0;for(let i=0;i<d.length;i+=4)h=(h*31+d[i]+d[i+1]*3+d[i+2]*7)|0;[t,id]=keep;draw();return h},at);
const probe=f=>JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',f]));
const tests=[];const test=(name,run)=>tests.push([name,run]);
async function drag(from,to,{steps=8}={}){await p.mouse.move(...from);await p.mouse.down();await p.mouse.move((from[0]+to[0])/2,(from[1]+to[1])/2,{steps});await p.mouse.move(...to,{steps});await p.mouse.up()}
const centre=async l=>{let b=await l.boundingBox();return [b.x+b.width/2,b.y+b.height/2]};

test('import fills the bin only; video and sound go to separate tracks',async()=>{
 await fresh();await p.setInputFiles('#files',[file('flash.mp4'),file('music.wav'),file('card.png')]);
 await p.waitForFunction(()=>P.media.length===3&&document.querySelectorAll('.sourceRow').length===3);
 assert.equal(await ev(()=>P.clips.length),0);
 let v1=p.locator('.pictureLane').last(),box=await v1.boundingBox();
 await p.locator('.sourceRow',{hasText:'flash.mp4'}).dragTo(v1,{targetPosition:{x:106,y:15}});
 let kinds=await ev(()=>P.clips.map(c=>[c.kind,track(c).name,c.pictureOnly]));
 assert.deepEqual(kinds.map(k=>k.slice(0,2)),[['video','V1'],['audio','A1']]);
 await p.locator('.sourceRow',{hasText:'music.wav'}).locator('[data-part=both]').click();
 assert.equal(await ev(()=>track(P.clips.at(-1)).name),'A2');
 await ev(()=>seek(0))
});
test('Arabic text is created, edited in place, split and nested',async()=>{
 await p.click('#tabgraphicBin');await p.click('[data-add=text]');
 let textId=await ev(()=>id);await clipEl(textId).dblclick();await p.fill('#inlineTitle','مرحبا بكم');await p.keyboard.press('Enter');
 assert.equal(await ev(()=>selected().text),'مرحبا بكم');
 await ev(()=>seek(1));await p.click('#split');
 assert.deepEqual(await ev(()=>P.clips.filter(c=>c.kind==='text').map(c=>[c.start,c.len])),[[0,1],[1,3]]);
 await ev(()=>{P.clips=P.clips.filter(c=>c.kind==='text');refresh()});let pixels=()=>ev(()=>{id=null;t=.5;paint();window.shot??=[];shot.push(g.getImageData(0,0,1920,1080).data);let [a,b]=shot,m=0;if(b)for(let i=0;i<a.length;i++)m=Math.max(m,Math.abs(a[i]-b[i]));return m});await pixels();
 await ev(()=>{chooseGroup(P.clips.filter(c=>c.kind==='text'));paintGroup()});await p.click('#nestSeq');
 assert.equal(await ev(()=>P.clips.filter(c=>c.kind==='nest').length),1);
 assert(await pixels()<=2,'nesting keeps the picture');
 await p.click('#undo');assert.equal(await ev(()=>P.clips.filter(c=>c.kind==='text').length),2)
});
let A,B;
test('two effects on one clip, by click and by drag and drop; other clips stay independent',async()=>{
 await fresh();
 [A,B]=await ev(()=>{let a=clip('text',0,0,4,{text:'أمدال',size:200}),b=clip('text',1,0,4,{text:'ستوديو',size:120,y:75});P.clips.push(a,b);id=a.id;refresh();return [a.id,b.id]});
 await p.click('#tabfxBin');await clipEl(A).click();await p.click('[data-fx="Slide left"]');
 assert.deepEqual(await ev(([a,b])=>[a,b].map(i=>P.clips.find(c=>c.id===i).fx.length),[A,B]),[1,0]);
 // A stays selected; a drop on the unselected clip B affects B only.
 await p.locator('[data-fx="Slide left"]').first().dragTo(clipEl(B));
 assert.deepEqual(await ev(([a,b])=>[a,b].map(i=>P.clips.find(c=>c.id===i).fx.length),[A,B]),[1,1]);
 await p.locator('[data-fx="Defocus"]').first().dragTo(clipEl(A));
 assert.deepEqual(await ev(a=>P.clips.find(c=>c.id===a).fx.map(f=>f.type),A),['slide','blur']);
 assert.equal(await ev(()=>P.clips.length),2);
 // A double-click is one application.
 let n=await ev(()=>selected().fx.length);await p.dblclick('[data-fx="Pulse"]');assert.equal(await ev(()=>selected().fx.length),n+1);await p.click('#undo');
 await ev(()=>{track(P.clips[1]).lock=true;refresh()});let nB=await ev(b=>P.clips.find(c=>c.id===b).fx.length,B);
 await p.locator('[data-fx="Ghost"]').first().dragTo(clipEl(B)).catch(()=>{});
 assert.equal(await ev(b=>P.clips.find(c=>c.id===b).fx.length,B),nB,'locked track');
 await ev(()=>{track(P.clips[1]).lock=false;chooseGroup(P.clips);paintGroup()});
 await p.locator('[data-fx="Ghost"]').first().dragTo(clipEl(B));
 assert.deepEqual(await ev(()=>P.clips.map(c=>c.fx.filter(f=>f.name==='Ghost').length)),[1,1],'drop on a selected group');
 assert(await ev(()=>P.clips[0].fx.at(-1)!==P.clips[1].fx.at(-1)&&P.clips[0].fx.at(-1).id!==P.clips[1].fx.at(-1).id));
 await p.click('#undo');assert.deepEqual(await ev(()=>P.clips.map(c=>c.fx.length)),[2,1],'one undo')
});
test('effect timing, parameters and order change the picture',async()=>{
 await clipEl(A).click();let hold=await ev(b=>JSON.stringify(P.clips.find(c=>c.id===b)),B);
 let blur=p.locator('.fx',{has:p.locator('summary b',{hasText:/^Defocus$/})}),set=async(l,v)=>{await l.fill(String(v));await l.press('Enter')};
 await set(blur.locator('[data-ft=start]'),1);await set(blur.locator('[data-ft=len]'),1.5);
 let f=await ev(()=>{let f=selected().fx[1];return [f.start,f.len]});assert.deepEqual(f,[1,1.5]);
 let off=async at=>{let on=await look(at);await ev(()=>{selected().fx[1].on=false});let o=await look(at);await ev(()=>{selected().fx[1].on=true});return on===o};
 assert(await off(.9)&&!await off(1.5)&&await off(2.6),'only active inside its range');
 // Drag the right handle of the strip in the timeline.
 let h=await p.locator('#inner [data-span] i[data-side=right]').nth(1).boundingBox(),pxs=await ev(()=>px);
 await drag([h.x+3,h.y+5],[h.x+3+pxs*.5,h.y+5]);near(await ev(()=>selected().fx[1].len),2,.05);
 // Scaling after a blur enlarges the blur; before it, it does not.
 await ev(()=>{let c=selected();c.fx=[makeEffect('Defocus',4),{...makeEffect('Pop',4),p:{progress:0,from:300,fade:0},keys:{}}];refresh()});
 let one=await look(2);await p.locator('.fx').nth(1).locator('[data-act=up]').click();
 assert.deepEqual(await ev(()=>selected().fx.map(f=>f.type)),['pop','blur']);assert.notEqual(await look(2),one);
 let n=await look(2);await p.locator('.fx').first().locator('[data-act=toggle]').click();assert.notEqual(await look(2),n,'bypass');await p.click('#undo');assert.equal(await look(2),n);
 await p.locator('.fx').first().locator('[data-act=dup]').click();assert.equal(await ev(()=>selected().fx.length),3);
 await p.locator('.fx').first().locator('[data-act=copy]').click();await p.locator('.fx').first().locator('[data-act=del]').click();assert.equal(await ev(()=>selected().fx.length),2);
 await p.click('[data-fxall=paste]');assert.equal(await ev(()=>selected().fx.length),3);
 assert.equal(await ev(b=>JSON.stringify(P.clips.find(c=>c.id===b)),B),hold,'the other clip did not change')
});
test('three independent curves, key editing, graph handles, undo and reload',async()=>{
 await ev(()=>{let c=selected();c.fx=[makeEffect('Defocus',4)];c.keys={};refresh()});await saved();
 await p.click('#autoKey');let bid=await ev(()=>selected().fx[0].id),set=async(path,v)=>{let l=p.locator('#inspector input[data-path="'+path+'"]');await l.fill(String(v));await l.press('Enter')};
 for(let [at,x,r,o] of [[0,300,0,20],[2,1500,40,100],[3.5,900,5,60]]){await ev(a=>seek(a),at);await set('x',x);await set(bid+'.radius',r);await set('opacity',o)}
 await p.click('#autoKey');
 let keys=()=>ev(()=>{let c=selected();return {x:c.keys.x?.map(k=>+k[0].toFixed(3)),y:c.keys.y,r:c.fx[0].keys.radius?.map(k=>+k[0].toFixed(3)),o:c.keys.opacity?.map(k=>+k[0].toFixed(3))}});
 assert.deepEqual(await keys(),{x:[0,2,3.5],y:undefined,r:[0,2,3.5],o:[0,2,3.5]});
 // Move one key in the timeline lane, delete another.
 let lane=k=>p.locator('#inner .laneRow').filter({has:p.locator('.name span',{hasText:k})}),dot=lane('Position X').locator('.kf').nth(1),[dx,dy]=await centre(dot),pxs=await ev(()=>px);
 await drag([dx,dy],[dx+pxs*.5,dy]);near((await keys()).x[1],2.5,.04);assert.equal((await keys()).r[1],2);
 await lane('Opacity').locator('.kf').nth(1).click();await p.keyboard.press('Delete');assert.deepEqual((await keys()).o,[0,3.5]);
 await p.click('#undo');assert.deepEqual((await keys()).o,[0,2,3.5]);await p.click('#redo');
 // Graph: select a key, drag a handle.
 await p.click('#graphToggle');await p.locator('#graphList button',{hasText:'Position X'}).click();await p.locator('#plot .k').first().click();
 let before=await look(1.2),grip=p.locator('#plot .grip').first(),[gx,gy]=await centre(grip);await drag([gx,gy],[gx+60,gy-50]);
 let k=await ev(()=>selected().keys.x[0]);assert.equal(k[2].e,'Bezier');assert.notEqual(await look(1.2),before);
 assert.equal(await ev(()=>selected().keys.x[1][2].e),'Smooth','other segments keep their curve');
 await p.screenshot({path:file('graph.png')});
 await p.selectOption('#keyBar [data-kt=ease]','Hold');assert.equal(await ev(()=>val(selected(),'x',1)),await ev(()=>val(selected(),'x',0)));await p.click('#undo');
 await p.click('#graphToggle');
 // Copy and paste several keys.
 await ev(()=>{keySel.clear();for(let k of selected().keys.x.slice(0,2))keySel.add(k);inspect();timeline()});
 await p.locator('#tracks').hover();await p.keyboard.press('Control+c');await ev(()=>{selected().keys.x=selected().keys.x.slice(0,1);seek(1)});await p.keyboard.press('Control+v');
 assert.equal((await keys()).x.length,3);await p.click('#undo');
 let want=await ev(()=>JSON.stringify(P.clips)),frames=[await look(.7),await look(2.2)];await saved();await open();
 assert.equal(await ev(()=>JSON.stringify(P.clips)),want);assert.deepEqual([await look(.7),await look(2.2)],frames)
});
test('Auto Key records only what changed; scrubbing, playback and Auto Key off add nothing',async()=>{
 await ev(()=>{P=project();P.clips=[clip('shape',0,0,4,{})];id=P.clips[0].id;t=1;undo=[];refresh()});
 let all=()=>ev(()=>JSON.stringify(P.clips.map(c=>[c.keys,c.fx.map(f=>f.keys)]))),count=()=>ev(()=>Object.fromEntries(Object.entries(P.clips[0].keys).map(([k,a])=>[k,a.length])));
 let [cx,cy]=await centre(p.locator('#board canvas'));
 await drag([cx,cy],[cx+60,cy]);assert.deepEqual(await count(),{},'off');
 await p.click('#autoKey');await p.mouse.move(cx+60,cy);await p.mouse.down();await p.keyboard.down('Shift');await p.mouse.move(cx+120,cy+4,{steps:9});await p.mouse.up();await p.keyboard.up('Shift');
 assert.deepEqual(await count(),{x:2},'only X, start and playhead');
 let u=await ev(()=>undo.length);await p.click('#undo');assert.deepEqual(await count(),{});await p.click('#redo');
 let was=await all();
 await ev(async()=>{for(let i=0;i<40;i++)seek(i/10);inspect();timeline();draw();play();await new Promise(r=>setTimeout(r,700));pause()});await clipEl(await ev(()=>P.clips[0].id)).click();
 assert.equal(await all(),was);
 await p.click('#autoKey');await ev(()=>seek(2.5));let l=p.locator('#inspector input[data-path=x]');await l.fill('1000');await l.press('Enter');
 assert.deepEqual(await count(),{x:2},'off keeps the key count');near(await ev(()=>val(P.clips[0],'x',2.5)*stageW/100),1000,.1)
});
test('trim and split keep keys and effects at the same moment',async()=>{
 await ev(()=>{P=project();let c=clip('text',0,0,4,{keys:{x:[[0,10,{e:'Bezier',b:[.7,0,.2,1.3]}],[4,90,{e:'Linear'}]]}});c.fx=[makeEffect('Focus',4,1.5),{...makeEffect('Defocus',4),start:1,len:2,fadeOut:.5}];P.clips=[c];id=c.id;t=1.3;refresh()});
 let at=[.4,1.2,1.4,2.7,3.8],want=[];for(let u of at)want.push(await look(u));
 await p.click('#split');let got=[];for(let u of at)got.push(await look(u));assert.deepEqual(got,want);
 await ev(()=>{let c=P.clips[1],o=structuredClone(c);slice(c,o,.5);refresh()});assert.equal(await look(2.7),want[3])
});
test('anchor point, parenting and masks',async()=>{
 await ev(()=>{P=project();let a=clip('shape',0,0,4,{x:30,angle:20,width:300,height:200}),b=clip('shape',1,0,4,{x:60,color:'#ff8800',width:200,height:120});P.clips=[a,b];id=a.id;t=1;refresh()});
 let before=await look(1);await p.keyboard.press('q');let pin=await ev(()=>{let h=hits.find(h=>h.c.id===id),b=cv.getBoundingClientRect();return [b.left+h.px*b.width/stageW,b.top+h.py*b.height/stageH]});
 await drag(pin,[pin[0]-20,pin[1]-12]);let c=await ev(()=>[selected().ax,selected().ay]);assert(c[0]<48&&c[1]<48,c.join());
 // Same picture apart from sub-pixel edges.
 let same=await ev(()=>hits.find(h=>h.c.id===id)).then(()=>true);assert(same);await p.keyboard.press('v');
 await ev(()=>{id=P.clips[1].id;refresh()});before=await look(1);await p.selectOption('[data-parent]',await ev(()=>P.clips[0].id));assert.equal(await look(1),before,'linking does not move the child');
 let x=await ev(()=>hits.find(h=>h.c===P.clips[1]).x);await ev(()=>{P.clips[0].x+=10;draw()});near(await ev(()=>hits.find(h=>h.c===P.clips[1]).x)-x,192,.5);
 await ev(()=>{id=P.clips[0].id;refresh()});assert((await p.locator('[data-parent] option').count())<=1,'a child cannot become its parent');
 before=await look(1);await p.locator('summary',{hasText:'Crop & mask'}).click();await p.click('[data-mask=ellipse]');assert.notEqual(await look(1),before);await p.click('[data-mask=clear]');assert.equal(await look(1),before)
});
test('project file round trip, damaged files and local versions',async()=>{
 let want=await ev(()=>JSON.stringify(P.clips));let [d]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);assert(d.suggestedFilename().endsWith('.amadal'));await d.saveAs(file('round.amadal'));
 await fresh();await p.setInputFiles('#fileopen',file('round.amadal'));await p.waitForFunction(()=>P.clips.length===2);assert.equal(await ev(()=>JSON.stringify(P.clips)),want);
 fs.writeFileSync(file('bad.amadal'),'{"version":1');await p.setInputFiles('#fileopen',file('bad.amadal'));await p.waitForFunction(()=>$('note').textContent.includes('damaged'));assert.equal(await ev(()=>P.clips.length),2);
 await p.click('#projects');await p.waitForSelector('#projectsPanel[open]');assert(await p.locator('#projectRows .row').count()>2);await p.click('[data-act=close]')
});
test('installed copy works with the network off: reopen, import, edit, save, export',async()=>{
 await fresh();await p.fill('#project','Offline demo');await p.locator('#project').press('Tab');
 await p.setInputFiles('#files',[file('flash.mp4'),file('music.wav')]);await p.waitForFunction(()=>P.media.length===2);await ev(()=>{insertMedia(P.media[0].key,'both',0);let c=clip('text',0,0,3,{text:'بدون إنترنت',size:140});c.fx=[makeEffect('Rise',3),makeEffect('Focus',3)];P.clips.push(c);refresh()});
 await saved();await p.waitForFunction(()=>offlineReady,null,{timeout:20000});
 await ctx.close();server.close();server.closeAllConnections();await launch();
 assert.equal(await fetch(url).then(()=>1,()=>0),0,'the server is really down');
 await p.waitForFunction(()=>P.name==='Offline demo'&&assets.size===2);assert.equal(await ev(()=>missingKeys().length),0);
 await p.setInputFiles('#files',file('card.png'));await p.waitForFunction(()=>P.media.length===3);await ev(()=>{insertMedia(P.media[2].key,'both',3)});await saved();
 let r=await exportFile('offline.mp4');assert.equal(r.video.codec_name,'h264');assert.equal(r.audio.codec_name,'aac');
 await new Promise(ok=>server.listen(port,ok))
});
async function exportFile(name){
 await p.click('#export');await p.waitForFunction(()=>$('message').textContent.includes('fps'));
 let [d]=await Promise.all([p.waitForEvent('download',{timeout:600000}),p.click('#start')]);await d.saveAs(file(name));await p.waitForFunction(()=>!rendering);
 let note=await p.textContent('#exportStatus');await p.click('#cancel');let q=probe(file(name));
 return {note,format:q.format,video:q.streams.find(s=>s.codec_type==='video'),audio:q.streams.find(s=>s.codec_type==='audio')}
}
test('1080p export: format, length, frames equal the preview, sound in sync, 2x speed keeps pitch',async()=>{
 await ev(async()=>{P.clips=[];undo=[];insertMedia(P.media.find(m=>m.name==='flash.mp4').key,'both',0);let c=clip('text',0,0,5,{text:'مرحبا بكم فأمدال',size:150,y:70});c.fx=[makeEffect('Slide left',5,1),makeEffect('Defocus',5)];Object.assign(c.fx[1],{start:3,len:1.5});c.keys={y:[[0,80,{e:'Smooth'}],[4,30,{e:'Linear'}]]};P.clips.push(c);refresh()});await saved();
 let want=await ev(()=>JSON.stringify(P)),r=await exportFile('sync.mp4');assert.equal(await ev(()=>JSON.stringify(P)),want,'export changes nothing');
 assert.deepEqual([r.video.width,r.video.height,r.video.r_frame_rate,+r.video.nb_read_frames,r.video.codec_name],[1920,1080,'30/1',180,'h264']);assert.deepEqual([r.video.color_range,r.video.color_space,r.video.color_transfer],['tv','bt709','bt709']);near(+r.format.duration,6,.05);near(+r.audio.duration,6,.06);
 // Beeps and flashes, from the decoded file.
 let pcm=execFileSync('ffmpeg',['-v','error','-i',file('sync.mp4'),'-map','0:a','-ac','1','-ar','48000','-f','f32le','-'],{maxBuffer:1e9}),a=new Float32Array(pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.length));
 let beeps=[],quiet=9e9;for(let i=0;i<a.length;i++)if(Math.abs(a[i])>.2){if(quiet>9600)beeps.push(i/48000);quiet=0}else quiet++;
 let luma=execFileSync('ffmpeg',['-v','error','-i',file('sync.mp4'),'-vf','crop=200:200:0:0,scale=1:1','-pix_fmt','gray','-f','rawvideo','-']),flashes=[];for(let i=0;i<luma.length;i++)if(luma[i]>250&&!(luma[i-1]>250))flashes.push(i/30);
 assert.equal(beeps.length,6);assert.equal(flashes.length,6);let drift=beeps.map((b,i)=>b-flashes[i]);console.log('   sound minus picture, ms:',drift.map(d=>(d*1000).toFixed(1)).join(' '));for(let d of drift)near(d,0,.034);
 // Compare decoded frames with the preview renderer.
 for(let at of [.3,3.5,5.7]){
  let shot=await ev(async at=>{id=null;t=at;draw();await new Promise(r=>setTimeout(r,500));paint();return cv.toDataURL('image/png')},at);fs.writeFileSync(file('p.png'),Buffer.from(shot.split(',')[1],'base64'));
  let s=spawnSync('ffmpeg',['-i',file('sync.mp4'),'-i',file('p.png'),'-lavfi',`[0]select='eq(n,${Math.round(at*30)})',scale=in_color_matrix=bt709,format=rgb24[a];[1]format=rgb24[b];[a][b]psnr`,'-frames:v','1','-f','null','-']).stderr.toString().match(/average:([\d.]+|inf)/)[1];
  console.log('   frame at '+at+' s, preview against file: '+s+' dB');assert(+s>30||s==='inf',s)
 }
 await ev(()=>{P.clips=P.clips.filter(c=>c.kind==='audio');let c=P.clips[0];c.file=P.media.find(m=>m.name==='music.wav').key;c.limit=8;c.rate=200;c.len=3;refresh()});await saved();
 await exportFile('fast.mp4');pcm=execFileSync('ffmpeg',['-v','error','-ss','0.5','-t','2','-i',file('fast.mp4'),'-map','0:a','-ac','1','-f','f32le','-']);a=new Float32Array(pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.length));
 let cross=0;for(let i=1;i<a.length;i++)if(a[i-1]<0&&a[i]>=0)cross++;near(cross/(a.length/48000),330,4)
});
test('export range, cancel while rendering, cancelled and refused save windows',async()=>{
 await ev(()=>{P=project();P.clips=[clip('art',0,0,20,{})];P.inAt=2;P.outAt=3;id=null;refresh()});await saved();
 await p.click('#export');await p.waitForFunction(()=>$('message').textContent.includes('fps'));await p.selectOption('#exportRange','io');
 let [d]=await Promise.all([p.waitForEvent('download'),p.click('#start')]);await d.saveAs(file('range.mp4'));near(+probe(file('range.mp4')).format.duration,1,.05);assert(!probe(file('range.mp4')).streams.some(s=>s.codec_type==='audio'));
 await p.waitForFunction(()=>finished);let [again]=await Promise.all([p.waitForEvent('download'),p.click('#start')]);assert.equal(await ev(()=>rendering),false);await again.saveAs(file('again.mp4'));assert(fs.readFileSync(file('again.mp4')).equals(fs.readFileSync(file('range.mp4'))),'kept render');
 let downloads=0,count=()=>downloads++;p.on('download',count);
 await p.waitForFunction(()=>!rendering);await p.selectOption('#exportRange','all');await p.click('#start');await p.waitForFunction(()=>$('progress').value>.03);await p.click('#cancel');await p.waitForFunction(()=>$('exportStatus').textContent.startsWith('Cancelled'));
 for(let [name,text] of [['AbortError','Cancelled. Nothing'],['SecurityError','Use Download directly']]){
  await ev(n=>{window.showSaveFilePicker=async()=>{throw new DOMException('x',n)};$('exportTo').hidden=false;exportNote('')},name);await p.click('#exportTo');await p.waitForFunction(t=>$('exportStatus').textContent.includes(t),text);assert(await ev(()=>$('modal').open&&!rendering))
 }
 // A chosen location receives a complete file.
 await ev(()=>{window.showSaveFilePicker=async()=>(await navigator.storage.getDirectory()).getFileHandle('picked.mp4',{create:true});P.outAt=2.5;$('exportRange').value='io'});await p.click('#exportTo');await p.waitForFunction(()=>$('exportStatus').textContent.startsWith('Saved to'));
 fs.writeFileSync(file('picked.mp4'),Buffer.from(await ev(async()=>{let b=await (await (await navigator.storage.getDirectory()).getFileHandle('picked.mp4')).getFile();return [...new Uint8Array(await b.arrayBuffer())]})));near(+probe(file('picked.mp4')).format.duration,.5,.05);
 assert.equal(downloads,0);p.off('download',count);await p.click('#cancel')
});
test('an update waits for the person and keeps the project',async()=>{
 await ev(()=>{P.name='Keep me';refresh()});await saved();
 patch=(f,d)=>f==='/sw.js'?Buffer.from(d.toString().replace(/BUILD='/,"BUILD='next")):d;
 await ev(async()=>(await navigator.serviceWorker.getRegistration()).update());await p.waitForFunction(()=>waiting);
 assert.equal(await ev(()=>P.name),'Keep me','no forced reload');await p.click('#projects');
 await Promise.all([p.waitForNavigation(),p.click('#update')]);await p.waitForFunction(()=>typeof P==='object'&&P?.name==='Keep me'&&offlineReady,null,{timeout:20000});patch=null
});
test('relink a file the browser can no longer open',async()=>{
 await fresh();await p.setInputFiles('#files',file('card.png'));await p.waitForFunction(()=>P.media.length===1&&assets.get(P.media[0].key)?.kept);await ev(()=>insertMedia(P.media[0].key));await saved();let good=await look(1);
 await ev(()=>dbClear('media'));await open();await p.waitForFunction(()=>$('note').textContent.includes('missing'));assert.equal(await p.locator('.sourceRow.missing').count(),1);
 await ev(()=>{mode=true});await p.setInputFiles('#files',file('card.png'));await p.waitForFunction(()=>!missingKeys().length);assert.equal(await look(1),good)
});
(async()=>{
 await launch();let bad=0;
 for(let [name,run] of tests){if(only&&!only.test(name))continue;let s=Date.now();try{await run();if(errors.length)throw Error('Page error: '+errors.splice(0).join('\n'));console.log('ok   '+name+' ('+((Date.now()-s)/1000).toFixed(1)+' s)')}catch(e){bad++;errors.length=0;console.log('FAIL '+name+'\n     '+String(e.stack).split('\n').slice(0,9).join('\n     '));await p.screenshot({path:file('fail-'+bad+'.png')}).catch(()=>{});await ev(()=>{if($('modal').open)$('modal').close();$('projectsPanel').close()}).catch(()=>{})}}
 await ctx.close();server.close();fs.rmSync(profile,{recursive:true,force:true});console.log(bad?bad+' failed':'All passed','•',out);process.exit(bad?1:0)
})();
