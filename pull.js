// dependszu.vhs — the pull-up player: a sheet of glass you pull up out of the player, like a phone's control center.
// it's the only place for the song list, the cassette and the moving hills. the sheet itself is in index.html; this file opens and closes it.
'use strict';
(() => {
  const sheet = $('#pull'), now = sheet.querySelector('.now'), tall = matchMedia('(orientation: portrait), (max-width: 760px), (max-height: 520px)');
  const veil = document.createElement('div'); veil.className = 'pull-veil'; veil.hidden = true;
  const grab = document.createElement('button'); grab.type = 'button'; grab.className = 'd-grab'; grab.setAttribute('aria-label', 'open the player'); grab.setAttribute('aria-expanded', 'false'); grab.setAttribute('aria-controls', 'pull');
  grab.innerHTML = '<i></i><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M5 9l7-6 7 6"/></svg>';
  deck.prepend(grab); sheet.before(veil);
  const slider = sheet.querySelector('.pull-vol input'), volBox = sheet.querySelector('.pull-vol');
  let on = false, p = 0, raf = 0, d = null, ate = 0;   // p: how far it's out, 0 to 1. d: the pull going on right now

  // the same volume as the player's own slider. iphones only listen to their side buttons, so there it isn't shown
  if (isIOS) volBox.remove(); else {
    slider.addEventListener('input', () => { vol.value = slider.value; vol.dispatchEvent(new Event('input', { bubbles: true })); level(); });
    vol.addEventListener('input', () => level()); level();
  }
  function level() { if (slider.value !== vol.value) slider.value = vol.value; volBox.style.setProperty('--v', slider.value + '%'); }

  function place() { document.body.classList.toggle('pull-wide', !tall.matches); show(on ? 1 : 0); }   // two columns on wide screens, one on phones
  const high = () => sheet.offsetHeight + 24;
  function show(v) {
    p = Math.max(0, v); const out = p > 0.001; sheet.classList.toggle('out', out); veil.hidden = !out;
    sheet.style.transform = out ? `translate(-50%, ${((1 - Math.min(1, p)) * high() - Math.max(0, p - 1) * 60).toFixed(1)}px)` : 'translate(-50%, 200vh)';   // closed: far out of sight, so its picture stops drawing
    veil.style.opacity = Math.min(1, p); document.body.style.setProperty('--pull', Math.min(1, p).toFixed(3));
  }
  // let go: it swings to open or shut like something on a spring
  function set(open, fast, speed = 0) {
    const was = on, keys = document.activeElement === grab; on = open; sheet.inert = !open; verity.inert = open; grab.setAttribute('aria-expanded', String(open)); grab.setAttribute('aria-label', open ? 'close the player' : 'open the player'); document.body.classList.toggle('pulled', open);
    if (open) { const l = $('#songs'), me = l.querySelector('[aria-current="true"]'); if (me && l.scrollHeight > l.clientHeight) l.scrollTop += me.getBoundingClientRect().top - l.getBoundingClientRect().top - l.clientHeight / 2 + me.offsetHeight / 2; }   // a long list opens at the song that's playing
    if (open) { try { localStorage.setItem('pulled', '1'); } catch (e) {} grab.classList.remove('hint'); if (!isIOS) level(); }
    if (open !== was && !fast) sfx.tick(open ? 6 : 2);
    if (open && keys) { show(Math.max(p, 0.002)); sheet.querySelector('.pull-bar').focus({ preventScroll: true }); }   // the handle hides now, so the keyboard moves on to the sheet (which has to be showing first)
    if (!open && was && sheet.contains(document.activeElement)) grab.focus({ preventScroll: true });
    cancelAnimationFrame(raf); const to = open ? 1 : 0, rest = () => { show(to); if (!open) now.scrollTop = 0; }; if (fast || reduce) { rest(); return; }
    let v = speed, last = performance.now();
    (function swing(t) { const dt = Math.min(0.032, Math.max(0.001, (t - last) / 1000)); last = t; for (let i = 0; i < 4; i++) { v += ((to - p) * 260 - v * 25) * dt / 4; p += v * dt / 4; } if (!open && p < 0) { p = 0; v = 0; }
      show(p); if (Math.abs(to - p) > 0.0015 || Math.abs(v) > 0.02) raf = requestAnimationFrame(swing); else rest(); })(last);
  }

  const scrolled = () => now.scrollTop > 0 || !!(d.list && d.list.scrollTop > 0);   // the finger is on something that can still scroll up
  // pull it with a finger or the mouse: up from the player, down from the sheet. a quick flick is enough
  function down(e) {
    if (d && d.go) return;   // a second finger doesn't take over
    if (e.button || e.target.closest('input, .d-tape, .reel-hit') || (e.target.matches('.songs') && e.offsetX >= e.target.clientWidth)) return;   // (the last one is the list's scrollbar)
    d = { id: e.pointerId, y: e.clientY, x: e.clientX, p, t: performance.now(), v: 0, ly: e.clientY, go: false, el: e.currentTarget, list: e.target.closest('.songs') };
  }
  function move(e) {
    if (!d || e.pointerId !== d.id) return; const dy = e.clientY - d.y;
    if (!d.go) {
      if (Math.abs(dy) < 7 && Math.abs(e.clientX - d.x) < 7) return;
      if (Math.abs(e.clientX - d.x) > Math.abs(dy) || (!on && dy > 0) || (d.el === sheet && (dy < 0 || scrolled()))) { d = null; return; }   // sideways, or scrolling the list: not a pull
      d.go = true; d.y += Math.sign(dy) * 7; cancelAnimationFrame(raf); d.p = p; try { d.el.setPointerCapture(d.id); } catch (x) {}
    }
    const t = performance.now(), dt = Math.max(4, t - d.t); d.v = d.v * 0.5 + (d.ly - e.clientY) / high() / dt * 1000 * 0.5; d.t = t; d.ly = e.clientY;
    let q = d.p + (d.y - e.clientY) / high(); if (q > 1) q = 1 + (q - 1) * 0.35; show(q);
  }
  function up(e) {
    if (!d || e.pointerId !== d.id) return; const g = d; d = null; if (!g.go) return; ate = performance.now();
    const v = performance.now() - g.t > 80 ? 0 : g.v; set(Math.abs(v) > 0.7 ? v > 0 : p > 0.5, false, v);
  }
  for (const el of [deck, sheet]) { el.addEventListener('pointerdown', down);
    el.addEventListener('click', (e) => { if (performance.now() - ate < 350 && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true); }   // the end of a pull isn't a press
  addEventListener('pointermove', move, { passive: true }); addEventListener('pointerup', up); addEventListener('pointercancel', up);   // the whole page, so a fast pull can't slip away
  // the list can scroll on tiny screens. pulling down when it's already at the top moves the sheet instead
  const roomy = (el) => el && el.scrollHeight > el.clientHeight + 1;
  sheet.addEventListener('touchmove', (e) => { if (e.cancelable && !e.target.closest('input') && !roomy(now) && !roomy(e.target.closest('.songs'))) { e.preventDefault(); return; }   // nothing to scroll in here: then the page behind it shouldn't scroll either
    if (d && (d.go || (!scrolled() && e.touches[0].clientY > d.y)) && e.cancelable) e.preventDefault(); }, { passive: false });
  grab.addEventListener('click', () => set(!on)); $('.d-title').addEventListener('click', () => set(!on));
  sheet.querySelector('.pull-bar').addEventListener('click', () => set(false)); veil.addEventListener('click', () => set(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && on) set(false); });
  addEventListener('resize', () => show(on ? 1 : 0)); tall.addEventListener('change', place);
  try { if (!localStorage.getItem('pulled')) grab.classList.add('hint'); } catch (e) {}
  document.body.classList.add('pulls'); place();
})();
