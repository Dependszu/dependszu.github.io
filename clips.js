// dependszu.vhs — the clips: the tabs on top, and the small screens you can play with.
// uses tape.js's helpers ($, rand, pick, sfx, egg, reduce, TOUCH)
'use strict';
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

/* ---------- the tabs ---------- */
(() => {
  const bar = $('#tabs'), drop = bar.querySelector('i'), btns = [...bar.querySelectorAll('button')], clips = [...document.querySelectorAll('.clip')];
  let x = 0, w = 0, vx = 0, vw = 0, tx = 0, tw = 0, last = 0, run = false;
  const put = () => { drop.style.transform = `translateX(${x.toFixed(1)}px)`; drop.style.width = w.toFixed(1) + 'px'; };
  function aim(jump) { const b = btns.find((q) => q.getAttribute('aria-pressed') === 'true'); tx = b.offsetLeft; tw = b.offsetWidth; if (jump || reduce) { x = tx; w = tw; vx = vw = 0; put(); } else if (!run) { run = true; last = performance.now(); requestAnimationFrame(step); } }
  function step(now) { const dt = Math.min(0.03, (now - last) / 1000); last = now;   // a soft spring: it runs a little past, then settles
    vx += ((tx - x) * 260 - vx * 22) * dt; vw += ((tw - w) * 260 - vw * 22) * dt; x += vx * dt; w += vw * dt; put();
    if (Math.abs(tx - x) + Math.abs(tw - w) + Math.abs(vx) * 0.05 > 0.4) requestAnimationFrame(step); else { x = tx; w = tw; put(); run = false; } }
  btns.forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    btns.forEach((q) => q.setAttribute('aria-pressed', q === b)); aim(); if (!reduce) replay(drop, 'go'); sfx.tick(btns.indexOf(b));
    let n = 0; clips.forEach((c) => { c.hidden = b.dataset.k !== 'all' && c.dataset.k !== b.dataset.k; c.classList.remove('pop'); if (!c.hidden && !reduce) { void c.offsetWidth; c.style.animationDelay = n++ * 45 + 'ms'; c.classList.add('pop'); } });
  }));
  clips.forEach((c) => c.addEventListener('animationend', (e) => { if (e.target === c) c.classList.remove('pop'); }));
  new ResizeObserver(() => aim(true)).observe(bar); if (document.fonts) document.fonts.ready.then(() => aim(true));
})();
// the pets are grey like the page. their colors come out while you point at them, or after a tap on a phone
document.querySelectorAll('.clip[data-k="pets"]').forEach((c) => {
  let t = 0; c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') c.classList.add('color'); }); c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') c.classList.remove('color'); });
  c.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; c.classList.add('color'); clearTimeout(t); t = setTimeout(() => c.classList.remove('color'), 6000); }, true);   // true: hears it before the pet itself does, who keeps her taps to herself
});

/* ---------- tiana: tap her, or pick her up and let go ---------- */
(() => {
  const box = $('.s-tiana'), pet = $('#t-pet'), art = pet.querySelector('i'), say = $('#t-say'), POSE = { idle: 0, smug: 1, cross: 2, happy: 3, fall: 4, sleep: 5, walk: 6, wow: 7, jump: 3 };
  let x = 0, y = 0, vx = 0, vy = 0, W = 0, room = 0, grab = null, run = 0, face = 1, seen = false, sayT = 0, poseT = 0, quiet = performance.now(), taps = 0, top = 0;
  const put = () => { pet.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
  const pose = (p, ms) => { clearTimeout(poseT); cur = p; paint(); wake(); art.style.backgroundPositionX = POSE[p] / 7 * 100 + '%'; art.style.transform = p === 'walk' || p === 'smug' ? `scaleX(${face})` : ''; if (ms) poseT = setTimeout(() => pose('idle'), ms); };
  const talk = (t) => { say.textContent = t; say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 2400); };
  // her headphones: pictures made from the pet itself (topics/personal-website/tiana_pet.py in the notebook), drawn on a canvas inside her. M: where each move starts
  const M = { nod: 0, groove: 24, hands: 48, on: 72, smug: 77, cross: 78, happy: 79, jump: 80, walk: 81 }, PER = 12, ACROSS = 12, CW = 216, CH = 274, LOUD = 0.4;   // PER: pictures for each beat. LOUD: from here she dances instead of nodding
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), sheet = new Image(); cv.width = CW; cv.height = CH; art.append(cv);
  let cur = 'idle', move = 'nod', hp = 0, ready = null, shown = -1, raf = 0, last = 0, dropAt = -1e9;   // hp: how far the headphones are on, 0 to 1
  function load() { if (sheet.src) return; sheet.src = 'img/pet-tiana-music.webp?v=1'; sheet.decode().then(() => window.createImageBitmap ? createImageBitmap(sheet) : sheet).then((b) => { ready = b; wake(); }).catch(() => sheet.removeAttribute('src')); }   // unpacked once and kept, so drawing her never makes the page hiccup. didn't arrive? it asks again the next time she comes near
  function cell() {   // which picture to show right now, or -1 for the normal ones
    if (cur === 'fall' || cur === 'wow' || cur === 'sleep') hp = 0;
    if (hp <= 0) return -1; if (cur === 'idle' && hp < 1) return M.on + Math.min(4, Math.floor(hp * 5)); if (cur !== 'idle' && hp < 0.5) return -1;
    const s = SONGS[song], b = (music.time - (s.start || 0)) / 60 * s.bpm, two = b - 2 * Math.floor(b / 2);   // two beats make one full sway
    if (cur === 'idle') return reduce ? M.nod + 2 * PER - 1 : M[move] + Math.min(2 * PER - 1, Math.floor(two * PER));
    return cur === 'walk' ? M.walk + (playing ? Math.min(3, Math.floor(Math.exp(-(two % 1) * 420 / s.bpm) * 4)) : 0) : M[cur];
  }
  function paint() { const k = cell(); if (k === shown) return; shown = k; art.classList.toggle('tunes', k >= 0); if (k < 0) return; g.clearRect(0, 0, CW, CH); g.drawImage(ready, k % ACROSS * CW, Math.floor(k / ACROSS) * CH, CW, CH, 0, 0, CW, CH); }
  function frame(now) {
    const on = ready && (playing || (starting && hp > 0)); feel.tick(now); hp = Math.min(1, Math.max(0, hp + (on ? 1 : -1) * Math.min(0.05, (now - last) / 1000) / 0.3)); last = now; paint();
    raf = seen && (on || hp > 0) ? requestAnimationFrame(frame) : 0;   // sleeps when she's out of sight or there's nothing to hear
  }
  function wake() { if (raf || reduce || !seen || !ready) return; last = performance.now(); raf = requestAnimationFrame(frame); }
  new IntersectionObserver((es) => { if (es[es.length - 1].isIntersecting) load(); }, { rootMargin: '900px' }).observe(box);
  function fit() { W = box.clientWidth - pet.offsetWidth; room = -(pet.offsetTop + pet.offsetHeight * 0.1); x = Math.min(Math.max(x || W / 2, 0), W); y = Math.max(y, room); put(); }
  new ResizeObserver(fit).observe(box);
  const stop = () => { run++; pet.classList.remove('walk'); };
  function walk() { stop(); const my = run, to = rand(0, W), dir = to > x ? 1 : -1; face = dir; pose('walk'); pet.classList.add('walk'); let t = performance.now();
    (function go(now) { if (my !== run) return; const dt = Math.min(0.04, Math.max(0, (now - t) / 1000)); t = now; x += dir * dt * 46; put(); if ((to - x) * dir > 0) requestAnimationFrame(go); else { stop(); pose('idle'); } })(t); }
  function fall(how = 'fall') { stop(); const my = run; let t = performance.now(); pose(how);
    (function go(now) { if (my !== run) return; const dt = Math.min(0.04, Math.max(0, (now - t) / 1000)); t = now; vy += 2300 * dt; x += vx * dt; y += vy * dt; if (y < room) { y = room; vy = Math.max(0, vy); } top = Math.min(top, y);
      if (x < 0 || x > W) { x = Math.min(Math.max(x, 0), W); vx *= -0.5; }
      if (y >= 0) { y = 0; put(); const high = top < room * 0.55; vx = vy = 0; if (!reduce) replay(pet, 'land'); sfx.thock(0.5);
        if (high) { pose('cross', 2600); talk(pick(['...real funny.', 'my hat. mind the hat.', 'you owe me a dance for that.'])); egg('drop'); } else pose('idle'); return; }
      put(); requestAnimationFrame(go); })(t); }
  pet.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); quiet = performance.now(); stop(); grab = { x: e.clientX, y: e.clientY, ox: x, oy: y, moved: false, t: quiet, lx: e.clientX, ly: e.clientY }; vx = vy = 0; pet.setPointerCapture(e.pointerId); });
  pet.addEventListener('pointermove', (e) => { if (!grab) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; if (!grab.moved && Math.hypot(dx, dy) < 6) return;
    if (!grab.moved) { grab.moved = true; pose('wow'); } const now = performance.now(), dt = Math.max(0.008, (now - grab.t) / 1000);
    vx = vx * 0.5 + (e.clientX - grab.lx) / dt * 0.5; vy = vy * 0.5 + (e.clientY - grab.ly) / dt * 0.5; grab.t = now; grab.lx = e.clientX; grab.ly = e.clientY;
    x = Math.min(Math.max(grab.ox + dx, 0), W); y = Math.min(0, Math.max(room, grab.oy + dy)); put(); });
  const drop = () => { if (!grab) return; const g = grab; grab = null; quiet = performance.now();
    if (g.moved) { const c = (v) => Math.max(-900, Math.min(900, v)); if (quiet - g.t > 90) vx = vy = 0; vx = c(vx); vy = c(vy); top = y; fall(); return; }
    if (y < 0) { top = y; fall(); return; }
    tap(); };
  pet.addEventListener('pointerup', drop); pet.addEventListener('pointercancel', drop);
  pet.addEventListener('click', (e) => { if (e.detail === 0) tap(); });   // keyboard
  function tap() { stop(); const p = ['happy', 'smug', 'cross'][taps++ % 3]; pose(p, 2400); if (!reduce) replay(pet, 'land'); sfx.tick(taps);
    talk({ happy: pick(['well, howdy.', 'hey, you.']), smug: pick(["i know. i'm cute.", 'took you long enough.']), cross: pick(['hands off the hat.', 'one more poke. try me.']) }[p]); }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(box);
  // while a song plays she listens, just like the pet on the desktop: headphones on, the rings flash and she nods on every beat. loud parts make her dance.
  // when the music stops they come off, and she's not amused
  let dancing = false, saidAt = -1e9;
  onBeat((n) => {
    if (reduce) { hp = playing && ready ? 1 : 0; paint(); return; }   // calm mode: she wears them, but stands still
    const now = performance.now();
    if (!playing) { if (dancing && !starting) { dancing = false; if (seen && !grab && y === 0) { stop(); pose('cross', 2600); talk(pick(['hey. i was dancing.', 'who touched the music.', 'put that back on.'])); } } return; }
    if (!seen || grab || y < 0 || document.hidden) return; quiet = now; wake();
    if (!dancing) { dancing = true; if (cur === 'sleep') pose('idle'); if (now - saidAt > 45000) { saidAt = now; talk(pick(["oh, now we're talkin'.", 'turn it up, partner.', 'headphones on. hat stays on too.', 'there we go. too quiet in here.'])); } }
    if (pet.classList.contains('walk')) return;
    const k = n % 32, hot = (now - dropAt) / 60000 * SONGS[song].bpm; if (k === 28 && hot > 16 && !say.classList.contains('on')) { walk(); return; }
    const next = hot < 16 ? (hot < 8 ? 'hands' : 'groove') : feel.loud > LOUD && (k < 16 || k > 19) ? (k > 7 && k < 16 ? 'hands' : 'groove') : 'nod';   // eight beats of each, like the pet
    if (next !== move) { move = next; if (cur === 'idle') replay(pet, 'bop'); }
  });
  if (!reduce) feel.onDrop((now) => { dropAt = now; move = 'hands'; if (!seen || grab || y < 0) return; stop(); vx = 0; vy = -Math.sqrt(4600 * Math.abs(room) * 0.42); y = top = -0.01; fall('jump'); });   // the drop: she jumps (never high enough to lose her hat)
  setInterval(() => { if (!seen || grab || y < 0 || playing || reduce || document.hidden || say.classList.contains('on')) return; if (performance.now() - quiet > 26000) { stop(); pose('sleep'); if (Math.random() < 0.25) quiet = performance.now(); return; } if (Math.random() < 0.6) walk(); else pose(pick(['smug', 'idle', 'idle']), 2200); }, 3600);
})();

/* ---------- verity: poke him, then stop ---------- */
(() => {
  const box = $('.s-verity'), ball = $('#v-pet'), art = ball.querySelector('i'), chat = $('#v-chat'), tall = $('#v-tall'); let n = 0, mad = false, calmT = 0, chatT = 0, seen = false;
  const mood = (i) => { art.style.backgroundPositionX = i * 25 + '%'; }, talk = (t, ms = 2600) => { chat.textContent = '<verity> ' + t; clearTimeout(chatT); chatT = setTimeout(() => { chat.textContent = ''; }, ms); };
  ball.addEventListener('click', () => {
    if (mad) { talk('...'); return; } n++; clearTimeout(calmT); if (!reduce) replay(ball, 'hop'); sfx.thock(0.4);
    if (n < 3) { mood(1); talk(n === 1 ? 'hi :)' : 'hehe. hi again.'); } else if (n < 6) { mood(3); talk(['ok. that is enough.', 'please stop.', 'last warning.'][n - 3]); }
    else { mad = true; mood(4); if (!reduce) ball.classList.add('mad'); talk('you never listen.', 5000); sfx.crunch(0.8); setTimeout(() => tall.classList.add('on'), 700); egg('temper');
      setTimeout(() => { tall.classList.remove('on'); ball.classList.remove('mad'); mad = false; n = 0; mood(0); talk('sorry about him. :)'); }, 5200); return; }
    calmT = setTimeout(() => { n = 0; mood(0); }, 4200);
  });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(box);
  setInterval(() => { if (seen && !n && !mad && !reduce) { mood(2); setTimeout(() => { if (!n && !mad) mood(0); }, 130); } }, 3300);
})();

/* ---------- the two themes ---------- */
(() => {
  const box = $('.s-dc'), keys = [...box.querySelectorAll('button')];
  keys.forEach((b) => b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); sfx.blip(on ? 380 : 620);
    const all = keys.every((q) => q.getAttribute('aria-pressed') === 'true'); box.classList.toggle('dnd', all); if (all) egg('signal'); }));
  const cl = $('.s-cl'), line = $('#cl-line'), SAY = ['make it look cooler.', 'even cooler.', 'blow my mind.'], ANS = ['done. it looks cooler.', 'done. it is now even cooler.', "you're absolutely right."]; let i = 0, busy = false;
  $('#cl-send').addEventListener('click', () => { if (busy) return; busy = true; const k = i++ % 3; cl.classList.remove('done'); cl.classList.add('busy'); line.textContent = 'thinking...'; sfx.tick(k);
    setTimeout(() => { cl.classList.remove('busy'); cl.classList.add('done'); line.textContent = ANS[k]; sfx.blip(760); if (k === 2) egg('prompt'); setTimeout(() => { cl.classList.remove('done'); line.textContent = SAY[(k + 1) % 3]; busy = false; }, 2000); }, 1500); });
})();

/* ---------- aura: three quick hits. obs: save it when the buffer is full ---------- */
(() => {
  const dot = $('#aim'); let hits = 0, t = 0;
  dot.addEventListener('click', () => { hits++; dot.classList.add('hit'); sfx.crunch(0.5); clearTimeout(t); t = setTimeout(() => { hits = 0; }, 1800);
    setTimeout(() => { dot.classList.remove('hit'); dot.style.left = rand(24, 88) + '%'; dot.style.top = rand(42, 58) + '%'; }, 130); if (hits === 3) { hits = 0; egg('aim'); } });
  const save = $('#save'), text = save.textContent, born = Date.now(); let back = 0, n = 0;
  save.addEventListener('click', () => { const s = Math.min(60, Math.floor((Date.now() - born) / 1000)); if (s >= 60) { save.textContent = `clip ${String(++n).padStart(3, '0')} saved`; sfx.blip(900); egg('replay'); } else { save.textContent = `only ${s}s so far`; sfx.blip(300); } clearTimeout(back); back = setTimeout(() => { save.textContent = text; }, 1900); });
})();
