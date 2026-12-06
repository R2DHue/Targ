// v88: a destroyed enemy - the game's red blob ($21/$22) never shows, the Defender-style square burst plays instead, stays within
// about a fifth of the maze (v89; v88: a tenth), touches nothing else, and the hit sound starts on the frame the enemy is destroyed, once per hit.
// Real ROM in headless Chrome, a real game with real shots. Usage: node test_enemy_boom.js <t_index.html url> [seed] [outdir]
// (t_index.html: made by test_mkpage.sh). With outdir: zoomed frames of the first kill (e0000.png ...) for a preview.
const p=require('puppeteer-core'),fs=require('fs');const URL=process.argv[2]||'http://localhost:8818/t_index.html',SEED=Number(process.argv[3]||1),OUT=process.argv[4]||'';
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const pg=await b.newPage();await pg.setViewport({width:1194,height:834});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));
const body=fs.readFileSync(__dirname+'/test_enemy_boom_page.js','utf8');
const pageRun=(mode,k0)=>pg.evaluate((body,seed,mode,k0)=>window.__E('(()=>{const seedN='+seed+',mode="'+mode+'",k0='+k0+';'+body+'})()'),body,SEED,mode,k0||0);
const r=await pageRun('test');
let fail=0;const ok=(c,m)=>{console.log((c?'ok  ':'FAIL')+' '+m);if(!c)fail++;};
console.log('kills (burst frames):',r.kills.join(' '),' hit sounds at:',r.hitF.join(' '));
ok(r.kills.length>=3,'real kills seen: '+r.kills.length);
ok(r.blobCells>0&&r.blobSeen===0,'the game wrote its red blob in '+r.blobCells+' cell-frames; red blob pixels on screen: '+r.blobSeen);
ok(r.outside===0,'every burst point within EEX_SIZE/2 of its enemy (farthest: '+r.boomMax.toFixed(1)+' game px of '+r.size/2+'; the maze is 226 wide)');
ok(Math.abs(r.size-0.10*227.5)<0.2&&r.boomMax>=r.size/2-1.5,'v99: the burst is 10% of the board across: '+r.size.toFixed(1)+' px ('+(100*r.size/227.5).toFixed(1)+'% of 227.5), its points '+r.boomMax.toFixed(1)+' px out from the centre at the widest');
ok(r.boardDiff===0,'drawing the bursts changes nothing in the game picture ('+r.boardDiff+' pixels)');
ok(r.pairs.every(n=>n===1),'exactly one hit sound per kill, on the burst frame or up to 2 frames before ('+r.pairs.join(',')+')');
ok(r.hitF.length===r.kills.length,'no extra hit sounds ('+r.hitF.length+' sounds, '+r.kills.length+' kills)');
if(OUT){fs.mkdirSync(OUT,{recursive:true});
  const k0=r.kills[0];await pg.evaluate(()=>{location.reload();});await new Promise(r=>setTimeout(r,3000));
  await pageRun('seek',k0);
  let [cx,cy]=r.k0xy;
  for(let i=0;i<72;i++){const sh=await pg.evaluate(()=>window.__E("(()=>{const k=window.__k++;Object.assign(m.inp,{fire:(k%20)<2?1:0,left:(k%400)<200?1:0,right:(k%400)>=200?1:0});step();if(m.ram[0xc1]<2)m.ram[0xc1]=3;"+
      "m.extra=ghosts.map(g=>[g.code,g.x,g.y,g.col,g.art]);m.hiEnemies=enemiesReady();m.hiCar=carReady();m.hiSpec=specReady();m.render(buf);frameHideRom(buf);ctx.putImageData(id,-8,0);drawFx();drawEnemyBooms();drawBlink();drawBoom();"+
      "let s=-1;for(let j=0;j<EEX_POOL;j++)if(eexF[j]>=0&&(s<0||eexF[j]<eexF[s]))s=j;return {f:frameNo,s,x:s>=0?eexX[s]:null,y:s>=0?eexY[s]:null};})()"));
    const X=Math.round(cx),Y=Math.round(cy);
    const shot=await pg.evaluate((X,Y)=>{const a=document.getElementById('c'),f=document.getElementById('fx'),S=f.width/240,c=document.createElement('canvas');c.width=c.height=480;const g=c.getContext('2d');g.imageSmoothingEnabled=false;
      const R=32;g.drawImage(a,X-R,Y-R,2*R,2*R,0,0,480,480);g.drawImage(f,(X-R)*S,(Y-R)*S,2*R*S,2*R*S,0,0,480,480);g.fillStyle='#fff';g.font='14px monospace';return c.toDataURL('image/png');},X,Y);
    fs.writeFileSync(OUT+'/e'+String(i).padStart(4,'0')+'.png',Buffer.from(shot.split(',')[1],'base64'));}
  console.log('preview frames written to',OUT,'centre',cx,cy);}
if(errs.length){console.log('page errors',errs);fail++;}
console.log(fail?'FAILED':'all passed');await b.close();process.exit(fail?1:0);})();
