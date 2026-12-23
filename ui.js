// dependszu.vhs — the parts you can touch: the cassette, the song's wave, the title cards, and a few things to find.
// loads after tape.js and uses its helpers ($, rand, sfx, egg, toast, onBeat, goTo...).
'use strict';

/* ---------- the cassette ---------- */
// one drawing, used three times: the start screen, the player, and side b
(() => {
  const teeth = Array.from({ length: 6 }, (_, i) => `<rect x="-3" y="-17" width="6" height="8" transform="rotate(${i * 60})"/>`).join('');
  const reel = (x, side) => `<circle class="pack ${side}" cx="${x}" cy="88" r="34" fill="#171717" stroke="#3d3d3d"/><circle class="pack2 ${side}" cx="${x}" cy="88" r="27" fill="none" stroke="#2b2b2b"/>
    <g transform="translate(${x} 88)"><g class="hub"><g><circle r="19" fill="#e4e4e4"/><circle r="12" fill="#060606"/><g fill="#e4e4e4">${teeth}</g><circle cx="0" cy="-15.5" r="1.6" fill="#060606"/></g></g></g>`;
  const ribs = Array.from({ length: 9 }, (_, i) => `<path d="M${14 + i * 5} 160v28M${326 + i * 5} 160v28"/>`).join('');
  let n = 0;
  const draw = () => { const id = 'cs' + n++; return `<svg class="cas" viewBox="0 0 380 204" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#343434"/><stop offset=".35" stop-color="#1b1b1b"/><stop offset="1" stop-color="#0b0b0b"/></linearGradient>
    <clipPath id="${id}w"><rect x="17" y="44" width="104" height="88" rx="5"/><rect x="259" y="44" width="104" height="88" rx="5"/></clipPath></defs>
    <path d="M6 1h368l5 5v192l-5 5H6l-5-5V6z" fill="url(#${id})" stroke="#686868"/>
    <path d="M7 3.5h366" stroke="#a8a8a8" stroke-width="1.2" opacity=".7"/><path d="M8 148h364" stroke="#000"/><path d="M8 149.4h364" stroke="#3a3a3a"/>
    <g stroke="#000" stroke-width="2">${ribs}</g>
    <rect x="17" y="44" width="104" height="88" rx="5" fill="#050505"/><rect x="259" y="44" width="104" height="88" rx="5" fill="#050505"/>
    <g clip-path="url(#${id}w)">${reel(69, 'l')}${reel(311, 'r')}<path d="M17 44h60l-46 88h-14zM259 44h60l-46 88h-14z" fill="#fff" opacity=".05"/></g>
    <rect x="17" y="44" width="104" height="88" rx="5" fill="none" stroke="#4c4c4c"/><rect x="259" y="44" width="104" height="88" rx="5" fill="none" stroke="#4c4c4c"/>
    <rect x="130" y="24" width="120" height="116" fill="#e6e6e6"/><path d="M130 100h120M130 118h120" stroke="#a9a9a9"/><rect x="130" y="24" width="120" height="9" fill="#111"/>
    <text x="190" y="76" text-anchor="middle" font-size="29" fill="#0a0a0a">dependszu</text><text class="cas-song" x="190" y="113" text-anchor="middle" font-size="9" fill="#333"></text><text class="cas-song" x="190" y="131" text-anchor="middle" font-size="9" fill="#666">sp · t-120</text>
    <path d="M140 203l8-26h84l8 26z" fill="#121212" stroke="#4a4a4a"/><circle cx="8" cy="10" r="2.4" fill="#000"/><circle cx="372" cy="10" r="2.4" fill="#000"/><circle cx="8" cy="194" r="2.4" fill="#000"/><circle cx="372" cy="194" r="2.4" fill="#000"/>
  </svg>`; };
  window.drawTape = (el) => { el.innerHTML = draw(); };
  document.querySelectorAll('[data-cassette]').forEach(window.drawTape);

  // the tape winds from the left reel to the right one as the song plays
  let shown = '';
  function wind() {
    const f = Math.min(1, seek.value / 1000), key = Math.round(f * 200) + SONGS[song].title; if (key === shown) return; shown = key;
    const L = Math.sqrt(48 * 48 - f * (48 * 48 - 23 * 23)), R = Math.sqrt(23 * 23 + f * (48 * 48 - 23 * 23));   // same amount of tape in total, so the area moves over
    document.querySelectorAll('.pack.l').forEach((c) => c.setAttribute('r', L)); document.querySelectorAll('.pack.r').forEach((c) => c.setAttribute('r', R));
    document.querySelectorAll('.pack2.l').forEach((c) => c.setAttribute('r', Math.max(20, L - 8))); document.querySelectorAll('.pack2.r').forEach((c) => c.setAttribute('r', Math.max(20, R - 8)));
    document.querySelectorAll('.cas').forEach((c) => { c.querySelector('.cas-song').textContent = SONGS[song].title; });
  }
  wind(); setInterval(wind, 500);

  // scratch: turn a reel by hand. the music stops while you hold it and jumps by how far you turned
  function scratchable(hit, tape, byAngle) {
    let last = 0, turn = 0, total = 0, was = false, on = false, lt = 0;
    const at = (e) => { if (!byAngle) return e.clientX / 26; const r = hit.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    hit.addEventListener('pointerdown', (e) => {
      if (e.button) return; on = true; last = at(e); total = turn = 0; lt = performance.now(); was = playing || starting; hit.setPointerCapture(e.pointerId); document.body.classList.add('scratching');
      if (was && ready) yt.pauseVideo(); e.preventDefault();
    });
    hit.addEventListener('pointermove', (e) => {
      if (!on) return; const a = at(e); let d = a - last; last = a;
      if (byAngle) { if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; }
      const now = performance.now(), speed = Math.min(1, Math.abs(d) / Math.max(8, now - lt) * 60); lt = now;
      turn += d; total += Math.abs(d); tape.style.setProperty('--spin', (turn * 57.3).toFixed(1) + 'deg');
      if (Math.abs(d) > 0.02) sfx.scratch(speed);
      if (total > Math.PI * 4) egg('scratch');   // two whole turns
    });
    const end = () => {
      if (!on) return; on = false; document.body.classList.remove('scratching');
      if (!ready) return;
      if (Math.abs(turn) > 0.4) { const D = yt.getDuration() || 0; yt.seekTo(Math.max(0, Math.min(Math.max(0, D - 2), (yt.getCurrentTime() || 0) + turn * 1.6)), true); }
      if (was) { startingNow(); yt.playVideo(); render(); }
    };
    hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', end);
  }
  scratchable($('#d-tape'), $('#d-tape'), false);
  const big = $('#big-tape');
  for (const s of ['l', 'r']) { const h = document.createElement('div'); h.className = 'reel-hit ' + s; big.appendChild(h); scratchable(h, big, true); }
})();

/* ---------- the player: the song's wave, and the list on side b ---------- */
(() => {
  // youtube doesn't share the sound itself, so each song gets its own made-up wave (always the same one for the same song)
  const c = $('#d-wave'), g = c.getContext('2d'); let W = 0, H = 0, bars = [], forSong = -1, kick = 0, pointer = -1;
  function shape() {
    let h = 2166136261; for (const ch of SONGS[song].id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
    const n = Math.max(30, Math.floor(W / dpr() / 5)), parts = Array.from({ length: 9 }, () => 0.35 + rnd() * 0.65);
    bars = Array.from({ length: n }, (_, i) => { const p = i / n * 8, k = Math.floor(p), edge = Math.min(1, i / n * 14, (1 - i / n) * 10); return Math.max(0.08, (parts[k] * 0.7 + (i % 4 === 0 ? 0.3 : 0.06) + rnd() * 0.24) * edge); });
    forSong = song;
  }
  const dpr = () => Math.min(2, devicePixelRatio || 1);
  function size() { const r = c.getBoundingClientRect(); W = Math.round(r.width * dpr()); H = Math.round(r.height * dpr()); if (!W || !H) return; c.width = W; c.height = H; shape(); paint(); }
  function paint() {
    if (!W) return; if (forSong !== song) shape();
    const f = seek.value / 1000, n = bars.length, bw = W / n, low = innerWidth <= 560; g.clearRect(0, 0, W, H);
    bars.forEach((v, i) => {
      const x = i / n, near = Math.max(0, 1 - Math.abs(x - f) * 26) * kick, h = Math.min(H, Math.max(2, v * H * (0.82 + near * 0.5)));
      g.fillStyle = x <= f ? '#fff' : pointer >= 0 && x <= pointer ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.26)';
      g.fillRect(i * bw, low ? H - h : (H - h) / 2, Math.max(1, bw * 0.55), h);
    });
  }
  new ResizeObserver(size).observe(c.parentElement); size();
  setInterval(() => { if (!document.hidden) paint(); }, 250); seek.addEventListener('input', paint);
  seek.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(); pointer = (e.clientX - r.left) / r.width; paint(); });
  seek.addEventListener('pointerleave', () => { pointer = -1; paint(); });
  onBeat(() => { if (!playing || reduce) return; kick = 1; paint(); setTimeout(() => { kick = 0.4; paint(); }, STEP); setTimeout(() => { kick = 0; paint(); }, STEP * 2); });

  const list = $('#songs');
  SONGS.forEach((s, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), a = document.createElement('span'), e = document.createElement('em');
    b.type = 'button'; a.textContent = s.title; e.textContent = s.artist; b.append(a, e); li.append(b); list.append(li);
    b.addEventListener('click', () => { sfx.blip(700); if (i === song && playing) return; goTo(i, true); mark(); });
  });
  function mark() { [...list.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-current', String(i === song))); }
  mark(); setInterval(mark, 700);
})();

/* ---------- title cards: each one cuts in when you get to it ---------- */
if (!reduce && window.IntersectionObserver) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('.chapter').forEach((h) => { h.classList.add('cutin'); io.observe(h); });
}

/* ---------- rewind: the whole page runs backwards ---------- */
$('#rew').addEventListener('click', (e) => {
  e.preventDefault(); setAuto(false);
  if (reduce) { scrollTo({ top: 0, behavior: 'instant' }); return; }
  if ($('#rewfx')) return;
  const L = 1900, y0 = scrollY, t0 = performance.now(), v = document.createElement('div'); v.id = 'rewfx'; v.innerHTML = '<b>◄◄ rew</b><i></i><i></i><i></i>'; document.body.append(v);
  sfx.rewind(L / 1000);
  (function step() {
    const p = Math.min(1, (performance.now() - t0) / L), k = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    scrollTo({ top: y0 * (1 - k), behavior: 'instant' });
    if (p < 1) requestAnimationFrame(step); else { v.remove(); staticEl.classList.add('burst'); setTimeout(() => staticEl.classList.remove('burst'), 160); }
  })();
});

/* ---------- the collage: shuffle it, or pull a photo off it ---------- */
(() => {
  $('#shuffle').addEventListener('click', async () => { sfx.tape(); await reshuffle(); if (!reduce) { ripCollage(CW * 0.5, CH * 0.5, 2.2); hurt(CW * 0.2, CH * 0.3, 2); hurt(CW * 0.8, CH * 0.7, 2); } });

  // two quick knocks on a photo: it drops off the board as a real print, and develops
  let lt = 0, lx = 0, ly = 0, z = 0;
  wrap.addEventListener('pointerup', (e) => {
    if (e.button) return; const now = performance.now(), close = Math.hypot(e.clientX - lx, e.clientY - ly) < 34;
    if (now - lt < 380 && close) { lt = 0; pull(e.clientX, e.clientY); } else { lt = now; lx = e.clientX; ly = e.clientY; }
  });
  function pull(x, y) {
    const hit = document.elementsFromPoint(x, y).map((el) => el.closest && el.closest('.tile')).find(Boolean), n = layers.findIndex((l) => l.el === hit); if (n < 0) return;
    const all = document.querySelectorAll('.pola:not(.bye)'); if (all.length >= 5) all[0].bye();
    const p = document.createElement('div'); p.className = 'pola'; p.innerHTML = '<img alt=""><p><span>dependszu</span><button type="button" aria-label="put the photo away">✕</button></p>';
    const f = TILES[n][0]; p.querySelector('img').src = `img/collage/${f}.jpg`; p.querySelector('img').style.objectPosition = `${LOOK[f][0] * 100}% ${LOOK[f][1] * 100}%`;
    document.body.append(p); p.style.zIndex = 9060 + (++z % 200);
    const w = p.offsetWidth, h = p.offsetHeight; let X = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2 + rand(-40, 40))), Y = Math.max(56, Math.min(innerHeight - h - 6, y - h / 2)), A = rand(-9, 9), vx = 0, vy = 0, run = 0, grab = null;
    const put = () => { p.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) rotate(${A.toFixed(2)}deg)`; }; put();
    p.bye = () => { p.classList.add('bye'); run++; setTimeout(() => p.remove(), 240); };
    p.querySelector('button').addEventListener('click', () => { sfx.blip(400); p.bye(); });
    p.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; run++; grab = { x: e.clientX, y: e.clientY, t: performance.now() }; vx = vy = 0; p.setPointerCapture(e.pointerId); p.style.zIndex = 9060 + (++z % 200); });
    p.addEventListener('pointermove', (e) => { if (!grab) return; const now = performance.now(), dt = Math.max(8, now - grab.t), dx = e.clientX - grab.x, dy = e.clientY - grab.y; X += dx; Y += dy; A += dx * 0.05; A *= 0.97;
      vx = vx * 0.6 + dx / dt * 0.4; vy = vy * 0.6 + dy / dt * 0.4; grab = { x: e.clientX, y: e.clientY, t: now }; put(); });
    const drop = () => { if (!grab) return; if (performance.now() - grab.t > 90) vx = vy = 0; grab = null; const sp = Math.hypot(vx, vy); if (sp > 3.2) { vx *= 3.2 / sp; vy *= 3.2 / sp; } const my = ++run; let t = performance.now();
      (function glide() { if (my !== run) return; const now = performance.now(), dt = Math.min(40, now - t), k = Math.exp(-dt * 0.005); t = now; X += vx * dt; Y += vy * dt; A += vx * dt * 0.03; vx *= k; vy *= k; put();
        if (X < -w - 40 || X > innerWidth + 40 || Y < -h - 40 || Y > innerHeight + 40) { sfx.whoosh(); p.remove(); return; }   // thrown right off the screen
        if (Math.hypot(vx, vy) > 0.02) requestAnimationFrame(glide); })(); };
    p.addEventListener('pointerup', drop); p.addEventListener('pointercancel', drop);
    sfx.peel(); egg('film');
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.pola:not(.bye)').forEach((p) => p.bye()); });
})();

/* ---------- the drum pads in the last clip ---------- */
(() => {
  const pads = [...document.querySelectorAll('#bars button')], say = $('#pad-say'), text = say.innerHTML, HIT = [() => sfx.thock(1.5), () => sfx.e4(0), () => sfx.e4(3), () => sfx.crunch(1.6)];
  let beatAt = 0, run = 0, lastBeat = -9, back = 0; onBeat(() => { beatAt = performance.now(); });
  pads.forEach((b, i) => b.addEventListener('pointerdown', (e) => { if (e.button) return; hit(b, i); }));
  pads.forEach((b, i) => b.addEventListener('click', (e) => { if (e.detail === 0) hit(b, i); }));   // the keyboard works too
  function hit(b, i) {
    HIT[i](); restartHit(b);
    if (!beatAt) return;
    // how far from the nearest beat? within a fifth of a beat (at least 85 ms) counts
    const d = performance.now() - beatAt, near = Math.round(d / BEAT), off = Math.abs(d - near * BEAT), at = beatN + near;
    if (off < Math.max(85, BEAT * 0.2)) { run = at - lastBeat <= 2 ? run + (at === lastBeat ? 0 : 1) : 1; lastBeat = at; } else run = 0;
    say.textContent = run > 1 ? `${run} on the beat` : run ? 'on the beat' : 'off'; clearTimeout(back); back = setTimeout(() => { run = 0; say.innerHTML = text; }, 2200);
    if (run >= 8) { egg('pads'); say.textContent = `${run}. in the pocket`; }
  }
  function restartHit(b) { b.classList.add('hit'); clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('hit'), 90); }
})();

/* ---------- sparkles you can catch ---------- */
(() => {
  let got = 0, last = 0;
  addEventListener('pointerdown', (e) => {
    if (!booted || e.button || (e.target.closest && e.target.closest('a, button, input, .verity, .v-box, .sec-list, .pola, .duel, .collage-wrap, .board, .deck, iframe'))) return;
    const near = [...document.querySelectorAll('.bg-art .bg-spark')].map((s) => { const r = s.getBoundingClientRect(); return { s, x: r.left + r.width / 2, y: r.top + r.height / 2, d: Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY) }; })
      .filter((o) => o.d < (TOUCH ? 58 : 40)).sort((a, b) => a.d - b.d)[0];
    if (!near) return;
    const now = performance.now(); if (now - last > 30000) got = 0; last = now; got++; near.s.remove(); sfx.chime(got - 1);
    const p = document.createElement('div'); p.className = 'star-pop'; p.style.left = near.x + 'px'; p.style.top = near.y + 'px';
    p.innerHTML = '<i></i>'.repeat(8) + `<b>${got}/5</b>`; p.querySelectorAll('i').forEach((r, i) => r.style.setProperty('--a', i * 45 + 'deg')); fx.append(p); setTimeout(() => p.remove(), 700);
    if (got < 5) return; got = 0; egg('stars');
    const bg = $('#bg'); bg.classList.add('lit'); sfx.ultCrystal();   // the chrome name steps out of the dark for a moment
    setTimeout(() => bg.classList.remove('lit'), 4200);
  }, { passive: true });
})();

/* ---------- a quick-draw duel with tiana ---------- */
(() => {
  let box = null, state = '', t1 = 0, at = 0, limit = 0, opener = null, best = 0;
  try { best = +localStorage.getItem('duel') || 0; } catch (e) {}
  const EARLY = ['too early. she\'s laughing.', 'jumpy.', 'wait for it.'], LOST = ['she got you.', 'too slow, partner.', 'you blinked.'];
  function open(e) {
    opener = e.currentTarget; box = document.createElement('div'); box.className = 'duel'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'a quick-draw duel with tiana');
    box.innerHTML = '<p class="duel-say" aria-live="assertive"></p><div class="duel-eyes"><img src="img/tiana-eyes.jpg" alt="tiana\'s eyes"></div><div class="duel-low"><p></p><div hidden><button class="mini" type="button">again</button><button class="mini" type="button">leave</button></div></div>';
    document.body.append(box); box.addEventListener('pointerdown', shoot);
    const [again, leave] = box.querySelectorAll('button'); again.addEventListener('click', round); leave.addEventListener('click', shut);
    round();
  }
  const say = (a, b = '') => { box.querySelector('.duel-say').textContent = a; box.querySelector('.duel-low p').textContent = b; };
  const buttons = (on) => { box.querySelector('.duel-low div').hidden = !on; if (on) box.querySelector('button').focus({ preventScroll: true }); };
  function round() {
    clearTimeout(t1); box.querySelectorAll('.duel-hole').forEach((h) => h.remove()); buttons(false); box.classList.remove('draw'); void box.offsetWidth; box.classList.add('wait'); state = 'wait';
    say('steady…', (TOUCH ? 'tap' : 'click or press a key') + ' when she draws. not before.'); sfx.thock(0.7);
    t1 = setTimeout(() => {
      if (!box) return; state = 'draw'; at = performance.now(); limit = rand(TOUCH ? 400 : 350, 540); box.classList.replace('wait', 'draw'); say('draw!'); sfx.e4(3);
      t1 = setTimeout(() => { if (state === 'draw') { sfx.e1(); hole(rand(0.3, 0.7) * innerWidth, rand(0.12, 0.3) * innerHeight); over(pick(LOST), `she drew in ${Math.round(limit)} ms`); if (navigator.vibrate) navigator.vibrate(60); } }, limit);
    }, rand(1700, 4600));
  }
  function hole(x, y) {   // a bullet hole with cracks
    const h = document.createElement('div'); h.className = 'duel-hole'; h.style.left = x + 'px'; h.style.top = y + 'px'; let d = '';
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + rand(-0.2, 0.2), r = rand(35, 92), m = r * 0.5; d += `M95 95L${95 + Math.cos(a + 0.12) * m} ${95 + Math.sin(a + 0.12) * m}L${95 + Math.cos(a) * r} ${95 + Math.sin(a) * r}`; }
    h.innerHTML = `<svg viewBox="0 0 190 190"><path d="${d}" fill="none" stroke="#fff" stroke-width="1.4"/><circle cx="95" cy="95" r="11" fill="#000" stroke="#fff" stroke-width="2.5"/></svg>`; box.append(h);
  }
  function over(a, b) { state = 'over'; clearTimeout(t1); box.classList.remove('draw', 'wait'); say(a, b); const mine = box; setTimeout(() => { if (box === mine && state === 'over') { state = 'done'; buttons(true); } }, 450); }
  function shoot(e) {
    if (e && e.target.closest && e.target.closest('button')) return;
    if (state === 'wait') { sfx.e1(); over(pick(EARLY), 'you shot before the draw'); return; }
    if (state !== 'draw') return;
    const ms = Math.round(performance.now() - at); sfx.e1(); if (e && e.clientX != null) hole(e.clientX, e.clientY);
    if (!best || ms < best) { best = ms; try { localStorage.setItem('duel', best); } catch (x) {} }
    over('you win.', `${ms} ms · your best ${best} ms`); egg('duel');
  }
  function shut() { clearTimeout(t1); if (!box) return; box.remove(); box = null; state = ''; sfx.blip(300); if (opener) opener.focus({ preventScroll: true }); }
  // while it's open the keys belong to the duel
  addEventListener('keydown', (e) => {
    if (!box) return; e.stopPropagation(); lastInput = performance.now();
    if (e.key === 'Escape') { shut(); return; }
    if (state === 'done') { if (e.key === 'Tab') { e.preventDefault(); const b = [...box.querySelectorAll('button')]; b[document.activeElement === b[0] ? 1 : 0].focus(); } return; }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); shoot(null);
  }, true);
  $('#duel-btn').addEventListener('click', open);
})();

/* ---------- the small light at the end ---------- */
(() => {
  const b = $('#dot-btn'); let t = 0, out = null;
  const down = () => { if (t || out) return; b.classList.add('hold'); sfx.whoosh(); t = setTimeout(() => { t = 0; b.classList.remove('hold'); eject(); }, reduce ? 700 : 1300); };
  const up = () => { clearTimeout(t); t = 0; b.classList.remove('hold'); };
  b.addEventListener('pointerdown', (e) => { if (!e.button) down(); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, up);
  b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); down(); } }); b.addEventListener('keyup', up); b.addEventListener('contextmenu', (e) => e.preventDefault());
  function eject() {   // the picture collapses like an old tv, and the tape comes out
    const was = playing || starting; if (ready) yt.pauseVideo(); starting = false; setAuto(false); render(); sfx.tvOff();
    out = document.createElement('div'); out.id = 'eject'; out.setAttribute('role', 'button'); out.tabIndex = 0; out.setAttribute('aria-label', 'the tape came out. press to put it back in');
    out.innerHTML = `<i class="tvoff"></i><div class="boot-wrap"><p class="boot-title">the end</p><div class="bay"><div class="bay-tape"></div><i class="bay-slot"><b>eject</b></i></div><p class="boot-hint">${TOUCH ? 'tap' : 'click'} to put the tape back in</p></div>`;
    drawTape(out.querySelector('.bay-tape')); document.body.append(out); document.body.classList.add('booting');
    let ok = false; const mine = out;
    setTimeout(() => { mine.classList.add('ready'); sfx.tape(); egg('eject'); }, reduce ? 0 : 750); setTimeout(() => { ok = true; mine.focus(); }, reduce ? 200 : 1500);
    const back = (e) => {
      if (!ok) return; if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); }
      ok = false; mine.classList.add('in'); sfx.tape(); if (was && ready) { startingNow(); yt.playVideo(); render(); }
      setTimeout(() => { document.body.classList.remove('booting'); scrollTo({ top: 0, behavior: 'instant' }); mine.classList.add('gone'); }, reduce ? 0 : 750); setTimeout(() => { mine.remove(); out = null; }, reduce ? 50 : 1500);
    };
    mine.addEventListener('click', back); mine.addEventListener('keydown', back);
  }
})();

/* ---------- keys ---------- */
(() => {
  const mix = (w) => { let h = 2166136261; for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }, OLD = 2506511154, KEY = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', a: 'a', b: 'b', A: 'a', B: 'b' }; let buf2 = '', on = false;
  addEventListener('keydown', (e) => { const k = KEY[e.key]; if (!booted || !k || (e.target.closest && e.target.closest('input'))) return; buf2 = (buf2 + k).slice(-10); if (window.isOld(buf2)) { buf2 = ''; window.oldCode(); } });
  window.isOld = (w) => w.length === 10 && mix(w) === OLD;
  window.oldCode = () => {
    egg('code'); if (on) return; on = true;
    const c = document.createElement('canvas'), k = Math.min(1.5, devicePixelRatio || 1), g = c.getContext('2d'), im = new Image(); c.className = 'rain'; im.src = 'img/verity-face.png';
    const W = innerWidth, H = innerHeight; c.width = W * k; c.height = H * k; g.scale(k, k); fx.append(c);
    const floor = H - deck.offsetHeight, N = reduce ? 10 : Math.round(Math.min(60, 22 + W / 32)), L = 11000, t0 = performance.now(); let last = t0;
    const balls = Array.from({ length: N }, (_, i) => { const r = rand(0.55, 1.35) * Math.min(38, 18 + W / 45); return { r, x: rand(r, W - r), y: -r - rand(0, H * 1.1) - i * 6, vx: rand(-130, 130), vy: rand(0, 160), a: rand(0, 6), n: 0 }; });
    const kickAll = (e) => { for (const b of balls) { const dx = b.x - e.clientX, dy = b.y - e.clientY, d = Math.hypot(dx, dy); if (d < 190) { const f = (1 - d / 190) * 1300 + 250; b.vx += dx / (d || 1) * f; b.vy += dy / (d || 1) * f - 260; sfx.bounce(0.8); } } };
    addEventListener('pointerdown', kickAll, { passive: true }); const say0 = $('#v-box').hidden && !vBusy; if (say0) say('my family is here.', false, true).then((d) => d && closeBox(2600));
    (function step() {
      const now = performance.now(), dt = Math.min(0.033, (now - last) / 1000), t = now - t0; last = now; g.clearRect(0, 0, W, H);
      const leaving = t > L - 2600;   // at the end the floor opens and they all fall out
      for (const b of balls) {
        b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.vx / b.r * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.8; }
        if (!leaving && b.y > floor - b.r) { b.y = floor - b.r; if (b.vy > 260) sfx.bounce(Math.min(0.7, b.vy / 2200)); b.vy = -Math.abs(b.vy) * (b.vy > 120 ? 0.66 : 0); b.vx *= 0.985; }
      }
      if (!leaving) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {   // they bump into each other
        const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r; if (Math.abs(dx) > R || Math.abs(dy) > R) continue; const d = Math.hypot(dx, dy) || 1; if (d >= R) continue;
        const nx = dx / d, ny = dy / d, p = (R - d) / 2; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p; const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (v < 0) { a.vx += nx * v * 0.8; a.vy += ny * v * 0.8; b.vx -= nx * v * 0.8; b.vy -= ny * v * 0.8; }
      }
      if (im.complete && im.naturalWidth) for (const b of balls) {
        g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.beginPath(); g.arc(0, 0, b.r, 0, 6.3); g.clip(); g.drawImage(im, -b.r, -b.r, b.r * 2, b.r * 2);
        g.fillStyle = '#262626'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * b.r * 0.2, -b.r * 0.22, b.r * 0.076, b.r * 0.126, 0, 0, 6.3); g.fill(); } g.restore();
      }
      if (t < L) requestAnimationFrame(step); else { c.remove(); removeEventListener('pointerdown', kickAll); on = false; }
    })();
  };
})();
