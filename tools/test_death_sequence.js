// v87 test + preview of the car's death (v88: 6 blinks; v89: no black trails - the dots only punch the fuchsia frame): real ROM in headless Chrome, a real game, the car is left to be hit.
// Checks: the moment it is hit the game freezes (no CPU frames: cycles, enemies and timers stand still) and (v90) the crash sound
// (player_hit.wav) starts on that very frame, the car blinks white DEATH_BLINKS times, the explosion starts only after the blinks,
// then the game's death sequence carries on (v90: unseen - see test_v90_death.js).
// Usage: node test_death_sequence.js <t_index.html url> [out dir for frames, optional] [seed]
const p=require('puppeteer-core'),fs=require('fs');const URL=process.argv[2],OUT=process.argv[3]||'',SEED=Number(process.argv[4]||1);if(OUT)fs.mkdirSync(OUT,{recursive:true});
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();await pg.setViewport({width:1194,height:834,deviceScaleFactor:2});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));
const E=s=>pg.evaluate(s=>window.__E(s),s);
const show=`(()=>{if(deathScreen)return;acc=0;m.hiEnemies=enemiesReady();m.hiCar=carReady();m.hiSpec=specReady();m.render(buf);frameHideRom(buf);ctx.putImageData(id,-8,0);drawFx();drawEnemyBooms();drawBlink();drawBoom();})()`;
const clip=await pg.evaluate(()=>{const a=document.getElementById('c').getBoundingClientRect();return {x:a.x,y:a.y,width:a.width,height:a.height};});
let n=0,hitShot=0;const shot=async()=>{if(!OUT)return;await E(show);await pg.screenshot({path:OUT+'/d'+String(n++).padStart(4,'0')+'.png',clip});};
const setup=(stopAt)=>E(`(()=>{paused=true;au.has=()=>true;window.__snd=[];const os=au.sample.bind(au);au.sample=(k,...a)=>{__snd.push([k,frameNo,frozen?frozen.type:'']);return null;};
 au.dur=k=>k==='crash'?2.86:1;
 window.__run=(n,i={})=>{for(let k=0;k<n;k++){Object.assign(m.inp,i);step();}};
 __run(200+${SEED}*37);started=true;__run(5,{coin:1});__run(30,{coin:0});__run(5,{start1:1});__run(1,{start1:0});
 let k=0;for(;k<60*120;k++){if(frameNo>=${stopAt})break;__run(1);if(frozen&&frozen.type==='blink')break;}
 return {k,fz:frozen?frozen.type:null,frame:frameNo,car:[m.s1x,m.s1y]};})()`);
let st=await setup(1e9);
if(OUT&&st.fz==='blink'){ // the preview: start again from the top (the game runs the same way) and film the last 0.7 s before the hit
  const hit=st.frame;await pg.reload();await new Promise(r=>setTimeout(r,3000));await setup(hit-42);
  for(let i=0;i<60;i++){const z=await E('(__run(1),frozen?frozen.type:null)');if(i%2===0)await shot();if(z==='blink'){hitShot=n;break;}}
  st=await E(`(()=>({fz:frozen?frozen.type:null,frame:frameNo,car:[m.s1x,m.s1y]}))()`);}
ok(st.fz==='blink',`the car is hit at frame ${st.frame}: the game freezes into the white blinks (car at ${st.car})`);
if(st.fz!=='blink'){await b.close();return;}
let whites=0,prev=false,blinkFrames=0,cpuStill=true,ramStill=true,boomEarly=false,crashEarly=false;
const c0=await E('m.cpu.cycles'),r0=await E('Array.from(m.ram).join()+"|"+Array.from(m.vram).join()');
while(true){const s=await E(`(()=>{if(!(frozen&&frozen.type==='blink'))return null;const per=DEATH_BLINK_ON+DEATH_BLINK_OFF;return {on:(frozen.f%per)<DEATH_BLINK_ON,boom:!!boom,cyc:m.cpu.cycles,crash:__snd.some(x=>x[0]==='crash')};})()`);
  if(!s)break;if(s.on&&!prev)whites++;prev=s.on;blinkFrames++;if(s.cyc!==c0)cpuStill=false;if(s.boom)boomEarly=true;if(s.crash)crashEarly=true;
  if(blinkFrames%2===1)await shot();await E('__run(1)');}
const r1=await E('Array.from(m.ram).join()+"|"+Array.from(m.vram).join()');ramStill=r0===r1;
const after=await E(`(()=>({boom:!!boom,fz:frozen?frozen.type:null,snd:__snd.slice(-6)}))()`);
ok(cpuStill&&ramStill,`frozen for all ${blinkFrames} blink frames: no CPU cycles run, RAM and screen memory unchanged`);
ok(whites===await E('DEATH_BLINKS'),`the car blinks white ${whites} times over ${(blinkFrames/60).toFixed(2)} s`);
ok(!boomEarly,'no explosion during the blinks');
ok(after.boom,`then the explosion starts (frozen now: ${after.fz})`);
const snd=await E('__snd.filter(x=>x[0]==="crash")');
ok(snd.length===1&&snd[0][1]===st.frame,`the crash sound (player_hit.wav) starts on the frame of the hit, once: ${JSON.stringify(snd)} (hit at frame ${st.frame})`);
// the explosion and the rest of the death
for(let i=0;i<300;i++){const z=await E('(__run(1),frozen?frozen.type:null)');if(i%2===0)await shot();if(z!=='death')break;} // v90: to the end of the explosion's freeze (the board is still up, unseen game running)
const end=await E(`(()=>({fz:frozen?frozen.type:null,alive:alive(),boom:!!boom}))()`);
// v89: the dots punch gaps in the fuchsia frame round the maze, and nothing else. Checked on the picture as it is shown (game canvas +
// overlay composited): (1) along the frame's centre line (sides and corners) the pixels are fuchsia except at the gaps, which are on
// all four sides; (2) inside the frame the picture is the same as with no explosion at all (no black trails); (3) no cyan line.
const fr=await E(`(()=>{const comp=()=>{acc=0;m.hiEnemies=enemiesReady();m.hiCar=carReady();m.hiSpec=specReady();m.render(buf);frameHideRom(buf);ctx.putImageData(id,-8,0);
   drawFx();drawEnemyBooms();drawBlink();drawBoom();const W=240*FXS,H=256*FXS,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
   g.drawImage(document.getElementById('c'),0,0,240,256,0,0,W,H);g.drawImage(fxc,0,0);return g.getImageData(0,0,W,H).data;};
  const W=240*FXS,px=(D,x,y)=>{const o=((Math.round(y*FXS))*W+Math.round(x*FXS))*4;return [D[o],D[o+1],D[o+2]];},fu=c=>Math.abs(c[0]-213)<45&&c[1]<120&&c[2]>170;
  const b=BORDER,r=b.RC,pts=[];const side=(x0,y0,x1,y1,n)=>{const L=Math.hypot(x1-x0,y1-y0);for(let q=0;q<=L;q+=0.25)pts.push([x0+(x1-x0)*q/L,y0+(y1-y0)*q/L,n]);};
  side(b.L+r,b.T,b.R-r,b.T,'top');side(b.R,b.T+r,b.R,b.B-r,'right');side(b.R-r,b.B,b.L+r,b.B,'bottom');side(b.L,b.B-r,b.L,b.T+r,'left');
  for(const [kx,ky,a0] of [[b.R-r,b.T+r,-Math.PI/2],[b.R-r,b.B-r,0],[b.L+r,b.B-r,Math.PI/2],[b.L+r,b.T+r,Math.PI]])for(let a=0;a<=Math.PI/2;a+=0.05)pts.push([kx+r*Math.cos(a0+a),ky+r*Math.sin(a0+a),'corner']);
  const A=comp(),gaps={top:0,right:0,bottom:0,left:0,corner:0};let n=0;for(const [x,y,s] of pts){n++;if(!fu(px(A,x,y)))gaps[s]++;}
  const save=boom;boom=null;const B=comp();let whole=0;for(const [x,y] of pts)if(fu(px(B,x,y)))whole++;
  let inside=0;for(let y=FRAME.T+1;y<FRAME.B-1;y++)for(let x=FRAME.L+1;x<FRAME.R-1;x++){const a=px(A,x+0.5,y+0.5),c=px(B,x+0.5,y+0.5);if(a[0]!==c[0]||a[1]!==c[1]||a[2]!==c[2])inside++;}
  let cyan=0;for(let x=7;x<=232;x++)for(const y of [23,248]){const v=buf[y*256+x+8]>>>0;if(v===(0xff000000|(m.palette[5][2]<<16)|(m.palette[5][1]<<8)|m.palette[5][0])>>>0)cyan++;}
  boom=save;comp();return {n,gaps,whole,inside,cyan,cut:frameCut,dots:boom&&boom.on,trailCode:typeof scarStart!=='undefined'||typeof drawScar!=='undefined'};})()`);
ok(fr.whole===fr.n,`without the explosion the fuchsia frame is whole: ${fr.whole}/${fr.n} points on its centre line (sides + rounded corners) are fuchsia`);
ok(fr.gaps.top>0&&fr.gaps.right>0&&fr.gaps.bottom>0&&fr.gaps.left>0&&fr.gaps.top+fr.gaps.right+fr.gaps.bottom+fr.gaps.left+fr.gaps.corner<fr.n*0.9,`gaps punched in the fuchsia frame on all four sides (v100: under 90% of the points, was 60%: R2DHue's explosion edit - 1500 dots, EXP_REACH = EXP_LIFE - sends most of them through the frame): ${JSON.stringify(fr.gaps)} of ${fr.n} points (${fr.cut} gaps cut)`);
ok(fr.inside===0&&!fr.trailCode,`no black trails: inside the frame the picture is identical to one with no explosion (${fr.inside} pixels differ, dots ${fr.dots?'still flying':'gone'}); trail code gone`);
ok(fr.cyan===0,'the game\'s own cyan line is not shown');
if(OUT){fs.writeFileSync(OUT+'/hit_index.txt',String(hitShot));for(let i=0;i<60;i++){const z=await E('(__run(1),deathScreen)');if(i%2===0)await shot();if(!z){for(let j=0;j<20;j++){await E('__run(1)');if(j%2===0)await shot();}break;}}} // v90 preview: the held picture, then GET READY
let k2=0;for(;k2<600;k2++){const a=await E('(__run(1),alive())');if(a)break;}
ok(k2<600,`the next car comes on and play goes on (${k2} frames after the preview window)`);
await E(show);const healed=await E('({cut:frameCut,boom:!!boom})');ok(healed.cut===0&&!healed.boom,'with the next car the gaps in the frame are healed (frame redrawn whole)');
if(errs.length)ok(false,'page errors '+errs);
console.log(bad?bad+' failed':'all passed');await b.close();})();
