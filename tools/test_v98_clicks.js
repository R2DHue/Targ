// v98 test: the two clicks in the user's v97 iPad clip (clicks_carmusic.mov): one when the fullscreen GET READY PLAYER 1 screen appears (8.5456 s in the clip),
// one at the start of the ASMR loop after the Game Over thunder (18.9938 s). Both are the same mono event: 0 -> -0.134 in 0.8 ms, then fading with the DC
// blocker's 4.5 ms time constant. Cause: the game's own 1-bit music line idles at a DC level (-0.14 with the music bit low). The mute at a car's death
// (A.silence) switched that level out and back in with a step - the filter was frozen (v95), or cleared and re-ramped from 0 in 36 samples (v96) - and the
// output's DC blocker turned the step into the click. v96's test only looked at the biggest sample-to-sample difference (0.0128 per sample, which
// looks harmless) and missed the 0.13 total swing. This test measures the swing: the peak of the output in the 80 ms after the mute ends, which must be
// silent apart from the (near-zero) start of the ASMR file. It runs the lockstep page (hand-driven audio callback, no real clock) through:
//   1. a car's death, then GET READY (deathEnd, not the last car), music bit low (idle -0.14) and high (idle +0.14);
//   2. the last car's death, the Game Over thunder, then END OF GAME + the ASMR loop (deathEnd, last car), music bit low and high;
//   3. A.hold (hyperspace / fanfare freeze) and A.quiet switched on and off with the music idle;
//   4. the music itself: a scripted ROM stream (a square line and the tone generator, as real play makes) through a fresh engine - it must stay
//      what it was: matched against a reference model of the v97 mixer's music path (and, if a second URL, the v97 page itself).
// Usage: node tools/test_v98_clicks.js <t_index.html url> [old v97 t_index.html url] [dump.json]
const p=require('puppeteer-core'),fs=require('fs');const URL=process.argv[2],OLD=process.argv[3]&&!/\.json$/.test(process.argv[3])?process.argv[3]:'',DUMP=process.argv.find(a=>/\.json$/.test(a))||'';
if(!URL){console.error('usage: node tools/test_v98_clicks.js <t_index.html url> [old url] [dump.json]');process.exit(2);}
let bad=0;const ok=(c,msg,info)=>{if(info){console.log('info',msg);return;}console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
async function measure(b,url){
  const pg=await b.newPage();pg.on('pageerror',e=>console.log('page error',e.message));
  await pg.evaluateOnNewDocument(()=>{const AC0=window.AudioContext;window.AudioContext=class extends AC0{constructor(o){super({sampleRate:44100});}};
    const o=AC0.prototype.createScriptProcessor;AC0.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;
      Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;window.__hs=(window.__hs||[]).concat([f]);}});return n;};});
  await pg.goto(url);await new Promise(r=>setTimeout(r,5500));
  const R=await pg.evaluate(()=>window.__E(`(()=>{
    paused=true;au.unlock();if(!au.has('gameover')||!au.has('asmr'))return {err:'gameover or asmr not loaded'};
    const sr=window.__rate||44100,h=window.__hs[0];au.tauntOdds=0;
    const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
    const prod=k=>{for(let i=0;i<k;i++)au.frame([],FCYC);};
    const W=v=>au.frame([[0,0x5200,v]],FCYC);
    const play=f=>{for(let i=0;i<f;i++){prod(1);if(i%3===2)sink();}};
    for(let i=0;i<90;i++){prod(3);sink();}
    au.flushQ();prod(12);for(let i=0;i<4;i++)sink();au.endLoopOff();
    // peak of the output over [from, from+ms] after the mute ends
    const grab=(n)=>{const bl=[];for(let i=0;i<n;i++){prod(3);bl.push(sink());}const L=new Float32Array(bl.length*2048),R=new Float32Array(bl.length*2048);bl.forEach((b,i)=>{L.set(b[0],i*2048);R.set(b[1],i*2048);});return [L,R];};
    const swing=(L,R,from,ms)=>{let pk=0,pkAt=from,ms1=0;const to=Math.min(L.length,from+Math.round(sr*ms/1000));for(let i=from;i<to;i++){const v=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(v>pk){pk=v;pkAt=i;}}
      for(let i=from+1;i<to;i++)ms1=Math.max(ms1,Math.abs(L[i]-L[i-1]));return {peak:pk,at:(pkAt-from)/sr,maxStep:ms1};};
    const out={};const dump={};
    const mute=(last,musHigh,name)=>{au.endLoopOff();prod(12);for(let i=0;i<6;i++)sink();au.flushQ();prod(6);sink();
      W(musHigh?0x91:0x90);play(240);                       // GAME on, music bit idle (low: line at -0.14, high: +0.14), settled 4 s
      au.deathStart(last);
      const wait=last?Math.ceil((au.audEnd('gameover')+0.4)*60):Math.ceil(3.4*60); // the thunder + a pause / the death sequence (the crash sound is 2.48 s; the clip is digitally silent for the last second before the click)
      play(wait);
      const want=Math.round(sr*0.030);while(au.lat()*sr>want+2048)sink();const queued=au.lat();
      au.deathEnd();
      const [L,R]=grab(24);const skip=Math.max(0,Math.round(queued*sr)-8);
      const s=swing(L,R,skip,80);s.keys=au.playingKeys();s.queued=queued;out[name]=s;dump[name]=Array.from(L.subarray(skip-40,skip+Math.round(sr*0.06)));};
    mute(false,false,'getready_low');mute(false,true,'getready_high');mute(true,false,'asmr_low');mute(true,true,'asmr_high');
    // hold / quiet toggles with the music idle
    const flip=(prop,name)=>{au.endLoopOff();au.flushQ();prod(6);W(0x90);play(240);const a=au.lat();while(au.lat()*sr>2048+64)sink();
      au[prop]=true;let bl=grab(8);const on=swing(bl[0],bl[1],0,150);
      play(60);au[prop]=false;bl=grab(8);const off=swing(bl[0],bl[1],0,150);out[name]={on:on.peak,off:off.peak};};
    flip('hold','hold');flip('quiet','quiet');
    return {err:null,sr,out,dump};})()`));
  if(R.err){await pg.close();return R;}
  // 4. the music itself through a fresh engine, a scripted ROM stream
  const M=await pg.evaluate(()=>window.__E(`(()=>{
    const sr=window.__rate||44100,h0=window.__hs.length;const a=new TargAudio();a.create();a.rt=()=>false;const h=window.__hs[window.__hs.length-1];
    let s=77;const old=Math.random;Math.random=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
    const out=[];const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});for(let i=0;i<2048;i++)out.push(L[i]);};
    let bit=0;const FR=240;
    for(let f=0;f<FR;f++){const ev=[];
      if(f===2)ev.push([0,0x5200,0x90]);                         // GAME on
      if(f===60)ev.push([0,0x5201,1]);                            // tone generator on
      if(f>=60&&f%20===0){ev.push([100,0x5201,0]);ev.push([200,0x5201,1]);} // a new tone step: rising edge
      const per=f<100?588:f<170?392:882;                          // 600 / 900 / 400 Hz square, in cycles per toggle
      if(f>=10)for(let c=0;c<11759;c+=per){bit^=1;ev.push([c,0x5200,0x90|bit]);}
      ev.sort((x,y)=>x[0]-y[0]);a.frame(ev,11759);while(a.lat()*sr>=2048+64)sink();}
    Math.random=old;return {sr,out};})()`));
  await pg.close();return {err:null,out:R.out,dump:R.dump,music:M.out,sr:R.sr};}
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const N=await measure(b,URL);let O=null;if(OLD)O=await measure(b,OLD);await b.close();
  if(N.err){ok(false,N.err);return;}
  const f=(x)=>x.toFixed(4);
  if(O)for(const k of ['getready_low','getready_high','asmr_low','asmr_high'])ok(true,`BEFORE (v97) ${k}: peak ${f(O.out[k].peak)} ${(O.out[k].at*1000).toFixed(2)} ms after the mute ends (largest sample step ${f(O.out[k].maxStep)})`,true);
  const names={getready_low:'GET READY (not the last car), music bit low',getready_high:'GET READY, music bit high',asmr_low:'END OF GAME + ASMR (last car), music bit low',asmr_high:'END OF GAME + ASMR, music bit high'};
  for(const k of Object.keys(names)){const o=N.out[k];
    ok(o.peak<0.01,`${names[k]}: the output in the 80 ms after the mute ends peaks at ${f(o.peak)} (a click was 0.13; the ASMR file itself starts below 0.003), largest sample step ${f(o.maxStep)}`);}
  ok(N.out.asmr_low.keys&&N.out.asmr_low.keys.asmr===1,`the ASMR loop does start at the end of the last car's mute (voices ${JSON.stringify(N.out.asmr_low.keys)})`);
  if(O){ok(O.out.getready_low.peak>0.08&&O.out.asmr_low.peak>0.08,`control: the v97 page reproduces the click (GET READY ${f(O.out.getready_low.peak)}, ASMR ${f(O.out.asmr_low.peak)}, both near the clip's 0.134)`);}
  for(const k of ['hold','quiet'])ok(N.out[k].on<0.01&&N.out[k].off<0.01,`A.${k} switched on then off with the music idle: peaks ${f(N.out[k].on)} / ${f(N.out[k].off)} (no step at either edge)`);
  // 4. the music is unchanged
  const mus=N.music;let sq=0,pk=0;for(let i=0;i<mus.length;i++){sq+=mus[i]*mus[i];if(Math.abs(mus[i])>pk)pk=Math.abs(mus[i]);}
  ok(Math.sqrt(sq/mus.length)>0.01,`the scripted music is audible (rms ${f(Math.sqrt(sq/mus.length))}, peak ${f(pk)})`);
  if(O){const a=N.music,c=O.music,n=Math.min(a.length,c.length),from=Math.round(N.sr*1.0);let d=0,sqd=0,sqc=0;for(let i=from;i<n;i++){const e=Math.abs(a[i]-c[i]);if(e>d)d=e;sqd+=e*e;sqc+=c[i]*c[i];}
    ok(d<0.012&&Math.sqrt(sqd/(n-from))<0.002,`the music is what it was in v97: scripted ROM stream through both mixers after the first second - largest difference ${d.toFixed(5)}, rms difference ${Math.sqrt(sqd/(n-from)).toFixed(5)} against the music's rms ${Math.sqrt(sqc/(n-from)).toFixed(4)}`);}
  if(DUMP)fs.writeFileSync(DUMP,JSON.stringify({sr:N.sr,after:N.dump,before:O&&O.dump,afterOut:N.out,beforeOut:O&&O.out}));
  console.log(bad?bad+' failed':'all passed');})().catch(e=>{console.error(e);process.exit(1);});
