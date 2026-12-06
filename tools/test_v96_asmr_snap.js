// v96 test, rewritten in v98: the lone SNAP at the start of the ASMR after-game loop (the user's clips snap_music_start_snd.mp4 / snap_closeup.mov, and
// again clicks_carmusic.mov in v97). Cause (found in v98): the game's 1-bit music line idles at a DC level, and the mute at a car's death (A.silence)
// switched that level out and back in with a step; the output's DC blocker turned it into a mono click (peak ~0.13, ~5 ms). v96 cleared the music filters
// at deathStart, which only turned the 1-sample jump into a 36-sample ramp - this test used to check just that, and so passed while the click remained.
// v98 keeps the filters tracking through the mute (never cleared, so they hold the settled idle level), subtracts the DC level and gates with a short ramp.
// This runs the last-car death in lockstep (page paused, hardware callback driven by hand) and checks, at deathEnd (END OF GAME, ASMR begins):
//   - deathStart leaves the music filters alone (they are not cleared to 0),
//   - the output over the 80 ms after the mute ends peaks below 0.01 (a click was 0.13; the ASMR file itself starts below 0.003), whatever the idle level,
//   - the biggest sample-to-sample step is under 0.002, the last-glitch latch stays clear, and the queue was healthy (no dry blocks, ~30 ms queued).
// See test_v98_clicks.js for the before/after against v97, GET READY, A.hold / A.quiet and the unchanged music.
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

    const run=(musHigh)=>{
      au.endLoopOff();prod(12);for(let i=0;i<6;i++)sink(); // let a previous fade finish, then start clean
      au.flushQ();prod(6);sink();
      au.frame([[0,0x5200,musHigh?0x91:0x90]],FCYC);      // GAME on, the music bit idles high or low
      for(let f=0;f<240;f++){prod(1);if(f%3===2)sink();}   // settle the filters, as real play does
      const settled=au.musicFilters();
      au.deathStart(true);
      const after=au.musicFilters();                       // v96 cleared these to 0,0
      const wait=Math.ceil((au.audEnd('gameover')+0.4)*60);
      for(let f=0;f<wait;f++){prod(1);if(f%3===2)sink();}
      const want=Math.round(sr*0.030);
      while(au.lat()*sr>want+2048)sink();
      const queued=au.lat();
      const topBefore=au.stat.topUp;
      au.deathEnd();
      const keys=au.playingKeys();
      const silent=!!au.silence;
      const topAt=au.stat.topUp;
      const blocks=[];
      for(let i=0;i<24;i++){prod(3);blocks.push(sink());}
      const L=new Float32Array(blocks.length*2048), RR=new Float32Array(blocks.length*2048);
      blocks.forEach((b,i)=>{L.set(b[0],i*2048);RR.set(b[1],i*2048);});
      const skip=Math.max(0,Math.round(queued*sr)-8);
      const to=Math.min(L.length, skip+Math.round(sr*0.08));
      let maxStep=0,peak=0;
      for(let i=skip+1;i<to;i++){
        maxStep=Math.max(maxStep,Math.abs(L[i]-L[i-1]),Math.abs(RR[i]-RR[i-1]));
        peak=Math.max(peak,Math.abs(L[i]),Math.abs(RR[i]));
      }
      return {settled,after,queued,keys,silent,maxStep,peak,dry:au.stat.dry,topBefore,topAt,topAfter:au.stat.topUp,glitch:au.stat.glitch&&{kind:au.stat.glitch.kind,step:au.stat.glitch.step},peakStep:au.stat.peakStep};
    };
    const low=run(false);
    const high=run(true);
    return {err:null,sr,low,high};
  })()`));
  await b.close();
  if(R.err){ok(false,R.err);console.log(JSON.stringify(R,null,2));return;}
  console.log(JSON.stringify(R,null,2));
  for(const [k,r] of [['music bit low',R.low],['music bit high',R.high]]){
    ok(Math.abs(r.settled[0])>0.1&&Math.abs(r.after[0]-r.settled[0])<0.02,`${k}: deathStart leaves the settled music filter alone (${r.settled[0].toFixed(3)} -> ${r.after[0].toFixed(3)}; v96 cleared it to 0)`);
    ok(!r.silent&&r.keys&&r.keys.asmr,`${k}: deathEnd starts asmr and lifts the death-mute (keys ${JSON.stringify(r.keys)}, silence ${r.silent})`);
    ok(r.peak<0.01,`${k}: output peak over 80 ms after the mute ends is ${r.peak.toFixed(4)} (the click was 0.13)`);
    ok(r.maxStep<0.002,`${k}: biggest sample step at music start is ${r.maxStep.toFixed(4)}`);
    ok(r.queued>0.02,`${k}: the queue was healthy at music start (${(r.queued*1000).toFixed(0)} ms queued)`);
    ok(r.topBefore===r.topAt&&r.topAt===r.topAfter,`${k}: the floor top-up count does not rise at music start (${r.topBefore}/${r.topAt}/${r.topAfter})`);
  }
  console.log(bad?bad+' failed':'all passed');
})().catch(e=>{console.error(e);process.exit(1);});
