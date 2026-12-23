// dependszu.vhs — the sound engine: plays dependszu's own music files (the list is music/songs.js).
// tape.js draws the buttons; this file only plays. it also knows how loud every part of the song is at any moment
// (worked out ahead of time into a small .bin file per song), so pictures can move with the real music, on every phone.
// the first song goes through a muffle filter: shut on the start screen, opened when you enter. it's one song the whole time, so nothing can
// double or jump. every song after that is a plain audio player, which keeps going on a locked phone.
'use strict';

const music = (() => {
  const BANDS = 16, FPS = 20, SHUT = 1150, OPEN_S = 1.3, maps = {}, out = new Uint8Array(BANDS), on = {}, IOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const first = new Audio(), rest = new Audio(); first.preload = 'auto'; rest.preload = 'none'; for (const a of [first, rest]) a.setAttribute('playsinline', '');
  let cur = first, over = false, vol = 1, muted = false, loop = false, tries = 0, track = null, want = 0, err = 0;   // over: you're in
  // SHUT: how muffled the start screen is, in Hz (lower = more muffled). add_music.py has the same number: change both
  let ac = null, lp = [], lift = null, gain = null;   // the filter: song -> two low-passes -> lift (keeps it equally loud) -> your volume
  const say = (name, x) => { if (over && on[name]) on[name](x); }, url = (t) => `music/${t.id}.mp3`;
  // the level map of a song. loaded once, when the song is picked
  function map(t) { if (maps[t.id]) return; maps[t.id] = new Uint8Array(0); fetch(`music/${t.id}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => { maps[t.id] = new Uint8Array(b); }).catch(() => { delete maps[t.id]; }); }
  for (const a of [first, rest]) {   // only the player in use may speak
    const hear = (ev, fn) => a.addEventListener(ev, () => { if (a === cur) fn(); });
    hear('playing', () => { err = 0; say('state', true); }); hear('pause', () => { if (!a.ended) say('state', false); }); hear('ended', () => say('ended'));
    hear('error', () => { if (track && a.getAttribute('src') && on.error) on.error(++err); });
  }
  function apply() {
    rest.volume = vol; rest.muted = muted;
    if (gain) { first.volume = 1; first.muted = false; gain.gain.setTargetAtTime(muted ? 0 : IOS ? 1 : vol, ac.currentTime, 0.012); } else { first.volume = vol; first.muted = muted; }   // iphones: the plain player can't be turned down, so this one isn't either
  }
  function wire() {
    const C = window.AudioContext || window.webkitAudioContext; if (ac || !C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      ac = new C({ latencyHint: 'playback' }); lp = [0.54, 1.31].map((q) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = SHUT; f.Q.value = 20 * Math.log10(q); return f; });
      lift = ac.createGain(); lift.gain.value = track.lift[0]; gain = ac.createGain(); gain.gain.value = 0;
      ac.createMediaElementSource(first).connect(lp[0]).connect(lp[1]).connect(lift).connect(gain).connect(ac.destination);
    } catch (e) { ac = gain = lift = null; }   // no filter here: the song just plays clear
  }
  const awake = () => { if (ac && cur === first && ac.state !== 'running') ac.resume().catch(() => {}); };
  addEventListener('pointerdown', awake, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (over) awake(); return; }
    // iphones stop filtered sound when the screen locks: hand the song to the plain player at the same spot
    if (IOS && over && cur === first && !first.paused) { const t = first.currentTime; swap(); rest.src = url(track); music.seek(t); music.play(); }
  });
  function swap() { if (cur !== first) return; cur = rest; rest.loop = loop; first.pause(); first.removeAttribute('src'); first.load(); if (ac) ac.suspend().catch(() => {}); }
  return {
    on,
    // the start screen: the song plays, muffled. tapped = this runs inside a tap. gives back a promise: it fails if the browser wants a tap first
    hum(tapped) {
      if (over) return Promise.resolve(); const my = ++tries; first.loop = true;
      if (tapped) wire(); if (ac) { awake(); apply(); } else first.volume = 0.001;   // not sure we may play yet: ask silently, so no clear sound slips out
      return first.play().then(async () => {
        if (my !== tries || over) return; wire(); apply(); if (!ac) return;
        awake(); for (let i = 0; i < 20 && ac.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 40));
        if (my === tries && !over && ac.state !== 'running') throw new Error('blocked');
      }).catch((e) => { if (my === tries && !over) first.pause(); throw e; });
    },
    hold() { tries++; first.pause(); },
    get humming() { return !over && !first.paused; },
    // you're in: the filter opens over the same song. must run inside a tap
    open() {
      if (over) return; over = true; tries++; first.loop = loop; rest.src = url(track); rest.load();   // load() inside a tap lets iphones start the next songs by themselves
      wire(); apply(); if (!ac) return; awake();
      const t = ac.currentTime + 0.02, top = Math.min(20000, ac.sampleRate * 0.45);
      for (const f of lp) { f.frequency.setValueAtTime(SHUT, t); f.frequency.exponentialRampToValueAtTime(top, t + OPEN_S); }
      lift.gain.setValueCurveAtTime(new Float32Array(track.lift), t, OPEN_S);
    },
    load(t) { track = t; want = 0; map(t); if (over) swap(); else if (lift) lift.gain.value = t.lift[0]; cur.src = url(t); },
    // must run inside a tap the first time, or the browser blocks it
    play() {
      if (!track) return; const a = cur; awake(); if (a.error) a.load();
      if (!a.paused && a.readyState > 2) { say('state', true); return; }   // already running (you just came in from the start screen)
      a.play().catch((e) => { if (e.name === 'NotAllowedError' && a === cur) say('blocked'); });
    },
    pause() { cur.pause(); },
    get time() { return want && cur.readyState < 1 ? want : cur.currentTime || 0; },
    get dur() { return track ? (isFinite(cur.duration) && cur.duration) || track.dur : 0; },
    seek(s) { const a = cur; s = Math.max(0, Math.min(this.dur - 0.25, s)); if (a.readyState >= 1) a.currentTime = s; else { want = s; a.addEventListener('loadedmetadata', () => { if (want && a === cur) a.currentTime = want; want = 0; }, { once: true }); } },
    // 0 to 1. loud songs carry a "gain" below 1, so every song sounds about as loud. iphones ignore this (only their side buttons work)
    volume(v) { vol = Math.max(0, Math.min(1, v * (track ? track.gain : 1))); apply(); },
    mute(m) { muted = !!m; apply(); },
    set loop(v) { loop = v; if (over) cur.loop = v; }, get loop() { return loop; },
    // 16 levels (0 to 255), deep to bright, for this very moment. they sink to 0 when the music stops
    bands() {
      const m = track && maps[track.id], t = cur.currentTime * FPS, i = Math.floor(t), f = t - i, live = !cur.paused && m && m.length > (i + 2) * BANDS;
      for (let b = 0; b < BANDS; b++) out[b] = live ? m[i * BANDS + b] * (1 - f) + m[(i + 1) * BANDS + b] * f : out[b] * 0.9;
      return out;
    },
    get probe() { return { ac, gain, lp, lift, first, rest, over, plain: cur === rest }; },   // for testing
  };
})();
