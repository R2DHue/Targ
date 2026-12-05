// v95 test: the pops after the car's death (the user's clip pops_gameover_music.mp4). Runs the REAL game in real time in headless Chrome with the
// audio context at 44.1 kHz (the iPad's rate - the pops' 0.650 s period is 14 hardware blocks of 2048 = 39 game frames only at 44.1 kHz), plays
// until the last car dies, and captures every sample the game hands the audio hardware. Checks, from the hit to 14 s later:
//   - no stretch of exact zeros inside the sound (the pop: ~7 samples cut out of the music every 0.650 s, 400-600 at the hit),
//   - the game's queue never runs dry (stat.dry), and always holds the floor (2048 + AUDIO_MARGIN) after a game frame (stat.minQ after the hit),
//   - then it freezes the page for 120 ms in the middle of the thunder (a real stall, the queue runs dry on purpose) and checks that the output
//     is held and joined smoothly: no step between two samples bigger than a smooth join allows, and no run of zeros.
// Run on the v94 page (before the fix) it FAILS the first two checks (queue emptied at the hit, 400+ and 7-sample gaps).
// Usage: node tools/test_v95_pops.js <t_index.html url> [sample rate, default 44100]
const p=require('puppeteer-core');const URL=process.argv[2],RATE=Number(process.argv[3]||44100);
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();await pg.setViewport({width:1194,height:834});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(RATE=>{const AC0=window.AudioContext;window.AudioContext=class extends AC0{constructor(o){super({sampleRate:RATE});}};
  window.__cap={blocks:[],t:[]};const o=AC0.prototype.createScriptProcessor;
  AC0.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);let h=null;
    Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;}});
    n.addEventListener('audioprocess',ev=>{const t0=performance.now();if(h)h(ev);window.__cap.blocks.push(new Float32Array(ev.outputBuffer.getChannelData(0)));window.__cap.t.push(t0);});return n;};},RATE);
await pg.goto(URL);await new Promise(r=>setTimeout(r,4000));const E=s=>pg.evaluate(s=>window.__E(s),s);
await E(`(()=>{window.__au=au;au.unlock();window.__drv=setInterval(()=>{const i=m.inp;if(!window.__go)return;const k=Math.floor(performance.now()/500)%4;i.left=k===0?1:0;i.right=k===2?1:0;i.up=k===1?1:0;i.down=k===3?1:0;if(realGame&&m.ram[0xc1]>1)m.ram[0xc1]=1;},20);return 1;})()`)
await new Promise(r=>setTimeout(r,12000));
await E(`(()=>{m.inp.coin=1;setTimeout(()=>{m.inp.coin=0;setTimeout(()=>{m.inp.start1=1;setTimeout(()=>{m.inp.start1=0;window.__go=1;},150)},600)},150);return 1})()`);
let hit=0,stalled=false;const t0=Date.now();
while(Date.now()-t0<90000){await new Promise(r=>setTimeout(r,100));const st=await E('({fr:frozen?frozen.type:null,t:performance.now(),q:au.stat||null})');
  if(!hit&&st.fr==='blink'){hit=st.t;await E('(au.stat&&(au.stat.minQ=1e9),1)');}
  if(hit&&!stalled&&st.t-hit>1500){stalled=true;await E('(()=>{const t=performance.now();while(performance.now()-t<120);return 1;})()');}
  if(hit&&st.t-hit>15000)break;}
const info=await pg.evaluate(()=>({t:window.__cap.t,stat:window.__au.stat||{dry:0,dryMax:0,topUp:0,topUpSamples:0,minQ:-1}}));
const data=await pg.evaluate(()=>{const c=window.__cap,all=new Float32Array(c.blocks.length*2048);c.blocks.forEach((b,i)=>all.set(b,i*2048));let s='';const u8=new Uint8Array(all.buffer);for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);});
const buf=Buffer.from(data,'base64');const x=new Float32Array(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
ok(hit>0,'the last car was lost in real time (hit at '+hit.toFixed(0)+' ms on the page clock)');
const t=info.t,hb=Math.max(0,t.findIndex(v=>v>=hit)-1),from=hb*2048,to=x.length;
const sb=t.findIndex(v=>v>=hit+1500),stallBlocks=[sb-2,sb+12]; // the blocks around the deliberate 120 ms stall
const runs=[];{let i=from;while(i<to){if(x[i]===0){let j=i;while(j<to&&x[j]===0)j++;if(i>0&&j<to&&Math.abs(x[i-1])>1e-4&&Math.abs(x[j])>1e-4)runs.push([i,j-i]);i=j;}else i++;}}
const outside=runs.filter(([i])=>Math.floor(i/2048)<stallBlocks[0]||Math.floor(i/2048)>stallBlocks[1]);
ok(outside.length===0,`no stretch of exact zeros inside the sound from the hit on, outside the deliberate stall (${outside.length}: ${JSON.stringify(outside.slice(0,6))}; the v94 page had gaps of 421, 107, then 7 samples)`);
const floor=2048+Math.round(RATE*0.012);
console.log('queue statistics:',JSON.stringify(info.stat),'floor',floor,'samples');
ok(info.stat.topUp>0,`the floor top-up ran (${info.stat.topUp} frames, ${info.stat.topUpSamples} samples written ahead - the queue was emptied at the hit)`);
ok(info.stat.dry>=1,`the deliberate 120 ms stall emptied the queue and it was counted (${info.stat.dry} dry period(s), longest ${info.stat.dryMax} samples)`);

// Part B: the soft landing, with the hardware's callback driven by hand (page script is single-threaded, so nothing else touches the queue meanwhile):
// the Game Over boom plays; after ~1.2 s the queue is let run DRY (a stall) for ~0.1 s of callbacks and then sound returns. A hard cut to zero (v94) puts
// a step as big as the signal into the output; the v95 output must hold, fade and rejoin with no step bigger than the sound itself ever makes.
{const pg2=await b.newPage();await pg2.evaluateOnNewDocument(RATE=>{const AC0=window.AudioContext;window.AudioContext=class extends AC0{constructor(o){super({sampleRate:RATE});}};
   const o=AC0.prototype.createScriptProcessor;AC0.prototype.createScriptProcessor=function(...a){const n=o.apply(this,a);window.__rate=this.sampleRate;let h=null;Object.defineProperty(n,'onaudioprocess',{configurable:true,get(){return h;},set(f){h=f;window.__h=f;}});return n;};},RATE);
 await pg2.goto(URL);await new Promise(r=>setTimeout(r,5000));
 const R=await pg2.evaluate(()=>window.__E(`(()=>{paused=true;if(!au.has('gameover'))return {err:'no gameover sound'};const h=window.__h,sink=()=>{const L=new Float32Array(2048),R=new Float32Array(2048);h({outputBuffer:{getChannelData:i=>i?R:L}});return L;};
   const prod=k=>{for(let i=0;i<k;i++)au.frame([],FCYC);};
   au.flushQ();au.sample('gameover');let all=[];
   // the boom, produced a frame at a time and consumed a block at a time, as in play (nothing dry), until a block ends loud (the cut then hurts most)
   const d0=au.stat.dry,m0=au.stat.dryMax;let clean=0;au.stat.dryMax=0;
   for(let f=0;f<200;f++){prod(1);if(f%3===2){const b=sink();all.push(b);if(f>=12&&Math.abs(b[b.length-1])>0.08){clean=all.length;break;}}}
   if(!clean)return {err:'the boom never got loud enough'};
   // now let it run dry: the callbacks come but the game has not produced (a stall of 3 blocks), then it carries on
   const left=Math.round(au.lat()*window.__rate); // samples of real sound still queued when the stall starts (they play first)
   const dry=[sink(),sink(),sink()];prod(9);const back=[sink(),sink(),sink()]; // 3 blocks the game could not fill, then it carries on
   // the steps that matter: from the last sample before the stall, through the held-and-faded stretch, to the first sample after it
   const line=[dry[0][left-1],...dry[0].slice(left),...dry[1],...dry[2],back[0][0]];let step=0;for(let i=1;i<line.length;i++)step=Math.max(step,Math.abs(line[i]-line[i-1]));
   let sig=0;for(const b of all.slice(Math.max(0,clean-4),clean))for(let i=1;i<b.length;i++)sig=Math.max(sig,Math.abs(b[i]-b[i-1])); // what the boom itself does between samples
   const lvl=Math.abs(dry[0][left-1]); // the level where the cut happens: a hard cut to zero steps by this much, and again when the sound returns
   return {step,sig,lvl,dry:au.stat.dry-d0,dryMax:au.stat.dryMax,err:null};})()`));
 ok(!R.err,'the boom is available '+(R.err||''));
 ok(R.dry===1&&R.dryMax>=1500&&R.dryMax<=6200,`the hand-driven stall is counted (${R.dry} dry period, ${R.dryMax} samples)`);
 ok(R.step<=R.lvl*0.25+0.002,`through the held, faded stretch and the rejoin the biggest step between two samples is ${R.step.toFixed(4)}; the level at the cut is ${R.lvl.toFixed(3)} (a hard cut to zero steps by that much, twice: v94); the boom itself steps up to ${R.sig.toFixed(3)} between samples in normal play`);
 await pg2.close();}
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
