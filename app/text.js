'use strict';
// Titles and counters. Connected scripts are never cut inside a word: Arabic is animated by word or line,
// and typing redraws the visible part of the line so letters keep joining as they would on a keyboard.
Object.assign(KIND,{
 text:{reveal:['Reveal %',100,0,100],spacing:['Letter spacing px',0,-40,300],lead:['Line height %',122,60,300],wrap:['Wrap width px',0,0,8000]},
 counter:{spacing:['Letter spacing px',0,-40,300]}
});
const ARABIC=/[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/,RTL=/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const FONTS={'':'Segoe UI (default)','Arial':'Arial','Georgia':'Georgia','Times New Roman':'Times New Roman','Tahoma':'Tahoma','Verdana':'Verdana','Trebuchet MS':'Trebuchet MS','Impact':'Impact','Consolas':'Consolas','Sakkal Majalla':'Sakkal Majalla (Arabic)','Traditional Arabic':'Traditional Arabic','Ebrima':'Ebrima (Tifinagh)'};
const REVEAL_BY={word:'Words',line:'Lines',char:'Letters'},REVEAL_AS={rise:'Rise',mask:'Slide under a mask',fade:'Fade',type:'Type',caption:'Caption highlight'};
const cleanFont=f=>String(f).replace(/["\\;{}<>]/g,'');
const fontOf=(c,size=c.size)=>(c.weight||'bold')+' '+size+'px '+(c.font?'"'+cleanFont(c.font)+'",':'')+'"Segoe UI",Arial'+(c.font?',"Noto Sans Arabic","Noto Sans Tifinagh",Ebrima,sans-serif':'');
const splitLetters=(()=>{let s=window.Intl?.Segmenter&&new Intl.Segmenter();return str=>s?[...s.segment(str)].map(a=>a.segment):[...str]})();
const plainText=c=>!c.text.includes('\n')&&val(c,'reveal')>=100&&c.as!=='caption'&&!val(c,'spacing')&&!val(c,'wrap')&&(c.align||'center')==='center';

function counterText(c,part=val(c,'count')){
 let low=c.low||0,v=low+(c.value-low)*part/100;
 if(c.format==='time'){let s=Math.max(0,c.low>c.value?Math.ceil(v-1e-6):Math.floor(v+1e-6)),h=Math.floor(s/3600);v=(h?h+':'+String(Math.floor(s/60)%60).padStart(2,'0'):String(Math.floor(s/60)).padStart(2,'0'))+':'+String(s%60).padStart(2,'0')}
 else v=(c.dec?v:Math.round(v)).toLocaleString('en-US',{minimumFractionDigits:c.dec||0,maximumFractionDigits:c.dec||0,useGrouping:c.group!==false});
 return (c.pre||'')+v+(c.tight?c.text:' '+c.text)
}
// Lines of text with their widths, in the font already set on g.
function textLines(c){
 let max=val(c,'wrap'),out=[];
 for(let raw of c.text.split('\n')){
  if(!max){out.push(raw);continue}
  let line='';for(let w of raw.split(' ')){let next=line?line+' '+w:w;if(line&&g.measureText(next).width>max){out.push(line);line=w}else line=next}
  out.push(line)
 }
 return out
}
function setType(c){
 g.font=fontOf(c);let gap=val(c,'spacing');g.letterSpacing=gap&&!ARABIC.test(c.text||'')?gap+'px':'0px'
}
function textSize(c,W){
 g.save();setType(c);let size;
 if(c.kind==='counter')size=[Math.min(.94*W,Math.max(g.measureText(counterText(c,100)).width,c.low||c.format?g.measureText(counterText(c,0)).width:0))||1,c.size*1.3];
 else if(plainText(c))size=[Math.min(.94*W,g.measureText(c.text).width)||1,c.size*1.3];
 else{let lines=textLines(c);size=[Math.max(1,val(c,'wrap'),...lines.map(l=>g.measureText(l).width)),(lines.length-1)*c.size*val(c,'lead')/100+c.size*1.3]}
 g.restore();return size
}
// Words of a line from its reading start, with their place from the left. Left-to-right runs inside Arabic keep their order.
function placeWords(line,x,width,rtl){
 let words=line.split(' '),space=g.measureText(' ').width,list=words.map((s,i)=>({s,i,w:g.measureText(s).width}));
 if(!rtl){let at=x;for(let a of list){a.x=at;at+=a.w+space}return list}
 let at=x+width;
 for(let i=0;i<list.length;){
  let j=i;if(!RTL.test(list[i].s))while(j+1<list.length&&!RTL.test(list[j+1].s))j++;
  let run=list.slice(i,j+1),w=run.reduce((s,a)=>s+a.w,0)+space*(run.length-1),u=at-w;
  for(let a of run){a.x=u;u+=a.w+space}
  at-=w+space;i=j+1
 }
 return list
}
function drawText(c,w,h,k,W){
 setType(c);g.textBaseline='middle';let plain=c.kind==='text'&&plainText(c);
 if(c.shade!==false){g.shadowColor='#00101fad';g.shadowBlur=23*k;g.shadowOffsetY=6*k}
 if(c.kind==='counter'){
  g.textAlign=c.align||'center';g.direction='ltr';let x=c.align==='left'?-w/2:c.align==='right'?w/2:0;
  if(c.format==='odo')return drawOdometer(c,x);
  g.fillText(counterText(c),x,0,W*.94);return
 }
 let rtl=RTL.test(c.text);g.direction=plain?(/[ء-ي]/.test(c.text)?'rtl':'ltr'):rtl?'rtl':'ltr';
 if(plain){g.textAlign='center';g.fillText(c.text,0,0,W*.94);return}
 g.textAlign='left';
 let lines=textLines(c),step=c.size*val(c,'lead')/100,align=c.align||'center',part=val(c,'reveal')/100,as=c.as||'rise',by=c.by||'word',ink=g.fillStyle;
 let rows=lines.map((s,i)=>{let lw=g.measureText(s).width,right=lineRtl(s,rtl);return {s,w:lw,rtl:right,y:(i-(lines.length-1)/2)*step,x:align==='center'?-lw/2:(align==='left')!==right?-w/2:w/2-lw}});
 if(as==='type'){
  let total=rows.reduce((n,r)=>n+splitLetters(r.s).length,0),left=Math.round(part*total),caret=null;
  for(let r of rows){
   let letters=splitLetters(r.s),n=Math.min(left,letters.length),s=letters.slice(0,n).join('');left-=n;
   g.direction=r.rtl?'rtl':'ltr';let sw=g.measureText(s).width;if(n)g.fillText(s,r.rtl?r.x+r.w-sw:r.x,r.y);
   if(!caret||n)caret=[r.rtl?r.x+r.w-sw-c.size*.12:r.x+sw+c.size*.05,r.y]
  }
  // The cursor blinks while the text is at rest.
  if(c.caret&&caret&&((part>0&&part<1)||(t%1)<.55)){g.shadowColor='transparent';g.fillStyle=c.hot||ink;g.fillRect(caret[0],caret[1]-c.size*.5,Math.max(2,c.size*.06),c.size)}
  return
 }
 let units=[];
 for(let r of rows){
  g.direction=r.rtl?'rtl':'ltr';
  if(by==='line')units.push({s:r.s,x:r.x,y:r.y,w:r.w,rtl:r.rtl});
  else for(let a of placeWords(r.s,r.x,r.w,r.rtl)){
   if(by==='char'&&!ARABIC.test(a.s)){let x=a.x;for(let ch of splitLetters(a.s)){let cw=g.measureText(ch).width;units.push({s:ch,x,y:r.y,w:cw,rtl:r.rtl});x+=cw}}
   else units.push({s:a.s,x:a.x,y:r.y,w:a.w,rtl:r.rtl})
  }
 }
 let n=units.length,soft=Math.min(n,3.2),alpha=g.globalAlpha;
 units.forEach((a,i)=>{
  if(!a.s)return;
  let q=clamp((part*(n-1+soft)-i)/soft),e=1-(1-q)**3;
  g.save();g.direction=RTL.test(a.s)||a.rtl&&!/\w/.test(a.s)?'rtl':'ltr';
  if(as==='caption'){
   let now=part>0&&part<1&&i===Math.min(n-1,Math.floor(part*n));
   if(now){g.save();g.shadowColor='transparent';g.fillStyle=c.hot||'#ffcb63';g.beginPath();g.roundRect(a.x-c.size*.14,a.y-c.size*.62,a.w+c.size*.28,c.size*1.2,c.size*.18);g.fill();g.restore();g.fillStyle='#10151e';g.shadowColor='transparent'}
   else g.globalAlpha=alpha*(part*n>i?1:.62);
   g.fillText(a.s,a.x,a.y)
  }else if(q>0){
   if(as==='mask'){g.beginPath();g.rect(a.x-c.size*.3,a.y-c.size*.72,a.w+c.size*.6,c.size*1.46);g.clip();g.fillText(a.s,a.x,a.y+(1-e)*c.size*1.45)}
   else{g.globalAlpha=alpha*e;g.fillText(a.s,a.x,a.y+(as==='rise'?(1-e)*c.size*.55:0))}
  }
  g.restore()
 })
}
const lineRtl=(s,all)=>RTL.test(s)||all&&!/[A-Za-z\u2d30-\u2d7f]/.test(s);
// Digits on rolling wheels. A wheel turns while every wheel to its right passes from 9 to 0.
function drawOdometer(c,x){
 let low=c.low||0,v=Math.max(0,low+(c.value-low)*val(c,'count')/100),digits=Math.max(String(Math.floor(Math.max(low,c.value))).length,c.digits||0),dw=g.measureText('0').width,h=c.size*1.12;
 let cells=[];for(let i=digits-1;i>=0;i--){cells.push(i);if(i&&i%3===0&&c.group!==false)cells.push(',')}
 let cw=g.measureText(',').width,pre=c.pre||'',post=c.text?(c.tight?'':' ')+c.text:'',pw=g.measureText(pre).width,sw=g.measureText(post).width,width=pw+sw+cells.reduce((s,a)=>s+(a===','?cw:dw),0),at=g.textAlign==='left'?x:g.textAlign==='right'?x-width:x-width/2;
 g.textAlign='left';if(pre)g.fillText(pre,at,0);at+=pw;
 for(let i of cells){
  if(i===','){g.fillText(',',at,0);at+=cw;continue}
  let unit=10**i,below=v%unit,turn=i?Math.max(0,below-(unit-1)):v%1,digit=Math.floor(v/unit)%10;
  g.save();g.beginPath();g.rect(at-dw*.04,-h/2,dw*1.08,h);g.clip();g.fillText(digit,at,-turn*h);g.fillText((digit+1)%10,at,(1-turn)*h);g.restore();at+=dw
 }
 if(post)g.fillText(post,at,0)
}
