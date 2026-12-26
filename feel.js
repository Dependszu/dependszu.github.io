// dependszu.vhs — the page listens. everything in here moves with the real sound of the song that's playing: the titles and the strings
// under them, the photos, the glass, the ticks on the left and verity. bg.js, clips.js and games3d.js read the same numbers.
// it also knows the big moments ("drops") of every song ahead of time, so the page can hold its breath just before one and let go on it.
'use strict';

const feel = (() => {
  // lv: 16 levels, deep to bright, smoothed. low / mid / high: groups of those. loud: is this a quiet or a loud part? all 0 to 1
  // tension: climbs from 0 to 1 in the four beats before a drop. left: beats to go. dropAt: when the last one hit
  const F = { lv: new Float32Array(16), low: 0, mid: 0, high: 0, loud: 0, tension: 0, left: 0, dropAt: -1e9 }, calls = []; let last = 0, was = -1;
  const mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += F.lv[i]; return s / (b - a); };
  F.onDrop = (fn) => calls.push(fn);
  F.tick = (now) => {   // whoever draws first in a frame works the numbers out, the rest just read them
    if (now - last < 4) return F; const dt = Math.min(0.1, (now - last) / 1000), b = music.bands(), up = 1 - Math.exp(-dt * 34), down = 1 - Math.exp(-dt * 8); last = now;
    for (let i = 0; i < 16; i++) { const v = b[i] / 255; F.lv[i] += (v - F.lv[i]) * (v > F.lv[i] ? up : down); }
    F.low = mean(0, 3); F.mid = mean(3, 9); F.high = mean(9, 16); F.loud += ((playing ? F.low * 0.5 + mean(0, 16) * 0.7 : 0) - F.loud) * (1 - Math.exp(-dt * 1.1));
    if (!playing) { F.tension = 0; F.left = 0; was = -1; return F; }
    const t = music.time, beat = 60 / SONGS[song].bpm, d = music.drops.find((x) => x > t), far = d === undefined ? 99 : (d - t) / beat;
    F.tension = far < 4 ? 1 - far / 4 : 0; F.left = far < 4 ? Math.ceil(far) : 0;
    if (was >= 0 && t > was && t - was < 0.5 && music.drops.some((x) => x > was && x <= t) && now - F.dropAt > 2500) { F.dropAt = now; for (const fn of calls) fn(now); }   // a jump in the song doesn't count, only playing through it
    was = t; return F;
  };
  return F;
})();

/* ---------- the drop button in the player, and the countdown next to the tempo ---------- */
(() => {
  const b = $('#k-drop'), tempo = $('#tempo'), n = $('#drop-in'); let shown = 0;
  // jumps to four beats before the next big moment, so you get the build-up too. after the last one it starts over with the first
  b.addEventListener('click', () => {
    const lead = 240 / SONGS[song].bpm, d = music.drops.find((x) => x > music.time + lead + 0.3) || music.drops[0]; if (d === undefined) return;
    music.seek(Math.max(0, d - lead)); if (!playing) { play(); render(); } beatAgain();
  });
  setInterval(() => { const none = !music.drops.length; if (b.hidden !== none) b.hidden = none; }, 400);
  onBeat(() => setTimeout(count, 20)); setInterval(count, 120);
  function count() { if (!playing && !shown) return; const k = feel.tick(performance.now()).left; if (k === shown) return; shown = k; n.hidden = !k; tempo.hidden = !!k; n.textContent = 'drop ' + k; }
})();

/* ---------- everything that moves ---------- */
if (!reduce) (() => {
  const see = (el, fn, room) => new IntersectionObserver((es) => { fn(es[es.length - 1].isIntersecting); wake(); }, { rootMargin: room || '0px' }).observe(el);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), F = feel;

  /* --- the titles: every letter rides its own slice of the sound, and the line under it is a string --- */
  // a real string: twelve ways to swing at once, each one kept going by its own part of the song. pluck it and it rings.
  // the bright part and the bead show how far the song is, the small marks are the drops. drag the bead to move through the song
  const N = 12, P = 72, SIN = Array.from({ length: N }, (_, n) => Float32Array.from({ length: P + 1 }, (_, i) => Math.sin((n + 1) * Math.PI * i / P))), TURN = Array.from({ length: N }, (_, n) => (n + 1) * Math.PI * 2 * 1.55);
  let dragged = 0;
  const strings = [...document.querySelectorAll('.chapter')].map((h, id) => {
    const text = h.querySelector('span'), word = text.textContent, c = document.createElement('canvas'); h.setAttribute('aria-label', word); text.setAttribute('aria-hidden', 'true'); text.textContent = '';
    const L = [...word].map((ch) => { const b = document.createElement('b'); b.textContent = ch; text.append(b); return { b, y: 0, v: 0 }; });
    c.className = 'string'; c.setAttribute('aria-hidden', 'true'); h.append(c); h.classList.add('strung');
    const s = { h, id, L, c, g: c.getContext('2d'), a: new Float32Array(N), b: new Float32Array(N), y: new Float32Array(P + 1), W: 0, H: 0, k: 1, seen: false, hold: null, bead: -1, near: 0, moving: false };
    const size = () => { s.k = Math.min(2, devicePixelRatio || 1); s.W = c.clientWidth; s.H = c.clientHeight; c.width = Math.round(s.W * s.k); c.height = Math.round(s.H * s.k); wake(); };
    new ResizeObserver(size).observe(c); see(h, (v) => { s.seen = v; h.classList.toggle('ringing', v); }, '60px 0px');
    const at = (e) => { const r = c.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(e.clientY - r.top - r.height / 2, -r.height / 2 + 3, r.height / 2 - 3)]; };
    const beadX = () => (music.dur ? music.time / music.dur : 0); let ly = 0, lx = 0;
    c.addEventListener('pointerdown', (e) => {
      if (e.button) return; const [x, y] = at(e); c.setPointerCapture(e.pointerId); wake();
      if (Math.abs(x - beadX()) * s.W < (e.pointerType === 'mouse' ? 14 : 26)) { s.bead = x; lx = x; dragged = 0; c.classList.add('drag'); } else { s.hold = [clamp(x, 0.03, 0.97), Math.abs(y) < 5 ? 11 * (Math.random() < 0.5 ? -1 : 1) : y]; }
    });
    c.addEventListener('pointermove', (e) => {
      const [x, y] = at(e); wake();
      if (s.bead >= 0) {   // moving through the song: it catches on the marks, and sounds like tape under your finger
        s.bead = x; for (const d of music.drops) if (Math.abs(d / music.dur - x) * s.W < 7) s.bead = d / music.dur;
        const go = Math.abs(x - lx); if (go * s.W > 2) { sfx.scratch(Math.min(1, go * 14)); dragged += go; lx = x; if (dragged > 2) egg('scratch'); } return;
      }
      if (s.hold) { s.hold = [clamp(x, 0.03, 0.97), y]; return; }
      if (e.pointerType !== 'mouse') return;
      c.classList.toggle('grab', Math.abs(x - beadX()) * s.W < 14); s.near = 1;
      if (ly && Math.sign(ly) !== Math.sign(y) && y) pluck(s, x, clamp((y - ly) * 1.1, -12, 12)); ly = y;   // the mouse runs across it: it swings, without a sound
    });
    const let_go = (e) => {
      c.classList.remove('drag');
      if (s.bead >= 0) { const t = Math.min(music.dur - 1, s.bead * music.dur); s.bead = -1; if (e.type === 'pointerup') { music.seek(t); beatAgain(); } return; }
      if (!s.hold) return; const [x, y] = s.hold; s.hold = null; pluck(s, x, y); if (e.type === 'pointerup') sfx.pluck(id);   // scrolling over it on a phone stays quiet
    };
    c.addEventListener('pointerup', let_go); c.addEventListener('pointercancel', let_go); c.addEventListener('pointerleave', () => { ly = 0; s.near = 0; });
    return s;
  });
  // pulled to height y at x and let go: a triangle, split into its twelve swings
  function pluck(s, x, y) {
    for (let n = 0; n < N; n++) { const k = n + 1; s.a[n] += 2 * y / (k * k * Math.PI * Math.PI * x * (1 - x)) * Math.sin(k * Math.PI * x) * 0.85; }
    s.L.forEach((l, i) => { l.v -= Math.abs(y) * 15 * Math.exp(-Math.abs((i + 0.5) * l.b.offsetWidth / Math.max(1, s.W) - x) * 5); }); wake();
  }
  function string(s, dt) {
    const { a, b, y, W, k, g } = s, half = s.H / 2; let most = 0;
    for (let n = 0; n < N; n++) {
      const th = TURN[n] * dt, co = Math.cos(th), si = Math.sin(th), fade = Math.exp(-dt * (1.5 + n * 0.32)), A = a[n], B = b[n]; a[n] = (A * co + B * si) * fade; b[n] = (B * co - A * si) * fade;
      const v = F.lv[Math.min(15, Math.floor(n * 1.3))], want = playing ? v * v * (half * 0.85) / (1 + n * 0.26) * (1 - F.tension * 0.85) : 0, r = Math.hypot(a[n], b[n]);   // the song keeps it swinging
      if (r < want) { if (r < 0.05) { const q = Math.random() * 6.3; a[n] = Math.cos(q) * 0.06; b[n] = Math.sin(q) * 0.06; } else { const up = 1 + (want / r - 1) * (1 - Math.exp(-dt * 9)); a[n] *= up; b[n] *= up; } }
      most = Math.max(most, Math.abs(a[n]), Math.abs(b[n]));
    }
    for (let i = 0; i <= P; i++) { let v = 0; for (let n = 0; n < N; n++) v += a[n] * SIN[n][i]; y[i] = clamp(v, -half + 3, half - 3); }
    if (s.hold) { const [hx, hy] = s.hold; for (let i = 0; i <= P; i++) { const x = i / P; y[i] = y[i] * 0.25 + (x < hx ? x / hx : (1 - x) / (1 - hx)) * hy; } }
    const f = s.bead >= 0 ? s.bead : music.dur ? clamp(music.time / music.dur, 0, 1) : 0, yAt = (x) => { const q = x * P, i = Math.min(P - 1, Math.floor(q)); return y[i] + (y[i + 1] - y[i]) * (q - i); };
    g.setTransform(k, 0, 0, k, 0, half * k); g.clearRect(0, -half, W, s.H); g.lineJoin = 'round';
    const line = (x0, x1, flip, w, color) => { g.beginPath(); g.moveTo(x0 * W, yAt(x0) * flip); for (let i = Math.ceil(x0 * P + 0.001); i < x1 * P; i++) g.lineTo(i / P * W, y[i] * flip); g.lineTo(x1 * W, yAt(x1) * flip); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    if (most > 0.4) line(0, 1, -0.8, 1, 'rgba(255,255,255,.13)');   // the blur of a swinging string
    line(f, 1, 1, 1.2, 'rgba(255,255,255,.36)'); if (f > 0.001) line(0, f, 1, 2, 'rgba(255,255,255,.95)');
    g.fillStyle = 'rgba(255,255,255,.7)'; for (const d of music.drops) { const x = d / music.dur; g.fillRect(x * W - 0.75, yAt(x) - 5, 1.5, 10); }
    const bx = clamp(f * W, 5, W - 5), by = yAt(f), big = s.bead >= 0 ? 7 : 4.5; g.beginPath(); g.arc(bx, by, big * 2.1, 0, 7); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill(); g.beginPath(); g.arc(bx, by, big, 0, 7); g.fillStyle = '#fff'; g.fill();
    if (s.bead >= 0 || c_grab(s)) { const t = fmt(f * music.dur) + (music.drops.some((d) => Math.abs(d / music.dur - f) < 0.002) ? ' drop' : ''); g.font = '14px vcr, monospace'; g.textBaseline = 'middle'; const w = g.measureText(t).width, right = bx + 16 + w < W; g.fillStyle = '#000'; g.fillRect(right ? bx + 12 : bx - 16 - w, -9, w + 8, 18); g.fillStyle = '#fff'; g.fillText(t, right ? bx + 16 : bx - 12 - w, 1); }
    s.moving = most > 0.12 || !!s.hold || s.bead >= 0 || s.near > 0;
  }
  const c_grab = (s) => s.near > 0 && s.c.classList.contains('grab');
  function word(s, dt) {
    const n = s.L.length; let busy = false;
    s.L.forEach((l, i) => {
      const v = F.lv[n > 1 ? Math.round(i / (n - 1) * 10) : 0], to = playing ? -Math.pow(v, 1.7) * 24 * (1 - F.tension * 0.8) : 0; l.v += ((to - l.y) * 300 - l.v * 17) * dt; l.y = clamp(l.y + l.v * dt, -46, 8);
      l.b.style.transform = `translateY(${(l.y * 0.01).toFixed(4)}em) scaleY(${(1 - l.y * 0.0045).toFixed(4)})`; if (Math.abs(l.y) + Math.abs(l.v) * 0.05 > 0.15) busy = true;
    });
    return busy;
  }

  /* --- the photos: each one lights up with its own slice of the sound. on a drop the light runs outward from the middle --- */
  let wall = true, wallOn = false; see(wrap, (v) => { wall = v; });
  function photos(now) {
    const hit = (now - F.dropAt) / 1000; wallOn = false;
    layers.forEach((l, i) => {
      if (!l.beat) { l.beat = document.createElement('i'); l.beat.className = 't-beat'; l.el.firstChild.append(l.beat); l.far = Math.hypot((l.r.x + l.r.w / 2) / CW - 0.5, (l.r.y + l.r.h / 2) / CH - 0.5); }
      const v = F.lv[(i * 7) % 16], u = hit - l.far * 0.55; let o = Math.pow(v, 2.2) * 0.62 * (1 - F.tension * 0.7); if (u > 0 && u < 1.1) o = Math.max(o, Math.pow(1 - u / 1.1, 2) * 0.95);
      if (o > 0.004) wallOn = true; l.beat.style.opacity = o.toFixed(3);
    });
  }

  /* --- the glass: its edge glows with the sound, neighbours with different parts of it --- */
  const panes = [...document.querySelectorAll('.collage-wrap .brk, .label, .discord .card-in, .hero-card .card-in, .ab .card-in, .ti-card .card-in, .ti-file, .board, .gm-list, .clip, .mix, .tracks')].map((el, i) => { const p = { el, i, seen: false, o: -1 }; if (!el.matches('.brk')) el.classList.add('hums'); see(el, (v) => { p.seen = v; }); return p; });
  function glass(now) { const hit = Math.max(0, 1 - (now - F.dropAt) / 900); for (const p of panes) if (p.seen) { const v = F.lv[(p.i * 3) % 10], o = Math.max(Math.pow(v, 1.6) * 0.8 * (1 - F.tension * 0.8), hit * hit); if (Math.abs(o - p.o) > 0.008) { p.o = o; p.el.style.setProperty('--hum', o.toFixed(3)); } } }

  /* --- the ticks on the left are a level meter, deep at the top --- */
  const ticks = [...document.querySelectorAll('.rail a')];
  const was = [];   // a tick is only touched when it really moves (each touch makes the browser work out styles again)
  function meter() { ticks.forEach((a, i) => { const k = 1 + Math.pow(F.lv[Math.round(i * 1.8)], 1.5) * 1.9; if (Math.abs(k - (was[i] || 0)) < 0.1 && !(k < 1.03 && was[i] !== 1)) return; was[i] = k < 1.03 ? 1 : k; a.style.setProperty('--k', was[i].toFixed(2)); }); }

  /* --- verity: rocks from side to side on the beat, leaps on a drop --- */
  let hop = 0, hopV = 0; const rock = { from: 0 }; onBeat(() => { rock.from = performance.now(); });
  F.onDrop(() => { hopV = -430; });
  function dance(now, dt) {
    const go = playing && !verity.matches('.held, .fly, .asleep, .angry, .dizzy, .pet, .talk, .hidden-v'); verity.classList.toggle('dance', go || hop < 0);
    hopV += 1500 * dt; hop += hopV * dt; if (hop > 0) { hop = 0; hopV = 0; }
    const u = Math.min(1, (now - rock.from) / BEAT), side = beatN % 2 ? 1 : -1, up = Math.sin(u * Math.PI) * (3 + F.low * 7), w = go ? 1 : 0;
    verity.style.translate = go || hop < 0 ? `${(side * Math.sin(u * Math.PI) * 2.5 * w).toFixed(1)}px ${(hop - up * w).toFixed(1)}px` : ''; verity.style.rotate = go ? `${(side * Math.cos(u * Math.PI) * (3 + F.loud * 7) * (1 - F.tension)).toFixed(1)}deg` : '';
    return hop < 0;
  }

  /* --- the drop: the letters, the strings and the titles are all let go at once --- */
  F.onDrop(() => { letters.drop(); for (const s of strings) if (s.seen) { pluck(s, 0.5, s.H * 0.42); pluck(s, 0.12, -s.H * 0.4); s.L.forEach((l, i) => { l.v -= 480 + 160 * (i % 2); }); } });

  /* --- one clock for all of it. it stops when nothing moves any more --- */
  let raf = 0, last = 0, calm = 0;
  function wake() { calm = 0; if (!raf && booted) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (TOUCH && now - last < 14) return; const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; F.tick(now); let busy = playing;
    for (const s of strings) if (s.seen && s.W) { if (word(s, dt)) busy = true; string(s, dt); if (s.moving) busy = true; }
    if (wall) { photos(now); if (wallOn) busy = true; } glass(now); meter(); if (dance(now, dt)) busy = true; if (F.low + F.high > 0.01) busy = true;
    calm = busy ? 0 : calm + 1; if (calm > 20) { cancelAnimationFrame(raf); raf = 0; }
  }
  onBeat(() => { if (playing) wake(); }); seek.addEventListener('input', wake); seek.addEventListener('change', wake); addEventListener('resize', wake);
})();

/* ---------- what you can't see stands still. endless animations cost the same off screen, and on a phone that was half of all the work ---------- */
if (window.IntersectionObserver) (() => {
  const io = new IntersectionObserver((l) => l.forEach((e) => e.target.classList.toggle('rest', !e.isIntersecting)), { rootMargin: '30% 0px' });   // awake a little before you get there
  document.querySelectorAll('section[data-ch]').forEach((s) => io.observe(s));
})();
