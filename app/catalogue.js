'use strict';
// The built-in templates. Each one is a function of the frame size that lists ordinary layers from back to front,
// so 16:9 and 9:16 get their own layout. Text, numbers and pictures here are samples, not facts.
const BUILTINS=[];
const DARK={bg:'#101a28',ink:'#f4f7fb',hot:'#5cc8f2',soft:'#1d2c40'},PAPER={bg:'#f1ebe0',ink:'#22262e',hot:'#c4502f',soft:'#ddd3c2'},NIGHT={bg:'#171226',ink:'#f7f1ff',hot:'#ffb454',soft:'#2b2342'},PINE={bg:'#0f2421',ink:'#eef6ee',hot:'#f0c04f',soft:'#1b3a35'},WINE={bg:'#2a1320',ink:'#fff3ea',hot:'#ff8a6b',soft:'#432234'};
// Keys as [time, value] pairs. One easing serves the whole list unless a pair brings its own.
const EASE={out:{e:'Bezier',b:[.16,1,.3,1]},in:{e:'Bezier',b:[.7,0,.84,0]},both:{e:'Bezier',b:[.65,0,.35,1]},over:{e:'Bezier',b:[.34,1.56,.64,1]},line:{e:'Linear'},hold:{e:'Hold'}};
const seq=(list,ease='out')=>list.map(([at,v,e])=>[at,v,structuredClone(EASE[e||ease])]);
// The variables and layers of one template. "to" names its targets as layer.field, or [layer.field, multiply, add].
function design(x,theme){
 let {W,H,u,add}=x,on=(name,label,type,value,to,o={})=>add(name,label,type,value,{...o,to:[].concat(typeof to==='string'||Array.isArray(to[0])?[to].flat(Array.isArray(to[0])?1:0):to).map(q=>{let [s,mul,plus]=[].concat(q),i=s.indexOf('.');return {part:s.slice(0,i),path:s.slice(i+1),...(mul!==undefined?{mul}:{}),...(plus!==undefined?{add:plus}:{})}})});
 let layers=[],put=(kind,part,o)=>{layers.push({kind,part,...o});return part},px=v=>v*100/W,py=v=>v*100/H;
 let d={...x,layers,on,px,py,c:theme,
  // Positions are percent of the frame; sizes are pixels at 1080 on the short side.
  T:(part,text,size,x,y,o={})=>put('text',part,{text,size:Math.round(size*u),x,y,color:theme.ink,shade:false,label:part.replace(/_/g,' '),...o,...(o.wrap?{wrap:o.wrap*W/100}:{})}),
  N:(part,value,size,x,y,o={})=>put('counter',part,{value,text:'',tight:true,size:Math.round(size*u),x,y,color:theme.ink,shade:false,label:part,keys:{count:seq([[.2,0],[1.8,100]])},...o}),
  S:(part,shape,w,h,x,y,o={})=>put('shape',part,{...newShape(shape,{width:w*u,height:h*u}),color:theme.hot,x,y,label:part.replace(/_/g,' '),...o}),
  I:(part,slot,w,h,x,y,o={})=>put('image',part,{slot,boxW:w,boxH:h,x,y,label:part.replace(/_/g,' '),...o}),
  // A path drawn in the coordinates of the frame.
  D:(part,paths,o={})=>{if(typeof paths==='string')paths=parsePath(paths);let [[l,r],[a,b]]=bounds(paths),cx=(l+r)/2,cy=(a+b)/2,w=Math.max(6,r-l),h=Math.max(6,b-a);return put('shape',part,{...newShape('path',{width:w,height:h,base:[w,h],paths:paths.map(p=>({closed:!!p.closed,pts:p.pts.map(q=>[q[0]-cx,q[1]-cy,...q.slice(2)])}))}),x:px(cx),y:py(cy),color:theme.hot,line:theme.hot,lw:8*u,cap:'round',label:part.replace(/_/g,' '),...o})},
  C:(part,chart,data,w,h,x,y,o={})=>put('chart',part,{...newChart({chart,data:data.map(([label,value])=>({label,value})),hot:theme.hot}),color:theme.ink,size:Math.round(38*u),width:w,height:h,x,y,label:'Chart',keys:{grow:seq([[.4,0],[2.2,100]],'line')},...o}),
  back:()=>put('shape','ground',{...newShape('rect',{width:W,height:H}),color:theme.bg,x:50,y:50,label:'Background'}),
  text:(part,label)=>{let l=layers.find(a=>a.part===part);on(part,label||l.label[0].toUpperCase()+l.label.slice(1),'text',l.text,[part+'.text'])},
  // Colours, background and type go last in every template and are the fields a brand kit can fill.
  look:(ink,hot,o={})=>{
   if(ink)on('ink','Text colour','color',theme.ink,ink.map(s=>s.includes('.')?s:s+'.color'),{brand:'text'});
   if(hot)on('hot',o.hot||'Accent colour','color',theme.hot,hot.map(s=>s.includes('.')?s:s+'.color'),{brand:'accent'});
   if(o.soft)on('soft','Panel colour','color',theme.soft,o.soft.map(s=>s.includes('.')?s:s+'.color'),{brand:'primary'});
   if(layers.some(a=>a.part==='ground')){on('bg','Background colour','color',theme.bg,['ground.color'],{brand:'background'});on('bgA','Background %','number',100,['ground.fillA'],{min:0,max:100})}
   if(o.font)on('font','Title font','font',layers.find(a=>a.part===o.font[0]).font||'',o.font.map(s=>s+'.font'),{brand:'titleFont'});
   let rest=layers.filter(l=>['text','counter','chart'].includes(l.kind)&&!l.font&&!o.font?.includes(l.part));if(rest.length)on('body','Body font','font','',rest.map(l=>l.part+'.font'),{brand:'bodyFont'});
   return layers
  }
 };
 return d
}
const template=(id,cat,name,len,tags,theme,build,o={})=>BUILTINS.push({id,cat,name,len,tags,ver:1,...o,build:x=>build(design(x,theme))});

/* ---------- 1–10 numbers ---------- */
template('kpi','num','Count-up metric',4.5,'kpi counter growth result',DARK,d=>{
 let {W,H,u,S,N,T}=d;d.back();
 S('rule','rect',10,250,50-d.px(470*u),50,{rad:5*u,keys:{height:seq([[0,1],[.7,250*u]])}});
 let x=50+d.px(20*u),o={align:'left',wrap:d.px(880*u)};
 T('title','Monthly views',46,x,50-d.py(125*u),{...o,weight:'600',as:'mask',by:'line',keys:{reveal:seq([[.2,0],[.9,100]],'line')}});
 N('metric',128400,190,x-d.px(440*u),50,{align:'left',ax:0,keys:{count:seq([[.25,0],[2.1,100]])},fx:[['Rise',.2,.6,{offset:50}]]});
 T('note','Sample data • change me',34,x,50+d.py(130*u),{...o,weight:'normal',fx:[['Fade',1.5,.5]]});
 d.text('title');d.on('value','Value','number',128400,['metric.value']);d.on('unit','After the number','text','',['metric.text']);d.on('pre','Before the number','text','',['metric.pre']);d.on('dec','Decimals','number',0,['metric.dec'],{min:0,max:3});d.text('note','Note');
 return d.look(['title','metric','note'],['rule'],{font:['title','metric']})
});
template('timer','num','Countdown timer',5,'clock seconds time quiz',NIGHT,d=>{
 let {S,N,T}=d;d.back();
 S('dial','ellipse',620,620,50,48,{fillA:0,line:d.c.soft,lw:26*d.u});
 S('left','ellipse',620,620,50,48,{fillA:0,line:d.c.hot,lw:26*d.u,keys:{to:seq([[0,100],[5,0]],'line')}});
 N('time',0,170,50,48,{low:5,format:'time',keys:{count:seq([[0,0],[5,100]],'line')}});
 T('title','Starting in',44,50,48-d.py(130*d.u),{weight:'600',fx:[['Fade',0,.4]]});
 d.text('title');d.on('from','Count from (s)','number',5,['time.low'],{min:1,max:36000,len:true});
 return d.look(['title','time'],['left.line'],{soft:['dial.line'],font:['time']})
},{poster:1.6});
template('odometer','num','Rolling odometer',4,'digits mechanical counter mileage',PAPER,d=>{
 let {S,N,T,u}=d;d.back();
 S('plate','rect',1000,300,50,50,{rad:28*u,color:'#22262e',fx:[['Unfold',0,.5]]});
 S('shine','rect',1000,3,50,50,{rad:0,color:'#ffffff',fillA:16,fx:[['Fade',.5,.3]]});
 N('reading',193742,210,50,50,{format:'odo',group:true,color:'#f7f1e6',digits:6,keys:{count:seq([[.3,0],[2.6,100]],'both')},fx:[['Fade',.2,.3]]});
 T('title','Kilometres travelled',50,50,50-d.py(225*u),{fx:[['Drop',.3,.6,{offset:-60}]]});
 T('note','Sample reading',34,50,50+d.py(215*u),{weight:'normal',color:d.c.hot,fx:[['Fade',1,.5]]});
 d.text('title');d.on('value','Final number','number',193742,['reading.value'],{min:0,max:999999999});d.on('low','Start number','number',0,['reading.low'],{min:0});d.on('unit','Unit','text','',['reading.text']);d.text('note','Note');
 d.on('plate','Plate colour','color','#22262e',['plate.color'],{brand:'primary'});return d.look(['title'],['note'],{font:['title']})
});
template('progress-bar','num','Progress bar',4,'percent loading goal',PINE,d=>{
 let {S,N,T,u,tall}=d,w=tall?860:1240;d.back();let l=50-d.px(w/2*u),r=50+d.px(w/2*u);
 S('rail','line',w,6,50,55,{line:d.c.soft,lw:54*u,width:w*u-54*u});
 S('fill','line',w,6,50,55,{line:d.c.hot,lw:54*u,width:w*u-54*u,keys:{to:seq([[.3,0],[2,68]])}});
 T('title','Project funding',tall?54:62,l,55-d.py(95*u),{align:'left',wrap:d.px(w*.7*u),ax:0,fx:[['Slide right',0,.6,{distance:5}]]});
 N('percent',68,tall?84:100,r,55-d.py(100*u),{align:'right',ax:100,text:'%',keys:{count:seq([[.3,0],[2,100]])}});
 T('note','Sample value',34,l,55+d.py(80*u),{align:'left',ax:0,weight:'normal',fx:[['Fade',1.6,.5]]});
 d.text('title');d.on('value','Percent','number',68,['percent.value','fill.key:to:-1'],{min:0,max:100});d.text('note','Note');
 return d.look(['title','percent','note'],['fill.line'],{soft:['rail.line'],font:['title','percent']})
});
template('progress-ring','num','Progress ring',4,'circle percent donut goal',DARK,d=>{
 let {S,N,T,u,tall}=d,x=tall?50:33,y=tall?40:50;d.back();
 S('rail','ellipse',520,520,x,y,{fillA:0,line:d.c.soft,lw:46*u});
 S('arc','ellipse',520,520,x,y,{fillA:0,line:d.c.hot,lw:46*u,keys:{to:seq([[.2,0],[2,74]])},fx:[['Tilt',0,1.2,{angle:-90,offset:0,fade:0}]]});
 N('percent',74,150,x,y,{text:'%',keys:{count:seq([[.2,0],[2,100]])}});
 let tx=tall?50:54,al=tall?'center':'left',o={align:al,ax:tall?50:0,wrap:tall?84:38};
 T('title','Of viewers watch to the end',68,tx,tall?68:46,{...o,by:'word',keys:{reveal:seq([[.6,0],[1.9,100]],'line')}});
 T('note','Sample value',34,tx,tall?77:64,{...o,weight:'normal',color:d.c.hot,fx:[['Fade',1.8,.5]]});
 d.on('value','Percent','number',74,['percent.value','arc.key:to:-1'],{min:0,max:100});d.text('title');d.text('note','Note');d.on('lw','Ring thickness','number',46,['rail.lw','arc.lw'],{min:2,max:140});
 return d.look(['title','percent'],['arc.line','note'],{soft:['rail.line'],font:['title','percent']})
});
template('budget','num','Budget total',5,'money currency cost MAD price',PINE,d=>{
 let {N,T,C,W,u,tall}=d;d.back();
 T('title','ميزانية البداية',62,50,tall?20:16,{fx:[['Rise',0,.6,{offset:60}]]});
 N('total',30000,tall?130:150,50,tall?30:31,{text:' MAD',color:d.c.hot,keys:{count:seq([[.2,0],[2,100]])},fx:[['Pop',.1,.5,{from:80}]]});
 C('split','bar',[['النقل',12000],['السكن',9500],['الماكلة',5500],['أخرى',3000]],W*(tall?.88:.62),(tall?560:430)*u,50,tall?62:67,{keys:{grow:seq([[1,0],[2.8,100]],'line')}});
 T('note','Sample amounts',30,50,tall?84:93,{weight:'normal',fx:[['Fade',2.2,.5]]});
 d.text('title');d.on('data','Breakdown (the total follows)','data',d.layers.find(a=>a.part==='split').data,['split.data','total.value']);d.on('unit','Currency','text',' MAD',['total.text']);d.text('note','Note');
 return d.look(['title','note','split'],['total','split.hot'],{font:['title','total']})
},{poster:3.2});
template('year-roll','num','Year timeline',5,'date history archive years',PAPER,d=>{
 let {S,N,T,D,u,tall,W,H}=d,x0=W*.12,x1=W*.88,y=H*(tall?.58:.66);d.back();
 N('year',2027,tall?250:290,50,tall?38:38,{low:1990,group:false,font:'Georgia',keys:{count:seq([[.3,0],[3.2,100]],'both')},fx:[['Fade',0,.4]]});
 D('rail','M'+x0+' '+y+'L'+x1+' '+y,{line:d.c.soft,lw:8*u});
 D('run','M'+x0+' '+y+'L'+x1+' '+y,{lw:8*u,marker:'dot',head:34*u,keys:{to:seq([[.3,0],[3.2,100]],'both')}});
 [['1990','The start'],['2008','First trip'],['2027','Today']].forEach(([a,b],i)=>{
  let x=[12,50,88][i],at=[.4,1.75,3][i],al=['left','center','right'][i];
  T('mark'+(i+1),a+'\n'+b,tall?34:40,x,y/H*100+d.py(80*u),{align:al,ax:[0,50,100][i],lead:130,weight:'600',fx:[['Rise',at,.5,{offset:30}]]})});
 d.on('low','From year','number',1990,['year.low']);d.on('value','To year','number',2027,['year.value']);for(let i=1;i<4;i++)d.text('mark'+i,'Milestone '+i);
 return d.look(['year','mark1','mark2','mark3'],['run.line'],{soft:['rail.line'],font:['year']})
},{poster:3.4});
template('days-left','num','Calendar countdown',4.5,'date event deadline calendar',WINE,d=>{
 let {S,N,T,u}=d;d.back();
 S('page','rect',560,600,50,47,{rad:36*u,color:'#fff8f0',fx:[['Drop',0,.7,{offset:-260}]]});
 S('top','rect',560,150,50,47-d.py(225*u),{corners:true,r1:36*u,r2:36*u,r3:0,r4:0,fx:[['Drop',0,.7,{offset:-260}]]});
 for(let i=0;i<2;i++)S('ring'+i,'rect',22,80,50+(i?1:-1)*d.px(150*u),47-d.py(300*u),{rad:11*u,color:'#fff8f0',line:d.c.bg,lw:6*u,fx:[['Drop',.1,.7,{offset:-260}]]});
 T('month','MARCH 2028',50,50,47-d.py(220*u),{color:'#2a1320',fx:[['Drop',0,.7,{offset:-260}]]});
 N('days',12,270,50,47+d.py(20*u),{low:30,format:'odo',color:'#2a1320',keys:{count:seq([[.7,0],[2.6,100]],'both')},fx:[['Fade',.4,.4]]});
 T('unit','days to go',46,50,47+d.py(210*u),{weight:'600',color:'#2a1320',fx:[['Fade',.8,.4]]});
 T('title','Premiere: 14 March',58,50,47+d.py(400*u),{wrap:88,keys:{reveal:seq([[1.6,0],[2.5,100]],'line')}});
 d.on('value','Days left','number',12,['days.value'],{min:0,max:9999});d.on('low','Roll from','number',30,['days.low'],{min:0,max:9999});d.text('month','Header');d.text('unit','Under the number');d.text('title');
 return d.look(['title'],['top'],{font:['title','days']})
},{poster:3});
template('score','num','Scoreboard',4.5,'versus match compare stats',NIGHT,d=>{
 let {S,N,T,u,tall}=d,w=tall?860:640,h=tall?440:520;d.back();
 [['A','Team Atlas',3,-1],['B','Team Souss',1,1]].forEach(([k,name,v,s],i)=>{
  let x=tall?50:50+s*d.px(350*u),y=tall?50+s*13:50,how=s<0?'Slide right':'Slide left',at=.1;
  S('panel'+k,'rect',w,h,x,y,{rad:30*u,color:i?d.c.soft:d.c.hot,fx:[[how,at,.7,{distance:40}]]});
  T('name'+k,name,52,x,y-d.py((h/2-70)*u),{color:i?d.c.ink:'#171226',fx:[[how,at+.1,.7,{distance:40}]]});
  N('score'+k,v,tall?230:300,x,y+d.py(40*u),{color:i?d.c.ink:'#171226',keys:{count:seq([[.8,0],[1.6,100]],'line')},fx:[['Elastic',.7,1]]})});
 S('disc','ellipse',130,130,50,50,{color:d.c.bg,fx:[['Pop',.6,.5,{from:0}]]});T('versus','VS',50,50,50,{fx:[['Pop',.7,.5,{from:0}]]});
 for(let k of 'AB'){d.text('name'+k,k==='A'?'First name':'Second name');d.on('score'+k,k==='A'?'First score':'Second score','number',k==='A'?3:1,['score'+k+'.value'])}d.text('versus','Middle');
 return d.look(['nameB','scoreB','versus'],['panelA'],{soft:['panelB'],font:['nameA','nameB','scoreA','scoreB']})
});
template('milestone','num','Milestone burst',4,'celebrate subscribers pop reveal',DARK,d=>{
 let {S,N,T,D,u,W,H}=d,cx=W/2,cy=H*.46;d.back();
 for(let i=0;i<12;i++){let a=i*Math.PI/6+.13,q=r=>(cx+Math.cos(a)*r*u*(W>H?1.5:1))+' '+(cy+Math.sin(a)*r*u*(W>H?.92:1.1));D('ray'+(i+1),'M'+q(300)+'L'+q(470),{lw:(i%2?8:16)*u,keys:{to:seq([[.55,0],[1.05,100]]),from:seq([[.75,0],[1.35,100]])}})}
 N('number',100000,d.tall?185:230,50,46,{maskShape:'rect',my:50,mh:100,mw:110,keys:{count:seq([[0,100],[.1,100]],'hold'),y:seq([[.1,58],[.8,46]]),mh:seq([[.1,0],[.7,120]])},fx:[['Pulse',0,.65,{amount:2}]]});
 T('title','Thank you!',84,50,46+d.py(190*u),{color:d.c.hot,by:'char',as:'rise',keys:{reveal:seq([[.8,0],[1.6,100]],'line')}});
 T('note','subscribers • sample number',38,50,46+d.py(270*u),{weight:'normal',fx:[['Fade',1.5,.5]]});
 d.on('value','Number','number',100000,['number.value']);d.on('unit','After the number','text','',['number.text']);d.text('title');d.text('note','Note');
 return d.look(['number','note'],['title',...Array.from({length:12},(_,i)=>'ray'+(i+1)+'.line')],{font:['number','title']})
},{poster:1.75});

/* ---------- 11–22 text ---------- */
template('lower-third','text','Lower third',5,'name guest interview',{...DARK,bg:'#152b42'},d=>{
 let {S,T,u,tall}=d,x=tall?8:6,y=tall?76:82,w=tall?760:820;
 S('panel','rect',w,170,x+d.px(w/2*u),y,{color:d.c.bg,keys:{width:seq([[.1,1],[.7,w*u],[4.4,w*u,'in'],[5,1]]),x:seq([[.1,x],[.7,x+d.px(w/2*u)],[4.4,x+d.px(w/2*u),'in'],[5,x]])}});
 S('bar','rect',14,170,x,y,{rad:0,fx:[['Unfold',0,.4,{},'both']]});
 T('name','الاسم الكامل',70,x+d.px((w-40)*u),y-d.py(32*u),{align:'left',ax:100,as:'mask',by:'line',keys:{reveal:seq([[.4,0],[1,100],[4.1,100],[4.5,0]],'line')}});
 T('role','صانع أفلام ورحّالة',38,x+d.px((w-40)*u),y+d.py(42*u),{align:'left',ax:100,weight:'normal',color:d.c.hot,as:'mask',by:'line',keys:{reveal:seq([[.6,0],[1.2,100],[4,100],[4.4,0]],'line')}});
 d.text('name','Name');d.text('role','Role');d.on('side','Text side','choice','100',['name.ax','role.ax'],{options:[['100','Right (Arabic)'],['0','Left (Latin, Tifinagh)']]});d.on('bg','Panel colour','color',d.c.bg,['panel.color'],{brand:'background'});
 return d.look(['name'],['bar','role'],{font:['name']})
},{poster:2});
template('kinetic','text','Kinetic headline',4,'bold words impact punch',{...PAPER,bg:'#ffcf3f',ink:'#17130a',hot:'#17130a'},d=>{
 let {T,S,u,tall}=d,big=tall?190:215,o={font:'Impact',weight:'normal'};d.back();
 let row=[['line1','MAKE IT',-1],['line2','MOVE',1],['line3','FASTER',-1]];
 S('slab','rect',tall?900:1150,big*1.12,50,50,{rad:0,color:d.c.ink,keys:{width:seq([[.55,1],[.95,(tall?900:1150)*u]])}});
 row.forEach(([p,s,dir],i)=>T(p,s,big,50,50+(i-1)*d.py(big*1.2*u),{...o,color:i===1?d.c.bg:d.c.ink,fx:[[dir<0?'Slide right':'Slide left',i*.32,.38,{distance:60}],['Slide left',3.4+i*.08,.45,{direction:dir<0?180:0,distance:110,fade:0},'out']]}));
 row.forEach(([p],i)=>d.text(p,'Line '+(i+1)));
 d.on('ink','Text colour','color',d.c.ink,['line1.color','line3.color','slab.color'],{brand:'text'});d.on('bg','Background colour','color',d.c.bg,['ground.color','line2.color'],{brand:'accent'});d.on('font','Title font','font','Impact',['line1.font','line2.font','line3.font'],{brand:'titleFont'});return d.layers
},{poster:1.6});
template('typewriter','text','Typing title',4.5,'cursor code type on',{...DARK,hot:'#7ef0b2'},d=>{
 let {T,S,u,tall}=d,w=tall?920:1340,h=tall?560:460;d.back();
 S('window','rect',w,h,50,50,{rad:22*u,color:d.c.soft,shadow:40,fx:[['Pop',0,.45,{from:92}]]});
 ['#eb6263','#d28e05','#0aac23'].forEach((c,i)=>S('dot'+i,'ellipse',22,22,50-d.px((w/2-44-i*38)*u),50-d.py((h/2-40)*u),{color:c,fx:[['Fade',.2,.3]]}));
 T('title','How we planned\na 193-day trip',tall?86:98,50-d.px((w/2-60)*u),50+d.py(22*u),{align:'left',ax:0,font:'Consolas',as:'type',caret:true,hot:d.c.hot,lead:130,keys:{reveal:seq([[.4,0],[2.4,100]],'line')}});
 d.text('title');d.on('side','Text side','choice','0',['title.ax'],{options:[['0','Left'],['100','Right (Arabic)']]});d.on('speed','Typing ends at (s)','number',2.4,['title.keytime:reveal:-1'],{min:.6,max:60});return d.look(['title'],['title.hot'],{soft:['window'],font:['title']})
},{poster:3});
template('mask-lines','text','Masked line reveal',4.5,'matte clean editorial lines',PAPER,d=>{
 let {T,D,u,tall,W,H}=d;d.back();
 let size=tall?112:128,l=tall?8:12;
 T('title','Slow roads,\nlong days,\ngood stories.',size,l,46,{align:'left',ax:0,font:'Georgia',as:'mask',by:'line',lead:122,keys:{reveal:seq([[.1,0],[1.9,100],[3.8,100],[4.5,0]],'line')}});
 let y=H*.46+size*u*2.25;D('rule','M'+W*l/100+' '+y+'H'+W*(l+20)/100,{lw:7*u,cap:'butt',keys:{to:seq([[1.3,0],[2,100]])}});
 T('note','A film in three parts',38,l,y/H*100+d.py(60*u),{align:'left',ax:0,weight:'normal',as:'mask',by:'line',keys:{reveal:seq([[1.6,0],[2.3,100]],'line')}});
 d.text('title','Lines');d.text('note','Small line');d.on('side','Text side','choice','0',['title.ax','note.ax'],{options:[['0','Left'],['100','Right (Arabic)']]});return d.look(['title','note'],['rule.line'],{font:['title']})
});
template('stagger-words','text','Staggered words',4,'word by word arabic title',NIGHT,d=>{
 let {T,u,tall}=d;d.back();
 T('title','كل رحلة كتبدا بخطوة وحدة',tall?116:132,50,46,{wrap:tall?86:70,by:'word',as:'rise',lead:135,keys:{reveal:seq([[.1,0],[1.8,100]],'line')}});
 T('sub','ⴰⵣⵓⵍ • One word at a time',44,50,tall?68:73,{weight:'normal',color:d.c.hot,by:'word',as:'fade',keys:{reveal:seq([[1.4,0],[2.4,100]],'line')}});
 d.text('title');d.text('sub','Second line');d.on('by','Reveal by','choice','word',['title.by'],{options:[['word','Words'],['line','Lines'],['char','Letters (Latin and Tifinagh)']]});d.on('as','Style','choice','rise',['title.as'],{options:[['rise','Rise'],['mask','Slide under a mask'],['fade','Fade']]});
 return d.look(['title'],['sub'],{font:['title']})
});
template('chapter','text','Chapter card',4.5,'number section part',DARK,d=>{
 let {T,S,D,u,tall,W,H}=d;d.back();
 let x=tall?50:36;
 T('number','01',tall?330:380,x,tall?37:50,{color:d.c.hot,font:'Georgia',fx:[['Slide right',0,.8,{distance:18}]]});
 let a=tall?[W*.3,H*.51,W*.7,H*.51]:[W*.52,H*.3,W*.52,H*.7];D('rule','M'+a[0]+' '+a[1]+'L'+a[2]+' '+a[3],{line:d.c.ink,lw:5*u,cap:'butt',keys:{to:seq([[.4,0],[1.1,100]],'both')}});
 let o={align:tall?'center':'left',ax:tall?50:0};
 T('title','الفصل الأول',88,tall?50:56,tall?58:46,{...o,as:'mask',by:'line',keys:{reveal:seq([[.8,0],[1.5,100]],'line')}});
 T('sub','From Agadir to the desert',42,tall?50:56,tall?64:57,{...o,weight:'normal',as:'mask',by:'line',keys:{reveal:seq([[1.05,0],[1.75,100]],'line')}});
 d.text('number','Number');d.text('title');d.text('sub','Second line');return d.look(['title','sub','rule.line'],['number'],{font:['number']})
});
template('location','text','Location tag',5,'pin place map city',{...DARK,hot:'#ff8a5c'},d=>{
 let {T,S,D,u,tall,W,H}=d,x=W*(tall?.14:.1),y=H*(tall?.8:.8);
 S('pulse','ellipse',130,44,d.px(x),d.py(y+4*u),{color:d.c.hot,fillA:35,keys:{scale:seq([[.5,0],[1.3,130]]),opacity:seq([[.5,100],[1.4,0],[2,0,'hold'],[2.01,100],[2.9,0]])}});
 let r=44*u,pin='M'+x+' '+y+'C'+(x-r*.35)+' '+(y-r)+' '+(x-r)+' '+(y-r*1.5)+' '+(x-r)+' '+(y-r*2.2)+'A'+r+' '+r+' 0 1 1 '+(x+r)+' '+(y-r*2.2)+'C'+(x+r)+' '+(y-r*1.5)+' '+(x+r*.35)+' '+(y-r)+' '+x+' '+y+'Z';
 D('pin',pin,{lw:0,fx:[['Drop',0,.55,{offset:-320}],['Pop',4.5,.5,{from:0},'out']]});S('eye','ellipse',34,34,d.px(x),d.py(y-r*2.2),{color:'#ffffff',fx:[['Drop',0,.55,{offset:-320}],['Pop',4.5,.5,{from:0},'out']]});
 let o={align:'left',ax:0,shade:true},tx=d.px(x+80*u);
 T('place','Taghazout, Morocco',tall?56:70,tx,d.py(y-90*u),{...o,as:'mask',by:'line',keys:{reveal:seq([[.5,0],[1.1,100],[4.3,100],[4.8,0]],'line')}});
 T('detail','30.54° N  9.71° W',36,tx,d.py(y-22*u),{...o,weight:'normal',as:'type',keys:{reveal:seq([[1,0],[1.8,100],[4.1,100],[4.5,0]],'line')}});
 d.text('place','Place');d.text('detail','Detail');return d.look(['place','detail'],['pin','pulse'],{font:['place']})
},{poster:2.2});
template('quote','text','Editorial quote',5,'quotation citation testimony',PAPER,d=>{
 let {T,D,u,tall,W,H}=d;d.back();
 T('mark','“',tall?420:460,tall?18:16,tall?30:36,{font:'Georgia',color:d.c.hot,fx:[['Drop',0,.7,{offset:-90}]]});
 T('quote','«كل رحلة عندها حكاية، وكل حكاية كتبدا بسؤال»',tall?76:86,50,47,{wrap:tall?80:64,by:'word',as:'fade',lead:145,weight:'600',keys:{reveal:seq([[.4,0],[2.4,100]],'line')}});
 let y=H*(tall?.68:.75);D('rule','M'+(W/2-60*u)+' '+y+'H'+(W/2+60*u),{lw:5*u,keys:{to:seq([[2,0],[2.5,100]])}});
 T('source','Name of the speaker',40,50,d.py(y+55*u),{weight:'normal',fx:[['Fade',2.2,.5]]});
 d.text('quote','Quote');d.text('source','Speaker');return d.look(['quote','source'],['mark','rule.line'],{font:['quote']})
},{poster:3.4});
template('focus-title','text','Focus title',4,'blur cinematic soft clear',{...NIGHT,bg:'#0b0e14',hot:'#c9d4e6'},d=>{
 let {T,u,tall}=d;d.back();
 T('title','THE LONG WAY',tall?104:140,50,47,{weight:'300',wrap:tall?88:0,spacing:26*u,keys:{spacing:seq([[0,60*u],[3.6,22*u]])},fx:[['Focus',.1,1.4,{radius:46*u}],['Push',0,4,{amount:6}],['Focus',3.4,.6,{radius:30*u},'out']]});
 T('sub','a short film',44,50,47+d.py((tall?200:120)*u),{weight:'300',color:d.c.hot,fx:[['Focus',.9,1.1,{radius:24*u}],['Focus',3.3,.6,{radius:24*u},'out']]});
 d.text('title');d.text('sub','Second line');d.on('blur','Start blur','number',Math.round(46*u),['title.fx:focus:radius','sub.fx:focus:radius'],{min:0,max:200});return d.look(['title'],['sub'],{font:['title','sub']})
});
template('caption','text','Caption highlight',4,'subtitles karaoke words social',{...DARK,hot:'#ffd447'},d=>{
 let {T,S,u,tall}=d;
 T('caption','Every word lights up when it is spoken',tall?78:74,50,tall?70:82,{wrap:tall?82:62,by:'word',as:'caption',hot:d.c.hot,shade:true,lead:140,keys:{reveal:seq([[.2,0],[3.6,100]],'line')},fx:[['Fade',0,.2]]});
 d.text('caption','Caption');d.on('start','First word at (s)','number',.2,['caption.keytime:reveal:0'],{min:0,max:600});d.on('stop','Last word ends at (s)','number',3.6,['caption.keytime:reveal:-1'],{min:.2,max:600});d.on('size','Font size','number',Math.round((tall?78:74)*u),['caption.size'],{min:10,max:400});return d.look(['caption'],['caption.hot'],{font:['caption'],hot:'Highlight colour'})
},{poster:1.7});
template('qa','text','Question and answer',5,'faq cards interview quiz',WINE,d=>{
 let {T,S,u,tall}=d,w=tall?860:1100;d.back();
 [['q','Question','How long did it take?',-1,.1,d.c.soft],['a','Answer','193 days, door to door.',1,1.5,d.c.hot]].forEach(([k,l,s,dir,at,c],i)=>{
  let x=50+dir*(tall?4:9),y=50+dir*(tall?12:18),how=dir<0?'Slide right':'Slide left',fx=[[how,at,.55,{distance:12}],['Pop',at,.55,{from:90,fade:0}]];
  S(k+'_card','bubble',w,tall?300:290,x,y,{rad:30*u,color:c,wide:dir>0?-100:100,uniform:dir<0,fx});
  T(k+'_tag',i?'A':'Q',54,x-d.px((w/2-70)*u),y-d.py(30*u),{font:'Georgia',color:i?'#2a1320':d.c.hot,fx});
  T(k,s,tall?54:60,x+d.px(40*u),y-d.py(30*u),{color:i?'#2a1320':d.c.ink,wrap:d.px((w-240)*u),by:'word',as:'fade',keys:{reveal:seq([[at+.3,0],[at+1.1,100]],'line')}})});
 d.text('q','Question');d.text('a','Answer');d.text('q_tag','Question mark');d.text('a_tag','Answer mark');return d.look(['q'],['a_card','q_tag'],{soft:['q_card'],font:['q','a']})
},{poster:3});
template('travel-title','text','Editorial intro',5.5,'opening premium travel film',{...PINE,bg:'#12302b'},d=>{
 let {T,S,D,u,tall,W,H}=d;d.back();
 let m=W*(tall?.07:.05),n=H*(tall?.05:.08);D('frame','M'+W/2+' '+n+'H'+(W-m)+'V'+(H-n)+'H'+m+'V'+n+'Z',{fillA:0,lw:3*u,cap:'butt',keys:{to:seq([[0,0],[1.8,100]],'both')}});
 T('kicker','AMADAL STUDIO PRESENTS',30,50,tall?33:29,{weight:'600',spacing:9*u,color:d.c.hot,by:'char',as:'fade',keys:{reveal:seq([[.5,0],[1.4,100]],'line')}});
 T('title','193 يوم ديال السفر',tall?104:150,50,47,{as:'mask',by:'word',wrap:tall?80:0,lead:130,keys:{reveal:seq([[.9,0],[2.1,100]],'line')},fx:[['Push',0,5.5,{amount:4}]]});
 T('sub','خمس دول • طريق وحدة',50,50,tall?61:64,{weight:'normal',keys:{reveal:seq([[1.8,0],[2.6,100]],'line')},by:'word',as:'fade'});
 S('gem','polygon',22,22,50,tall?68:75,{sides:4,keys:{angle:seq([[2,-180],[2.8,0]])},fx:[['Pop',2,.6,{from:0}]]});
 d.text('kicker','Small line');d.text('title');d.text('sub','Subtitle');return d.look(['title','sub'],['kicker','frame.line','gem'],{font:['title']})
},{poster:3.4});

/* ---------- 23–32 images ---------- */
const slot=(d,part,label,brand)=>d.on(part,label,'image','',[part+'.file'],brand?{brand}:{});
const frameVars=(d,part,label='Picture')=>{let l=d.layers.find(a=>a.part===part),at=k=>part+(l.keys?.[k]?'.key:'+k+':-1':'.'+k);d.on(part+'Z',label+' zoom %','number',100,[at('zoom')],{min:100,max:600});d.on(part+'X',label+' framing X %','number',50,[at('panX')],{min:0,max:100});d.on(part+'Y',label+' framing Y %','number',50,[at('panY')],{min:0,max:100})};
template('photo-card','img','Photo card',5,'frame reveal elegant picture',PAPER,d=>{
 let {I,T,D,S,u,tall,W,H}=d,w=tall?W*.8:W*.52,h=tall?H*.48:H*.7,x=tall?50:36,y=tall?40:50;d.back();
 I('photo',0,w,h,x,y,{fx:[['Curtain',.1,1.1]],keys:{zoom:seq([[0,118],[2.6,100]])}});
 let g=26*u,cx=W*x/100,cy=H*y/100;D('frame','M'+(cx-w/2-g)+' '+(cy-h/2-g)+'H'+(cx+w/2+g)+'V'+(cy+h/2+g)+'H'+(cx-w/2-g)+'Z',{fillA:0,lw:5*u,cap:'butt',keys:{to:seq([[.7,0],[2,100]],'both')}});
 let o={align:tall?'center':'left',ax:tall?50:0},tx=tall?50:68;
 T('title','Blue hour',tall?84:86,tx,tall?72:42,{...o,font:'Georgia',as:'mask',by:'line',wrap:tall?80:27,keys:{reveal:seq([[1.2,0],[1.9,100]],'line')}});
 T('note','Imsouane, November',36,tx,tall?79.5:56,{...o,weight:'normal',fx:[['Fade',1.8,.5]]});
 slot(d,'photo','Picture');d.text('title');d.text('note','Caption');frameVars(d,'photo');return d.look(['title','note'],['frame.line'],{font:['title']})
},{poster:3});
template('before-after','img','Before and after',5,'compare split slider',{...DARK,hot:'#ffffff'},d=>{
 let {I,T,S,u,W,H}=d;
 I('after',2,W,H,50,50);I('before',2,W,H,50,50,{sat:15,light:78,keys:{right:seq([[.2,0],[1.5,82],[2.4,20],[3.4,50]],'both')}});
 let xs=seq([[.2,100],[1.5,18],[2.4,80],[3.4,50]],'both');
 S('line','rect',6,1080,50,50,{height:H,rad:0,keys:{x:structuredClone(xs)}});S('grip','ellipse',92,92,50,50,{shadow:20,keys:{x:structuredClone(xs)}});
 S('grip_arrows','path',44,28,50,50,{base:[44,28],paths:[{closed:false,pts:[[-10,-14,0,0,0,0],[-22,0,0,0,0,0],[-10,14,0,0,0,0]]},{closed:false,pts:[[10,-14,0,0,0,0],[22,0,0,0,0,0],[10,14,0,0,0,0]]}],line:'#22262e',lw:6*u,keys:{x:structuredClone(xs)}});
 T('labelA','BEFORE',44,18,91,{shade:true,spacing:4*u,fx:[['Fade',3,.4]]});T('labelB','AFTER',44,82,91,{shade:true,spacing:4*u,fx:[['Fade',3,.4]]});
 slot(d,'before','Before picture');slot(d,'after','After picture');d.on('split','Final split %','number',50,['line.key:x:-1','grip.key:x:-1','grip_arrows.key:x:-1',['before.key:right:-1',-1,100]],{min:0,max:100});d.on('raw','Before: saturation %','number',15,['before.sat'],{min:0,max:200});d.on('dim','Before: brightness %','number',78,['before.light'],{min:10,max:200});d.text('labelA','Left label');d.text('labelB','Right label');
 return d.look(['labelA','labelB'],['line','grip'])
},{poster:4});
template('polaroids','img','Polaroid stack',5.5,'scrapbook memories photos pile',{...PAPER,bg:'#cdb79a'},d=>{
 let {I,S,T,u,tall,W,H}=d;d.back();
 let spots=tall?[[34,23,-8],[66,48,7],[36,75,-3]]:[[24,50,-9],[50,47,4],[76,52,-4]];
 spots.forEach(([x,y,a],i)=>{
  let n=i+1,at=.1+i*.75,r=a*Math.PI/180,go=(dx,dy)=>({x:x+d.px((dx*Math.cos(r)-dy*Math.sin(r))*u),y:y+d.py((dx*Math.sin(r)+dy*Math.cos(r))*u)}),fx=[['Drop',at,.6,{offset:-420}]];
  S('card'+n,'rect',500,590,x,y,{rad:6*u,color:'#fffdf7',angle:a,shadow:34,fx});
  let p=go(0,-45);I('photo'+n,i,440*u,440*u,p.x,p.y,{angle:a,fx});let q=go(0,230);T('caption'+n,['First day','The coast','Going home'][i],44,q.x,q.y,{angle:a,color:'#33302b',font:'Georgia',weight:'normal',fx});
  let t=go(0,-300);S('tape'+n,'rect',150,42,t.x,t.y,{rad:0,angle:a+3,color:'#f2d98b',fillA:78,fx:[['Fade',at+.5,.25]]})});
 for(let n=1;n<4;n++){slot(d,'photo'+n,'Picture '+n);d.text('caption'+n,'Caption '+n)}
 d.on('hot','Tape colour','color','#f2d98b',['tape1.color','tape2.color','tape3.color'],{brand:'accent'});d.on('bg','Background colour','color',d.c.bg,['ground.color'],{brand:'background'});d.on('bgA','Background %','number',100,['ground.fillA'],{min:0,max:100});return d.layers
},{poster:3.2});
template('collage-3','img','Three-photo collage',6,'sequence strips panels',{...NIGHT,bg:'#0d0f14'},d=>{
 let {I,T,u,tall,W,H}=d;d.back();
 // One picture fills the frame, then makes room for the next.
 let a=[[0,1],[1.7,.5],[3.3,1/3]],g=10*u,size=tall?H:W;
 [0,1,2].forEach(i=>{
  let edge=[[0,1],[.5,.5],[2/3,1/3]][i],keys={},main=tall?'boxH':'boxW',pos=tall?'y':'x',from=i===0?0:[1.5,3.1][i-1],stages=i===0?[[1.5,0,1],[2.2,0,.5],[3.1,0,.5],[3.8,0,1/3]]:i===1?[[1.5,1,.5],[2.2,.5,.5],[3.1,.5,.5],[3.8,1/3,1/3]]:[[3.1,1,1/3],[3.8,2/3,1/3]];
  keys[main]=seq(stages.map(([at,l,w])=>[at,w*size-g]),'both');keys[pos]=seq(stages.map(([at,l,w])=>[at,(l+w/2)*100]),'both');
  I('photo'+(i+1),i+1,tall?W:edge[1]*W,tall?edge[1]*H:H,50,50,{at:from,for:6-from,keys:Object.fromEntries(Object.entries(keys).map(([k,v])=>[k,v.map(q=>[q[0]-from,q[1],q[2]])]))})});
 T('title','Three days in the Atlas',tall?74:88,50,86,{shade:true,wrap:86,by:'word',keys:{reveal:seq([[4,0],[5,100]],'line')}});
 for(let n=1;n<4;n++)slot(d,'photo'+n,'Picture '+n);d.text('title');return d.look(['title'],null,{font:['title']})
},{poster:5.2});
template('parallax','img','Parallax depth',6,'foreground background layers',{...DARK,ink:'#ffffff'},d=>{
 let {I,T,u,tall,W,H}=d;
 I('back',4,W*1.24,H*1.24,50,50,{blur:5*u,light:72,keys:{x:seq([[0,55],[6,45]],'line')}});
 I('front',0,tall?W*.74:W*.44,tall?H*.44:H*.72,50,50,{round:18*u,keys:{x:seq([[0,tall?44:58],[6,tall?56:68]],'line'),panX:seq([[0,20],[6,80]],'line')},fx:[['Rise',0,.9,{offset:220*u}]]});
 T('title','Higher\nground',tall?150:180,30,50,{font:'Georgia',shade:true,align:'left',lead:104,keys:{x:tall?seq([[0,40],[6,34]],'line'):seq([[0,31],[6,24]],'line'),y:seq([[0,tall?77:50],[6,tall?76:50]],'line')},fx:[['Fade',.5,.8]]});
 slot(d,'back','Background picture');slot(d,'front','Foreground picture');d.text('title');d.on('blur','Background blur','number',Math.round(5*u),['back.blur'],{min:0,max:100});frameVars(d,'back','Background');return d.look(['title'],null,{font:['title']})
},{poster:3});
template('ken-burns','img','Slow pan and zoom',7,'ken burns cinematic photo move',{...DARK,ink:'#ffffff'},d=>{
 let {I,S,T,u,tall,W,H}=d;
 I('photo',3,W,H,50,50,{keys:{zoom:seq([[0,105],[7,132]],'line'),panX:seq([[0,25],[7,75]],'line'),panY:seq([[0,60],[7,35]],'line')}});
 for(let i of [0,1])S('bar'+i,'rect',W,H*.1,50,i?95:5,{width:W,height:H*.1,rad:0,color:'#000000',fx:[['Unfold',0,1]]});
 T('title','Morning, day 12',tall?52:50,50,tall?84:82,{weight:'normal',shade:true,spacing:3*u,fx:[['Fade',.8,1,{},'both']]});
 slot(d,'photo','Picture or video');[['Z','zoom','Zoom %',105,132,100,600],['X','panX','Framing X %',25,75,0,100],['Y','panY','Framing Y %',60,35,0,100]].forEach(([k,p,l,a,b,min,max])=>{d.on(k+'1','Start: '+l,'number',a,['photo.key:'+p+':0'],{min,max});d.on(k+'2','End: '+l,'number',b,['photo.key:'+p+':-1'],{min,max})});
 d.text('title','Caption');d.on('bars','Black bars %','number',100,['bar0.fillA','bar1.fillA'],{min:0,max:100});return d.look(['title'])
},{poster:3});
template('circle-photo','img','Circle photo reveal',4.5,'mask portrait round profile',{...WINE,hot:'#ffb089'},d=>{
 let {I,S,T,u,tall,W,H}=d,x=tall?50:32,y=tall?38:50,s=tall?640:620;d.back();
 [1.16,1.32].forEach((k,i)=>S('orbit'+(i+1),'ellipse',s*k,s*k,x,y,{fillA:0,line:d.c.hot,lw:(i?3:7)*u,keys:{to:seq([[.5+i*.2,0],[1.7+i*.2,i?62:80]],'both'),angle:seq([[0,i?160:-100],[4.5,i?20:60]],'line')}}));
 I('photo',5,s*u,s*u,x,y,{round:s*u/2,keys:{zoom:seq([[0,150],[1.6,100]])},fx:[['Pop',0,.9,{from:0,fade:0}]]});
 let o={align:tall?'center':'left',ax:tall?50:0},tx=tall?50:55;
 T('title','Meet the crew',84,tx,tall?68:45,{...o,wrap:tall?86:40,by:'word',keys:{reveal:seq([[.9,0],[1.8,100]],'line')}});T('note','Camera • Sound • Tea',40,tx,tall?75:58,{...o,weight:'normal',color:d.c.hot,fx:[['Fade',1.6,.5]]});
 slot(d,'photo','Picture');d.on('shape','Shape','choice',String(s*u/2),['photo.round'],{options:[[String(s*u/2),'Circle'],[String(90*u),'Soft square'],['0','Square']]});frameVars(d,'photo');d.text('title');d.text('note','Second line');return d.look(['title'],['orbit1.line','orbit2.line','note'],{font:['title']})
});
template('product','img','Product and callouts',6,'hero features ecommerce',{...PAPER,bg:'#e9eef2',hot:'#0f7f8c'},d=>{
 let {I,S,T,D,u,tall,W,H}=d,pw=tall?620:660,ph=tall?760:760,cy=tall?H*.5:H*.55;d.back();
 S('halo','ellipse',pw*1.3,pw*1.3,50,d.py(cy),{color:'#ffffff',fx:[['Pop',0,.8,{from:0}]]});
 I('photo',1,pw*u,ph*u*.84,50,d.py(cy),{round:44*u,fx:[['Rise',.2,.8,{offset:160*u}]]});
 T('title','One bag, every trip',tall?70:72,50,tall?11:9,{wrap:88,keys:{reveal:seq([[.2,0],[1.1,100]],'line')}});
 let spots=tall?[[-.3,-.36,-1],[.3,0,1],[-.3,.36,-1]]:[[-.36,-.22,-1],[.36,.02,1],[-.36,.27,-1]];
 spots.forEach(([dx,dy,s],i)=>{
  let n=i+1,at=1.1+i*.6,x=W/2+dx*pw*u,y=cy+dy*ph*u*.84,ex=tall?x+s*70*u:W/2+s*W*.27,ty=tall?cy+(dy<0?-1:dy>0?1:1.16)*ph*u*.56:y;
  if(tall){ty=[H*.215,H*.835,H*.785][i];ex=W*[.27,.72,.27][i]}
  D('lead'+n,tall?'M'+x+' '+y+'L'+ex+' '+(ty+(ty<cy?40:-40)*u):'M'+x+' '+y+'H'+ex,{lw:4*u,keys:{to:seq([[at,0],[at+.5,100]])}});
  S('dot'+n,'ellipse',30,30,d.px(x),d.py(y),{line:'#ffffff',lw:6*u,fx:[['Pop',at-.1,.4,{from:0}]]});
  T('point'+n,['Fits under\nthe seat','Rain cover\nincluded','Opens\nlike a book'][i],tall?38:42,tall?d.px(ex):d.px(ex+s*20*u),d.py(ty),{align:tall?'center':s<0?'right':'left',ax:tall?50:s<0?100:0,weight:'600',lead:118,as:'mask',by:'line',keys:{reveal:seq([[at+.35,0],[at+1,100]],'line')}})});
 slot(d,'photo','Product picture');frameVars(d,'photo');d.text('title');for(let n=1;n<4;n++)d.text('point'+n,'Callout '+n);return d.look(['title','point1','point2','point3'],['lead1.line','lead2.line','lead3.line','dot1','dot2','dot3'],{font:['title']})
},{poster:3.8});
template('photo-grid','img','Photo grid',5,'gallery mosaic stagger six',{...DARK,bg:'#0d1117'},d=>{
 let {I,S,T,u,tall,W,H}=d,cols=tall?2:3,rows=tall?3:2,g=14*u,w=(W-g*(cols+1))/cols,h=(H-g*(rows+1))/rows;d.back();
 for(let i=0;i<6;i++){let c=i%cols,r=Math.floor(i/cols),at=(c+r)*.16;I('photo'+(i+1),i,w,h,d.px(g+w/2+c*(w+g)),d.py(g+h/2+r*(h+g)),{keys:{zoom:seq([[at,170],[at+1.2,100]])},fx:[['Unfold',at,.7,{fade:0}]]})}
 S('plate','rect',tall?700:760,190,50,50,{color:d.c.bg,rad:0,fx:[['Unfold',1.2,.5]]});
 T('title','The best of 2027',tall?72:80,50,50,{as:'mask',by:'line',keys:{reveal:seq([[1.5,0],[2.1,100]],'line')}});
 for(let n=1;n<7;n++)slot(d,'photo'+n,'Picture '+n);d.text('title');d.on('gap','Title plate %','number',100,['plate.fillA'],{min:0,max:100});d.on('bg','Background colour','color',d.c.bg,['ground.color','plate.color'],{brand:'background'});d.on('ink','Text colour','color',d.c.ink,['title.color'],{brand:'text'});return d.layers
},{poster:3});
template('archive','img','Archive photo',6,'history old video match documentary',{...PAPER,bg:'#1b1712',ink:'#f3e6cf',hot:'#d9a441'},d=>{
 let {I,S,T,N,u,tall,W,H}=d,w=tall?W*.8:W*.5,h=tall?H*.44:H*.62;d.back();
 // The shot fills the frame, loses its colour, then settles into a print.
 let x=tall?50:36,y=tall?40:48,b=22*u;
 S('print','rect',w,h,x,y,{width:w+2*b,height:h+2*b,rad:0,color:'#f6eedd',shadow:50,keys:{angle:seq([[1.7,0],[2.6,-2.5]])},fx:[['Fade',1.5,.4]]});
 I('shot',3,w,h,x,y,{keys:{boxW:seq([[1.2,W],[2.4,w]],'both'),boxH:seq([[1.2,H],[2.4,h]],'both'),x:seq([[1.2,50],[2.4,x]],'both'),y:seq([[1.2,50],[2.4,y]],'both'),sat:seq([[.6,100],[1.8,12]],'both'),contrast:seq([[.6,100],[1.8,116]],'both'),angle:seq([[1.7,0],[2.6,-2.5]])}});
 let o={align:tall?'center':'left',ax:tall?50:0},tx=tall?50:67;
 T('year','1974',tall?150:170,tx,tall?70:42,{...o,font:'Georgia',color:d.c.hot,as:'mask',by:'line',keys:{reveal:seq([[2.3,0],[3,100]],'line')}});
 T('note','The harbour before\nthe new road',44,tx,tall?79:59,{...o,weight:'normal',lead:130,as:'mask',by:'line',keys:{reveal:seq([[2.6,0],[3.5,100]],'line')}});
 slot(d,'shot','Picture or video');frameVars(d,'shot');d.text('year','Year');d.text('note','Caption');return d.look(['note'],['year'],{font:['year']})
},{poster:4});

/* ---------- 33–38 signature and line art ---------- */
const artVar=(d,part,label)=>{let l=d.layers.find(a=>a.part===part);d.on(part+'Art',label,'path',{base:l.base,paths:l.paths},[part+'.paths'])};
const place=(d,path,w,x,y)=>{let p=parsePath(path),[[l,r],[a,b]]=bounds(p),k=w*d.u/(r-l),ox=d.W*x/100-(l+r)/2*k,oy=d.H*y/100-(a+b)/2*k;for(let q of p)q.pts=q.pts.map(v=>v.map((n,i)=>n*k+(i===0?ox:i===1?oy:0)));return p};
// An invented scribble, plainly a stand-in for the user's own signature.
const SCRIBBLE='M0 62C24 40 58 -34 66 -6C74 22 22 92 40 88C58 84 84 20 96 30C106 38 84 74 98 74C112 74 124 32 136 36C146 40 128 74 142 74C158 74 172 -46 186 -34C198 -22 160 74 176 76C194 78 206 34 220 38C232 42 214 74 230 74C246 74 262 48 274 40C290 30 296 66 312 66C334 66 350 52 386 34M44 112C130 92 260 88 350 98';
template('signature','path','Signature write-on',4.5,'sign autograph pen hand',{...PAPER,bg:'#fbf8f1',ink:'#1b2a4a',hot:'#1b2a4a'},d=>{
 let {D,T,u,tall,W,H}=d;d.back();
 D('ink',place(d,SCRIBBLE,tall?760:900,50,46),{lw:9*u,keys:{to:seq([[.2,0],[2.4,100]],'both')}});
 T('name','Sample signature: replace with your own',34,50,tall?64:76,{weight:'normal',wrap:86,fx:[['Fade',2.2,.5]]});
 artVar(d,'ink','Signature outline (SVG)');d.text('name','Printed name');d.on('lw','Pen width','number',Math.round(9*u),['ink.lw'],{min:1,max:80});d.on('ends','Pen tip','choice','round',['ink.cap'],{options:[['round','Round'],['butt','Flat'],['square','Square']]});d.on('to','Finished at (s)','number',2.4,['ink.keytime:to:-1'],{min:.4,max:60});return d.look(['name'],['ink.line'],{hot:'Ink colour'})
},{poster:3});
const HELLO='M0 104C26 92 60 40 50 6C44 -14 28 2 26 30L16 106C22 78 36 52 50 56C66 60 46 106 62 106C78 106 96 86 100 70C104 54 86 50 80 70C74 92 82 108 98 106C118 102 146 40 140 8C136 -12 120 4 118 34C116 70 116 106 134 106C152 104 180 40 174 8C170 -12 154 4 152 34C150 70 150 106 168 106C184 106 188 58 212 56C194 56 186 74 188 88C192 112 222 110 226 84C228 66 222 56 212 56C214 70 234 72 250 60';
template('handwriting','path','Handwritten hello',4,'script lettering pen monoline',{...WINE,hot:'#ffc48a'},d=>{
 let {D,T,u,tall}=d;d.back();
 D('word',place(d,HELLO,tall?760:820,50,44),{lw:20*u,keys:{to:seq([[.1,0],[2.3,100]],'both')}});
 T('sub','from the road',54,50,tall?62:80,{weight:'300',spacing:8*u,by:'char',as:'fade',keys:{reveal:seq([[2,0],[2.8,100]],'line')}});
 artVar(d,'word','Lettering outline (SVG)');d.text('sub','Typed line');d.on('lw','Pen width','number',Math.round(20*u),['word.lw'],{min:1,max:120});d.on('to','Finished at (s)','number',2.3,['word.keytime:to:-1'],{min:.4,max:60});return d.look(['sub'],['word.line'],{hot:'Ink colour'})
},{poster:3});
template('underline','path','Underline sweep',4,'swoosh emphasis title brush',{...DARK,hot:'#ff7a59'},d=>{
 let {D,T,u,tall,W,H}=d,w=(tall?820:1000)*u,x=W/2-w/2,y=H*.56;d.back();
 D('sweep','M'+x+' '+y+'C'+(x+w*.3)+' '+(y-34*u)+' '+(x+w*.75)+' '+(y-30*u)+' '+(x+w)+' '+(y-6*u)+'C'+(x+w*.7)+' '+(y-4*u)+' '+(x+w*.36)+' '+(y+10*u)+' '+(x+w*.22)+' '+(y+40*u),{lw:16*u,keys:{to:seq([[.7,0],[1.7,100]],'both')}});
 T('title','This changed everything',tall?70:86,50,46,{fx:[['Rise',0,.6,{offset:50}]]});
 d.text('title');d.on('wide','Line width px','number',Math.round(w),['sweep.width'],{min:50,max:4000});d.on('lw','Line thickness','number',Math.round(16*u),['sweep.lw'],{min:1,max:120});artVar(d,'sweep','Line shape (SVG)');return d.look(['title'],['sweep.line'],{font:['title'],hot:'Line colour'})
});
template('marker-circle','path','Marker circle and highlight',4.5,'hand drawn attention note',{...PAPER,bg:'#fffdf6',ink:'#20242c',hot:'#e0412f'},d=>{
 let {D,T,S,u,tall,W,H}=d,y=H*(tall?.42:.4),cx=W/2,rx=(tall?360:380)*u,ry=130*u;d.back();
 let y2=H*(tall?.6:.68),hw=(tall?410:470)*u;
 D('highlight','M'+(cx-hw)+' '+(y2+6*u)+'L'+(cx+hw)+' '+(y2-6*u),{line:'#ffe14d',lw:78*u,cap:'butt',keys:{to:seq([[1.8,0],[2.5,100]],'both')}});
 T('word','30,000 MAD',tall?96:104,50,d.py(y),{fx:[['Pop',0,.5,{from:85}]]});T('note','and that was the whole budget',tall?52:58,50,d.py(y2),{weight:'600',fx:[['Fade',.5,.5]]});
 let q=(a,k=1)=>[cx+Math.cos(a)*rx*k,y+Math.sin(a)*ry*k],pts=[];for(let i=0;i<=9;i++){let a=-2.2+i*(Math.PI*2.25/9),k=.96+i*.016,[px,py]=q(a,k),h=Math.PI*2.25/27,tx=-Math.sin(a)*rx*k*h,ty=Math.cos(a)*ry*k*h;pts.push([px,py,-tx,-ty,tx,ty])}
 D('circle',[{closed:false,pts}],{lw:12*u,keys:{to:seq([[.7,0],[1.8,100]],'both')}});
 d.text('word','Circled words');d.text('note','Highlighted words');d.on('w','Circle width','number',Math.round(d.layers.at(-1).width),['circle.width'],{min:40,max:4000});d.on('w2','Highlight width','number',Math.round(hw*2),['highlight.width'],{min:40,max:4000});d.on('mark','Highlighter colour','color','#ffe14d',['highlight.line']);return d.look(['word','note'],['circle.line'],{font:['word'],hot:'Pen colour'})
},{poster:3});
template('logo-draw','path','Logo draw and fill',4.5,'outline brand ident trace',{...DARK,bg:'#0c1016',hot:'#5cc8f2'},d=>{
 let {D,T,u,tall}=d;d.back();
 // An abstract mark drawn for this template.
 let art='M50 0L100 87H74L50 45L26 87H0ZM50 58L67 87H33Z';
 D('logo',place(d,art,tall?440:400,50,43),{line:d.c.hot,lw:7*u,keys:{to:seq([[.1,0],[1.8,100]],'both'),fillA:seq([[1.6,0],[2.2,100]]),scale:seq([[1.6,94],[2.4,100]])}});
 T('name','YOUR BRAND',tall?64:62,50,tall?60:73,{spacing:18*u,weight:'600',keys:{spacing:seq([[1.8,44*u],[3,18*u]]),reveal:seq([[1.8,0],[2.6,100]],'line')},by:'char',as:'fade'});
 artVar(d,'logo','Logo outline (SVG)');d.text('name','Name');d.on('lw','Outline width','number',Math.round(7*u),['logo.lw'],{min:0,max:60});return d.look(['name'],['logo','logo.line'],{font:['name'],hot:'Logo colour'})
},{poster:3});
template('path-trace','path','Route with moving marker',5.5,'journey line travel stops',{...PINE,hot:'#ff9d5c'},d=>{
 let {D,T,S,u,tall,W,H}=d;d.back();
 let P=tall?[[.24,.2],[.72,.36],[.3,.56],[.74,.78]]:[[.12,.68],[.36,.36],[.62,.62],[.88,.3]],q=(i,k)=>P[i][0]*W+(tall?0:k)*W*.11+' '+(P[i][1]*H+(tall?k:0)*H*.08),path='M'+q(0,0)+'C'+q(0,1)+' '+q(1,-1)+' '+q(1,0)+'S'+q(2,-1)+' '+q(2,0)+'S'+q(3,-1)+' '+q(3,0);
 D('trail',path,{line:d.c.ink,lineA:32,lw:6*u,dash:1,gap:24*u,fx:[['Fade',0,.5]]});
 D('route',path,{lw:10*u,marker:'dot',head:44*u,keys:{to:seq([[.4,0],[3.9,100]],'both')}});
 P.forEach(([x,y],i)=>{let n=i+1,at=[.2,1.75,2.55,3.8][i];S('stop'+n,'ellipse',34,34,x*100,y*100,{color:d.c.bg,line:d.c.ink,lw:7*u,fx:[['Pop',at,.4,{from:0}]]});T('name'+n,['Agadir','Tafraout','Tata','Merzouga'][i],tall?42:48,x*100+(tall?d.px((i%2?46:-46)*u):0),y*100+(tall?0:d.py((i%2?-70:72)*u)),{ax:tall?(i%2?0:100):50,fx:[['Rise',at,.5,{offset:24}]]})});
 for(let n=1;n<5;n++)d.text('name'+n,'Stop '+n);d.on('head','Marker size','number',Math.round(44*u),['route.head'],{min:0,max:200});d.on('to','Arrives at (s)','number',3.9,['route.keytime:to:-1'],{min:.6,max:120});return d.look(['name1','name2','name3','name4','trail.line'],['route.line'],{font:['name1','name2','name3','name4'],hot:'Route colour'})
},{poster:3.2});

/* ---------- 39–50 infographics ---------- */
const chartBox=(d,type,title,data,o={})=>{
 let {T,C,W,H,u,tall}=d;d.back();
 T('title',title,tall?62:64,50,tall?15:12,{wrap:88,as:'mask',by:'line',keys:{reveal:seq([[0,0],[.7,100]],'line')}});
 C('chart',type,data,W*(tall?.88:o.w||.76),H*(tall?o.th||.56:.64),50,tall?50:53,{size:Math.round((tall?36:40)*u),...o.chart});
 T('note','Sample data • source goes here',28,50,tall?86:93,{weight:'normal',fx:[['Fade',1.8,.5]]});
 d.text('title');d.on('data','Values','data',d.layers.find(a=>a.part==='chart').data,['chart.data']);d.on('pre','Before numbers','text',o.pre||'',['chart.pre']);d.on('unit','After numbers','text',o.unit||'',['chart.unit']);d.on('dec','Decimals','number',0,['chart.dec'],{min:0,max:3});if(type!=='pie')d.on('thick','Thickness %','number',o.chart?.thick||62,['chart.thick'],{min:5,max:100});d.on('size','Label size','number',d.layers.find(a=>a.part==='chart').size,['chart.size'],{min:8,max:200});d.text('note','Source');
 return d.look(['title','chart','note'],o.series?null:['chart.hot'],{font:['title','chart']})
};
template('bar-chart','info','Horizontal bars',5,'chart compare ranking data',DARK,d=>chartBox(d,'bar','Where the time went',[['Editing',42],['Filming',28],['Research',18],['Sound',12]],{unit:' h'}),{poster:3});
template('column-chart','info','Vertical columns',5,'chart compare months data',{...PAPER,hot:'#1f6f8b'},d=>chartBox(d,'column','Videos per month',[['Jan',4],['Feb',6],['Mar',5],['Apr',9],['May',12],['Jun',11]]),{poster:3});
template('donut-chart','info','Donut with total',5,'segments share legend data',NIGHT,d=>chartBox(d,'donut','Where viewers come from',[['Search',46],['Home page',31],['Shared links',15],['Other',8]],{unit:' %',series:true,w:.66,th:.6,chart:{thick:58}}),{poster:3});
template('pie-chart','info','Labelled pie',5,'segments share percent data',{...PAPER,bg:'#f6f3ec'},d=>chartBox(d,'pie','مصاريف الرحلة',[['النقل',40],['السكن',32],['الماكلة',18],['أخرى',10]],{unit:' %',series:true,w:.66,th:.6}),{poster:3});
template('line-chart','info','Line chart draw',5,'trend growth progress data',PINE,d=>chartBox(d,'line','Views, first six weeks',[['W1',120],['W2',180],['W3',160],['W4',260],['W5',340],['W6',420]],{chart:{keys:{grow:seq([[.4,0],[2.8,100]],'both')}}}),{poster:3.2});
template('milestones','info','Milestone timeline',6,'chronology history steps dates',DARK,d=>{
 let {T,S,D,u,tall,W,H}=d,list=[['2019','First video'],['2021','New studio'],['2024','100 stories'],['2027','On the road']];d.back();
 T('title','How we got here',64,50,tall?10:15,{as:'mask',by:'line',keys:{reveal:seq([[0,0],[.6,100]],'line')}});
 let x0=tall?W*.24:W*.14,y0=tall?H*.22:H*.56,step=tall?H*.19:W*.24,at=i=>.5+i*.8,pos=i=>tall?[x0,y0+i*step]:[x0+i*step,y0];
 D('spine','M'+pos(0).join(' ')+'L'+pos(3).join(' '),{lw:8*u,keys:{to:seq([0,1,2,3].flatMap(i=>[[at(i),i*100/3],...(i<3?[[at(i)+.3,i*100/3]]:[])]),'both')}});
 list.forEach(([y,s],i)=>{let n=i+1,[x,yy]=pos(i),up=!tall&&i%2;S('dot'+n,'ellipse',42,42,d.px(x),d.py(yy),{color:d.c.bg,line:d.c.hot,lw:9*u,fx:[['Pop',at(i)-.1,.4,{from:0}]]});
  let o=tall?{align:'left',ax:0}:{};T('year'+n,y,76,tall?32:d.px(x),d.py(yy)+(tall?-1.6:up?-17:9),{...o,color:d.c.hot,fx:[['Rise',at(i),.5,{offset:up?-40:40}]]});T('text'+n,s,40,tall?32:d.px(x),d.py(yy)+(tall?2.6:up?-10:16),{...o,weight:'normal',wrap:tall?60:21,fx:[['Fade',at(i)+.2,.5]]})});
 d.text('title');for(let n=1;n<5;n++){d.text('year'+n,'Date '+n);d.text('text'+n,'Event '+n)}
 return d.look(['title',...[1,2,3,4].map(n=>'text'+n)],['spine.line',...[1,2,3,4].flatMap(n=>['year'+n,'dot'+n+'.line'])],{font:['title']})
},{poster:4});
template('three-steps','info','Three-step process',5.5,'how to steps connected',{...PAPER,hot:'#0f7f8c'},d=>{
 let {T,S,D,u,tall,W,H}=d,pos=i=>tall?[W*.24,H*(.28+i*.23)]:[W*(.2+i*.3),H*.42],at=i=>.3+i*.95;d.back();
 T('title','How it works',68,50,tall?12:14,{fx:[['Rise',0,.5,{offset:40}]]});
 for(let i=0;i<2;i++){let a=pos(i),b=pos(i+1),g=110*u;D('link'+(i+1),tall?'M'+a[0]+' '+(a[1]+g)+'V'+(b[1]-g):'M'+(a[0]+g)+' '+a[1]+'H'+(b[0]-g),{line:d.c.ink,lw:6*u,marker:'arrow',head:28*u,keys:{to:seq([[at(i)+.45,0],[at(i)+.95,100]],'both')}})}
 for(let i=0;i<3;i++){let n=i+1,[x,y]=pos(i);S('disc'+n,'ellipse',170,170,d.px(x),d.py(y),{fx:[['Elastic',at(i),.9]]});T('num'+n,String(n),92,d.px(x),d.py(y),{color:'#ffffff',font:'Georgia',fx:[['Pop',at(i)+.1,.4,{from:0}]]});
  T('step'+n,['Choose','Edit','Share'][i],56,tall?39:d.px(x),d.py(y)+(tall?-2:19),{align:tall?'left':'center',ax:tall?0:50,fx:[['Rise',at(i)+.2,.5,{offset:30}]]});
  T('text'+n,['Pick a template\nand add it','Change words,\npictures, colours','Export the video\non this computer'][i],34,tall?39:d.px(x),d.py(y)+(tall?2.6:28.5),{align:tall?'left':'center',ax:tall?0:50,weight:'normal',lead:130,fx:[['Fade',at(i)+.35,.5]]})}
 d.text('title');for(let n=1;n<4;n++){d.text('step'+n,'Step '+n);d.text('text'+n,'Step '+n+' detail')}
 return d.look(['title','link1.line','link2.line',...[1,2,3].flatMap(n=>['step'+n,'text'+n])],['disc1','disc2','disc3'],{font:['title','step1','step2','step3']})
},{poster:4});
template('checklist','info','Checklist',5,'tick list tasks done',{...PINE,hot:'#8ee08a'},d=>{
 let {T,S,D,u,tall,W,H}=d,l=tall?.13:.3,y0=tall?.36:.36,gap=tall?.105:.145;d.back();
 T('title','قبل ما نسافرو',tall?76:78,50,tall?22:17,{fx:[['Rise',0,.5,{offset:40}]]});
 ['باسبور وڤيزا','تأمين السفر','كاميرا وبطاريات','خريطة بلا أنترنيت'].forEach((s,i)=>{
  let n=i+1,at=.4+i*.55,x=W*(1-l),y=H*(y0+i*gap),r=34*u;
  S('box'+n,'rect',78,78,d.px(x),d.py(y),{rad:18*u,color:d.c.soft,fx:[['Pop',at,.35,{from:60}]]});
  D('tick'+n,'M'+(x-r*.55)+' '+(y+r*.05)+'L'+(x-r*.12)+' '+(y+r*.5)+'L'+(x+r*.75)+' '+(y-r*.6),{lw:11*u,keys:{to:seq([[at+.3,0],[at+.65,100]])}});
  T('item'+n,s,54,d.px(x-70*u),d.py(y),{align:'left',ax:100,weight:'600',fx:[['Slide left',at,.45,{distance:4}]]})});
 d.text('title');for(let n=1;n<5;n++)d.text('item'+n,'Item '+n);
 return d.look(['title',...[1,2,3,4].map(n=>'item'+n)],[1,2,3,4].map(n=>'tick'+n+'.line'),{soft:[1,2,3,4].map(n=>'box'+n),font:['title'],hot:'Tick colour'})
},{poster:3.4});
template('fact-cards','info','Fact cards',5,'icons stagger numbers tips',{...NIGHT,hot:'#ffb454'},d=>{
 let {T,S,D,u,tall,W,H}=d,w=tall?880:520,h=tall?360:600;d.back();
 let icon=[(x,y,r)=>'M'+x+' '+(y-r)+'A'+r+' '+r+' 0 1 1 '+(x-.1)+' '+(y-r)+'ZM'+x+' '+(y-r*.55)+'V'+y+'L'+(x+r*.4)+' '+(y+r*.25),(x,y,r)=>'M'+(x-r)+' '+(y+r*.8)+'L'+(x-r*.25)+' '+(y-r*.7)+'L'+(x+r*.2)+' '+(y+r*.1)+'L'+(x+r*.5)+' '+(y-r*.35)+'L'+(x+r)+' '+(y+r*.8)+'Z',(x,y,r)=>'M'+(x-r)+' '+(y-r*.45)+'H'+(x-r*.45)+'L'+(x-r*.25)+' '+(y-r*.8)+'H'+(x+r*.25)+'L'+(x+r*.45)+' '+(y-r*.45)+'H'+(x+r)+'V'+(y+r*.75)+'H'+(x-r)+'ZM'+x+' '+(y-r*.25)+'A'+r*.38+' '+r*.38+' 0 1 1 '+(x-.1)+' '+(y-r*.25)+'Z'];
 [['6 a.m.','Best light of the day'],['1,800 m','Average camp height'],['2 cameras','One is always charging']].forEach(([a,b],i)=>{
  let n=i+1,at=.15+i*.3,x=tall?W/2:W*(.2+i*.3),y=tall?H*(.22+i*.28):H/2,fx=[['Rise',at,.7,{offset:180}]];
  S('card'+n,'rect',w,h,d.px(x),d.py(y),{rad:32*u,color:d.c.soft,fx});
  let ix=tall?x-300*u:x,iy=tall?y:y-160*u;D('icon'+n,icon[i](ix,iy,(tall?78:70)*u),{fillA:0,lw:9*u,keys:{to:seq([[at+.5,0],[at+1.5,100]],'both')},fx});
  let tx=tall?d.px(x-150*u):d.px(x),o={align:tall?'left':'center',ax:tall?0:50,fx};T('fact'+n,a,76,tx,d.py(y+(tall?-50:50)*u),o);T('text'+n,b,38,tx,d.py(y+(tall?50:170)*u),{...o,weight:'normal',lead:130,wrap:d.px((tall?540:400)*u)})});
 for(let n=1;n<4;n++){d.text('fact'+n,'Fact '+n);d.text('text'+n,'Detail '+n);artVar(d,'icon'+n,'Icon '+n+' (SVG)')}
 return d.look([1,2,3].flatMap(n=>['fact'+n,'text'+n]),[1,2,3].map(n=>'icon'+n+'.line'),{soft:['card1','card2','card3'],font:['fact1','fact2','fact3']})
},{poster:3});
template('pros-cons','info','Two-column comparison',5.5,'pros cons versus options',{...DARK,hot:'#3fbf8f'},d=>{
 let {T,S,D,u,tall,W,H}=d,w=tall?900:780,h=tall?660:700;d.back();
 [['a','By train',['Cheaper','City to city','Time to edit'],d.c.hot,true],['b','By van',['Fuel and tolls','Stop anywhere','Sleep on board'],'#e2705f',false]].forEach(([k,head,rows,c,good],i)=>{
  let x=tall?W/2:W*(.28+i*.44),y=tall?H*(.27+i*.46):H*.52,at=.1+i*.25,how=i?'Slide left':'Slide right';
  S(k+'_panel','rect',w,h,d.px(x),d.py(y),{rad:28*u,color:d.c.soft,fx:[[how,at,.7,{distance:10}]]});S(k+'_head','rect',w,140,d.px(x),d.py(y-(h/2-70)*u),{corners:true,r1:28*u,r2:28*u,r3:0,r4:0,color:c,fx:[[how,at,.7,{distance:10}]]});
  T(k+'_title',head,62,d.px(x),d.py(y-(h/2-70)*u),{color:'#0e1722',fx:[[how,at,.7,{distance:10}]]});
  rows.forEach((s,j)=>{let yy=y+(-h/2+240+j*(tall?145:160))*u,xx=x-(w/2-85)*u,r=24*u,a=.9+j*.45+i*.2;
   D(k+'_sign'+(j+1),good?'M'+(xx-r)+' '+yy+'L'+(xx-r*.2)+' '+(yy+r*.7)+'L'+(xx+r)+' '+(yy-r*.7):'M'+(xx-r*.8)+' '+(yy-r*.8)+'L'+(xx+r*.8)+' '+(yy+r*.8)+'M'+(xx+r*.8)+' '+(yy-r*.8)+'L'+(xx-r*.8)+' '+(yy+r*.8),{line:c,lw:9*u,keys:{to:seq([[a,0],[a+.4,100]])}});
   T(k+(j+1),s,50,d.px(xx+70*u),d.py(yy),{align:'left',ax:0,weight:'600',fx:[['Rise',a,.45,{offset:26}]]})})});
 for(let k of 'ab'){d.text(k+'_title',k==='a'?'First column':'Second column');for(let n=1;n<4;n++)d.text(k+n,(k==='a'?'First':'Second')+' column, line '+n)}
 d.on('bad','Second colour','color','#e2705f',['b_head.color','b_sign1.line','b_sign2.line','b_sign3.line'],{brand:'secondary'});
 return d.look(['a1','a2','a3','b1','b2','b3'],['a_head','a_sign1.line','a_sign2.line','a_sign3.line'],{soft:['a_panel','b_panel'],font:['a_title','b_title'],hot:'First colour'})
},{poster:4});
template('callouts','info','Callout diagram',6,'labels leader lines anatomy explain',{...DARK,hot:'#ffd166'},d=>{
 let {I,S,T,D,u,tall,W,H}=d;d.back();
 I('picture',2,W*(tall?.9:.56),H*(tall?.5:.76),50,50,{round:20*u,fx:[['Fade',0,.6]],keys:{zoom:seq([[0,112],[6,100]],'line')}});
 let list=tall?[[.36,.36,.24,.16,'Ridge'],[.66,.46,.76,.12,'Snow line'],[.32,.62,.24,.88,'Old path'],[.68,.66,.76,.84,'River bed']]:[[.36,.34,.12,.22,'Ridge'],[.62,.4,.88,.26,'Snow line'],[.38,.66,.12,.76,'Old path'],[.66,.7,.88,.8,'River bed']];
 list.forEach(([ax,ay,lx,ly,s],i)=>{let n=i+1,at=.7+i*.65,x=ax*W,y=ay*H,X=lx*W,Y=ly*H,side=lx<.5?1:-1,elbow=tall?x+' '+(Y+(Y<y?90:-90)*u)+'L'+X+' '+(Y+(Y<y?50:-50)*u):(X+side*(130*u))+' '+Y;
  D('lead'+n,'M'+x+' '+y+'L'+elbow,{lw:4*u,keys:{to:seq([[at,0],[at+.5,100]],'both')}});
  S('ring'+n,'ellipse',46,46,ax*100,ay*100,{fillA:25,line:d.c.hot,lw:5*u,keys:{scale:seq([[at-.2,0],[at+.3,100,'both'],[at+1.3,125],[at+2.3,100]],'over')}});
  T('name'+n,s,tall?44:42,lx*100,ly*100,{fx:[['Pop',at+.4,.4,{from:70}]]})});
 slot(d,'picture','Picture');frameVars(d,'picture');for(let n=1;n<5;n++)d.text('name'+n,'Label '+n);for(let n=1;n<5;n++){d.on('ax'+n,'Anchor '+n+' X %','number',list[n-1][0]*100,['ring'+n+'.x'],{min:0,max:100});d.on('ay'+n,'Anchor '+n+' Y %','number',list[n-1][1]*100,['ring'+n+'.y'],{min:0,max:100})}
 return d.look([1,2,3,4].map(n=>'name'+n),[1,2,3,4].flatMap(n=>['lead'+n+'.line','ring'+n+'.line','ring'+n]),{font:[1,2,3,4].map(n=>'name'+n),hot:'Line colour'})
},{poster:4});
template('flow','info','Flow diagram',6,'hierarchy tree nodes arrows org',{...PAPER,bg:'#f4f6f8',hot:'#2f6fb3',soft:'#ffffff'},d=>{
 let {S,T,D,u,tall,W,H}=d;d.back();
 let nodes=tall?[['A',.5,.17,'Idea'],['B',.27,.43,'Script'],['C',.73,.43,'Shoot'],['D',.5,.67,'Edit'],['E',.5,.86,'Publish']]:[['A',.13,.5,'Idea'],['B',.37,.27,'Script'],['C',.37,.73,'Shoot'],['D',.62,.5,'Edit'],['E',.87,.5,'Publish']],at={A:.1,B:1,C:1.2,D:2.2,E:3.1},w=(tall?360:320)*u,h=150*u,find=k=>nodes.find(n=>n[0]===k);
 for(let [a,b] of [['A','B'],['A','C'],['B','D'],['C','D'],['D','E']]){
  let p=find(a),q=find(b),x=p[1]*W,y=p[2]*H,X=q[1]*W,Y=q[2]*H,s;
  if(tall){y+=h/2+8*u;Y-=h/2+10*u;let m=(y+Y)/2;s=Math.abs(x-X)<1?'M'+x+' '+y+'V'+Y:'M'+x+' '+y+'V'+m+'H'+X+'V'+Y}else{x+=w/2+8*u;X-=w/2+10*u;let m=(x+X)/2;s=Math.abs(y-Y)<1?'M'+x+' '+y+'H'+X:'M'+x+' '+y+'H'+m+'V'+Y+'H'+X}
  D('arrow_'+a+b,s,{line:d.c.ink,lw:5*u,marker:'arrow',head:26*u,keys:{to:seq([[at[b]-.5,0],[at[b]+.05,100]],'both')}})}
 for(let [k,x,y,s] of nodes){let first=k==='A'||k==='E';S('node'+k,'rect',10,10,x*100,y*100,{width:w,height:h,rad:first?h/2:18*u,color:first?d.c.hot:d.c.soft,line:d.c.hot,lw:5*u,fx:[['Pop',at[k],.5,{from:50}]]});T('name'+k,s,48,x*100,y*100,{color:first?'#ffffff':d.c.ink,weight:'600',fx:[['Fade',at[k]+.2,.35]]})}
 nodes.forEach(([k],i)=>d.text('name'+k,'Box '+(i+1)));
 return d.look(['nameB','nameC','nameD',...['AB','AC','BD','CD','DE'].map(k=>'arrow_'+k+'.line')],['nodeA','nodeE',...'ABCDE'.split('').map(k=>'node'+k+'.line')],{soft:['nodeB','nodeC','nodeD'],font:'ABCDE'.split('').map(k=>'name'+k)})
},{poster:4.2});
