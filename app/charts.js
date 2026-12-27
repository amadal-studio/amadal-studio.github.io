'use strict';
// Data layers. The geometry always comes from the numbers in c.data, so editing a value redraws the chart.
const CHARTS={bar:'Horizontal bars',column:'Columns',donut:'Donut',pie:'Pie',line:'Line'};
KIND.chart={width:['Width px',1200,40,8000],height:['Height px',560,40,8000],grow:['Build %',100,0,100],thick:['Thickness %',62,5,100]};
for(let k of ['image','video'])KIND[k]={boxW:['Frame width px',0,0,8000],boxH:['Frame height px',0,0,8000],panX:['Framing X %',50,-100,200],panY:['Framing Y %',50,-100,200],zoom:['Framing zoom %',100,10,1000],round:['Corner radius',0,0,4000]};
// Checked for colour-blind separation and contrast on a dark ground, in this order.
const PALETTE=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef','#eb6263'];
// One series has one colour; slices each need their own.
const dataColor=(c,i)=>c.data[i].color||(['pie','donut'].includes(c.chart)?PALETTE[i%PALETTE.length]:c.hot||PALETTE[0]);
const hexColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const validData=d=>Array.isArray(d)&&d.length>0&&d.length<=24&&d.every(a=>a&&typeof a.label==='string'&&a.label.length<=120&&finite(a.value)&&(a.color===undefined||hexColor(a.color)));
const showNumber=(c,v)=>(c.pre||'')+v.toLocaleString('en-US',{minimumFractionDigits:c.dec||0,maximumFractionDigits:c.dec||0})+(c.unit||'');
function chartSpread(c,n){let part=val(c,'grow')/100,soft=Math.min(n,2.6);return i=>{let q=clamp((part*(n-1+soft)-i)/soft);return 1-(1-q)**3}}
function drawChart(c,w,h){
 let d=c.data,n=d.length,step=chartSpread(c,n),ink=i=>dataColor(c,i),size=c.size,text=(s,x,y,align='center',wide,bold=true)=>{g.font=(bold?'bold ':'')+fontOf(c,size).replace(/^\S+ /,'');g.textAlign=align;g.direction=RTL.test(s)?'rtl':'ltr';g.fillText(s,x,y,wide)};
 let L=-w/2,T=-h/2,alpha=g.globalAlpha,thick=val(c,'thick')/100,max=Math.max(c.max||0,...d.map(a=>a.value)),min=Math.min(0,...d.map(a=>a.value)),span=max-min||1;
 g.textBaseline='middle';
 if(c.chart==='bar'){
  g.font=fontOf(c);let names=Math.min(w*.34,Math.max(...d.map(a=>g.measureText(a.label).width))+size*.7),nums=Math.max(...d.map(a=>g.measureText(showNumber(c,a.value)).width))+size*.6,room=w-names-nums,row=h/n,base=L+names+room*(-min/span);
  d.forEach((a,i)=>{let e=step(i),y=T+row*(i+.5),bh=row*thick,len=a.value/span*room*e;if(e<=0)return;
   g.fillStyle=c.color;g.globalAlpha=alpha*e;text(a.label,L+names-size*.7,y,'right',names-size*.7);g.globalAlpha=alpha;
   g.globalAlpha=alpha*.13;g.fillRect(L+names,y-bh/2,room,bh);g.globalAlpha=alpha;
   g.fillStyle=ink(i);g.beginPath();g.roundRect(Math.min(base,base+len),y-bh/2,Math.max(1,Math.abs(len)),bh,Math.min(bh*.22,14));g.fill();
   g.fillStyle=c.color;text(showNumber(c,a.value*e),Math.max(base,base+len)+size*.35,y,'left')});return
 }
 if(c.chart==='column'){
  let foot=size*1.7,top=size*1.6,room=h-foot-top,col=w/n,zero=T+top+room*(max/span);
  g.fillStyle=c.color;g.globalAlpha=alpha*.35;g.fillRect(L,zero,w,Math.max(2,size*.05));g.globalAlpha=alpha;
  d.forEach((a,i)=>{let e=step(i),x=L+col*(i+.5),bw=col*thick,len=a.value/span*room*e;if(e<=0)return;
   g.fillStyle=ink(i);g.beginPath();g.roundRect(x-bw/2,Math.min(zero,zero-len),bw,Math.max(1,Math.abs(len)),Math.min(bw*.12,14));g.fill();
   g.fillStyle=c.color;text(showNumber(c,a.value*e),x,Math.min(zero,zero-len)-size*.8,'center',col*.96);g.globalAlpha=alpha*e;text(a.label,x,T+h-foot*.45,'center',col*.94,false);g.globalAlpha=alpha});return
 }
 if(c.chart==='pie'||c.chart==='donut'){
  let total=d.reduce((s,a)=>s+Math.max(0,a.value),0)||1,part=val(c,'grow')/100,e=1-(1-part)**3,tall=h>w*.85,line=size*1.9,r=tall?Math.min(w*.42,(h-line*n-size)/2):Math.min(h/2,w*.27),x=tall?0:L+r,cy=tall?T+r:0,list=tall?-w*.3:x+r+size*1.4,at=-Math.PI/2;
  d.forEach((a,i)=>{
   let turn=Math.max(0,a.value)/total*Math.PI*2*e,gap=n>1?Math.min(turn/4,1.5/r):0;if(turn>0){g.fillStyle=ink(i);g.beginPath();g.arc(x,cy,r,at+gap,at+turn-gap);if(c.chart==='donut')g.arc(x,cy,r*(1-thick*.6),at+turn-gap,at+gap,true);else g.lineTo(x,cy);g.closePath();g.fill();
    if(c.chart==='pie'&&turn>.32){let m=at+turn/2;g.fillStyle='#10151e';g.globalAlpha=alpha*clamp(part*2-1);text(Math.round(a.value/total*100)+'%',x+Math.cos(m)*r*.66,cy+Math.sin(m)*r*.66);g.globalAlpha=alpha}}
   at+=turn;let q=step(i),y=tall?cy+r+size*1.6+i*line:(i-(n-1)/2)*Math.min(h/n,line);g.globalAlpha=alpha*q;g.fillStyle=ink(i);g.beginPath();g.arc(list,y,size*.36,0,7);g.fill();g.fillStyle=c.color;text(a.label+'  '+showNumber(c,a.value*q),list+size*.8,y,'left',w/2-list-size*.8);g.globalAlpha=alpha
  });
  if(c.chart==='donut'){g.fillStyle=c.color;let keep=size;size=r*.36;text(showNumber(c,total*e),x,cy,'center',r*1.05);size=keep}return
 }
 let foot=size*1.7,top=size*1.7,room=h-foot-top,part=val(c,'grow')/100,lo=c.zero?min:Math.min(...d.map(a=>a.value)),reach=max-lo||1,pt=d.map((a,i)=>[L+(n>1?w*(.04+.92*i/(n-1)):w/2),T+top+room*(1-(a.value-lo)/reach)]);
 g.strokeStyle=c.color;g.globalAlpha=alpha*.16;g.lineWidth=2;for(let i=0;i<=4;i++){let y=T+top+room*i/4;g.beginPath();g.moveTo(L,y);g.lineTo(L+w,y);g.stroke()}g.globalAlpha=alpha;
 let flat=flatten([{closed:false,pts:pt.map(q=>[...q,0,0,0,0])}]),cut=n>1?cutLines(flat,0,Math.max(1e-6,part))[0]:null;
 if(cut){
  g.beginPath();cut.forEach((q,i)=>g[i?'lineTo':'moveTo'](...q));g.strokeStyle=ink(0);g.lineWidth=Math.max(3,size*.2*thick*1.6);g.lineJoin=g.lineCap='round';g.stroke();
  g.lineTo(cut.at(-1)[0],T+top+room);g.lineTo(cut[0][0],T+top+room);g.closePath();g.globalAlpha=alpha*.16;g.fillStyle=ink(0);g.fill();g.globalAlpha=alpha
 }
 pt.forEach(([x,y],i)=>{let reached=n>1?flat.lines[0][i][2]/(flat.total||1):0,q=clamp((part-reached*.94)*16);if(q<=0)return;g.globalAlpha=alpha*q;g.fillStyle=ink(0);g.beginPath();g.arc(x,y,size*.28*q,0,7);g.fill();g.fillStyle=c.color;text(showNumber(c,d[i].value),i&&d[i+1]?.value>d[i].value?x-size*.1:x,y-size*.95,i&&d[i+1]?.value>d[i].value?'right':'center');text(d[i].label,x,T+h-foot*.45,'center',w/n,false)});g.globalAlpha=alpha
}
// Original landscapes that stand in for pictures until real ones are chosen.
const scenes=[];
function sampleScene(n){
 return scenes[n%=6]??=(()=>{
  let c=document.createElement('canvas'),a=c.getContext('2d'),w=c.width=960,h=c.height=640,seed=57+n*991,rand=()=>((seed=seed*16807%2147483647)/2147483647);
  let sky=[['#113444','#397b89','#f3ae78'],['#2b1b47','#8a4a78','#ffb38a'],['#0f3a52','#5fb0c9','#f2efd2'],['#40211f','#b85c3f','#ffd48a'],['#14304a','#4d7fb8','#e9d6c4'],['#0d2b2b','#3f8f7a','#f4e2a0']][n],land=[['#957678','#324b61','#0c2331'],['#6d4a78','#3b2a55','#170f2b'],['#6fa39a','#2f6573','#0e2f3d'],['#a65a3c','#6b2f2a','#2a1215'],['#6d8fb0','#38587a','#122438'],['#5b8f6a','#2b5a4c','#0b2622']][n];
  let q=a.createLinearGradient(0,0,0,h*.75);sky.forEach((s,i)=>q.addColorStop(i/2,s));a.fillStyle=q;a.fillRect(0,0,w,h);a.fillStyle='#fff3cd';a.beginPath();a.arc(w*(.25+rand()*.5),h*.3,h*(.06+rand()*.05),0,7);a.fill();
  land.forEach((s,j)=>{a.fillStyle=s;a.beginPath();a.moveTo(0,h);let d=0,f=rand()*9;for(let x=0;x<=w+4;x+=4){d=d*.93+rand()*16-8;a.lineTo(x,h*(.55+j*.15)-h*.16*Math.abs(Math.cos(x/170+f))+d+h*.04*Math.sin(x/61+f))}a.lineTo(w,h);a.fill()});return c
 })()
}
// Pictures inside a frame of fixed size: cover it, then follow the framing properties.
function drawFramed(c,v,w,h){
 let iw=v.videoWidth||v.naturalWidth||v.width,ih=v.videoHeight||v.naturalHeight||v.height,k=Math.max(w/iw,h/ih)*val(c,'zoom')/100,dw=iw*k,dh=ih*k;
 g.beginPath();g.roundRect(-w/2,-h/2,w,h,val(c,'round'));g.clip();g.drawImage(v,-w/2+(w-dw)*val(c,'panX')/100,-h/2+(h-dh)*val(c,'panY')/100,dw,dh)
}
const emptySlot=c=>c.slot!==undefined&&!c.file;
const dataRows=(d,id,shade=i=>PALETTE[i%PALETTE.length])=>d.map((a,j)=>'<div class=row><input dir=auto '+id+' data-row="'+j+'" data-col=label value="'+esc(a.label)+'" aria-label="Label '+(j+1)+'"><input type=number step=any '+id+' data-row="'+j+'" data-col=value value="'+a.value+'" aria-label="Value '+(j+1)+'"><input type=color '+id+' data-row="'+j+'" data-col=color value="'+(a.color||shade(j))+'" aria-label="Colour '+(j+1)+'"><button '+id+' data-drop-row="'+j+'" title="Remove row" '+(d.length<2?'disabled':'')+'>×</button></div>').join('')+'<button '+id+' data-add-row=1 '+(d.length>=24?'disabled':'')+'>＋ Row</button>';
// The rows after one edit in the table, or null when the new value is not usable.
function editRows(rows,el){
 let d=el.dataset,x=structuredClone(rows),a=x[d.row];
 if(d.addRow)x.push({label:'Item '+(x.length+1),value:Math.round(x.reduce((s,a)=>s+a.value,0)/x.length)});
 else if(d.dropRow!==undefined)x.splice(d.dropRow,1);
 else if(d.col==='value'){if(el.value===''||!finite(+el.value))return null;a.value=+el.value}
 else a[d.col]=el.value.slice(0,120);
 return x
}
function editChart(el){let c=selected(),x=c?.kind==='chart'&&editRows(c.data,el);if(!x)return inspect();remember();c.data=x;refresh()}
const chartCard=(c,input,pick)=>card(c,'Chart',pick('chart','Type',Object.entries(CHARTS))+'<div class=dataRows>Data'+dataRows(c.data,'data-cd=1',i=>dataColor(c,i))+'</div>'+rows(c,['grow'])+'<div class=pair>'+input('size','Font size')+input('color','Text','color')+'<label>Bars and line<input type=color data-k=hot value="'+(c.hot||PALETTE[0])+'"></label></div>','<div class=pair>'+pick('font','Font',fontList(c))+'<label>Unit after numbers<input data-k=unit dir=auto value="'+esc(c.unit||'')+'"></label></div><div class=pair><label>Before numbers<input data-k=pre dir=auto value="'+esc(c.pre||'')+'"></label><label>Decimals<input type=number min=0 max=4 data-k=dec value="'+(c.dec||0)+'"></label></div>'+rows(c,['width','height','thick']));
const newChart=o=>({chart:'bar',color:'#eef4fb',size:40,data:[{label:'Sample A',value:72},{label:'Sample B',value:48},{label:'Sample C',value:31}],keys:{grow:[[0,0,{e:'Linear'}],[1.6,100,{e:'Linear'}]]},...o});
const frameCard=c=>card(c,'Framing',val(c,'boxW')>0?rows(c,['boxW','boxH','panX','panY','zoom','round']):'<div class=row><button data-boxed=1>Use a fixed frame</button><small>Crop inside a frame, then pan and zoom</small></div>','',val(c,'boxW')>0);
