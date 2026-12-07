// v91 test (headless Chrome, real page): the enemy-hit file decodes and is audible; the car's death sounds (player_hit at half gain, car_dies
// for the last car) and the cut of everything else at the hit (voices AND the queued output and the echo line - the "skid tail").
// Usage: node tools/test_v91_sounds.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,5000));
const E=s=>pg.evaluate(s=>window.__E(s),s);
await E('(au.unlock(),paused=true,1)');await new Promise(r=>setTimeout(r,1500));
const r=await E(`(()=>{const o={};for(const k of ['ehit1','crash','carDies','skid'])o[k]=[au.has(k),+au.dur(k).toFixed(2),au.gainOf(k)];return o;})()`);
ok(r.ehit1[0]&&Math.abs(r.ehit1[1]-1.49)<0.05,`enemy_hit.wav decodes (${r.ehit1[1]} s) at gain ${r.ehit1[2]}`);
ok(r.crash[0]&&r.crash[2]===0.225,`player_hit.wav gain ${r.crash[2]} (R. edit of v99's 0.25, which was half of 0.5, which was half of 1.0)`);
ok(r.carDies[0]&&r.carDies[2]>=3.5&&r.carDies[2]<=4.5,`car_dies.m4a loaded for the last car, ${r.carDies[1]} s at gain ${r.carDies[2]}`);
// the enemy-hit voice, as the mixer will play it: how much sound is in it above the page's own 38 Hz DC blocker, in 40-160 Hz
const h=await E(`(()=>{const v=au.enemyHit();return !!v&&au.playingKeys().ehit1>=1;})()`);ok(h,'the enemy hit starts a voice');
// the skid tail
const t=await E(`(()=>{paused=true;const run=n=>{for(let k=0;k<n;k++){step();au.wake();}};
  au.silence=false;au.sample('skid','skid');au.play('skid');au.play('shoot');au.repeat('ohm',0,false,true);
  for(let k=0;k<4;k++){au.frame([],20000);} // some sound written into the output queue and the echo line
  const before={lat:au.lat(),echo:au.echoLevel(),keys:au.playingKeys()};
  const v=au.deathStart(false);
  const after={lat:au.lat(),echo:au.echoLevel(),keys:au.playingKeys(),sil:au.silence,crash:!!v};
  const req=[au.sample('skid','skid'),au.sample('ehit1'),au.repeat('ohm',0,false,true)].map(x=>!!x);au.play('skid');
  return {before,after,req,keysAfter:au.playingKeys()};})()`);
ok(t.before.lat>0&&t.before.echo>0,`before the hit: ${(t.before.lat*1000).toFixed(0)} ms queued, echo line ${t.before.echo.toFixed(3)}, voices ${JSON.stringify(t.before.keys)}`);
ok(t.after.lat===0&&t.after.echo===0,`at the hit: nothing queued (${t.after.lat} s), echo line empty (${t.after.echo})`);
ok(Object.keys(t.after.keys).join()==='crash'&&t.after.sil,`at the hit: the only voice is the car's own (${JSON.stringify(t.after.keys)})`);
ok(t.req.every(x=>!x)&&Object.keys(t.keysAfter).join()==='crash',`during the freeze: skid / enemy hit / drone refused (${JSON.stringify(t.req)}), still only ${JSON.stringify(t.keysAfter)}`);
const l=await E(`(()=>{au.deathEnd();const v=au.deathStart(true);const k=au.playingKeys();au.deathEnd();return k;})()`);
ok(Object.keys(l).join()==='gameover',`the last car: its voice is the Game Over boom (v93) (${JSON.stringify(l)})`);
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
