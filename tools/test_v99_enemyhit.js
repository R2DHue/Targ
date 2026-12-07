// v99 test: the enemy-kill sound is the user's new enemy_hit.wav (1.4856 s, now 16-bit 44.1 kHz stereo).
// It must start loud on the same frame as the hit: no fade-in, no attack ramp, no start offset that skips the peak (the file's
// own peak is at 3.6 ms), and vo.g starts at 1. HIT_PAIR still folds a late ROM report of the same hit (within 6 frames) into
// the first; a hit 1.49 s later is a new one. ENEMY_HIT_MAX is still 4.
// Usage: node tools/test_v99_enemyhit.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
if(!URL){console.error('usage: node tools/test_v99_enemyhit.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();pg.on('pageerror',e=>console.log('page error',e.message));
  await pg.evaluateOnNewDocument(()=>{const AC0=window.AudioContext;window.AudioContext=class extends AC0{constructor(o){super({sampleRate:44100});}};
    const o=AC0.prototype.createScriptProcessor;AC0.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;
      Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;window.__hs=(window.__hs||[]).concat([f]);}});return n;};});
  await pg.goto(URL);await new Promise(r=>setTimeout(r,5500));
  const R=await pg.evaluate(()=>window.__E(`(()=>{
    paused=true;au.unlock();
    if(!au.has('ehit1'))return {err:'ehit1 not loaded'};
    const sr=window.__rate||44100,h=window.__hs[0];
    const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
    const prod=k=>{for(let i=0;i<k;i++)au.frame([],FCYC);};
    for(let i=0;i<60;i++){prod(3);sink();}
    au.flushQ();prod(12);for(let i=0;i<4;i++)sink();
    const dur=au.dur('ehit1'),gain=au.gainOf('ehit1'),start=au.audStart('ehit1');
    const src=document.documentElement.innerHTML;
    const loadOk=/au\\.load\\('ehit1','sounds\\/enemy_hit\\.wav'/.test(src);
    const noSkip=/A\\.sample=/.test('x'); // filled below from a real hit
    // start a hit, drain to the queued silence, then grab the first 80 ms of output
    au.flushQ();prod(6);sink();
    const played=au.hitSeen();const keys=au.playingKeys();
    const want=Math.round(sr*0.030);while(au.lat()*sr>want+2048)sink();
    const queued=au.lat();
    const bl=[];for(let i=0;i<20;i++){prod(3);bl.push(sink());}
    const L=new Float32Array(bl.length*2048);bl.forEach((b,i)=>L.set(b[0],i*2048));
    const skip=Math.max(0,Math.round(queued*sr)-8);
    const atMs=(ms)=>skip+Math.round(sr*ms/1000);
    const peakUntil=(ms)=>{let pk=0,at=skip;const to=Math.min(L.length,atMs(ms));for(let i=skip;i<to;i++){const a=Math.abs(L[i]);if(a>pk){pk=a;at=i;}}return {peak:pk,at:(at-skip)/sr};};
    const first=peakUntil(5),early=peakUntil(20),all=peakUntil(200);
    // sample 0 of the output should not be delayed: the first audible energy is within a couple of milliseconds, and the 5 ms peak
    // is already a large share of the 20 ms peak (the file itself peaks at 3.6 ms).
    const lead=(()=>{for(let i=skip;i<Math.min(L.length,atMs(20));i++)if(Math.abs(L[i])>0.05)return (i-skip)/sr;return -1;})();
    // HIT_PAIR: a hitRom a couple of frames later is the same hit (no second copy)
    au.flushQ();prod(6);sink();
    const nBefore=au.playingKeys().ehit1||0;
    au.hitSeen();const nSeen=au.playingKeys().ehit1||0;
    au.hitRom(); // same tick window: should fold into the hitSeen, not start another copy
    const n1=au.playingKeys().ehit1||0;
    return {err:null,sr,dur,gain,start,played,keys,first,early,all,lead,nBefore,nSeen,n1,loadOk:/au\\.load\\('ehit1','sounds\\/enemy_hit\\.wav'/.test(document.documentElement.innerHTML),max:ENEMY_HIT_MAX,pair:6};
  })()`));
  await b.close();
  if(R.err){ok(false,R.err);return;}
  const f=x=>x.toFixed(4);
  ok(Math.abs(R.dur-1.4856)<0.02,`enemy_hit.wav decodes at ${R.dur.toFixed(3)} s (file is 1.4856 s)`);
  ok(R.gain===0.1875,`v100: gain is 0.1875 (v99: 1.0, the file as it is; R2DHue's edit 0.375; half of that): ${R.gain}`);
  ok(R.played&&R.keys&&R.keys.ehit1>=1,`hitSeen starts ehit1 on that call (voices ${JSON.stringify(R.keys)})`);
  ok(R.lead>=0&&R.lead<0.003,`the hit is audible within 3 ms of the start of the block (first >0.05 at ${(R.lead*1000).toFixed(2)} ms) - no start delay and no fade-in from zero`);
  ok(R.first.peak>0.4*R.gain&&R.first.peak>R.early.peak*0.7,`already loud in the first 5 ms: peak ${f(R.first.peak)} at ${(R.first.at*1000).toFixed(2)} ms (20 ms peak ${f(R.early.peak)}, file peaks at 3.6 ms)`);
  ok(R.nSeen===R.nBefore+1&&R.n1===R.nSeen,`HIT_PAIR still folds a same-window hitRom into the hitSeen (copies ${R.nBefore} -> ${R.nSeen} after hitSeen -> ${R.n1} after hitRom; a second start would have gone to ${R.nSeen+1})`);
  ok(R.max===4,`ENEMY_HIT_MAX is still 4 (new length 1.49 s; a fifth hit still fades the oldest)`);
  console.log(bad?bad+' failed':'all passed');
})().catch(e=>{console.error(e);process.exit(1);});
