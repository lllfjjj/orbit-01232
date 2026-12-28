/* The browser and Node replay exactly the same input and use the game engine. */
(() => {
  "use strict";
  const O = globalThis.Orbit, T = globalThis.OrbitTape;
  const num = n => Number(n.toFixed(6));
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const near = (a,b) => Number.isFinite(a) && Math.abs(a-b) <= 1e-9;
  const total = (log,type) => log.filter(e => e.type === type).length;
  const scenes = [];

  function run(scene) {
    let s = scene.initial ? scene.initial() : O.create();
    const rows = [], log = [];
    function snapshot(mask, action, advanced) {
      const state = structuredClone(s);
      const events = advanced ? state.events : [];
      const step = rows.length;
      if (action) log.push({type:action, step});
      for (const e of events) if (e.type !== "fire") log.push({...e, step});
      rows.push({state, mask, action, events});
    }
    snapshot(0, "", false);
    for (let i = 1; i <= scene.steps; ++i) {
      const action = scene.action?.(i) || "";
      const mask = scene.input?.(i) || 0;
      if (action === "restart") s = O.create();
      if (action === "pause") O.pause(s);
      if (action === "resume") O.resume(s);
      const active = s.phase === "playing" && action !== "restart";
      if (action !== "restart") O.step(s, mask);
      snapshot(mask, action, active);
    }
    const [ok, actual] = scene.check(s, rows, log);
    return {scene, rows, log, ok, actual};
  }

  function csv(run) {
    const fields = ["scene","step","action","mask","frame","phase","wave","wave_frame","score","shield","ship_x","cooldown",
      "rocks_id_x_y_r_vx_vy","shots_id_x_y_vx_vy","events_type_id_shotId_t_x_y"];
    const record = cells => cells.map(v => typeof v === "number" ? num(v) : (v ?? "")).join(":");
    const lines = [fields.join(",")];
    run.rows.forEach(({state:s, mask, action, events}, step) => {
      const rocks = s.rocks.map(r => record([r.id,r.x,r.y,r.r,r.vx,r.vy])).join("|");
      const shots = s.shots.map(p => record([p.id,p.x,p.y,p.vx,p.vy])).join("|");
      const history = events.map(e => record([e.type,e.id,e.shotId,e.t,e.x,e.y])).join("|");
      lines.push([run.scene.id,step,action,mask,s.frame,s.phase,s.wave,s.waveFrame,s.score,s.shield,num(s.x),s.cooldown,rocks,shots,history].join(","));
    });
    return lines.join("\n") + "\n";
  }

  // The expected counts and failure frame are tied to the supplied wave sheet.
  const FULL = 54, LOST_AT = 516;
  scenes.push({
    id:"R01", name:"三波满分回放", steps:T.length, input:i => T.mask(i-1),
    intro:"播放已录制的左右移动和发射输入。此页复用游戏的关卡、计分、碰撞和画面代码。可拖动进度条检查任意一步。",
    expected:"第 " + T.length + " 步结束，三波全清，击中 " + FULL + " 枚，得 " + FULL*100 + " 分，护盾 3 点。",
    check(s, rows, log) {
      const hits = log.filter(e => e.type === "hit");
      const waves = [...new Set(rows.map(r => r.state.wave))];
      const ok = equal(waves,[1,2,3]) && s.frame === T.length && s.phase === "won" &&
        s.shield === 3 && s.score === FULL*100 && !s.rocks.length &&
        total(log,"spawn") === FULL && total(log,"leak") === 0 && hits.length === FULL &&
        new Set(hits.map(e => e.id)).size === FULL;
      return [ok,"第 " + s.frame + " 步，波次 " + waves.join(" → ") + "，命中 " + hits.length +
        " 枚，得 " + s.score + " 分，护盾 " + s.shield + " 点，" + (s.phase === "won" ? "已通关。" : "未通关。")];
    }
  });
  scenes.push({
    id:"R02", name:"三漏与结束冻结", steps:LOST_AT+60, input:i => i > LOST_AT ? 6 : 0,
    intro:"按原波次表开局，完全不操作。第三枚漏过后继续按住右移和射击 60 步。",
    expected:"护盾 3 → 2 → 1 → 0。第 " + LOST_AT + " 步失守，此后分数、位置及逻辑帧均冻结。",
    check(s,rows,log) {
      const leaks = log.filter(e => e.type === "leak");
      const shields = [3,...leaks.map(e => rows[e.step].state.shield)];
      const frozen = rows.slice(LOST_AT).every(r => equal(r.state, s));
      const ok = equal(shields,[3,2,1,0]) && s.score === 0 && s.phase === "lost" &&
        s.frame === LOST_AT && frozen;
      return [ok, "护盾 " + shields.join(" → ") + "，最后一帧 " + s.frame + "，得 " + s.score +
        " 分，终局" + (frozen ? "保持不变。" : "发生变化。")];
    }
  });
  scenes.push({
    id:"R03", name:"暂停 120 步", steps:136,
    action:i => i === 16 ? "pause" : i === 136 ? "resume" : "",
    input:i => i <= 15 ? 6 : i < 136 ? 5 : 0,
    intro:"先右移连射 15 步，在第 16 至 135 步暂停并持续送入左移和射击。第 136 步恢复，送入空输入。",
    expected:"120 个暂停步内游戏停在第 15 帧。恢复一步到第 16 帧，无积压移动或开火。",
    check(s,rows) {
      const before = rows[15].state;
      const held = rows.slice(16,136).filter(r => equal(r.state,{...before,phase:"paused"})).length;
      const baseline = structuredClone(before);
      O.step(baseline,0);
      return [held === 120 && before.frame === 15 && s.frame === 16 && equal(baseline,s),
        "完整冻结 " + held + " 步，逻辑帧 " + before.frame + " → " + rows[135].state.frame +
        " → " + s.frame + "，恢复与单步基准" + (equal(baseline,s) ? "一致。" : "不同。")];
    }
  });
  scenes.push({
    id:"R04", name:"失守后重开", steps:LOST_AT+1+90,
    action:i => i === LOST_AT+1 ? "restart" : "",
    intro:"不操作至失守，在下一测试步重新创建同一波次的游戏，然后再次静置 90 步。",
    expected:"重开立即回到帧 0、波次 1、0 分、3 点护盾。重开后前 90 步逐步等于首次开局。",
    check(s,rows) {
      const reset = rows[LOST_AT+1].state;
      const same = rows.slice(0,91).every((row,i) => equal(row.state,rows[LOST_AT+1+i].state));
      return [rows[LOST_AT].state.phase === "lost" && same && reset.frame === 0 &&
        reset.wave === 1 && reset.score === 0 && reset.shield === 3,
        "重开帧 " + reset.frame + "，波次 " + reset.wave + "，得 " + reset.score + " 分，护盾 " +
        reset.shield + " 点，90 步轨迹" + (same ? "一致。" : "不同。")];
    }
  });

  // For a single simulation tick, contacts are checked against independent
  // analytic expectations, including targets that the shot never reaches.
  const rock = (id,x,y,vx=0,vy=0) => ({id,x,y,r:12,vx,vy});
  const shot = (id,x=140,y=228,vy=-80) => ({id,x,y,vx:0,vy});
  const pair = [rock(1,140,160),rock(2,140,200)];
  const ids = collection => collection.map(e => e.id).sort((a,b) => a-b);
  function trial(id,name,intro,expected,rocks,shots,want) {
    scenes.push({
      id,name,intro,expected,steps:1,guide:true,contacts:want.contacts,
      initial:() => O.scene(structuredClone({rocks,shots,shield:want.start ?? 3})),
      check(s,rows,log) {
        const first = rows[0].state;
        const actual = first.rocks.map(r => [r.id,O.contact(first.shots[0],r)]);
        const contactsOK = !want.contacts || actual.every(([id,t]) =>
          want.contacts[id] === null ? t === null : near(t,want.contacts[id]));
        const eventsOK = log.length === want.events.length && want.events.every(([type,id,t,p],i) => {
          const e = log[i];
          return e.type === type && (id == null || id === e.id) && (t == null || near(e.t,t)) &&
            (p == null || p === e.shotId);
        });
        const ok = contactsOK && eventsOK && s.score === want.score &&
          s.shield === (want.shield ?? 3) && s.phase === (want.phase ?? "playing") &&
          equal(ids(s.rocks),want.rocks) && equal(ids(s.shots),want.shots);
        const prefix = want.contacts ? "交点 " + actual.map(([id,t]) =>
          "#" + id + " " + (t == null ? "无" : "t=" + num(t))).join("，") + "。" : "";
        const events = log.filter(e => e.type === "hit" || e.type === "leak").map(e =>
          (e.type === "hit" ? "命中" : "漏过") + " #" + e.id + "（t=" + num(e.t) + "）");
        return [ok,prefix + (events.join("，") || "无命中或漏过") + "，得 " + s.score +
          " 分，剩 " + s.rocks.length + " 枚碎片、" + s.shots.length + " 道脉冲，护盾 " + s.shield + " 点。"];
      }
    });
  }
  trial("R05","逆序近点","按远到近列出两枚半径 12 的静止碎片，圆心 (140,160)、(140,200)。脉冲从 (140,228) 到 (140,148)。",
    "近处 #2 在 t=0.2，远处 #1 在 t=0.7。只移除 #2，脉冲消耗，加 100 分。",
    pair,[shot(1)],{contacts:{1:0.7,2:0.2},events:[["hit",2,0.2,1]],score:100,rocks:[1],shots:[]});
  trial("R06","精确擦边","沿用逆序近点，将整条脉冲路径右移至 x=152。圆心水平距离恰好等于半径 12。",
    "t=0.35 首次相切，命中 #2，消耗脉冲，加 100 分。#1 保留。",
    pair,[shot(1,152)],{contacts:{1:0.85,2:0.35},events:[["hit",2,0.35,1]],score:100,rocks:[1],shots:[]});
  trial("R07","错开一个单位","仍使用同一组碎片，将整条脉冲路径移至 x=153。圆心水平距离为 13。",
    "两枚都未命中，脉冲保留，分数不变。",
    pair,[shot(1,153)],{contacts:{1:null,2:null},events:[],score:0,rocks:[1,2],shots:[1]});
  trial("R08","同帧双发","脉冲按 #2、#1 的顺序输入，轨迹重合，目标仅有圆心在 (140,200) 的碎片 #1。",
    "同刻由脉冲 #1 命中一次，加 100 分，脉冲 #2 保留。",
    [rock(1,140,200)],[shot(2),shot(1)],{events:[["hit",1,0.2,1]],score:100,rocks:[],shots:[2]});
  trial("R09","相对运动","碎片从 (110,188) 横移至 (170,188)，脉冲从 (140,228) 上移 80。两者在起点和终点均相离。",
    "初始距离 50，相对速率 100。半径 12，故 t=(50−12)/100=0.38 命中，加 100 分。",
    [rock(1,110,188,60)],[shot(1)],{contacts:{1:0.38},events:[["hit",1,0.38,1]],score:100,rocks:[],shots:[]});
  trial("R10","同刻先命中","碎片从 (140,470) 下移 8，脉冲从 (140,504) 上移 36。碎片下缘到防线 y=486 的距离为 4。",
    "t=0.5 时命中与漏过同时发生。优先命中，护盾仍为 3 点，加 100 分。",
    [rock(1,140,470,0,8)],[shot(1,140,504,-36)],{contacts:{1:0.5},events:[["hit",1,0.5,1]],score:100,rocks:[],shots:[]});
  trial("R11","先漏后相交","沿用同刻测试，将脉冲起点下移至 (140,515)。",
    "理论交点 t=0.75 晚于 t=0.5 的漏过。仅扣 1 点护盾，脉冲保留，得 0 分。",
    [rock(1,140,470,0,8)],[shot(1,140,515,-36)],{contacts:{1:0.75},events:[["leak",1,0.5]],score:0,shield:2,rocks:[],shots:[1]});
  trial("R12","步首与步尾","两道平行脉冲都从 y=228 到 y=148。第一道在起点接触边界，第二道在终点接触边界。",
    "t=0 和 t=1 都有效。按顺序命中 #1 和 #2，合计 200 分。",
    [rock(2,280,136),rock(1,140,216)],[shot(1),shot(2,280)],{events:[["hit",1,0,1],["hit",2,1,2]],score:200,rocks:[],shots:[]});
  trial("R13","双脉冲继续","脉冲 #1 从 y=244 出发，#2 从 y=228 出发，都向上移动 80。沿途有两枚碎片。",
    "#2 先在 t=0.2 命中近处碎片，#1 跳过已经消失的目标，在 t=0.9 命中远处碎片，共 200 分。",
    pair,[shot(1,140,244),shot(2)],{events:[["hit",2,0.2,2],["hit",1,0.9,1]],score:200,rocks:[],shots:[]});
  trial("R14","同刻按编号排序","两枚半径 12 的碎片圆心分列 (134,200)、(146,200)，按 #2、#1 逆序输入。脉冲从 x=140 居中穿过。",
    "交点同刻，编号较小的 #1 优先。只消耗一道脉冲并加 100 分。",
    [rock(2,134,200),rock(1,146,200)],[shot(1)],{events:[["hit",1,(28-Math.sqrt(108))/80,1]],score:100,rocks:[2],shots:[]});
  scenes.push({
    id:"R15", name:"左右边界", steps:160,
    intro:"无生成测试场中，先按左 50 步，再同时按两方向 10 步，最后按右 100 步。",
    expected:"艇位始终在 [24,456] 内。第 50 步停在 24，反向同时按下时保持原位，最终停在 456。",
    initial:() => O.scene({rocks:[],shots:[]}), input:i => i <= 50 ? 1 : i <= 60 ? 3 : 2,
    check(s,rows) {
      const within = rows.every(r => r.state.x >= 24 && r.state.x <= 456);
      const held = rows.slice(50,61).every(r => r.state.x === 24);
      return [within && held && s.x === 456,"第 50、60、160 步艇位依次为 " +
        [50,60,160].map(i => num(rows[i].state.x)).join("、") + "，" + (within ? "全程无越界。" : "存在越界。")];
    }
  });
  globalThis.OrbitLab = {scenes, run, csv, num};
})();
