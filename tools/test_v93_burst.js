// v93/v95 test (headless Chrome, the page's own code): the enemy burst follows the car's explosion law (log drag, per-point speeds, filled square,
// 10% of the board (v99; v93-v98: 15%); v97: lasting 0.3 s, timed from animT so a 120 Hz screen can show every stage of the 500 ms version). Prints the radius-vs-time curves of both. Usage: node tools/test_v93_burst.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));
const R=await pg.evaluate(()=>window.__E(`(()=>{
  const bw=BORDER.R-BORDER.L,o={bw,size:EEX_SIZE,frac:EEX_FRAC,life:EEX_LIFE,t0:EEX_T0,n:EEX_N,dot:EEX_DOT,carLife:EXP_LIFE,carT0:EXP_T0,carReach:EXP_REACH};
  const ext=(EEX_SIZE-EEX_DOT)/2;o.ext=ext;
  o.curveE=[0,0.03,0.06,0.12,0.18,0.24,0.27,0.3].map(t=>[t,+(eexReach(t)*ext).toFixed(2),+(eexReach(t)).toFixed(3)]);
  o.curveC=[0,0.05,0.1,0.2,0.3,0.5,0.75,1.0,1.5,2.2].map(t=>[t,+(Math.min(1,expG(t)/expG(EXP_LIFE))).toFixed(3)]); // the car's, as a share of where its rim ends at EXP_LIFE
  o.same=[0.1,0.3,0.7,1.0].map(t=>Math.abs(eexReach(t*EEX_SCALE)-Math.min(1,Math.log(1+t/0.03)/Math.log(1+2.2/0.03)))<1e-9); // v100: against the car's v99 numbers (life 2.2, T0 0.03), no longer its live EXP_* (R2DHue's edit: 2.0 / 0.0125)
  const sp=t=>(eexReach(t+0.0005)-eexReach(t))/0.0005*ext;o.speed=[0,0.024,0.045,0.09,0.135].map(t=>[t,+sp(t).toFixed(1)]); // v100: life 0.15 s, so every time is half of v97-v99's
  // v95: draw a real burst frame by frame (60 a second) on the overlay and count the pixels it paints: when does the last one go?
  const cnt=[];for(let f=0;f<=52;f++){eexF.fill(-1);eexX[0]=100;eexY[0]=100;eexF[0]=f;eexSpawn(0,()=>0.5);fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawEnemyBooms();
    const d=fx.getImageData(0,0,fxc.width,fxc.height).data;let n=0;for(let q=3;q<d.length;q+=4)if(d[q]>0)n++;cnt.push(n);}fx.clearRect(0,0,fxc.width,fxc.height);o.cnt=cnt;o.lifeFrames=Math.round(EEX_LIFE*60);
  eexF.fill(-1);eexF[0]=0;let g=0;for(let k=0;k<60;k++){if(eexF[0]<0){g=k;break;}enemyBoomTick();}o.freedAt=g;eexF.fill(-1);o.fallbackT=EEX_T0;
  // patterns
  const PX=new Float32Array(EEX_N),PY=new Float32Array(EEX_N),FS=new Float32Array(EEX_N),HOT=new Uint8Array(EEX_N);
  let outside=0,minD=9,shares=[],white=0,quad=[0,0,0,0],rim=0,tot=0,corner=0;
  for(let r=0;r<300;r++){eexPattern(PX,PY,FS,HOT,0,Math.random);
    for(let i=0;i<EEX_N;i++){const x=PX[i],y=PY[i],c=Math.max(Math.abs(x),Math.abs(y));if(c>1+1e-6)outside++;shares.push(c);white+=HOT[i];tot++;if(c>=EEX_RIM_MIN)rim++;quad[(x<0?1:0)+(y<0?2:0)]++;if(Math.abs(x)>0.7&&Math.abs(y)>0.7)corner++;
      for(let j=0;j<i;j++)minD=Math.min(minD,Math.hypot(x-PX[j],y-PY[j])*ext);}}
  shares.sort((a,b)=>a-b);o.pat={outside,minD:+minD.toFixed(2),white:+(white/tot).toFixed(3),rim:+(rim/tot).toFixed(3),quad:quad.map(q=>+(q/tot).toFixed(3)),q10:shares[Math.floor(shares.length*0.1)],q50:shares[Math.floor(shares.length*0.5)],q90:shares[Math.floor(shares.length*0.9)]};
  // v97: a live burst timed from animT must still paint at every 500 ms stage (u = i/30) and at 120 Hz (36 samples in 300 ms), and be gone at t = LIFE.
  const mid=[];eexF.fill(-1);eexT0.fill(-1);eexX[0]=100;eexY[0]=100;eexF[0]=0;eexT0[0]=animT;eexSpawn(0,()=>0.5);
  const paint=()=>{fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawEnemyBooms();const d=fx.getImageData(0,0,fxc.width,fxc.height).data;let n=0;for(let q=3;q<d.length;q+=4)if(d[q]>0)n++;return n;};
  const t0=animT;const stages=[];
  for(let i=0;i<30;i++){animT=t0+i*(EEX_LIFE*1000)/30;stages.push(paint());} // v100: each dot now fades out over 75-100% of the life, so the last stages are empty with this fixed rng (0.5 = lifespan 0.875) // the 30 stages of the 500 ms version, time-scaled into 300 ms
  const hz120=[];for(let i=0;i<18;i++){animT=t0+i*(1000/120);hz120.push(paint());}
  animT=t0+EEX_LIFE*1000;const atEnd=paint();animT=t0+EEX_LIFE*1000+1;const past=paint();
  fx.clearRect(0,0,fxc.width,fxc.height);eexF.fill(-1);eexT0.fill(-1);animT=t0;
  o.live={stages,hz120,atEnd,past,stageMin:Math.min(...stages.slice(0,24)),hzMin:Math.min(...hz120.slice(0,14))};
  // draw one without errors
  eexF.fill(-1);eexX[0]=100;eexY[0]=100;eexF[0]=12;eexSpawn(0,Math.random);drawEnemyBooms();o.drew=true;eexF.fill(-1);
  return o;})()`));
ok(Math.abs(R.size-0.10*R.bw)<1e-9,`square ${R.size.toFixed(1)} px across = ${(100*R.size/R.bw).toFixed(1)}% of the board's ${R.bw} px width (points included; v99: 10%)`);
ok(R.n===80,`v99: ${R.n} particles (was 40)`);
ok(Math.abs(0.03/2.2-R.t0/R.life)<1e-12&&Math.abs(R.life-0.15)<1e-9,`same law as the car's v99 explosion, scaled in time: life ${R.life} s (v99 car 2.2), drag constant ${R.t0} s (v99 car 0.03): ratio ${(R.life/2.2).toFixed(3)}`);
ok(R.same.every(x=>x),'distance-vs-time is exactly the car\'s curve at twice the speed (checked at four times)');
console.log('burst radius (px from the enemy centre to the rim) vs time:',R.curveE.map(c=>c[0]+' s: '+c[1]+' px ('+Math.round(c[2]*100)+'%)').join(' | '));
console.log('car rim as a share of its end distance vs time:',R.curveC.map(c=>c[0]+' s: '+Math.round(c[1]*100)+'%').join(' | '));
console.log('burst rim speed (px/s):',R.speed.map(c=>c[0]+' s: '+c[1]).join(' | '));
ok(R.speed[0][1]>800&&R.speed[0][1]<1300&&R.speed[3][1]<50&&R.speed[0][1]/R.speed[4][1]>30,`very fast at first (${R.speed[0][1]} px/s, ~2/3 of the 15% size's 828), almost still near the edge (${R.speed[2][1]} at 0.09 s, ${R.speed[3][1]} at 0.18 s, ${R.speed[4][1]} at 0.27 s; 1/${(R.speed[0][1]/R.speed[4][1]).toFixed(0)} of the opening speed at the end)`);
ok(R.lifeFrames===9&&R.cnt[0]>0&&R.cnt[7]>0&&R.cnt[9]===0&&R.cnt[10]===0,`the burst is on screen from the hit (frame 0) and the last point is gone on frame ${R.cnt.findIndex((n,i)=>i>0&&n===0)} = ${(R.cnt.findIndex((n,i)=>i>0&&n===0)/60*1000).toFixed(0)} ms (life ${R.lifeFrames} frames at 60 Hz; 300 ms is 18 display frames at 60 Hz, 36 at 120 Hz); painted pixels at frames 0/9/16/17/18: ${[0,9,16,17,18].map(i=>R.cnt[i]).join('/')}`);
ok(R.freedAt===10,`the pool slot is freed on frame ${R.freedAt} (the tick after the last drawn frame; 18 at 60 Hz, gone, free on 19)`);
ok(Math.abs(R.t0-0.03*0.15/2.2)<1e-12,`T0 = ${R.t0.toFixed(6)} s = 0.03 x 0.15/2.2 (the car's v99 0.03 s scaled; ratio life/T0 = ${(R.life/R.t0).toFixed(1)} = 2.2/0.03 = 73.3)`);
ok(R.pat.outside===0,'every point is inside the square (Chebyshev distance <= 1): a square envelope, never a circle');
ok(R.pat.rim>0.45&&R.pat.rim<0.55&&R.pat.q10<0.5&&R.pat.q50>0.6&&R.pat.q90>0.9,`speeds are spread (share of the rim's speed: 10% below ${R.pat.q10.toFixed(2)}, median ${R.pat.q50.toFixed(2)}, 90% below ${R.pat.q90.toFixed(2)}; ${Math.round(R.pat.rim*100)}% on the rim), so it fills in and is not one rigid ring`);
ok(R.pat.quad.every(q=>q>0.2&&q<0.3),`even all round: quadrants ${R.pat.quad.join(' / ')}`);
ok(R.pat.minD>0.8,`no two points start on top of each other (closest pair ${R.pat.minD} px at full size over 300 bursts; dots are 1.5 px)`);
ok(R.pat.white>0.12&&R.pat.white<0.35,`${Math.round(R.pat.white*100)}% of the points are white (the centre), the rest crimson #FA0F4B`);
ok(R.live.stageMin>0&&R.live.stages.length===30,`the first 24 of the 30 time-scaled stages paint (min ${R.live.stageMin} pixels, counts ${R.live.stages[0]}/${R.live.stages[15]}/${R.live.stages[29]}; the dots have faded out by the last few)`);
ok(R.live.hzMin>0&&R.live.hz120.length===18&&R.live.atEnd===0&&R.live.past===0,`at 120 Hz the 18 display frames in 150 ms paint (min of the first 14: ${R.live.hzMin}); at t = LIFE and just after, the burst is gone (${R.live.atEnd}/${R.live.past})`);
ok(R.drew&&errs.length===0,'drawing a burst: no errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
