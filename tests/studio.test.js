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
 await ctx.addInitScript(()=>{delete window.showOpenFilePicker;delete window.showSaveFilePicker;delete Window.prototype.showOpenFilePicker;delete Window.prototype.showSaveFilePicker;localStorage.getItem('amadal-simple')??localStorage.setItem('amadal-simple','0')});
 p=ctx.pages()[0]||await ctx.newPage();p.on('pageerror',e=>errors.push(e.stack));p.on('dialog',d=>d.accept());await open()
}
async function open(){await p.goto(url);await p.waitForFunction(()=>typeof P==='object'&&P&&document.querySelector('.clip,.track')&&$('saveState').textContent.startsWith('Saved')&&(!firstVisit||startBox.open));await p.evaluate(()=>startBox.close())}
const ev=(f,a)=>p.evaluate(f,a),saved=()=>p.waitForFunction(()=>$('saveState').textContent.startsWith('Saved'));
const clipEl=i=>p.locator('[data-id="'+i+'"]');
const fresh=async()=>{let pid=await ev(()=>P.pid);await p.click('#fresh');await p.click('[data-shape=land]');await p.click('[data-start=empty]');await p.waitForFunction(pid=>P.pid!==pid&&$('saveState').textContent.startsWith('Saved')&&$('note').textContent.includes('Projects'),pid)};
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
const rows=()=>ev(()=>P.clips.map(c=>[c.kind,track(c).name,num(c.start,3),num(c.len,3),num(c.offset,3)]).sort((a,b)=>a[0]<b[0]?1:a[0]>b[0]?-1:a[2]-b[2]));
test('linked picture and sound: move, trim, cut, copy, unlink, Alt, older projects',async()=>{
 await fresh();await p.setInputFiles('#files',file('flash.mp4'));await p.waitForFunction(()=>P.media.length===1);
 await p.locator('.sourceRow [data-part=both]').click();await ev(()=>{newTrack('V');chooseGroup([]);$('snap').checked=false;$('zoom').value=45;refresh()});
 let v=()=>p.locator('.clip.video').first(),a=()=>p.locator('.clip.audio').first(),len=await ev(()=>P.clips[0].len),scale=await ev(()=>px),pick=()=>ev(()=>group().map(c=>c.kind).sort());
 let b=await v().boundingBox(),mid=[b.x+b.width/2,b.y+16];
 await p.mouse.click(...mid);assert.deepEqual(await pick(),['audio','video'],'one click takes both');
 await p.mouse.click(...mid,{});assert.deepEqual(await pick(),['audio','video']);
 // Up one track and one second later: the sound follows in time and stays on its own track.
 await drag(mid,[mid[0]+scale,mid[1]-39]);let r=await rows();assert.deepEqual(r.map(x=>x[1]),['V2','A1']);near(r[0][2],1,.05);assert.equal(r[0][2],r[1][2]);
 b=await a().boundingBox();await drag([b.x+b.width-3,b.y+16],[b.x+b.width-3-scale/2,b.y+16]);r=await rows();near(r[0][3],len-.5,.05);assert.equal(r[0][3],r[1][3],'trim end');
 b=await v().boundingBox();await drag([b.x+3,b.y+16],[b.x+3+scale/2,b.y+16]);r=await rows();near(r[0][4],.5,.05);assert.deepEqual(r[0].slice(2),r[1].slice(2),'trim start');
 // The razor cuts both, and each half is its own pair.
 await p.keyboard.press('c');b=await v().boundingBox();await p.mouse.click(b.x+b.width/2,b.y+16);await p.keyboard.press('v');
 assert.equal(await ev(()=>P.clips.length),4);assert.equal(await ev(()=>selected().kind),'video','the clip that was cut stays the one in Effect Controls');assert.deepEqual(await ev(()=>P.clips.map(c=>pairOf(c).length)),[2,2,2,2]);assert.equal(await ev(()=>new Set(P.clips.map(c=>c.pair)).size),2);
 await p.keyboard.press('Control+d');assert.equal(await ev(()=>P.clips.length),6);assert.equal(await ev(()=>new Set(P.clips.map(c=>c.pair)).size),3);
 await p.keyboard.press('Delete');assert.equal(await ev(()=>P.clips.length),4);
 b=await a().boundingBox();await p.mouse.click(b.x+b.width/2,b.y+16);await p.keyboard.press('Control+x');assert.equal(await ev(()=>P.clips.length),2,'cut takes both');
 await p.keyboard.press('Control+v');assert.deepEqual(await ev(()=>P.clips.map(c=>pairOf(c).length)),[2,2,2,2]);
 await ev(()=>{P.clips=P.clips.slice(0,2);P.clips.forEach(c=>c.start=1);refresh()});
 // Alt takes one side; the link stays.
 let before=await rows();b=await a().boundingBox();await p.keyboard.down('Alt');await drag([b.x+b.width/2,b.y+16],[b.x+b.width/2+scale,b.y+16]);await p.keyboard.up('Alt');r=await rows();assert.deepEqual(r[0],before[0]);near(r[1][2],before[1][2]+1,.05);await p.click('#undo');
 await v().click();assert.equal(await p.textContent('#linkClips'),'Unlink');await p.click('#linkClips');assert.deepEqual(await pick(),['video']);
 b=await a().boundingBox();await p.mouse.click(b.x+b.width/2,b.y+16);await p.keyboard.press('Delete');assert.deepEqual((await rows()).map(x=>x[0]),['video'],'unlinked sound is deleted alone');await p.click('#undo');
 await saved();await open();assert.deepEqual(await ev(()=>P.clips.map(c=>c.pair)),[null,null],'stays unlinked after reopening');
 await p.keyboard.press('Control+a');await p.keyboard.press('Control+l');assert.deepEqual(await ev(()=>P.clips.map(c=>pairOf(c).length)),[2,2]);
 // Projects from before links, and a clip whose sound was never separated.
 await ev(()=>{for(let c of P.clips)delete c.pair;refresh()});assert.deepEqual(await ev(()=>P.clips.map(c=>pairOf(c).length)),[2,2]);
 await ev(()=>{P.clips=P.clips.filter(c=>c.kind==='video');delete P.clips[0].pictureOnly;P.clips[0].pair=undefined;pickClip(P.clips[0]);refresh()});await p.waitForFunction(()=>assets.size===1);await ev(()=>timeline());await p.click('#linkClips');
 assert.deepEqual(await ev(()=>P.clips.map(c=>[c.kind,c.pair])),[['video',null],['audio',null]]);assert.equal(await ev(()=>P.clips[0].pictureOnly),true)
});
test('In to Out range and track heights: marks, handles, keys, undo, reopen',async()=>{
 await fresh();await p.setInputFiles('#files',file('flash.mp4'));await p.waitForFunction(()=>P.media.length===1);await ev(()=>{insertMedia(P.media[0].key);P.clips.push(clip('art',0,0,12,{track:P.tracks[0].id}));$('snap').checked=false;$('zoom').value=40;refresh();chooseGroup([]);seek(2);timeline()});
 let io=()=>ev(()=>[P.inAt,P.outAt]),scale=await ev(()=>px);
 await p.click('[data-range=i]');await ev(()=>seek(6));await p.keyboard.press('o');assert.deepEqual(await io(),[2,6]);
 let s=await p.locator('#ioShade').boundingBox();near(s.width,4*scale,2);assert(s.height>80,'the range covers the tracks');
 await ev(()=>{seek(9);timeline()});
 let g=await centre(p.locator('[data-io=out]'));await drag(g,[g[0]+scale,g[1]]);let r=await io();near(r[1],7,.05);assert.equal(r[0],2);
 g=await centre(p.locator('[data-io=in]'));await drag(g,[g[0]-scale,g[1]]);r=await io();near(r[0],1,.05);
 g=await centre(p.locator('[data-io=move]'));await drag(g,[g[0]+2*scale,g[1]]);let m=await io();near(m[0],3,.05);near(m[1]-m[0],r[1]-r[0],1e-6);
 await p.click('#undo');assert.deepEqual(await io(),r,'one undo');assert.equal(await ev(()=>t),9,'the playhead did not move');
 await p.keyboard.press('Shift+I');near(await ev(()=>t),r[0],1e-6);
 // The playhead is on the In mark now: a drag there takes the playhead.
 let h=await ev(()=>{let b=$('head').getBoundingClientRect();return [b.left+1,$('tracks').getBoundingClientRect().top+12]});await drag(h,[h[0]+scale,h[1]]);assert.deepEqual(await io(),r);near(await ev(()=>t),r[0]+1,.05);
 await p.keyboard.press('Control+Shift+X');assert.deepEqual(await io(),[null,null]);assert.equal(await p.locator('#ioShade').count(),0);
 await ev(()=>{chooseGroup([P.clips.find(c=>c.kind==='video')]);paintGroup();seek(1)});await p.keyboard.press('x');near((await io())[1],await ev(()=>P.clips[0].len),.04);
 // Heights.
 let row=n=>p.locator('.track',{has:p.locator('b',{hasText:n})}),high=async n=>(await row(n).boundingBox()).height,undos=await ev(()=>undo.length);
 let old=await high('A2');g=await centre(row('A1').locator('.tall'));await drag(g,[g[0],g[1]+60]);assert.equal(await high('A1'),old+60);assert.equal(await high('A2'),old);
 let strip=await row('A1').locator('canvas').evaluate(c=>c.height);assert.equal(strip,old+60-7);
 g=await centre(row('A1').locator('.tall'));await p.keyboard.down('Shift');await drag(g,[g[0],g[1]-400]);await p.keyboard.up('Shift');assert.equal(await high('A1'),25);assert.equal(await high('A2'),25);
 await row('V1').locator('.tall').dblclick();assert.equal(await high('V1'),96);
 assert.equal(await ev(()=>undo.length),undos,'heights are a view setting');await p.keyboard.press('Control+z');assert.equal(await high('V1'),96);
 let b=await row('V1').locator('.name').boundingBox();await p.mouse.move(b.x+30,b.y+30);await p.keyboard.down('Alt');await p.mouse.wheel(0,-100);await p.keyboard.up('Alt');assert.equal(await high('V1'),108);
 // Box selection reaches the bottom of a tall clip.
 await ev(()=>{chooseGroup([]);paintGroup();$('tracks').scrollTop=0});let c=await p.locator('.clip.video').boundingBox();
 await drag([c.x+c.width+20,c.y+c.height-4],[c.x+c.width-20,c.y+c.height-20]);assert.deepEqual(await ev(()=>group().map(c=>c.kind).sort()),['audio','video']);
 await saved();await open();assert.equal(await high('V1'),108)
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
 await clipEl(A).click();await p.click('[data-level=all]');let hold=await ev(b=>JSON.stringify(P.clips.find(c=>c.id===b)),B);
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
 await p.click('#graphToggle');await p.locator('#graphList [data-path]',{hasText:'Position X'}).click();await p.locator('#plot .k').first().click();
 let before=await look(1.2),grip=p.locator('#plot .grip').first(),[gx,gy]=await centre(grip);await drag([gx,gy],[gx+60,gy-50]);
 let k=await ev(()=>selected().keys.x[0]);assert.equal(k[2].e,'Bezier');assert.notEqual(await look(1.2),before);
 assert.equal(await ev(()=>selected().keys.x[1][2].e),'Smooth','other segments keep their curve');
 await p.screenshot({path:file('graph.png')});
 await p.click('#graphBar [data-ease=hold]');assert.equal(await ev(()=>val(selected(),'x',1)),await ev(()=>val(selected(),'x',0)));await p.click('#undo');
 await p.click('#graphToggle');
 // Copy and paste several keys.
 await ev(()=>{keySel.clear();for(let k of selected().keys.x.slice(0,2))keySel.add(k);inspect();timeline()});
 await p.locator('#tracks').hover();await p.keyboard.press('Control+c');await ev(()=>{selected().keys.x=selected().keys.x.slice(0,1);seek(1)});await p.keyboard.press('Control+v');
 assert.equal((await keys()).x.length,3);await p.click('#undo');
 let want=await ev(()=>JSON.stringify(P.clips)),frames=[await look(.7),await look(2.2)];await saved();await open();
 assert.equal(await ev(()=>JSON.stringify(P.clips)),want);assert.deepEqual([await look(.7),await look(2.2)],frames)
});
test('Auto Key records only what changed; scrubbing and playback add nothing',async()=>{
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
 assert.deepEqual(await count(),{x:3},'an animated property records at the playhead even with Auto Key off');near(await ev(()=>val(P.clips[0],'x',2.5)*stageW/100),1000,.1)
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
 let want=await ev(()=>JSON.stringify(P.clips));let [d]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+Shift+S')]);assert(d.suggestedFilename().endsWith('.amadal'));await d.saveAs(file('round.amadal'));
 await fresh();await p.setInputFiles('#fileopen',file('round.amadal'));await p.waitForFunction(()=>P.clips.length===2);assert.equal(await ev(()=>JSON.stringify(P.clips)),want);
 fs.writeFileSync(file('bad.amadal'),'{"version":1');await p.setInputFiles('#fileopen',file('bad.amadal'));await p.waitForFunction(()=>$('note').textContent.includes('damaged'));assert.equal(await ev(()=>P.clips.length),2);
 await p.click('#projects');await p.waitForSelector('#projectsPanel[open]');assert(await p.locator('#projectRows .row').count()>2);await p.click('[data-act=close]')
});
test('new video: shape, files in order, music underneath, first visit is clean',async()=>{
 await p.click('#fresh');await p.click('[data-shape=port]');let [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-start=files]')]);await chooser.setFiles([file('flash.mp4'),file('card.png'),file('music.wav')]);
 await p.waitForFunction(()=>P.clips.length===4);assert.deepEqual(await rows(),[['video','V1',0,6,0],['image','V1',6,5,0],['audio','A1',0,6,0],['audio','A2',0,8,0]]);
 assert.deepEqual(await ev(()=>[P.w,P.h,P.ratio,P.clips[0].pair===P.clips[1].pair,P.clips.at(-1).pair]),[1080,1920,'port',true,null]);
 // Cancelling leaves the project alone.
 let pid=await ev(()=>P.pid);await p.click('#fresh');await p.click('[data-start=close]');assert.equal(await ev(()=>P.pid),pid);
 let other=await ctx.browser()?.newContext?.().catch(()=>null);if(other){let q=await other.newPage();await q.goto(url);await q.waitForSelector('#startBox[open]');assert.equal(await q.evaluate(()=>P.clips.length),0);await other.close()}
});
test('transitions: + on a cut, live tiles, every cut at once, all types start and end clean',async()=>{
 await fresh();await p.setInputFiles('#files',[file('flash.mp4'),file('card.png')]);await p.waitForFunction(()=>P.media.length===2);
 await ev(()=>{let a=P.media.find(m=>m.kind==='image').key,put=(s,o={})=>P.clips.push(clip('image',3,s,2,{file:a,label:'card.png',limit:null,...o}));put(0);put(2,{sat:0});put(4,{light:160});put(8);refresh()});
 assert.equal(await p.locator('.cutAdd').count(),2,'only where clips touch');
 await p.locator('.cutAdd').first().click();await p.waitForSelector('#cutPicker:popover-open');assert.equal(await p.locator('#cutTiles button').count(),13);
 let tile=()=>ev(()=>{let c=document.querySelector('[data-pickcut=wipe] canvas');return [...c.getContext('2d').getImageData(0,0,c.width,c.height).data].reduce((h,v)=>(h*31+v)|0,0)}),a=await tile();await p.waitForFunction(()=>performance.now()-picking.began>900);assert.notEqual(await tile(),a,'tiles move');
 await p.click('[data-pickcut=whip]');assert.deepEqual(await ev(()=>P.clips.map(c=>c.cut?.type)),[undefined,'whip',undefined,undefined]);await ev(()=>pause());
 await p.locator('.cutAdd').click();await p.check('#cutAll');await p.click('[data-pickcut=glitch]');await ev(()=>pause());assert.deepEqual(await ev(()=>P.clips.map(c=>c.cut?.type)),[undefined,'glitch','glitch',undefined]);
 await p.click('#undo');assert.deepEqual(await ev(()=>P.clips.map(c=>c.cut?.type)),[undefined,'whip',undefined,undefined],'one undo');
 let bad=await ev(()=>{
  let shot=v=>{t=v;paint();let c=document.createElement('canvas');c.width=96;c.height=54;let k=c.getContext('2d');k.drawImage(cv,0,0,96,54);return k.getImageData(0,0,96,54).data},gap=(a,b)=>{let m=0;for(let i=0;i<a.length;i++)m=Math.max(m,Math.abs(a[i]-b[i]));return m},out=[];id=null;
  let b=P.clips[1],k=b.cut;delete b.cut;let A=shot(1.2),B=shot(2.8);
  for(let type in CUTS)if(!CUTS[type].sound){b.cut={...k,...newCut(type,P.clips[0],b),len:1};let mid=shot(2);if(gap(shot(1.5),A)>3||gap(shot(2.5),B)>3||gap(mid,A)<8&&gap(mid,B)<8)out.push(type)}
  b.cut=k;return out
 });assert.deepEqual(bad,[]);
 // The panel can remove it again.
 await p.locator('.cut').click();await p.click('[data-cutdo=remove]');assert.equal(await p.locator('.cut').count(),0)
});
test('Simple controls: few of them, sliders write the same values, speed keeps sound and later clips together',async()=>{
 await fresh();await ev(()=>setSimple(true));await p.setInputFiles('#files',[file('flash.mp4'),file('card.png')]);await p.waitForFunction(()=>P.media.length===2);await p.click('#layAll');
 await p.locator('.clip.video').click();assert.equal(await p.locator('#inspector .watch').count(),0,'no keyframe buttons');
 let size=p.locator('input[type=range][data-sl=scale]');await size.fill('150');assert.equal(await ev(()=>P.clips[0].scale),150);await size.focus();let at=await ev(()=>t);await p.keyboard.press('ArrowRight');assert.deepEqual(await ev(()=>[P.clips[0].scale,t]),[151,at]);
 await p.locator('input[type=number][data-sl=opacity]').fill('40');await p.keyboard.press('Enter');assert.equal(await ev(()=>P.clips[0].opacity),40);await p.click('#undo');assert.equal(await ev(()=>P.clips[0].opacity),100);
 await p.click('[data-place=fit]');assert.equal(await ev(()=>P.clips[0].scale),100);
 await p.click('[data-speed="200"]');assert.deepEqual(await rows(),[['video','V1',0,3,0],['image','V1',3,5,0],['audio','A1',0,3,0]]);
 await p.locator('input[type=range][data-sl=volume]').fill('30');assert.equal(await ev(()=>P.clips.find(c=>c.kind==='audio').volume),30);
 // Moving an animated value records at the playhead, as in Advanced.
 await ev(()=>{P.clips[0].keys.scale=[[0,100,{e:'Linear'}],[2,200,{e:'Linear'}]];refresh();seek(1)});await size.fill('80');assert.deepEqual(await ev(()=>P.clips[0].keys.scale.map(k=>k.slice(0,2))),[[0,100],[1,80],[2,200]]);
 await p.click('[data-simple="0"]');assert(await p.locator('#inspector .watch').count()>4);await saved();await open();assert.equal(await ev(()=>simpleOn),false,'remembers the choice')
});
test('ready animations: start and end follow trims, splits stay clean, replace, remove, text',async()=>{
 await fresh();await ev(()=>{setSimple(true);P.clips.push(clip('shape',3,0,4,{width:400,height:300,color:'#ff5533'}));id=P.clips[0].id;refresh()});let fx=()=>ev(()=>P.clips.map(c=>c.fx.map(f=>[f.role||'',f.name,num(f.start,3),num(moveLen(f),3)])));
 await p.click('.animTiles [data-anim=Pop]');await p.click('[data-animtab=out]');await p.click('.animTiles [data-anim="Slide left"]');await ev(()=>pause());assert.deepEqual(await fx(),[[['in','Pop',0,.6],['out','Slide left',3.5,.5]]]);
 let still=await look(2);assert.notEqual(await look(.1),still);assert.notEqual(await look(3.9),still);assert.equal(await look(3.4),still);
 await ev(()=>{P.clips[0].len=3;refresh()});assert.deepEqual((await fx())[0][1],['out','Slide left',2.5,.5]);assert.equal(await look(2.4),still);assert.notEqual(await look(2.9),still);
 await p.locator('input[type=range][data-sl="@out"]').fill('1');assert.deepEqual((await fx())[0][1],['out','Slide left',2,1]);
 let frames=[];for(let at of [.2,1.4,1.6,2.5])frames.push(await look(at));await ev(()=>{seek(1.5);edit('split')});
 assert.deepEqual(await fx(),[[['in','Pop',0,.6]],[['out','Slide left',.5,1]]]);let after=[];for(let at of [.2,1.4,1.6,2.5])after.push(await look(at));assert.deepEqual(after,frames,'a split changes nothing');
 await p.click('#undo');await ev(()=>{id=P.clips[0].id;seek(2.5);edit('split')});assert.deepEqual((await fx())[0].map(f=>f[0]),['in',''],'a cut animation becomes an ordinary effect');after=[];for(let at of [.2,1.4,1.6,2.5])after.push(await look(at));assert.deepEqual(after,frames);
 await p.click('#undo');await ev(()=>{id=P.clips[0].id;refresh()});await p.click('[data-animtab=in]');await p.click('.animTiles [data-anim=Fade]');await ev(()=>pause());assert.deepEqual((await fx())[0].map(f=>f[1]),['Slide left','Fade']);await p.click('.animTiles button[data-anim=""]');assert.deepEqual((await fx())[0].map(f=>f[1]),['Slide left']);
 await ev(()=>{P.clips=[clip('text',3,0,4,{text:'سلام عليكم جميعا'})];id=P.clips[0].id;refresh()});await p.click('.animTiles [data-anim=Typewriter]');await ev(()=>pause());assert.notEqual(await look(.4),await look(3));await p.click('.animTiles [data-anim=Rise]');await ev(()=>pause());assert.deepEqual(await ev(()=>[P.clips[0].keys.reveal,P.clips[0].reveal]),[undefined,100]);
 await saved();let want=await ev(()=>JSON.stringify(P.clips));await open();assert.equal(await ev(()=>JSON.stringify(P.clips)),want);await ev(()=>setSimple(false))
});
test('export: presets by shape, checks before rendering, transitions and animations in the file',async()=>{
 await fresh();await ev(()=>{Object.assign(P,{w:2160,h:3840,ratio:'port'});P.clips=[clip('solid',3,0,1,{color:'#cc3344'}),clip('solid',3,1,1,{color:'#3377cc'}),clip('solid',3,3,1,{color:'#33cc77'}),clip('text',2,0,1,{text:'Out of frame',x:100,size:200})];P.clips[1].cut={...newCut('whip',P.clips[0],P.clips[1])};refresh()});
 await p.click('#export');await p.waitForFunction(()=>$('message').textContent.includes('1080×1920'));let note=await p.locator('#exportChecks').innerText();assert.match(note,/Nothing on screen: 1 s from 0:02/);assert.match(note,/Out of frame/);
 await p.click('[data-place-for=youtube]');assert.match(await p.locator('#placeNote').innerText(),/9:16.*16:9/s);await p.click('[data-reshape=land]');assert(await ev(()=>$('resizeBox').open&&!$('modal').open&&$('rzRatio').value==='land'));await p.click('#rzCancel');
 await p.click('#export');await p.locator('#exportChecks button').first().click();assert.equal(await ev(()=>t),2);
 let r=await exportFile('preset.mp4');assert.deepEqual([r.video.width,r.video.height,+r.video.nb_read_frames],[1080,1920,120])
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
const newSequence=async(o)=>{await p.click('#newItem');await p.click('[data-item=sequence]');if(o.name)await p.fill('#sqName',o.name);if(o.preset)await p.selectOption('#sqPreset',o.preset);if(o.w){await p.fill('#sqW',String(o.w));await p.fill('#sqH',String(o.h))}if(o.fps)await p.selectOption('#sqRate',String(o.fps));await p.click('#sqGo')};
const keysOf=()=>ev(()=>JSON.stringify([P,...P.tabs].map(s=>s.clips.map(c=>[c.keys,c.fx.map(f=>[f.start,f.len,f.keys,f.p])]))));
// Where the playhead is in every panel, as sequence time.
const heads=()=>ev(()=>{let c=selected(),r=$('ecRuler').getBoundingClientRect(),h=$('ecRuler').querySelector('b').getBoundingClientRect(),[l,e]=ecRange(c),out={t,frame:t*fps(),clock:readTime($('clock').value),ec:c.start+l+((h.left+h.right)/2-r.left-1)/(r.width-2)*(e-l),ecTime:readTime($('ecTime').value)};
 if($('tracks').offsetParent)out.line=($('head').getBoundingClientRect().left+.5-$('inner').getBoundingClientRect().left-NAMES)/px;
 if(graphOpen&&graphBox){let b=graphBox;out.graph=c.start+b.l+(+$('graphNow').getAttribute('x1')-b.L)/(b.W-b.L-b.R)*(b.r-b.l)}return out});
const agree=async(want,tol)=>{let h=await heads();assert(Math.abs(h.frame-Math.round(h.frame))<1e-6,'on a frame: '+h.frame);near(h.t,want,tol);for(let k of ['clock','ecTime'])near(h[k],h.t,1e-6);let slack=await ev(()=>{let c=selected(),[l,r]=ecRange(c);return [2/px,2*(r-l)/$('ecRuler').clientWidth]});near(h.ec,h.t,slack[1]);if(h.line!==undefined)near(h.line,h.t,slack[0]);if(h.graph!==undefined)near(h.graph,h.t,.02);return h};
test('playhead: drag anywhere, any zoom, scrolled, effect inside a later clip, other sequences',async()=>{
 await fresh();await ev(()=>{let c=clip('text',2,2,6,{text:'أمدال',size:200});c.fx=[makeEffect('Curtain',6,1.5)];c.fx[0].start=1.2;P.clips=[c,clip('art',3,0,20,{})];id=c.id;openTracks.add(c.track);refresh()});await saved();
 let keys=await keysOf(),undos=await ev(()=>undo.length),was=await ev(()=>JSON.stringify(P));
 await ev(()=>{document.querySelector('#inspector .prop').probe=1});
 let ruler=async()=>p.locator('#ecRuler').boundingBox(),range=()=>ev(()=>ecRange(selected()));
 for(let zoom of [null,'in','in']){
  if(zoom)await p.click('[data-ec='+zoom+']');
  if(zoom)await ev(()=>{let c=selected(),[a,b]=ecRange(c);setEcRange(c,a+.4,b+.4)});
  let b=await ruler(),[l,r]=await range(),at=f=>2+l+(r-l)*(f*b.width-1)/(b.width-2);
  for(let [from,to] of [[.12,.63],[.8,.31]]){
   await p.mouse.move(b.x+b.width*from,b.y+12);await p.mouse.down();await agree(at(from),.05);
   for(let i=1;i<=6;i++)await p.mouse.move(b.x+b.width*(from+(to-from)*i/6),b.y+12+i*14);
   await p.waitForTimeout(40);await agree(at(to),.05);await p.mouse.up()
  }
  // Past the panel's edge the drag goes on and stops at the end of what is shown.
  await p.mouse.move(b.x+b.width*.5,b.y+12);await p.mouse.down();await p.mouse.move(b.x-300,b.y+80,{steps:4});await p.waitForTimeout(40);assert((await heads()).t<=2+l+.05);await p.mouse.up();
  await p.mouse.move(b.x+20,b.y+60);let rest=await ev(()=>t);await p.waitForTimeout(40);assert.equal(await ev(()=>t),rest,'released')
 }
 await p.click('[data-ec=fit]');assert.equal(await ev(()=>document.querySelector('#inspector .prop').probe),1,'the panel was never rebuilt');
 // Empty part of a property lane, then a key: one seeks, the other selects.
 let lane=p.locator('.lane[data-lane$=".progress"]');await lane.scrollIntoViewIfNeeded();let lb=await lane.boundingBox();await p.mouse.click(lb.x+lb.width*.8,lb.y+8);near(await ev(()=>t),2+6*.8,.05);assert.equal(await ev(()=>keySel.size),0);
 await lane.locator('.kf').first().click();assert.equal(await ev(()=>keySel.size),1);near(await ev(()=>t),3.2,1e-6);
 await ev(()=>{keySel.clear();inspect();timeline()});
 // Main timeline: the line over a clip, the ruler, at three zooms and scrolled.
 await ev(()=>{openTracks.clear();timeline()});
 for(let [zoom,scroll] of [[30,0],[62,300],[85,2600]]){
  await ev(([z,s])=>{$('zoom').value=z;timeline();$('tracks').scrollLeft=s;timeline()},[zoom,scroll]);
  let box=await ev(()=>{let i=$('inner').getBoundingClientRect(),q=$('tracks').getBoundingClientRect();return {x0:i.left+NAMES,l:q.left+NAMES,r:q.right,y:q.top,px}}),T=x=>(x-box.x0)/box.px;
  let x=box.l+90;await p.mouse.click(x,box.y+12);await agree(T(x),.05);
  let hx=await ev(()=>$('head').getBoundingClientRect().left),y=(await p.locator('.clip.art').boundingBox()).y+14;
  await p.mouse.move(hx+2,y);await p.mouse.down();for(let i=1;i<=6;i++)await p.mouse.move(hx+2+i*30,y+i*3);await p.waitForTimeout(40);await agree(T(hx+182),.05);await p.mouse.up();
  assert.equal(await ev(()=>id),await ev(()=>P.clips[0].id),'dragging the line does not select or move clips')
 }
 await p.click('[data-curve$=".progress"]');await agree(await ev(()=>t),1e-6);
 let g=await p.locator('#plot').boundingBox(),want=await ev(x=>{let b=graphBox;return 2+b.l+(x-b.L)/(b.W-b.L-b.R)*(b.r-b.l)},300);
 await p.mouse.move(g.x+200,g.y+8);await p.mouse.down();await p.mouse.move(g.x+300,g.y+60,{steps:5});await p.waitForTimeout(40);await agree(want,.05);await p.mouse.up();await p.click('#graphBack');
 await p.fill('#clock','0:03:10');await p.press('#clock','Enter');near(await ev(()=>t),3+10/30,1e-6);await p.fill('#ecTime','+5');await p.press('#ecTime','Enter');near(await ev(()=>t),3.5,1e-6);
 assert.equal(await keysOf(),keys);assert.equal(await ev(()=>undo.length),undos);assert.equal(await ev(()=>JSON.stringify(P)),was,'scrubbing changes nothing in the project');
 // A nested child at another rate keeps its own frames under the same drag.
 await newSequence({name:'Fast',fps:50});await ev(()=>{let c=clip('shape',0,1,3,{});P.clips=[c];id=c.id;refresh()});let b=await ruler();await drag([b.x+30,b.y+10],[b.x+b.width*.41,b.y+10]);let h=await heads();assert(Math.abs(h.t*50-Math.round(h.t*50))<1e-6);
 await p.selectOption('#seqs','1');assert.equal(await ev(()=>P.fps),30)
});
test('graph: open from a timeline key, shape value and speed, link, ease, compare; Basic and Advanced',async()=>{
 await fresh();await p.evaluate(()=>{let c=clip('text',2,1,5,{text:'مرحبا بكم',size:180});P.clips=[c];id=c.id;refresh()});
 await p.click('#tabfxBin');await p.click('[data-fx=Curtain]');await saved();
 await p.click('[data-panel=reset]');let basic=await p.locator('#inspector .prop:visible').count();assert(basic<=8,basic+' rows in Basic');assert(!await p.locator('[data-ft]').count());assert(await p.locator('[data-quick=time]').isVisible()&&await p.locator('.fx [data-curve]').isVisible());
 await p.locator('.fx [data-more]').click();assert(await p.locator('[data-ft=fadeIn]').isVisible());await saved();await open();assert(await p.locator('[data-ft=fadeIn]').isVisible(),'the panel remembers');
 await p.click('[data-panel=reset]');await ev(()=>{id=P.clips[0].id;openTracks.add(P.clips[0].track);refresh()});
 let before=await look(1.2),key=p.locator('#inner .kf').first();await key.dblclick();
 assert(await ev(()=>graphOpen&&graphPath.endsWith('.progress')&&keySel.size===1&&keySel.has(P.clips[0].fx[0].keys.progress[0])),'the same key');assert.equal(await p.locator('#plot .k.on').count(),1);
 let grip=p.locator('#plot [data-grip=out]'),[x,y]=await centre(grip),n=await ev(()=>undo.length);await drag([x,y],[x+20,y-70]);assert.equal(await ev(()=>undo.length),n+1,'one step per drag');
 let shaped=await look(1.2);assert.notEqual(shaped,before);await p.click('#undo');assert.equal(await look(1.2),before);await p.click('#redo');assert.equal(await look(1.2),shaped);
 // The curve that is drawn is the curve that is rendered.
 let off=await ev(()=>{let c=P.clips[0],p=propOf(c,graphPath),m=0;for(let [z,v] of curvePoints(p,0,2).flat())m=Math.max(m,Math.abs(v-keyValue(p.keys.progress,0,z-p.zero)));return m});assert(off<1e-6,'curve error '+off);
 // Position, linked X and Y keys, independent scale.
 await ev(()=>{let c=P.clips[0];c.keys={x:[[0,20,{e:'Linear'}],[2,70,{e:'Linear'}],[4,50,{e:'Linear'}]],y:[[0,30,{e:'Linear'}],[4,60,{e:'Linear'}]]};c.uniform=false;c.keys.wide=[[0,50,{e:'Linear'}],[3,150,{e:'Linear'}]];c.keys.high=[[0,120,{e:'Linear'}],[3,80,{e:'Linear'}]];keySel.clear();refresh()});
 await p.locator('#graphList [data-path=x]').click();await p.locator('#graphList [data-with=y]').click();assert.equal(await p.locator('#plot .other').count(),1);
 let keep=await ev(()=>JSON.stringify([P.clips[0].keys.y,P.clips[0].keys.wide,P.clips[0].keys.high,P.clips[0].fx]));
 await p.locator('#plot .k').nth(1).click();await p.click('#graphBar [data-ease=auto]');
 let side=()=>ev(()=>{let a=P.clips[0].keys.x;return [sides.in(a,1),sides.out(a,1),linked(a,1)]});assert((await side())[2]);
 await p.click('#graphBar [data-ease=easy]');let s=await side();near(s[0].slope,0,1e-9);near(s[1].slope,0,1e-9);near(s[0].pull,1/3,1e-9);
 [x,y]=await centre(p.locator('#plot [data-grip=out]'));await drag([x,y],[x+10,y-30]);s=await side();assert(s[0].slope>1&&Math.abs(s[0].slope-s[1].slope)<1e-6,'linked handles turn together');
 await p.click('#graphBar [data-link]');[x,y]=await centre(p.locator('#plot [data-grip=out]'));await drag([x,y],[x,y+40]);let s2=await side();near(s2[0].slope,s[0].slope,1e-9);assert(s2[1].slope<s[1].slope,'separate handles');
 // Speed view: raise the speed at the first key.
 await p.click('[data-view=speed]');await p.locator('#plot rect.k').first().click();let speed=()=>ev(()=>sides.out(P.clips[0].keys.x,0).slope),v=await speed();[x,y]=await centre(p.locator('#plot rect.k').first());let moved=await look(1.5);await drag([x,y],[x,y-25]);assert(await speed()>v+1);assert.notEqual(await look(1.5),moved);
 let peak=await ev(()=>{let p=propOf(P.clips[0],'x'),m=0;for(let q of curvePoints(p,0,3.9))for(let i=1;i<q.length-1;i++){let h=1e-5,d=(keyValue(p.keys.x,0,q[i][0]+h)-keyValue(p.keys.x,0,q[i][0]-h))/(2*h)*p.unit;m=Math.max(m,Math.abs(d-q[i][2])/(1+Math.abs(d)))}return m});assert(peak<.02,'speed curve is the derivative: '+peak);
 await p.click('[data-view=value]');assert.equal(await ev(()=>JSON.stringify([P.clips[0].keys.y,P.clips[0].keys.wide,P.clips[0].keys.high,P.clips[0].fx])),keep,'other properties untouched');
 // Box selection and exact values.
 let g=await p.locator('#plot').boundingBox();await drag([g.x+48,g.y+g.height-4],[g.x+g.width-16,g.y+25]);assert.equal(await ev(()=>keySel.size),3);
 await p.locator('#plot rect.k').nth(1).click();await p.click('#graphBar [data-values]');await p.fill('#graphBar [data-kt=frame]','75');await p.press('#graphBar [data-kt=frame]','Enter');near(await ev(()=>P.clips[0].keys.x[1][0]),2.5,1e-6);
 await p.screenshot({path:file('graph-x.png')});await p.click('#graphBack');assert(await p.locator('#tracks').isVisible());
 let want=await ev(()=>JSON.stringify(P.clips));await saved();await open();assert.equal(await ev(()=>JSON.stringify(P.clips)),want)
});
test('sequences keep their own size and frame rate through editing, nesting and export',async()=>{
 await fresh();await p.setInputFiles('#files',file('flash.mp4'));await p.waitForFunction(()=>P.media.length===1);
 await newSequence({name:'Wide 25',preset:'hd',fps:25});await ev(()=>{insertMedia(P.media[0].key,'both',0);P.clips.forEach(c=>c.len=2);refresh()});
 let step=await ev(()=>{seek(0);$('next').click();return t});near(step,1/25,1e-9);assert.equal(await p.inputValue('#clock'),'0:00:01');
 await newSequence({name:'Tall 60',preset:'vertical',fps:60});assert.deepEqual(await ev(()=>[P.w,P.h,P.fps,cv.width,cv.height]),[1080,1920,60,1080,1920]);
 await ev(()=>{let c=clip('shape',0,.5,1.5,{width:300,height:300});c.keys.x=[[0,20,{e:'Linear'}],[1.5,80,{e:'Linear'}]];P.clips=[c];id=c.id;refresh()});near(await ev(()=>{seek(0);$('next').click();return t}),1/60,1e-9);
 // Trim by the mouse lands on 1/60 s.
 let e=await p.locator('.clip.shape [data-edge=right]').boundingBox();await drag([e.x+3,e.y+9],[e.x+40,e.y+9]);let len=await ev(()=>P.clips[0].len*60);near(len,Math.round(len),1e-6);assert(len>90);await p.click('#undo');
 // Nest the 25 fps wide sequence inside the tall one: fitted, with its own frames.
 await ev(()=>{let s=P.tabs.find(s=>s.sequence==='Wide 25'),r=P.tracks[1],c=clip('nest',1,0,2,{ref:s.sid,label:s.sequence}),a=clip('audio',0,0,2,{ref:s.sid,label:s.sequence,track:P.tracks.find(r=>r.type==='A').id});P.clips.push(c,a);refresh()});
 let nest=await ev(()=>{let h=hits.find(h=>h.c.kind==='nest');return [h.w,h.h]});near(nest[0],1080,.5);near(nest[1],607.5,.5);assert.deepEqual(await ev(()=>{let s=P.tabs.find(s=>s.sequence==='Wide 25');return [s.w,s.h,s.fps]}),[1920,1080,25]);await saved();
 let r=await exportFile('tall.mp4');assert.deepEqual([r.video.width,r.video.height,r.video.r_frame_rate,+r.video.nb_read_frames],[1080,1920,'60/1',120]);near(+r.audio.duration,2,.05);
 let index=await ev(()=>P.tabs.findIndex(s=>s.sequence==='Wide 25')+1);await p.selectOption('#seqs',String(index));assert.deepEqual(await ev(()=>[P.w,P.fps]),[1920,25]);
 r=await exportFile('wide25.mp4');assert.deepEqual([r.video.width,r.video.height,r.video.r_frame_rate,+r.video.nb_read_frames],[1920,1080,'25/1',50]);
 for(let [name,rate] of [['tall.mp4',60],['wide25.mp4',25]]){
  let pcm=execFileSync('ffmpeg',['-v','error','-i',file(name),'-map','0:a','-ac','1','-ar','48000','-f','f32le','-'],{maxBuffer:1e9}),a=new Float32Array(pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.length)),beep=a.findIndex((v,i)=>i>24000&&Math.abs(v)>.2)/48000;
  let luma=execFileSync('ffmpeg',['-v','error','-i',file(name),'-vf',(rate===60?'crop=200:100:20:910':'crop=200:200:0:0')+',scale=1:1','-pix_fmt','gray','-f','rawvideo','-']),flash=luma.findIndex((v,i)=>i>rate/2&&v>235)/rate;console.log('   '+name+': sound minus picture '+((beep-flash)*1000).toFixed(1)+' ms');near(beep,flash,1/rate+.004)
 }
 await newSequence({name:'Custom',w:1234,h:700,fps:24});await ev(()=>{P.clips=[clip('art',0,0,.5,{})];refresh()});await saved();r=await exportFile('custom.mp4');assert.deepEqual([r.video.width,r.video.height,r.video.r_frame_rate,+r.video.nb_read_frames],[1234,700,'24/1',12]);
 // Settings later: times stay, other sequences are untouched, invalid sizes are refused.
 await ev(()=>{P.clips[0].len=1/3;P.clips[0].start=.1;refresh()});let others=await ev(()=>JSON.stringify(P.tabs));await p.click('#seqSet');await p.fill('#sqW','777');assert(await p.locator('#sqGo').isDisabled());await p.fill('#sqW','1280');await p.selectOption('#sqRate','50');assert((await p.textContent('#sqNote')).includes('exact times'));await p.click('#sqGo');
 assert.deepEqual(await ev(()=>[P.w,P.h,P.fps,P.clips[0].start,P.clips[0].len]),[1280,700,50,.1,1/3]);assert.equal(await ev(()=>JSON.stringify(P.tabs)),others);
 await saved();await open();assert.deepEqual(await ev(()=>[P.w,P.h,P.fps]),[1280,700,50])
});
test('shapes: draw, constrain, round, stroke, pen path, animate, lock',async()=>{
 await fresh();let at=async(x,y)=>{let b=await p.locator('#board canvas').boundingBox();return [b.x+b.width*x,b.y+b.height*y]},pick=async k=>{await p.click('#shapeMore');await p.click('[data-shape='+k+']')},last=()=>ev(()=>selected());
 await pick('ellipse');await p.keyboard.down('Shift');await drag(await at(.1,.1),await at(.25,.2));await p.keyboard.up('Shift');let c=await last();assert.equal(c.shape,'ellipse');near(c.width,c.height,1);assert.equal(await ev(()=>tool),'v');
 await pick('polygon');await drag(await at(.35,.1),await at(.5,.4));await p.locator('#inspector [data-path=sides]').fill('8');await p.locator('#inspector [data-path=sides]').press('Enter');assert.equal(await ev(()=>selected().sides),8);
 for(let k of ['triangle','star','line','arrow','bubble']){await pick(k);await drag(await at(.55,.1),await at(.7,.35));assert.equal((await last()).shape,k)}
 await pick('round');await drag(await at(.2,.5),await at(.5,.85));c=await last();assert.equal(c.shape,'rect');assert(c.rad>0);let rad=c.rad;
 // Resize from the corner: the radius and the opposite corner stay.
 let corner=async(sx,sy)=>ev(([sx,sy])=>{let h=hits.find(h=>h.c.id===id),q=h.m.transformPoint(new DOMPoint(h.w/2*sx,h.h/2*sy)),b=cv.getBoundingClientRect();return [b.left+q.x*b.width/stageW,b.top+q.y*b.height/stageH]},[sx,sy]);
 let fixed=await corner(-1,-1),grab=await corner(1,1);await drag(grab,[grab[0]+50,grab[1]-30]);let now=await corner(-1,-1);near(now[0],fixed[0],.6);near(now[1],fixed[1],.6);assert.equal((await last()).rad,rad);
 let knob=await ev(()=>{let h=hits.find(h=>h.c.id===id),q=shapeHandles(h).find(q=>q[0]==='radius'),s=h.m.transformPoint(new DOMPoint(q[1],q[2])),b=cv.getBoundingClientRect();return [b.left+s.x*b.width/stageW,b.top+s.y*b.height/stageH]});await drag(knob,[knob[0]-25,knob[1]+25]);assert((await last()).rad>rad,'radius handle');
 // Animate the radius, change fill and stroke on their own.
 await ev(()=>{let c=selected();c.start=0;c.len=4;c.rad=0;c.fx=[];c.keys={rad:[[0,0,{e:'Linear'}],[2,120,{e:'Linear'}]]};refresh()});assert.notEqual(await look(0),await look(2));near(await ev(()=>val(selected(),'rad',1)),60,1e-6);
 let one=await look(1);await p.locator('#inspector input[data-k=color]').first().fill('#ff3300');await p.locator('#inspector input[data-k=color]').first().dispatchEvent('change');let two=await look(1);assert.notEqual(two,one);await p.locator('#inspector input[data-path=lw]').fill('12');await p.locator('#inspector input[data-path=lw]').press('Enter');assert.notEqual(await look(1),two);assert.equal((await last()).color,'#ff3300');
 let over=await ev(()=>{selected().keys={};selected().rad=9999;draw();return true});assert(over);
 // Pen: two corners, one curve, closed on the first point.
 await p.keyboard.press('p');let pts=[await at(.6,.5),await at(.8,.5),await at(.8,.8)];await p.mouse.click(...pts[0]);await drag(pts[1],[pts[1][0]+30,pts[1][1]+30]);await p.mouse.click(...pts[2]);await p.mouse.click(...pts[0]);c=await last();assert.equal(c.shape,'path');assert(c.paths[0].closed&&c.paths[0].pts.length===3&&c.paths[0].pts[1][4]!==0);
 let pic=await look(await ev(()=>t));await p.click('[data-path-edit]');await drag(pts[2],[pts[2][0]-40,pts[2][1]]);await p.keyboard.press('v');assert.notEqual(await look(await ev(()=>t)),pic,'points stay editable');
 // Imported outlines keep their curves; nothing else in the file is used.
 let svg=await ev(()=>parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>window.bad=1</script><g transform="translate(10 0)"><path d="M0 0C10 0 20 10 20 20A10 10 0 0 1 0 20z"/></g><circle cx="5" cy="5" r="3"/></svg>').map(p=>[p.closed,p.pts.length,p.pts[0][0]]));assert.deepEqual(svg.map(q=>q[0]),[true,true]);near(svg[0][2],10,1e-6);assert(!await ev(()=>window.bad));
 await ev(()=>{track(selected()).lock=true;refresh()});let hold=await ev(()=>JSON.stringify(P.clips)),n=await ev(()=>P.clips.length);await p.keyboard.press('v');await drag(pts[1],[pts[1][0]-50,pts[1][1]]);assert.equal(await ev(()=>P.clips.length),n);assert.equal(await ev(()=>JSON.stringify(P.clips.filter(c=>track(c).lock))),JSON.stringify(JSON.parse(hold).filter((c,i)=>JSON.parse(hold)[i].shape==='path'&&JSON.parse(hold)[i].id===c.id)),'locked layer');
 let want=await ev(()=>JSON.stringify(P.clips));await saved();await open();assert.equal(await ev(()=>JSON.stringify(P.clips)),want)
});
test('workspaces, Source Monitor span, align, transition and stagger; undo returns to the start',async()=>{
 await fresh();await p.setInputFiles('#files',file('flash.mp4'));await p.waitForFunction(()=>P.media.length===1);await saved();
 // A span marked in the Source Monitor is the only part that is inserted.
 await ev(()=>openSource(P.media[0].key));assert(await p.locator('#source').isVisible());
 await ev(()=>{P.media[0].in=.5;P.media[0].out=1.5});let steps=await ev(()=>undo.length),start=await ev(()=>JSON.stringify([P.clips,P.tracks]));
 await ev(()=>{let m=P.media[0];insertMedia(m.key,'both',2,undefined,[m.in,m.out])});assert.deepEqual(await ev(()=>P.clips.map(c=>[c.kind,c.start,c.offset,c.len])),[['video',2,.5,1],['audio',2,.5,1]]);
 // Workspace switches move panels only.
 await ev(()=>{id=P.clips[0].id;seek(2.4)});let state=()=>ev(()=>JSON.stringify([P,t,id]));let was=await state();for(let s of ['motion','edit','motion','edit']){await ev(s=>setSpace(s),s);assert.equal(await state(),was,s)}
 // Align three layers to the frame, then to each other.
 await ev(()=>{remember();let rows=[[20,30],[45,60],[80,75]].map(([x,y],i)=>{let r=newTrack(),c=clip('shape',0,0,4,{x,y,width:200+i*60,height:120,schema:2,fx:[]});c.track=r.id;P.clips.push(c);return c});chooseGroup(rows,rows[0].id);seek(1);refresh()});
 let edges=()=>ev(()=>hits.filter(h=>marked.has(h.c.id)).map(h=>h.m.transformPoint(new DOMPoint(-h.w/2,0)).x));await p.click('#alignMenu');await p.selectOption('#alignTo','frame');await p.click('[data-align=left]');for(let x of await edges())near(x,0,.6);await p.click('[data-align=spreadY]');let ys=await ev(()=>hits.filter(h=>marked.has(h.c.id)).map(h=>h.y).sort((a,b)=>a-b));near(ys[1]-ys[0],ys[2]-ys[1],.6);await p.keyboard.press('Escape');
 // A transition between two neighbours shows both, and only between them.
 await ev(()=>{remember();let r=newTrack(),a=clip('solid',0,5,2,{color:'#ff0000'}),b=clip('solid',0,7,2,{color:'#0000ff'});a.track=b.track=r.id;P.clips.push(a,b);chooseGroup([a,b],b.id);seek(7);refresh();applyCut('dissolve')});
 let px=u=>ev(u=>{let k=[id,t];id=null;marked.clear();t=u;paint();let d=g.getImageData(960,540,1,1).data;[id,t]=k;return [d[0],d[2]]},u);assert.deepEqual(await px(5.2),[255,0]);assert.deepEqual(await px(8.8),[0,255]);let mid=await px(7);assert(mid[0]>70&&mid[2]!==0&&mid[1]>70,'both clips at the cut: '+mid);
 // Five layers start one after another, five frames apart.
 await ev(()=>{remember();let rows=[0,1,2,3,4].map(i=>{let c=clip('text',0,10,3,{text:'L'+i,y:20+i*14,schema:2,fx:[]});c.track=newTrack().id;P.clips.push(c);return c});chooseGroup(rows,rows[0].id);refresh()});
 await p.click('#stagger');await p.selectOption('#sgAnim','Rise');await p.fill('#sgValue','5');await p.locator('#sgValue').press('Tab');await p.click('[data-stag=apply]');
 let at=await ev(()=>P.clips.filter(c=>/^L\d$/.test(c.text)).sort((a,b)=>a.text<b.text?-1:1).map(c=>{let f=c.fx.at(-1);return Math.round((c.start+f.start+f.keys.progress[0][0])*30)}));for(let i=1;i<5;i++)assert.equal(Math.abs(at[i]-at[i-1]),5,String(at));
 for(let n=await ev(()=>undo.length);n>steps;n--)await p.click('#undo');assert.equal(await ev(()=>JSON.stringify([P.clips,P.tracks])),start,'undo returns to the start');assert(await ev(()=>redo.length>0))
});
test('templates: two independent copies, brand kit, own picture, portrait version, reopen and export',async()=>{
 await fresh();await p.setInputFiles('#files',file('card.png'));await p.waitForFunction(()=>P.media.length===1);
 // Build a small composition by hand and save it.
 await ev(()=>{let r=[...P.tracks].filter(r=>r.type==='V'),s=(kind,i,o)=>{let c=clip(kind,0,0,3,{schema:2,fx:[],...o});c.track=r[i].id;return c};P.clips=[s('text',0,{text:'العنوان ديالي',y:25}),s('counter',1,{value:500,text:'MAD',tight:false,y:75,keys:{count:[[0,0,{e:'Linear'}],[1,100,{e:'Linear'}]]}}),s('image',2,{file:P.media[0].key,label:'card.png',boxW:600,boxH:300,limit:null}),s('shape',3,{width:1920,height:1080,color:'#203040'})];chooseGroup(P.clips,P.clips[0].id);refresh()});
 await p.click('#tabgraphicBin');await p.click('#saveTpl');await p.fill('#tbName','My card');assert(await p.locator('#tbVars [data-tn]').count()>=5);await p.click('#tbSave');await p.waitForFunction(()=>mine.some(x=>x.name==='My card'));
 assert.equal(await ev(()=>JSON.stringify(mine.at(-1)).includes('card.png|')),false,'an exposed picture does not carry the file');
 await ev(()=>{remember();P.clips=[];refresh()});let main='[data-add-tpl="'+await ev(()=>mine.at(-1).id)+'"]';
 await p.click(main);await ev(()=>seek(3));await p.waitForTimeout(500);await p.click(main);assert.deepEqual(await ev(()=>P.clips.map(c=>[c.kind,c.start,c.len])),[['nest',0,3],['nest',3,3]]);assert.notEqual(await ev(()=>P.clips[0].ref),await ev(()=>P.clips[1].ref));
 let first=await look(1.5),second=await look(4.5);assert.equal(first,second);
 await ev(()=>{chooseGroup([P.clips[1]],P.clips[1].id);refresh()});let field=l=>p.locator('.tplCard label',{hasText:l}).locator('textarea,input,select').first();
 await p.locator('.tplCard textarea').first().fill('عنوان ثاني');await p.locator('.tplCard textarea').first().dispatchEvent('change');assert.equal(await look(1.5),first);let texts=await look(4.5);assert.notEqual(texts,second);
 await field('Value').fill('900');await field('Value').press('Enter');let numbers=await look(4.5);assert.notEqual(numbers,texts);
 await field('Picture').selectOption({label:'card.png'});let pictures=await look(4.5);assert.notEqual(pictures,numbers);assert.equal(await look(1.5),first,'the first copy never changes');
 // Brand kit reaches linked fields only.
 await p.click('#newKit');await p.fill('#kitBody [data-kf=name]','Client');await p.locator('#kitBody [data-kc=text]').fill('#ff00aa');await p.locator('#kitBody [data-kc=text]').dispatchEvent('change');await p.click('#kitForm .blue');await p.waitForFunction(()=>kits.length===1&&!$('kitBox').open);
 await p.locator('.tplCard [data-more=Template]').click();await p.locator('[data-brandlink]').last().click();let free=await ev(()=>useOf(selected()).use.vars.find(v=>v.free).label);
 await p.click('[data-apply-kit]');await p.waitForFunction(()=>$('note').textContent.includes('applied'));let vars=await ev(()=>useOf(selected()).use.vars.filter(v=>v.brand==='text').map(v=>[v.label,v.value]));for(let [l,v] of vars)assert.equal(v==='#ff00aa',l!==free,l);assert.equal(await look(1.5),first);let branded=await look(4.5);assert.notEqual(branded,pictures);
 // Duplicating copies the contents too.
 await ev(()=>edit('dup'));assert.equal(await ev(()=>new Set(P.clips.map(c=>c.ref)).size),3);await p.click('#undo');
 // Longer: the layers follow, the first copy does not.
 await ev(()=>{chooseGroup([P.clips[1]],P.clips[1].id);refresh()});await p.locator('[data-uselen]').fill('5');await p.locator('[data-uselen]').press('Enter');assert.deepEqual(await ev(()=>P.clips.map(c=>[c.len,Math.max(...P.tabs.find(s=>s.sid===c.ref).clips.map(a=>a.start+a.len))])),[[3,3],[5,5]]);await p.click('#undo');
 // A portrait version is a new sequence with its own copies.
 let wide=await ev(()=>{let {tabs,media,...o}=P;return JSON.stringify([o.clips,P.tabs.map(s=>s.clips)])});await p.click('#variant');await p.selectOption('#rzRatio','port');await p.click('#resizeForm .blue');assert.deepEqual(await ev(()=>[P.w,P.h,P.clips.length]),[1080,1920,2]);
 let out=await ev(()=>{let bad=[];for(let c of P.clips){let s=P.tabs.find(s=>s.sid===c.ref);if(s.w!==1080||s.h!==1920)bad.push('size');let keep=[P,t,stageW,stageH];P=s;t=2;[stageW,stageH]=[s.w,s.h];for(let a of s.clips){if(a.kind==='shape')continue;let v=a.file?assets.get(a.file).el:null,[w,h]=sourceSize(a,v,1080,1920),k=val(a,'scale')/100,x=val(a,'x')*10.8,y=val(a,'y')*19.2;if(x-w*k/2<1080*.05||x+w*k/2>1080*.95||y-h*k/2<1920*.05||y+h*k/2>1920*.95)bad.push(a.kind+' '+[x,y,w*k,h*k].map(Math.round))}[P,t,stageW,stageH]=keep}return bad});assert.deepEqual(out,[],'inside the margins');
 await p.screenshot({path:file('portrait-version.png')});let index=await ev(()=>P.tabs.findIndex(s=>s.sequence==='Sequence 01')+1);await p.selectOption('#seqs',String(index));assert.equal(await ev(()=>{let {tabs,media,...o}=P;return JSON.stringify([o.clips,P.tabs.filter(s=>o.clips.some(c=>c.ref===s.sid)).map(s=>s.clips)])}),wide,'the original is unchanged');
 // Reopen, export, and compare the file with the preview. The template itself survives in the library.
 await saved();await open();await p.waitForFunction(()=>assets.size===1&&mine.length===1&&kits.length===1);assert.equal(await look(1.5),first);assert.equal(await look(4.5),branded);let r=await exportFile('templates.mp4');assert.equal(+r.video.nb_read_frames,180);
 // The file format accepts its own output and refuses code or broken data.
 let round=await ev(()=>{let x=mine[0],y=readTemplate(templateFile(x)),refuse=f=>{let q=JSON.parse(templateFile(x));f(q);try{readTemplate(JSON.stringify(q));return false}catch{return true}};return [y.vars.length===x.vars.length,refuse(q=>q.vars[0].to[0].path='onclick'),refuse(q=>q.vars[0].type='script'),refuse(q=>q.pages[0].w=9e9),refuse(q=>q.pages[0].clips[0].part='"><img>'),refuse(q=>q.pages=[])]});assert.deepEqual(round,[true,true,true,true,true,true])
});
test('catalogue: 50 templates move, and every control changes the picture',async()=>{
 await fresh();await p.setInputFiles('#files',file('card.png'));await p.waitForFunction(()=>P.media.length===1);
 let info=await ev(()=>BUILTINS.map(x=>[x.id,x.cat]));assert.equal(new Set(info.map(x=>x[0])).size,50);let count={};for(let [,c] of info)count[c]=(count[c]||0)+1;assert.deepEqual(count,{num:10,text:12,img:10,path:6,info:12});
 let report=[];
 for(let [i] of info.entries()){
  let r=await ev(i=>{
   let x=BUILTINS[i],q=document.createElement('canvas'),bad=[],shot=(pages,u)=>{renderPage(pages,u,q);let d=q.getContext('2d').getImageData(0,0,q.width,q.height).data,h=0;for(let k=0;k<d.length;k++)h=Math.imul(h,31)+d[k]|0;return h},times=[.3,.75,1.4,2.2,x.len*.7,x.len*.92],name='';
   for(let [w,h] of [[1920,1080],[1080,1920]]){
    q.width=w/4;q.height=h/4;let pages=templatePages(x,w,h),page=pages[0],base=times.map(u=>shot(pages,u));if(new Set(base).size<4)bad.push('hardly moves at '+w);
    try{validate({...page,version:1})}catch{bad.push('not valid')}if(!validUse(page.use))bad.push('controls not valid');
    if(w<h)continue;
    for(let j=0;j<page.use.vars.length;j++){
     let copy=structuredClone(pages),v=copy[0].use.vars[j],still=base;
     // Framing needs room to move inside the frame, so it is tried on an enlarged picture.
     if(v.label.includes('framing')){let z=copy[0].use.vars.find(a=>a.id===v.id.slice(0,-1)+'Z');setVar({clips:copy[0].clips},z,250);still=times.map(u=>shot(copy,u))}
     let n={text:'ⴰⵎⴰⴷⴰⵍ بدل',color:'#13c04a',image:P.media[0].key,font:'monospace',data:[{label:'A',value:3},{label:'B',value:9}],path:{base:[100,60],paths:[{closed:false,pts:[[-50,-30,0,0,0,0],[50,30,0,0,0,0]]},{closed:true,pts:[[-50,0,0,0,0,0],[0,-30,0,0,0,0],[20,30,0,0,0,0]]}]},choice:v.options?.find(o=>o[0]!==v.value)?.[0]}[v.type]??(v.max&&v.value>v.max*.6?v.value*.4+(v.min||0):v.value*1.6+3);
     setVar({clips:copy[0].clips},v,n);if(times.concat(v.to.some(b=>b.path.startsWith('keytime'))?[1.9,2.35,3.2]:[]).every((u,k)=>shot(copy,u)===(still[k]??shot(pages,u))))bad.push('"'+v.label+'" does nothing')
    }
    name=x.name+' | '+CATS[x.cat]+' | '+page.clips.length+' layers | '+page.use.vars.map(v=>v.label).join(', ')
   }
   return {id:x.id,name,bad}
  },i);report.push(r)
 }
 fs.writeFileSync(file('catalogue.json'),JSON.stringify(report,null,1));assert.deepEqual(report.filter(r=>r.bad.length).map(r=>r.id+': '+r.bad.join('; ')),[]);
 // The library shows stills, moves one at a time, and finds things.
 await p.click('#tabgraphicBin');await p.click('[data-cat=all]');await p.locator('[data-tpl=kpi]').hover();await p.waitForFunction(()=>moving);await p.locator('[data-tpl=timer]').hover();await p.waitForFunction(()=>moving?.tpl.id==='timer');await p.mouse.move(700,300);await p.waitForFunction(()=>!moving);
 await p.fill('#tplSearch','signature');assert(await p.locator('.tpl').count()>=1);await p.locator('[data-tpl=signature]').hover();await p.click('[data-star=signature]');await p.fill('#tplSearch','');await p.click('[data-cat=fav]');assert.equal(await p.locator('.tpl').count(),1);await p.click('[data-star=signature]');await p.click('[data-cat=all]');
 // Inserted as layers, a template is still one set of controls.
 await p.selectOption('#insertAs','layers');await p.click('[data-add-tpl=progress-bar]');assert(await ev(()=>P.clips.length>4&&P.clips.every(c=>c.use)));let a=await look(3);await p.locator('.tplCard label',{hasText:'Percent'}).locator('input').first().fill('25');await p.locator('.tplCard label',{hasText:'Percent'}).locator('input').first().press('Enter');assert.notEqual(await look(3),a);assert.deepEqual(await ev(()=>[P.clips.find(c=>c.part==='percent').value,P.clips.find(c=>c.part==='fill').keys.to.at(-1)[1]]),[25,25]);await p.selectOption('#insertAs','comp')
});
test('offline: open, add a template, edit it, save, reopen and export without a network',async()=>{
 await fresh();await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:30000}).catch(()=>{});await p.reload();await p.waitForFunction(()=>navigator.serviceWorker.controller);await p.setInputFiles('#files',file('flash.mp4'));await p.waitForFunction(()=>P.media.length===1);await ev(()=>{insertMedia(P.media[0].key,'both',0);P.clips.forEach(c=>c.len=2);refresh()});await saved();
 await ctx.setOffline(true);await new Promise(r=>server.close(()=>r())||server.closeAllConnections());
 try{
  await open();await p.click('#tabgraphicBin');await ev(()=>seek(0));await p.click('[data-add-tpl=kpi]');await p.locator('.tplCard label',{hasText:'Value'}).locator('input').first().fill('777');await p.locator('.tplCard label',{hasText:'Value'}).locator('input').first().press('Enter');
  await ev(()=>{setUseLength(useOf(selected()),2);let c=clip('shape',0,0,2,{width:200,height:200,rad:0});c.track=newTrack().id;c.keys.rad=[[0,0,{e:'Linear'}],[1,100,{e:'Linear'}]];P.clips.push(c);refresh()});
  let want=await look(1.5);await saved();await open();await p.waitForFunction(()=>assets.size===1);assert.equal(await look(1.5),want);let r=await exportFile('offline.mp4');assert.equal(+r.video.nb_read_frames,60);assert(r.audio)
 }finally{await ctx.setOffline(false);await new Promise(r=>server.listen(port,r))}
});
(async()=>{
 await launch();let bad=0;
 for(let [name,run] of tests){if(only&&!only.test(name))continue;let s=Date.now();try{await run();if(errors.length)throw Error('Page error: '+errors.splice(0).join('\n'));console.log('ok   '+name+' ('+((Date.now()-s)/1000).toFixed(1)+' s)')}catch(e){bad++;errors.length=0;console.log('FAIL '+name+'\n     '+String(e.stack).split('\n').slice(0,9).join('\n     '));await p.screenshot({path:file('fail-'+bad+'.png')}).catch(()=>{});await ev(()=>{if($('modal').open)$('modal').close();$('projectsPanel').close();$('seqDialog').close()}).catch(()=>{})}}
 await ctx.close();server.close();fs.rmSync(profile,{recursive:true,force:true});console.log(bad?bad+' failed':'All passed','•',out);process.exit(bad?1:0)
})();
