/* Optional QA runner. No browser automation dependencies are needed by the game. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'), name=process.argv[2], live=process.argv.includes('--live');
assert(['chrome','msedge'].includes(name),'Use chrome or msedge');
const out=path.resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const file=p=>pathToFileURL(path.join(root,p)).href;
const problems=[], blocked=[];
const state=p=>p.evaluate(()=>window.OrbitConsole.snapshot());
const snap=async(p,id)=>{await p.screenshot({path:path.join(out,name+'-'+id+'.png'),fullPage:true});};
const tick=(p,n)=>p.evaluate(n=>window.feed(n),n);
const press=(p,id)=>p.locator('#'+id).click();
const go=p=>p.goto(file('game/index.html'));
async function surface(b,w,h,touch=false,control=false) {
  const ctx=await b.newContext({viewport:{width:w,height:h},offline:true,hasTouch:touch,isMobile:touch,deviceScaleFactor:1,acceptDownloads:true});
  const p=await ctx.newPage();
  p.on('pageerror',e=>problems.push(e.message));
  p.on('console',m=>{if(m.type()==='error')problems.push(m.text());});
  p.on('request',r=>{if(/^https?:/i.test(r.url()))blocked.push(r.resourceType());});
  p.setDefaultTimeout(9000);
  if(control) await p.addInitScript(()=>{
    // Drive only presentation timestamps. No replacement of logic, input or Canvas.
    const raw=requestAnimationFrame.bind(window); let next,time=0;
    window.requestAnimationFrame=cb=>{if(cb.name!=='loop')return raw(cb);next=cb;return -1;};
    window.feed=n=>{
      function paint(ms){time+=ms;const task=next;next=null;task(time);}
      if(n<0){paint(-n);return;}
      if(n===0)paint(0);
      while(n>0){const k=Math.min(6,n);paint(k*1000/60);n-=k;}
    };
  });
  await go(p); assert.equal(await p.evaluate(()=>navigator.onLine),false);
  assert.equal((await state(p)).mode,'ready');
  return p;
}
async function dimensions(p,w,h,touch){
  const report=await p.evaluate(()=>{
    const get=s=>document.querySelector(s).getBoundingClientRect().toJSON();
    const over=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
    const board=get('#field'),items=['.stats','.score','.wave','.shields','#touch','header','#demo','footer'].map(get);
    const [stats,a,b,c,t,header]=items;
    const visible=[...document.querySelectorAll('button')].map(el=>el.getBoundingClientRect()).filter(r=>r.width*r.height);
    return {w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,
      game:[board.x,board.y,board.width,board.height].map(Math.round),
      hudOverlap:over(a,b)||over(b,c)||over(a,c)||over(stats,board)||over(header,board),
      touchOverlap:over(board,t),touch:t.width>0,outside:visible.some(r=>r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1)};
  });
  assert(report.w<=w+1&&report.h<=h+1&&!report.outside&&!report.hudOverlap&&!report.touchOverlap&&report.touch===touch,JSON.stringify(report));
  console.log('PASS geometry',w+'x'+h,JSON.stringify(report));
}
async function realTime(b) {
  const p=await surface(b,1366,768);
  await press(p,'go');await p.keyboard.down('ArrowRight');await p.waitForTimeout(190);
  await p.keyboard.up('ArrowRight');const active=await state(p);
  assert(active.state.x>240&&active.state.frame>0);
  // Playwright normally keeps even background pages focused. Restore browser focus behavior.
  const cd=await p.context().newCDPSession(p);
  await cd.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  await p.evaluate(()=>window.addEventListener('blur',e=>{window.trustedBlur=e.isTrusted;},{once:true}));
  await p.keyboard.down('ArrowLeft');
  const tab=await p.context().newPage();await tab.bringToFront();await p.waitForTimeout(400);
  assert(await p.evaluate(()=>window.trustedBlur&&!document.hasFocus()),'Expected a trusted tab blur');
  assert.equal((await state(p)).held,0);
  const frozen=await state(p);assert.equal(frozen.mode,'paused');
  await tab.close();await p.bringToFront();await p.waitForTimeout(400);
  assert.deepEqual((await state(p)).state,frozen.state);
  await press(p,'go');await p.waitForTimeout(270);
  const next=await state(p);assert(next.state.frame>frozen.state.frame&&next.state.x===frozen.state.x);
  await p.keyboard.up('ArrowLeft');
  console.log('PASS native rAF keyboard, real tab switch (trusted blur), freeze and explicit resume');
  await p.reload();await press(p,'sound');await press(p,'demo');
  const started=Date.now(), waves=new Set(), report=[];
  let now;
  do {
    now=await state(p);
    if(!waves.has(now.state.wave)){waves.add(now.state.wave);report.push([now.state.frame,now.state.wave,now.state.score]);}
    if(now.mode==='playing')await p.waitForTimeout(200);
  } while(now.mode==='playing'&&Date.now()-started<150000);
  console.log('Realtime demo: wall ms',Date.now()-started,'sampled [frame,wave,score]',JSON.stringify(report));
  assert.deepEqual([...waves],[1,2,3]);
  assert.deepEqual([now.mode,now.state.frame,now.state.hits,now.state.score,now.state.shield],['won',4387,54,5400,3]);
  await snap(p,'win');console.log('PASS native rAF file:// complete demo: frame 4387, hits 54, score 5400, shield 3');
  await p.context().close();
}
async function desktop(b) {
  const p=await surface(b,1440,900,false,true);
  await dimensions(p,1440,900,false);await snap(p,'title');
  await press(p,'sound');assert.equal(await p.getAttribute('#sound','aria-pressed'),'false');
  await press(p,'sound');assert.equal(await p.getAttribute('#sound','aria-pressed'),'true');
  await p.keyboard.down('Space');await tick(p,0);await tick(p,30);
  const hit=await state(p);assert.equal(hit.state.score,100);assert.equal(hit.state.shots.length,3);
  await snap(p,'hit');await p.keyboard.up('Space');
  await p.keyboard.down('ArrowLeft');await tick(p,10);await p.keyboard.down('Space');await p.keyboard.press('p');
  const paused=await state(p);assert.equal(paused.mode,'paused');assert.equal(paused.held|paused.queued,0);
  await p.keyboard.up('Space');await p.keyboard.up('ArrowLeft');
  await p.keyboard.press('ArrowRight');await p.keyboard.press('Space');await tick(p,120);
  assert.deepEqual(await state(p),paused);await snap(p,'pause');
  await p.keyboard.press('p');await tick(p,-5000);assert.equal((await state(p)).state.frame,40);
  await tick(p,1);const resumed=await state(p);assert.equal(resumed.state.frame,41);assert.equal(resumed.state.x,paused.state.x);
  assert(!resumed.state.events.some(e=>e.type==='fire'));
  await tick(p,-5000);assert.equal((await state(p)).state.frame,47);
  console.log('PASS sound control, keyboard hit, pause 120 input steps, explicit resume +1, 5s stall capped at 6');
  await p.keyboard.down('ArrowRight');await tick(p,2);await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
  const cut=await state(p);assert.equal(cut.mode,'paused');assert.equal(cut.held|cut.queued,0);
  await p.keyboard.up('ArrowRight');await tick(p,180);assert.deepEqual(await state(p),cut);
  await press(p,'pause');await tick(p,0);await tick(p,1);assert.equal((await state(p)).state.x,cut.state.x);
  console.log('PASS dispatched blur during held direction, frozen 180 steps and no stale input');
  await p.keyboard.press('r');const initial=await state(p);
  assert.deepEqual([initial.state.frame,initial.state.score,initial.state.shield,initial.state.wave,initial.state.x],[0,0,3,1,240]);
  await tick(p,0);await tick(p,342);await snap(p,'leak');
  assert.equal((await state(p)).state.shield,2);
  await tick(p,97);assert.equal((await state(p)).state.shield,1);
  await tick(p,77);const dead=await state(p);
  assert.equal(dead.mode,'lost');assert.equal(dead.state.shield,0);await tick(p,120);assert.deepEqual(await state(p),dead);
  await snap(p,'lost');await press(p,'demo');await tick(p,0);await tick(p,516);
  assert.deepEqual((await state(p)).state,dead.state);
  await press(p,'restart');assert.deepEqual(await state(p),initial);
  console.log('PASS restart, leaks 3>2>1>0, lost/frozen, in-memory replay and full reset');
  await tick(p,0);await p.keyboard.down('Space');await tick(p,52);await p.keyboard.up('Space');
  await p.keyboard.down('ArrowLeft');await tick(p,17);await p.keyboard.up('ArrowLeft');await tick(p,140);
  const partial=await state(p);assert(partial.state.score>0);await tick(p,1100);
  const end=await state(p);assert.equal(end.mode,'lost');await press(p,'demo');await tick(p,0);await tick(p,209);
  assert.deepEqual((await state(p)).state,partial.state);await tick(p,1100);assert.deepEqual((await state(p)).state,end.state);
  console.log('PASS non-empty player replay, state identical at frame 209 and loss at',end.state.frame);
  await press(p,'demo');await press(p,'demo');
  assert.equal((await state(p)).mode,'ready');assert.equal(await p.textContent('#demo span'),'观看演示');
  await press(p,'go');await tick(p,0);await tick(p,275);await p.keyboard.down('Space');await tick(p,15);
  await p.keyboard.down('ArrowLeft');await tick(p,10);await snap(p,'action');
  await p.keyboard.up('ArrowLeft');await p.keyboard.up('Space');
  await p.reload();await press(p,'demo');await tick(p,0);await tick(p,1365);
  assert.equal((await state(p)).state.wave,2);await tick(p,1504);assert.equal((await state(p)).state.wave,3);
  await tick(p,639);await snap(p,'wave3');await tick(p,879);
  const win=(await state(p)).state;
  assert.deepEqual([win.frame,win.wave,win.shield,win.hits,win.score,win.phase],[4387,3,3,54,5400,'won']);
  console.log('PASS low refresh (100ms) demo wave switches 1365,2869 / won 4387,5400,3');
  await p.context().close();
}
async function touchTest(b,w,h,primary) {
  const p=await surface(b,w,h,true,true);
  await dimensions(p,w,h,true);
  if(primary)await snap(p,'touch-title');
  await p.tap('#go');await tick(p,0);
  const cd=await p.context().newCDPSession(p);
  const points=await p.evaluate(()=>[...document.querySelectorAll('[data-bit]')].map((el,i)=>{
    const r=el.getBoundingClientRect();return {id:i+1,x:r.x+r.width/2,y:r.y+r.height/2};
  }));
  const send=(type,...keys)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:keys.map(i=>points[i])});
  await send('touchStart',2);await tick(p,34);assert.equal((await state(p)).state.score,100);
  await send('touchStart',0,2);await tick(p,17);
  const moved=await state(p);assert(moved.state.x<160&&moved.held===5&&moved.state.shots.length>0);
  if(primary)await snap(p,'touch-fire');
  await send('touchEnd');await tick(p,1);assert.equal((await state(p)).held,0);
  await send('touchStart',1);await tick(p,13);assert((await state(p)).state.x>moved.state.x);
  await send('touchCancel');await tick(p,1);assert.equal((await state(p)).held,0);
  await p.tap('#pause');await tick(p,10);assert.equal((await state(p)).mode,'paused');
  await p.tap('#go');await tick(p,0);await tick(p,1);assert.equal((await state(p)).state.frame,67);
  if(!primary)await snap(p,'view-'+w);
  if(primary) {
    await p.reload();await p.tap('#mobileDemo');await tick(p,0);await tick(p,4387);
    assert.equal((await state(p)).mode,'won');
    await send('touchStart',2);await tick(p,0);await tick(p,1);await send('touchEnd');
    const fresh=await state(p);assert.equal(fresh.source,'live');assert.equal(fresh.state.shots.length,1);
    console.log('PASS touch fire begins new live run after demo win');
  }
  console.log('PASS',w+'x'+h,'CDP touch: held fire, simultaneous left+fire, right, cancel, pause & resume');
  await p.context().close();
}
async function lab(b){
  const p=await surface(b,1366,850);
  await p.goto(file('review/replay.html')+'#R05');assert.equal(await p.textContent('#status'),'15/15 通过');
  assert.equal(await p.inputValue('#scene'),'4');await snap(p,'R05');
  await press(p,'prev');assert.equal(await p.inputValue('#jump'),'0');await press(p,'next');assert.equal(await p.inputValue('#jump'),'1');
  for(let i=0;i<15;i++){
    const code='R'+String(i+1).padStart(2,'0');
    await p.selectOption('#scene',String(i));assert.equal(await p.textContent('#result'),'通过');
    if(!i){
      await p.fill('#jump','3508');await p.locator('#jump').press('Enter');assert.equal(await p.textContent('#frame'),'3508');
      await press(p,'play');await p.waitForTimeout(350);await press(p,'play');
      assert(Number(await p.inputValue('#jump'))>3508);await press(p,'reset');assert.equal(await p.inputValue('#jump'),'0');
    }
    const [download]=await Promise.all([p.waitForEvent('download'),press(p,'download')]);
    assert.equal(download.suggestedFilename(),code+'.csv');
    const data=fs.readFileSync(await download.path());
    assert(data.equals(fs.readFileSync(path.join(__dirname,'data',code+'.csv'))),code+' download differs');
    await download.delete();
  }
  console.log('PASS replay lab: 15/15, scrub, step, play/pause/reset, all 15 CSV downloads byte-for-byte identical');
  await p.context().close();
}
(async()=>{
  const b=await chromium.launch({channel:name,headless:true,args:['--disable-background-networking']});
  try {
    console.log(new Date().toISOString(),name,b.version(),'Node',process.version,'playwright-core',require('playwright-core/package.json').version,process.platform,process.arch,live?'REALTIME':'CONTROLLED');
    if(live)await realTime(b);else{
      await desktop(b);
      for(const [w,h] of [[390,844],[320,568],[740,360],[844,390]])await touchTest(b,w,h,w===390);
      await lab(b);
    }
    assert.equal(problems.length,0,problems.join(' | '));assert.equal(blocked.length,0);
    console.log('PASS file:// offline; no HTTP(S) page requests; no page or console errors');
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
