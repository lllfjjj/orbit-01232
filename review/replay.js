/* All navigation reads snapshots produced by Orbit.step. No second game loop. */
(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const canvas = el("view");
  const lab = globalThis.OrbitLab;
  const runs = lab.scenes.map(lab.run);
  let run, cursor = 0, playing = false, tick = 0, fraction = 0;
  const words = {playing:"进行中", paused:"已暂停", won:"已通关", lost:"已失守"};
  const eventNames = {
    fire:"发射", hit:"命中", leak:"漏过", spawn:"入场", wave:"换波", won:"通关",
    lost:"失守", pause:"暂停", resume:"继续", restart:"重开"
  };

  function showScene(index) {
    stop();
    run = runs[index];
    const scene = run.scene;
    el("name").textContent = scene.name;
    el("intro").textContent = scene.intro;
    el("expected").textContent = scene.expected;
    el("result").textContent = run.ok ? "通过" : "未通过";
    el("actual").textContent = run.actual;
    for (const id of ["result", "actual"]) el(id).classList.toggle("bad", !run.ok);
    el("guide").hidden = !scene.guide;
    el("seek").max = el("jump").max = scene.steps;
    el("limit").textContent = "/ " + scene.steps;
    locate(scene.guide ? scene.steps : 0);
  }

  function drawGuides() {
    const ctx = canvas.getContext("2d");
    const start = run.rows[0].state, end = run.rows[1];
    ctx.save();
    ctx.setTransform(canvas.width / 480, 0, 0, canvas.height / 520, 0, 0);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#ffbd53";
    ctx.setLineDash([4, 3]);
    for (const r of start.rocks) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "#69ffda";
    for (const p of start.shots) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + (p.vx || 0), p.y + p.vy);
      ctx.stroke();
    }
    const label = (x, y, text, color) => {
      ctx.fillStyle = "#081025f2";
      ctx.fillRect(x, y - 13, ctx.measureText(text).width + 12, 20);
      ctx.fillStyle = color;
      ctx.fillText(text, x + 6, y + 1);
    };
    if (cursor) for (const e of end.events.filter(v => v.type === "hit")) {
      const shot = start.shots.find(p => p.id === e.shotId) || start.shots[0];
      const x = shot.x + (shot.vx || 0) * e.t;
      const y = shot.y + shot.vy * e.t;
      ctx.strokeStyle = "#68ffb1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
      ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
      ctx.stroke();
    }
    ctx.font = "bold 13px Consolas, monospace";
    for (const r of start.rocks) {
      const t = run.scene.contacts && Orbit.contact(start.shots[0],r);
      const close = start.rocks.some(q => q.id !== r.id && q.y === r.y && q.x > r.x && q.x-r.x < 50);
      const x = r.x + (close ? -65 : 38);
      const y = r.y - (r.vx ? 28 : 0);
      label(x, y, "#" + r.id + (t != null ? "   t=" + lab.num(t) : ""), "#ffe2a3");
    }
    ctx.restore();
  }

  function history() {
    const events = run.log;
    const start = Math.max(0, events.findLastIndex(e => e.step <= cursor) - 3);
    const items = events.slice(start, start + 5);
    const root = el("history");
    root.replaceChildren();
    el("historyHint").textContent = items.length ? "浅色为后续事件 · 点选可定位" : "";
    if (!items.length) {
      const hint = document.createElement("span");
      hint.className = "empty";
      hint.textContent = "本段没有触发事件";
      root.append(hint);
    }
    for (const e of items) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "event " + e.type;
      if (e.step === cursor) node.classList.add("current");
      if (e.step > cursor) node.classList.add("upcoming");
      const when = document.createElement("b"), what = document.createElement("span"), t = document.createElement("i");
      when.textContent = String(e.step).padStart(4, "0");
      what.textContent = (eventNames[e.type] || e.type) + (e.id != null ? " #" + e.id : "");
      t.textContent = e.t != null ? "t=" + lab.num(e.t) : "";
      node.append(when, what, t);
      node.addEventListener("click", () => { stop(); locate(e.step); });
      root.append(node);
    }
  }

  function locate(n) {
    cursor = Math.max(0, Math.min(run.scene.steps, Math.round(Number(n) || 0)));
    const row = run.rows[cursor], s = row.state;
    const effects = [];
    for (let i = cursor; i >= 0 && s.frame - run.rows[i].state.frame < 40; --i) {
      const item = run.rows[i];
      for (const e of item.events) {
        if (e.type === "hit" || e.type === "leak" || e.type === "fire") {
          effects.push({...e, frame:item.state.frame});
        }
      }
      if (item.action === "restart") break;
    }
    OrbitArt.draw(canvas, s, effects.reverse());
    if (run.scene.guide) drawGuides();
    el("seek").value = el("jump").value = cursor;
    el("prev").disabled = !cursor;
    el("next").disabled = cursor === run.scene.steps;
    if (!playing) el("play").textContent = cursor === run.scene.steps ? "↻ 重放" : "▶ 播放";
    el("frame").textContent = s.frame;
    el("wave").textContent = s.wave + "/3";
    el("shield").textContent = s.shield + "/3";
    el("score").textContent = String(s.score).padStart(4, "0");
    el("phase").textContent = words[s.phase] || s.phase;
    el("mask").textContent = ["左", "右", "射击"].filter((_, i) => row.mask & (1 << i)).join("+") || "—";
    el("x").textContent = lab.num(s.x);
    el("rocks").textContent = s.rocks.length;
    el("shots").textContent = s.shots.length;
    history();
    if (cursor === run.scene.steps) stop();
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(tick);
    el("play").textContent = run && cursor === run.scene.steps ? "↻ 重放" : "▶ 播放";
  }
  function toggle() {
    if (playing) return stop();
    if (cursor === run.scene.steps) locate(0);
    playing = true;
    el("play").textContent = "Ⅱ 暂停";
    let previous = performance.now();
    fraction = 0;
    function loop(now) {
      if (!playing) return;
      fraction += Math.min(150, now - previous) * 0.06 * Number(el("speed").value);
      const advance = Math.floor(fraction);
      previous = now;
      if (advance > 0) { fraction -= advance; locate(cursor + advance); }
      if (playing) tick = requestAnimationFrame(loop);
    }
    tick = requestAnimationFrame(loop);
  }

  runs.forEach(({scene, ok}, index) => {
    const opt = new Option(scene.id + "  " + scene.name + (ok ? "" : " ×"), index);
    el("scene").add(opt);
  });
  const passed = runs.filter(r => r.ok).length;
  el("status").textContent = passed + "/" + runs.length + " 通过";
  el("status").classList.toggle("bad", passed !== runs.length);
  el("scene").onchange = e => showScene(Number(e.target.value));
  el("seek").oninput = e => { stop(); locate(e.target.value); };
  el("jump").onfocus = stop;
  el("jump").onchange = e => { stop(); locate(e.target.value); };
  el("jump").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  el("play").onclick = toggle;
  el("prev").onclick = () => { stop(); locate(cursor - 1); };
  el("next").onclick = () => { stop(); locate(cursor + 1); };
  el("reset").onclick = () => { stop(); locate(0); };
  el("download").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([lab.csv(run)], {type:"text/csv;charset=utf-8"}));
    link.download = run.scene.id + ".csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  window.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches("input,select,button,a")) return;
    if (e.code === "Space") { e.preventDefault(); if (!e.repeat) toggle(); }
    if (e.code === "ArrowRight" || e.code === "ArrowLeft") {
      e.preventDefault(); stop(); locate(cursor + (e.code === "ArrowLeft" ? -1 : 1));
    }
  });
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  const index = Math.max(0, runs.findIndex(r => r.scene.id === location.hash.slice(1)));
  el("scene").value = String(index);
  showScene(index);
})();
