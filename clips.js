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
  c.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; c.classList.add('color'); clearTimeout(t); t = setTimeout(() => c.classList.remove('color'), 6000); });
});

/* ---------- tiana: tap her, or pick her up and let go ---------- */
(() => {
  const box = $('.s-tiana'), pet = $('#t-pet'), art = pet.querySelector('i'), say = $('#t-say'), POSE = { idle: 0, smug: 1, cross: 2, happy: 3, fall: 4, sleep: 5, walk: 6, wow: 7 };
  let x = 0, y = 0, vx = 0, vy = 0, W = 0, room = 0, grab = null, run = 0, face = 1, seen = false, sayT = 0, poseT = 0, quiet = performance.now(), taps = 0, top = 0;
  const put = () => { pet.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
  const pose = (p, ms) => { clearTimeout(poseT); art.style.backgroundPositionX = POSE[p] / 7 * 100 + '%'; art.style.transform = p === 'walk' || p === 'smug' ? `scaleX(${face})` : ''; if (ms) poseT = setTimeout(() => pose('idle'), ms); };
  const talk = (t) => { say.textContent = t; say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 2400); };
  function fit() { W = box.clientWidth - pet.offsetWidth; room = -(pet.offsetTop + pet.offsetHeight * 0.1); x = Math.min(Math.max(x || W / 2, 0), W); y = Math.max(y, room); put(); }
  new ResizeObserver(fit).observe(box);
  const stop = () => { run++; pet.classList.remove('walk'); };
  function walk() { stop(); const my = run, to = rand(0, W), dir = to > x ? 1 : -1; face = dir; pose('walk'); pet.classList.add('walk'); let t = performance.now();
    (function go(now) { if (my !== run) return; const dt = Math.min(0.04, Math.max(0, (now - t) / 1000)); t = now; x += dir * dt * 46; put(); if ((to - x) * dir > 0) requestAnimationFrame(go); else { stop(); pose('idle'); } })(t); }
  function fall() { stop(); const my = run; let t = performance.now(); pose('fall');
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
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(box);
  // while a song plays she dances: a step on every beat, a new move every four, then a little walk or a breather. stop the music and she's not amused
  let dancing = false;
  if (!reduce) onBeat((n) => {
    if (!playing) { if (dancing && !starting) { dancing = false; if (seen && !grab && y === 0) { stop(); pose('cross', 2600); talk(pick(['hey. i was dancing.', 'who touched the music.', 'put that back on.'])); } } return; }
    if (!seen || grab || y < 0 || document.hidden) return; dancing = true; quiet = performance.now(); if (say.classList.contains('on') || pet.classList.contains('walk')) return;
    const step = n % 16; if (step === 12 && Math.random() < 0.6) { walk(); return; } if (step > 11) { if (step === 12) pose('idle'); return; }
    pose(['happy', 'smug', 'happy'][step >> 2]); face = step & 1 ? -1 : 1; art.style.transform = `scaleX(${face})`; replay(pet, 'bop');
  });
  if (!reduce) feel.onDrop(() => { if (!seen || grab || y < 0) return; stop(); vx = 0; vy = -Math.sqrt(4600 * Math.abs(room) * 0.42); y = top = -0.01; fall(); });   // the drop: she jumps (never high enough to lose her hat)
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
