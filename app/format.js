'use strict';
// Each sequence has its own size, frame rate and background: {w, h, fps, bg}. Times are always seconds,
// so changing the frame rate never moves anything; the rate decides which instants exist on the grid.
const RATES=[24,25,30,50,60];
const FORMATS={hd:['Full HD Landscape',1920,1080],vertical:['Full HD Vertical',1080,1920],square:['Square',1080,1080],social:['Social 4:5',1080,1350],uhd:['UHD 4K Landscape',3840,2160],uhdv:['UHD 4K Vertical',2160,3840]};
const RATIOS={land:[16,9],port:[9,16],sq:[1,1],four:[4,5]};
const even=n=>Math.round(n/2)*2,validSide=n=>Number.isInteger(n)&&n>=64&&n<=4096&&n%2===0;
const ratioName=(w,h)=>Object.keys(RATIOS).find(k=>Math.abs(w/h-RATIOS[k][0]/RATIOS[k][1])<.003)||'custom';
const aspect=(w,h)=>{let k=ratioName(w,h);if(k!=='custom')return RATIOS[k].join(':');let g=(a,b)=>b?g(b,a%b):a,d=g(w,h);return w/d<100&&h/d<100?w/d+':'+h/d:(w/h).toFixed(2)+':1'};
const sizeOf=page=>page.ratio==='port'?[1080,1920]:page.ratio==='sq'?[1080,1080]:[1920,1080];

// Sequences made before 0.10 had a fixed 30 fps and one of three sizes. A nested one was drawn in the frame
// of the sequence around it, whatever its own size; clips that relied on this keep doing so.
function upgradeFormats(pages){
 let old=new Set(pages.filter(p=>!p.w));
 for(let p of pages){
  let [w,h]=sizeOf(p);
  if(!validSide(p.w)||!validSide(p.h)){p.w=w;p.h=h}
  if(!RATES.includes(p.fps))p.fps=30;
  if(typeof p.bg!=='string'||!/^#[0-9a-f]{6}$/i.test(p.bg))p.bg=null;
  p.ratio=ratioName(p.w,p.h)
 }
 for(let p of pages)for(let c of p.clips)if(c.ref){
  let child=pages.find(q=>q.sid===c.ref);
  if(child&&(old.has(p)||old.has(child))&&(child.w!==p.w||child.h!==p.h))c.frame??='parent'
 }
}
const formatOf=({w,h,fps,bg,ratio})=>({w,h,fps,bg,ratio});
const formatText=p=>p.w+' × '+p.h+'   /   '+p.fps+' fps';
// A nested sequence keeps its own frame rate: the parent shows the child frame that is current at that moment.
const childTime=(child,u)=>child.fps===P.fps?u:Math.floor(u*child.fps+1e-3)/child.fps;

/* ---------- timecode ---------- */
function stamp(u,rate=fps()){let n=Math.round(u*rate),s=Math.floor(n/rate);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+':'+String(n%rate).padStart(2,'0')}
// Accepts 1:02:15 (minutes, seconds, frames), 1:02, 2.5 (seconds), 40f (frames) and +10 or -10 (frames from here).
function readTime(text,now=t){
 text=text.trim().replace(/;/g,':');let m;
 if(m=/^([+-])(\d+)f?$/i.exec(text))return now+(m[1]+m[2])/fps();
 if(m=/^(\d+)f$/i.exec(text))return m[1]/fps();
 if(/^\d+([.,]\d+)?$/.test(text))return +text.replace(',','.');
 if(m=/^(\d+):(\d{1,2})(?:[:.](\d{1,2}))?$/.exec(text))return m[1]*60+ +m[2]+(m[3]||0)/fps();
 return null
}
function timeField(el,go){
 el.onfocus=()=>el.select();
 el.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){let u=readTime(el.value);if(u==null)say('Use m:ss:frames, seconds, or +10 for frames');else go(u);el.blur()}else if(e.key==='Escape')el.blur()};
 el.onblur=()=>draw()
}

/* ---------- New Sequence and Sequence Settings ---------- */
let seqEdit=false;
const seqBox=$('seqDialog'),seqField=k=>$('sq'+k);
const seqDefault=()=>{try{let d=JSON.parse(localStorage.getItem('amadal-sequence'));if(validSide(d?.w)&&validSide(d.h)&&RATES.includes(d.fps))return {w:d.w,h:d.h,fps:d.fps,bg:d.bg||null}}catch{}return {w:1920,h:1080,fps:30,bg:null}};
function sequenceDialog(settings=false){
 pause();endTitle(true);$('items').hidden=true;seqEdit=settings;
 let f=settings?formatOf(P):seqDefault();
 $('seqTitle').textContent=settings?'Sequence Settings':'New Sequence';seqField('Go').textContent=settings?'Apply':'Create sequence';
 let n=P.tabs.length+1,name;do name='Sequence '+String(++n).padStart(2,'0');while([P,...P.tabs].some(s=>s.sequence===name));
 seqField('Name').value=settings?P.sequence:name;
 let media=P.media.filter(m=>m.kind!=='audio'&&assets.has(m.key));
 seqField('Preset').innerHTML=Object.entries(FORMATS).map(([k,[label,w,h]])=>'<option value="'+k+'">'+label+' · '+w+' × '+h+'</option>').join('')+(media.length?'<optgroup label="Match media">'+media.map(m=>'<option value="'+esc('media:'+m.key)+'">'+esc(m.name)+'</option>').join('')+'</optgroup>':'')+'<option value=custom>Custom</option>';
 seqField('Rate').innerHTML=RATES.map(r=>'<option value='+r+'>'+r+' fps</option>').join('');
 seqField('W').value=f.w;seqField('H').value=f.h;seqField('Rate').value=f.fps;seqField('Clear').checked=!f.bg;seqField('Color').value=f.bg||'#090b10';
 seqField('Default').checked=false;seqField('DefaultRow').hidden=settings;seqField('Snap').checked=false;
 seqCheck();seqBox.showModal();seqField('Name').select()
}
const seqValue=()=>({w:+seqField('W').value,h:+seqField('H').value,fps:+seqField('Rate').value,bg:seqField('Clear').checked?null:seqField('Color').value});
const offGrid=rate=>P.clips.flatMap(c=>[c.start,c.start+c.len]).filter(u=>Math.abs(u*rate-Math.round(u*rate))>.01).length;
function seqCheck(){
 let f=seqValue(),ok=validSide(f.w)&&validSide(f.h),keep=seqField('Preset').value;
 if(!keep.startsWith('media:'))seqField('Preset').value=Object.keys(FORMATS).find(k=>FORMATS[k][1]===f.w&&FORMATS[k][2]===f.h)||'custom';
 seqField('Aspect').textContent=ok?aspect(f.w,f.h):'—';seqField('Color').disabled=seqField('Clear').checked;
 let note=ok?'':'Width and height must be even whole numbers from 64 to 4096.',off=seqEdit&&f.fps!==P.fps?offGrid(f.fps):0;
 if(ok&&seqEdit){
  if(f.fps!==P.fps)note='Clips, keys and sound keep their exact times.'+(off?' '+off+' clip edges fall between '+f.fps+' fps frames.':'');
  if(f.w!==P.w||f.h!==P.h)note+=(note?' ':'')+'Layers keep their pixel sizes and their relative positions.'
 }
 seqField('SnapRow').hidden=!off;seqField('Note').textContent=note;seqField('Go').disabled=!ok;return ok
}
async function matchMedia(key){
 let a=assets.get(key),w=a.el.videoWidth||a.el.naturalWidth,h=a.el.videoHeight||a.el.naturalHeight,k=Math.min(1,4096/Math.max(w,h));
 seqField('W').value=Math.max(64,even(w*k));seqField('H').value=Math.max(64,even(h*k));seqCheck();
 if(a.kind!=='video')return;
 try{
  a.fps??=await (async()=>{let input=await openMedia(a.file);try{return (await (await input.getPrimaryVideoTrack()).computePacketStats(120)).averagePacketRate}finally{input.dispose?.()}})();
  if(seqField('Preset').value!=='media:'+key)return;
  let best=RATES.reduce((x,y)=>Math.abs(y-a.fps)<Math.abs(x-a.fps)?y:x);seqField('Rate').value=best;seqCheck();
  seqField('Note').textContent='Source: '+w+' × '+h+', '+num(a.fps)+' fps.'+(Math.abs(best-a.fps)>.2?' Nearest supported rate: '+best+' fps.':'')
 }catch{seqField('Note').textContent='The frame rate of this file could not be read. Choose one.'}
}
seqField('Preset').onchange=e=>{let v=e.target.value,f=FORMATS[v];if(v.startsWith('media:'))return matchMedia(v.slice(6));if(f){seqField('W').value=f[1];seqField('H').value=f[2]}else seqField('W').focus();seqCheck()};
for(let k of ['W','H'])seqField(k).oninput=()=>{seqField('Preset').value='custom';seqCheck()};
seqField('Swap').onclick=()=>{[seqField('W').value,seqField('H').value]=[seqField('H').value,seqField('W').value];seqField('Preset').value='custom';seqCheck()};
seqField('Rate').onchange=seqField('Clear').onchange=seqCheck;seqField('Cancel').onclick=()=>seqBox.close();
$('seqForm').onsubmit=e=>{
 e.preventDefault();if(!seqCheck())return;
 let f=seqValue(),name=seqField('Name').value.trim()||'Sequence';f.ratio=ratioName(f.w,f.h);seqBox.close();
 if(!seqEdit){
  if(seqField('Default').checked)try{localStorage.setItem('amadal-sequence',JSON.stringify(f))}catch{}
  swap(0,name,f);return say(name+' • '+formatText(P))
 }
 let snap=seqField('Snap').checked&&!seqField('SnapRow').hidden;
 remember();Object.assign(P,f,{sequence:name});
 if(snap)for(let c of P.clips){let a=round(c.start),b=Math.max(a+tick(),round(c.start+c.len));c.start=a;c.len=c.limit?Math.min(b-a,(c.limit-c.offset)*100/c.rate):b-a}
 t=round(t);refresh();say('Sequence settings changed')
};
$('ratio').onchange=e=>{
 let r=RATIOS[e.target.value];if(!r){$('ratio').value=P.ratio;return sequenceDialog(true)}
 let s=Math.min(P.w,P.h);remember();[P.w,P.h]=r[0]>=r[1]?[even(s*r[0]/r[1]),s]:[s,even(s*r[1]/r[0])];P.ratio=e.target.value;refresh()
};
$('seqSet').onclick=()=>sequenceDialog(true);
