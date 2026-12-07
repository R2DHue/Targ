// v99 test: the player-car death explosion is half as loud as it was (PLAYER_HIT_GAIN 0.5 -> 0.25, about -6 dB).
// The last car's Game Over "thunderous explosion" is a different sound (LAST_CAR_SOUND='gameover', loaded at gain 0.8) and must
// be exactly as it was: this test checks that deathStart(false) plays only 'crash' at gain 0.25, deathStart(true) plays only
// 'gameover' at gain 0.8, and that the measured output of the Game Over boom is the loud 0.8-gain file, while the non-last
// crash is half the level a 0.5 gain would have produced (peak and RMS of the same file, same mixer, compared by scaling).
// Usage: node tools/test_v99_volume.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
if(!URL){console.error('usage: node tools/test_v99_volume.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();pg.on('pageerror',e=>console.log('page error',e.message));
  await pg.evaluateOnNewDocument(()=>{const AC0=window.AudioContext;window.AudioContext=class extends AC0{constructor(o){super({sampleRate:44100});}};
    const o=AC0.prototype.createScriptProcessor;AC0.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;
      Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;window.__hs=(window.__hs||[]).concat([f]);}});return n;};});
  await pg.goto(URL);await new Promise(r=>setTimeout(r,5500));
  const R=await pg.evaluate(()=>window.__E(`(()=>{
    paused=true;au.unlock();au.tauntOdds=0;
    if(!au.has('crash')||!au.has('gameover'))return {err:'crash or gameover not loaded'};
    const sr=window.__rate||44100,h=window.__hs[0];
    const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
    const prod=k=>{for(let i=0;i<k;i++)au.frame([],FCYC);};
    const drain=()=>{for(let i=0;i<8;i++){prod(3);sink();}};
    const grab=(n)=>{const bl=[];for(let i=0;i<n;i++){prod(3);bl.push(sink());}const L=new Float32Array(bl.length*2048);bl.forEach((b,i)=>L.set(b[0],i*2048));return L;};
    const stats=(L,from,ms)=>{const to=Math.min(L.length,from+Math.round(sr*ms/1000));let pk=0,sq=0,n=Math.max(1,to-from);
      for(let i=from;i<to;i++){const a=Math.abs(L[i]);if(a>pk)pk=a;sq+=L[i]*L[i];}return {peak:pk,rms:Math.sqrt(sq/n)};};
    for(let i=0;i<60;i++){prod(3);sink();}
    au.flushQ();prod(12);for(let i=0;i<4;i++)sink();au.endLoopOff();
    const gCrash=au.gainOf('crash'),gOver=au.gainOf('gameover'),gDies=au.gainOf('carDies');
    const durCrash=au.dur('crash'),durOver=au.dur('gameover');
    // non-last car
    au.endLoopOff();au.flushQ();prod(6);sink();
    const v1=au.deathStart(false);const k1=au.playingKeys();
    const want=Math.round(sr*0.030);while(au.lat()*sr>want+2048)sink();
    const queued1=au.lat();const L1=grab(40);
    const skip1=Math.max(0,Math.round(queued1*sr)-8);
    const s1=stats(L1,skip1,2000);
    au.deathEnd();au.endLoopOff();au.flushQ();prod(12);for(let i=0;i<6;i++)sink();
    // last car
    const v2=au.deathStart(true);const k2=au.playingKeys();
    while(au.lat()*sr>want+2048)sink();
    const queued2=au.lat();const L2=grab(40);
    const skip2=Math.max(0,Math.round(queued2*sr)-8);
    const s2=stats(L2,skip2,2000);
    au.deathEnd();
    return {err:null,sr,gCrash,gOver,gDies,durCrash,durOver,k1,k2,s1,s2,lastSound:LAST_CAR_SOUND,playerGain:PLAYER_HIT_GAIN};
  })()`));
  await b.close();
  if(R.err){ok(false,R.err);return;}
  const f=x=>x.toFixed(4);
  ok(R.playerGain===0.225&&R.gCrash===0.225,`PLAYER_HIT_GAIN / crash gain is 0.225 (R2DHue's edit of v99's 0.25; was 0.5): constant ${R.playerGain}, loaded ${R.gCrash}`);
  ok(R.gOver===0.8,`the last car's Game Over boom is still loaded at gain 0.8 (untouched): ${R.gOver}`);
  ok(R.lastSound==='gameover',`LAST_CAR_SOUND is still 'gameover' (${R.lastSound})`);
  ok(R.k1&&R.k1.crash===1&&!R.k1.gameover,`a non-last death plays only player_hit / crash (voices ${JSON.stringify(R.k1)})`);
  ok(R.k2&&R.k2.gameover===1&&!R.k2.crash,`the last car plays only the Game Over boom (voices ${JSON.stringify(R.k2)})`);
  // the non-last crash at gain 0.25 should be about half of what 0.5 produced. player_hit peaks at ~0.89, so 0.25*0.89*1.15 ≈ 0.26 through the limiter;
  // at 0.5 it would have been ~0.51. Allow a wide window around the half-gain figure and well below the old 0.5-gain peak.
  ok(R.s1.peak>0.12&&R.s1.peak<0.35,`non-last car explosion peak ${f(R.s1.peak)} (rms ${f(R.s1.rms)}) is in the half-gain band (~0.26; a 0.5 gain would have peaked around 0.51)`);
  ok(R.s2.peak>0.55,`last-car Game Over boom is still the loud thunder (peak ${f(R.s2.peak)}, rms ${f(R.s2.rms)}); a halved boom would be well under 0.5`);
  ok(R.s2.peak>R.s1.peak*1.8,`the untouched Game Over boom (${f(R.s2.peak)}) is much louder than the halved non-last crash (${f(R.s1.peak)})`);
  console.log(bad?bad+' failed':'all passed');
})().catch(e=>{console.error(e);process.exit(1);});
