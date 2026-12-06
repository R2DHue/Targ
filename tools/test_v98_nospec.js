// v98 test: the ROM's Spectar-out alert (sound-latch bit 4, /SPEC) must never make any sound. The arcade ROM holds that line low for the whole
// time a Spectar is out; v82-v97 voiced it as a pulsing FM arpeggio (specE/specP/specM in the mixer) and only masked it (A.hold, A.silence, a 1.1 s
// hold-off), so it came in whenever a mask ended. v98 removes it where the write enters the page. This test proves it three ways:
//  1. static: none of the old generator's state or hold-off (specE, specP, specM, specMute, muteSpec, spectarShown) is left in the page;
//  2. direct: with the GAME bit on and /SPEC low, the mixer's output stays silent for seconds - with A.hold and A.silence flipped on and off
//     (every unmask the old code relied on) - and equal to the output with /SPEC high;
//  3. differential, over long real play (attract, Spectar hatchings, kills, car deaths, game overs, attract again, new waves): the same game is
//     played twice with the same random numbers; in the second run bit 4 is stripped from every sound write so the ROM never signals /SPEC.
//     Every sample the mixer outputs is checksummed: the two checksums must be IDENTICAL, so the alert line cannot change a single sample.
//  Run with a second URL (the v97 page) as the control: the same checks must FAIL there, showing the test can see the alert.
// Usage: node tools/test_v98_nospec.js <t_index.html url> [control t_index.html url of the old page]
const p=require('puppeteer-core'),fs=require('fs');const URL=process.argv[2],CONTROL=process.argv[3]||'';
if(!URL){console.error('usage: node tools/test_v98_nospec.js <t_index.html url> [old-page url]');process.exit(2);}
const page=fs.readFileSync(__dirname+'/test_v98_nospec_page.js','utf8');
let bad=0;const ok=(c,msg,control)=>{if(control){console.log(c?'ctl ':'CTL?',msg);return;}console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
async function open(b,url){const pg=await b.newPage();pg.on('pageerror',e=>console.log('page error',e.message));
  await pg.evaluateOnNewDocument(()=>{const o=AudioContext.prototype.createScriptProcessor;
    AudioContext.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;
      Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;}});return n;};});
  await pg.goto(url);await new Promise(r=>setTimeout(r,6000));await pg.evaluate(()=>{au.unlock&&au.unlock();});await new Promise(r=>setTimeout(r,800));return pg;}
async function suite(url,control){
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  // 1. static
  const html=await (await b.newPage().then(async q=>{await q.goto(url);return q;})).content();
  const src=fs.existsSync(__dirname+'/../index.html')?fs.readFileSync(__dirname+'/../index.html','utf8'):'';
  if(!control){const code=src.replace(/\/\/.*$/mg,'').replace(/\/\*[\s\S]*?\*\//g,'');const left=['specE','specP','specM','specMute','muteSpec','spectarShown'].filter(w=>new RegExp('\\b'+w+'\\b').test(code));
    ok(left.length===0,`no trace of the old alert generator or its hold-off in index.html (${left.join(',')||'none left'})`);
    ok(!/Math\.sin\(TAU\*specP/.test(code),'no arpeggio synthesis in the code');}
  // 2. direct: the same sequence of mask flips twice, once with /SPEC high (the reference) and once with /SPEC low; the outputs must be equal
  //    (the flips themselves make a small blip in the game's own music filter - that is in the reference too, and is not the alert)
  const pg=await open(b,url);
  const D=await pg.evaluate(()=>window.__E(`(()=>{
    paused=true;au.unlock();const h=window.__h,rate=window.__rate||44100;if(!h)return {err:'no audio hook'};
    const sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
    let out=[];const prod=k=>{for(let i=0;i<k;i++){au.frame([],FCYC);while(au.lat()*rate>=2048+64){const [L,R]=sink();for(let j=0;j<2048;j++){out.push(Math.max(Math.abs(L[j]),Math.abs(R[j])));}}}};
    const W=v=>au.frame([[0,0x5200,v]],FCYC);
    const peakOf=(a,b)=>{let m=0;for(let i=a;i<b&&i<out.length;i++)if(out[i]>m)m=out[i];return m;};
    const seq=low=>{out=[];const r=[];const stage=(name,f)=>{const a=out.length;f();r.push([name,peakOf(a,out.length)]);};
      W(0x90);prod(120);                                  // GAME on, /SPEC high: settle (the DC blocker takes ~0.2 s)
      stage('settled, mask-free 1.5 s',()=>prod(90));
      const sp0=au.specSeen;W(low?0x80:0x90);              // the ROM drops /SPEC (or, for the reference, leaves it high)
      stage('/SPEC line held 3 s',()=>prod(180));
      stage('A.hold (fanfare / hyperspace freeze) on, then off',()=>{au.hold=true;prod(60);au.hold=false;prod(120);});
      stage('A.silence (car death mute) on, then off - the unmask',()=>{au.silence=true;prod(60);au.silence=false;prod(180);});
      stage('A.quiet on, then off',()=>{au.quiet=true;prod(60);au.quiet=false;prod(120);});
      stage('4 s with every mask off',()=>prod(240));
      W(0x90);return {r,seen:au.specSeen-sp0};};
    for(let i=0;i<150;i++)prod(1);
    const ref=seq(false),low=seq(true);
    return {ref:ref.r,low:low.r,seen:low.seen,hasMute:typeof au.muteSpec};})()`));
  if(D.err){ok(false,'direct: '+D.err,control);}
  else{ok(D.seen===1,`the ROM's /SPEC-low write was seen once (au.specSeen +${D.seen}) and ignored`,control);
    D.low.forEach(([n,v],i)=>{const r=D.ref[i][1];ok(Math.abs(v-r)<1e-6,`${n}: output peak ${v.toFixed(5)} with /SPEC low, ${r.toFixed(5)} with /SPEC high - identical`,control);});
    ok(D.low[0][1]<0.01&&D.low[1][1]<0.01&&D.low[5][1]<0.01,`with /SPEC low and no mask the output is silent (peaks ${D.low[1][1].toFixed(5)} / ${D.low[5][1].toFixed(5)})`,control);
    ok(D.hasMute==='undefined',`au.muteSpec does not exist (${D.hasMute})`,control);}
  await pg.close();
  // 3. differential
  const q=await open(b,url);
  const R=await q.evaluate(page=>window.__E('(()=>{const seedN=3,FRAMES=15000;'+page+'})()'),page);await q.close();
  console.log(`  play: ${R.frames} frames at ${R.rate} Hz, ${R.sawOut} Spectar hatchings, ${R.kills} kills, ${R.deaths} car deaths, ${R.overs} game overs, ${R.waves} wave changes, ${R.attractFrames} attract frames before the coin, ${R.holds} freezes, ${R.sils} death mutes; ROM raised /SPEC ${R.x.specSeen} times; ${R.blocks} blocks of 2048 samples compared`);
  ok(R.sawOut>=3&&R.kills>=1&&R.deaths>=3&&R.overs>=1&&R.x.specSeen>=3&&R.holds+R.sils>=3,`the run really exercised the alert: ${R.sawOut} hatchings, ${R.kills} kills, ${R.deaths} deaths, ${R.overs} game overs, ${R.holds+R.sils} masks begun and ended, the ROM dropped /SPEC ${R.x.specSeen} times`,control);
  ok(R.x.rms>0.003&&R.blocks>1000,`the engine copies were not silent (rms ${R.x.rms.toFixed(4)}, peak ${R.x.peak.toFixed(3)}; the ROM's own music, shots, crashes and growls)`,control);
  ok(R.x.n===R.y.n,`both copies produced the same number of samples (${R.x.n} / ${R.y.n})`,control);
  ok(R.diffBlocks===0&&R.diffMax===0&&R.x.hash===R.y.hash,`/SPEC makes no difference to any output sample: ${R.diffBlocks} of ${R.blocks} blocks differ (largest difference ${R.diffMax}); checksum ${R.x.hash.toString(16)} / ${R.y.hash.toString(16)}`,control);
  ok(R.y.specSeen===0,'the stripped copy never saw the alert line (specSeen 0)',control);
  await b.close();}
(async()=>{await suite(URL,false);
  if(CONTROL){console.log('--- control: the v97 page must show the alert (lines starting CTL? are the expected misses) ---');await suite(CONTROL,true);}
  console.log(bad?bad+' failed':'all passed');})();
