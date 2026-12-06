// v97: the Spectar death scream is the user's alien_death.wav (8.727 s), loaded on the existing 'throes' path, and the kill hold can wait for all of it.
const p=require('puppeteer-core');const URL=process.argv[2];
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(URL,{waitUntil:'domcontentloaded'});
  await new Promise(r=>setTimeout(r,800));
  await pg.evaluate(()=>{try{au.unlock();}catch(e){}});
  const t0=Date.now();
  let R=null;
  while(Date.now()-t0<8000){
    R=await pg.evaluate(()=>window.__E(`(()=>({has:au.has('throes'),dur:au.dur('throes'),start:au.has('throes')?au.audStart('throes'):-1,end:au.has('throes')?au.audEnd('throes'):-1,hold:SPEC_KILL_HOLD,max:SPEC_KILL_MAX,solo:au.screamSolo}))()`));
    if(R&&R.has&&R.dur>1)break;
    await new Promise(r=>setTimeout(r,200));
  }
  ok(R&&R.has,`throes loaded (has=${R&&R.has}, dur=${R&&R.dur})`);
  ok(Math.abs(R.dur-8.727279)<0.02,`duration ${R.dur.toFixed(4)} s (file is 8.727279 s, not trimmed)`);
  ok(R.start<0.01,`audStart ${R.start.toFixed(4)} s (leading silence is under a millisecond, not cut)`);
  ok(R.end>8.70,`audEnd ${R.end.toFixed(4)} s (audible almost to the end of the file)`);
  ok(R.max/60>R.dur,`SPEC_KILL_MAX ${R.max} frames = ${(R.max/60).toFixed(2)} s is longer than the ${R.dur.toFixed(3)} s scream, so the hold can wait for all of it (floor is ${R.hold} frames)`);
  ok(R.solo==='scream'&&errs.length===0,'scream still solos until it ends; no page errors '+errs.join('|'));
  console.log(bad?bad+' failed':'all passed');
  await b.close();
})();
