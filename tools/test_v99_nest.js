// v99 test: the birthing-building nest video (spectar_nest.jpg, 150 pictures at a source 30 fps, a 5.00 s loop through v98)
// plays 25% faster (NEST_SPEED 1.25) by scaling its time base, so one turn is 4.00 s at 37.5 pictures a second and every
// source picture is still shown, in order, with none dropped. The hatch, ants, announce roar and warn sound keep their
// own timing and still start and stop with the nest.
// Usage: node tools/test_v99_nest.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
if(!URL){console.error('usage: node tools/test_v99_nest.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();pg.on('pageerror',e=>console.log('page error',e.message));
  await pg.goto(URL);await new Promise(r=>setTimeout(r,4000));
  const R=await pg.evaluate(()=>window.__E(`(()=>{
    if(!nestOK||!nestN)return {err:'spectar_nest.jpg not loaded (nestN='+nestN+')'};
    const playFps=NEST_FPS*NEST_SPEED,loop=nestN/playFps;
    // walk the time base at 60 Hz and at 120 Hz over one turn plus a hair, recording which source picture is shown
    const frameAt=ms=>Math.floor(ms/1000*NEST_FPS*NEST_SPEED)%nestN;
    const scan=(hz)=>{const dt=1000/hz,n=Math.round(loop*hz),seen=new Array(nestN).fill(0),seq=[];
      for(let i=0;i<n;i++){const k=frameAt(i*dt);seen[k]++;seq.push(k);}
      const missing=seen.map((c,i)=>c? -1:i).filter(i=>i>=0);
      let skips=0,back=0;for(let i=1;i<seq.length;i++){const d=(seq[i]-seq[i-1]+nestN)%nestN;if(d>1)skips++;if(seq[i]<seq[i-1]&&!(seq[i-1]===nestN-1&&seq[i]===0))back++;}
      return {hz,display:n,unique:seen.filter(c=>c>0).length,missing:missing.length,skips,back,minHold:Math.min(...seen.filter(c=>c>0)),maxHold:Math.max(...seen)};};
    // ants / flash / announce / hatch hooks are unchanged
    return {
      err:null,fps:NEST_FPS,speed:NEST_SPEED,playFps,n:nestN,cols:nestCols,loop,
      ants:ANTS_SPEED,flash:ANTS_FLASH_PERIOD,confirm:NEST_CONFIRM,
      hz60:scan(60),hz120:scan(120),
      // a stirring still ends the video when bit 5 rises (hatch) because nestAt() returns -1; announce still keys off nestLive()
      nestAtStopsOnHatch: /if\\(f&0x20\\)return -1/.test(nestAt.toString()),
      announceOnLive: /n>=0&&nestLiveWas<0/.test(spectarCheck.toString()),
      antsOnAnimT: /animT-nestT0/.test(drawNest.toString())&&!/NEST_SPEED/.test(antsState.toString()),
      videoUsesSpeed: /NEST_FPS\\s*\\*\\s*NEST_SPEED/.test(drawNest.toString())
    };
  })()`));
  await b.close();
  if(R.err){ok(false,R.err);return;}
  ok(R.fps===30&&R.n===150&&R.cols===15,`source sheet: ${R.n} pictures (${R.cols} x ${R.n/R.cols}) at ${R.fps} fps (the v87 every-second-picture bake of the 300-frame / 10 s clip)`);
  ok(R.speed===1.25,`NEST_SPEED is 1.25 (tuneable): ${R.speed}`);
  ok(Math.abs(R.playFps-37.5)<1e-9&&Math.abs(R.loop-4)<1e-9,`playback is ${R.playFps} pictures/s, ${R.loop.toFixed(2)} s a turn (was 5.00 s at 30 fps; 0.8 x duration, every picture kept)`);
  ok(R.videoUsesSpeed,`drawNest scales the time base with NEST_FPS*NEST_SPEED (no frames dropped from the sheet)`);
  for(const s of [R.hz60,R.hz120]){
    ok(s.unique===R.n&&s.missing===0&&s.skips===0&&s.back===0,`at ${s.hz} Hz, one ${R.loop.toFixed(2)} s turn is ${s.display} display frames and shows all ${s.unique} source pictures in order (none missing, none skipped; each held ${s.minHold}-${s.maxHold} refreshes)`);
  }
  ok(R.hz60.display===240&&R.hz120.display===480,`display frames a turn: ${R.hz60.display} at 60 Hz, ${R.hz120.display} at 120 Hz`);
  ok(R.ants===37.5&&R.flash===1/4,`ants are not sped up with the video: ${R.ants} px/s, flash period ${R.flash} s (still 4 cycles/s)`);
  ok(R.nestAtStopsOnHatch,`the video still ends on hatch: nestAt() returns -1 when AIFLAG bit 5 is set`);
  ok(R.announceOnLive,`the announce roar still starts when nestLive() first becomes a building, not from the video clock`);
  ok(R.antsOnAnimT,`the ants still march and flash from animT-nestT0 at their own rates (not multiplied by NEST_SPEED)`);
  ok(R.confirm===6,`NEST_CONFIRM is still 6 frames (0.1 s) before a stirring counts, unchanged`);
  console.log(bad?bad+' failed':'all passed');
})().catch(e=>{console.error(e);process.exit(1);});
