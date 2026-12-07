// v100 test (headless Chrome, the page's own code): the car's death-explosion dots are PLUSES, medium sized.
//  - each dot is 5 cells: a centre cell and one above, below, left and right (the corners are empty) - round-looking, not square;
//  - cell = max(1, round(EXP_PLUS_CELL x FXS)) overlay pixels; the plus is 3 cells across; checked at FXS 3, 4, 5, 6;
//  - size is between the v99 square (EXP_DOT 1.5) and the too-small overnight edit (1.0): reported as ink (lit pixels) against both;
//  - the opacity of overlapping pieces is not doubled (one path, one fill), and the drawing is one draw call for all dots;
//  - the physics the user kept (1500 points, drag 0.0125 s, life 2 s) are unchanged; the enemy burst's dots are still squares.
// Usage: node tools/test_v100_explosion.js <t_index.html url> [out dir for a close-up PNG, optional]
const p=require('puppeteer-core');const URL=process.argv[2],OUT=process.argv[3]||'';
if(!URL){console.error('usage: node tools/test_v100_explosion.js <t_index.html url> [out dir]');process.exit(2);}
let bad=0;const ok=(c,msg)=>{console.log(c?'ok  ':'FAIL',msg);if(!c){bad++;process.exitCode=1;}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:1000});const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(URL);await new Promise(r=>setTimeout(r,3000));
const R=await pg.evaluate(()=>window.__E(`(()=>{
  paused=true;const o={cell:EXP_PLUS_CELL,n:EXP_N,t0:EXP_T0,life:EXP_LIFE,eexDot:EEX_DOT,per:[]};
  const saveFXS=FXS;
  for(const f of [3,4,5,6]){FXS=f;fxc.width=240*f;fxc.height=256*f;
    boomStart(120,136);expDX.fill(0);expDY.fill(0);boom.f=6; // every dot on the centre: the union is exactly one plus
    fx.setTransform(1,0,0,1,0,0);fx.clearRect(0,0,fxc.width,fxc.height);drawBoom();
    const d=fx.getImageData(0,0,fxc.width,fxc.height).data,W=fxc.width;let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0,amax=0,amin=255;
    for(let y=0;y<fxc.height;y++)for(let x=0;x<W;x++){const a=d[(y*W+x)*4+3];if(a>0){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;amax=Math.max(amax,a);amin=Math.min(amin,a);}}
    const w=x1-x0+1,h=y1-y0+1,c=Math.max(1,Math.round(EXP_PLUS_CELL*f));
    // pattern check: corners of the bounding box empty, centre and the four arm-ends lit
    const A=(x,y)=>d[((y0+y)*W+(x0+x))*4+3]>0;
    const corners=!A(0,0)&&!A(w-1,0)&&!A(0,h-1)&&!A(w-1,h-1),arms=A(w>>1,0)&&A(w>>1,h-1)&&A(0,h>>1)&&A(w-1,h>>1)&&A(w>>1,h>>1);
    o.per.push({f,c,w,h,n,amin,amax,corners,arms,v99:Math.round(1.5*f)<2?2:Math.round(1.5*f),edit:Math.max(2,Math.round(1.0*f))});
    boom=null;}
  FXS=saveFXS;fxc.width=240*FXS;fxc.height=256*FXS;
  // one draw call: count fill() calls for a full draw
  boomStart(120,136);boom.f=30;let fills=0,rects=0;const of=fx.fill.bind(fx),orr=fx.rect.bind(fx),ofr=fx.fillRect.bind(fx);let frs=0;
  fx.fill=()=>{fills++;return of();};fx.rect=(...a)=>{rects++;return orr(...a);};fx.fillRect=(...a)=>{frs++;return ofr(...a);};
  fx.setTransform(1,0,0,1,0,0);drawBoom();fx.fill=of;fx.rect=orr;fx.fillRect=ofr;o.draw={fills,rects,frs};boom=null;
  o.src=drawBoom.toString().length;
  return o;})()`));
console.log('plus dots (overlay pixels):',R.per.map(q=>`FXS ${q.f}: cell ${q.c}, ${q.w}x${q.h} across, ${q.n} lit | v99 square ${q.v99}x${q.v99} = ${q.v99*q.v99} lit | edit square ${q.edit}x${q.edit} = ${q.edit*q.edit} lit`).join('\n   '));
ok(R.per.every(q=>q.w===3*q.c&&q.h===3*q.c),'every plus is exactly 3 cells wide and 3 cells high at FXS 3, 4, 5 and 6');
ok(R.per.every(q=>q.n===5*q.c*q.c),'each lights exactly 5 cells of c x c pixels (the centre and four arms): '+R.per.map(q=>q.n).join(' / ')+' pixels');
ok(R.per.every(q=>q.corners&&q.arms),'the four corners of the box are empty, the centre and all four arm ends are lit: a plus, not a square');
ok(R.per.every(q=>q.amin===q.amax),'one even opacity over the whole plus (no doubled-up centre): '+R.per.map(q=>q.amax).join('/'));
ok(R.per.every(q=>q.c>=1)&&R.per[0].c===2&&R.per[3].c===3,'cell size follows EXP_PLUS_CELL x FXS, rounded, at least 1: '+R.per.map(q=>q.c).join(' / '));
ok(R.per.every(q=>q.n>q.edit*q.edit-1||q.f<=4),'at FXS 5-6 (an iPad) a plus lights more pixels than the too-small edit: '+R.per.filter(q=>q.f>=5).map(q=>q.n+' vs '+q.edit*q.edit).join(' / '));
ok(R.per.every(q=>q.n<q.v99*q.v99),'...and fewer than the v99 square: '+R.per.map(q=>q.n+' vs '+q.v99*q.v99).join(' / '));
ok(R.draw.fills===1&&R.draw.frs===0,`all the dots are one path and one fill (fill calls ${R.draw.fills}, fillRect calls ${R.draw.frs}, ${R.draw.rects} rects)`);
ok(R.n===1500&&R.t0===0.0125&&R.life===2,`the user's physics kept: ${R.n} points, drag ${R.t0} s, life ${R.life} s`);
ok(R.eexDot===1.5&&R.cell===0.5,`enemy burst dots still ${R.eexDot} px squares; the car's plus cell is ${R.cell} px`);
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(bad?bad+' failed':'all passed');await b.close();})();
