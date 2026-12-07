// node tools/test_explosion.js -- v86: the Defender-style car explosion, its code pulled straight out of index.html (v88: stronger,
// distance-driven deceleration; v89: the gaps are punched in the fuchsia frame with rounded corners, the black trails are gone).
// Checks, for deaths in all four corners, the centre and edge midpoints: the rim passes every corner of the board, dots cross
// all four sides of the frame (so each side gets gaps), every gap lies on the frame's drawn path (round the corners too, at the
// angle of the path there), gaps are cut only once their dot gets there, and the frame is whole again on respawn.
const fs=require('fs');const src=fs.readFileSync(__dirname+'/../index.html','utf8');
const a=src.indexOf("// ---------- the player's car explodes like"),b=src.indexOf('// ---------- a destroyed enemy bursts');if(a<0||b<0)throw new Error('explosion code not found');
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
const env=new Function('m','alive','boardUp','fxc','fx','FXS','acc','document','buf',src.slice(a,b)+';return {boomK,expG,EXP_T0,boomStart,boomTick,drawFrame,frameHit,drawBoom,get boom(){return boom},get frameCut(){return frameCut},EXP_N,EXP_RING,EXP_RIM_MIN,EXP_REACH,EXP_LIFE,EXP_MARGIN,EXP_HOLE,BORDER,FRAME,expDX,expDY,expHT,expHX,expHY,expHA};');
const pal=[[0,255,0],[255,255,255],[0,0,0],[0,255,255],[255,255,0],[0,255,255],[255,0,0],[0,0,255]];
let isAlive=false;// v100: the car's dots are drawn as pluses, three rect()s each, all in ONE path filled once (beginPath ... rect x 3N ... fill); n counts dots = rects / 3
const calls={n:0,img:0,r:0,fills:0};const fx={setTransform(){},fillRect(){calls.fr=(calls.fr||0)+1;},beginPath(){calls.r=0;},rect(){calls.r++;},fill(){calls.fills++;calls.n+=calls.r/3;calls.r=0;},drawImage(){calls.img++;},globalAlpha:1,fillStyle:''};
// the frame's own canvas: records the gaps cut into it (fillRect while compositing is destination-out) and full redraws (stroke)
const cut=[];let strokes=0;const g={comp:'source-over',T:[1,0,0,1,0,0],setTransform(...a){this.T=a;},clearRect(){},beginPath(){},moveTo(){},lineTo(){},arcTo(){},closePath(){},
  stroke(){strokes++;cut.length=0;},set globalCompositeOperation(v){this.comp=v;},get globalCompositeOperation(){return this.comp;},
  fillRect(x,y,w,h){if(this.comp==='destination-out')cut.push({T:this.T.slice(),w,h});}};
const doc={createElement:()=>({width:0,height:0,getContext:()=>g})};
const E=env({palette:pal},()=>isAlive,()=>true,{width:240*4,height:256*4},fx,4,0,doc,new Uint32Array(65536));const B=E.BORDER,F=E.FRAME;
// distance from (x,y) to the frame's centre line (rounded rectangle)
const onPath=(x,y)=>{const r=B.RC,cx=Math.min(Math.max(x,B.L+r),B.R-r),cy=Math.min(Math.max(y,B.T+r),B.B-r);
  if((x<B.L+r||x>B.R-r)&&(y<B.T+r||y>B.B-r))return Math.abs(Math.hypot(x-cx,y-cy)-r);return Math.min(Math.abs(x-B.L),Math.abs(x-B.R),Math.abs(y-B.T),Math.abs(y-B.B));};
ok(B.L===F.L-F.W/2&&B.R===F.R+F.W/2&&B.RC===F.RI+F.W/2,`gaps go on the stroke's centre line: x ${B.L}..${B.R}, y ${B.T}..${B.B}, corner radius ${B.RC}`);
const where={'top-left':[F.L+5,F.T+5],'top-right':[F.R-5,F.T+5],'bottom-left':[F.L+5,F.B-5],'bottom-right':[F.R-5,F.B-5],centre:[120,136],'left edge':[F.L+5,136],'top edge':[120,F.T+5]};
let corners=0;
for(const [name,[x,y]] of Object.entries(where)){
  isAlive=false;E.boomStart(x,y);
  const far=Math.max(...[[B.L,B.T],[B.R,B.T],[B.L,B.B],[B.R,B.B]].map(([px,py])=>Math.hypot(px-x,py-y)));
  let minRim=1e9,sides={L:0,R:0,T:0,B:0,corner:0},off=0,badAng=0;const nR=Math.round(E.EXP_N*E.EXP_RING),r=B.RC;
  for(let i=0;i<nR;i++)minRim=Math.min(minRim,Math.hypot(E.expDX[i],E.expDY[i])*E.boomK(E.EXP_REACH));
  for(let i=0;i<E.EXP_N;i++){if(E.expHT[i]>E.EXP_LIFE)continue;const hx=E.expHX[i],hy=E.expHY[i],ha=E.expHA[i];if(onPath(hx,hy)>1e-3)off++; // (stored as 32-bit floats)
    const kx=hx<B.L+r-1e-3?B.L+r:hx>B.R-r+1e-3?B.R-r:null,ky=hy<B.T+r-1e-3?B.T+r:hy>B.B-r+1e-3?B.B-r:null;
    if(kx!==null&&ky!==null){sides.corner++;if(Math.abs(Math.cos(ha)*(hx-kx)+Math.sin(ha)*(hy-ky))>1e-3)badAng++;} // along the arc: at right angles to its radius
    else if(Math.abs(hx-B.L)<1e-3||Math.abs(hx-B.R)<1e-3){sides[hx<120?'L':'R']++;if(Math.abs(Math.cos(ha))>1e-6)badAng++;}
    else{sides[hy<136?'T':'B']++;if(Math.abs(Math.sin(ha))>1e-6)badAng++;}}
  corners+=sides.corner;
  ok(minRim>=far,`${name}: slowest rim dot at ${E.EXP_REACH}s = ${minRim.toFixed(0)} px >= farthest board corner ${far.toFixed(0)} px`);
  ok(sides.L>0&&sides.R>0&&sides.T>0&&sides.B>0,`${name}: dots cross every side of the frame ${JSON.stringify(sides)}`);
  ok(off===0&&badAng===0,`${name}: every gap is on the frame's drawn path (${off} off) and lies along it (${badAng} at a wrong angle)`);
  // gaps cut into the frame canvas: none at the start, one per due dot later, each EXP_HOLE long, wide enough for the stroke; healed with the next car
  E.drawFrame();const c0=cut.length;let early=0;
  for(let f=0;f<E.EXP_LIFE*60+2;f++){E.boomTick();const before=cut.length;E.drawFrame();const t=E.boom.f/60;
    for(let q=before;q<cut.length;q++){const T=cut[q].T,px=T[4]/4,py=T[5]/4;let i=-1,bd=1e9;for(let k=0;k<E.EXP_N;k++){const d=Math.hypot(E.expHX[k]-px,E.expHY[k]-py);if(d<bd){bd=d;i=k;}}if(E.expHT[i]>t+1e-9)early++;}}
  const due=[...E.expHT].filter(t=>t<=E.boom.f/60).length,szOk=cut.every(c=>c.w===E.EXP_HOLE*4&&c.h===(F.W+1)*4);
  ok(c0===0&&cut.length===due&&early===0&&szOk,`${name}: ${cut.length} gaps cut, one per dot that has crossed (${due}), none before its dot arrives, each ${E.EXP_HOLE} x ${F.W+1} px`);
  ok(E.boom&&E.boom.holes,`${name}: gaps still there after the explosion has faded (car not back yet)`);
  isAlive=true;E.boomTick();const s0=strokes;E.drawFrame();ok(!E.boom&&strokes===s0+1&&E.frameCut===0,`${name}: next car on the board -> the frame is redrawn whole`);
}
ok(corners>0,`gaps land on the rounded corners too (${corners} over all the deaths)`);
// v88 deceleration: speed falls with the distance flown - a hard burst, then a long crawl - and the gap times follow the same law
{isAlive=false;E.boomStart(120,136);const sp=t=>(E.boomK(t+0.01)-E.boomK(t))/0.01,s0=sp(0),s5=sp(0.5),sR=sp(E.EXP_REACH),sL=sp(E.EXP_LIFE-0.02);
 // v100: the user's edit has EXP_REACH = EXP_LIFE (2 s), so the rim's speed at REACH and just before the end are the same crawl: sR <= sL
 ok(s0>s5&&s5>sL&&sL>=sR&&s0/sR>40,`speed falls all the way: ${s0.toFixed(0)} -> ${s5.toFixed(0)} (0.5 s) -> ${sR.toFixed(0)} (${E.EXP_REACH} s) -> ${sL.toFixed(0)} px/s at the end (x${(s0/sR).toFixed(0)} by EXP_REACH; v87: x28)`);
 const q=t=>E.boomK(t)/E.boomK(E.EXP_REACH);
 ok(q(0.2)>0.5&&q(0.75)>0.8,`burst: ${(100*q(0.2)).toFixed(0)}% of the way out by 0.2 s, ${(100*q(0.75)).toFixed(0)}% by 0.75 s, then a crawl`);
 // "loses more momentum the farther out": speed x distance-flown is falling, i.e. speed drops faster than 1/distance... at least: speed is a falling function of distance
 let mono=true,prevS=1e9;for(let t=0;t<E.EXP_LIFE;t+=0.05){const v=sp(t);if(v>=prevS)mono=false;prevS=v;}
 ok(mono,'the farther out, the slower: speed falls at every step of the flight');
 ok(Math.abs(Math.log(s5/sR)-(E.boomK(E.EXP_REACH)-E.boomK(0.5))/(E.boomK(E.EXP_REACH)/Math.log(1+E.EXP_REACH/E.EXP_T0)))<0.01,'speed = opening speed x e^(-distance/L): the same share of speed is lost for every pixel flown');
 ok(E.boomK(E.EXP_LIFE)>=E.boomK(E.EXP_REACH),'still creeping outward (or arrived) until it fades');
 ok(E.EXP_REACH<=E.EXP_LIFE,`the rim is past the farthest corner at ${E.EXP_REACH} s, no later than the life of ${E.EXP_LIFE} s (the user's edit: equal)`);
 let worst=0;for(let i=0;i<E.EXP_N;i++){if(E.expHT[i]>E.EXP_LIFE)continue;const r=Math.hypot(E.expDX[i],E.expDY[i])*E.boomK(E.expHT[i]);
   const d=Math.hypot(E.expHX[i]-120,E.expHY[i]-136);worst=Math.max(worst,Math.abs(r-d));}
 ok(worst<0.01,`each gap is punched the moment its dot gets there (worst miss ${worst.toFixed(2)} px)`);}
ok(!/scarStart|drawScar|EXP_TRAIL/.test(src),'v89: the black-trail code (scarStart / drawScar / EXP_TRAIL*) is gone');
// drawing: one fillRect per visible dot, no allocations of particle storage per frame
isAlive=false;E.boomStart(120,136);for(let f=0;f<30;f++)E.boomTick();calls.n=0;calls.fills=0;calls.fr=0;E.drawBoom();ok(calls.n>0&&calls.n<=E.EXP_N&&calls.fills===1&&!calls.fr,`a frame draws ${calls.n} plus-shaped dots (<= ${E.EXP_N}) in one path, one fill`);
for(let f=0;f<E.EXP_LIFE*60;f++)E.boomTick();calls.n=0;calls.fills=0;E.drawBoom();ok(calls.n===0&&calls.fills===0,'after EXP_LIFE nothing is drawn');
// the blocky explosion pictures are not drawn
ok(/!\(m\.noBlocky&&\(pc&15\)>=8&&\(pc&15\)<=13\)\)drawS\(pc/.test(src)&&/const EXP_HIDE_BLOCKY=true/.test(src),'render skips the car pictures 8-13 (the green blocky explosion)');
console.log(bad?bad+' failed':'all passed');
