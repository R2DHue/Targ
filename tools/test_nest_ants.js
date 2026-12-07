// v95: the ants also FLASH, yellow/red <-> white/black, on the nest's own clock (checked below, with the dash lengths in
// both colour states). v87 test + preview of the nest's marching ants (v97: 4 dashes of 7.5 px and 4 gaps of 7.5 px, the same length and thickness, round the 60-px path; a dash wraps a corner; 37.5 px/s, pattern loops every 400 ms, a lap takes 1.6 s; flash 4 cycles/s, 125 ms a colour; v96: 3x 10/10 at 25 px/s, 800 ms / 2.4 s, flash 1/3 s): real ROM in headless Chrome, waits for a real nest stirring, then checks the dashed
// border (yellow #FFFF00 dashes, red #FF2800 gaps, in the 1-pixel margin round the nest) and that it marches the OTHER way round
// from the video's spin (the clip spins clockwise, so the ants must go anticlockwise). Optionally saves frames (zoomed on the nest).
// Usage: node test_nest_ants.js <t_index.html url> [out dir] [seed]
const p=require('puppeteer-core'),fs=require('fs');const URL=process.argv[2],OUT=process.argv[3]||'',SEED=Number(process.argv[4]||1);if(OUT)fs.mkdirSync(OUT,{recursive:true});
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();await pg.setViewport({width:1194,height:834,deviceScaleFactor:2});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));const E=s=>pg.evaluate(s=>window.__E(s),s);
const st=await E(`(()=>{paused=true;window.__run=(n,i={})=>{for(let k=0;k<n;k++){Object.assign(m.inp,i);step();}};
 window.__park=()=>{let best=null,bd=-1;const T=[];for(let i=0;i<1024;i++){const v=m.vram[i];if(v<0x20||(v>=0xc0&&v<0xe0))T.push([i>>5,i&31]);}
  for(let r=3;r<=30;r+=3)for(let cc=2;cc<=29;cc+=3){let d=99;for(const [a,c] of T)d=Math.min(d,Math.abs(a-r)+Math.abs(c-cc));if(d>bd){bd=d;best=[r,cc];}}
  m.ram[0x1d]=(30-best[0])*8;m.ram[0x1c]=(29-best[1])*8;m.ram[0x20]=10;m.ram[0xb7]=0;};
 __run(200+${SEED}*37);started=true;__run(5,{coin:1});__run(30,{coin:0});__run(5,{start1:1});__run(1,{start1:0});
 let k=0;for(;k<60*120;k++){if(!frozen)__park();__run(1);if(nestLive()>=0)break;}
 const i=nestLive();return {i,r:i>>5,c:i&31,frame:frameNo};})()`);
ok(st.i>=0,`a nest starts stirring at frame ${st.frame} (row ${st.r}, col ${st.c})`);
// read the ring of overlay pixels clockwise from the top-left corner, one sample per SCREEN pixel along the 1-pixel line's middle
// 1 = a dash colour (yellow #FFFF00 or white #FFFFFF), 0 = a gap colour (red #FF2800 or black #000000), -1 = anything else (a blended edge);
// st = which flash state the pixels are in: 0 yellow/red, 1 white/black, -1 mixed or neither; fl = what the page itself says (antsState)
const ring=`(()=>{animLast=performance.now();m.hiEnemies=enemiesReady();m.hiCar=carReady();m.hiSpec=specReady();m.render(buf);ctx.putImageData(id,-8,0);drawFx();
 const i=nestLive(),r=i>>5,c=i&31,x0=(c*8+1-8)-1+0.5,y0=(r*8+1)-1+0.5,L=15,n=4*L*FXS,P=[];
 for(let q=0;q<n;q++){const u=(q+0.5)/FXS,sd=Math.floor(u/L),t=u-sd*L;P.push(sd===0?[x0+t,y0]:sd===1?[x0+L,y0+t]:sd===2?[x0+L-t,y0+L]:[x0,y0+L-t]);}
 const W=fxc.width,D=fx.getImageData(0,0,W,fxc.height).data;
 const cl=d=>{const Y=d[0]>240&&d[1]>240&&d[2]<20,Rd=d[0]>240&&Math.abs(d[1]-0x28)<12&&d[2]<20,Wh=d[0]>240&&d[1]>240&&d[2]>240,Bk=d[0]<12&&d[1]<12&&d[2]<12;return Y?[1,0]:Wh?[1,1]:Rd?[0,0]:Bk?[0,1]:[-1,-1];};
 const q=P.map(([x,y])=>{const o=(Math.floor(y*FXS)*W+Math.floor(x*FXS))*4;return cl([D[o],D[o+1],D[o+2]]);}),sts=q.map(v=>v[1]).filter(v=>v>=0),s0=sts.filter(v=>v===0).length,s1=sts.length-s0;
 return {fxs:FXS,dash:ANTS_DASH,gap:ANTS_GAP,period:ANTS_FLASH_PERIOD,p:q.map(v=>v[0]),st:s0&&s1?-1:s1?1:s0?0:-1,fl:antsState(animT-nestT0),el:animT-nestT0};})()`;
const A=await E(ring),a=A.p,F=A.fxs;
ok(A.dash===7.5&&A.gap===7.5,`dashes ${A.dash} px, gaps ${A.gap} px (game pixels; equal, 4+4 around the 60-px path in v97; v96: 10 and 10, three of each; v93-v95: 10 and 5)`);
ok(A.st===0&&A.fl===0&&A.el===0,`the nest's first picture is the yellow/red state, at 0 ms on the nest's own clock (page says state ${A.fl} at ${A.el.toFixed(0)} ms, the pixels say ${A.st})`);
const pure=a.filter(v=>v>=0).length;ok(pure>=a.length*0.8,`${pure} of the ring's ${a.length} screen pixels (FXS ${F}) are pure yellow #FFFF00 or red #FF2800 (${a.filter(v=>v===1).length} dash, ${a.filter(v=>v===0).length} gap; the rest are the blended edges of the dashes)`);
// count the yellow runs round the ring (a run of yellow pixels, possibly with a blended pixel at each end)
const runs=[];{let st=a.findIndex((v,i)=>v===0);let cur=0;for(let k=0;k<a.length;k++){const v=a[(st+k)%a.length];if(v===1)cur++;else if(cur){runs.push(cur);cur=0;}}if(cur)runs.push(cur);}
ok(runs.length===4&&runs.every(r=>r>=7.5*F-2&&r<=7.5*F+F/2+2),`4 yellow dashes round the nest, each 7.5 game px: ${runs.length} found, ${runs.join(', ')} screen px long (7.5 game px = ${7.5*F})`);
const gaps0=[];{let st=a.findIndex((v,i)=>v===1);let cur=0;for(let k=0;k<a.length;k++){const v=a[(st+k)%a.length];if(v===0)cur++;else if(cur){gaps0.push(cur);cur=0;}}if(cur)gaps0.push(cur);}
ok(gaps0.length===4&&gaps0.every(r=>r>=7.5*F-F&&r<=7.5*F+F/2+2),`4 red gaps, the same 7.5 game px as the dashes: ${gaps0.length} found, ${gaps0.join(', ')} screen px long (a first-frame gap may be a touch short of 7.5 px at the join; the 2 s scan below checks every gap, including corners)`);
// v95: scan two whole seconds, a frame at a time (60 a second), reading the ring each frame: the flash state, every dash's length (a dash
// that wraps a corner must be as long as one on a straight, in both colour states) and whether a dash covers both sides of a corner
const seq=[],len={0:{straight:[],corner:[]},1:{straight:[],corner:[]}},glen={0:{straight:[],corner:[]},1:{straight:[],corner:[]}};let wrap={0:0,1:0},mixed=0,wrongPage=0;
for(let n=0;n<120;n++){const R=await E(ring),q=R.p;seq.push(R.st);if(R.st<0)mixed++;if(R.st!==R.fl)wrongPage++;
  const stt=Math.max(0,R.st),st0=q.findIndex(v=>v===0);let cur=0,start=0;const rs=[];
  for(let k=0;k<=q.length;k++){const v=k<q.length?q[(st0+k)%q.length]:0;if(v===1){if(!cur)start=(st0+k)%q.length;cur++;}else if(cur){rs.push([start,cur]);cur=0;}}
  for(const [b,l] of rs){let corner=false;for(let c=0;c<4;c++){const k=c*15*F;let both=true;for(let d=-3;d<=3;d++)if(q[((k+d)%q.length+q.length)%q.length]!==1)both=false;
    // the run [b, b+l) covers the whole 7-pixel stretch round corner c
    const off=((k-3-b)%q.length+q.length)%q.length;if(both&&off+7<=l)corner=true;}
    if(R.st>=0){len[stt][corner?'corner':'straight'].push(l);if(corner)wrap[stt]++;}}
  // the same for the gaps (v===0): they must be the same 7.5 game px, including when a gap wraps a corner
  {let cur=0,start=0,gs=[];const st1=q.findIndex(v=>v===1);
    for(let k=0;k<=q.length;k++){const v=k<q.length?q[(st1+k)%q.length]:1;if(v===0){if(!cur)start=(st1+k)%q.length;cur++;}else if(cur){gs.push([start,cur]);cur=0;}}
    for(const [b,l] of gs){let corner=false;for(let c=0;c<4;c++){const k=c*15*F;let both=true;for(let d=-3;d<=3;d++)if(q[((k+d)%q.length+q.length)%q.length]!==0)both=false;
      const off=((k-3-b)%q.length+q.length)%q.length;if(both&&off+7<=l)corner=true;}
      if(R.st>=0)glen[stt][corner?'corner':'straight'].push(l);}}
  await E('animT+=1000/60');}
const runsOf=a=>{const r=[];let c=1;for(let i=1;i<=a.length;i++){if(i<a.length&&a[i]===a[i-1])c++;else{r.push([a[i-1],c]);c=1;}}return r;};
const flashRuns=runsOf(seq);
ok(seq[0]===0&&mixed===0&&wrongPage===0,`every one of the 120 frames is wholly one colour state, and the page's own state always matches the pixels (mixed frames ${mixed}, mismatches ${wrongPage})`);
ok(A.period===1/4&&flashRuns.length===16&&flashRuns.every(([v,n],i)=>v===i%2&&(n===7||n===8))&&flashRuns.reduce((s,[,n])=>s+n,0)===120,`it flashes 4 times a second: ${flashRuns.length} colour changes in 2 s, each state held ${flashRuns.map(r=>r[1]).join(',')} frames (125 ms = 7.5 frames, so 60 Hz alternates 8 and 7; period ${(A.period*1000).toFixed(1)} ms = 4 whole yellow/red -> white/black cycles a second)`);
for(const k of [0,1]){const nm=k?'white/black':'yellow/red';
  const all=len[k].straight.concat(len[k].corner);
  ok(all.length>=4*50,`${nm}: ${all.length} dashes measured over its frames (${len[k].straight.length} on a straight, ${len[k].corner.length} wrapping a corner)`);
  const mn=Math.min(...all),mx=Math.max(...all);
  const dev=(arr)=>arr.length?Math.max(...arr.map(v=>Math.abs(v-7.5*F))):0;
  ok(len[k].corner.length>=6&&dev(len[k].straight)<=F/2+1&&dev(len[k].corner)<=F/2+1,`${nm}: a dash is ${7.5*F} screen px (7.5 game px) whether straight (${Math.min(...len[k].straight)}-${Math.max(...len[k].straight)}) or wrapping a corner (${len[k].corner.length?Math.min(...len[k].corner)+'-'+Math.max(...len[k].corner):'none seen'}), the corner ones the same length within half a game px of the stroke's width`);
  ok(wrap[k]>=4,`${nm}: a dash covers both sides of a corner at once (seen ${wrap[k]} times)`);
  const gall=glen[k].straight.concat(glen[k].corner);
  ok(gall.length>=4*50&&glen[k].corner.length>=6&&(arr=>Math.max(...arr.map(v=>Math.abs(v-7.5*F))))(gall)<=F/2+1,`${nm}: a gap is also ${7.5*F} screen px (7.5 game px), the same as a dash, whether straight (${glen[k].straight.length?Math.min(...glen[k].straight)+'-'+Math.max(...glen[k].straight):'none'}) or wrapping a corner (${glen[k].corner.length?Math.min(...glen[k].corner)+'-'+Math.max(...glen[k].corner):'none'})`);}
const shifts=[];for(let n=0;n<8;n++){const r0=(await E(ring)).p;await E('animT+=1000/60*5');const r1=(await E(ring)).p; // 5 frames later: 1 game px along the path
  const lim=6*F;let best=0,bs=-1e9;for(let s=-lim;s<=lim;s++){let sc=0;for(let j=0;j<r0.length;j++)sc+=(r0[j]>=0&&r0[j]===r1[(j+s+r0.length)%r0.length])?1:0;if(sc>bs){bs=sc;best=s;}}shifts.push(best);}
const net=shifts.reduce((x,y)=>x+y,0);
{const SPD=+require('fs').readFileSync(__dirname+'/../index.html','utf8').match(/const ANTS_SPEED=([0-9.]+)/)[1]; // v100: read from the page (R2DHue's edit: 50; v97-v99: 37.5)
 const want=SPD*5/60*F;ok(net<0&&shifts.every(s=>s<0&&Math.abs(Math.abs(s)-want)<=1.6),`the dashes march anticlockwise at ${SPD} game px a second (ANTS_SPEED): ${want.toFixed(1)} screen px per 5 frames, so the 15-px pattern loops every ${(15/SPD*1000).toFixed(0)} ms and a lap of the 60-px square takes ${(60/SPD).toFixed(2)} s: shifts ${shifts.join(' ')} (video spins clockwise)`);}
if(OUT){const clipN=await pg.evaluate(()=>{const a=document.getElementById('c').getBoundingClientRect();return {x:a.x,y:a.y,width:a.width,height:a.height};});
  const box=await E(`(()=>{const i=nestLive(),r=i>>5,c=i&31;return {x:c*8-8-12,y:r*8-12,s:40};})()`);const sc=clipN.width/240;
  for(let n=0;n<180;n++){await E('(__run(1),animT+=1000/60,'+ring.replace('return {fxs','return 0;const __q={fxs')+')');
    await pg.screenshot({path:OUT+'/a'+String(n).padStart(4,'0')+'.png',clip:{x:clipN.x+box.x*sc,y:clipN.y+box.y*sc,width:box.s*sc,height:box.s*sc}});}}
if(errs.length)ok(false,'page errors '+errs);console.log(bad?bad+' failed':'all passed');await b.close();})();
