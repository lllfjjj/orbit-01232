/* All sprites are plotted on an integer grid. The canvas bitmap is 2x logical size. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  function box(c,x,y,w,h,color) {
    c.fillStyle=color; c.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function glow(c,x,y,r,rgb,alpha) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+alpha+')'); g.addColorStop(1,'rgba('+rgb+',0)');
    c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
  }
  function tile(w,h) {
    const t=document.createElement('canvas'); t.width=w; t.height=h; return t;
  }
  const hull=[
    '..............nnn..............',
    '..............nwn..............',
    '.............nswwn.............',
    '.............nwwwn.............',
    '............nwyyown............',
    '............nyyyyon............',
    '.......n....nywwson....n.......',
    '......nwn..nwwwwsssn..nwn......',
    '......nsn..nwdnnndsn..nsn......',
    '......nsn.nwdntttnbsn.nsn......',
    '.....nyyonnsntwtttnbnnoyyn.....',
    '.....nyyonwnnttcccnnwnoyyn.....',
    '....nwwywnwsncccbbndsnwyssn....',
    '...nwwwwsnswdnbbbndwdnswwssn...',
    '..nwwwwsnnswwdnnndwsdnnswsssn..',
    '.nsyywssbbnswwyyowsdnbbdssyoon.',
    '.nsyysddnbdnswyooddnbdnnddyoor.',
    'nssddnnn.yonssysodsnoy.nnnnddsn',
    'nddnn...nwwnnddddnnnwwn...nnndn',
    'nnn.....nddn.nnnnn.nddn.....nnn',
    '........nnnn.......nnnn........'
  ];
  const colors={n:'#090e27',w:'#fff9df',s:'#b4d9ee',d:'#56789e',b:'#24447b',
    t:'#8ffff9',c:'#0fcceb',y:'#ffcb4b',o:'#f97828',r:'#ba3925'};
  const ship=tile(31,21), hullCtx=ship.getContext('2d');
  hull.forEach((row,y)=>[...row].forEach((code,x)=>{
    if(colors[code]) box(hullCtx,x,y,1,1,colors[code]);
  }));
  function craft(c,x,y,t,bank=0,boost=false) {
    c.save(); c.translate(Math.round(x),Math.round(y));
    glow(c,0,13,38,'45,227,255',.16);
    c.rotate(bank*.085);
    // Roll into movement while keeping the wing tips inside the viewing area.
    c.scale(Math.min(1,(Math.min(x,480-x)-1)/32),1);
    for(const dx of [-13,13]){
      const n=(t%7+dx+42)%7;
      glow(c,dx,22,15,'74,247,255',.46);
      box(c,dx-3,16,7,9+n/2,'#0b8ad8'); box(c,dx-2,19,5,7+n,'#17dcfa');
      box(c,dx-1,25,2,n+5,'#6bfafa'); box(c,dx-2,16,5,7,'#f1fffd');
    }
    c.drawImage(ship,-31,-22,62,42);
    if(boost) {
      glow(c,0,-22,21,'78,245,255',.8);
      box(c,-7,-24,14,2,'#99ffff'); box(c,-2,-29,4,9,'#fff');
    }
    c.restore();
  }
  // Each ore fragment has a seeded, irregular silhouette and a bevelled sunlit rim.
  const rocks=[];
  function makeRock(seed) {
    let n=seed*337+3129;
    const rand=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
    const size=27, t=tile(size,size), c=t.getContext('2d');
    const mask=[],height=[];
    const teeth=Array.from({length:12},()=>10+rand()*2.5);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
      const dx=x-13,dy=y-13,a=(Math.atan2(dy,dx)/TAU+.5)*12,i=Math.floor(a);
      const r=teeth[i%12]*(1-(a-i))+teeth[(i+1)%12]*(a-i);
      const d=r-Math.hypot(dx,dy);
      mask.push(d>=0);height.push(d);
    }
    const pits=[[-4,-3,3.1],[5,3,3.7],[-4,6,1.9],[4,-6,1.7]]
      .map(([x,y,r])=>[x+Math.floor(4*rand())-2,y+Math.floor(4*rand())-2,r* (.75+.45*rand())]);
    const palette=['#301e41','#59283c','#954037','#bc5733','#e98946','#ffba62','#fff4b4'];
    const adj=[1,-1,size,-size];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
      const idx=y*size+x;
      if(!mask[idx]){
        if(adj.some(d=>mask[idx+d]))box(c,x,y,1,1,'#20142b');
        continue;
      }
      const dx=x-13,dy=y-13,h=height[idx];
      let u=3.45-(dx*.105+dy*.145)+rand()*.72;
      if(dx+dy>5||dx>6||dy>7)u-=1.3;
      if(dx-2*dy<-8)u-=.7;
      for(const [a,b,r] of pits) {
        const dist=Math.hypot(dx-a,dy-b);
        if(dist<r+1.1)u=dy-b+dx-a>0?1:5;
        if(dist<r)u=dx-a+dy-b>0?2:1;
        if(dist<r*.57)u=0;
      }
      if(h<1.25)u=(dx+dy<-3)?6:4;
      else if(h<2.1 && dx+dy<0)u=5;
      box(c,x,y,1,1,palette[Math.max(0,Math.min(6,Math.floor(u)))]);
    }
    return t;
  }
  for(let i=0;i<8;i++) rocks.push(makeRock(i));
  function ore(c,x,y,r,index,t,danger=false) {
    const k=(Number(index)||0)%8;
    c.save(); c.translate(Math.round(x),Math.round(y));
    glow(c,0,0,r*1.9,danger?'255,55,37':'255,102,30',danger?.44:.24);
    for(let i=-2;i<=2;i++) {
      const d=(i*31+Math.floor(t/3)+k*11+99)%18;
      box(c,i*r*.34,-r*.55-d*(r/15),2,3,i%2?'#ffb350ad':'#ff6c3f77');
    }
    c.save(); c.rotate(.13*Math.round( (Math.sin(t*.012+k*7)*.44+k*.08)/.13 ));
    const d=Math.round(r*1.17); c.drawImage(rocks[k],-d,-d,2*d,2*d); c.restore();
    if(danger && t%24<17) {
      box(c,-2,-r-15,4,7,'#ff745c');box(c,-2,-r-6,4,3,'#fff0dd');
      for(let i of [-1,1]) box(c,i*(r+3)-1,-3,2,9,'#ff6773');
    }
    c.restore();
  }
  function shot(c,b) {
    const x=Math.round(b.x),y=Math.round(b.y);
    glow(c,x,y+6,14,'22,255,245',.44);
    box(c,x-1,y+9,2,10,'#0defee88');box(c,x-2,y+2,4,11,'#05ddea');
    box(c,x-1,y,2,10,'#fff');box(c,x-3,y+2,6,2,'#a8fff1');
  }
  // Painted once at native grid resolution.
  const dock=tile(480,34), dc=dock.getContext('2d');
  for(let i=0;i<12;i++){
    const x=i*40, h=(i===0||i===11)?3:((i%4===1||i%4===2)?10:15);
    box(dc,x,h,40,35,'#141b36');box(dc,x+1,h+1,38,19,'#354871');box(dc,x+1,h+1,38,2,'#698fb2');
    box(dc,x+4,h+5,32,13,'#1d2d51');box(dc,x+6,h+7,28,9,'#0a132d');
    for(let j=0;j<5;j++)box(dc,x+8+j*5,h+9,3,3,(j+i)%3?'#5a7e9b':'#ffba52');
    for(let j=0;j<3;j++)box(dc,x+9+j*9,h+21,6,2,'#496084');
    if(i%2===0) {
      box(dc,x+35,6,10,27,'#0b1431');box(dc,x+36,6,8,11,'#6680a4');box(dc,x+38,7,4,11,'#2e416a');
      box(dc,x+37,6,6,2,'#7afbff');
    }
  }
  function base(c,t,shield) {
    c.drawImage(dock,0,486); const color=shield>1?'#58fff0':shield?'#ff8261':'#753456';
    const g=c.createLinearGradient(0,475,0,504);
    g.addColorStop(0,'#00000000');g.addColorStop(.36,color+'54');g.addColorStop(1,'#1860bc00');
    box(c,0,475,480,30,g);box(c,0,486,480,1,color);
    for(let x=-30;x<492;x+=24){
      box(c,x+Math.floor(t/4)%24,484,14,1,color+'99');
    }
  }
  function flare(c,x,y,len,col) {
    box(c,x-1,y-len,2,len*2,col);box(c,x-len,y-1,len*2,2,col);
    box(c,x-2,y-2,4,4,'#ffffef');
  }
  function effect(c,e,t) {
    if(t<0||t>40)return;
    const x=e.x,y=e.y;
    if(e.type==='hit'){
      c.save();c.globalAlpha=Math.min(1,(40-t)/16);
      if(t<13)glow(c,x,y,37,'255,177,63',.65*(1-t/13));
      if(t<9)flare(c,x,y,16-t,'#fff8be');
      for(let j=0;j<13;j++){
        const a=j*2.4, rad=(2+(j%4)*.67)*Math.sqrt(t+1)*2.45;
        const size=Math.max(1,Math.round(5-t*.14));
        box(c,x+Math.cos(a)*rad,y+Math.sin(a)*rad+t*.23,size,size,['#ff7c34','#fff9b9','#ffcc58','#71ffe6'][j%4]);
      }
      if(t>=2) {
        c.textAlign='center';c.font='bold 14px Consolas, monospace';c.lineWidth=3;c.strokeStyle='#111730';
        const ty=Math.max(19,y-12-t*.63);
        c.strokeText('+100',x,ty);c.fillStyle='#fff6a6';c.fillText('+100',x,ty);
      }
      c.restore();
    }else if(e.type==='leak'){
      c.save();c.globalAlpha=Math.min(1,(40-t)/15);
      glow(c,x,483,84,'255,56,80',.86);
      box(c,0,484,480,4,'#ff5567');
      for(let j=0;j<12;j++){
        const d=j*5.1;
        box(c,x+Math.cos(d)*(t+4)*1.6,480-Math.abs(Math.sin(d))*(t+5)*1.6,3,5,'#ff7763');
      }
      const h=434-t*.65;
      for(let j=-6;j<=6;j+=2){
        box(c,x+j-2,h+j,4,4,'#ff5167');box(c,x-j-2,h+j,4,4,'#ff5167');
      }
      c.fillStyle='#fff';c.font='bold 16px monospace';c.textAlign='center';c.fillText('−1',x,h-13);
      c.restore();
    }
  }
  function draw(canvas,s,fx,options={}) {
    const c=canvas.getContext('2d'); c.save();c.setTransform(canvas.width/480,0,0,canvas.height/520,0,0);
    c.imageSmoothingEnabled=false;
    const t=s.frame;
    OrbitSky.paint(c,t,s.wave);
    base(c,t,s.shield);
    if(!options.title) {
      // A faint ranging line and the two aiming ticks aid lateral alignment.
      for(let y=415;y>25;y-=12)box(c,s.x,y,1,4,'#85feff40');
      box(c,s.x-8,415,5,1,'#92ffffb0');box(c,s.x+4,415,5,1,'#92ffffb0');
    }
    for(const b of s.shots) shot(c,b);
    for(const r of s.rocks) ore(c,r.x,r.y,r.r,r.id,t,r.y>=370);
    if(options.title) {
      ore(c,36,234+Math.cos(t/80)*6,18,1,t);
      ore(c,410,328+Math.sin(t/90)*7,17,3,t);
      ore(c,110,401+Math.sin(t/86)*6,11,7,t);
      ore(c,450,263+Math.cos(t/100)*6,9,5,t);
    }
    const effects=fx||s.events||[];
    craft(c,s.x,452+(options.title?Math.round(Math.sin(t*.06)*2):0),t,options.bank,
      effects.some(e=>e.type==='fire'&&t-(e.frame??t)<4));
    for(const e of effects)effect(c,e,t-(e.frame??t));
    c.restore();
  }
  window.OrbitArt={draw};
})();
