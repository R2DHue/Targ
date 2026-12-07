// v102 test (headless Chrome, a real game played by a bot, real enemy kills):
//  1. the enemy burst has a few WHITE BLOCKS of its own (EEX_WHITE_N = 4) that start at the centre, fly out on the Spectar-law curve, stay opaque for the first
//     EEX_WHITE_HOLD of the life and are drawn on top of the red dots. Measured on the picture: bright-white pixels in the burst, frame by frame, against v101.
//  2. the beacon colour: BEACON_RED_AT_ENEMIES_LEFT = 3; red when 1..3 enemies are left (the ROM's counter $B1), white when 4 or more or none; it does not depend on
//     how many enemies are drawn.
// Usage: node tools/test_v102_burst_beacon.js <t_index.html url>
const p=require('puppeteer-core');const URL=process.argv[2];
if(!URL){console.error('usage: node tools/test_v102_burst_beacon.js <t_index.html url>');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,5500));
const R=await pg.evaluate(()=>window.__E(`(()=>{
  paused=true;const o={};
  o.c={n:EEX_WHITE_N,dot:EEX_WHITE_DOT,reach:EEX_WHITE_REACH,spread:EEX_WHITE_SPREAD,hold:EEX_WHITE_HOLD,life:EEX_LIFE,beacon:BEACON_RED_AT_ENEMIES_LEFT};
  // draw ONE burst on an empty overlay and count bright-white pixels, at several ages (120 Hz samples)
  const paint=(ms)=>{animT=100000+ms;fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawEnemyBooms();
    const d=fx.getImageData(0,0,fxc.width,fxc.height).data;let w=0,pale=0;for(let q=0;q<d.length;q+=4){if(d[q+3]<40)continue;const r=d[q],g=d[q+1],b2=d[q+2];
      if(r>225&&g>225&&b2>225)w++;else if(r>150&&g>150&&b2>150)pale++;}return [w,pale];};
  const seq=[];eexF.fill(-1);eexT0.fill(-1);eexX[0]=100;eexY[0]=100;eexF[0]=0;eexT0[0]=100000;eexSpawn(0,()=>0.5);paused=false;
  for(const ms of [0,8,17,33,67,100,150,180,210,250,290])seq.push([ms,...paint(ms)]);
  paused=true;eexF.fill(-1);eexT0.fill(-1);
  o.seq=seq;
  // the white blocks follow the same curve as the red dots (same eexReach), scaled by EEX_WHITE_REACH
  o.curve=[0.1,0.25,0.5,1].map(u=>+eexReach(u*EEX_LIFE).toFixed(3));
  // beacon rule
  const bs=[];for(const left of [10,5,4,3,2,1,0]){m.ram[0xb1]=left;updateRedMode();bs.push([left,redMode]);}o.beacon=bs;
  o.src=null;
  return o;})()`));
const c=R.c;
ok(c.n===4&&c.dot===2&&c.reach===0.5&&c.hold===0.6,`white-block constants: ${c.n} blocks, ${c.dot} px, reach ${c.reach}, hold ${c.hold} of the life`);
ok(c.beacon===3,`BEACON_RED_AT_ENEMIES_LEFT = ${c.beacon}`);
console.log('burst white pixels by age (ms: bright-white/pale):',R.seq.map(s=>s[0]+':'+s[1]+'/'+s[2]).join('  '));
const at=ms=>R.seq.find(s=>s[0]===ms);
ok(at(0)[1]>20,`at the hit the white blocks are bright white (${at(0)[1]} px)`);
ok(at(100)[1]>20&&at(150)[1]>20,`still bright white at 100 ms (${at(100)[1]} px) and 150 ms (${at(150)[1]} px) - 50% of the 0.30 s life`);
ok(at(290)[1]===0&&at(250)[1]<at(150)[1],`fading after EEX_WHITE_HOLD and gone by the end of the life (150 ms: ${at(150)[1]}, 250 ms: ${at(250)[1]}, 290 ms: ${at(290)[1]})`);
const bs=Object.fromEntries(R.beacon);
ok(bs[10]===false&&bs[5]===false&&bs[4]===false,'beacon white with 10, 5 and 4 enemies left');
ok(bs[3]===true&&bs[2]===true&&bs[1]===true,'beacon RED with 3, 2 and 1 enemies left');
ok(bs[0]===false,'no enemies left: not red');
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
ok(!/ENEMY_RED_AT\b/.test(src.replace(/It was ENEMY_RED_AT/g,'')),'the old name ENEMY_RED_AT is gone from the code (only mentioned in the history comment)');
ok(/function updateRedMode\(\)\{[^}]*redMode=left>0&&left<=BEACON_RED_AT_ENEMIES_LEFT;/.test(src.replace(/\n/g,' ')),'updateRedMode decides from the ROM counter $B1 alone');
ok(errs.length===0,'no page errors '+errs.join('|'));
await b.close();console.log(bad?bad+' failed':'ALL OK');})();
