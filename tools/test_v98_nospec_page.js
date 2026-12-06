// page side of test_v98_nospec.js (runs inside t_index.html via window.__E). Given by the runner: seedN, FRAMES.
// Plays a long real game in lockstep (page paused) through attract mode, Spectar hatchings, Spectar kills, car deaths, game overs,
// attract again and new waves. Every sound write the real ROM makes is fed, at the same moment, to TWO extra copies of the page's audio
// engine (TargAudio), X and Y, each with its own identical random-number stream and the page's own mask flags (hold / quiet / silence)
// copied in every frame:
//   X gets the ROM's writes exactly as they are,   Y gets them with ROM bit 4 (/SPEC, the Spectar-out alert line) forced high,
//   so for Y the ROM never signals the alert at all.
// If the engine has any sound at all for that line, X and Y differ. The runner needs X and Y to be sample-for-sample identical.
paused=true;
const rate=window.__rate||44100;
const mkRng=seed=>{let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};};
const mk=seed=>{const a=new TargAudio();a.create();a.rt=()=>false;return {a,h:window.__h,r:mkRng(seed),hash:2166136261>>>0,n:0,sq:0,peak:0};};
const X=mk(77),Y=mk(77);
const sinkOf=Z=>{const L=new Float32Array(2048),R=new Float32Array(2048);Z.h({outputBuffer:{getChannelData:i=>i?R:L}});return [L,R];};
const eat=(Z,a)=>{const u=new Uint32Array(a.buffer);for(let i=0;i<a.length;i++){Z.hash=Math.imul(Z.hash^u[i],16777619)>>>0;const v=a[i];Z.sq+=v*v;if(Math.abs(v)>Z.peak)Z.peak=Math.abs(v);}Z.n+=a.length;};
let diffMax=0,diffBlocks=0,blocks=0;
const strip=ev=>ev.map(e=>[e[0],e[1],(e[1]&1)?e[2]:(e[2]|0x10)]);
const af=au.frame.bind(au),mainH=window.__hMain=null;
au.frame=(ev,cyc)=>{af(ev,cyc);
  const old=Math.random,P=[];
  for(const Z of [X,Y]){Z.a.hold=au.hold;Z.a.quiet=au.quiet;Z.a.silence=au.silence;
    Math.random=Z.r;try{Z.a.frame(Z===Y?strip(ev):ev,cyc);}finally{Math.random=old;}}
  while(X.a.lat()*rate>=2048+64&&Y.a.lat()*rate>=2048+64){
    const bx=sinkOf(X),by=sinkOf(Y);blocks++;let d=0;
    for(let c=0;c<2;c++)for(let i=0;i<2048;i++){const e=Math.abs(bx[c][i]-by[c][i]);if(e>d)d=e;}
    if(d>0)diffBlocks++;if(d>diffMax)diffMax=d;eat(X,bx[0]);eat(X,bx[1]);eat(Y,by[0]);eat(Y,by[1]);}
};
const run=(n,i={})=>{for(let k=0;k<n;k++){Object.assign(m.inp,i);step();}};
const park=()=>{let best=null,bd=-1;const T=[];for(let i=0;i<1024;i++){const v=m.vram[i];if(v<0x20||(v>=0xc0&&v<0xe0))T.push([i>>5,i&31]);}
  for(let r=3;r<=30;r+=3)for(let cc=2;cc<=29;cc+=3){let d=99;for(const [a,c] of T)d=Math.min(d,Math.abs(a-r)+Math.abs(c-cc));if(d>bd){bd=d;best=[r,cc];}}
  m.ram[0x1d]=(30-best[0])*8;m.ram[0x1c]=(29-best[1])*8;m.ram[0x20]=10;m.ram[0xb7]=0;};
const aim=()=>{const a=(m.ram[0x9b]|m.ram[0x9c]<<8)-0x4000,row=a>>5,col=a&31,dir=m.ram[0x97]&0x18;
  if(!((dir===0x10||dir===0x18)&&row%3===0&&row>=3&&row<=30))return false;let cc=col+9<=29?col+9:col-9;if(cc<2||cc>29)return false;
  m.ram[0x1d]=(30-row)*8;m.ram[0x1c]=(29-cc)*8;if(cc>col){m.ram[0x1e]=1;m.ram[0x1a]=(m.ram[0x1a]&0xf0)|3;}else{m.ram[0x1e]=0xfe;m.ram[0x1a]=(m.ram[0x1a]&0xf0)|2;}
  m.ram[0x1f]=0;m.ram[0x20]=10;m.ram[0xb7]=0;return true;};
let sawOut=0,kills=0,deaths=0,overs=0,attractFrames=0,waves=0,lastNp=m.ram[0xc3],holds=0,sils=0,pH=false,pS=false;
const note=()=>{if(au.hold&&!pH)holds++;pH=au.hold;if(au.silence&&!pS)sils++;pS=au.silence;};
run(200+seedN*37);for(let k=0;k<2500;k++){run(1);attractFrames++;}         // the attract mode, before any coin
started=true;const coin=()=>{run(5,{coin:1});run(30,{coin:0});run(5,{start1:1});run(1,{start1:0});};coin();
let outAt=-1,fireT=0,pf=m.ram[0x3e],overAt=-1,pc=m.ram[0xc1],pa8=m.ram[0xa8];
for(let k=0;k<FRAMES;k++){
  const safe=(k%3000)<2000;
  if(!frozen&&alive()){const out=m.ram[0x3e]&0x20;
    if(out&&outAt>=0&&frameNo-outAt>120+(seedN*53+k)%900&&fireT<=0){if(aim())fireT=3;}
    else if(safe&&k%3===0&&fireT<=0)park();}
  const dir=['up','down','left','right'][Math.floor(k/25+seedN)%4];const inp={fire:fireT>0?1:(k%17===0?1:0)};if(!safe)inp[dir]=1;
  run(1,inp);note();if(fireT>0)fireT--;
  const f=m.ram[0x3e];if((f&0x20)&&!(pf&0x20)){outAt=frameNo;sawOut++;}pf=f;
  if(((m.ram[0xa8]-pa8)&255)===1)kills++;pa8=m.ram[0xa8];
  if(m.ram[0xc1]<pc)deaths++;pc=m.ram[0xc1];
  if(m.ram[0xc3]!==lastNp){waves++;lastNp=m.ram[0xc3];}
  if(!boardUp()&&m.ram[0xc1]===0){if(overAt<0){overAt=k;overs++;}if(k-overAt>1500){coin();overAt=-1;}}
}
return {x:{hash:X.hash,n:X.n,rms:Math.sqrt(X.sq/Math.max(1,X.n)),peak:X.peak,specSeen:X.a.specSeen},y:{hash:Y.hash,n:Y.n,specSeen:Y.a.specSeen},diffMax,diffBlocks,blocks,sawOut,kills,deaths,overs,attractFrames,waves,holds,sils,rate,frames:frameNo};
