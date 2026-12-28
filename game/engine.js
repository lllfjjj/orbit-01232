// 回收站最后一班岗 · 逻辑层。每次 step 只推进 1/60 秒，不读取系统时钟或 DOM。
(function (root) {
  'use strict';
  const waves = root.ORBIT_WAVES;
  if (!waves) throw new Error('请先加载 waves.js');
  const width = 480, height = 520, line = 486;
  const shipY = 452, speed = 5.6, shotY = 432, shotSpeed = 15, interval = 8;
  const halfShip = 24, dt = 1 / 60;

  function create() {
    return {
      phase: 'playing', frame: 0, x: width / 2, shield: 3, score: 0,
      shots: [], rocks: [], events: [], hits: 0, leaks: 0, cooldown: 0,
      wave: 1, waveFrame: 0, spawned: 0, nextRock: 0, nextShot: 1, test: false
    };
  }

  // 可重复的实验台。只关闭生成与清场胜利，碰撞、护盾、输入和失败都走实战路径。
  function scene({rocks = [], shots = [], shield = 3, score = 0, x = 240} = {}) {
    function body(item, i) {
      return {id: i + 1, vx: 0, vy: 0, ...item};
    }
    const s = Object.assign(create(), {
      test: true, shield, score, x, rocks: rocks.map(body), shots: shots.map(body)
    });
    for (const shot of s.shots) s.nextShot = Math.max(s.nextShot, shot.id + 1);
    return s;
  }

  function pause(s) {
    if (s.phase === 'playing') s.phase = 'paused';
    return s;
  }

  function resume(s) {
    if (s.phase === 'paused') s.phase = 'playing';
    return s;
  }

  // 在碎片参考系里求 |p + t v|² = r² 的最早闭区间解。
  // 用叉积计算判别式，可避免沿速度方向相距很远时两个大数相减。
  function contact(shot, rock) {
    const x = shot.x - rock.x, y = shot.y - rock.y;
    const u = (shot.vx ?? 0) - (rock.vx ?? 0);
    const v = (shot.vy ?? 0) - (rock.vy ?? 0);
    const r2 = rock.r * rock.r, c = x * x + y * y - r2;
    if (c <= 0) return 0;
    const dot = x * u + y * v;
    if (dot >= 0) return null; // 含相对静止且分离
    const a = u * u + v * v, cross = x * v - y * u;
    const disc = r2 * a - cross * cross;
    if (disc < -16 * Number.EPSILON * r2 * a) return null;
    const t = c / (-dot + Math.sqrt(Math.max(0, disc)));
    return t > 1 + 16 * Number.EPSILON ? null : Math.min(1, t);
  }

  function spawn(s) {
    if (s.test) return;
    const rows = waves[s.wave - 1];
    while (s.nextRock < rows.length && rows[s.nextRock].at === s.waveFrame) {
      const {id, x, y, r, vx, vy} = rows[s.nextRock++];
      s.rocks.push({id, x, y, r, vx, vy});
      s.spawned++;
      s.events.push({type: 'spawn', id, x, y, t: 0});
    }
  }

  function control(s, mask) {
    const direction = ((mask >> 1) & 1) - (mask & 1);
    s.x = Math.max(halfShip, Math.min(width - halfShip, s.x + direction * speed));
    if (s.cooldown) s.cooldown--;
    if ((mask & 4) && !s.cooldown) {
      const id = s.nextShot++;
      s.shots.push({id, x: s.x, y: shotY, vx: 0, vy: -shotSpeed});
      s.events.push({type: 'fire', id, x: s.x, y: shotY, t: 0});
      s.cooldown = interval;
    }
  }

  function candidates(s) {
    const queue = [];
    for (const rock of s.rocks) {
      const gap = line - rock.y - rock.r;
      if (gap <= 0 || rock.vy >= gap) {
        queue.push({t: gap <= 0 ? 0 : gap / rock.vy, rock, shot: null});
      }
      for (const shot of s.shots) {
        const t = contact(shot, rock);
        if (t === null) continue;
        const x = shot.x + t * shot.vx, y = shot.y + t * shot.vy;
        if (x >= 0 && x <= width && y >= 0 && y <= height) {
          queue.push({t, rock, shot});
        }
      }
    }
    // 同刻先命中，再漏过。两类内部按碎片号、脉冲号裁决，和数组顺序无关。
    // Normalize only the sort key. Decimal coordinates may introduce round-off at ties.
    const bucket = t => Math.round(t * 1e12);
    return queue.sort((a, b) => bucket(a.t) - bucket(b.t) ||
      Number(!a.shot) - Number(!b.shot) || a.rock.id - b.rock.id ||
      (a.shot?.id ?? 0) - (b.shot?.id ?? 0));
  }

  function resolve(s) {
    const gone = new Set(), spent = new Set();
    let end = 1;
    for (const {rock, shot, t} of candidates(s)) {
      // 若前一事件已移除目标，未消耗的脉冲仍可在稍后击中其他碎片。
      if (gone.has(rock) || spent.has(shot)) continue;
      gone.add(rock);
      const id = rock.id, x = rock.x + t * rock.vx, y = rock.y + t * rock.vy;
      if (shot) {
        spent.add(shot);
        s.score += 100;
        s.hits++;
        s.events.push({type: 'hit', id, shotId: shot.id, x, y, t});
      } else {
        s.shield--;
        s.leaks++;
        s.events.push({type: 'leak', id, x, y, t});
        if (s.shield === 0) {
          s.phase = 'lost';
          s.events.push({type: 'lost', id, x, y, t});
          end = t;
          break;
        }
      }
    }
    function advance(body) {
      body.x += body.vx * end;
      body.y += body.vy * end;
    }
    s.rocks = s.rocks.filter(rock => !gone.has(rock));
    for (const rock of s.rocks) advance(rock);
    s.shots = s.shots.filter(shot => {
      if (spent.has(shot)) return false;
      advance(shot);
      return shot.y >= 0 && shot.y <= height && shot.x >= 0 && shot.x <= width;
    });
  }

  function step(s, mask = 0) {
    if (s.phase !== 'playing') return s;
    s.frame++;
    s.waveFrame++;
    s.events = [];
    spawn(s);
    control(s, mask);
    resolve(s);
    if (!s.test && s.phase === 'playing' && s.rocks.length === 0 &&
        s.nextRock === waves[s.wave - 1].length) {
      if (s.wave === waves.length) {
        s.phase = 'won';
        s.events.push({type: 'won', id: s.wave, x: s.x, y: shipY, t: 1});
      } else {
        s.wave++;
        s.nextRock = 0;
        s.waveFrame = 0;
        s.events.push({type: 'wave', id: s.wave, x: s.x, y: shipY, t: 1});
      }
    }
    return s;
  }

  root.Orbit = Object.freeze({
    create, scene, pause, resume, step, contact, waves,
    width, height, line, shipY, speed, shotY, shotSpeed, interval, dt
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Orbit;
})(globalThis);
