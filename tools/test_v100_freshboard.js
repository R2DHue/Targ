// v100 test (headless Chrome, a real game on the real ROM, played in lockstep with the audio output drained): the enemy-kill sound must NOT play when a
// fresh board begins (the screen after a cleared one: ten new enemies, no kill), but every real kill must still sound.
// How: a bot plays through several cleared screens (it parks in a lane facing an enemy and fires; its cars are topped up so it never runs out). au.enemyHit
// is wrapped to record the frame of every kill sound that is really started. The game's ENEMIES LEFT counter ($B1) dropping is the ground truth for "an
// enemy was killed". Then: (1) no kill sound within 90 frames of a fresh board's start unless an enemy was killed within 8 frames of it;
// (2) every enemy killed has a sound within 8 frames; (3) with the control page (v99) given, it DOES play a stray one - the test can see the bug.
// Usage: node tools/test_v100_freshboard.js <t_index.html url> [control v99 t_index.html url] [cleared screens to play, default 3]
const p=require('puppeteer-core');const [,,URL,CONTROL,SCREENS]=process.argv;
if(!URL){console.error('usage: node tools/test_v100_freshboard.js <t_index.html url> [v99 url] [screens]');process.exit(2);}
let bad=0;const ok=(c,msg,ctl)=>{if(ctl){console.log(c?'ctl ':'CTL?',msg);return;}console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
async function play(b,url,screens){const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.evaluateOnNewDocument(()=>{const o=AudioContext.prototype.createScriptProcessor;AudioContext.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;}});return n;};});
  await pg.goto(url);await new Promise(r=>setTimeout(r,5000));
  const R=await pg.evaluate(N=>window.__E(`(()=>{
    paused=true;au.unlock();au.rt=()=>false;
    const sr=window.__rate||44100,L_=new Float32Array(2048),R_=new Float32Array(2048);
    const drain=()=>{while(au.lat()*sr>=2048+64)window.__h({outputBuffer:{getChannelData:i=>i?R_:L_}});};
    const run=(n,i={})=>{for(let k=0;k<n;k++){Object.assign(m.inp,i);step();drain();}};
    const hits=[],drops=[],chg=[],fresh=[];const oe=au.enemyHit.bind(au);au.enemyHit=()=>{hits.push(frameNo);return oe();};
    const park=()=>{let best=null,bd=-1;const T=[];for(let i=0;i<1024;i++){const v=m.vram[i];if(v<0x20||(v>=0xc0&&v<0xe0))T.push([i>>5,i&31]);}
      for(let r=3;r<=30;r+=3)for(let cc=2;cc<=29;cc+=3){let d=99;for(const [a,c] of T)d=Math.min(d,Math.abs(a-r)+Math.abs(c-cc));if(d>bd){bd=d;best=[r,cc];}}
      m.ram[0x1d]=(30-best[0])*8;m.ram[0x1c]=(29-best[1])*8;m.ram[0x20]=10;m.ram[0xb7]=0;};
    const aimE=()=>{for(let i=0;i<1024;i++){const v=m.vram[i];if(v>=0x10&&v<0x20){const row=i>>5,col=i&31;if(!(row%3===0&&row>=3&&row<=30))continue;
      for(const d of [7,-7,6,-6,8,-8]){const cc=col+d;if(cc<2||cc>29)continue;m.ram[0x1d]=(30-row)*8;m.ram[0x1c]=(29-cc)*8;
        if(cc>col){m.ram[0x1e]=1;m.ram[0x1a]=(m.ram[0x1a]&0xf0)|3;}else{m.ram[0x1e]=0xfe;m.ram[0x1a]=(m.ram[0x1a]&0xf0)|2;}m.ram[0x1f]=0;m.ram[0x20]=10;m.ram[0xb7]=0;return true;}}}return false;};
    run(300);started=true;run(5,{coin:1});run(30,{coin:0});run(5,{start1:1});run(1,{start1:0});
    let pb=m.ram[0xb1],cleared=0,wasZero=false;
    for(let k=0;k<120000&&cleared<${N};k++){
      if(m.ram[0xc1]>0&&m.ram[0xc1]<4)m.ram[0xc1]=4;const inp={fire:k%5===0?1:0};
      if(!frozen&&alive()){if(!aimE()&&k%3===0)park();else inp.fire=1;}
      if(!boardUp()&&m.ram[0xc1]===0&&k%900===0){run(5,{coin:1});run(30,{coin:0});run(5,{start1:1});run(1,{start1:0});}
      run(1,inp);const b1=m.ram[0xb1];
      if(b1!==pb)chg.push(frameNo);if(b1<pb)drops.push(frameNo);
      if(b1===0)wasZero=true;
      if(b1>pb&&b1>=10&&wasZero){fresh.push(frameNo);wasZero=false;cleared++;}
      pb=b1;}
    run(200,{});
    return {hits,drops,chg,fresh,frames:frameNo};})()`.replace('${N}',N)),+screens||3);
  return {R,errs};}
const near=(arr,f,w)=>arr.some(x=>Math.abs(x-f)<=w);
// The ROM also uses $B1 as scratch while it clears a screen (it flickers 0-3 every frame for ~30 frames before the fresh board's 10). Those
// are not kills, so a drop with 3 or more $B1 changes within 6 frames of it is not counted as a kill.
function judge(R,control){
  const real=R.drops.filter(d=>R.chg.filter(c=>Math.abs(c-d)<=6).length<3);R=Object.assign({},R,{drops:real});
  // Kill sounds the page starts from its own sight of a bullet hit (hitSeen) with no $B1 change: the same set plays in v99 (frames 464 and ~1700 of this run), so it is
  // reported, not failed. What must not happen is a sound at the fresh board.
  const stray=R.hits.filter(h=>!near(R.drops,h,8));
  const strayFresh=R.hits.filter(h=>R.fresh.some(f=>h>=f&&h<=f+90)&&!near(R.drops,h,8));
  const missed=R.drops.filter(d=>!near(R.hits,d,8));
  return {stray,strayFresh,missed,nReal:real.length};}
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const A=await play(b,URL,SCREENS);const R=A.R,J=judge(R);
ok(R.fresh.length>=2&&R.drops.length>=20,`${R.fresh.length} fresh boards after cleared screens, ${R.drops.length} $B1 drops, ${R.hits.length} kill sounds started, in ${R.frames} frames`);
ok(J.strayFresh.length===0,`no kill sound at the start of a fresh board (${J.strayFresh.length} within 90 frames of ${R.fresh.length} fresh boards, with no enemy killed)`);
ok(J.stray.every(h=>!R.fresh.some(f=>h>=f-60&&h<=f+90)),`kill sounds with no $B1 drop near them (${J.stray.length}: ${J.stray.join(',')||'none'}) are all away from fresh boards (the page's own hit-seen sounds; v99 plays the same ones)`);
ok(J.missed.length===0,`every one of the ${J.nReal} real kills still has its sound within 8 frames (${J.missed.length} missed: ${J.missed.slice(0,8).join(',')||'none'})`);
ok(A.errs.length===0,'no page errors '+A.errs.join('|'));
if(CONTROL&&CONTROL!=='-'){const C=await play(b,CONTROL,SCREENS),JC=judge(C.R);
  ok(JC.strayFresh.length>0,`control (the old page): ${JC.strayFresh.length} stray kill sounds at fresh boards (${JC.strayFresh.join(',')}) - the bug this test looks for`,true);}
console.log(bad?bad+' failed':'all passed');await b.close();})();
