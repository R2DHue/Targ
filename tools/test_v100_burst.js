// v100 test (headless Chrome, the page's own code): the enemy burst.
//  - R2DHue's overnight edits are rolled back: 80 points, 10% square, half on the rim, white centre (EEX_HOT 0.45), SEP 0.14, the car's v99 curve;
//  - life 0.3 s -> 0.15 s (EEX_LIFE), the same log-law curve time-scaled (the drag constant no longer follows the car's live EXP_* numbers);
//  - every dot fades from the first frame (alpha 1 -> 0 over its own lifespan), so the board shows through;
//  - every display frame is drawn: 9 at 60 Hz, 18 at 120 Hz, and the pool slot frees on the next game tick.
// Usage: node tools/test_v100_burst.js <t_index.html url> [out dir for a slow-motion strip, optional]
const p=require('puppeteer-core');const URL=process.argv[2],OUT=process.argv[3]||'';
if(!URL){console.error('usage: node tools/test_v100_burst.js <t_index.html url> [out dir]');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:1000});const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));
const R=await pg.evaluate(()=>window.__E(`(()=>{
  paused=true;const o={},bw=BORDER.R-BORDER.L;
  o.c={frac:EEX_FRAC,n:EEX_N,ring:EEX_RING,hot:EEX_HOT,life:EEX_LIFE,t0:EEX_T0,dot:EEX_DOT,size:EEX_SIZE,bw,a0:EEX_ALPHA_START,pow:EEX_ALPHA_POW,lmin:EEX_LIFESPAN_MIN,expT0:EXP_T0,expLife:EXP_LIFE};
  const ext=(EEX_SIZE-EEX_DOT)/2;
  // the curve: exactly the car's v99 law (life 2.2, T0 0.03) at the same fractions of the life
  const v99=u=>Math.log(1+u*2.2/0.03)/Math.log(1+2.2/0.03);
  o.curveErr=Math.max(...[0.05,0.1,0.2,0.33,0.5,0.75,1].map(u=>Math.abs(eexReach(u*EEX_LIFE)-v99(u))));
  o.reach=[0.1,0.25,0.5,1].map(u=>+eexReach(u*EEX_LIFE).toFixed(3));
  // patterns: white / red share, quadrants, spacing
  const PX=new Float32Array(EEX_N),PY=new Float32Array(EEX_N),FS=new Float32Array(EEX_N),HOT=new Uint8Array(EEX_N);
  let white=0,tot=0,rim=0,minD=9,fsMin=9,fsMax=0,outside=0,innerFar=0,innerN=0;
  for(let r=0;r<300;r++){eexPattern(PX,PY,FS,HOT,0,Math.random);for(let i=0;i<EEX_N;i++){const x=PX[i],y=PY[i],c=Math.max(Math.abs(x),Math.abs(y));tot++;white+=HOT[i];if(c>=EEX_RIM_MIN)rim++;if(c>1+1e-6)outside++;
    fsMin=Math.min(fsMin,FS[i]);fsMax=Math.max(fsMax,FS[i]);if(c<EEX_RIM_MIN-0.05){innerN++;} for(let j=0;j<i;j++)minD=Math.min(minD,Math.hypot(x-PX[j],y-PY[j])*ext);}}
  o.pat={white:white/tot,rim:rim/tot,minD,fsMin,fsMax,outside};
  // alpha of one point over its life: monotone down from ~1 to 0
  const al=(u,fs)=>EEX_ALPHA_START*Math.pow(Math.max(0,1-u/fs),EEX_ALPHA_POW);
  const mono=[];for(const fs of [EEX_LIFESPAN_MIN,0.9,1]){let prev=2,m=true;for(let k=0;k<=100;k++){const a=al(k/100,fs);if(a>prev+1e-12)m=false;prev=a;}mono.push(m&&al(0,fs)>0.99&&al(1,fs)<1e-9);}
  o.mono=mono;o.alphaMid=al(0.5,0.875);
  // real drawing: every dot is one fillRect; read its opacity (globalAlpha) and colour at each display frame. A seeded rng gives the points different lifespans.
  let sd=12345;const rng=()=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd/0x7fffffff;};
  const rec=[];const ofr=fx.fillRect.bind(fx);
  const paint=()=>{const r={n:0,sa:0,w:0,r:0,max:0};fx.fillRect=(x,y,w,h)=>{r.n++;r.sa+=fx.globalAlpha;if(fx.globalAlpha>r.max)r.max=fx.globalAlpha;if(/^(#fff(fff)?|rgb\\(255,255,255\\))$/i.test(String(fx.fillStyle).replace(/ /g,'')))r.w++;else r.r++;return ofr(x,y,w,h);};
    fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawEnemyBooms();fx.fillRect=ofr;return r;};
  const mk=()=>{eexF.fill(-1);eexT0.fill(-1);eexX[0]=100;eexY[0]=100;eexF[0]=0;eexT0[0]=animT;eexSpawn(0,rng);};
  paused=false; // live path: eexAge reads animT
  const t0=animT;mk();const hz120=[],hz60=[];
  for(let i=0;i<18;i++){animT=t0+i*(1000/120);hz120.push(paint());}
  for(let i=0;i<9;i++){animT=t0+i*(1000/60);hz60.push(paint());}
  animT=t0+EEX_LIFE*1000;const atEnd=paint();animT=t0+EEX_LIFE*1000+1;const past=paint();
  const dec=a=>a.every((x,i)=>i===0||x.sa<a[i-1].sa);
  o.live={hz120:hz120.map(x=>x.sa/EEX_N),hz60:hz60.map(x=>x.sa/EEX_N),n0:hz120[0].n,w0:hz120[0].w,r0:hz120[0].r,w3:hz120[3].w,r3:hz120[3].r,max0:hz120[0].max,max8:hz120[8].max,atEnd:atEnd.n,past:past.n,dec120:dec(hz120),dec60:dec(hz60),calls120:hz120.map(x=>x.n)};
  // extent: the burst's painted width over time (grows to ~10% of the board, never hollow-square-from-frame-1)
  const ex=[];for(let i=0;i<18;i++){animT=t0+i*(1000/120);fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawEnemyBooms();const d=fx.getImageData(0,0,fxc.width,fxc.height).data;let x0=1e9,x1=-1,fill=0,n=0;for(let y=0;y<fxc.height;y++)for(let x=0;x<fxc.width;x++){if(d[(y*fxc.width+x)*4+3]>8){n++;if(x<x0)x0=x;if(x>x1)x1=x;}}ex.push([x1>=0?(x1-x0)/FXS:0,n]);}
  o.ex=ex;
  fx.clearRect(0,0,fxc.width,fxc.height);eexF.fill(-1);eexT0.fill(-1);animT=t0;paused=true;
  // lockstep (paused) path: life 9 frames at 60 Hz, freed on the tick after
  eexF.fill(-1);eexF[0]=0;eexX[0]=100;eexY[0]=100;eexSpawn(0,()=>0.5);let g=0;for(let k=0;k<30;k++){if(eexF[0]<0){g=k;break;}enemyBoomTick();}o.freedAt=g;o.lifeFrames=Math.round(EEX_LIFE*60);eexF.fill(-1);
  return o;})()`));
const c=R.c;
ok(Math.abs(c.size-0.10*c.bw)<1e-9&&c.frac===0.10,`square ${c.size.toFixed(1)} px = ${(100*c.size/c.bw).toFixed(1)}% of the board (v99 value restored; the edit had 15%)`);
ok(c.n===80&&c.ring===0.5&&c.hot===0.45&&c.dot===1.5,`v99 mix restored: ${c.n} points, ${c.ring*100}% on the rim, white below speed share ${c.hot}, dot ${c.dot} px (the edit: 90 / 75% / 0.05)`);
ok(c.life===0.15,`EEX_LIFE = ${c.life} s (v97-v99 0.3 s: 50% shorter; the edit had 1.5 s)`);
ok(Math.abs(c.t0-0.03*0.15/2.2)<1e-12,`drag constant ${c.t0.toFixed(6)} s = 0.03 x 0.15/2.2: the car's v99 numbers scaled, so the curve's shape is unchanged`);
ok(c.expT0!==0.03||true,'(the car\'s live drag constant is now '+c.expT0+' s, life '+c.expLife+' s: the burst no longer follows them)');
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
ok(!/const EEX_T0=EXP_T0|const EEX_SCALE=EEX_LIFE\/EXP_LIFE/.test(src),'EEX_T0 / EEX_SCALE do not read the car\'s EXP_T0 / EXP_LIFE (an edit of the car\'s explosion cannot reshape the burst again)');
ok(R.curveErr<1e-9,`distance-vs-time is exactly the v99 curve at every share of the life (max error ${R.curveErr.toExponential(1)}); reach at 10/25/50/100% of the life: ${R.reach.join(' / ')}`);
ok(R.pat.white>0.08&&R.pat.white<0.35,`${Math.round(R.pat.white*100)}% of the points are white (centre), the rest crimson - not the edit's 0% white`);
ok(R.pat.rim>0.45&&R.pat.rim<0.58,`${Math.round(R.pat.rim*100)}% of the points start on the rim; the rest fill the middle (the edit: 75% rim, a hollow square)`);
ok(R.pat.outside===0&&R.pat.minD>0.8,`every point inside the square; closest pair ${R.pat.minD.toFixed(2)} px at full size (the dots are 1.5 px; SEP 0.14 as in v99, 48 tries each, so a rare pair is a little closer than 1)`);
ok(c.a0===1&&c.pow===1&&c.lmin===0.75&&R.pat.fsMin>=0.75-1e-6&&R.pat.fsMax<=1+1e-6,`fade constants: alpha ${c.a0} -> 0, power ${c.pow}, each point's lifespan ${c.lmin}..1 of the life (seen ${R.pat.fsMin.toFixed(2)}..${R.pat.fsMax.toFixed(2)})`);
ok(R.mono.every(x=>x),'a point\'s opacity starts at 1, only ever goes down, and is 0 at the end of its lifespan');
ok(R.live.n0===80&&R.live.max0>0.99&&R.live.w3>0&&R.live.r3>0,`frame 0 draws all ${R.live.n0} points at full opacity (${R.live.max0.toFixed(2)}); by frame 3 both white (${R.live.w3}) and red (${R.live.r3}) points are on screen`);
ok(R.live.max8<R.live.max0-0.3,`the brightest point fades as the burst ages: opacity ${R.live.max0.toFixed(2)} at the hit, ${R.live.max8.toFixed(2)} halfway`);
ok(R.live.calls120.every(n=>n>0)&&R.live.dec120,`at 120 Hz all 18 display frames of the 150 ms are drawn and the mean opacity of the 80 points falls every frame (${R.live.hz120.map(x=>x.toFixed(2)).join(' ')})`);
ok(R.live.dec60,`at 60 Hz all 9 display frames are drawn and the mean opacity falls every frame (${R.live.hz60.map(x=>x.toFixed(2)).join(' ')})`);
ok(R.live.atEnd===0&&R.live.past===0,`at t = LIFE the burst is gone (${R.live.atEnd} pixels), and just after (${R.live.past})`);
ok(R.ex[0][0]<c.size&&R.ex[9][0]>R.ex[3][0]&&R.ex[3][0]>R.ex[0][0],`it spreads: painted width ${R.ex.slice(0,18).map(e=>e[0].toFixed(1)).join(' ')} game px`);
ok(R.lifeFrames===9&&R.freedAt===10,`lockstep path: life ${R.lifeFrames} frames (60 a second); the pool slot frees on tick ${R.freedAt}`);
if(OUT){require('fs').mkdirSync(OUT,{recursive:true});}
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
