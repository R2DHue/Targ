// v100 test (headless Chrome, a touch device, a Safari-like AudioContext): the FIRST tap on the COIN button wakes the audio AND counts as the coin.
// A page cannot fake a touch; what it can do is make the one real tap do both jobs. The AudioContext here is replaced by one that behaves like iOS Safari's:
// it starts "suspended", and resume() only works when it is called inside a user-activation event (touchend / pointerup / click / mouseup / keydown) -
// NOT inside touchstart / pointerdown. A silent buffer started outside such an event does nothing either (the context is only awake once resume() has worked).
// Checks: (1) the first tap: the context is running afterwards, the silent buffer + resume() ran inside the touchend (activating) event, not only pointerdown;
// (2) the credit registered (ROM CREDITS = 1) from that first tap; (3) its coin-drop sound played, and only once the audio was awake (never into a
// sleeping context); (4) a second tap adds a second credit and its sound plays at once; (5) the quickest possible tap (touch start and end in the same
// millisecond) still gives a credit (COIN_MIN_HOLD_MS); (6) with the control page (v99), same checks printed for comparison.
// Usage: node tools/test_v100_unlock.js <t_index.html url> [control v99 t_index.html url]
const p=require('puppeteer-core');const [,,URL,CONTROL]=process.argv;
if(!URL){console.error('usage: node tools/test_v100_unlock.js <t_index.html url> [v99 url]');process.exit(2);}
let bad=0;const ok=(c,msg,ctl)=>{if(ctl){console.log(c?'ctl ':'CTL?',msg);return;}console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
async function session(b,url,quick){const pg=await b.newPage();await pg.setViewport({width:1180,height:820,hasTouch:true,isMobile:true,deviceScaleFactor:2});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.evaluateOnNewDocument(()=>{
    const AC0=window.AudioContext;let state='suspended';window.__log=[];window.__ev='';window.__act=false;
    ['pointerdown','touchstart','pointerup','touchend','mouseup','click','keydown'].forEach(t=>addEventListener(t,e=>{window.__ev=t;window.__act=['touchend','pointerup','click','mouseup','keydown'].includes(t)&&e.isTrusted;setTimeout(()=>{window.__act=false;window.__ev='';},0);},{capture:true,passive:true}));
    window.AudioContext=class extends AC0{get state(){return state;}
      resume(){window.__log.push({k:'resume',ev:window.__ev,act:window.__act,was:state});if(window.__act)state='running';return Promise.resolve();}};
    const s0=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){window.__log.push({k:'silentStart',ev:window.__ev,act:window.__act,len:this.buffer&&this.buffer.length});return s0.apply(this,a);};
  });
  await pg.goto(url);await new Promise(r=>setTimeout(r,5500));
  await pg.evaluate(()=>window.__E(`(()=>{window.__samples=[];const o=au.sample.bind(au);au.sample=(k,...x)=>{window.__samples.push([k,au.audible?au.audible():null,performance.now()]);return o(k,...x);};})()`));
  const box=await (await pg.$('#coin')).boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  const st=()=>pg.evaluate(()=>window.__E(`JSON.stringify({credits:(m.ram[0xa1]>>4)*10+(m.ram[0xa1]&15),audible:au.audible?au.audible():null,primed:au.primed?au.primed():null})`)).then(JSON.parse);
  const before=await st();const log0=await pg.evaluate(()=>window.__log.length);
  if(quick){await pg.touchscreen.touchStart(x,y);await pg.touchscreen.touchEnd();}
  else{await pg.touchscreen.touchStart(x,y);await new Promise(r=>setTimeout(r,120));await pg.touchscreen.touchEnd();}
  await new Promise(r=>setTimeout(r,900));
  const after=await st();const log1=await pg.evaluate(()=>window.__log.slice());const samples1=await pg.evaluate(()=>window.__samples.slice());
  // second tap
  await new Promise(r=>setTimeout(r,500));
  await pg.touchscreen.touchStart(x,y);await new Promise(r=>setTimeout(r,120));await pg.touchscreen.touchEnd();await new Promise(r=>setTimeout(r,900));
  const after2=await st();const samples2=await pg.evaluate(()=>window.__samples.slice());
  return {before,after,after2,log:log1,samples1,samples2,errs};}
const show=(n,S)=>console.log(`[${n}] credits ${S.before.credits} -> ${S.after.credits} -> ${S.after2.credits}; audible after first tap ${S.after.audible}; resume calls: ${S.log.filter(l=>l.k==='resume').map(l=>l.ev+(l.act?'(activating)':'')).join(', ')}; silent buffers: ${S.log.filter(l=>l.k==='silentStart').map(l=>l.ev+(l.act?'(activating)':'')).join(', ')}; samples: ${S.samples1.map(s=>s[0]+(s[1]?'':'(asleep)')).join(', ')}`);
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const S=await session(b,URL,false);show('v100, normal tap',S);
ok(S.before.credits===0&&S.before.audible===false,'before any tap: 0 credits, audio asleep (suspended)');
ok(S.after.audible===true&&S.after.primed===true,'after the first tap the audio is running (resume() worked inside the touchend) and primed');
ok(S.log.some(l=>l.k==='resume'&&l.act),'resume() was called inside an activating event ('+S.log.filter(l=>l.k==='resume'&&l.act).map(l=>l.ev).join(',')+')');
ok(S.log.some(l=>l.k==='silentStart'&&l.act),'the silent buffer was started inside an activating event ('+S.log.filter(l=>l.k==='silentStart'&&l.act).map(l=>l.ev).join(',')+') - not only on pointerdown / touchstart');
ok(S.after.credits===1,`the FIRST tap registered the coin: credits ${S.before.credits} -> ${S.after.credits}`);
const coin1=S.samples1.filter(s=>s[0]==='coin');
ok(coin1.length===1&&coin1[0][1]===true,`its coin-drop sound played once, and only when the audio was awake (${coin1.map(s=>s[0]+' awake='+s[1]).join(', ')||'none'})`);
ok(S.after2.credits===2&&S.samples2.filter(s=>s[0]==='coin').length===2,`a second tap: credits ${S.after2.credits}, coin sounds ${S.samples2.filter(s=>s[0]==='coin').length}`);
ok(S.errs.length===0,'no page errors '+S.errs.join('|'));
const Q=await session(b,URL,true);show('v100, quickest tap',Q);
ok(Q.after.credits===1&&Q.after.audible===true,`the quickest possible tap (start and end in the same millisecond) still gives a credit (${Q.before.credits} -> ${Q.after.credits}) and wakes the audio`);
if(CONTROL&&CONTROL!=='-'){const C=await session(b,CONTROL,false);show('v99 control, normal tap',C);const CQ=await session(b,CONTROL,true);show('v99 control, quickest tap',CQ);
  ok(true,`control v99: first tap audible=${C.after.audible}, credits ${C.after.credits}; quickest tap credits ${CQ.after.credits}`,true);}
console.log(bad?bad+' failed':'all passed');await b.close();})();
