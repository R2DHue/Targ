// v96 test: the lone SNAP at the start of the ASMR after-game loop (the user's clips snap_music_start_snd.mp4
// and snap_closeup.mov). On v95, when the END OF GAME screen called au.deathEnd, the 1-bit music / tone filters
// (mLP, tLP) were still sitting at the levels they had at the hit - A.silence had skipped their update, and
// deathStart did not clear them. They jumped back onto the mono mid bus in one sample; the DC blocker turned
// that into a mono impulse of about 0.17 that decayed in ~10 ms, heard just as "asmr" appeared on ?snd
// (queue healthy: 0 dry, no flush). The ASMR file itself starts near zero and is stereo, so it was not the click.
// The ?snd overlay in the close-up read "floor top-ups 38" at the snap. That count was already 38 for ~0.4 s
// (it went 37 -> 38 between 3.60 s and 3.90 s of snap_closeup.mov; the snap is at 4.293 s) and did not rise
// when asmr appeared. This test also runs paused, so A.rt() is false and the AUDIO_MARGIN floor never top-ups
// at all - and the v95 snap still appears, so a top-up block or a top-up/frame seam is not the cause.
// This runs the last-car death in lockstep (page paused, hardware callback driven by hand) twice:
//   without the fix: the leftover filter levels are put back after deathStart (the v95 state),
//   with the fix: deathStart's clear is left alone.
// It measures the largest sample-to-sample step in the output at music start (deathEnd, asmr begins).
// Usage: node tools/test_v96_asmr_snap.js <t_index.html url> [sample rate, default 44100]
const p=require('puppeteer-core');const URL=process.argv[2],RATE=Number(process.argv[3]||44100);
if(!URL){console.error('usage: node tools/test_v96_asmr_snap.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();
  await pg.evaluateOnNewDocument(RATE=>{
    const AC0=window.AudioContext;
    window.AudioContext=class extends AC0{constructor(o){super({sampleRate:RATE||(o&&o.sampleRate)});}};
    const o=AC0.prototype.createScriptProcessor;
    AC0.prototype.createScriptProcessor=function(...a){
      const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;
      Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;}});
      return n;
    };
  },RATE);
  await pg.goto(URL);await new Promise(r=>setTimeout(r,5000));
  const R=await pg.evaluate(()=>window.__E(`(()=>{
    paused=true;au.unlock();
    if(!au.has('gameover')||!au.has('asmr'))return {err:'gameover or asmr not loaded'};
    if(typeof au.musicFilters!=='function')return {err:'au.musicFilters missing'};
    const sr=window.__rate||44100;
    const h=window.__h;
    const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
    const prod=k=>{for(let i=0;i<k;i++)au.frame([],FCYC);};
    // drain unlock's jump and start from a known-empty, topped-up queue of silence
    for(let i=0;i<90;i++){prod(3);sink();}
    au.flushQ();prod(12);for(let i=0;i<4;i++)sink();
    au.endLoopOff();

    const run=(keepLeftover)=>{
      au.endLoopOff();prod(12);for(let i=0;i<6;i++)sink(); // let a previous fade finish, then start clean
      au.flushQ();prod(6);sink();
      // leftover of the 1-bit line at the hit (settled mus=1: mLP ~ 0.14), as in a real last-car death
      au.musicFilters(0.14,0.04);
      au.deathStart(true);
      const cleared=au.musicFilters();
      if(keepLeftover)au.musicFilters(0.14,0.04); // v95: the clear did not exist, so the values survived the mute
      const after=au.musicFilters();
      // play the thunder through and a little past its audible end (the close-up: ~1 s of silence, then the screen)
      const wait=Math.ceil((au.audEnd('gameover')+0.4)*60);
      for(let f=0;f<wait;f++){prod(1);if(f%3===2)sink();}
      // drain down to a healthy ~30 ms of queue, like the clip ("now 30 ms"), without running dry
      const want=Math.round(sr*0.030);
      while(au.lat()*sr>want+2048)sink();
      const queued=au.lat();
      const topBefore=au.stat.topUp;
      au.deathEnd(); // unsiliences and starts asmr (delay 0: the thunder has ended)
      const keys=au.playingKeys();
      const silent=!!au.silence;
      const topAt=au.stat.topUp;
      // write the new sound, then take enough blocks to cover the queued silence plus 0.35 s
      const blocks=[];
      for(let i=0;i<24;i++){prod(3);blocks.push(sink());}
      const L=new Float32Array(blocks.length*2048), RR=new Float32Array(blocks.length*2048);
      blocks.forEach((b,i)=>{L.set(b[0],i*2048);RR.set(b[1],i*2048);});
      const skip=Math.max(0,Math.round(queued*sr)-8);
      const to=Math.min(L.length, skip+Math.round(sr*0.35));
      let maxStep=0,at=skip,from=0,toV=0,monoAt=true,peak=0,peakAt=skip;
      for(let i=skip+1;i<to;i++){
        const d=Math.max(Math.abs(L[i]-L[i-1]),Math.abs(RR[i]-RR[i-1]));
        if(d>maxStep){maxStep=d;at=i;from=L[i-1];toV=L[i];monoAt=Math.abs(L[i]-RR[i])<1e-4&&Math.abs(L[i-1]-RR[i-1])<1e-4;}
        const p=Math.max(Math.abs(L[i]),Math.abs(RR[i]));if(p>peak){peak=p;peakAt=i;}
      }
      const around=[];
      for(let i=Math.max(skip,at-4);i<at+8&&i<L.length;i++)around.push([+(i/sr).toFixed(4),+L[i].toFixed(5),+RR[i].toFixed(5)]);
      const topAfter=au.stat.topUp;
      return {cleared,after,queued,keys,silent,maxStep,atSec:at/sr,from,to:toV,monoAt,peak,peakSec:peakAt/sr,around,dry:au.stat.dry,skip,to,topBefore,topAt,topAfter,peakStep:au.stat.peakStep,glitch:au.stat.glitch&&{kind:au.stat.glitch.kind,step:au.stat.glitch.step,at:au.stat.glitch.at},steps:au.stat.steps};
    };

    const without=run(true);
    const withFix=run(false);
    return {err:null,sr,audStart:au.audStart('asmr'),filtersAfterClear:withFix.cleared,without,withFix};
  })()`));
  await b.close();
  if(R.err){ok(false,R.err);console.log(JSON.stringify(R,null,2));return;}
  console.log(JSON.stringify({sr:R.sr,audStart:R.audStart,filtersAfterClear:R.filtersAfterClear,
    without:{maxStep:R.without.maxStep,peak:R.without.peak,monoAt:R.without.monoAt,keys:R.without.keys,silent:R.without.silent,after:R.without.after,queued:R.without.queued,topBefore:R.without.topBefore,topAt:R.without.topAt,topAfter:R.without.topAfter,peakStep:R.without.peakStep,glitch:R.without.glitch,steps:R.without.steps,around:R.without.around},
    withFix:{maxStep:R.withFix.maxStep,peak:R.withFix.peak,monoAt:R.withFix.monoAt,keys:R.withFix.keys,silent:R.withFix.silent,after:R.withFix.after,queued:R.withFix.queued,topBefore:R.withFix.topBefore,topAt:R.withFix.topAt,topAfter:R.withFix.topAfter,peakStep:R.withFix.peakStep,glitch:R.withFix.glitch,around:R.withFix.around}},null,2));
  ok(R.without.after[0]>0.1&&R.without.after[1]>0.02,`without the fix the music filters are still leftover after deathStart (${R.without.after.map(v=>v.toFixed(3)).join(', ')})`);
  ok(R.withFix.after[0]===0&&R.withFix.after[1]===0,`with the fix deathStart clears the music filters (${R.withFix.after.join(', ')})`);
  ok(!R.without.silent&&R.without.keys&&R.without.keys.asmr,`deathEnd starts asmr and lifts the death-mute (keys ${JSON.stringify(R.without.keys)}, silence ${R.without.silent})`);
  ok(R.without.maxStep>=0.05,`without the fix the biggest step at music start is ${R.without.maxStep.toFixed(4)} (peak ${R.without.peak.toFixed(3)}, mono=${R.without.monoAt}) - the v95 snap`);
  ok(R.withFix.maxStep<0.02&&R.withFix.maxStep<R.without.maxStep*0.25,`with the fix the biggest step at music start is ${R.withFix.maxStep.toFixed(4)} (peak ${R.withFix.peak.toFixed(3)}); without the fix it was ${R.without.maxStep.toFixed(4)}`);
  ok(R.without.queued>0.02&&R.withFix.queued>0.02,`the queue was healthy at music start (without ${ (R.without.queued*1000).toFixed(0)} ms, with ${(R.withFix.queued*1000).toFixed(0)} ms queued; the user clip also showed 0 dry and ~30-44 ms)`);
  ok(R.without.topBefore===R.without.topAt&&R.without.topAt===R.without.topAfter,`the floor top-up count does not rise at music start (before/at/after deathEnd: ${R.without.topBefore}/${R.without.topAt}/${R.without.topAfter}; any earlier count is from the 5 s page load). The v95 snap still appears, so a top-up landing on the start is not the cause`);
  ok(R.without.steps>=1&&R.without.glitch&&R.without.glitch.kind==='step'&&R.without.glitch.step>=0.05,`without the fix the last-glitch latch records the quiet-to-loud step (${R.without.glitch&&R.without.glitch.kind} ${R.without.glitch&&R.without.glitch.step&&R.without.glitch.step.toFixed(3)}, peak step ${R.without.peakStep&&R.without.peakStep.toFixed(3)})`);
  console.log(bad?bad+' failed':'all passed');
})().catch(e=>{console.error(e);process.exit(1);});
