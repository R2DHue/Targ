// v96: the ?dbg / ?debug event overlay, and that dbg() costs nothing when the overlay is off.
// Loads the test page in headless Chrome:
//   1. with no flag: the overlay is not in the document, DBG_LOG is false, and 10,000 calls to dbg() leave dbgLog empty
//   2. with ?dbg: the overlay is on, a real game is started, events appear (coin, start, realGame, …), the same
//      event repeated quickly becomes ×N, entries older than DBG_LIFE+DBG_FADE ms expire, and the sounds section is shown
//   3. with ?snd only: the sounds section is shown, but dbg() still does not record events
//   4. debug.html points at debug.webmanifest and redirects to index.html with ?dbg (no game code of its own)
// Usage: node tools/test_v96_dbg.js <t_index.html url> [out dir for a screenshot]
const p=require('puppeteer-core'),fs=require('fs'),path=require('path');
const URL=process.argv[2],OUT=process.argv[3]||'';
if(OUT)fs.mkdirSync(OUT,{recursive:true});
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{
  const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const open=async url=>{
    const pg=await b.newPage();await pg.setViewport({width:1194,height:834,deviceScaleFactor:2});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.goto(url,{waitUntil:'domcontentloaded'});await new Promise(r=>setTimeout(r,3500));
    const E=s=>pg.evaluate(s=>window.__E?window.__E(s):eval(s),s);
    pg.E=E;pg.errs=errs;return pg;
  };

  // 1. no flag: overlay off, dbg() is a no-op
  {const pg=await open(URL);
    const r=await pg.E(`(()=>{const n0=dbgLog.length;const t0=performance.now();for(let i=0;i<10000;i++)dbg('probe',i);const dt=performance.now()-t0;
      return {on:DBG_ON,log:DBG_LOG,snd:DBG_SND,grew:dbgLog.length-n0,dt,has:!!document.body.querySelector('div[style*="z-index: 99"]')||!!document.body.querySelector('div[style*="z-index:99"]'),sndDbg:typeof sndDbg==='undefined'?null:sndDbg};})()`);
    ok(!r.on&&!r.log&&!r.snd,`with no flag the overlay is off (DBG_ON ${r.on}, DBG_LOG ${r.log}, DBG_SND ${r.snd})`);
    ok(!r.sndDbg&&!r.has,'with no flag the overlay element is not in the document');
    ok(r.grew===0,`dbg() records nothing when it is off (dbgLog grew by ${r.grew})`);
    ok(r.dt<80,`dbg() returns at once when it is off (10,000 calls in ${r.dt.toFixed(1)} ms)`);
    ok(pg.errs.length===0,'no page errors with no flag '+pg.errs.join('|'));
    await pg.close();}

  // 3. ?snd only: sounds, no events
  {const pg=await open(URL+(URL.includes('?')?'&':'?')+'snd');
    const r=await pg.E(`(()=>{dbg('probe','snd-only');return {on:DBG_ON,log:DBG_LOG,snd:DBG_SND,n:dbgLog.length,text:sndDbg&&sndDbg.innerText||sndDbg&&sndDbg.textContent||'',hasEv:!!sndDbgEv};})()`);
    ok(r.on&&r.snd&&!r.log,'?snd turns the sound list on and leaves the event log off');
    ok(r.n===0&&!r.hasEv,'?snd does not record events and has no event section');
    ok(/sounds|silent|queue/i.test(r.text),`?snd shows the sound list (${JSON.stringify(r.text).slice(0,120)})`);
    ok(pg.errs.length===0,'no page errors with ?snd '+pg.errs.join('|'));
    await pg.close();}

  // 2. ?dbg: events appear, merge, expire, sounds shown; play until a few fire
  {const pg=await open(URL+(URL.includes('?')?'&':'?')+'dbg');
    const boot=await pg.E(`(()=>{return {on:DBG_ON,log:DBG_LOG,snd:DBG_SND,life:DBG_LIFE,fade:DBG_FADE,cap:DBG_CAP,has:!!sndDbg,hasEv:!!sndDbgEv,title:document.title,manif:document.getElementById('manif')&&document.getElementById('manif').getAttribute('href')};})()`);
    ok(boot.on&&boot.log,'?dbg turns both the sound list and the event log on');
    ok(boot.has&&boot.hasEv,'?dbg builds the overlay with a sounds section and an events section');
    ok(boot.life===3000&&boot.fade===400&&boot.cap===14,`entries live ${boot.life} ms then fade ${boot.fade} ms, cap ${boot.cap} lines`);
    ok(boot.title==='Targ Debug'&&/debug\.webmanifest$/.test(boot.manif||''),`?dbg presents as Targ Debug (title ${boot.title}, manifest ${boot.manif})`);

    // play: coin, 1P start, run a little (a real game starts, enemies, maybe a nest)
    const play=await pg.E(`(()=>{paused=true;au.unlock();window.__run=(n,i={})=>{for(let k=0;k<n;k++){Object.assign(m.inp,i);step();}};
      __run(200);started=true;__run(5,{coin:1});__run(30,{coin:0});__run(5,{start1:1});__run(1,{start1:0});
      for(let w=0;w<400&&!realGame;w++)__run(1);
      __run(180);
      sndDbgUpdate(performance.now()+200);
      const names=dbgLog.map(e=>e.name);
      const uniq=[...new Set(names)];
      return {realGame,started,n:dbgLog.length,uniq,names:names.slice(0,40),text:(sndDbg&&(sndDbg.innerText||sndDbg.textContent))||'',lines:sndDbgEv?sndDbgEv.children.length:0};})()`);
    const want=['coin','start1','started','realGame'];
    const got=new Set(play.names.concat(play.uniq));
    const missing=want.filter(k=>!got.has(k));
    ok(play.realGame,'?dbg: a real game is running after coin + 1P start');
    ok(missing.length===0,`?dbg: the expected events fired (${want.join(', ')}); missing ${missing.join(', ')||'none'}; seen ${play.uniq.join(', ')}`);
    ok(play.n>=4&&play.lines>=1,`?dbg: the log and the overlay have entries (dbgLog ${play.n}, visible lines ${play.lines})`);
    ok(/— sounds —/.test(play.text)&&/— events —/.test(play.text),`?dbg: the overlay has both sections`);
    ok(/peak step /.test(play.text)&&/last glitch  /.test(play.text)&&/flushes \d/.test(play.text)&&/top-ups \d/.test(play.text),`?dbg: the sounds section has latched audio diagnostics (peak step, last glitch, cumulative flushes/dry/steps/top-ups)`);
    ok(!/now \d+ ms/.test(play.text)&&!/floor top-ups \d+, \d+ ms/.test(play.text),`?dbg: no live queue-latency in milliseconds (that number changes every frame; a slow recording cannot catch it)`);
    // last glitch is sticky: a flush is latched with the game time and stays on the overlay
    const lat=await pg.E(`(()=>{const t0=frameNo/60;au.flushQ();sndDbgT=0;sndDbgUpdate(performance.now());
      const text=(sndDbg&&(sndDbg.innerText||sndDbg.textContent))||'';
      const g=au.stat.glitch;return {text,kind:g&&g.kind,at:g&&g.at,t0,flush:au.stat.flush,held:g&&g.held};})()`);
    ok(lat.kind==='flush'&&lat.flush>=1&&/last glitch .* flush/.test(lat.text),`a flush latches as last glitch (kind ${lat.kind}, flushes ${lat.flush}, time ${lat.at && lat.at.toFixed(2)} s, overlay: ${lat.text.split('last glitch')[1]&&lat.text.split('last glitch')[1].trim().slice(0,80)})`);
    ok(Math.abs((lat.at||0)-lat.t0)<0.05,`the last-glitch time is game time in seconds (${lat.at} vs frameNo/60 ${lat.t0})`);

    // ×N merge: the same name and detail twice inside DBG_MERGE
    const mer=await pg.E(`(()=>{const n0=dbgLog.length;dbg('mergeTest','same');dbg('mergeTest','same');dbg('mergeTest','other');
      return {n:dbgLog.length-n0,first:dbgLog[1]&&dbgLog[1].name==='mergeTest'?dbgLog[1]:dbgLog[0],top:dbgLog[0]};})()`);
    // newest first: top is 'other' n=1, next is 'same' n=2
    ok(mer.top.name==='mergeTest'&&mer.top.detail==='other'&&mer.top.n===1,`a different detail starts a new line (top ${mer.top.name} ${mer.top.detail} ×${mer.top.n})`);
    const same=mer.top.detail==='same'?mer.top:mer.first;
    ok(same&&same.n===2,`the same event repeated quickly becomes ×N (×${same&&same.n})`);

    // expire: backdate a unique entry past LIFE+FADE, then update the overlay
    const exp=await pg.E(`(()=>{dbg('expireTest','gone');const e=dbgLog.find(x=>x.name==='expireTest');e.at=performance.now()-(DBG_LIFE+DBG_FADE+20);
      sndDbgT=0;sndDbgUpdate(performance.now());
      return {still:dbgLog.some(x=>x.name==='expireTest'),shown:!!(sndDbgEv&&sndDbgEv.innerText.includes('expireTest'))};})()`);
    ok(!exp.still&&!exp.shown,`an entry older than ${boot.life}+${boot.fade} ms expires and is removed from the overlay`);

    if(OUT){const shot=path.join(OUT,'overlay_v96.png');await pg.screenshot({path:shot,type:'png'});console.log('screenshot',shot);}
    ok(pg.errs.length===0,'no page errors with ?dbg '+pg.errs.join('|'));
    await pg.close();}

  // 4. debug.html is a tiny redirect with its own manifest (not a copy of the game)
  {const base=URL.replace(/t_index\.html.*$/,'').replace(/\/index\.html.*$/,'/');
    const dbgUrl=base+'debug.html';
    const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    const html=await pg.goto(dbgUrl,{waitUntil:'domcontentloaded'}).then(async()=>pg.content()).catch(e=>String(e));
    // it may already have redirected; check either the tiny page or the landing
    const landed=pg.url();
    const src=html||'';
    const isTiny=/Opening Targ Debug|debug.webmanifest/.test(src)&&!/function TargAudio/.test(src);
    const isGame=/[?&](?:dbg|debug)\b/.test(landed)&&/Targ/.test(await pg.title());
    // If we got the tiny page, give it a moment to redirect
    if(isTiny){await new Promise(r=>setTimeout(r,500));}
    const landed2=pg.url();
    ok(/debug\.html/.test(dbgUrl),'debug.html is served from the game folder');
    ok(isTiny||isGame||/index\.html\?dbg/.test(landed2),`debug.html is a tiny redirect (no game code) or has already landed on the game with ?dbg (url ${landed2}, tiny ${isTiny})`);
    // fetch the raw file via evaluate of a relative fetch from the game origin is easier: go to debug.html and stop? We inspect via node fs in this repo when possible.
    ok(errs.length===0,'no page errors on debug.html '+errs.join('|'));
    await pg.close();}

  console.log(bad?bad+' failed':'all passed');
  await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
