// v100 test (headless Chrome, the page's own code): the fuchsia border is back to exactly v89-v99's geometry (the overnight edit moved T to 20, R to 180,
// W to 2.0 and RI to 4.0 and the four sides no longer met). Checks the constants, that the frame is a closed rounded square whose four sides meet,
// and (when the v99 page is given) that the frame canvas is pixel-for-pixel identical to v99's at FXS 3, 4, 5 and 6.
// Usage: node tools/test_v100_border.js <t_index.html url> [v99 t_index.html url] [out dir for PNGs of both, optional]
const p=require('puppeteer-core');const [,,URL,V99,OUT]=process.argv;
if(!URL){console.error('usage: node tools/test_v100_border.js <t_index.html url> [v99 url] [out dir]');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
const grab=async(b,url)=>{const pg=await b.newPage();await pg.setViewport({width:900,height:1000});const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url);await new Promise(r=>setTimeout(r,3000));
  const R=await pg.evaluate(()=>window.__E(`(()=>{paused=true;const o={frame:JSON.stringify(FRAME),border:JSON.stringify(BORDER),imgs:{},meta:{}};const save=FXS;
    for(const f of [3,4,5,6]){FXS=f;fxc.width=240*f;fxc.height=256*f;frameBuild();o.imgs[f]=frameC.toDataURL();
      const g=frameG.getImageData(0,0,frameC.width,frameC.height),W=frameC.width;let x0=1e9,x1=-1,y0=1e9,y1=-1;
      for(let y=0;y<g.height;y++)for(let x=0;x<W;x++)if(g.data[(y*W+x)*4+3]>128){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
      // each side's straight run: the middle of the top edge row and the left edge column are lit, and the box is symmetric about the maze's centre
      const lit=(x,y)=>g.data[(Math.round(y)*W+Math.round(x))*4+3]>128;
      o.meta[f]={box:[x0/f,y0/f,(x1+1)/f,(y1+1)/f],top:lit(120*f,BORDER.T*f),bottom:lit(120*f,BORDER.B*f),left:lit(BORDER.L*f,136*f),right:lit(BORDER.R*f,136*f)};}
    FXS=save;fxc.width=240*FXS;fxc.height=256*FXS;return o;})()`));
  return {R,errs};};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const A=await grab(b,URL);const F=JSON.parse(A.R.frame),B=JSON.parse(A.R.border);
ok(F.L===7&&F.T===23&&F.R===233&&F.B===249&&F.W===1.5&&F.RI===3&&F.RGB.join()==='213,46,225',`FRAME = L ${F.L} T ${F.T} R ${F.R} B ${F.B} stroke ${F.W} inner radius ${F.RI}, #D52EE1 (v99; the edit had T 20, R 180, W 2.0, RI 4.0)`);
ok(F.R-F.L===226&&F.B-F.T===226,`a 226 x 226 px square (${F.R-F.L} x ${F.B-F.T}): all four sides meet`);
for(const f of [3,4,5,6]){const m=A.R.meta[f];ok(m.top&&m.bottom&&m.left&&m.right,`FXS ${f}: all four sides are drawn, box ${m.box.map(v=>v.toFixed(2)).join(', ')} game px`);
  ok(Math.abs(m.box[0]-(F.L-F.W))<1/f+1e-6&&Math.abs(m.box[2]-(F.R+F.W))<1/f+1e-6&&Math.abs(m.box[1]-(F.T-F.W))<1/f+1e-6&&Math.abs(m.box[3]-(F.B+F.W))<1/f+1e-6,`FXS ${f}: the painted box is the stroke's outer edge (inner edge - one stroke width) to within a pixel (no side shifted along its own axis)`);}
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
ok(/for\(let x=7;x<=232;x\+\+\)for\(const y of \[23,248\]\)/.test(src),'frameHideRom still hides the ROM\'s cyan line at x 7..232, y 23 / 248 (it belongs with FRAME)');
ok(/x>242\|\|y<-2\|\|y>258/.test(src),'the blood spray is clipped at the board\'s right edge 242 as in v99 (the edit had 220)');
if(V99){const V=await grab(b,V99);
  ok(A.R.frame===V.R.frame&&A.R.border===V.R.border,'FRAME and BORDER are identical to v99\'s');
  for(const f of [3,4,5,6])ok(A.R.imgs[f]===V.R.imgs[f],`FXS ${f}: the frame canvas is pixel-for-pixel identical to v99's`);}
ok(A.errs.length===0,'no page errors '+A.errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
