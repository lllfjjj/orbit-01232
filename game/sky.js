/* 轨道远景。按逻辑像素铺色，固定种子，不读游戏随机数或墙钟。 */
(() => {
  'use strict';
  const W = 480, H = 520;
  let base;
  const sparks = [], dust = [];
  const clamp = x => Math.max(0, Math.min(x, 1));
  function brush(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }
  const rand = brush(1232);
  const field = Float32Array.from({ length: 65536 }, rand);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const a = i & 255, b = (i + 1) & 255;
    const u = (j & 255) << 8, v = ((j + 1) & 255) << 8;
    x -= i; y -= j;
    x *= x * (3 - x * 2); y *= y * (3 - y * 2);
    return (field[u + a] * (1 - x) + field[u + b] * x) * (1 - y)
         + (field[v + a] * (1 - x) + field[v + b] * x) * y;
  }
  function clouds(x, y) {
    return 0.48 * noise(x, y) + 0.27 * noise(x * 2.18, y * 2.18)
         + 0.16 * noise(x * 4.7, y * 4.7) + 0.09 * noise(x * 11, y * 11);
  }
  const palette = str => str.split(' ').map(s => parseInt(s, 16));
  const voids = palette('070d23 090f29 0c1230 101538 131a41 181e4b 1b2456 202b62 263273 2e4081');
  const violet = palette('0b0e28 0e102f 131336 17153f 20194b 2a2059 352567 432f79 523989 674594');
  const sea = palette('0b1230 0f1940 14224e 1b2f64 1e427f 205496 2476aa 3b9bc7 65c4d7 8fe7f3');
  const cloudsBlue = palette('181d42 1c2859 22356d 2a4e8c 3469a3 3f8ab8 57afca 6ec9da 90dde4 a2e9ed');
  const amber = palette('23173c 311e45 512550 703058 913b5c b75361 db7365 f69370 ffb783 ffe0a9');
  const belt = palette('34224e 512c57 843b5d b15a70 d77f73 f6a479 ffc992');
  function mix(a, b, t) {
    const r = (a >> 16) + ((b >> 16) - (a >> 16)) * t;
    const g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t;
    const l = (a & 255) + ((b & 255) - (a & 255)) * t;
    return (r << 16) | (g << 8) | l;
  }

  // 斜穿画面的两股星云在中段断开，留出瞄准区。
  function nebula(x, y) {
    const n = clouds(8 + x / 79, y / 64) - 0.5;
    const m = clouds(x / 42 + n, 14 + (y + x * 0.42) / 22) - 0.5;
    const h = y + x * 0.51 - 331 + n * 188 + m * 54;
    const fade = 0.42 + 0.58 * clamp(Math.abs(x - 240) / 145);
    const gas = Math.max(0, 1 - Math.abs(h) / 96) * (0.65 + m * 2.5);
    const vein = Math.max(0, 1 - Math.abs(h + 41 + m * 101) / 47);
    const cold = Math.max(0, 1 - Math.abs(h - 110) / 89);
    const value = 0.7 + n * 3.5 + (gas * 5.3 + vein * 3.2 + cold * 2.8) * fade;
    const tone = Math.min(9, Math.max(0, Math.floor(value + rand() * 0.44)));
    const color = mix(voids[tone], violet[tone], clamp(0.57 - h / 122 + n * 1.6));
    if (y < 370) return color;
    const rise = 0.61 * ((y - 370) / 150) ** 2;
    return mix(color, 0x1b4a82, Math.floor((1 + m * 0.14) * rise * 23) / 23);
  }

  // 海洋行星。将云带弯曲投影到球面，暗面只留城灯和一圈散射光。
  function ocean(x, y, bg) {
    const u = (x - 40) / 101, v = (y - 37) / 101;
    const d = Math.sqrt(u * u + v * v);
    if (d > 1.44) return bg;
    const r = clamp((u - v * 0.54) * 0.6 + 0.44);
    if (d > 1) {
      const air = (1 - (d - 1) / 0.44) ** 5;
      return mix(bg, 0x237fc5, Math.floor((0.23 + r * 0.5) * air * 24) / 24);
    }
    const z = Math.sqrt(1 - d * d);
    const light = 0.85 * u - 0.46 * v - 0.32 * z;
    const lat = (v * 0.92 + u * 0.28 - z * 0.25);
    const lon = Math.atan2(u - v * 0.25, z);
    const land = clouds(lon * 3.9 + 13, lat * 5.7 + 11);
    const swirl = noise(lon * 2.7 + 2, lat * 9 + 4);
    const cover = clouds(lon * 3.4 + 6, lat * 20 + 2.2 * swirl + 1.7 * land);
    const sun = clamp((light + 0.27) * 1.14);
    const edge = clamp((d - 0.89) / 0.11);
    const level = clamp(sun ** 0.76 * 0.74 + edge * edge * (0.07 + r * 0.24));
    const bank = land + noise(x / 5, y / 5) * 0.095;
    let i = Math.floor(0.15 + level * 9 + rand() * 0.28);
    if (bank > 0.62) i += (bank > 0.72 ? 0 : 1);
    let color = sea[Math.min(9, i)];
    if (cover > 0.57 || (cover > 0.515 && swirl > 0.68)) {
      color = cloudsBlue[Math.min(9, i + (cover > 0.65 ? 1 : 0))];
    } else if (sun < 0.16 && bank > 0.61 && bank < 0.67 && rand() < 0.19) {
      color = rand() > 0.8 ? 0xf5aa72 : 0x996175;
    }
    if (d > 0.982) color = mix(0x254d86, 0x88e6ed, r);
    if (d > 0.992) color = mix(0x325ca6, 0xc8f4f7, r);
    return color;
  }

  function saturn(x, y, bg) {
    const p = x - 405, q = y - 149;
    const u = (p * 0.91 - q * 0.415) / 33;
    const v = (p * 0.415 + q * 0.91) / 33;
    const d = Math.sqrt(u * u + v * v);
    const t = Math.sqrt(u * u + v * v * 29);
    let color = bg;
    if (d < 1.63 && d >= 1) color = mix(bg, 0xbd475f, 0.28 * ((1.63 - d) / 0.63) ** 3);
    if (d < 1) {
      const z = Math.sqrt(1 - d * d);
      const lat = v * 0.98 - z * 0.185;
      const bands = noise(0.4 * u + 3, 11 * lat) * 1.7 + noise(u, lat * 34) * 1.1;
      const light = -u * 0.78 - v * 0.48 + z * 0.29;
      let value = clamp((light + 0.32) * 0.78) * 7.3 + bands - 0.7;
      if (lat > 0.03 && lat < 0.115) value -= 1.6;
      if (d > 0.965) value += 1.3;
      color = amber[Math.floor(Math.min(9, Math.max(0, value)))];
    }
    if ((d >= 1 || v > 0) && t > 1.19 && t < 2.19) {
      let i = t < 1.34 ? 2 : t < 1.79 ? 5 : t < 1.88 ? 0 : t < 2.1 ? 3 : 1;
      if (u > 0.5 && v < 0) i = Math.max(0, i - 3);
      if (t > 1.63 && t < 1.74) i++;
      color = mix(color, belt[i], i < 3 ? 0.73 : 1);
    }
    return color;
  }

  // 遥测卫星。用本地坐标描画天线、机箱和电池板，保持像素硬边。
  function relay(x, y, bg) {
    const p = x - 42, q = y - 337;
    const u = Math.round(p * 0.935 + q * 0.355);
    const v = Math.round(q * 0.935 - p * 0.355);
    const ax = Math.abs(u), ay = Math.abs(v);
    if (ax < 6 && ay < 5) {
      if (v === -4) return 0x8488a1;
      if (v > 1) return u < -2 ? 0x444469 : 0x2d2c51;
      if (ax === 5) return 0x636489;
      if (ax === 3) return 0x384272;
      return v > -1 ? 0x555376 : 0x696484;
    }
    if (ax < 3 && v === -5) return 0x4e527b;
    if (ax < 5 && v > -9 && v <= -6 && v <= -6 - ax * 0.5) return 0x707493;
    if (u === 0 && v >= -11 && v < -6) return 0x8182a4;
    if (ax === 3 && v > 0 && v < 9) return 0x405080;
    if (ax <= 9 && ay <= 1) return v === -1 ? 0x73759b : 0x444068;
    if (ax < 10 || ax > 26 || ay > 4) return bg;
    if (v === -4) return 0x666c90;
    if (ax === 26 || ax === 10 || v === 4) return 0x33335a;
    if ((ax - 10) % 4 === 0 || v === 0) return 0x484782;
    return v < 0 ? 0x273669 : 0x1f2953;
  }

  function build() {
    base = document.createElement('canvas');
    base.width = W; base.height = H;
    const c = base.getContext('2d');
    const img = c.createImageData(W, H);
    let offset = 0;
    for (let y = 0; y < H; ++y) {
      for (let x = 0; x < W; ++x) {
        let color = nebula(x, y);
        if (x < 190 && y < 190) color = ocean(x, y, color);
        if (x > 329 && y > 85 && y < 213) color = saturn(x, y, color);
        if (x > 11 && x < 73 && y > 315 && y < 359) color = relay(x, y, color);
        img.data[offset++] = color >> 16;
        img.data[offset++] = color >> 8 & 255;
        img.data[offset++] = color & 255;
        img.data[offset++] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    const stars = ['#363d77','#344679','#3f5392','#4463a0','#8786b7','#6aaace','#d9a4ac'];
    for (let i = 0; i < 760; i++) {
      const x = Math.floor(rand() * W), y = Math.floor(rand() * H);
      if (Math.hypot(x - 40, y - 37) < 104 || Math.hypot(x - 405, y - 149) < 42) continue;
      const br = rand() ** 3;
      c.fillStyle = stars[Math.floor(br * stars.length)];
      const size = br > 0.925 ? 2 : 1;
      c.fillRect(x, y, size, size);
      if (i % 30 === 0) sparks.push([x, y, rand() * 6]);
    }
    for (const [x, y, length] of [[283, 50, 30], [264, 53, 12], [96, 214, 17], [412, 317, 22]]) {
      for (let i = 0; i < length; ++i) {
        c.fillStyle = i === 0 ? '#a5a5dc' : '#686abb';
        c.globalAlpha = 0.74 * (1 - i / length) ** 2;
        c.fillRect(x + i, y - Math.floor(i / 2), 1, 1);
      }
    }
    sparks.push([204, 92, 1.3], [316, 172, 1.9], [440, 238, 2.1], [446, 94, 1.2]);
    for (let i = 0; i < 64; i++) {
      dust.push([Math.floor(rand() * W), Math.floor(rand() * H), 8 + Math.floor(rand() * 19)]);
    }
  }

  function paint(ctx, frame = 0, wave = 1) {
    if (!base) build();
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);
    for (const [x, y, a] of sparks) {
      const t = Math.sin(frame / 34 + a);
      const r = t > 0.82 ? 3 : t > 0.5 ? 2 : 1;
      ctx.globalAlpha = 0.39 + 0.28 * t;
      ctx.fillStyle = '#93bef8';
      ctx.fillRect(x, y - r, 1, 2 * r + 1);
      ctx.fillRect(x - r, y, 2 * r + 1, 1);
      ctx.fillStyle = '#e2f5ff';
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = ['#9ca8ff', '#a5caff', '#e9acfd'][wave - 1] || '#9ca8ff';
    for (const [x, y, rate] of dust) {
      ctx.fillRect(x, (y + Math.floor(frame / rate)) % H, 1, rate < 11 ? 2 : 1);
    }
    if (frame % 194 < 12) {
      ctx.fillStyle = '#f99983';
      ctx.globalAlpha = 0.95;
      ctx.fillRect(45, 326, 2, 1);
    }
    ctx.restore();
  }
  window.OrbitSky = Object.freeze({ paint });
})();
