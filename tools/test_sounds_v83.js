// node tools/test_sounds_v83.js : tests pulled straight out of index.html (WAV rate guard, v89 stomp cadence, constants)
const fs=require('fs');const src=fs.readFileSync(__dirname+'/../index.html','utf8');let bad=0;
const eq=(a,b,m)=>{const ok=JSON.stringify(a)===JSON.stringify(b);console.log(ok?'ok  ':'FAIL',m,ok?'':JSON.stringify(a)+' != '+JSON.stringify(b));if(!ok){bad++;process.exitCode=1;}};
const grab=(re,what)=>{const m=src.match(re);if(!m)throw new Error('not found: '+what);return m[0];};
// 1. WAV rate guard
const wavInfoSrc=grab(/const wavInfo=ab=>[\s\S]*?\/\/ \{rate, frames\}[^\n]*\n/,'wavInfo'),stretchSrc=grab(/const stretch=\(a,m\)=>[^\n]*\n/,'stretch');
const {wavInfo,stretch}=new Function(wavInfoSrc+stretchSrc+'return {wavInfo,stretch};')();
const w=fs.readFileSync(__dirname+'/../sounds/deffreem.wav');const ab=w.buffer.slice(w.byteOffset,w.byteOffset+w.byteLength);
const wi=wavInfo(ab);eq([wi.rate,Math.round(wi.frames/wi.rate*100)/100],[10026,5.53],'deffreem.wav header: 10026 Hz, 5.53 s');
for(const sr of [44100,48000]){const want=Math.round(wi.frames/wi.rate*sr);
  // a bad decoder hands back the file's own samples (length = frames): guard must stretch to `want`; a good one hands back `want`: guard must leave it
  const guard=len=>Math.abs(len/want-1)>0.03?want:len;
  eq(guard(wi.frames),want,`sr ${sr}: un-resampled decode (${wi.frames} samples) is stretched to ${want}`);eq(guard(want),want,`sr ${sr}: a correct decode is left alone`);}
const tri=Float32Array.from({length:100},(_,i)=>i/99);const st=stretch(tri,441);eq([st.length,st[0],Math.abs(st[440]-1)<1e-6,Math.abs(st[220]-0.5)<0.01],[441,0,true,true],'stretch(): length, endpoints and linearity');
eq(wavInfo(new ArrayBuffer(10)),null,'wavInfo on a non-WAV is null');
// 1b. the real decode() with a fake decoder: one that returns the file's own samples (the bug) and one that resamples properly
{const dec=grab(/const decode=k=>\{[\s\S]*?catch\(e\)\{bad\(\);\}\};\n/,'decode');
 for(const [name,rate] of [['44.1k',44100],['48k',48000]])for(const mode of ['buggy','correct']){
  const A={sample:()=>null};const fakeBuf=n=>({length:n,numberOfChannels:1,getChannelData:()=>Float32Array.from({length:n},(_,i)=>Math.sin(i/n*6.28))});
  const ctx={decodeAudioData:(ab,ok)=>ok(fakeBuf(mode==='buggy'?wi.frames:Math.round(wi.frames/wi.rate*rate)))};
  const h=new Function('ctx','sr','A','wavInfo','stretch','const S={};'+dec+'return {S,decode};')(ctx,rate,A,wavInfo,stretch);
  h.S.freeman={gain:0.6,ab:ab};h.decode('freeman');
  eq([h.S.freeman.data.length,!!h.S.freeman.fixed],[Math.round(wi.frames/wi.rate*rate),mode==='buggy'],`decode() ${name} ctx, ${mode} decoder: freeman is ${Math.round(wi.frames/wi.rate*rate)} samples (${(wi.frames/wi.rate).toFixed(2)} s) ${mode==='buggy'?'(stretched)':'(untouched)'}`);}}
// 2. stomp cadence (v89): stomp_lower every second, stomp_master every 2 seconds, together on the even seconds
const consts=grab(/const STOMP_LOWER_FRAMES=[^\n]*\n/,'STOMP consts'),end=grab(/function stompEnd\(\)[^\n]*\n/,'stompEnd'),chk=grab(/function stompCheck\(killed\)[\s\S]*?\n\}\n/,'stompCheck');
const run=(spec,o={})=>{const log=[],live=new Set();let started=true,specPos={x:1},specDead=false,m={ram:{0xc1:3}};const boardUp=()=>true;
  const au={sample:k=>{const v={k,f:frame};log.push([frame,k]);live.add(v);return v;},stop:v=>{v.stopped=true;log.push([frame,'stop:'+v.k]);},playing:v=>live.has(v)&&frame-v.f<131};let frame=0;
  const f=new Function('au','started','boardUp','m','getSpec','specOut','alive','realGame','frozen',consts+'let stompOn=false,stompSeen=0,stompGone=0,stompF=0,stompN=0,stompV=[],stompHatch=false,stompOutWas=false;'+end+chk.replace('const here=stompHere();','const here=getSpec()&&stompHatch;')+'return {tick:(k)=>stompCheck(k),state:()=>({stompOn,stompN,n:stompV.length}),consts:{STOMP_LOWER_FRAMES,STOMP_MASTER_EVERY,STOMP_GATE,STOMP_HIDE}};')(au,started,boardUp,m,()=>spec(frame),()=>(o.out?o.out(frame):spec(frame)),()=>(o.alive?o.alive(frame):true),o.real===undefined?true:o.real,null);
  return {f,log,step:(k)=>{f.tick(!!k);frame++;}};};
// v100: the cadence is read from the page's constants (R2DHue's edit: STOMP_LOWER_FRAMES 20 = three a second, master on every 2nd = every 40 frames; v89-v99 had 60)
const L=+consts.match(/STOMP_LOWER_FRAMES=([0-9.]+)/)[1],M=+consts.match(/STOMP_MASTER_EVERY=([0-9.]+)/)[1];
const seq=(step,from,to)=>{const o=[];for(let f=from;f<=to;f+=step)o.push(f);return o;};
{const t=run(f=>true);eq([t.f.consts.STOMP_LOWER_FRAMES,t.f.consts.STOMP_MASTER_EVERY,t.f.consts.STOMP_GATE],[L,M,30],`stomp_lower every ${L} frames, stomp_master every ${M}nd (${L*M} frames), gate 30 frames`);
 for(let i=0;i<29+60*6+1;i++)t.step();
 const lo=t.log.filter(e=>e[1]==='stompLower').map(e=>e[0]),ma=t.log.filter(e=>e[1]==='stompMaster').map(e=>e[0]);
 eq(lo,seq(L,29+L,389),`stomp_lower every ${L} frames, the first ${L} frames after the gate (frame 29 + ${L})`);
 eq(ma,seq(L*M,29+L*M,389),'stomp_master on the same frames as every 2nd stomp_lower (both together)');
 const st=t.f.state(),cap=Math.ceil(2.18*60/L)+Math.ceil(2.18*60/(L*M))+2;eq(st.n<=cap,true,`finished stomps are let go (2.18 s each: at most ${cap} overlap at this cadence; held now: ${st.n})`);
 t.step(true);eq(t.log.filter(e=>String(e[1]).startsWith('stop:')).length>0&&!t.f.state().stompOn,true,'shot: the stomps still sounding fade out and the cadence ends');}
{const t=run(f=>f>=5&&f<20);for(let i=0;i<200;i++)t.step();eq(t.log.length,0,'a 15-frame Spectar blip (under the 30-frame gate) makes no stomp');}
{const t=run(f=>!(f>=150&&f<200));for(let i=0;i<300;i++)t.step();const lo=t.log.filter(e=>e[1]==='stompLower').map(e=>e[0]);
 eq([lo.slice(0,3),lo.find(f=>f>150)],[seq(L,29+L,29+3*L),200+29+L],'v90: hidden in a building for 50 frames: the stomps are cut after STOMP_HIDE frames and start again gate + one cadence after he is back (frame 200 + 29 + '+L+')');
 const cut=t.log.filter(e=>String(e[1]).startsWith('stop:')).map(e=>e[0]);eq(cut.length>0&&cut[0]===156,true,'... cut once he has been out of sight for more than STOMP_HIDE (6) frames (frame '+cut[0]+'; hidden from 150)');}
{const t=run(f=>true,{out:f=>false});for(let i=0;i<400;i++)t.step();eq(t.log.length,0,'v90: the creature on the board but the game\'s "Spectar out" flag ($3E bit 5) off: no stomps');}
{const t=run(f=>true,{real:false});for(let i=0;i<400;i++)t.step();eq(t.log.length,0,'v90: not a real game (the attract demo): no stomps');}
{const t=run(f=>true,{alive:f=>f<200});for(let i=0;i<400;i++)t.step();const lo=t.log.filter(e=>e[1]==='stompLower').map(e=>e[0]);
 eq(lo.every(f=>f<200)&&t.log.some(e=>e[0]===200&&String(e[1]).startsWith('stop:')),true,'v90: the car destroyed (frame 200): the stomps are cut that frame and no more come');}
eq(/stomp_1|stomp_2|stomp1|stomp2/.test(src.replace(/\/\/.*$/gm,'').replace(/\/\*[\s\S]*?\*\//g,'')),false,'the old stomp_1 / stomp_2 / front layers are gone from the code (outside comments)');
eq(/stomp_1|stomp_2/.test(require('fs').readFileSync(__dirname+'/../sw.js','utf8')),false,'... and from the sw.js precache');
// 3. constants
const cv=n=>+grab(new RegExp('const '+n+'=[0-9.]+'),n).split('=')[1];
eq([cv('ENEMY_HIT_GAIN'),cv('STOMP_MASTER_GAIN'),cv('STOMP_LOWER_GAIN'),cv('OHM_GAIN')],[0.1875,0.7,0.9,0.8],'gain constants (v100: ENEMY_HIT_GAIN 0.1875 = half of R2DHue\'s 0.375; his STOMP_LOWER 0.9, OHM 0.8)');
process.exitCode=bad?1:0;console.log(bad?'FAILURES':'all passed');
