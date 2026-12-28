(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const field=$('field'), STEP=1000/60;
  const controls=[...document.querySelectorAll('[data-bit]')];
  const keys=new Map(), touches=new Map();
  let s=Orbit.create(), mode='ready', source='live', track=[], lastRun=null;
  let fx=[], held=0, queued=0, last=null, bank=0, debt=0, nextWave=-100, anim=0;
  let enabled=true, ctx, lastHUD='', lastBank=0;
  function stars() {
    const cvs=$('stars'),c=cvs.getContext('2d');
    const w=cvs.width=innerWidth,h=cvs.height=innerHeight;
    let n=133;
    const rnd=()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
    for(let i=0;i<w*h/2600;i++){
      const x=Math.floor(w*rnd()),y=Math.floor(h*rnd());
      const r=rnd()>.85?2:1;
      c.fillStyle=['#7a94db','#c6e4ff','#577bbc','#91abf3'][i%4];
      c.globalAlpha=.17+rnd()*.56;
      if(i%37===0){c.fillRect(x-2,y,5,1); c.fillRect(x,y-2,1,5);}
      else c.fillRect(x,y,r,r);
    }
  }
  stars();addEventListener('resize',stars);
  Letters.word($('brand'),'ORBIT','#e1f1ff');Letters.logo($('logo'));
  const shieldIcon='<svg viewBox="0 0 18 19" aria-hidden="true" shape-rendering="crispEdges"><path fill="#80ffe6" d="M7 0h4v1h4v1h3v9h-2v3h-2v2h-2v1h-2v2H8v-2H6v-1H4v-2H2v-3H0V2h3V1h4z"/><path fill="#107a8d" d="M7 2h4v1h4v7h-1v3h-2v1h-2v2H8v-2H6v-1H4v-3H3V3h4z"/><path fill="#37e1bd" d="M7 3h2v11H8v-1H6v-2H5V9H4V4h3z"/><path fill="#d8fff9" d="M2 3h5v1H4v4H2z"/></svg>';
  $('shields').innerHTML=shieldIcon.repeat(3);
  function hud() {
    const key=[s.score,s.shield,s.wave].join('/');
    if(lastHUD===key)return;
    lastHUD=key;
    Letters.word($('points'),String(s.score).padStart(6,'0'),'#ffca56','#be9051');
    $('points').setAttribute('aria-label',s.score+' 分');
    $('number').textContent='0'+s.wave;
    [...$('shields').children].forEach((el,i)=>el.classList.toggle('gone',i>=s.shield));
    $('shields').setAttribute('aria-label',s.shield+' 点护盾');
    [...$('track').children].forEach((el,i)=>el.classList.toggle('on',i<s.wave));
  }
  // Short, locally synthesized effects only. Silence is always safe.
  function unlock() {
    if(!enabled||!window.AudioContext)return;
    try{ctx??=new AudioContext(); if(ctx.state==='suspended')ctx.resume().catch(()=>{});}catch{}
  }
  function sound(type){
    if(!enabled||!ctx||ctx.state!=='running')return;
    const soundMap={fire:[720,186,.065,.024],hit:[390,1040,.1,.069],leak:[166,40,.36,.09],
      won:[300,1130,.64,.075],lost:[143,37,.6,.073],wave:[330,610,.26,.052]};
    const spec=soundMap[type]; if(!spec)return;
    const [start,end,duration,vol]=spec;
    const tone=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
    tone.type=(type==='lost'||type==='leak')?'sawtooth':'triangle';
    tone.frequency.setValueAtTime(start,t);tone.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    tone.connect(gain);gain.connect(ctx.destination);tone.start(t);tone.stop(t+duration+.01);
  }
  function label(text) {
    $('demo').querySelector('span').textContent=$('mobileDemo').textContent=text;
  }
  function setScreen(value,reason) {
    mode=document.body.dataset.screen=value;
    const paused=value==='paused', live=value==='playing', ready=value==='ready';
    $('pause').disabled=!live&&!paused;
    $('pause').setAttribute('aria-label',paused?'继续':'暂停');
    $('pause').querySelector('span').textContent=paused?'继续':'暂停';
    $('go').querySelector('span').textContent=ready?'开始值班':paused?'继续值班':'再来一局';
    const touch=matchMedia('(pointer:coarse),(max-width:760px)').matches;
    $('hint').textContent=touch?(paused?'点按继续，时间从暂停处恢复':'左右移动 · 按住发射连射')
      :(ready?'或按空格键开始':paused?'按 P 继续':'按空格键再来一局');
    if(paused){
      $('signal').textContent='Ⅱ  PAUSED';$('message').textContent='值班暂停';
      $('detail').textContent=reason||'时间已冻结，准备好再继续';
    } else if(!live&&!ready){
      $('signal').textContent=value==='won'?'SHIFT COMPLETE':'SIGNAL LOST';
      $('message').textContent=value==='won'?'值班完成':'护盾耗尽';
      $('detail').textContent='回收 '+s.hits+' 枚  ·  得分 '+s.score+'  ·  第 '+s.wave+' 波';
    }
    const watching=source!=='live'&&(live||paused);
    $('demoTag').hidden=!watching;
    $('demoTag').textContent=source==='demo'?'▶ 演示中':'▶ 本局回放';
    label(watching?'退出回放':lastRun&&!ready&&!live&&!paused?'回放本局':'观看演示');
    for(const id of ['demo','mobileDemo'])$(id).disabled=(live||paused)&&!watching;
    for(const el of controls)el.disabled=watching;
    hud();
  }
  function updateInput(){
    held=0;
    for(const m of [keys,touches])for(const b of m.values())held|=b;
    for(const el of controls)el.classList.toggle('pressed',Boolean(held&+el.dataset.bit));
  }
  function clear(){
    last=null;debt=0;queued=0;keys.clear();touches.clear();updateInput();bank=0;
  }
  function reset(kind='live'){
    unlock();clear();s=Orbit.create();source=kind;track=[];fx=[];nextWave=-100;lastBank=0;
    setScreen('playing');render();
  }
  function toggle(reason){
    if(mode==='playing'){
      clear();Orbit.pause(s);setScreen('paused',reason);
      $('waveNotice').hidden=true;
    }else if(mode==='paused'){
      clear();unlock();Orbit.resume(s);setScreen('playing');
    }
  }
  function blur(){
    if(mode==='playing')toggle('窗口已切走，请手动继续');
    else clear();
  }
  function go(){ if(mode==='paused')toggle();else if(mode!=='playing')reset(); }
  function watch(){
    if(mode==='playing'||mode==='paused'){
      if(source!=='live'){clear();source='live';s=Orbit.create();fx=[];nextWave=-100;setScreen('ready');render();}
      return;
    }
    reset(lastRun&&mode!=='ready'?'replay':'demo');
  }
  $('sound').onclick=()=>{
    enabled=!enabled;$('sound').setAttribute('aria-pressed',enabled);
    if(!enabled){if(ctx){ctx.close().catch(()=>{});ctx=null;}}
    else unlock();
  };
  $('restart').onclick=()=>reset();$('pause').onclick=()=>toggle();$('go').onclick=go;
  $('mobileDemo').onclick=$('demo').onclick=watch;
  const mapping={ArrowLeft:1,KeyA:1,ArrowRight:2,KeyD:2,Space:4};
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const bit=mapping[e.code];
    if(!bit&&!['KeyP','Escape','KeyR','Enter'].includes(e.code))return;
    if(e.code==='Enter'&&document.activeElement.tagName==='BUTTON')return;
    e.preventDefault();if(e.repeat)return;
    if(e.code==='KeyP'||e.code==='Escape'){toggle();return;}
    if(e.code==='KeyR'){reset();return;}
    if(e.code==='Enter'){go();return;}
    if(bit===4&&mode!=='playing'&&mode!=='paused')go();
    if(mode!=='playing'||source!=='live')return;
    keys.set(e.code,bit);queued|=bit;updateInput();
  });
  addEventListener('keyup',e=>{ keys.delete(e.code);updateInput(); });
  for(const el of controls){
    el.onpointerdown=e=>{
      if(e.button!==0||(source!=='live'&&mode==='playing')||mode==='paused')return;
      e.preventDefault();
      const bit=Number(el.dataset.bit);if(bit===4&&mode!=='playing')go();
      if(mode!=='playing')return;
      el.setPointerCapture(e.pointerId);touches.set(e.pointerId,bit);queued|=bit;updateInput();
    };
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{touches.delete(e.pointerId);updateInput();};
    el.oncontextmenu=e=>e.preventDefault();
  }
  addEventListener('blur',blur);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)blur();});
  addEventListener('pagehide',blur);
  function advance(){
    let mask=source==='demo'?OrbitTape.mask(s.frame):source==='replay'?lastRun[s.frame]:held|queued;
    queued=0;
    if(source==='live')track.push(mask);
    const before=s.x;
    Orbit.step(s,mask);
    bank=Math.sign(s.x-before);lastBank=bank;
    fx=fx.filter(e=>s.frame-e.frame<40);
    for(const e of s.events){
      fx.push({...e,frame:s.frame});
      if(e.type==='wave')nextWave=s.frame;
      sound(e.type);
    }
    if(s.phase!=='playing'){
      if(source==='live')lastRun=track.slice();
      clear();setScreen(s.phase);
    }
  }
  function render(){
    const intro=mode==='ready';
    OrbitArt.draw(field,intro?{...s,frame:anim}:s,fx,{title:intro,bank:mode==='paused'?lastBank:bank});
    $('waveNotice').hidden=!(mode==='playing'&&s.frame-nextWave<90);
    if(!$('waveNotice').hidden)$('waveNotice').textContent='— 第 0'+s.wave+' 波 —';
    hud();
  }
  function loop(now) {
    if(mode==='ready'){anim=Math.floor(now/STEP);render();}
    else if(mode==='playing'){
      // Drop excess time after a long stall, never simulate more than 6 steps at once.
      debt+=last===null?0:Math.min(100,Math.max(0,now-last));last=now;
      let changed=false;
      while(mode==='playing'&&debt+1e-8>=STEP){debt-=STEP;advance();changed=true;}
      if(changed)render();
    }
    requestAnimationFrame(loop);
  }
  // Read-only diagnostics used by the external offline browser checks.
  window.OrbitConsole=Object.freeze({snapshot:()=>structuredClone({mode,source,state:s,held,queued,steps:track.length})});
  setScreen('ready');render();requestAnimationFrame(loop);
})();
