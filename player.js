// dependszu.vhs — the sound engine: plays dependszu's own music files (the list is music/songs.js).
// tape.js draws the buttons; this file only plays. it also knows how loud every part of the song is at any moment
// (worked out ahead of time into a small .bin file per song), so pictures can move with the real music, on every phone.
'use strict';

const music = (() => {
  const el = new Audio(), BANDS = 16, FPS = 20, maps = {}, out = new Uint8Array(BANDS), on = {}; el.preload = 'metadata'; el.setAttribute('playsinline', '');
  const low = new Audio(); low.preload = 'auto'; low.loop = true; low.setAttribute('playsinline', ''); let mix = 0, opening = 0, vol = 1;   // low: the muffled copy, only for the start screen. opening: the timer while it turns into the real song. mix: how far along (0 to 1)
  const level = () => { el.volume = opening ? vol * mix : vol; low.volume = opening ? vol * (1 - mix) : vol; };
  el.volume = 0.5; const canFade = el.volume === 0.5; el.volume = 1;   // iphones don't let a site change the volume
  let track = null, want = 0, err = 0, quiet = 0;
  const say = (name, x) => { if (on[name]) on[name](x); };
  // the level map of a song. loaded once, when the song is picked
  function map(t) { if (maps[t.id]) return; maps[t.id] = new Uint8Array(0); fetch(`music/${t.id}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => { maps[t.id] = new Uint8Array(b); }).catch(() => { delete maps[t.id]; }); }
  el.addEventListener('playing', () => { err = 0; say('state', true); });
  el.addEventListener('pause', () => { if (!el.ended) say('state', false); });
  el.addEventListener('ended', () => say('ended'));
  el.addEventListener('error', () => { if (track && el.getAttribute('src')) say('error', ++err); });
  // you're in: the real song starts silently under the muffled one, lines up with it, then takes over in 1.5 seconds. the deep part
  // is the same in both, so it sounds like a door opening. iphones can't fade, so there it switches the moment the real song runs
  function opened() { clearInterval(opening); opening = 0; if (!low.getAttribute('src')) return; low.pause(); low.removeAttribute('src'); low.load(); level(); }
  function clearUp() {
    if (opening !== -1) return; if (!canFade) { opened(); return; }
    const t0 = performance.now(), LINE = 400, FADE = 1500; low.preservesPitch = false;
    opening = setInterval(() => {
      const t = performance.now() - t0, d = el.currentTime + 0.024 - low.currentTime;   // 0.024: the muffled files run that much behind
      if (t < LINE) { if (el.currentTime > low.duration - 1) return; if (Math.abs(d) > 0.4) low.currentTime = el.currentTime + 0.05; else low.playbackRate = Math.max(0.8, Math.min(1.25, 1 + d * 4)); return; }
      low.playbackRate = 1; const k = Math.min(1, (t - LINE) / FADE); mix = k * k * (3 - 2 * k); level(); if (k === 1) opened();
    }, 25);
  }
  el.addEventListener('playing', clearUp);
  return {
    on,
    // the start screen: the song as if it's playing behind a wall. gives back a promise: it fails if the browser wants a tap first
    hum() { if (!low.getAttribute('src')) low.src = `music/${track.id}.low.mp3?v=2`; el.preload = 'auto'; return low.play(); },
    hold() { low.pause(); },
    get humming() { return !low.paused; },
    // carry on from the same spot in the real song
    open() { if (low.paused) { opened(); return; } opening = -1; mix = 0; level(); this.seek(low.currentTime + 0.05); },
    load(t) { opened(); track = t; want = 0; el.src = `music/${t.id}.mp3`; map(t); },
    // must run inside a tap the first time, or the browser blocks it
    play() { if (!track) return; if (el.error) el.load(); el.play().catch((e) => { if (e.name === 'NotAllowedError') say('blocked'); }); },
    pause() { opened(); el.pause(); },
    get time() { return want && el.readyState < 1 ? want : el.currentTime || 0; },
    get dur() { return track ? (isFinite(el.duration) && el.duration) || track.dur : 0; },
    seek(s) { s = Math.max(0, Math.min(this.dur - 0.25, s)); if (el.readyState >= 1) el.currentTime = s; else { want = s; el.addEventListener('loadedmetadata', () => { if (want) el.currentTime = want; want = 0; }, { once: true }); } },
    // 0 to 1. loud songs carry a "gain" below 1, so every song sounds about as loud. iphones ignore this (only their side buttons work)
    volume(v) { vol = Math.max(0, Math.min(1, v * (track ? track.gain : 1))); level(); },
    mute(m) { el.muted = low.muted = m; },
    set loop(v) { el.loop = v; }, get loop() { return el.loop; },
    // 16 levels (0 to 255), deep to bright, for this very moment. they sink to 0 when the music stops
    bands() {
      const m = track && maps[track.id], src = el.paused ? low : el, t = src.currentTime * FPS, i = Math.floor(t), f = t - i, live = !src.paused && m && m.length > (i + 2) * BANDS; quiet = live ? 1 : quiet * 0.9;
      for (let b = 0; b < BANDS; b++) out[b] = live ? m[i * BANDS + b] * (1 - f) + m[(i + 1) * BANDS + b] * f : out[b] * 0.9;
      return out;
    },
  };
})();
