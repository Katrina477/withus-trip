import { chromium } from 'playwright';
const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:180},deviceScaleFactor:3});
await p.setContent('<style>body{margin:0}</style><canvas width="1170" height="540" style="width:390px;height:180px"></canvas>');
await p.evaluate(()=>{
const c=document.querySelector('canvas').getContext('2d');c.scale(3,3);
let seed=371;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
const gold='#ecd298';
function line(d,width=.6,alpha=.8,color=gold){
 c.strokeStyle=color;c.lineWidth=width;c.globalAlpha=alpha;c.stroke(new Path2D(d));c.globalAlpha=1
}
function disc(x,y,r,fill){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
c.fillStyle='#274c43';c.fillRect(0,0,390,180);
const x=218,y=97;disc(x,y,15,'#dfbc7a');
for(let i=0;i<107;i++){
 const a=i*Math.PI*2/107,r=18,R=28+6*(i%2)+rnd()*5;
 line('M'+(x+r*Math.cos(a))+' '+(y+r*Math.sin(a))+'L'+(x+R*Math.cos(a))+' '+(y+R*Math.sin(a)),.42,.54)
}
for(let i=0;i<30;i++){let a=140+rnd()*135,h=62+rnd()*54;line('M'+a+' '+h+'h'+(4+rnd()*21),.36,.28)}
for(let [a,h,k] of [[150,58,1],[165,52,.7],[168,64,.5]]){
 c.save();c.translate(a,h);c.scale(k,k);line('M-7 -3 Q-3 -3 0 0 Q2 -4 7 -5',.95);c.restore()
}
function ridge(points,col,phase){
 let path='',j=1;
 const heights=[];
 for(let i=0;i<=390;i++){
 if(i>points[j][0])j++;
 const [a,v]=points[j-1],[b,w]=points[j],h=v+(w-v)*(i-a)/(b-a)+Math.sin(i*.29+phase)*.8+Math.sin(i*.83)*.35+rnd()*1.3;
 heights.push(h);path+=(i?'L':'M')+i+' '+h.toFixed(2);
 }
 c.fillStyle=col;c.fill(new Path2D(path+'V180H0Z'));line(path,.56,.81);
 for(let i=0;i<390;i+=1.9){
 const h=heights[Math.round(i)]+1.4,dx=(phase-1.4)*5;
 line('M'+i+' '+h+'q'+dx+' 6 '+(dx*2)+' '+(9+rnd()*15),.38,.25);
 }
}
ridge([[0,111],[48,112],[100,99],[119,104],[156,83],[173,92],[180,91],[210,109],[247,98],[268,107],[302,96],[338,114],[390,104]],'#527564',1);
ridge([[0,105],[38,115],[74,108],[116,121],[150,105],[195,119],[230,116],[260,105],[271,107],[295,99],[317,112],[390,94]],'#385f54',2);
c.fillStyle='#26493f';c.fillRect(0,121,390,59);line('M0 121H390',.7);
for(let i=0;i<225;i++){
 let a=rnd()*390,h=123+rnd()*57;line('M'+a+' '+h+'h'+(rnd()*23+4),.5,.11+rnd()*.32)
}
for(let i=0;i<38;i++){line('M'+(195+rnd()*32)+' '+(122+rnd()*40)+'h'+(rnd()*16),.7,.63)}
function shore(d){
 c.fillStyle='#193d36';c.fill(new Path2D(d+'V181H0Z'));line(d,.8)
}
shore('M0 101Q30 108 54 120T154 134Q88 138 126 145L195 158L0 174');
shore('M0 180L390 180V95Q365 105 348 117T278 131L354 134Q304 135 255 156L390 159');
for(let i=0;i<85;i++){
 let a=rnd()*390;if(a>106&&a<324)continue;let h=118+rnd()*48;line('M'+a+' '+h+'l'+(5+rnd()*19)+' 2',.42,.32);
}
line('M164 133h23l-4 2h-15zM176 132v-17l-10 16h8M178 121l6 10h-6',.82,1);
});
await p.screenshot({path:'src/static/engraving.png'});await b.close();
