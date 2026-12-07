// v100 test (headless Chrome, the page's own code): the Spectar's spin runs at CREATURE_FPS = 30 pictures a second (33.33 ms each). R2DHue's overnight
// edits had put 18-25 ms (too fast to see his eye) and then 700 ms (a picture every 0.7 s). Timed from animT, so it is the same on 60 and 120 Hz.
// Usage: node tools/test_v100_creature.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
if(!URL){console.error('usage: node tools/test_v100_creature.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,3500));
const R=await pg.evaluate(()=>window.__E(`(()=>{
  const o={fps:CREATURE_FPS,ms:CREATURE_FRAME_MS,n:specN,size:CREATURE_SIZE};
  const idx=t=>((t/CREATURE_FRAME_MS)|0)%specN;
  // pictures shown over one second of animT at 120 Hz and at 60 Hz sampling
  const run=hz=>{const seen=[];let last=-1,changes=0;for(let i=0;i<hz;i++){const k=idx(i*1000/hz);if(k!==last){changes++;last=k;}seen.push(k);}return {changes,seen};};
  o.h120=run(120).changes;o.h60=run(60).changes;
  // the first stride: which picture at 0, 33, 67, 100 ms
  o.first=[0,16,34,50,67,101,200,699,700,701].map(t=>[t,idx(t)]);
  o.stride=specN*CREATURE_FRAME_MS;return o;})()`));
ok(R.fps===30&&Math.abs(R.ms-1000/30)<1e-9,`CREATURE_FPS = ${R.fps}: ${R.ms.toFixed(2)} ms a picture (v97-v99: 30 ms = 33.3 a second; the edit: 700 ms)`);
ok(R.n===21&&Math.abs(R.stride-700)<1e-6,`${R.n} pictures a stride = ${R.stride.toFixed(0)} ms (v99: 630 ms)`);
ok(R.h60===30&&R.h120===30,`one second of real time shows 30 picture changes whether the screen refreshes at 60 Hz (${R.h60}) or 120 Hz (${R.h120})`);
ok(R.first[0][1]===0&&R.first[2][1]===1&&R.first[4][1]===2&&R.first[8][1]===0,`picture index by animT ms: ${R.first.map(f=>f[0]+'->'+f[1]).join(' ')} (wraps to 0 after ${R.stride.toFixed(0)} ms)`);
ok(R.size===22,'CREATURE_SIZE 22 (the user\'s edit from 20) kept');
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
