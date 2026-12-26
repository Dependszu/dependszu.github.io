// dependszu.vhs — the background: dependszu's own chrome name, cut into its 9 letters.
// each letter is its own piece of metal. they stack into as many rows as the screen needs (one on an ultrawide, two on a monitor,
// three on a phone), light up around the pointer, move with the music, and glide to new places when the screen changes shape.
// drawn by the graphics card (webgl). without it, the same layout is drawn once as a plain picture.
'use strict';

const letters = (() => {
  const bg = $('#bg'), art = $('.bg-art'), PAD = 26;
  // [x, y, width, height] in img/chrome.webp, how far above the row's top line it starts, and its shiniest spots (made by chrome_letters.py)
  const L = [[0,61,463,390,-35,[[0.363,0.318],[0.311,0.692],[0.87,0.118],[0.654,0.754],[0.436,0.71]]],[463,96,220,320,0,[[0.491,0.147],[0.682,0.222],[0.536,0.738],[0.282,0.219],[0.364,0.459]]],
    [683,68,253,376,0,[[0.292,0.133],[0.83,0.16],[0.609,0.12],[0.526,0.644],[0.391,0.436]]],[936,96,219,319,0,[[0.498,0.144],[0.68,0.223],[0.534,0.74],[0.269,0.216],[0.361,0.514]]],
    [1155,97,252,318,0,[[0.306,0.154],[0.579,0.157],[0.798,0.201],[0.794,0.714],[0.361,0.72]]],[0,571,225,393,-73,[[0.484,0.17],[0.809,0.333],[0.622,0.275],[0.507,0.796],[0.311,0.379]]],
    [225,600,252,335,-8,[[0.413,0.182],[0.234,0.734],[0.512,0.752],[0.81,0.427],[0.619,0.221]]],[477,580,239,375,0,[[0.607,0.357],[0.247,0.136],[0.414,0.136],[0.707,0.165],[0.36,0.827]]],
    [716,609,248,318,0,[[0.258,0.148],[0.726,0.145],[0.399,0.742],[0.621,0.72],[0.806,0.733]]]]
    .map(([x, y, w, h, up, shine], i) => ({ i, x, y, w, h, up, shine, px: 0, py: 0, s: 0, r: 0, vx: 0, vy: 0, vs: 0, vr: 0, tx: 0, ty: 0, ts: 1, z: 0.45 + ((i * 5) % 9) / 9, sx: 0, sy: 0, k: 0, lvl: 0 }));
  let W = 0, H = 0, live = false, home = false, placed = false;   // home: the name has left the start screen and sits behind the page

  /* --- where the letters go --- */
  // tries every way to split the 9 letters into rows, makes each row as wide as the space, and keeps the one that fills it best
  function solve(w, h, loose, plain) {
    let best = null; const n = L.length;
    for (let cut = 0; cut < 1 << (n - 1); cut++) {
      const rows = [[L[0]]]; for (let i = 1; i < n; i++) cut >> (i - 1) & 1 ? rows.push([L[i]]) : rows[rows.length - 1].push(L[i]);
      const min = Math.min(...rows.map((r) => r.length)), max = Math.max(...rows.map((r) => r.length)); if (rows.length > 5 || max - min > 1) continue;
      const R = rows.map((r) => { const nat = r.reduce((a, l) => a + l.w - PAD * 2 + 8, -8), top = Math.min(...r.map((l) => l.up)), bot = Math.max(...r.map((l) => l.up + l.h - PAD * 2)); return { r, nat, top, hh: bot - top, s: Math.min(w / nat, 1.9) }; });
      const gap = h * 0.025, tall = R.reduce((a, q) => a + q.s * q.hh, 0), k = Math.min(1, (h - gap * (rows.length - 1)) / tall); let area = 0;
      for (const q of R) { q.s *= k; const free = w - q.nat * q.s, most = q.r.length > 1 ? loose * q.nat * q.s / q.r.length : 0; q.space = q.r.length > 1 ? Math.min(most, free / (q.r.length - 1)) : 0; area += (q.nat * q.s + q.space * (q.r.length - 1) * 0.6) * q.s * q.hh; }
      area *= Math.pow(plain, rows.length - 1); if (!best || area > best.area) best = { area, R, gap };
    }
    return best;
  }
  // the start screen: a tidy block. every letter is the same size, the big D is brought down to the height of the others, and all rows share
  // one left edge and one right edge (the shorter rows get a little more air between letters)
  const fit = (l) => l.i ? 1 : 0.793, upOf = (l) => l.i ? l.up : 0;
  function solveStart(w, h) {
    let best = null; const n = L.length, gap = h * 0.035;
    for (let cut = 0; cut < 1 << (n - 1); cut++) {
      const rows = [[L[0]]]; for (let i = 1; i < n; i++) cut >> (i - 1) & 1 ? rows.push([L[i]]) : rows[rows.length - 1].push(L[i]);
      const len = rows.map((r) => r.length); if (rows.length > 4 || Math.max(...len) - Math.min(...len) > 1) continue;
      const R = rows.map((r) => { const nat = r.reduce((a, l) => a + (l.w - PAD * 2) * fit(l) + 14, -14), top = Math.min(...r.map(upOf)), bot = Math.max(...r.map((l) => upOf(l) + (l.h - PAD * 2) * fit(l))); return { r, nat, top, hh: bot - top }; });
      const most = Math.max(...R.map((q) => q.nat)), s = Math.min(1.9, w / most, (h - gap * (rows.length - 1)) / R.reduce((a, q) => a + q.hh, 0)), score = s * Math.pow(0.95, rows.length - 1);
      if (!best || score > best.score) { for (const q of R) { q.s = s; q.space = q.r.length > 1 ? (most - q.nat) * s / (q.r.length - 1) : 0; } best = { score, R, gap }; }
    }
    return best;
  }
  function layoutStart(jump) {
    const top = innerHeight * 0.06, h = innerHeight - top - Math.max(120, innerHeight * 0.24), w = Math.min(W - Math.max(22, W * 0.08) * 2, 1700), a = solveStart(w, h);
    let y = top + (h - a.R.reduce((t, q) => t + q.s * q.hh, 0) - a.gap * (a.R.length - 1)) / 2;
    for (const q of a.R) {
      let x = (W - q.nat * q.s - q.space * (q.r.length - 1)) / 2;
      for (const l of q.r) { const f = fit(l), lw = (l.w - PAD * 2) * f * q.s; l.tx = x + lw / 2; l.ty = y + (upOf(l) - q.top + (l.h / 2 - PAD) * f) * q.s; l.ts = q.s * f; x += lw + 14 * q.s + q.space; if (jump || !placed) { l.px = l.tx; l.py = l.ty; l.s = l.ts; l.r = 0; l.vx = l.vy = l.vs = l.vr = 0; } }
      y += q.s * q.hh + a.gap;
    }
    placed = true;
  }
  function layout(jump) {
    if (!home) return layoutStart(jump);
    const top = 58, bottom = deck.offsetHeight + 14, side = Math.max(14, W * 0.028);
    const w = Math.min(W - side * 2, 2600), h = H - top - bottom, a = solve(w, h, W / H > 2 ? 1.15 : 0.6, 0.97);
    const total = a.R.reduce((t, q) => t + q.s * q.hh, 0) + a.gap * (a.R.length - 1), slack = Math.min(h * 0.09, (h - total) / (a.R.length + 1)); let y = top + (h - total - slack * (a.R.length - 1)) / 2;
    for (const q of a.R) {
      const wide = q.nat * q.s + q.space * (q.r.length - 1); let x = (W - wide) / 2;
      for (const l of q.r) { const lw = (l.w - PAD * 2) * q.s; l.tx = x + lw / 2; l.ty = y + (l.up - q.top + l.h / 2 - PAD) * q.s; l.ts = q.s; x += lw + 8 * q.s + q.space; if (jump || !placed) { l.px = l.tx; l.py = l.ty; l.s = l.ts; l.r = 0; l.vx = l.vy = l.vs = l.vr = 0; } }
      y += q.s * q.hh + a.gap + slack;
    }
    placed = true;
  }

  /* --- the metal --- */
  const c = document.createElement('canvas'); c.id = 'chrome'; bg.insertBefore(c, art);
  const VS = `attribute vec2 a; uniform vec2 res, size; uniform vec4 pos; varying vec2 q, p;
    void main() { q = a; vec2 d = (a - .5) * size * pos.z; float s = sin(pos.w), k = cos(pos.w); p = pos.xy + vec2(d.x * k - d.y * s, d.x * s + d.y * k); vec2 g = p / res * 2. - 1.; gl_Position = vec4(g.x, -g.y, 0., 1.); }`;
  const FS = `precision highp float; varying vec2 q, p; uniform sampler2D A, D; uniform vec4 box; uniform vec2 size, light; uniform vec4 pos, rip[3];
    uniform float T, amb, spot, reach, band, liquid, glow, flash;
    void main() {
      vec2 o = vec2(sin(p.y * .021 + T * 1.3), cos(p.x * .018 + T * 1.1)) * liquid; float ring = 0.;
      for (int i = 0; i < 3; i++) { vec2 v = p - rip[i].xy; float d = length(v) + .001, w = (d - rip[i].z * 950.) / 75.; w = exp(-w * w) * rip[i].w * exp(-rip[i].z * 1.9); o += v / d * w * 26.; ring += w; }
      float far = 22. * pos.z; o *= far / max(far, length(o));   // never bend further than the empty edge around a letter, or it gets cut flat
      float s = sin(-pos.w), k = cos(-pos.w); o = vec2(o.x * k - o.y * s, o.x * s + o.y * k);
      vec2 c = clamp(q - o / (size * pos.z), .004, .996), t = box.xy + c * box.zw;
      float m = texture2D(A, t).r, h = texture2D(D, t).r, g = texture2D(A, t, 4.6).r; vec2 e = vec2(1.6 / 1024., 1.6 / 512.);
      vec2 dh = vec2(texture2D(D, t + vec2(e.x, 0.)).r - texture2D(D, t - vec2(e.x, 0.)).r, texture2D(D, t + vec2(0., e.y)).r - texture2D(D, t - vec2(0., e.y)).r);
      vec3 n = normalize(vec3(-dh * 2.6, .75)); vec2 to = (light - p) / reach; float near = exp(-dot(to, to) * 1.7);
      float spec = pow(max(dot(n, normalize(normalize(vec3(to, .55)) + vec3(0., 0., 1.))), 0.), 26.), body = smoothstep(.08, .5, h);
      float swp = mix(.28, .95, step(.7, glow)), x = (p.x * .86 + p.y * .5 - band) / 130., sweep = exp(-x * x), env = .5 + .5 * sin(n.x * 5. + n.y * 8. + T * .5 + p.x * .004);
      float v = m * (amb + spot * near + sweep * swp + ring * 1.3) + body * spec * (spot * near * .75 + sweep * .5 * swp) + body * env * env * (amb * .16 + spot * near * .12);
      vec2 ed = min(q, 1. - q) * size / 24.; g *= smoothstep(0., 1., ed.x) * smoothstep(0., 1., ed.y);   // the glow fades out before the edge of the letter's box
      v += g * glow * (amb * .7 + spot * near * .6 + sweep * .5 + ring); v += (m + body * .35) * flash;
      v = clamp(v, 0., 1.); gl_FragColor = vec4(v);
    }`;
  let gl = null, U = null;
  const im = new Image(), dm = new Image();
  function setup() {
    gl = c.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return false;
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; }, P = gl.createProgram();
    gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    [im, dm].forEach((img, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); });
    U = {}; for (const n of ['res', 'size', 'pos', 'A', 'D', 'box', 'light', 'rip', 'T', 'amb', 'spot', 'reach', 'band', 'liquid', 'glow', 'flash']) U[n] = gl.getUniformLocation(P, n);
    gl.uniform1i(U.A, 0); gl.uniform1i(U.D, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); return true;
  }
  let light0 = false;   // a phone that can't keep up (see below)
  function size() {
    W = bg.clientWidth; H = bg.clientHeight; const k = Math.min(devicePixelRatio || 1, TOUCH ? (home ? (light0 ? 1 : 1.25) : 1.6) : 1.5, Math.sqrt(3.4e6 / (W * H)));
    c.width = Math.round(W * k); c.height = Math.round(H * k); if (gl) { gl.viewport(0, 0, c.width, c.height); gl.uniform2f(U.res, W, H); }
  }
  // no webgl: the letters as a still picture (redrawn when the screen or the brightness changes)
  function flat() { const g = c.getContext('2d'); if (!g) return; g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.globalAlpha = lit ? 1 : home ? 0.17 : 0.85;
    for (const l of L) g.drawImage(im, l.x, l.y, l.w, l.h, l.tx - l.w * l.ts / 2, l.ty - l.h * l.ts / 2, l.w * l.ts, l.h * l.ts); }

  /* --- every frame --- */
  const rips = [[0, 0, 9, 0], [0, 0, 9, 0], [0, 0, 9, 0]], light = { x: innerWidth * 0.5, y: innerHeight * 0.4, tx: innerWidth * 0.5, ty: innerHeight * 0.4 };
  let ripN = 0, last = 0, amb = 0, spot = 0, flash = 0, lit = false, kick = 0, touched = 0, tilt = 0, scrollV = 0, lastY = scrollY, t00 = performance.now(), hot = 0, bandFrom = -1e4;
  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), T = (now - t00) / 1000; last = now;
    const lv = music.bands(), loud = home ? 1 : 0.8, ease = 1 - Math.exp(-dt * 3), F = home ? feel.tick(now) : null, hold = F ? F.tension : 0;   // hold: a drop is coming, the page holds its breath
    amb += ((lit ? 1 : home ? (0.085 + F.loud * 0.075) * (1 - hold * 0.7) : 0.34) - amb) * (reduce ? 1 : ease); spot += ((lit ? 0.5 : home ? 0.34 : 1.1) - spot) * ease; kick *= Math.exp(-dt * 7); flash *= Math.exp(-dt * 5);
    if (TOUCH && now - touched > 1600 || !TOUCH && !home && !touched) { light.tx = W * (0.5 + 0.38 * Math.sin(T * 0.7)); light.ty = viewH * (0.42 + 0.26 * Math.sin(T * 1.13 + 1)); }   // no pointer: the light wanders by itself
    const le = 1 - Math.exp(-dt * 9); light.x += (light.tx - light.x) * le; light.y += (light.ty - light.y) * le;
    const dy = pageY - lastY; lastY = pageY; scrollV += (Math.max(-60, Math.min(60, dy)) - scrollV) * 0.18;
    for (const r of rips) r[2] += dt;
    // a slow band of light crosses the name now and then; on the start screen it comes every few seconds
    const every = home ? 11 : 4.2, ph = (T + 1.6) % every, far = W + H; bandFrom = -400 + ph / 1.7 * (far + 400); if (ph > 2.2 || reduce) bandFrom = -1e5;
    gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(U.T, reduce ? 0 : T); gl.uniform2f(U.light, light.x, light.y); gl.uniform1f(U.reach, Math.max(230, Math.min(W, H) * (home ? 0.42 : 0.5)));
    gl.uniform1f(U.band, bandFrom); gl.uniform1f(U.liquid, reduce ? 0 : 1.4 + Math.abs(scrollV) * 0.28 + kick * 3 + hold * hold * 5); gl.uniform1f(U.glow, home ? 0.5 : 0.95); gl.uniform1f(U.flash, flash); gl.uniform4fv(U.rip, rips.flat());
    const mx = (light.x / W - 0.5) * (home ? 1 : 1.5), my = (light.y / H - 0.5);
    for (const l of L) {
      const b = lv ? lv[(l.i * 2) % 16] / 255 * loud : 0; l.lvl += (b - l.lvl) * (b > l.lvl ? 0.6 : 0.12);   // each letter follows its own slice of the music
      if (reduce) { l.px = l.tx; l.py = l.ty; l.s = l.ts; l.r = 0; }
      else {
        const K = 34, C = 7.4, i = home ? l.i : 0, zz = home ? l.z * Math.min(1, l.ts * 1.3) : 0.35, fx = l.tx + Math.sin(T * 0.31 + i * 1.7) * 7 * zz - mx * 34 * zz, fy = l.ty + Math.cos(T * 0.27 + i * 2.3) * 7 * zz - my * 26 * zz + (home ? scrollV * l.z * 0.9 : 0), fr = home ? Math.sin(T * 0.23 + l.i) * 0.018 + scrollV * 0.0007 * (l.i % 2 ? 1 : -1) : 0;   // on the start screen they all drift as one, so they stay in line
        l.vx += ((fx - l.px) * K - l.vx * C) * dt; l.vy += ((fy - l.py) * K - l.vy * C) * dt; l.vs += ((l.ts - l.s) * K - l.vs * C) * dt; l.vr += ((fr - l.r) * K - l.vr * C) * dt;
        l.px += l.vx * dt; l.py += l.vy * dt; l.s += l.vs * dt; l.r += l.vr * dt;
      }
      const s = Math.max(0.01, l.s) * (1 + l.lvl * (home ? 0.07 : 0.03) + kick * 0.02 - hold * 0.09);
      gl.uniform1f(U.amb, amb * (1 + l.lvl * 0.9)); gl.uniform1f(U.spot, spot); gl.uniform2f(U.size, l.w, l.h); gl.uniform4f(U.pos, l.px, l.py, s, l.r); gl.uniform4f(U.box, l.x / 2048, l.y / 1024, l.w / 2048, l.h / 1024); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  let skip = false, seen = 0, late = 0, before = 0;
  // phones and tablets only: does the screen keep up? more than 4 in 10 late pictures, twice in a row, and it gets the light version (glass.css): ready-made glass everywhere and coarser letters
  function watch(now) {
    const d = now - before; before = now; if (light0 || !home || now < hot || d > 400 || document.body.classList.contains('entering')) return;
    seen++; if (d > 24) late++; if (seen < 120) return; watch.bad = late > seen * 0.4 ? (watch.bad || 0) + 1 : 0; seen = late = 0;
    if (watch.bad > 1) { light0 = true; document.documentElement.classList.add('lite'); size(); }
  }
  function loop(now) {
    requestAnimationFrame(loop); if (document.hidden || !gl) return; if (TOUCH) watch(now);
    // full speed on the start screen and just after a touch; half speed behind the page, to save the battery
    skip = !skip; if (home && now > hot && skip && now - last < 30) return; if (reduce && now - last < 200 && now > hot) return; draw(now);
  }
  function ripple(x, y, power) { rips[ripN++ % 3] = [x, y, 0, power]; hot = performance.now() + 1600; }
  function push(x, y, f) { if (reduce) return; for (const l of L) { const dx = l.px - x, dy = l.py - y, d = Math.hypot(dx, dy) || 1, k = f * Math.exp(-d / 260); l.vx += dx / d * k; l.vy += dy / d * k; l.vr += (l.i % 2 ? 1 : -1) * k * 0.0016; } }

  /* --- input --- */
  addEventListener('pointermove', (e) => { touched = performance.now(); light.tx = e.clientX; light.ty = e.clientY; if (!home) hot = touched + 500; }, { passive: true });
  addEventListener('pointerdown', (e) => { touched = performance.now(); light.tx = e.clientX; light.ty = e.clientY; if (!home) return; const free = !(e.target.closest && e.target.closest('a, button, input, .card, .board, .collage-wrap, .clip, .screen-v')); ripple(e.clientX, e.clientY, free ? 1 : 0.35); if (free) push(e.clientX, e.clientY, 420); }, { passive: true });
  addEventListener('pointercancel', () => { if (home) hot = 0; }, { passive: true });   // the finger is scrolling the page, not playing with the letters: back to half speed
  let rw = innerWidth, rh = innerHeight, rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {   // a phone's address bar sliding away isn't a new shape
    if (!live) return; if (innerWidth === rw && Math.abs(innerHeight - rh) < 130 && home) return; rw = innerWidth; rh = innerHeight; size(); hot = performance.now() + 2000; layout(!gl); if (!gl) flat(); }, 120); });

  /* --- sparkles pop on the letters' shiniest spots --- */
  setInterval(() => {
    if (document.hidden || !live || art.querySelectorAll('.bg-spark').length > (reduce ? 2 : 5)) return;
    const l = L[Math.floor(Math.random() * 9)], q = l.shine[Math.floor(Math.random() * 5)], s = document.createElement('i'), x = l.px + (q[0] - 0.5) * l.w * l.s, y = l.py + (q[1] - 0.5) * l.h * l.s; if (x < 0 || x > W || y < 0 || y > H) return;
    s.className = 'bg-spark'; s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.setProperty('--s', Math.round(rand(20, 52)) + 'px'); if (reduce) setTimeout(() => s.remove(), 6000); else s.addEventListener('animationend', () => s.remove()); art.appendChild(s);   // calm mode: a few still ones
  }, reduce ? 2400 : 620);
  onBeat(() => { if (playing) kick = 1; });

  let loaded = 0; const up = () => { if (++loaded < 2) return; try { setup(); } catch (e) { gl = null; } live = true; size(); layout(true); if (gl) requestAnimationFrame(loop); else flat(); bg.classList.add('on'); };
  for (const p of [im, dm]) p.onload = () => (p.decode ? p.decode().then(up, up) : up()); im.src = 'img/chrome.webp'; dm.src = 'img/chrome-depth.webp';
  c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; }); c.addEventListener('webglcontextrestored', () => { try { setup(); size(); } catch (e) {} });

  return {
    // the start: a wave runs out from your finger, the letters are thrown apart, and they settle behind the page
    enter(x, y) {
      home = true; if (!live) return; rw = innerWidth; rh = innerHeight; layout(!gl); if (!gl) { flat(); return; } if (reduce) return;
      ripple(x, y, 2.4); flash = 0.75; hot = performance.now() + 3200; if (TOUCH) setTimeout(() => { if (gl) { size(); draw(performance.now()); } }, 3300);   // behind the page they're dim, so phones draw them a bit coarser
      for (const l of L) { const dx = l.px - x, dy = l.py - y, d = Math.hypot(dx, dy) || 1; l.vx += dx / d * rand(900, 1700); l.vy += dy / d * rand(700, 1300) + rand(-200, 200); l.vr += rand(-7, 7); l.vs += l.s * rand(1.5, 4); }
    },
    tap(x, y) { if (!live || reduce) return; ripple(x, y, 1.6); flash = 0.35; },   // the first press on the start screen
    // the biggest moment of a song: they were pulled in, now they fly apart
    drop() {
      if (!live || !gl || !home || reduce) return; const x = W / 2, y = innerHeight * 0.45; ripple(x, y, 1.7); flash = 0.26; hot = performance.now() + 2600; push(x, y, 900);
      for (const l of L) { l.vs += l.s * 1.9; l.vr += rand(-1.6, 1.6); }
    },
    lit(on) { lit = on; hot = performance.now() + 1600; if (!gl && live) flat(); if (on && !reduce) { ripple(W / 2, H / 2, 1.4); flash = 0.5; } },
    get state() { return { gl: !!gl, live, home, W, H, L, rows: new Set(L.map((l) => Math.round(l.ty / 60))).size }; },
  };
})();
