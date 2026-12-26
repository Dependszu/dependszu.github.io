// dependszu.vhs — the tape player.
// Everything here moves on one clock. Change BPM and the whole site changes tempo.
'use strict';

// Don't let other sites wrap this page inside theirs.
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.hidden = true; } }

// The songs come from music/songs.js (made by add_music.py). Each song sets the site's tempo.
// always random: the list is shuffled on every visit, it never opens with the song you got last time, and every next song is drawn at random
// from the ones you haven't heard yet (see nextSong).
for (let i = SONGS.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [SONGS[i], SONGS[j]] = [SONGS[j], SONGS[i]]; }
try { if (SONGS.length > 1 && localStorage.getItem('lastsong') === SONGS[0].id) SONGS.push(SONGS.shift()); localStorage.setItem('lastsong', SONGS[0].id); } catch (e) {}
let song = 0;
let BPM = SONGS[0].bpm || 140;
let BEAT = 60000 / BPM;        // ~429 ms
let STEP = BEAT / 4;           // 1/16 note
const DISCORD_ID = '331643852383453184';
const TOUCH = matchMedia('(hover: none)').matches;   // phones and tablets
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const HOME = (() => { try { return new URL($('link[rel="canonical"]').href); } catch (e) { return location; } })();   // the site's own address. it's written in index.html only
const rand = (a, b) => a + Math.random() * (b - a);
function setTempo(bpm) {
  if (bpm) { BPM = bpm; BEAT = 60000 / BPM; STEP = BEAT / 4; }
  document.documentElement.style.setProperty('--beat', BEAT + 'ms');
  $('#bpm').textContent = (bpm ? '' : '~') + Math.round(BPM);
  const site = $('#site-bpm'); if (site) site.textContent = Math.round(BPM);   // the drum pads borrow that line for a moment
}
setTempo(BPM);
document.getElementById('d-cue').textContent = SONGS[0].title;          // the deck shows the first song of this visit's order
document.getElementById('d-artist').textContent = SONGS[0].artist ? '— ' + SONGS[0].artist : '';
document.getElementById('d-dur').textContent = `${Math.floor(SONGS[0].dur / 60)}:${String(Math.floor(SONGS[0].dur % 60)).padStart(2, '0')}`;

/* ---------- sound effects ---------- */
// Dull, dark and muffled, like a tape deck in a basement. Everything is low and soft, nothing bright:
// each sound is built sample by sample, then all of it goes through a low-pass filter (cuts the highs) and a dark
// echo room. They follow the music volume and mute. The honor sound is dependszu's own recording (honor.mp3).
// how loud the sound effects are overall (1 = full). the music has its own slider.
const SFX_LEVEL = 0.45;
// phones: small speakers can't play deep notes, and most effects here are deep. so on touch screens the effects get extra overtones
// (higher copies of the same note, which small speakers can play), less muffling, and more level. the music also dips under them (see duck).
const PHONE_LEVEL = 0.95;
const TAPE_LEVEL = TOUCH ? 1 : 1.7;   // the cassette when the song changes (computers get more, because the music only dips under effects on phones)
// holliday's X: quiet on purpose, and quieter still on phones, where small speakers push these notes forward (all measured against the songs)
const HONOR_LEVEL = TOUCH ? 0.24 : 1.9, BLADE_LEVEL = TOUCH ? 0.16 : 0.5, FLAT_LEVEL = TOUCH ? 0.0095 : 0.04, BACK_LEVEL = TOUCH ? 0.055 : 0.2, FLAT_TOP = TOUCH ? 0.5 : 0.14;
const PHONE_TRIM = { found: 0.22, hiss: 0.25, scream: 1.35, revive: 0.34 };   // these already carry well on a phone (measured), so they're turned down. the scare is the loudest thing
const sfx = (() => {
  const X_SOUNDS = {}; let ac = null, out = null, clear = null, dry = null, honorBuf = null;   // dry: straight out, no echo room
  const files = {};   // solomon's own ult sounds (placeholders): loaded once, played by name   // clear: skips the muffling filter (the ult's bright crackle and chime)
  let deckSnd = null;   // the tape going in, while it plays
  let cur = '';   // the sound being played right now
  const last = {}, TAU = Math.PI * 2;
  const rnd = () => Math.random() * 2 - 1;
  let rate = 48000, echo = null, tapeSnd = null;   // the two longest sounds are worked out on the start screen, so your tap doesn't have to wait for them
  const makeEcho = () => { const n = Math.floor(rate * 2.4); return [0, 1].map(() => { const d = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { const f = 1 - i / n; y += 0.08 * (rnd() - y); d[i] = y * f * f * f; } return d; }); };
  function init() {                       // must run inside a click or key press (the start screen)
    if (ac) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iphone: play even on silent, like the music
    ac = new C(); out = ac.createGain();
    const dull = ac.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 1900; dull.Q.value = 0.5;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    // the room: a dark, 2.4 second echo made from fading noise
    rate = ac.sampleRate; if (!echo) echo = makeEcho();
    const room = ac.createConvolver(), ir = ac.createBuffer(2, echo[0].length, rate); echo.forEach((d, c) => ir.getChannelData(c).set(d)); echo = null;
    room.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.55;
    clear = ac.createGain(); const level = ac.createGain(); level.gain.value = TOUCH ? PHONE_LEVEL : SFX_LEVEL; let soft = dull;
    if (TOUCH) {
      dull.frequency.value = 5200; wet.gain.value = 0.35;
      const over = ac.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(3 * x + 0.9 * x * x) * 0.8; }
      over.curve = curve; over.oversample = '2x';
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170;            // the deep part would only eat up loudness
      const pres = ac.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 1300; pres.Q.value = 0.6; pres.gain.value = 7;
      dull.connect(over).connect(hp).connect(pres); soft = pres;
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -5; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.001; lim.release.value = 0.12;
      comp.connect(level).connect(lim).connect(ac.destination);
    } else comp.connect(level).connect(ac.destination);
    dry = ac.createGain(); dry.connect(comp); clear.connect(comp); clear.connect(room); out.connect(dull); soft.connect(comp); soft.connect(room); room.connect(wet).connect(comp);
    for (const n of ['tape-in', 'ult-boxes', 'ult-cast', 'ult-impact']) fetch(`sounds/${n}.mp3`).then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then((b) => { files[n] = b; }).catch(() => {});
    fetch('honor.mp3').then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then((b) => { honorBuf = b; }).catch(() => {});
    addEventListener('pointerdown', () => { if (ac.state !== 'running') ac.resume().catch(() => {}); }, { passive: true });   // iphones say 'interrupted' after a call
  }
  const ok = (name, gap) => {             // never the same sound twice within `gap` ms
    if (!ac || muted || volume === 0) return false;
    const t = performance.now(); if (last[name] && t - last[name] < gap) return false; last[name] = t; cur = name;
    out.gain.value = TOUCH ? Math.min(1.2, Math.pow(volume / 70, 1.5)) : Math.pow(volume / 100, 1.5); clear.gain.value = TOUCH ? 0.75 * out.gain.value : out.gain.value; return true;   // phones: at the normal volume (70) nothing changes, and the slider in the pull-up player turns the effects down too
  };
  // fn(t, x, i) gives one sample (t = seconds, x = 0..1 through the sound)
  const work = (dur, fn) => { const n = Math.ceil(dur * rate), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = Math.max(-1, Math.min(1, fn(i / rate, i / n, i))) * (i > n - 256 ? (n - i) / 256 : 1); return { d, sr: rate }; };
  function play(dur, fn, gain = 1, bright = false, under = false) {   // under: it stays under the music, so the music doesn't dip for it. fn can also be a sound that was worked out before
    if (TOUCH) gain *= PHONE_TRIM[cur] || 1;
    const { d: made, sr } = fn.d ? fn : work(dur, fn), n = made.length, buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = made[i] * gain;
    const src = ac.createBufferSource(); src.buffer = buf; src.connect(bright ? clear : out); src.start(); if (!under) duck(dur * 1000 * 0.7); return src;
  }
  const osc = () => { let ph = 0; return (f) => { ph += TAU * f / rate; return ph; }; };   // phase that follows a moving pitch
  const lp = (k) => { let y = 0; return (v) => (y += k * (v - y)); };                                // soft noise: a one-pole low-pass
  const thud = (o, t, f0, f1, fall, dec) => Math.sin(o(f1 + (f0 - f1) * Math.exp(-t * fall))) * Math.exp(-t * dec);
  const LOW = [98, 110, 117, 131, 147, 156, 175, 196, 208, 233];   // a dark minor scale, low
  // the start screen: a tape pushed in (two clunks), then the motor spins up
  const makeTape = () => { const a = osc(), b = osc(), m = osc(), n1 = lp(0.05), n2 = lp(0.02);
      return work(1.5, (t) => thud(a, t, 160, 55, 40, 26) * 0.9 + n1(rnd()) * 1.6 * Math.exp(-t * 30)
        + (t > 0.22 ? thud(b, t - 0.22, 120, 45, 40, 20) * 0.8 + n1(rnd()) * Math.exp(-(t - 0.22) * 30) : 0)
        + (t > 0.35 ? (Math.sin(m(48 + 12 * Math.min(1, (t - 0.35) * 2))) * 0.25 + n2(rnd()) * 1.4) * Math.min(1, (t - 0.35) * 4) * Math.max(0, 1 - (t - 0.35) / 1.15) : 0)); };
  return {
    init,
    ready() { if (!ac && !echo) echo = makeEcho(); if (!tapeSnd) tapeSnd = makeTape(); },
    tape() { if (!ok('tape', 800)) return; play(1.5, tapeSnd || makeTape(), 0.7); tapeSnd = null; },
    // the song changes: a real cassette going into a deck (a CC0 recording by Solar01 on freesound). no echo, so it stays crisp
    insert() { const b = files['tape-in']; if (!b || ac.state !== 'running' || !ok('insert', 150)) return;   // asleep (locked phone): skip it, or it would play late
      const t = ac.currentTime; if (deckSnd) { deckSnd.g.gain.setTargetAtTime(0, t, 0.008); deckSnd.src.stop(t + 0.05); }   // skipping fast: only the newest tape is heard
      const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = TAPE_LEVEL * clear.gain.value; src.buffer = b; src.connect(g).connect(dry); src.start(); deckSnd = { src, g }; duck(b.duration * 700); },
    // hovering a photo: a soft, low wooden tap, each photo its own note
    tick(i) { if (!ok('tick', 60)) return; const o = osc(), f = LOW[i % LOW.length] * 2, n = lp(0.15);
      play(0.18, (t) => Math.sin(o(f)) * Math.exp(-t * 30) + n(rnd()) * Math.exp(-t * 90) * 0.8, 0.3); },
    // landing on a card: a deep, soft thud
    thock(p = 1) { if (!ok('thock', 90)) return; const o = osc(), n = lp(0.06);
      play(0.35, (t) => thud(o, t, 90 * p, 42, 25, 12) + n(rnd()) * Math.exp(-t * 60), 0.55); },
    // a chess piece landing: a small stone knock, softer and lower the slower it hits
    clack(p = 1) { if (!ok('clack', 45)) return; const a = osc(), b = osc(), n = lp(0.3), f = 330 + 260 * p + Math.random() * 120;
      play(0.08, (t) => (Math.sin(a(f)) * 0.7 + Math.sin(b(f * 2.71)) * 0.3) * Math.exp(-t * 75) + n(rnd()) * Math.exp(-t * 220) * 0.6, 0.08 + 0.2 * p); },
    // buttons and links: a dull click, like a tape-deck button
    blip(f = 1200) { if (!ok('blip', 40)) return; const o = osc(), n = lp(0.25), p = 80 + f / 10;
      play(0.08, (t) => Math.sin(o(p)) * Math.exp(-t * 60) * 0.7 + n(rnd()) * Math.exp(-t * 160), 0.3); },
    // glitches and section changes: tape hiss swelling in and out, with a slow wobble
    // a broken-file crunch: noise held in little steps (bit-crushed), quick and dull
    crunch(level = 1) { if (!ok('crunch', 140)) return; let h = 0, every = 20 + Math.floor(Math.random() * 40);
      play(0.09 + 0.08 * level, (t, x, i) => { if (i % every === 0) h = Math.round(rnd() * 3) / 3; return h * Math.pow(1 - x, 2) * 0.35 * level; }, 0.8); },
    hiss(level = 1) { if (!ok('hiss', 220)) return; const n = lp(0.07), o = osc();
      play(0.45, (t, x) => (n(rnd()) * 2.2 + Math.sin(o(60 + 8 * Math.sin(TAU * 3 * t))) * 0.15) * Math.sin(Math.PI * x), 0.2 * level); },
    // holliday taps 1 and 2: a muffled knock, deeper each time
    knock(n) { if (!ok('knock', 60)) return; const o = osc(), s = lp(0.1);
      play(0.4, (t) => thud(o, t, 140 - n * 25, 50, 35, 14) + s(rnd()) * 1.4 * Math.exp(-t * 50), 0.6); },
    // a heavy low hit that hangs in the room (used when the honor sound isn't loaded yet)
    slash(k = 0) { if (!ok('slash' + k, 100)) return; const o = osc(), n = lp(0.04);
      play(1.1, (t) => Math.tanh(thud(o, t, 110, 32, 14, 4) * 2) * 0.8 + n(rnd()) * 2.5 * Math.exp(-t * 7), 0.3 + k * 0.05); },
    // a blade of the X: a short breath of steel through paper, then a soft, low knock. the second one sits a little deeper
    blade(n) { if (!ok('blade' + n, 100)) return; play(0.7, this.made('b' + n), BLADE_LEVEL, false, true); },
    // holliday's three sounds are worked out once, when her card comes into view, so nothing has to be made at the moment a blade lands
    made(k) { if (X_SOUNDS[k]) return X_SOUNDS[k]; const o = osc(), p = osc(), a = lp(0.32), c = lp(0.1);
      return X_SOUNDS[k] = k === 'flat' ? work(2.6, (t) => { const f = 233 + 1.6 * Math.sin(TAU * 0.9 * t) - 5 * Math.max(0, t - 1.3), e = Math.sin(Math.PI / 2 * Math.min(1, t / 0.35)) ** 2 * (t > 1.1 ? Math.cos(Math.PI / 2 * Math.min(1, (t - 1.1) / 1.5)) ** 2 : 1); return (Math.sin(o(f)) + Math.sin(p(f * 2.003)) * FLAT_TOP) * 0.6 * e; })
        : work(0.7, (t) => { const r = rnd(), air = a(r) - c(r); return air * 1.1 * Math.min(1, t / 0.012) * Math.exp(-t * 30) + (t > 0.045 ? thud(o, t - 0.045, k === 'b1' ? 122 : 104, 46, 26, 9) * Math.min(1, (t - 0.045) / 0.006) * 0.8 : 0); }); },
    // tap 3: dependszu's own honor sound. the first 0.42 s of the file is silence, so it starts after that, turned up.
    honorLost() { if (!ok('honor', 300)) return;
      if (!honorBuf) { this.slash(1); return; }
      const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = HONOR_LEVEL;
      src.buffer = honorBuf; src.connect(g).connect(out); src.start(0, 0.42); duck(450); },
    // her heart line goes flat: one low, dull tone, far away in another room. it swells in, wavers a little like an old tape, and sinks away. always under the music
    flatline() { if (!ok('flat', 1000)) return; play(2.6, this.made('flat'), FLAT_LEVEL / 0.6, false, true); },
    // verity talking: a tiny low tick per letter
    type(c = 0) { if (!ok('type', 26)) return; const o = osc(), f = 140 + (c % 7) * 18;
      play(0.05, (t) => Math.sin(o(f)) * Math.exp(-t * 90), 0.18); },
    // before the jumpscare: a low hum with a heartbeat that speeds up, and a rising hiss. it stops dead, so the silence is the scary part
    dread(L) { if (!ok('dread', 1000)) return; const a = osc(), b = osc(), h = osc(), n = lp(0.12); let next = 0.5, at = -9;
      play(L, (t, x) => { if (t >= next) { at = t; next = t + 0.85 - 0.45 * x; } const u = t - at;
        const beat = u < 0.6 ? thud(h, u, 95, 42, 30, 16) * 1.1 + (u > 0.16 ? Math.sin(TAU * 52 * u) * Math.exp(-(u - 0.16) * 18) * 0.6 : 0) : 0;
        return Math.tanh((Math.sin(a(55)) + Math.sin(b(58.3))) * 0.35 * x + beat + n(rnd()) * 1.3 * x * x); }, 0.6); },
    // the jumpscare: a torn metallic shriek over a clashing roar, with a slam under it. cut off dead when he swallows the screen
    scream(worse = false) { if (!ok('scream', 400)) return; const a = osc(), b = osc(), c = osc(), m = osc(), s1 = osc(), s2 = osc(), sub = osc(), n = lp(0.5), L = 1.6;
      const saw = (ph) => ((ph / TAU) % 1) * 2 - 1;
      play(L, (t, x) => {
        const g = (worse ? 74 : 86) + 7 * Math.sin(TAU * 9 * t), roar = (saw(a(g)) + saw(b(g * 1.06)) + saw(c(g * 1.49))) / 3;
        const f = (worse ? 620 : 760) * (0.55 + 0.75 * Math.min(1, t / 0.09)) * (1 - 0.35 * x) * (1 + 0.05 * Math.sin(TAU * 13 * t)), w = Math.sin(m(f * 1.414)) * (2 + 2 * x);
        const cry = Math.sin(s1(f) + w) + Math.sin(s2(f * 1.07) - w) * 0.8 + n(rnd()) * 1.1;
        const slam = Math.tanh(thud(sub, t, 150, 34, 9, 2.4) * 3) + (t > 1.15 ? Math.tanh(Math.sin(TAU * 48 * (t - 1.15)) * 3) * Math.exp(-(t - 1.15) * 5) * 0.7 : 0);
        return Math.tanh(roar * 2.2 + cry * 0.95) * Math.min(1, t / 0.004) * 0.72 + slam * 0.5;
      }, 0.85, true); },
    // his text box: a tv switching off (a falling whine and a click), then a gulp
    tvOff() { if (!ok('tvOff', 200)) return; const o = osc(), n = lp(0.3);
      play(0.34, (t, x) => Math.sin(o(90 + 900 * Math.exp(-t * 11))) * (1 - x) * 0.6 + n(rnd()) * Math.exp(-t * 70) * 1.4, 0.24); },
    gulp() { if (!ok('gulp', 200)) return; const o = osc();
      play(0.2, (t, x) => Math.sin(o(x < 0.45 ? 320 - 420 * x : 130 + 420 * (x - 0.45))) * Math.sin(Math.PI * Math.min(1, x * 1.05)), 0.4); },
    // verity the ball: bouncing off things, flying, purring
    bounce(k = 1) { if (!ok('bounce', 45)) return; const o = osc(), n = lp(0.2);
      play(0.22, (t) => Math.sin(o(150 + 190 * Math.exp(-t * 26) * (0.6 + k * 0.6))) * Math.exp(-t * 20) + n(rnd()) * Math.exp(-t * 90) * 0.8, 0.2 + 0.4 * k); },
    whoosh() { if (!ok('whoosh', 200)) return; const n = lp(0.22); play(0.4, (t, x) => n(rnd()) * 2 * Math.sin(Math.PI * Math.pow(x, 0.6)), 0.35); },
    purr() { if (!ok('purr', 300)) return; const o = osc(), n = lp(0.1); play(0.5, (t, x) => (Math.sin(o(88)) * 0.7 + n(rnd())) * (0.5 + 0.5 * Math.sin(TAU * 24 * t)) * Math.sin(Math.PI * x), 0.3); },
    // a reel turned by hand: the tape dragged past the head, higher the faster it goes
    scratch(v) { if (!ok('scratch', 55)) return; const o = osc(), n = lp(0.12 + 0.3 * v), f = 90 + 420 * v;
      play(0.11, (t, x) => (n(rnd()) * 1.8 + Math.sin(o(f * (1 - 0.4 * x))) * 0.5) * Math.sin(Math.PI * x), 0.25 + 0.3 * v); },
    // fast rewind: a motor winding up, chattering tape, and a clunk at the end
    rewind(L) { if (!ok('rewind', 600)) return; const o = osc(), n = lp(0.3), c = osc();
      play(L, (t, x) => (Math.sin(o(120 + 420 * Math.sin(Math.PI * Math.min(1, x * 1.15)))) * 0.25 + n(rnd()) * (0.5 + 0.5 * Math.sin(TAU * 34 * t)) * 0.9) * Math.min(1, t * 8) * (x > 0.9 ? 0 : 1)
        + (x > 0.9 ? thud(c, t - L * 0.9, 130, 45, 40, 22) : 0), 0.4); },
    // a sparkle caught: a small glassy note, higher each time
    chime(i = 0) { if (!ok('chime', 60)) return; const a = osc(), b = osc(), f = [392, 466, 587, 698, 932][i % 5];
      play(0.9, (t) => (Math.sin(a(f)) + Math.sin(b(f * 2.01)) * 0.4) * Math.exp(-t * 6), 0.3, true); },
    // the strings under the titles: a soft plucked note, each string its own
    pluck(i = 0) { if (!ok('pluck', 70)) return; const f = [147, 175, 196, 220, 262, 294, 349][i % 7], o = [osc(), osc(), osc(), osc()], n = lp(0.3);
      play(1.3, (t) => o.reduce((s, q, k) => s + Math.sin(q(f * (k + 1) * (1 + k * 0.0006))) / (k + 1) * Math.exp(-t * (2.6 + k * 2.4)), 0) * 0.75 + n(rnd()) * Math.exp(-t * 170) * 0.5, 0.2, true); },
    // peeling the sticker off: a rising papery rip
    peel() { if (!ok('peel', 400)) return; const n = lp(0.3);
      play(0.45, (t, x) => n(rnd()) * (Math.floor(t * 90 * (1 + x * 3)) % 2 ? 1 : 0.3) * Math.sin(Math.PI * Math.min(1, x * 1.3)), 0.35); },
    // solomon's ult ("develop queen"), rebuilt in code from measuring the real one in a gameplay clip:
    // a bright whoosh falling in pitch, a crackling glassy crash, a long deep rumble, then quick thumps
    ultCast() { if (!ok('ultCast', 500)) return; const o = osc(); let y = 0;   // the cast: bright noise sweeping down, with a falling tone
      play(0.9, (t, x) => { const k = 0.6 * Math.exp(-x * 3) + 0.03; y += k * (rnd() - y); const env = Math.min(1, t / 0.03) * Math.pow(1 - x, 1.6);
        return (y * 2.4 + Math.sin(o(200 + 1800 * Math.exp(-x * 2.5))) * 0.2) * env; }, 0.45, true); },
    ultSwirl() { if (!ok('ultSwirl', 800)) return; const a = osc(), b = osc(); let y1 = 0, y2 = 0;   // ghost smoke spiraling in: a rising, wobbling howl
      play(1.25, (t, x) => { const k = 0.05 + 0.35 * x; y1 += k * (rnd() - y1); y2 += k * 0.25 * (rnd() - y2);
        const wob = 0.6 + 0.4 * Math.sin(TAU * (3 + 14 * x) * t), f = 110 * Math.pow(3, x);
        return ((y1 - y2) * 3 * wob + (Math.sin(a(f)) + Math.sin(b(f * 1.012))) * 0.18) * Math.min(1, x * 3) * (x > 0.92 ? (1 - x) / 0.08 : 1); }, 0.5, true); },
    ultMelt() { if (!ok('ultMelt', 500)) return; const o = osc(), n = lp(0.08);   // the four melt into one light: a soft, deep whump
      play(0.8, (t) => Math.tanh(thud(o, t, 160, 50, 18, 5) * 2) * 0.8 + n(rnd()) * 1.6 * Math.exp(-t * 9), 0.55); },
    ultCrystal() { if (!ok('ultCrystal', 500)) return; const os = [osc(), osc(), osc(), osc()], fs = [880, 1333, 2093, 2794], ds = [2.2, 3, 4.5, 6];   // the crystal queen grows: a glassy chime
      play(1.6, (t) => { let v = 0; for (let i = 0; i < 4; i++) v += Math.sin(os[i](fs[i] * (1 + 0.002 * Math.sin(TAU * 5 * t)))) * Math.exp(-t * ds[i]) / (i + 1);
        return v * Math.min(1, t / 0.15) * 0.9; }, 0.22, true); },
    ultCrash() { if (!ok('ultCrash', 800)) return; const o = osc(), sb = osc(), n = lp(0.03), c = lp(0.6); let h = 0;   // she lands: boom, crackle, and a long rumble
      play(2.6, (t, x, i) => {
        if (i % (6 + Math.floor(t * 40)) === 0) h = rnd();
        return Math.tanh(thud(o, t, 140, 34, 10, 1.6) * 2.5) * 0.9 + n(rnd()) * 3 * Math.exp(-t * 1.4) * (0.7 + 0.3 * Math.sin(TAU * 9 * t))
          + c(h) * Math.exp(-t * 7) * 1.1 + Math.sin(sb(42)) * Math.exp(-t * 1.8) * 0.5 * Math.min(1, t * 30);
      }, 0.5, true); },
    ultPop(k = 0) { if (!ok('ultPop', 40)) return; const o = osc(), c = lp(0.5); let h = 0;   // a square going off along a line: a punchy thump with a little crackle
      play(0.35, (t, x, i) => { if (i % 9 === 0) h = rnd(); return Math.tanh(thud(o, t, 120 - k * 6, 45, 30, 11) * 2) * 0.8 + c(h) * Math.exp(-t * 25) * 0.6; }, 0.5, true); },
    // play one of the loaded sound files (quieter: they're mixed loud). if it isn't loaded, `fallback` plays instead.
    // `at`: start that many seconds from now, on the audio clock (exact). `cut`: stop it that many seconds after it starts, with a tiny fade
    file(n, level = 0.55, fallback, at = 0, cut = 0) { if (!ok('file-' + n, 300)) return; const b = files[n];
      if (!b) { if (fallback) setTimeout(fallback, at * 1000); return; }
      const src = ac.createBufferSource(), g = ac.createGain(), t0 = ac.currentTime + at; g.gain.value = level; src.buffer = b; src.connect(g).connect(clear); src.start(t0); setTimeout(() => duck((cut || b.duration) * 800), at * 1000);
      if (cut) { g.gain.setValueAtTime(level, t0 + cut - 0.025); g.gain.linearRampToValueAtTime(0, t0 + cut + 0.005); src.stop(t0 + cut + 0.02); } },
    // a secret found: two low, eerie notes, like a music box in the dark
    found() { if (!ok('found', 300)) return; const a = osc(), b = osc();
      play(1.2, (t) => Math.sin(a(392)) * Math.exp(-t * 6) * 0.6 + (t > 0.18 ? Math.sin(b(370)) * Math.exp(-(t - 0.18) * 4) * 0.6 : 0), 0.22); },
    e1() { if (!ok('e1', 70)) return; const o = osc(), n = lp(0.2);
      play(0.6, (t) => n(rnd()) * 2 * Math.exp(-t * 25) + Math.tanh(thud(o, t, 150, 45, 40, 10) * 3) * 0.7, 0.55); },
    e2() { if (!ok('e2', 500)) return; const n = lp(0.1); let v = 0;
      play(1.1, (t, x, i) => { if (i % 4 === 0) v = Math.random() < 0.05 ? rnd() : v * 0.7; return (n(rnd()) * 0.8 + v) * (0.4 + x * 0.6); }, 0.3); },
    e3() { if (!ok('e3', 500)) return; const o = osc(), n = lp(0.02);
      play(2.4, (t) => n(rnd()) * 6 * Math.exp(-t * 1.8) + Math.tanh(thud(o, t, 90, 24, 5, 1.6) * 3), 0.75); },
    e4(k = 0) { if (!ok('e4', 40)) return; const a = osc(), b = osc(), p = k % 4 === 3 ? 1.12 : 1;
      play(0.3, (t) => (Math.sin(a(400 * p)) + Math.sin(b(578 * p)) * 0.7) * Math.exp(-t * 14), 0.3); },
    e5() { if (!ok('e5', 1000)) return; const o = osc(), n = lp(0.03);
      play(2.6, (t, x) => (Math.sin(o(45 + 6 * Math.sin(TAU * 5 * t))) * 0.6 + n(rnd()) * 2) * Math.sin(Math.PI * x), 0.4); },
    e6() { if (!ok('e6', 800)) return; const a = osc(), b = osc(), c = osc();
      play(2.2, (t) => (Math.sin(a(196)) + Math.sin(b(233)) + Math.sin(c(294))) / 3 * Math.min(1, t / 0.03) * Math.exp(-t * 1.8), 0.32); },
    // honor back: a heartbeat, then a slow dark swell rising out of it
    revive() { if (!ok('revive', 500)) return; const o = osc(), w = osc(), v = osc();
      play(2.2, (t) => {
        const beats = thud(o, t, 75, 40, 30, 18) + (t > 0.24 ? thud(o, t - 0.24, 70, 38, 30, 18) * 0.85 : 0);
        const k = Math.max(0, (t - 0.4) / 1.8), swell = k > 0 ? (Math.sin(w(110 * Math.pow(2, k))) + Math.sin(v(165 * Math.pow(2, k))) * 0.5) * Math.sin(Math.PI * Math.min(1, k)) * 0.3 : 0;
        return Math.tanh(beats * 2) * 0.9 + swell; }, 0.4); },
    // 3 more taps: four low notes rising, in minor
    honorBack() { if (!ok('honor', 300)) return; const o = osc(), N = [147, 175, 220, 294];
      play(1.0, (t) => { const s = Math.min(3, Math.floor(t / 0.11)), u = t - s * 0.11; return Math.sin(o(N[s])) * Math.exp(-u * (s === 3 ? 4 : 14)); }, BACK_LEVEL); },
  };
})();

/* ---------- 0. the start: the chrome name alone in the dark, lit by your pointer ---------- */
// the name itself is drawn by bg.js. one tap: a wave runs out from your finger, the letters are thrown apart, the music hits,
// and they settle behind the page as it comes up from the dark.
const boot = $('#boot');
let booted = false;
function drop(e) {
  if (booted) return;
  booted = true;
  music.open(); play();                    // must happen right inside the click, or browsers block the sound
  sfx.init(); sfx.tape();
  if (!isIOS) askMotion();
  startBeat();
  setTimeout(checkStarted, 2000);
  const at = e && e.clientX ? [e.clientX, e.clientY] : [innerWidth / 2, innerHeight * 0.4];
  try { letters.enter(at[0], at[1]); } catch (err) {}   // before the page changes: it measures the screen, and that's free now. you always get in, even if the letters never arrived
  boot.classList.add('out'); document.body.classList.replace('booting', 'entering');
  setTimeout(() => { boot.remove(); }, reduce ? 0 : 700);
  setTimeout(() => { document.body.classList.remove('entering'); }, reduce ? 0 : 2200);
}
// the music already plays here, muffled. browsers only allow that after a tap (some let it start by itself), so when it's blocked
// the first press turns the sound on and the second one enters.
let woke = false;
const goText = boot.querySelector('.b-go span');
function bootSays(on) { woke = on; boot.classList.toggle('asleep', !on); goText.textContent = on ? 'press play' : (TOUCH ? 'tap' : 'click') + ' for sound'; boot.setAttribute('aria-label', on ? 'enter the site' : 'turn the music on'); }
function press(e) {
  if (booted) return;
  if (woke) { drop(e); return; }
  bootSays(true); sfx.init(); music.hum(true).catch(() => {});   // if it can't play, the next press still gets you in
  if (typeof letters !== 'undefined') letters.tap(e && e.clientX ? e.clientX : innerWidth / 2, e && e.clientY ? e.clientY : innerHeight * 0.4);
}
boot.addEventListener('click', press); setTimeout(() => sfx.ready(), 250);
document.addEventListener('visibilitychange', () => { if (booted || !woke) return; if (document.hidden) music.hold(); else music.hum().catch(() => { if (!booted) bootSays(false); }); });   // quiet while you're in another tab
// any letter, number, space or enter starts it. keys like f5, tab and shift keep doing their own job
addEventListener('keydown', (e) => { if (!booted && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) press(); } });
boot.focus({ preventScroll: true });

/* ---------- music: our own files (player.js), driven by our own deck ---------- */
const deck = $('#deck'), btnPlay = $('#d-play'), btnMute = $('#d-mute'), vol = $('#d-vol'), seek = $('#d-seek');
const posEl = $('#d-pos'), durEl = $('#d-dur'), cue = $('#d-cue'), artistEl = $('#d-artist'), btnPrev = $('#d-prev'), btnNext = $('#d-next');
const isIOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isIOS) vol.hidden = true;  // iphones only allow the side buttons to change volume
let playing = false, seeking = false, volume = 70, muted = false;
try { const v = parseInt(localStorage.getItem('vol'), 10); if (v >= 0 && v <= 100) volume = v; } catch (e) {}
vol.value = volume;
// the music's real volume: your setting (squared, because that's how ears work), a bit lower on phones, times how far it's ducked
let duckK = 1, duckT = 0, hushed = false;
function musicVol() { music.volume(Math.pow(volume / 100, 1.6) * (TOUCH ? 0.75 : 1) * duckK); music.mute(muted || hushed); }
// phones: while an effect plays, the music dips under it, then comes back up in small steps
function duck(ms) {
  if (!TOUCH || isIOS || !playing || muted || hushed || ms < 60) return;
  clearTimeout(duckT); const to = ms > 500 ? 0.3 : 0.5; if (duckK > to) { duckK = to; musicVol(); }
  duckT = setTimeout(function up() { duckK = Math.min(1, duckK + 0.12); musicVol(); if (duckK < 1) duckT = setTimeout(up, 60); }, Math.min(ms, 2500));
}
// the jumpscare's silence. muting works on every phone
function hush(on) { hushed = on; clearTimeout(duckT); duckK = 1; musicVol(); }
// only touch the page when something really changed: each touch makes the browser lay things out again
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; }, setAttr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fill = (el) => el.style.setProperty('--fill', (el.value / el.max * 100) + '%');
fill(vol);

let starting = false, startT = 0;
// "starting": we asked for a song and it hasn't begun yet (still loading). Gives up after 15 s.
function startingNow(ms = 15000) { starting = true; clearTimeout(startT); startT = setTimeout(() => { starting = false; render(); }, ms); }
music.on.state = (on) => { playing = on; if (on) { starting = false; clearTimeout(startT); beatAgain(); } render(); };
music.on.blocked = () => { starting = playing = false; render(); };
music.on.ended = () => next();
music.on.error = (n) => { if (n < SONGS.length) { goTo(nextSong(), booted && (playing || starting)); if (!booted && woke) music.hum().catch(() => {}); } else { starting = playing = false; render(); } };   // a file that won't load is skipped, but never more than once round the list
music.load(SONGS[0]); musicVol(); tellPhone();
if (document.hidden) bootSays(false); else music.hum().then(() => { if (!booted) bootSays(true); }).catch(() => { if (!booted && !woke) bootSays(false); });
function play() { startingNow(); music.play(); }
function pause() { starting = false; clearTimeout(startT); music.pause(); render(); }
function toggle() { sfx.init(); if (playing || starting) pause(); else { play(); render(); } }
// change song. autoplay = start it right away
// random, but every song gets its turn: drawn from a bag without looking, and the bag is only filled again once it's empty
let bag = [], past = [];
function nextSong() {
  if (!bag.length) bag = SONGS.map((s, i) => i).filter((i) => i !== song || SONGS.length < 2);
  return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
}
function next() { goTo(nextSong(), true); }
function goTo(n, autoplay, goingBack) {
  if (booted && autoplay) sfx.insert();   // first, while "playing" is still true, so phones dip the music under it
  if (!goingBack) { past.push(song); if (past.length > 50) past.shift(); }
  song = (n + SONGS.length) % SONGS.length; bag = bag.filter((i) => i !== song);
  const s = SONGS[song];
  setTempo(s.bpm); music.load(s); musicVol(); tellPhone();
  posEl.textContent = '0:00'; durEl.textContent = fmt(s.dur); seek.value = 0; fill(seek); playing = false;
  if (autoplay) play(); else { starting = false; clearTimeout(startT); }
  render();
}
// back: restart the song if it's more than 3 seconds in, otherwise go to the one before (like a normal music app)
function back() { if (music.time > 3 || !past.length) { music.seek(0); if (!playing) play(); beatAgain(); return; } goTo(past.pop(), true, true); }
btnNext.addEventListener('click', next);   // pressing skip always starts the song
btnPrev.addEventListener('click', back);
// the lock screen, headphones and keyboard media keys control it too
function tellPhone() {
  if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: SONGS[song].title, artist: SONGS[song].artist, album: 'dependszu.vhs', artwork: [{ src: 'img/cover.png', sizes: '512x512', type: 'image/png' }] });
}
if ('mediaSession' in navigator) for (const [k, fn] of [['play', () => play()], ['pause', () => pause()], ['nexttrack', next], ['previoustrack', back], ['seekto', (d) => music.seek(d.seekTime)]]) { try { navigator.mediaSession.setActionHandler(k, booted0(fn)); } catch (e) {} }
function booted0(fn) { return (d) => { if (booted) fn(d); }; }
function render() {
  btnPlay.dataset.s = playing ? 'pause' : 'play'; document.body.classList.toggle('playing', playing);   // the reels turn while it plays
  btnPlay.setAttribute('aria-label', playing ? 'pause music' : 'play music');
  for (const b of btnMutes) { b.classList.toggle('off', muted || volume === 0); b.setAttribute('aria-pressed', String(muted)); }
  checkStarted();
}
// Browsers only allow sound after a click. If the drop couldn't start it, the play button blinks on the beat.
function checkStarted() {
  const blocked = booted && !playing && !starting;
  deck.classList.toggle('nudge', blocked && !reduce);
  cue.textContent = blocked ? 'press play' : starting && !playing ? 'starting… ' + SONGS[song].title : SONGS[song].title;
  artistEl.textContent = [blocked ? SONGS[song].title : '', SONGS[song].artist].filter(Boolean).join(' · ');
  $('#d-track').textContent = `${song + 1}/${SONGS.length}`;
}
btnPlay.addEventListener('click', toggle);
const btnMutes = [btnMute, $('#k-mute')];   // one on the bar, one in the pull-up player (on phones it's only there)
btnMutes.forEach((b) => b.addEventListener('click', () => {
  if (volume === 0) { vol.value = 70; vol.dispatchEvent(new Event('input', { bubbles: true })); return; }   // it was turned all the way down: a tap brings the sound back (and both volume bars hear about it)
  muted = !muted;
  musicVol(); render();
}));
vol.addEventListener('input', () => {
  volume = +vol.value; fill(vol); if (volume > 0) muted = false; musicVol();
  try { localStorage.setItem('vol', volume); } catch (e) {}
  render();
});
seek.addEventListener('input', () => { seeking = true; fill(seek); posEl.textContent = fmt(seek.value / 1000 * music.dur); });
seek.addEventListener('change', () => { music.seek(seek.value / 1000 * music.dur); seeking = false; beatAgain(); });
setInterval(() => {
  const t = music.time, d = music.dur; setText(durEl, fmt(d));
  if (!seeking) { setText(posEl, fmt(t)); seek.value = d ? Math.round(t / d * 1000) : 0; fill(seek); }
}, 250);
// space bar = music play / pause (unless you're on a control, or something else already used the key)
addEventListener('keydown', (e) => {
  if (booted && !e.defaultPrevented && !e.repeat && e.code === 'Space' && !document.activeElement.closest('input, button, a, [role="button"]')) { e.preventDefault(); toggle(); }
});

/* ---------- the play button, top left: the tape plays itself (auto-scroll) ---------- */
// Scrolls the page slowly from where you are to the end. Scroll, swipe or press a key yourself and it pauses.
const autoBtn = $('#autoplay');
let auto = false, autoY = 0, lastT = 0, lastAt = 0, speedX = 1;
const speedsEl = $('#speeds');
const maxY = () => document.documentElement.scrollHeight - innerHeight;
// where the page is and how tall the screen is, asked once, before anything on the page changes. asking after a change makes the browser work out the whole page again
let pageY = scrollY, viewH = innerHeight, viewW = innerWidth, pageM = 1;
addEventListener('scroll', () => { pageY = scrollY; }, { passive: true, capture: true });
addEventListener('resize', () => { viewH = innerHeight; viewW = innerWidth; pageY = scrollY; }, { passive: true, capture: true });
// the button is just an icon: play, pause, or rewind at the end of the tape
const BTN = { play: 'scroll through the page by itself', pause: 'pause the scrolling', rewind: 'rewind to the top and play' };
function setBtn(k) { if (autoBtn.dataset.s === k) return; autoBtn.dataset.s = k; autoBtn.setAttribute('aria-label', BTN[k]); }
function setAuto(on) {
  if (auto && !on) lastInput = performance.now();   // someone was watching: the screensaver starts counting now
  auto = on;
  if (on) {
    if (scrollY >= maxY() - 2) scrollTo({ top: 0, behavior: 'instant' });  // at the end? rewind first
    autoY = lastAt = scrollY; lastT = performance.now(); requestAnimationFrame(autoStep);
  }
  const atEnd = scrollY >= maxY() - 2;
  setBtn(on ? 'pause' : (atEnd ? 'rewind' : 'play'));
  autoBtn.setAttribute('aria-pressed', String(on));
  speedsEl.hidden = !on;   // 1x 2x 3x 4x only while it's scrolling
}
function autoStep(t) {
  if (!auto) return;
  const speed = Math.min(180, Math.max(76, maxY() / 75));   // the whole page in about 75 seconds
  if (Math.abs(scrollY - lastAt) > 3) autoY = scrollY;   // moved some other way (the scrollbar): go on from there
  autoY += speed * speedX * Math.min(0.1, (t - lastT) / 1000); lastT = t;
  scrollTo({ top: autoY, behavior: 'instant' }); lastAt = scrollY;
  if (autoY >= maxY()) { setAuto(false); return; }
  requestAnimationFrame(autoStep);
}
autoBtn.addEventListener('click', () => { if (booted) setAuto(!auto); });
speedsEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  speedX = +b.dataset.x;
  speedsEl.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  sfx.blip(600 + speedX * 300);
}));
['wheel', 'touchstart'].forEach((ev) => addEventListener(ev, (e) => {
  if (auto && !(e.target.closest && e.target.closest('.deck, .osd'))) setAuto(false);
}, { passive: true }));
addEventListener('keydown', (e) => { if (auto && /Arrow|Page|Home|End/.test(e.key)) setAuto(false); });


// small sounds for links and buttons
addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest && e.target.closest('a, .osd-btn, .d-btn, .speeds button');
  if (el && !el.contains(e.relatedTarget)) sfx.blip(el.matches('a') ? 1600 : 1100);
});
addEventListener('click', (e) => { if (!e.target.closest) return; if (e.target.closest('.d-btn, .osd-btn, .rail a')) sfx.blip(800); if (auto && e.target.closest('.rail a')) setAuto(false); });   // picking a section yourself also stops the scrolling

/* ---------- verity ---------- */
// a washed-out ball in the corner. click him: he offers to take you to a random website. say yes (or keep saying no) and he jumpscares you.
// after that he's angry. poke him enough and he does it again; hold him for a while and he forgives you.
// he's also a real ball: grab him and throw him. his eyes follow you, he blinks, and he falls asleep when you do nothing.
const verity = $('#verity'), vBall = verity.querySelector('.v-ball'), vImg = verity.querySelector('img'), vBox = $('#v-box'), vText = $('#v-text'),
  vAct = $('#v-act'), vLoad = $('#v-load'), vUrl = $('#v-url'), vBar = $('#v-bar'), scareEl = $('#scare'), scareText = $('#scare-text');
let vAngry = false, vBusy = false, vPokes = 0, vTyping = 0, vHide = 0, vNo = 0, vScares = 0;
const FACE = 'img/verity-face.png', FACE_MAD = 'img/verity-face-angry.png';   // no eyes: they're separate, so they can move
const LINES = ['leave me alone.', "don't make me do it again.", 'i said leave me alone.', "you clicked. that's on you.", 'stop touching me.',
  'i can see you, you know.', 'go look at the collage or something.', 'why are you still here.', "i'm not a toy.", 'one more time. i dare you.',
  "i'm not mad. i'm just going to remember this.", 'you think this is funny?', 'hold me and say sorry. then maybe.'];
const WARN = ["don't make me do it again.", 'last warning.', 'you asked for it.'];
const FAKE = ['https://www.████████.com', 'https://free-robux.████.net', 'https://totally-safe.link', 'https://your-ip-is.████', HOME.origin + '/?', 'https://▓▓▓▓▓▓▓▓.▓▓▓'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const madFace = new Image(), calmFace = new Image(); madFace.src = FACE_MAD; calmFace.src = FACE; new Image().src = 'img/verity-talk-angry.webp';   // loaded early, so the scare never waits
function setFace(angry) { vAngry = angry; verity.classList.toggle('angry', angry); vImg.src = angry ? FACE_MAD : FACE; vTalk.src = angry ? 'img/verity-talk-angry.webp' : 'img/verity-talk.webp';
  verity.setAttribute('aria-label', angry ? 'verity. he looks angry' : 'verity, a smiling ball. click him'); }
// talking, copied from how he talks in thatmob's videos: his mouth only has two shapes. it snaps open when he speaks and shut when he pauses.
// what really moves is his body: it stretches up from the ground with his voice (up to about 19% taller), and never gets wider.
const vTalk = verity.querySelector('.v-talk'), tall = (k) => { vBall.style.scale = k ? `1 ${(1 + k).toFixed(3)}` : ''; };
function mouth(open) { verity.classList.toggle('talk', open); if (!open) tall(0); }
async function say(text, mad = false, quiet = false) {
  const my = ++vTyping; clearTimeout(vHide); clearTimeout(vOut); vBox.classList.remove('out', 'said'); vQuiet = quiet;
  vBox.hidden = false; vBox.classList.toggle('mad', mad); if (mad) { vBox.classList.remove('mad'); void vBox.offsetWidth; vBox.classList.add('mad'); }
  vAct.hidden = true; vLoad.hidden = true; vText.textContent = '';
  let loud = 0;
  for (let i = 0; i < text.length; i++) {
    if (my !== vTyping) return false;
    const c = text[i]; vText.textContent += c; if (c !== ' ' && !quiet) sfx.type(i);
    if (/[a-z0-9]/i.test(c)) { loud = /[aeiouy]/i.test(c) ? rand(0.11, 0.19) : loud * 0.72; mouth(true); if (!reduce) tall(loud); }   // vowels are the loud part
    else if (/[.?!,]/.test(c)) mouth(false);
    await wait(c === '.' || c === '?' ? 140 : mad ? 26 : 38);
  }
  if (my !== vTyping) return false;
  mouth(false); vBox.classList.add('said'); return true;
}
// closing the box. hideNow: gone at once (he was grabbed, or something bigger is happening).
// hideBox: it switches off like an old tv, shrinks to a dot, and he eats it.
let vOut = 0, vQuiet = false;
function hideNow() { vTyping++; clearTimeout(vHide); clearTimeout(vOut); mouth(false); vBox.classList.remove('out', 'said'); vBox.hidden = true; }
function hideBox() {
  if (vBox.hidden || vBox.classList.contains('out')) return;
  if (reduce) return hideNow();
  vTyping++; clearTimeout(vHide); mouth(false);
  const b = vBox.getBoundingClientRect(), v = verity.getBoundingClientRect();
  vBox.style.setProperty('--tx', (v.left + v.width / 2 - b.left - b.width / 2).toFixed(1) + 'px');      // from the middle of the box to his mouth
  vBox.style.setProperty('--ty', (v.top + v.height * 0.68 - b.top - b.height / 2).toFixed(1) + 'px');
  vBox.classList.add('out'); if (!vQuiet) sfx.tvOff();
  vOut = setTimeout(() => { mouth(true); tall(0.16);
    vOut = setTimeout(() => { hideNow(); squash(1100); if (!vQuiet) sfx.gulp(); }, 330); }, 330);
}
function closeBox(ms) { clearTimeout(vHide); vHide = setTimeout(hideBox, ms); }

/* --- his eyes: they follow the pointer (or your last touch), and he blinks --- */
let vSleep = false, vLastInput = performance.now(), vLookT = 0;
function lookAt(x, y) {
  const r = verity.getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 90) * r.width * 0.055;
  verity.style.setProperty('--ex', (dx / d * k).toFixed(1) + 'px'); verity.style.setProperty('--ey', (dy / d * k).toFixed(1) + 'px');
}
function lookAhead() { verity.style.setProperty('--ex', '0px'); verity.style.setProperty('--ey', '0px'); }
function blink(twice) { verity.classList.add('blink'); setTimeout(() => { verity.classList.remove('blink'); if (twice) setTimeout(blink, 110); }, 110); }
function awake(e) {
  vLastInput = performance.now();
  if (vSleep) { vSleep = false; verity.classList.remove('asleep'); blink(true); }
  if (e && e.clientX != null) { lookAt(e.clientX, e.clientY); clearTimeout(vLookT); vLookT = setTimeout(lookAhead, 4000); }
}
for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(ev, awake, { passive: true });
let vLastY = 0;
addEventListener('scroll', () => { const d = pageY - vLastY; vLastY = pageY; vLastInput = performance.now(); if (vSleep) awake();
  if (Math.abs(d) > 6 && TOUCH) { lookAt(viewW / 2, d > 0 ? viewH * 3 : -viewH * 3); clearTimeout(vLookT); vLookT = setTimeout(lookAhead, 700); } }, { passive: true });
(function blinks() { setTimeout(() => { if (!vSleep && !document.hidden) blink(Math.random() < 0.2); blinks(); }, 2200 + Math.random() * 4200); })();
setInterval(() => {
  if (!booted || document.hidden) return;
  const b = $('.board.merge:not(.done)');                              // solomon's ult is on: he can't look away
  if (b) { const r = b.getBoundingClientRect(); vLastInput = performance.now(); lookAt(r.left + r.width / 2, r.top + r.height / 2); }
  if (!vSleep && !vAngry && !vBusy && vBox.hidden && !auto && performance.now() - vLastInput > 25000) { vSleep = true; verity.classList.add('asleep'); }
}, 400);

/* --- now and then he says something about the part of the page you're on. each line once per visit --- */
const ABOUT = { '01': "that's dependszu. they won't let me leave the corner.", '02': 'this part is live. so am i. :)', '03': "she's proud. don't knock on her card.",
  '04': "her hat is bigger than me.", '05': 'i play chess too. i eat the pieces.', '06': 'everything here moves on the beat. even me.',
  '07': 'leaving? take me with you.', '08': "that's the end of the tape. rewind it. :)" };
let vTalkT = 0, vCh = null, vChT = 0;
setInterval(() => {
  const now = performance.now();
  if (current !== vCh) { vCh = current; vChT = now; }
  if (!booted || vBusy || vAngry || vSleep || !vBox.hidden || document.hidden || !ABOUT[vCh] || now - vChT < 2500 || now - vTalkT < 40000 || $('.board.ult') || secretsEl.getAttribute('aria-expanded') === 'true') return;
  const line = ABOUT[vCh]; delete ABOUT[vCh]; vTalkT = now; say(line, false, true).then((d) => d && closeBox(2200));
}, 1000);

/* --- grab him, throw him, hold him --- */
let vFly = false, vSkip = false, vPetT = 0, vPets = 0, vThrows = 0, drag = null, vRun = 0;
const V = { x: 0, y: 0, vx: 0, vy: 0, a: 0 };
const place = () => { verity.style.transform = V.x || V.y ? `translate(${V.x.toFixed(1)}px, ${V.y.toFixed(1)}px)` : ''; vBall.style.rotate = V.a ? V.a.toFixed(1) + 'deg' : ''; };
function bounds() { const r = verity.getBoundingClientRect(), L = r.left - V.x, T = r.top - V.y; return { x0: -L, x1: innerWidth - L - r.width, y0: -T, y1: 12, R: r.width / 2 }; }
function squash(speed, side) { const k = Math.min(0.32, speed / 4200); vBall.style.scale = side ? `${1 - k} ${1 + k}` : `${1 + k} ${1 - k}`; setTimeout(() => { vBall.style.scale = ''; }, 70); }
function endPet() { clearTimeout(vPetT); vPetT = 0; if (verity.classList.contains('pet')) { verity.classList.remove('pet'); vBusy = false; return true; } return false; }
function startPet() {
  verity.classList.add('pet'); vBusy = true; vSkip = true; hideNow(); vPets++;
  let n = 0;
  (function purr() {
    if (!verity.classList.contains('pet')) return;
    n++; sfx.purr(); if (navigator.vibrate) navigator.vibrate(30);
    if (!vAngry && !reduce) { const h = document.createElement('i'), r = verity.getBoundingClientRect(); h.className = 'v-heart'; h.textContent = '♥';
      h.style.left = r.left + r.width * rand(0.15, 0.75) + 'px'; h.style.top = r.top + 'px'; document.body.append(h); setTimeout(() => h.remove(), 1300); }
    if (n === 2 && !vAngry) say(pick(['hehe.', "that's nice.", "don't tell anyone i like this.", '...keep going.']), false, true).then((d) => d && closeBox(1600));
    if (n === 2 && vAngry) say('...what are you doing.', false, true).then((d) => d && closeBox(1600));
    if (n === 6 && vAngry) { setFace(false); vPokes = 0; vNo = 0; say("...fine. we're good. :)").then((d) => d && closeBox(1800)); }
    vPetT = setTimeout(purr, 520);
  })();
}
verity.addEventListener('pointerdown', (e) => {
  vSkip = false; if (!booted || e.button > 0 || (vBusy && !vFly)) return;
  if (vFly) { vFly = false; vRun++; vSkip = true; }                      // caught in mid-air
  drag = { id: e.pointerId, px: e.clientX, py: e.clientY, x: V.x, y: V.y, moved: vSkip, trail: [] };
  try { verity.setPointerCapture(e.pointerId); } catch (err) {}
  if (!vSkip) vPetT = setTimeout(startPet, 450);
});
verity.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < (verity.classList.contains('pet') ? 26 : 8)) return;
    endPet(); drag.moved = true; vSkip = true; vBusy = true; hideNow();
  }
  verity.classList.add('held'); const b = bounds();
  V.x = Math.max(b.x0, Math.min(b.x1, drag.x + dx)); V.y = Math.max(b.y0, Math.min(b.y1, drag.y + dy)); place();
  drag.trail.push([performance.now(), e.clientX, e.clientY]); if (drag.trail.length > 6) drag.trail.shift();
});
function letGo(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null; endPet();
  if (!d.moved) return;
  verity.classList.remove('held');
  const t = d.trail.filter((p) => performance.now() - p[0] < 120), a = t[0], z = t[t.length - 1], dt = t.length > 1 ? Math.max(12, z[0] - a[0]) / 1000 : 0, cap = (v) => Math.max(-3600, Math.min(3600, v));
  V.vx = dt ? cap((z[1] - a[1]) / dt) : 0; V.vy = dt ? cap((z[2] - a[2]) / dt) : 0;
  fly();
}
verity.addEventListener('pointerup', letGo); verity.addEventListener('pointercancel', letGo);
verity.addEventListener('contextmenu', (e) => e.preventDefault());        // holding him on a phone must not open a menu
verity.addEventListener('dragstart', (e) => e.preventDefault());
function fly() {
  const my = ++vRun, t0 = performance.now(), hard = Math.hypot(V.vx, V.vy) > 1500; let last = t0, hits = 0, slow = 0;
  vFly = true; vBusy = true; verity.classList.add('fly'); if (hard) sfx.whoosh();
  const { R } = bounds();
  (function step(now) {
    if (my !== vRun) return;
    const dt = Math.min(0.032, Math.max(0, (now - last) / 1000)), b = bounds(); last = now;
    V.vy += 2600 * dt; V.x += V.vx * dt; V.y += V.vy * dt; V.a += V.vx * dt / R * 57.3;
    const hit = (s, side) => { if (s < 120) return; hits++; squash(s, side); sfx.bounce(Math.min(1, s / 1800)); if (s > 1500 && navigator.vibrate) navigator.vibrate(15); };
    if (V.x < b.x0) { V.x = b.x0; hit(-V.vx, true); V.vx *= -0.75; } else if (V.x > b.x1) { V.x = b.x1; hit(V.vx, true); V.vx *= -0.75; }
    if (V.y < b.y0) { V.y = b.y0; hit(-V.vy); V.vy *= -0.75; } else if (V.y > b.y1) { V.y = b.y1; hit(V.vy); V.vy = V.vy < 220 ? 0 : -V.vy * 0.62; V.vx *= 0.88; }
    if (V.y >= b.y1 - 0.5) V.vx *= Math.exp(-2.4 * dt);
    place();
    slow = V.y >= b.y1 - 1 && Math.abs(V.vy) < 60 && Math.abs(V.vx) < 130 ? slow + dt : 0;
    if (slow > 0.2 || now - t0 > 5000) return rollHome(my, hard || hits > 6);
    requestAnimationFrame(step);
  })(t0);
}
function rollHome(my, dizzy) {
  const { R } = bounds(), x = V.x, y = V.y, a = V.a, turn = -x / R * 57.3, end = Math.round((a + turn) / 360) * 360, D = Math.max(350, Math.min(1500, Math.abs(x) * 2.2)), t0 = performance.now();
  verity.classList.toggle('dizzy', dizzy);
  (function step(now) {
    if (my !== vRun) return;
    const p = Math.min(1, Math.max(0, (now - t0) / D)), k = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    V.x = x * (1 - k); V.y = y * (1 - k); V.a = a + (end - a) * k; place();
    if (p < 1) return requestAnimationFrame(step);
    V.x = V.y = V.a = 0; place(); vFly = false; vBusy = false; verity.classList.remove('fly'); setTimeout(() => verity.classList.remove('dizzy'), 1400);
    landed(dizzy);
  })(t0);
}
function landed(dizzy) {
  vThrows++;
  if (vAngry) { say(pick(["you'll regret that.", 'i felt every bounce.', 'throw me again. see what happens.']), true).then((d) => d && closeBox(1800)); vPokes++; return; }
  if (vThrows === 5) { say("ok. that's enough throwing.").then((d) => d && closeBox(1600)); return; }
  if (vThrows >= 7) { vThrows = 0; setFace(true); sfx.thock(0.5); say("that's it.", true).then((d) => d && closeBox(1600)); return; }
  say(dizzy ? pick(['whoa. everything is spinning.', 'again. again.', 'i saw the whole page from up there.']) : pick(['wheee.', 'boing.', 'hey. i live in the corner.'])).then((d) => d && closeBox(1500));
}

/* --- the jumpscare. three ways in, then he comes for you. drawn on one small canvas over the whole page --- */
const scareC = $('#scare-c'), G = scareC.getContext('2d'), grain = document.createElement('canvas');
grain.width = grain.height = 128;
{ const c = grain.getContext('2d'), d = c.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }
const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3), span = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
function eyePair(x, y, s, open, dx, dy, pin) {                            // glowing eyes in the dark, with a pupil that looks at (dx, dy)
  for (const k of [-1, 1]) { G.fillStyle = '#ddd'; G.beginPath(); G.ellipse(x + k * s * 1.25, y, s * 0.72, Math.max(0.1, s * open), 0, 0, 7); G.fill();
    if (open > 0.3) { G.fillStyle = '#000'; G.beginPath(); G.arc(x + k * s * 1.25 + dx * s * 0.3, y + dy * s * 0.4, s * (pin ? 0.14 : 0.36), 0, 7); G.fill(); } }
}
// his face. R = radius. open = how far the jaw has dropped (0 = teeth shut). the picture is cut along the line between his teeth.
const pic = (im, ...at) => { if (im.naturalWidth) G.drawImage(im, ...at); };   // a picture that never arrived would stop the whole scare
function face(cx, cy, R, o) {
  const open = o.open || 0, gap = open * 170, s = R / 160;
  const lip = (g, back) => { if (back) { G.lineTo(292, 146 + g); G.quadraticCurveTo(160, 326 + g, 28, 146 + g); } else { G.lineTo(28, 146 + g); G.quadraticCurveTo(160, 326 + g, 292, 146 + g); } };
  G.save(); G.translate(cx, cy); G.rotate(o.rot || 0); G.scale(s, s); G.translate(-160, -160);
  if (!o.mad) { G.globalAlpha = o.alpha == null ? 1 : o.alpha; pic(calmFace, 0, 0, 320, 320); G.fillStyle = '#262626';
    for (const x of [129, 196]) { G.beginPath(); G.ellipse(x, 124, 12, Math.max(1.5, 20 * (o.eye == null ? 1 : o.eye)), 0, 0, 7); G.fill(); } G.restore(); return; }
  if (open > 0) { G.fillStyle = '#000'; G.beginPath(); G.moveTo(28, 146); lip(0); lip(gap, true); G.closePath(); G.fill();   // the throat
    if (open > 0.45) { const r = gap * 0.36, k = span(open, 0.45, 0.95) * 0.75; G.save(); G.globalAlpha = k; G.translate(160, 238 + gap / 2); G.scale(r / 160, r / 160); pic(calmFace, -160, -160, 320, 320); G.globalAlpha = 1; G.fillStyle = '#111';
      for (const x of [-31, 36]) { G.beginPath(); G.ellipse(x, -36, 12, 20, 0, 0, 7); G.fill(); } G.restore(); } }              // someone is in there. smiling.
  G.save(); G.translate(0, gap); G.beginPath(); G.moveTo(-10, 146); lip(0); G.lineTo(330, 146); G.lineTo(330, 330); G.lineTo(-10, 330); G.closePath(); G.clip(); pic(madFace, 0, 0, 320, 320); G.restore();
  G.save(); G.beginPath(); G.moveTo(-10, 146); lip(0); G.lineTo(330, 146); G.lineTo(330, -10); G.lineTo(-10, -10); G.closePath(); G.clip(); pic(madFace, 0, 0, 320, 320); G.restore();
  const w = 1 + open * 0.45;
  for (const x of [117, 202]) { G.fillStyle = '#000'; G.beginPath(); G.ellipse(x, 120, 17 * w, 28 * w, 0, 0, 7); G.fill();
    G.fillStyle = '#fff'; G.beginPath(); G.arc(x + rand(-1.5, 1.5), 122 + rand(-1.5, 1.5), 3.6, 0, 7); G.fill(); }
  G.restore();
}
const LUNGE = 1650;
function drawLunge(t, W, H) {
  const m = Math.min(W, H), open = ease(span(t, 90, 520)) + span(t, 1150, 1650) * 0.35, zoom = Math.pow(span(t, 1150, 1650), 2.4);
  const R = m * (0.12 + 0.5 * ease(span(t, 0, 110)) + 0.16 * span(t, 110, 1150)) * (1 + zoom * 9), shake = reduce ? 0 : m * (t < 1150 ? 0.028 : 0.012);
  const mouth = (78 + open * 85) * R / 160, k = 0.55 + 0.45 * span(t, 900, 1300);
  G.fillStyle = '#000'; G.fillRect(0, 0, W, H);
  const cx = W / 2 + rand(-shake, shake), cy = H / 2 - mouth * k + rand(-shake, shake);
  if (t < 260 && !reduce) { G.globalAlpha = 0.3; face(cx, cy, R * 1.35, { mad: true, open }); G.globalAlpha = 1; }               // a ghost of him, arriving first
  face(cx, cy, R, { mad: true, open, rot: reduce ? 0 : rand(-0.035, 0.035) });
  if (reduce) return;
  for (let i = 0; i < 5; i++) { const y = Math.random() * H | 0, h = 2 + Math.random() * H * 0.07 | 0; G.drawImage(scareC, 0, y, W, h, rand(-0.09, 0.09) * W | 0, y, W, h); }   // torn strips
  if (t < 60 || (t > 1150 && t < 1205)) { G.globalCompositeOperation = 'difference'; G.fillStyle = '#fff'; G.fillRect(0, 0, W, H); G.globalCompositeOperation = 'source-over'; }   // only two flashes, on purpose
  if (t > 1590) { G.fillStyle = '#000'; G.fillRect(0, 0, W, H); }
}
const LOOKERS = [[.5, .42, 1.5], [.2, .2, .8], [.8, .27, 1], [.14, .62, 1.1], [.84, .66, .8], [.36, .8, .9], [.66, .12, .6], [.32, .34, .5], [.68, .54, .55], [.1, .4, .5], [.6, .86, .6], [.9, .47, .5]];
const DREAD = {
  // the lights go out. he's there, far away, smiling. then he isn't smiling.
  lights: { ms: 3500, cut: 2750, draw(t, W, H) {
    G.fillStyle = `rgba(0,0,0,${span(t, 0, 900)})`; G.fillRect(0, 0, W, H); if (t < 1100 || t > 2750) return;
    const m = Math.min(W, H), a = 0.55 * span(t, 1100, 1900), blinkNow = t > 1980 && t < 2090;
    if (t < 2300) face(W / 2, H * 0.46, m * 0.13, { alpha: a, eye: blinkNow ? 0.05 : 1 }); else { G.globalAlpha = 0.6; face(W / 2, H * 0.46, m * 0.15, { mad: true }); G.globalAlpha = 0.45; G.fillStyle = '#000'; G.fillRect(0, 0, W, H); G.globalAlpha = 1; } } },
  // eyes open in the dark, one pair after another. they all look at you. they all close.
  eyes: { ms: 4300, cut: 3500, draw(t, W, H) {
    G.fillStyle = `rgba(0,0,0,${span(t, 0, 500)})`; G.fillRect(0, 0, W, H); if (t > 3500) return;
    const m = Math.min(W, H), wide = t > 3050;
    LOOKERS.forEach(([x, y, s], i) => { const t0 = 700 + i * 170; if (t < t0) return; const o = span(t, t0, t0 + 120) * (wide ? 1.25 : 0.8);
      eyePair(x * W, y * H, s * m * 0.034, o, wide ? 0 : Math.sin(i * 5), wide ? 0 : Math.cos(i * 3), wide); }); } },
  // nothing happens. the music just stops.
  quiet: { ms: 2600, cut: 0, draw() {} },
};
async function jumpscare(second) {
  vBusy = true; hideNow(); egg('offer');
  const kind = vScares === 0 ? 'lights' : vScares === 1 ? 'eyes' : vScares === 2 ? 'quiet' : pick(['lights', 'eyes', 'quiet']), D = DREAD[kind]; vScares++;
  const q = Math.min(1, 560 / Math.max(innerWidth, innerHeight)), W = scareC.width = Math.round(innerWidth * q), H = scareC.height = Math.round(innerHeight * q);
  hush(true); verity.classList.add('hidden-v'); scareText.textContent = ''; scareEl.classList.add('on'); scareEl.classList.toggle('dark', !!D.cut); if (D.cut) sfx.dread(D.cut / 1000);
  let hit = false;
  await new Promise((done) => { const t0 = performance.now(); (function frame() {
    const t = performance.now() - t0; G.globalAlpha = 1; G.clearRect(0, 0, W, H);
    if (t < D.ms) D.draw(t, W, H);
    else {
      if (!hit) { hit = true; scareEl.classList.add('dark'); sfx.scream(second); if (navigator.vibrate) navigator.vibrate([500, 40, 500, 40, 500]); }
      if (t - D.ms > LUNGE) return done(); drawLunge(t - D.ms, W, H);
    }
    if (t < D.ms ? kind !== 'quiet' : true) { G.globalAlpha = 0.1; const gx = Math.random() * 128 | 0, gy = Math.random() * 128 | 0; if (t > 900) for (let y = -gy; y < H; y += 128) for (let x = -gx; x < W; x += 128) G.drawImage(grain, x, y); G.globalAlpha = 1; }
    requestAnimationFrame(frame);
  })(); });
  G.fillStyle = '#000'; G.fillRect(0, 0, W, H);                          // swallowed. black, and dead silent
  await wait(450); scareText.textContent = second ? 'i told you' : 'gotcha'; sfx.thock(0.5);
  await wait(900);
  scareEl.classList.remove('on'); scareText.textContent = ''; sfx.hiss(1); hush(false);
  setFace(true); verity.classList.remove('hidden-v'); restart(verity, 'land');
  await wait(700); verity.classList.remove('land');
  vBusy = false; vPokes = 0;
  say(second ? 'happy now?' : 'heh. your face.', true).then((done) => done && closeBox(1600));
}
verity.addEventListener('click', async () => {
  if (vSkip) { vSkip = false; return; }                                   // that was a throw or a hold, not a click
  if (!booted || vBusy) return;
  squash(700); sfx.thock(vAngry ? 0.6 : 1.4);
  if (vAngry) {
    vPokes++;
    if (vPokes >= 5) {                                         // he warns you, then does it again
      const w = WARN[Math.min(vPokes - 5, 2)];
      const done = await say(w, true);
      if (vPokes >= 7 && done) { await wait(500); jumpscare(true); } else if (done) closeBox(2000);
      return;
    }
    const line = LINES[Math.floor(Math.random() * LINES.length)];
    if (await say(line, true)) closeBox(2200);
    return;
  }
  if (!vBox.hidden && !vAct.hidden) { hideBox(); return; }   // clicking him again closes the box
  if (await say('hey :) want me to take you to a random website?')) vAct.hidden = false;
});
$('#v-no').addEventListener('click', async () => {                     // he only takes no for an answer twice
  sfx.blip(500); vNo++;
  if (vNo < 3) { if (await say(vNo === 1 ? '...ok. maybe later :)' : 'you said that last time.')) closeBox(1400); return; }
  vNo = 0; vBusy = true; await say('you always say no.'); await wait(900); jumpscare(false);
});
$('#v-yes').addEventListener('click', async () => {
  sfx.blip(1400); vBusy = true;
  if (!(await say('ok :) hold still. finding one for you...'))) { vBusy = false; return; }
  vLoad.hidden = false; vBar.style.width = '0';
  const t0 = performance.now(), D = 2200;
  while (performance.now() - t0 < D) {                         // a fake progress bar with fake addresses flickering past
    const x = (performance.now() - t0) / D;
    vBar.style.width = Math.min(100, Math.round((x < 0.7 ? x * 1.25 : 0.875 + (x - 0.7) * 0.2) * 100)) + '%';
    vUrl.textContent = FAKE[Math.floor(Math.random() * FAKE.length)]; sfx.type(Math.random() * 7 | 0);
    await wait(90 + Math.random() * 120);
  }
  vBar.style.width = '99%'; vUrl.textContent = 'connecting…';
  await wait(700);
  await say("hm. it didn't work. sorry :("); await wait(900);         // he lets you relax first
  jumpscare(false);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !vBusy) hideBox(); });

/* ---------- the beat ---------- */
const beatHandlers = [];
const onBeat = (fn) => beatHandlers.push(fn);
let beatN = 0;
// while a song plays, the beat is read from the song itself (its tempo and where its first beat falls), so it never drifts off.
// with no music it keeps going by the clock.
let beatT = 0;
function nextBeat() { if (!playing) return BEAT; const b = 60 / SONGS[song].bpm, p = (music.time - (SONGS[song].start || 0)) / b; return (Math.ceil(p + 0.3) - p) * b * 1000; }
function tick() { beatN++; beatHandlers.forEach((fn) => fn(beatN)); clearTimeout(beatT); beatT = setTimeout(tick, nextBeat()); }
function startBeat() { tick(); }
function beatAgain() { if (!booted) return; clearTimeout(beatT); beatT = setTimeout(tick, nextBeat()); }   // a song just started or jumped: find its beat again
const dot = $('#beatdot');
onBeat(() => { dot.classList.add('on'); setTimeout(() => dot.classList.remove('on'), STEP); });

/* ---------- dithering: every picture becomes pure black and white dots ---------- */
// Atkinson dithering: each pixel becomes black or white, and the leftover error spreads to its neighbours.
// (the grid has a spare edge all around, so nothing has to check if a neighbour exists)
function dither(src, W, H, threshold, out) {
  const R = W + 3, l = new Float32Array(R * (H + 2)), d = out.data;
  for (let y = 0; y < H; y++) for (let x = 0, i = y * R + 1, j = y * W; x < W; x++) l[i++] = src[j++];
  for (let y = 0, j = 0; y < H; y++) for (let x = 0, i = y * R + 1; x < W; x++, i++, j += 4) {
    const old = l[i], v = old < threshold ? 0 : 255, err = (old - v) / 8;
    l[i + 1] += err; l[i + 2] += err; l[i + R - 1] += err; l[i + R] += err; l[i + R + 1] += err; l[i + R + R] += err;
    d[j] = d[j + 1] = d[j + 2] = v; if (d[j + 3] === 0) d[j + 3] = 255;
  }
  return out;
}
function lumOf(ctx, x, y, w, h) {
  const d = ctx.getImageData(x, y, w, h).data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return L;
}
function stretch(L, gamma) {   // darkest 2% -> black, brightest 1% -> white
  // counted, not sorted: how many dots there are of each brightness (in quarter steps) says where the darkest 2% end
  const n = L.length, count = new Uint32Array(1024); for (let i = 0; i < n; i++) count[(L[i] * 4) | 0]++;
  const rank = (k) => { let b = 0; for (let sum = 0; b < 1024; b++) { sum += count[b]; if (sum > k) break; } return b / 4; }, lo = rank(Math.floor(n * 0.02)), hi = rank(Math.floor(n * 0.99)) || 255;
  const to = new Float32Array(1025); for (let b = 0; b < 1025; b++) to[b] = 255 * Math.pow(Math.min(1, Math.max(0, (b / 4 - lo) / ((hi - lo) || 1))), gamma);   // the curve once per brightness, not once per dot
  for (let i = 0; i < n; i++) { const q = L[i] * 4, b = q | 0; L[i] = to[b] + (to[b + 1] - to[b]) * (q - b); }
  return L;
}
// heavy work is done in small bites, so the page can draw (and feel your finger) in between. inLine(): little jobs wait in line, one at a time
const bite = () => (document.hidden ? Promise.resolve() : new Promise((ok) => setTimeout(ok, 0)));
const inLine = (() => {
  const line = []; let on = false;
  const next = () => { const go = () => { if (document.body.classList.contains('entering')) { setTimeout(next, 150); return; } const job = line.shift(); if (!job) { on = false; return; } try { job(); } catch (e) {} next(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 300 }); else setTimeout(go, 50); };
  return (job) => { line.push(job); if (!on) { on = true; next(); } };
})();

/* ---------- 1. the collage ---------- */
// Laid out like a moodboard: photos of different sizes packed edge to edge, a few lying on top of the others.
// Every visit shuffles which photo goes in which spot, and sometimes mirrors the whole layout.
// Two boards: a wide one (computers, tablets sideways) that fits every photo, and a tall one (phones) with fewer, bigger spots.
// On the tall board the photos that didn't fit take turns: every few seconds one swaps in (see cyclePhotos).
// Spots: [x, y, width, height, on top?], measured in hundredths of the board's short side.
const BOARDS = {
  wide: { w: 150, h: 100, slots: [
    [0, 0, 30, 44, 0], [0, 44, 30, 28, 0], [0, 72, 30, 28, 0],
    [30, 0, 18, 30, 0], [48, 0, 18, 30, 0], [30, 74, 36, 26, 0],
    [66, 0, 26, 28, 0], [66, 28, 26, 26, 0], [66, 54, 26, 22, 0], [66, 76, 26, 24, 0],
    [124, 0, 26, 32, 0], [124, 32, 26, 34, 0], [92, 46, 32, 27, 0], [92, 73, 16, 27, 0], [108, 73, 16, 27, 0],
    [30, 30, 36, 44, 1], [92, 0, 32, 46, 1], [124, 66, 26, 34, 1],
  ] },
  tall: { w: 100, h: 150, slots: [
    [56, 0, 22, 34, 0], [78, 0, 22, 34, 0], [0, 46, 30, 38, 0], [30, 46, 26, 38, 0],
    [0, 84, 40, 36, 0], [40, 84, 28, 30, 0], [68, 84, 32, 30, 0], [0, 120, 40, 30, 0], [70, 114, 30, 36, 0],
    [0, 0, 56, 46, 1], [56, 34, 44, 50, 1], [40, 114, 30, 36, 1],
  ] },
};
// How each photo is cropped, whatever spot it gets: [focus x, focus y, trim, brightness, tall spots only?]
const LOOK = {
  0: [.3, .35, 0, .8, 0], 1: [.45, .35, 0, 1, 0], 2: [.45, .4, 0, 1.05, 0], 3: [.74, .36, 0, 1, 1],   // 3: a tall crop hides the sword
  4: [.5, .3, 0, 1, 0], 5: [.5, .4, 0, 1, 0], 6: [.5, .4, 0, 1, 0], 7: [.5, .27, 0, 1.05, 0],
  8: [.5, .35, 0, 1, 0], 9: [.5, .45, .08, 1, 0],
  10: [.55, .4, 0, 1.05, 0], 11: [.47, .34, 0, 1, 0], 12: [.5, .42, 0, 1, 0], 13: [.53, .4, 0, 1.05, 0],
  14: [.42, .36, 0, .92, 0], 15: [.42, .36, 0, 1, 0], 16: [.5, .3, 0, .95, 0], 17: [.5, .42, 0, .85, 0],
};
const PHOTOS = Object.keys(LOOK).map(Number);
const wideScreen = () => innerWidth > 760 || innerWidth > innerHeight * 1.15;
let board2 = wideScreen() ? 'wide' : 'tall', spare = [];
function shuffleTiles() {
  const { w: BW, h: BH, slots } = BOARDS[board2], files = [...PHOTOS];
  for (let i = files.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [files[i], files[j]] = [files[j], files[i]]; }
  spare = files.splice(slots.length);
  // a "tall spots only" photo that landed in a wide spot swaps with a photo in a random tall spot
  const tall = (n) => slots[n][2] / slots[n][3] <= 0.9;
  files.forEach((f, n) => {
    if (!LOOK[f][4] || tall(n)) return;
    const options = slots.map((_, m) => m).filter((m) => tall(m) && !LOOK[files[m]][4]);
    const m = options[Math.floor(Math.random() * options.length)];
    [files[n], files[m]] = [files[m], files[n]];
  });
  const flipX = Math.random() < 0.5, flipY = Math.random() < 0.5;
  return slots.map(([x, y, w, h, top], n) => tileOf(files[n], flipX ? BW - x - w : x, flipY ? BH - y - h : y, w, h, top));
}
function tileOf(f, x, y, w, h, top) { const [fx, fy, trim, gain] = LOOK[f]; return [f, x, y, w, h, fx, fy, trim, top, gain]; }
// [file, x, y, width, height, focus x, focus y, trim, on top?, brightness]
let TILES = shuffleTiles();
const col = $('#collage'), cx = col.getContext('2d', { willReadFrequently: true }), wrap = $('#collage-wrap');
const pics = {};
let CW = 0, CH = 0, rects = [], base = null, hitFrame = null, work = null;   // CW x CH: the board's size in pixels
const tileC = document.createElement('canvas'), tileX = tileC.getContext('2d', { willReadFrequently: true });
wrap.classList.toggle('tall', board2 === 'tall');
function loadPic(f) { return new Promise((ok) => { if (pics[f]) return ok(); const im = new Image(), got = () => { pics[f] = im; ok(); }; im.onload = got; im.onerror = ok; im.src = `img/collage/${f}.jpg`; }); }
const unpack = async (f) => { try { await pics[f].decode(); } catch (e) {} };   // a picture is unpacked beside the page, right before it's drawn
Promise.all(TILES.map(([f]) => loadPic(f))).then(async () => { await buildCollage(); for (const f of [...spare]) await loadPic(f); });
// one photo, cropped to its spot, in grey with its own contrast, then a soft "matte print" tone: blacks lifted a bit, whites toned down
function drawPhoto([f, , , , , fx, fy, trim, , gain], tw, th) {
  const im = pics[f]; if (!im) return false;
  const iw = im.naturalWidth * (1 - trim * 2), ih = im.naturalHeight * (1 - trim * 2), ox = im.naturalWidth * trim, oy = im.naturalHeight * trim;
  const scale = Math.max(tw / iw, th / ih), sw = tw / scale, sh = th / scale;   // "cover" crop around the focus point
  const sx = ox + Math.min(iw - sw, Math.max(0, iw * fx - sw / 2)), sy = oy + Math.min(ih - sh, Math.max(0, ih * fy - sh / 2));
  tileC.width = tw; tileC.height = th;
  tileX.drawImage(im, sx, sy, sw, sh, 0, 0, tw, th);
  const img = tileX.getImageData(0, 0, tw, th), d = img.data, n = tw * th, L = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) L[i] = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11;
  stretch(L, 1); const tone = new Uint8ClampedArray(1021); for (let b = 0; b < 1021; b++) tone[b] = Math.min(228, 16 + 196 * Math.pow(b / 1020, 1.18) * gain);
  for (let i = 0, j = 0; i < n; i++, j += 4) d[j] = d[j + 1] = d[j + 2] = tone[(L[i] * 4 + 0.5) | 0];
  tileX.putImageData(img, 0, 0);
  return true;
}
// darker toward the board's edges, plus film grain
const shade = (v, x, y, w = CW, h = CH) => { const dx = x / w - 0.5, dy = y / h - 0.48; return v * Math.max(0.55, 1 - (dx * dx + dy * dy) * 1.3) + (Math.random() - 0.5) * 16; };
let buildN = 0, building = false;
async function buildCollage(force) {
  // sharp on every screen: draw at the real pixel size of the screen (capped so phones stay fast)
  const B = BOARDS[board2], css = col.getBoundingClientRect().width ? wrap.offsetWidth : 500;
  const want = Math.round(Math.min(board2 === 'wide' ? 1280 : 660, Math.max(320, css * Math.min(2, devicePixelRatio || 1))));
  if (!force && base && Math.abs(want - CW) < CW * 0.12) return;
  // one photo per bite, on a sheet of its own. the board you see changes at the very end, all at once
  const my = ++buildN, tiles = TILES, stale = () => my !== buildN || tiles !== TILES, NW = want, NH = Math.round(NW * B.h / B.w), sheet = document.createElement('canvas'), sx = sheet.getContext('2d', { willReadFrequently: true }), spots = []; sheet.width = NW; sheet.height = NH; building = true;
  const u = NW / B.w;   // every photo keeps to its own spot here. the ones on top are made bigger, with a shadow, in css: they move, so nothing may be painted onto a neighbour
  sx.fillStyle = '#0b0b0b'; sx.fillRect(0, 0, NW, NH);
  for (const t of tiles) {
    const [, X, Y, W, H] = t, top = t[8];
    let x = Math.round(X * u), y = Math.round(Y * u), tw = Math.min(NW, Math.round((X + W) * u)) - x, th = Math.min(NH, Math.round((Y + H) * u)) - y;
    spots.push({ x, y, w: tw, h: th });
    await unpack(t[0]); if (stale()) return;   // a newer one started: this one is old news
    if (!drawPhoto(t, tw, th)) continue;
    sx.drawImage(tileC, x, y);
    sx.strokeStyle = top ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.55)'; sx.lineWidth = Math.max(1, u * 0.25);
    sx.strokeRect(x + sx.lineWidth / 2, y + sx.lineWidth / 2, tw - sx.lineWidth, th - sx.lineWidth);
    await bite(); if (stale()) return;
  }
  const all = sx.getImageData(0, 0, NW, NH), d = all.data, hit = new ImageData(NW, NH), h = hit.data;   // hit: the beat frame, a quick lift in brightness
  let t0 = performance.now(); for (let y = 0, i = 0; y < NH; y++) {
    for (let x = 0; x < NW; x++, i += 4) { d[i] = d[i + 1] = d[i + 2] = shade(d[i], x, y, NW, NH); h[i] = h[i + 1] = h[i + 2] = d[i] * 1.22 + 8; h[i + 3] = d[i + 3]; }
    if ((y & 15) === 15 && performance.now() - t0 > 8) { await bite(); if (stale()) return; t0 = performance.now(); }
  }
  building = false; CW = NW; CH = NH; rects = spots; col.width = CW; col.height = CH; base = all; hitFrame = hit;
  work = cx.createImageData(CW, CH);
  dmg = null;   // the damage map starts over at the new size
  // every photo becomes its own tile, so each one can shake, zoom and light up on its own (like deadlock's hero portraits).
  // the board underneath isn't shown; the tiles copy their part of it.
  layers.forEach((l) => l.el.remove()); layers = [];
  TILES.forEach((t, n) => {
    const r = rects[n], el = document.createElement('div'), inner = document.createElement('div'), c = document.createElement('canvas');
    el.className = `tile g${n % 3 + 1}` + (t[8] ? ' top' : ''); el.setAttribute('aria-hidden', 'true');
    inner.className = 'tile-in'; c.width = r.w; c.height = r.h;
    Object.assign(el.style, { left: r.x / CW * 100 + '%', top: r.y / CH * 100 + '%', width: r.w / CW * 100 + '%', height: r.h / CH * 100 + '%' });
    inner.innerHTML = '<i class="t-light"></i><i class="t-sweep"></i>';
    inner.prepend(c); el.append(inner);
    inner.querySelector('.t-sweep').addEventListener('animationend', () => el.classList.remove('reveal'));
    wrap.insertBefore(el, wrap.querySelector('.sheen'));
    layers.push({ el, c, r });
  });
  focused = null; wrap.classList.remove('focus');
  present(base);
}
// deal the photos again (the shuffle button, or the screen changed shape)
async function reshuffle() { TILES = shuffleTiles(); wrap.classList.toggle('tall', board2 === 'tall'); await Promise.all(TILES.map(([f]) => loadPic(f))); await buildCollage(true); }
// a rip of static across the board, starting at (x, y)
function ripCollage(x, y, power = 1.4) { if (reduce || !base) return; gx = x; gy = y; glitch = 1; startGlitch(); hurt(x, y, power); }
// the tall board: one of the big photos on top swaps for one that's waiting. only that spot is redrawn, so it's cheap
const mayCycle = () => spare.length && base && !building && collageVisible && !document.hidden && !hovering && !glitchTimer && !focused && booted && !document.body.classList.contains('entering');
async function cyclePhotos() {
  if (!mayCycle()) return; await unpack(spare[0]); if (!mayCycle()) return;
  const tops = TILES.map((t, n) => n).filter((n) => TILES[n][8] && !LOOK[spare[0]][4]), f = spare.shift();
  if (!tops.length || !pics[f]) { spare.push(f); return; }
  const n = tops[cycleN++ % tops.length], t = TILES[n], r = rects[n]; spare.push(t[0]);
  TILES[n] = tileOf(f, t[1], t[2], t[3], t[4], t[8]);
  drawPhoto(TILES[n], r.w, r.h);
  const s = tileX.getImageData(0, 0, r.w, r.h).data;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const v = shade(s[(y * r.w + x) * 4], x + r.x, y + r.y), i = ((y + r.y) * CW + x + r.x) * 4;
    base.data[i] = base.data[i + 1] = base.data[i + 2] = v; hitFrame.data[i] = hitFrame.data[i + 1] = hitFrame.data[i + 2] = v * 1.22 + 8;
  }
  if (reduce) present(base); else ripCollage(r.x + r.w / 2, r.y + r.h / 2, 1);
}
let cycleN = 0;
setInterval(cyclePhotos, 4500);
let layers = [];
function present(frame) {
  cx.putImageData(frame, 0, 0);
  layers.forEach(({ c, r }) => c.getContext('2d', { willReadFrequently: true }).drawImage(col, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h));
}

// one photo at a time comes forward: it shakes like deadlock's hero tags, zooms in, a light sweeps over it and follows your pointer.
// the others hold still and dim, like the hero grid in deadlock.
let focused = null;
function focusTileAt(x, y) {
  // found by its spot on the board, not by what's drawn there: the shake moves its edges, and that would make it jump between two photos
  const [cx0, cy0] = toCanvas({ clientX: x, clientY: y });
  let n = -1; rects.forEach((r, i) => { if (cx0 >= r.x && cx0 < r.x + r.w && cy0 >= r.y && cy0 < r.y + r.h) n = i; });   // the top one, if two overlap
  const t = layers[n] ? layers[n].el : null;
  if (t !== focused) {
    if (focused) { focused.classList.remove('on'); focused.style.setProperty('--tx', 0); focused.style.setProperty('--ty', 0); }
    focused = t;
    wrap.classList.toggle('focus', !!t);
    if (t) { t.classList.add('on'); t.classList.remove('reveal'); void t.offsetWidth; t.classList.add('reveal'); sfx.tick(n); }
  }
  if (!t) return;
  const r = rects[n];
  t.style.setProperty('--tx', ((cx0 - r.x) / r.w * 2 - 1).toFixed(3)); t.style.setProperty('--ty', ((cy0 - r.y) / r.h * 2 - 1).toFixed(3));
}
function unfocusTiles() { focusTileAt(NaN, NaN); }   // nowhere
let resizeT = 0;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => {
  if (!Object.keys(pics).length) return;
  const b = wideScreen() ? 'wide' : 'tall'; if (b !== board2) { board2 = b; reshuffle(); } else buildCollage();   // turned the phone? the other board
}, 250); });

// the vhs glitch: hover or touch the collage and the part under you tears, shifts and loses tracking
let glitch = 0, gx = 0, gy = 0, hovering = false, glitchTimer = 0, lastMove = null, collageVisible = true;
new IntersectionObserver(([e]) => { collageVisible = e.isIntersecting; wrap.classList.toggle('away', !collageVisible); }).observe(col);   // away: the photos stop moving
function toCanvas(e) { const r = col.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * CW, (e.clientY - r.top) / r.height * CH]; }
wrap.addEventListener('pointermove', (e) => {
  if (!base) return;
  if (e.pointerType === 'mouse' && !reduce) focusTileAt(e.clientX, e.clientY);
  const [x, y] = toCanvas(e);
  const speed = lastMove ? Math.hypot(x - lastMove[0], y - lastMove[1]) / Math.min(CW, CH) : 0;
  if (lastMove) { gvx = gvx * 0.5 + (x - lastMove[0]) * 0.9; gvy = gvy * 0.5 + (y - lastMove[1]) * 0.9; }
  lastMove = [x, y]; gx = x; gy = y; hovering = true;
  glitch = Math.min(1, glitch + 0.12 + speed * 3);
  if (speed > 0.03) sfx.crunch(Math.min(1, speed * 12));
  startGlitch();
});
wrap.addEventListener('pointerdown', (e) => {
  if (!base) return; [gx, gy] = toCanvas(e); hovering = e.pointerType === 'mouse'; glitch = 1; startGlitch(); hurt(gx, gy, 1.4); sfx.hiss(1); sfx.crunch(1);
  // a quick tap on a phone shows that photo for a moment
  if (e.pointerType !== 'mouse' && !reduce) { focusTileAt(e.clientX, e.clientY); clearTimeout(tapT); tapT = setTimeout(() => { if (!wrap.classList.contains('held')) unfocusTiles(); }, 2000); }   // 2 s: one whole shake
});
let tapT = 0;
wrap.addEventListener('pointerleave', (e) => { hovering = false; lastMove = null; if (e.pointerType === 'mouse') unfocusTiles(); });
wrap.addEventListener('pointercancel', () => { hovering = false; lastMove = null; });
// the damage map: the collage is split into small blocks. your pointer hurts the blocks around it, and they heal over about a second.
// the more a block is hurt, the worse it looks: dull and grey, then interlaced, then smashed into flat blocks, then smeared along your movement.
let dmg = null, DB = 8, DG = 0, DGY = 0, prevOut = null, gvx = 0, gvy = 0, melt = [];
function initDamage() { DB = Math.max(6, Math.round(14 * CW / 1000)); DG = Math.ceil(CW / DB); DGY = Math.ceil(CH / DB); dmg = new Float32Array(DG * DGY); prevOut = new Uint8ClampedArray(base.data); melt = []; }
function hurt(x, y, power) {
  if (!dmg) return;
  const R = Math.min(CW, CH) * (0.03 + 0.03 * power), bx0 = Math.max(0, Math.floor((x - R) / DB)), bx1 = Math.min(DG - 1, Math.floor((x + R) / DB));
  const by0 = Math.max(0, Math.floor((y - R) / DB)), by1 = Math.min(DGY - 1, Math.floor((y + R) / DB));
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
    const dx = (bx + 0.5) * DB - x, dy = (by + 0.5) * DB - y, f = 1 - Math.hypot(dx, dy) / (R * (0.75 + Math.random() * 0.5));   // ragged edge
    if (f > 0) { const n = by * DG + bx; dmg[n] = Math.min(1, dmg[n] + f * (0.25 + 0.55 * power)); }
  }
}
function startGlitch() { if (!reduce && !glitchTimer && base) { if (!dmg) initDamage(); glitchTimer = setInterval(glitchFrame, Math.max(40, STEP / 2)); glitchFrame(); } }
function glitchFrame() {
  if (base && !dmg) initDamage();
  if (!hovering) glitch *= 0.7;
  else hurt(gx, gy, glitch);
  let worst = 0; for (let n = 0; n < dmg.length; n++) { dmg[n] *= 0.84; if (dmg[n] < 0.02) dmg[n] = 0; else if (dmg[n] > worst) worst = dmg[n]; }
  if ((glitch < 0.04 && worst === 0) || !base) {
    clearInterval(glitchTimer); glitchTimer = 0; glitch = 0;
    if (base) { present(base); prevOut.set(base.data); }
    wrap.classList.remove('glitch'); col.style.translate = ''; melt = [];
    return;
  }
  const src = base.data, d = work.data; d.set(src);
  let tile = { x: 0, y: 0, w: CW, h: CH };   // the photo under the pointer (the top one, if two overlap)
  for (const r of rects) if (gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) tile = r;
  // the glitch stays in a small patch around your pointer, and never leaves that photo
  { const s = Math.min(CW, CH) * 0.075, x = Math.max(tile.x, Math.round(gx - s)), y = Math.max(tile.y, Math.round(gy - s * 0.7));
    tile = { x, y, w: Math.max(1, Math.min(tile.x + tile.w, Math.round(gx + s)) - x), h: Math.max(1, Math.min(tile.y + tile.h, Math.round(gy + s * 0.7)) - y) }; }
  const k = glitch, unit = Math.min(CW, CH) / 560, t = performance.now();
  // 1. vertical hold slips: now and then the patch under you rolls up or down
  if (k > 0.35 && Math.random() < 0.12 * k) {
    const roll = Math.round(rand(0.1, 0.4) * tile.h) * (Math.random() < 0.5 ? 1 : -1);
    for (let y = tile.y; y < tile.y + tile.h; y++) {
      let sy = y - roll; if (sy < tile.y) sy += tile.h; if (sy >= tile.y + tile.h) sy -= tile.h;
      d.copyWithin((y * CW + tile.x) * 4, (sy * CW + tile.x) * 4, (sy * CW + tile.x + tile.w) * 4);
    }
    // the seam where it wrapped is a bright line
    const seam = tile.y + ((roll % tile.h) + tile.h) % tile.h; for (let x = tile.x; x < tile.x + tile.w; x++) { const i = (seam * CW + x) * 4; if (seam < CH) d[i] = d[i + 1] = d[i + 2] = 235; }
  }
  // 2. torn rows: wide bands near your pointer rip sideways
  const bands = 2 + Math.round(k * 4);
  for (let b = 0; b < bands; b++) {
    const y0 = Math.round(gy + rand(-0.7, 0.7) * tile.h * 0.6), h = Math.round(rand(2, 12) * unit), shift = Math.round(rand(-1, 1) * tile.w * 0.35 * k);
    for (let y = Math.max(tile.y, y0); y < Math.min(tile.y + tile.h, y0 + h); y++) {
      const row = y * CW;
      for (let x = tile.x; x < tile.x + tile.w; x++) {
        let sx = x - shift; if (sx < tile.x) sx += tile.w; if (sx >= tile.x + tile.w) sx -= tile.w;
        const i = (row + x) * 4, j = (row + sx) * 4; d[i] = d[i + 1] = d[i + 2] = d[j];
      }
    }
  }
  // 3. the damage: every hurt block is dulled, and the worst ones break apart
  const prev = prevOut, mvx = Math.round(gvx), mvy = Math.round(gvy);
  for (let by = 0; by < DGY; by++) for (let bx = 0; bx < DG; bx++) {
    const v = dmg[by * DG + bx]; if (!v) continue;
    const x0 = bx * DB, y0 = by * DB, x1 = Math.min(CW, x0 + DB), y1 = Math.min(CH, y0 + DB);
    const r = Math.random();
    if (v > 0.5 && r < (v - 0.4) * 0.9) {
      // datamosh: this block keeps what was here last frame, dragged along with your movement
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const sx = Math.min(CW - 1, Math.max(0, x - mvx)), sy = Math.min(CH - 1, Math.max(0, y - mvy)), i = (y * CW + x) * 4, j = (sy * CW + sx) * 4;
        d[i] = d[i + 1] = d[i + 2] = prev[j] * 0.97;
      }
      continue;
    }
    if (v > 0.3 && r < v * 0.85) {
      // macroblock: a flat square, sometimes copied from the wrong place (like a broken video file)
      const off = Math.random() < 0.4, ox = off ? Math.round(rand(-2, 2)) * DB : 0, oy = off ? Math.round(rand(-2, 2)) * DB : 0;
      let sum = 0, cnt = 0;
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
        const sx = Math.min(CW - 1, Math.max(0, x + ox)), sy = Math.min(CH - 1, Math.max(0, y + oy)); sum += src[(sy * CW + sx) * 4]; cnt++;
      }
      let g = sum / cnt; g = g * (1 - 0.55 * v) + 62 * v;                 // dull it
      g = Math.round(g / 24) * 24;                                       // crush it to a few greys
      if (v > 0.85 && Math.random() < 0.05) g = 255 - g;                 // now and then a block flips
      for (let y = y0; y < y1; y++) { const i0 = (y * CW + x0) * 4; for (let i = i0; i < i0 + (x1 - x0) * 4; i += 4) d[i] = d[i + 1] = d[i + 2] = g; }
      continue;
    }
    // dull: contrast drains out toward a dead grey, and every other line goes dim (interlace)
    const flat = 1 - 0.75 * v, lift = 72 * v;
    for (let y = y0; y < y1; y++) {
      const dim = v > 0.22 && (y & 1) ? 0.55 : 1;
      for (let x = x0; x < x1; x++) { const i = (y * CW + x) * 4; d[i] = d[i + 1] = d[i + 2] = (d[i] * flat + lift) * dim; }
    }
  }
  // 4. melting: bright streaks drip down from where you are (pixel sorting)
  if (hovering && Math.random() < 0.35 + 0.5 * k) melt.push({ x: Math.round(gx + rand(-1, 1) * CW * 0.03), y: Math.round(gy + rand(-1, 1) * CH * 0.03), len: 0, max: rand(15, 60) * unit * (0.4 + k), w: Math.round(rand(1, 4) * unit) });
  melt = melt.filter((m) => {
    m.len = Math.min(m.max, m.len + rand(6, 14) * unit);
    const ys = Math.max(0, Math.min(CH - 1, m.y));
    for (let x = Math.max(0, m.x); x < Math.min(CW, m.x + m.w); x++) {
      const top = Math.max(src[(ys * CW + x) * 4], 150);
      for (let y = ys; y < Math.min(CH, ys + m.len); y++) { const i = (y * CW + x) * 4, f = 1 - (y - ys) / m.max; d[i] = d[i + 1] = d[i + 2] = Math.max(d[i], top * f * f + 20 * f); }
    }
    return m.len < m.max || Math.random() < 0.6;
  }).slice(-40);
  // 5. lost tracking: a band of white noise rolling across the picture
  if (k > 0.2) {
    const ty = tile.y + Math.round((beatN * 37 + t / 5) % tile.h), th = Math.round(rand(3, 8) * unit);
    for (let y = ty; y < Math.min(tile.y + tile.h, ty + th); y++) for (let x = tile.x; x < tile.x + tile.w; x++) {
      const i = (y * CW + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.random() < 0.5 ? Math.random() * 255 : d[i] * 0.3;
    }
  }
  // 6. dropped lines across the patch
  for (let n = 0; n < Math.round(k * 2); n++) { const y = Math.floor(rand(tile.y, tile.y + tile.h)), o = y * CW * 4; for (let x = tile.x; x < tile.x + tile.w; x++) { const i = o + x * 4; d[i] = d[i + 1] = d[i + 2] = Math.random() < 0.1 ? 200 : 0; } }
  prevOut.set(d);
  present(work);
  wrap.classList.add('glitch');
  col.style.translate = `${rand(-5, 5) * k}px ${rand(-2, 2) * k}px`;
  gvx *= 0.6; gvy *= 0.6;
}
// on every beat while the music plays, the collage takes a small hit
onBeat(() => {
  if (reduce || !collageVisible || !hitFrame || !playing || glitchTimer) return;
  present(hitFrame);
  setTimeout(() => { if (!glitchTimer) present(base); }, STEP);
});

/* ---------- 2. about: words arrive two per beat ---------- */
const lines = ['dependszu. 18.', 'i make edits.', 'right now: coding and learning macos.', 'next stop: electrical engineering.', 'after hours: call of duty and deadlock.'];
const subs = $('#subs');
if (reduce) subs.textContent = lines.join(' ');
else {
  let li = 0, wi = 0;
  (function sub() {
    const w = lines[li].split(' ');
    if (wi < w.length) { subs.textContent = w.slice(0, ++wi).join(' '); setTimeout(sub, BEAT / 2); }
    else setTimeout(() => { subs.textContent = ''; wi = 0; li = (li + 1) % lines.length; sub(); }, BEAT * 4);
  })();
}

/* ---------- 3. live: deadlock-style cards that tilt toward you ---------- */
document.querySelectorAll('.tilt').forEach((card) => {
  if (reduce) return;
  const move = (e) => {
    const r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', ((px - 0.5) * 18).toFixed(2) + 'deg');
    card.style.setProperty('--rx', ((0.5 - py) * 14).toFixed(2) + 'deg');
    card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
    card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    if (!card.classList.contains('hover')) sfx.thock(card.classList.contains('ab') ? 1.3 : 1);
    card.classList.add('hover');
  };
  const leave = () => { card.classList.remove('hover'); card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); };
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerdown', move);
  card.addEventListener('pointerleave', leave);
  card.addEventListener('pointercancel', leave);
  card.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(leave, 400); });
});

// holliday's portrait in two layers: a dotted spotlight behind, and her in front (they slide apart when tilted).
// three faces, all drawn in dots ahead of time so they swap instantly: default, critical (no honor), gloat (honor back).
const PORTRAITS = {}; let portraitNow = 'default';
function setPortrait(name) {
  const c = $('#holliday-art'); if (!PORTRAITS[name]) return;
  c.getContext('2d').putImageData(PORTRAITS[name], 0, 0); portraitNow = name;
}
(() => {
  const c = $('#holliday-art'), x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height;
  const bg = $('#holliday-bg').getContext('2d', { willReadFrequently: true });
  const glow = (ctx) => { const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 4, W * 0.5, H * 0.45, W * 0.72);
    g.addColorStop(0, '#9a9a9a'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  // back layer: just the spotlight, in dots
  inLine(() => { glow(bg); bg.putImageData(dither(stretch(lumOf(bg, 0, 0, W, H), 0.95), W, H, 128, bg.createImageData(W, H)), 0, 0); });
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const o = off.getContext('2d', { willReadFrequently: true });
  function bake(name, src) {
    const im = new Image();
    im.onload = () => inLine(() => {
      const s = Math.min(W / im.naturalWidth, H / im.naturalHeight) * 1.02, dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      o.clearRect(0, 0, W, H); o.drawImage(im, (W - dw) / 2, H - dh, dw, dh);
      const alpha = o.getImageData(0, 0, W, H).data;                  // her outline (where the picture isn't see-through)
      o.clearRect(0, 0, W, H); glow(o); o.drawImage(im, (W - dw) / 2, H - dh, dw, dh);
      const out = dither(stretch(lumOf(o, 0, 0, W, H), 0.95), W, H, 128, o.createImageData(W, H));
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = alpha[i] > 110 ? 255 : 0;
      PORTRAITS[name] = out;
      if (name === portraitNow) setPortrait(name);
    });
    im.src = src;
  }
  bake('default', 'img/holliday.png');
  bake('critical', 'img/holliday-critical.png');
  bake('gloat', 'img/holliday-gloat.png');
})();

// holliday's card gets the same reveal + moving light as the photos
const hcard = $('#holliday');
function lightHolliday(x, y) {
  const r = hcard.getBoundingClientRect(), inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  if (inside && !hcard.classList.contains('hover')) { hcard.classList.add('hover', 'reveal'); sfx.thock(0.75); }
  if (!inside) { hcard.classList.remove('hover'); return; }
  hcard.style.setProperty('--gx', ((x - r.left) / r.width * 100).toFixed(1) + '%');
  hcard.style.setProperty('--gy', ((y - r.top) / r.height * 100).toFixed(1) + '%');
}
if (!reduce) {
  hcard.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') lightHolliday(e.clientX, e.clientY); });
  hcard.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') lightHolliday(-1, -1); });
  hcard.querySelector('.t-sweep').addEventListener('animationend', () => hcard.classList.remove('reveal'));
}

// tap (or click) holliday 3 times: honor lost.
// 1) hard cut: the screen goes white, then black with a huge glitching "honor lost" and the honor bar draining (her sound hits here)
// 2) cut back: the light behind her is out, and her heart line still beats in the header
// 3) on the next two beats two thorned chrome blades go through her picture, one per beat. each one cuts it (the pieces slip apart a little),
//    dust flies out of the cut, and her heart line gets weaker. with the second blade it goes flat. after that dust keeps trickling out of the cuts.
// 3 more taps undo it.
let taps = 0, tapTimer = 0, lastHold = 0, honorBusy = 0, reviveT = 0;
// she comes back: heartbeat, a beam of light sweeps up through her, sparks rise, she glows and gloats for 3 seconds, then she's herself again
function revive(note) {
  clearTimeout(reviveT);
  hcard.classList.remove('dishonor', 'shame'); restart(hcard, 'revive');
  const flatB = hcard.querySelector('.flat b'); if (flatB) flatB.textContent = 'revived';
  sfx.revive(); setTimeout(() => sfx.honorBack(), 900);
  if (navigator.vibrate) navigator.vibrate([60, 120, 60]);
  if (!reduce) {
    const beam = document.createElement('i'); beam.className = 'hl-rise'; hlArt.insertBefore(beam, honorNote); setTimeout(() => beam.remove(), 1000);
    for (let i = 0; i < 22; i++) {
      const m = document.createElement('i'); m.className = 'mote';
      m.style.left = (8 + Math.random() * 84) + '%'; m.style.animationDelay = (150 + Math.random() * 900) + 'ms';
      m.style.animationDuration = (1100 + Math.random() * 900) + 'ms'; const z = 2 + Math.random() * 3; m.style.width = m.style.height = z + 'px';
      hlArt.insertBefore(m, honorNote); setTimeout(() => m.remove(), 2400);
    }
  }
  // the light lifts the blades out of her, the last one first. then her picture is whole again
  xTurn++; clearInterval(dustT); ashX.clearRect(0, 0, 140, 190); hcard.classList.add('xout'); setTimeout(() => hcard.classList.remove('x1', 'x2', 'xout', 'armed'), reduce ? 0 : 700);
  setTimeout(() => { if (!reduce) tearArt(180); setPortrait('gloat'); }, reduce ? 0 : 360);
  honorNote.textContent = note; restart(honorNote, 'show');
  reviveT = setTimeout(() => {
    if (!reduce) tearArt(220); setPortrait('default');
    hcard.classList.remove('revive'); if (flatB) flatB.textContent = 'flatlined';
  }, 3200);
}
const honorNote = $('#honor-note'), impactEl = $('#impact'), cutEl = $('#cut'), hlArt = $('.hl-art'), hlX = $('.hx');
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
// glitch slices: copies strips of her picture, shoved sideways, some flipped to negative
const artC = $('#holliday-art'), glC = document.createElement('canvas'), glX = glC.getContext('2d');
glC.className = 'hl-glitch'; glC.width = artC.width; glC.height = artC.height; glC.setAttribute('aria-hidden', 'true'); hlArt.insertBefore(glC, hlX);
function tearArt(ms) {
  const end = performance.now() + ms, W = glC.width, H = glC.height; let lastF = 0;
  (function f(t) {
    if (t > end) { glX.clearRect(0, 0, W, H); return; }
    if (t - lastF > 48) {
      lastF = t; glX.clearRect(0, 0, W, H);
      for (let k = 4 + (Math.random() * 7 | 0); k--;) {
        const y = Math.random() * H | 0, h = 3 + (Math.random() * 46 | 0), dx = (Math.random() * 2 - 1) * W * 0.2;
        glX.drawImage(artC, 0, y, W, h, dx, y, W, h);
        if (Math.random() < 0.35) { glX.globalCompositeOperation = 'difference'; glX.fillStyle = '#fff'; glX.fillRect(0, y, W, h); glX.globalCompositeOperation = 'source-over'; }
      }
      if (Math.random() < 0.6) { glX.fillStyle = '#fff'; glX.fillRect(0, Math.random() * H | 0, W, 2); }
    }
    requestAnimationFrame(f);
  })(performance.now());
}
// the X. both blades are one picture (img/x-blade.webp), the second is its mirror. BL = where they go through her picture (280 x 380 dots)
const BL = [[18, 14, 262, 366], [262, 14, 18, 366]]; let xTurn = 0, dustT = 0;
// her picture, cut: after blade 1 in two pieces, after blade 2 in four. the pieces move by whole dots, so she stays sharp. near the cuts some dots are gone
const CUT = {}, cutArt = (n) => { if (!CUT[n]) makeCut(n); if (CUT[n]) artC.getContext('2d').putImageData(CUT[n], 0, 0); };
function makeCut(n) {
  const full = PORTRAITS.critical, W = artC.width, H = artC.height, cv = document.createElement('canvas'); if (!full || CUT[n]) return;
  cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
  const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').putImageData(full, 0, 0);
  const m = [W / 2, H / 2], far = (px, py) => [m[0] + (px - m[0]) * 1.5, m[1] + (py - m[1]) * 1.5], a = far(18, 14), b = far(262, 14), c = far(262, 366), d = far(18, 366);
  const parts = n === 1 ? [[a, [W * 1.5, -H], c, 2, -1], [a, [-W, H * 2], c, -2, 1]] : [[a, b, m, 0, -3], [b, c, m, 3, 0], [c, d, m, 0, 3], [d, a, m, -3, 0]];
  x.imageSmoothingEnabled = false;
  for (const [p, q, r, dx, dy] of parts) { x.save(); x.beginPath(); for (const v of [p, q, r]) x.lineTo(v[0] + dx, v[1] + dy); x.closePath(); x.clip(); x.drawImage(src, dx, dy); x.restore(); }
  const im = x.getImageData(0, 0, W, H), D = im.data, len = Math.hypot(244, 352);
  for (let y = 0, i = 3; y < H; y++) for (let X = 0; X < W; X++, i += 4) for (let k = 0; k < n; k++) {
    const l = BL[k], e = Math.abs((X - l[0]) * (l[3] - l[1]) - (y - l[1]) * (l[2] - l[0])) / len; if (e < 26 && Math.hypot(X - 100, y - 172) > 46 && Math.random() < 0.8 * Math.exp(-e / 6.5) * (0.6 + 0.6 * Math.sin(y * 0.09 + k * 2))) D[i] = 0; }   // (100, 172) is her eye: nothing is missing there
  CUT[n] = im;
}
// dust from the cuts: a burst when a blade lands, then a slow trickle, like film. it waits while nobody can see it
const ashC = document.createElement('canvas'), ashX = ashC.getContext('2d'); ashC.className = 'hl-ash'; ashC.width = 140; ashC.height = 190; ashC.setAttribute('aria-hidden', 'true'); hlArt.insertBefore(ashC, honorNote);
const dust = [];
function bleed(n) {
  const from = (k) => { const l = BL[k], t = 0.08 + Math.random() * 0.84; return { x: (l[0] + (l[2] - l[0]) * t) / 2, y: (l[1] + (l[3] - l[1]) * t) / 2 }; };
  const slow = (f) => Object.assign(f, from(Math.random() * 2 | 0), { vx: 0, vy: 0.1, g: 0.012 + Math.random() * 0.02, a: 0.35 + Math.random() * 0.65, p: Math.random() * 7, z: 1 });
  if (n === 1) dust.length = 0;
  for (let i = 0; i < 46; i++) { const s = Math.random() < 0.5 ? 1 : -1, v = 0.4 + Math.random() * Math.random() * 5; dust.push({ ...from(n - 1), vx: s * v * 0.82, vy: -s * v * 0.57 * (n === 1 ? 1 : -1) - 0.5, g: 0.09, a: 1, p: 0, z: Math.random() < 0.25 ? 2 : 1 }); }
  if (reduce) { ashX.clearRect(0, 0, 140, 190); return; }
  let k = 0; clearInterval(dustT);
  dustT = setInterval(() => {
    if (document.hidden || hcard.matches('.rest, .rest *') || (k++ > 34 && k & 1)) return;   // quick at first (28 steps a second), then 14
    ashX.clearRect(0, 0, 140, 190); let keep = 0;
    for (const f of dust) { f.vy += f.g; f.vx *= 0.93; if (f.g > 0.05) f.vy *= 0.97; f.x += f.vx; f.y += f.vy; f.p += 0.09;
      if (f.y > 190) { if (keep >= 34) { f.dead = 1; continue; } slow(f); } keep++;
      ashX.fillStyle = `rgba(255,255,255,${(f.a * Math.min(1, (190 - f.y) / 50)).toFixed(2)})`; ashX.fillRect(f.x + Math.sin(f.p) * 1.5 | 0, f.y | 0, f.z, f.z); }
    for (let i = dust.length; i--;) if (dust[i].dead) dust.splice(i, 1);
  }, 36);
}
// something that has to land on the beat: the first one that comes in `min` ms or later (and if no beat comes, it goes ahead by itself)
const toLand = []; onBeat(() => { const now = performance.now(); for (const w of toLand.splice(0)) now >= w.t ? w.go() : toLand.push(w); });
function atBeat(min, fn) { let did = false; const go = () => { if (!did) { did = true; fn(); } }; toLand.push({ t: performance.now() + min, go }); setTimeout(go, min + BEAT * 1.4); }
function blade(n) {
  hcard.classList.add('x' + n); cutArt(n); bleed(n); sfx.blade(n); if (n === 2) sfx.flatline();
  if (reduce) return;
  if (navigator.vibrate) navigator.vibrate(n === 1 ? 25 : 45); tearArt(n === 1 ? 80 : 130); restart(hlArt, 'hit' + n);
  if (n === 2) { restart(impactEl, 'on'); restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 500); setTimeout(() => { document.body.classList.remove('shade'); hlArt.classList.remove('hit1', 'hit2'); }, 700); }
}
// her card comes into view: fetch the blades, cut the picture and make the sounds, one small job at a time
new IntersectionObserver((l, io) => { if (!l.some((e) => e.isIntersecting)) return; io.disconnect(); for (const n of ['blade', 'glow']) { const i = new Image(); i.src = `img/x-${n}.webp?v=1`; if (i.decode) i.decode().catch(() => {}); }
  for (const f of [() => makeCut(1), () => makeCut(2), () => sfx.made('b1'), () => sfx.made('b2'), () => sfx.made('flat')]) inLine(f); }).observe(hcard);
hcard.addEventListener('click', () => {
  const t0 = performance.now();
  if (t0 - lastHold < 400 || t0 < honorBusy) return;   // letting go of a phone "hold" isn't a tap; and let the moment finish
  clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 1200);   // the 3 taps must come within ~1 s of each other
  taps++;
  restart(hcard, 'tap');
  if (!reduce && taps < 3) tearArt(90);
  hcard.classList.add('armed');   // the blades are fetched now, so they're there when they're needed
  if (taps < 3) { sfx.knock(taps); return; }
  taps = 0;
  const lost = !hcard.classList.contains('dishonor');
  if (!lost) { honorBusy = t0 + 3400; revive('▲ honor restored'); return; }
  honorBusy = t0 + (reduce ? 900 : 700 + BEAT * 3.2);
  sfx.honorLost(); egg('honor');
  if (navigator.vibrate) navigator.vibrate(140);
  const CUT = reduce ? 0 : 560;
  if (!reduce) { restart(cutEl, 'on'); setTimeout(() => cutEl.classList.remove('on'), CUT); }
  setTimeout(() => {
    clearTimeout(reviveT); hcard.classList.remove('revive'); setPortrait('critical');
    hcard.classList.add('dishonor'); restart(hcard, 'shame');
    honorNote.textContent = '▼ honor lost'; restart(honorNote, 'show');
    const my = ++xTurn, go = (n) => () => { if (my !== xTurn) return; blade(n); if (n === 1) reduce ? go(2)() : atBeat(BEAT * 0.6, go(2)); };
    if (reduce) { go(1)(); return; }
    tearArt(200); document.body.classList.add('shade'); atBeat(190, go(1));
  }, CUT);
});

/* ---------- deadlock-style depth tilt ---------- */
// Desktop: the thing turns toward your cursor. Phone: press and hold, then move your finger.
// It eases toward where you point (smooth, like a game menu) and sways a little by itself when left alone.
function depthTilt(el, zone, maxDeg, onHold = () => {}, onRelease = () => {}) {
  let tx = 0, ty = 0, x = 0, y = 0, mouse = false, held = false, holdT = 0, sx = 0, sy = 0, visible = false, running = false;
  // aim is measured on the zone, which never moves (the tilted thing itself would slide out from under the cursor)
  const aim = (cx, cy) => { const r = zone.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (cx - r.left) / r.width * 2 - 1)); ty = Math.max(-1, Math.min(1, (cy - r.top) / r.height * 2 - 1)); };
  zone.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse = true; el.classList.add('active'); aim(e.clientX, e.clientY); });
  zone.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; mouse = false; el.classList.remove('active'); tx = ty = 0; });
  // phone: hold still for a moment to grab it; a quick swipe still scrolls the page as normal
  const let_go = () => { clearTimeout(holdT); if (held) { held = false; el.classList.remove('held'); tx = ty = 0; onRelease(); } };
  zone.addEventListener('touchstart', (e) => {
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY; clearTimeout(holdT);
    holdT = setTimeout(() => { held = true; el.classList.add('held'); aim(sx, sy); onHold(sx, sy); if (navigator.vibrate) navigator.vibrate(8); }, 220);
  }, { passive: true });
  zone.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (held) { e.preventDefault(); aim(t.clientX, t.clientY); onHold(t.clientX, t.clientY); }
    else if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) clearTimeout(holdT);
  }, { passive: false });
  zone.addEventListener('touchend', let_go); zone.addEventListener('touchcancel', let_go);
  zone.addEventListener('contextmenu', (e) => { if (held || e.pointerType === 'touch') e.preventDefault(); });
  const had = {}, put = (k, v) => { if (had[k] !== v) { had[k] = v; el.style.setProperty(k, v); } };   // only what changed
  const frame = (now) => {
    let ax = tx, ay = ty;
    if (!mouse && !held) { ax = Math.sin(now / 2600) * 0.18; ay = Math.cos(now / 3400) * 0.12; }   // idle sway
    const k = mouse || held ? 0.14 : 0.04;
    x += (ax - x) * k; y += (ay - y) * k;
    const far = mouse || held, deg = (v) => (far ? v : Math.round(v * 40) / 40).toFixed(3) + 'deg', p = far ? 3 : 2;   // the idle sway goes in steps too small to see, so most frames have nothing to do
    put('--ry', deg(x * maxDeg)); put('--rx', deg(-y * maxDeg * 0.8)); put('--px', x.toFixed(p)); put('--py', y.toFixed(p));
    if (visible) requestAnimationFrame(frame); else running = false;
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !running) { running = true; requestAnimationFrame(frame); } }).observe(el);
}
if (!reduce) {
  depthTilt(wrap, wrap.closest('figure'), 0, focusTileAt, unfocusTiles);   // 0: the board never tilts, only its depth moves
  depthTilt($('#hero-grid'), $('#main'), 7, (x, y) => lightHolliday(x, y), () => { lightHolliday(-1, -1); lastHold = performance.now(); });
}

// live discord status, through lanyard (a free service that shares discord presence with websites)
const dc = { live: $('#dc-live'), av: $('#dc-av'), ring: $('#dc-ring'), status: $('#dc-status'), custom: $('#dc-custom'), acts: $('#dc-acts') };
const STATUS = { online: 'online ●', idle: 'idle ◐', dnd: 'do not disturb ⊘', offline: 'offline ○' };
const SKIP = /\bcl[a]ude\b/i;   // stays off the card, also in the custom status
const VERB = { 0: 'playing', 1: 'streaming', 2: 'listening to', 3: 'watching', 5: 'competing in' };
let actTimers = [];
function since(ms) { const s = Math.max(0, Math.floor((Date.now() - ms) / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
function showPresence(p) {
  dc.live.textContent = 'live'; dc.live.classList.add('on');
  const st = p.discord_status in STATUS ? p.discord_status : 'offline';
  dc.status.textContent = STATUS[st]; dc.ring.className = 'dc-ring ' + st;
  const u = p.discord_user || {};
  if (u.avatar && /^[a-z0-9_]+$/i.test(u.avatar)) { dc.av.src = `https://cdn.discordapp.com/avatars/${DISCORD_ID}/${u.avatar}.png?size=128`; dc.av.hidden = false; }
  const custom = (p.activities || []).find((a) => a.type === 4 && !SKIP.test(a.state));
  dc.custom.textContent = custom && custom.state ? '“' + custom.state + '”' : '';
  // only the name of what's playing is shown (not file names or other details), plus the song if it's spotify
  actTimers.forEach(clearInterval); actTimers = [];
  dc.acts.replaceChildren();
  for (const a of (p.activities || []).filter((a) => a.type !== 4 && !SKIP.test(a.name)).slice(0, 3)) {
    const li = document.createElement('li'), txt = document.createElement('div'), main = document.createElement('p'), t = document.createElement('p');
    t.className = 't';
    if (a.name === 'Spotify' && p.spotify) {
      main.textContent = `listening to ${p.spotify.song} — ${p.spotify.artist}`;
      if (p.spotify.album_art_url && /^https:\/\/i\.scdn\.co\//.test(p.spotify.album_art_url)) { const img = document.createElement('img'); img.alt = ''; img.src = p.spotify.album_art_url; li.append(img); }
    } else {
      main.textContent = `${VERB[a.type] || 'playing'} ${a.name}`;
    }
    if (a.timestamps && a.timestamps.start) {
      const tick = () => { t.textContent = since(a.timestamps.start) + ' elapsed'; }; tick(); actTimers.push(setInterval(tick, 1000));
    }
    txt.append(main, t); li.append(txt); dc.acts.append(li);
  }
  if (!dc.acts.children.length) { const li = document.createElement('li'); li.className = 'dim'; li.textContent = st === 'offline' ? 'offline right now.' : 'nothing playing right now.'; dc.acts.append(li); }
}
function noSignal() {   // what it said before may be old by now, so it doesn't stay
  dc.live.textContent = 'no signal'; dc.live.classList.remove('on'); dc.status.textContent = '…'; dc.ring.className = 'dc-ring'; dc.custom.textContent = ''; actTimers.forEach(clearInterval); actTimers = [];
  const li = document.createElement('li'); li.className = 'dim'; li.textContent = "can't reach discord right now."; dc.acts.replaceChildren(li);
}
function connectLanyard() {
  let hb = 0, ws; const born = Date.now();
  try { ws = new WebSocket('wss://api.lanyard.rest/socket'); } catch (e) { return; }
  ws.onmessage = (m) => {
    let msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
    if (msg.op === 1) { hb = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ op: 3 })), msg.d.heartbeat_interval); ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: DISCORD_ID } })); }
    if (msg.op === 0 && msg.d && (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE')) showPresence(msg.d);
  };
  ws.onclose = () => { clearInterval(hb); setTimeout(startDiscord, Date.now() - born > 60000 ? 3000 : 30000); };   // asks again soon; only if that fails it says "no signal"
}
function startDiscord() {
  fetch(`https://api.lanyard.rest/v1/users/${DISCORD_ID}`).then((r) => r.json()).then((j) => {
    if (j && j.success) { showPresence(j.data); connectLanyard(); } else { noSignal(); setTimeout(startDiscord, 60000); }
  }).catch(() => { noSignal(); setTimeout(startDiscord, 60000); });
}
startDiscord();

/* ---------- 4. clips: one flash when you land on a clip (never more than one per beat) ---------- */
let lastHit = 0;
document.querySelectorAll('.clip').forEach((c) => c.addEventListener('pointerenter', (e) => {
  const now = performance.now();
  if (reduce || e.pointerType !== 'mouse' || now - lastHit < BEAT) return;
  lastHit = now; c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), STEP); sfx.hiss(0.6);
}));
const aura = $('.s-aura'), ae = $('.s-ae'), aeTc = $('.ae-tc'), siteBars = [...document.querySelectorAll('#bars button')];
let aePos = 0;
onBeat((n) => {
  aura.style.setProperty('--hp', (n % 8 === 0 ? 100 : Math.max(10, 100 - (n % 8) * 12)) + '%');
  aePos = (aePos + 1) % 8;
  ae.style.setProperty('--ph', 8 + aePos * 12 + '%');
  aeTc.textContent = `0;00;0${Math.floor(aePos / 2)};${String((aePos % 2) * 15).padStart(2, '0')}`;
  siteBars.forEach((b, i) => b.classList.toggle('on', i === n % 4));
});
const t0 = Date.now(), rpcEl = $('#rpc-el'), buf = $('#buf'), bufS = $('#buf-s');
setInterval(() => {
  const s = Math.floor((Date.now() - t0) / 1000);
  rpcEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} elapsed`;
  const b = Math.min(60, s); bufS.textContent = b; buf.style.width = (b / 60 * 100) + '%';
}, 1000);

/* ---------- the tape rail + channel static between sections ---------- */
// The square moves with how far down the page you are. Each number sits at the point where its section starts,
// so the square reaches a number exactly when that section reaches the top of the screen.
const head = $('#head'), staticEl = $('#static');
const secs = [...document.querySelectorAll('section[data-ch]')];
const railLinks = Object.fromEntries([...document.querySelectorAll('.rail a')].map((a) => [a.dataset.ch, a]));
let starts = [], current = null, lastStatic = 0;
let railH = 1, headY = -1;
function layoutRail() {
  const M = pageM = maxY() || 1, minGap = 16 / (railH = $('.rail').getBoundingClientRect().height || 1); viewH = innerHeight; pageY = scrollY;
  let prev = -1;
  starts = secs.map((s) => s.getBoundingClientRect().top + scrollY);
  secs.forEach((s, i) => {
    let f = i === 0 ? 0 : Math.min(1, Math.max(0, starts[i] / M));   // the first number is always the top of the tape
    if (f - prev < minGap) f = prev + minGap;   // keep numbers from landing on top of each other
    prev = f;
    railLinks[s.dataset.ch].style.top = (Math.min(1, f) * 100).toFixed(2) + '%';
  });
  onScroll();
}
function onScroll() {
  const M = pageM, y = Math.round(Math.min(1, pageY / M) * railH * 2) / 2 - 4; if (y !== headY) { headY = y; head.style.transform = `translateY(${y}px)`; }
  // the section you're in: the last one whose top has reached a third of the way down the screen (or the end, at the bottom)
  let i = 0;
  starts.forEach((t, n) => { if (t <= pageY + viewH * 0.33) i = n; });
  if (pageY >= M - 2) i = secs.length - 1;
  const ch = secs[i] && secs[i].dataset.ch;
  if (ch !== current) {
    current = ch; $('#osd-ch').textContent = railLinks[ch].querySelector('span').textContent; document.body.dataset.ch = ch;
    Object.values(railLinks).forEach((a) => a.classList.toggle('on', a.dataset.ch === ch));
    const now = performance.now();
    if (booted && !reduce && now - lastStatic > BEAT) { lastStatic = now; staticEl.classList.add('on'); setTimeout(() => staticEl.classList.remove('on'), STEP * 2); sfx.hiss(0.5); }
  }
  if (!auto && booted) { setBtn(pageY >= M - 2 ? 'rewind' : 'play'); }
}
addEventListener('scroll', onScroll, { passive: true });
// re-measure whenever the page changes size (screen turned, pictures or fonts loaded)
new ResizeObserver(() => layoutRail()).observe(document.body);
addEventListener('resize', layoutRail);
layoutRail();


/* ---------- extras ---------- */
const EGGS = { honor: 'honor lost', offer: "verity's offer", terminal: 'the terminal', idle: 'screensaver',
  away: 'come back', late: '3:33', shake: 'shaken', sticker: 'stuck on her cheek',
  film: 'developed', duel: 'quicker than tiana', scratch: 'scratched the tape', pads: 'in the pocket', stars: 'five stars', eject: 'ejected', code: 'the old code',
  drop: 'caught some air', temper: 'he warned you', signal: 'radio silence', aim: 'triple tap', replay: 'clip that' };
// locked: each entry opens only with the right phrase. the phrases are not in this repo.
const VAULT = {
  '1622d8a0cc7868bcd17e052f1ef4f3cf': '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',
  '23dfc4e02489c7b7f54c5171c14b0e6e': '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',
  '383f702edbcd6db2fb0e4925ee62cf01': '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',
  'b9a3cb732f788bda7853529cb2571f92': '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',
  'd4d567f8a5c17221dd89062dbb685b67': 'B05VT3+ZVb0sTNhdgAwdOvGLy6gBSLbb6GOo0NN+iqbW94vUdBk8hqhLvVyIdcBgO7T7Gv82GqCMWHpD69ngCsgDd5TDKFimwL/zBPl42P6fDCEvAwOdD1k08eUd9+a28rE4B1DjT9LMEI6iCJjtcKhhvEjNZdE9WLmgF9sJfOJC0+P30rApAPCvL1TFjFVS0EwoPiojVmvTHguGLkNhfUwcHiTEC8PFMGvI4sizkD79jpsudMN5qgGdfzPNzMnPLygoeMtA/+PdeJVwxkdKw1bkgSX9H92F3LXj0+zAJX0u5LKWICY15O+UlQ1XhATpmypO4zIlnSVZZ7M08ZnHMEgDljVC9GCa7rqUAjgON7JFEdau9ti/xPnwBA2H4wrYcotqG0jwa2EizITii+XqdWtMkacUvm8c4j9qLFr/j87AKbG6tGHD6355YwTucwYU8y5IKcHyL965i1C1zvDSdM7QlG7BWrsuRUaH71DdlQjAtjczJRfsKk9abLRYbpafMBJNoJI8cvI/nTqKIiJBgaRMfvRV9TNneDkkqadJSxq1vjWvufWcBeRZ/nRclD1GMlNclOfFYwOAe/00EEwy4ax1otF1ho7ya637wG6kfL8yddv4Hf+DTLZeBI+6x05hvHPbHdLFTx0s5E08G1YsoMWJ1AiDm7o7LxXMx/Im797kvioRX5Bg36q5BEg8j3xflB1vxLxYK9ThPzmSgHBDRyXhDRqxcunCwDd/wGmBM8J9s9rLwt1JT6cFqRHyfP+npjr/Ewezn45XdAxTj3RXNYTUukl5OoqO8qbQ1dEzKCibHXxJ2FLYvuEitLW9eZCSpAJTlOPGwXbL7/YFIIIVDdcJ5jiGEpWf1yOJ67Wsw8l4035qJml3/JyZbQHU0iDe9NrmhgXC2VxfzG+9NEKmVafCNjKzeuBCKgXXmmbOV9bFf3tQeBEZlxjTlib9TS1J6c9YI643aXDRtVhwi3lUh9ENHZa1aKRmgOOJvVCJPedxf4HPbsDopQr7VCVp+OIagyZIzAIYxLja3KeEgkif9Z0eZ0UDhTOLQO/I5YVSC31bb13PoYHYyhx5KhAsXkUGwNDvbfNjuhbcR2OD7h9TNohmWbD15Qv/RqI85Cq3OGlKnbSMJyeqjo4BsOKe4SBw//mluoxc192hc1hOifEoXEgvI0uyw8GkQRXZOV2jd8fZjMrY7YluV+oBjUz039bGrC/Bq4CTVmuYkFG8w2OYGj9B5Asm8x5f5yvJeuS3h0tixCZwS9+E/Sdt7wWH67jwsEZPyge/aZgHXZ+pueKEZqWTkoFbhVSqFpPBHjImwAP+sxCVWsqmhhea8+Zto3rW+R8xHp5UDeLJAgwYccQIFlRGHY/qDN/YpUBlVXLInvtJ4FjocYURJtEOnaIhyn3H9tNcaZbiqmktjguL76Dab5Rj+beJ+FizQ6rFzFkqeD7GOTa+okFC2yMcZsrF9LxCkdOC0xI2Bn08/s7fs1aBGxGKLrREQyUQ3nUGOm/qSTv9ZNLY+tWf4R4M3UenxcRlmsfb2Mt54YorshRPCvImrxjrnu6AH9RszxnoSvBnMUpRkzwHXtxu79sUc/7Xxb1tzMXy6rlHpXcChVt4DUT/eT1Gs159zCvJhTKaQRhHaFlrXhkN5CcEC0k1aePir4p6sV6gJR/tkn3I/kaLZ09bkZmIkJZ3Z2mWSo80tl2lcim0CLFEwBL2+SrtX5ZZqOn610BdbnR6RzAmYmY+pHpJ1twUKmP/MPIc9JxRsobdx6AJwL5uiQcw9nM2wz0ZT6YjI+zChmvJxglNQdXca0YezEKf3CYb+lXGQ0+e+TZctgr58a7OEpVXiviXExQfyz/3xwVET/AfcabDGmSKfN6r1w/TanjAMujDdwZulVpKpcOtKtE8dG72H7NQbJvjpvegRa6x8quei9Jes7my2eDXszX3KOqzCo0LCEQfQNYNrp0CT8+wGnihHU4bQSdzfsSDwo5qEPiFLEWdYp/Jb7/NYOftiHdbQ0lqjstUtUvNLMBqRKTcwx1PAKB31NfIF/Z2QR2Lw1rwpK1Oe6VIZ+3B2moDTv+Z/wPicUvuqCnnYck8CbRDJs2GbUyydAD8rIdrfmdFXzyHyDa0/UP1Rop9u5sJQoOENqdpMIar32PlWEtn3P/kTUtrDKJtGzYn6ggzBuXl7x8cFJHPHtjgwQNHqSvddctKB9IMbnSnaNnfoIhJTASawnBjzyzxEafsnYfRkQFSOww3nrjCtb6OR4Xqw8LXk6/h76SBcoYnOPAlpFetQkF2jp2NWf+2kciPWgESyq7ee3J7uWYdWxB/krs8Wk1EywGUDdb07G3CphLz0upFqNfkWCo99QoljVSX2QB5wkdoSyGdFVyecv/JD9z6zJ33f1fYB7pglCFFrwvUr/7UV0nycXtWzK/kMCHQAfBEGB4kjub70tzWzrX77RqBJs3DPQpIxEP1TeYk9ANHh31WgOzvA/TE/8yD3xpOBrRe87lvYqofD+opLODTuyDXQ5ngHxoFBx7j70Eq0a9aW2RKYgFwbelIfAYHetRIu0rfD+6Ko49sAZvlJMj/vArRmQfCyRWGZmHRMjjumOil4x2gIrnqbDAi75SuoWXGOfcJcLx7AONNkzzMPH9ZrPy37vG14L/pm7oxhnsPspSHRX0jCTJPkmsjkVPY/qBQLtfStNpY5572gfj9hYHw1PNA1AHorKtcmGxOfZ1N/CoIoqeId61IoW/NTS1gbtj4QXW9u963dY2PrwWYcMeLRcnRI9qT6kG4A5MiuvTrgsKmL7k/b2VgC3bChBnWzw5+pR4Y//VS7g0e/QMNCe5kTlBjETRwU2LbLNMa+MCQXYeN7jj4wGLRCT4L9im7HL7bfSQ99q2t7rLR9d5bZLqIbIAXdDzosRsphmtCvkJntFn3iossF+L2ZPI2p44W/Nl3fLKJZpzt97upZWc4LzUNtcfqCbSOBjCmUvGXJegKWFTC7HJObT2ZP0EhI+q3BsI0mZBuFW/E74F1qeHc40qWMt9yjU7ZBFgAQnQZyvXOLxg2+3PLhbjZMuhXYjWoleDpCCRxXaPYwGEkLD2TzLh9bnWMSSmUmX8Y0/mquPQduIjjLZF0JEPpRq3c9aoe7MnkD51yUReb5HbsNnxOTxgFVCbmh/IyZLXk/nm0RHv5ikF3I/U3gnQifOhbfTWBw+cL+bPaBXC/VB+pd4kVCldzQOuCNZ1IlfLt6s4DLG6aaWOzVCCemRD8nClo+Y8s+PoRKGHk0MzkaxvTIrJTVy02peL4Q8oyAIouQYBO+ZmNucdC34xMZnRNHQ9hZHz7wshm2Dmq0p83fw3puOLNNuTW7JJuK5ZZ0Zysb9ROeBnaNhiySthz+0yGj5smt3LQiRlt9eDkYEfyqbpW58DukVHJodTi0srIQQ94dNhICA5VErtzeojncy/nh800nhZ/5TDEnSCofdX7/RlYC4O9abpJyBqS0PhaxVxOwWx9UC82TLQTAD18M27njUasd6wxr3+lbYIFdKWXpNY/A4XDT/i6qJAm2B2hh4ChOfUIOQ5W4T2W8RezxREdd39E/HXR6pErEW42bzt46bf/SAW1s/lXq9feJ4FhM1RJ0OhSdKS3LkxAcfr2hwvanD8ZlrSwBymz9ixWO+y+A6IcEaU2SFBuqmyEDiLVnb1LJHwk9eYymwo+FmDXy4kPxRXAiLzJYGzsBNmHZk1FySd9BPWriTy/a7nL9hFNGRkoOzkbziXuzNQ3W6Uiob7/aJn0zKIiOAvSw7EzpkiEUYhjNBil5a94zu2204gB+Ea5fxb4wfGjz0al/M9YhAhrsjukDfH8v+RKPkOkShLXA3Q3oAafgW+Gtf6F7DrLkAkSfcFzk0+DMv3GnkW1grLIvRvTOTdKOwCMhIoMBKe5ZqsPOIoD3W7VuHqHp+ZvnpnwWG5JCiHFXMt4BKUIYhaWiaLFSTo7HYjfWxizNj03Fe4CoH63QIkl8FGmxrdzbvwwrDpgECLcAKFwxvkD0BkmlGnuRMqbxeYZJ9cS4m+j4nmQQ11z0dcSny7g8t1nnAPfGTmowzQqbDgT96UN+RWIyWEezXTDbrWql+dnIilHvGZBGnQoXkQLj5GUmo1+Ml591pqzhIAhyAIgMpbhpaWVsHK3WUZmC/NUlGiRO+80M40k6XDy0ZbId/g072jco32yHopHKJNSy8kTQTs5Wxbll4nBr9IzCmGF+Vx+doQDDqfN/J2JLaeJ0esoiZ3/wRujpMXJw9XDflNzQuQ2AIHBAND8h0knvVH1xu03fSHnuzhHFnuBDn2etXsBahbuH6Efsd4icimfrQqpp86Hkjc+HuugG3VicEBKy1c56KIyzW+VDldvwjx9vOFknTnj+YceXhru4nxH5FGKpU7ugZSxSjhb1r1gNmagmSop+h51twLHpobUE+MG0mxvR3rQJncF4ZFDZmf/jCp5sInit9NxH2y1tIy9V9m8Q87aGB9OAtQoKvkBHF6XHyYteKQMV28p6XmzXqxruLSau6/C92HvHMVwN3JBa7qlJQTZPvoVkv1ItXkmwoZMbHqo0wXyUfdDPdTkydmqRevyhpYe2AdgghSddW+lTDCQveQyx/0IOaI9DCYq31ZizVDan6cg0a78c6WyC7GQu2oH2zq+lv+MgbfQ2JArGbm16t9kooNwxBXnHAkIShk0VyGpJIjayKHUT7WvqIUA6QsHSzlC9TU1qxn5Up5G73Mt9bXmekZ3gwa7lpLhLNh2a2qoMQ/k9GkQO/cvPvyXegbl7Y/WQVoCydn816xxQKE3rIFCfqjLTErp7r30C0XgGTMS1iXB4vjDh4dY36K9iT7NTSMTQ/pprw7J5R9lRx2Cl19cvaD/3OL4IIRRhfLpzhkwqy4aI/czNuuPe+yQmpGZAVpPP7L4FZhItLzOhU8hVcLML8YdnWDOsyxgcVL5YGaBfzVstRuJEdF8ageTTU0NXIXSxzoKtvra34OUpLLOxJI5BBFBIDQREzCLCBCrP6cDsfiAi7Q9SORj/esEMAufjgQ5J243A4UD6aBpVtXhWrmAZlTVA3/Htt0UaNzOtBPXmuu2KbPDqn/5ITM448Iub+E65oonbJLou8+J7L0nqHjhcxiRDTQiw3AJAqNtJbMwHkKslnXhP8h2YQRp2H2+jaN/BQ7kEMGjmARyxF5BYmTxVS1FLgTMLc25EFBh04rNbPlba0soCIPfWC8CK/rtR1hNH+/OpdUFANzWTsNS68Gx863orwjr3AeUyeWzSdct1xp/eqBRqgQE98waZ7RMpmC7/63lc00/r5cXQnoTCIj1GqOow0aQ+NyzqWg+m6Wr12alt7+kfSM0+VcExk+/kmhz2eBSdEQ0iNFlVIAKkd39uft2IF+ikapI3mcPdrJ/cq0uOoFG1Ky937i2oiCPk4U30hVgQBZ6dpnH3YdR+m+MaikQNgPneHVeL8iPtW+8fsa57DJ+yUewvL3SAA4ioS7iZd1j0uZGVI95w7c=',
  'd57d8009b7735a609b6e814a4e8c4831': 'y52nMCRYfKecDBESX8wZ2g5f/cPx2cst6Apk6fKL+u7vhjClhxVN34ZFRahzQN/Kv5ykQ6UbWBVFd7raHopKpoecf1tDJZyGHrBcAh0T1n6PwNO+x7PjgZgDYnyGk8vQxdYtsoV9RivSfKHS3YnExK0yC0+w5b1FAJsPTteKcrpoTVgsSBxuKOz+8GvXtdRhwTTIVovv6orJ8zB0ZeBklM2k+MOMPmt0zvUG7mQBX/OPkRfRUQVZ5/gh7zpgC16++uXTsFZ4cy+N+FwxHag6/OV0Id3dsjPPWIz5Vn8+n9h8bUXDerGOi+JBreddsOSV3l/YCXCHNSICNmVgORUKqyLtbM/hqbFQkDBfJHXLWw2zAJ3uJevFLzHyA4QAQPZ6afzlDX+VxypWVj9Op9vmB2udn3NcAG83x+Dfny6XZ2Xv8DezbVWMH9ybsXRfKScypDZhYALwt3FWIquwewYaJPusYiG7Fz16LzYaQ42cqv6qBIqJRRg5f0AMsUG/O/6er5V7U0Xlkm8Gvk2+qoMNQv1Y/6eTC27OCef6SBTNFzDw5qlcCNfBEIv8goUaP/AJB+YjIIwYfPARR7jbIdPgP3A9NjX8K9uyWkGwyHwRJfGJYiovWA7RSg5jhp773SObse2iF4aK6BnQ2eVOdkNbEWxXt7x4XIelfD1TlQo21zzNaGLVlrEOONnZ8LPXLBIhAV5NQyuHBpwrQZIgG+1YPBLI+B8t7jX76HM+kYLvPJpy9/VBx1ZrDPEyFqq8eENS1Yu+auaiPuLxKKYFKzg9j9IU2U+DM25+i6ZUxDoBghahCzJd23zE9O4P94gh7CIE8nrUPXnP47s5ZJA3BwbpPTEL1ipPyUnYsCrhyrB4nT16OobNIe4h165UwjB2ceEL2l06kKpUqrcSYubWupJl1UwZcwhGBc0wBHRMCFEMz2vPZy1kpfcIHz6C/7/MloLJZ7TNUBjH1dV1k2iUJU9oL9X++upA/hQdr9izRB88hlm6d0vhZA9/PeOac7ph2W3fLyENQgVRU9O3vkAgLecnEb0rfcTqALIJBRIuCSE1lU8VR+lDkdm2qzzftvZz+crtMKZX243hIL/kJBJobQdcM2ZcBudHtKKaaO1U++DGsNTL4OVeXIqx6YlbDBQkQnQk+x//YK4Hh768gpewZnH7I/PWBM+uZTgIHs6VHilgNZ+ge1aaD0zIq6prJdoanSmG0lhKKz3rlcOLOjotjC1/O5wupSTxaXFqDT+vT2ZK98tKfKUrkpKEScR5dFWJP6AWuZrP/rWI4d1LoQaFuVoRsRTu47Qu2mL3DFHpsD9rPe4xyWuu3/k1ixDslo1CEu7FjUsf6HjuYthc95Cs/JFcdr0yHiAGb6m56eCJBd4UphLT3yPTEVlFYcKY1MWpeH50ttVONSlkx79pANuby7VXBKnPBclruI7Vj+glLj0/4sgY3rFAVDFRS66Uhxg/42bByJIG2NIK62CBMZY2H5YGYaXKQSLcYzLFt4q6Yjd1tV1lcEEUbAy/u5LoPqdSL8nubBPHVykHFXPJd8yrd08mXKmcgO/glXKxBvAl0SeVY9zXUA2HmTeiNZdAPuqhYK9+c1LDdbDp7wPx/bh5WTXAi9hBKhQ8+NiWWp70eB0+Vk74dWUVfmptaPSxtInJcNPJolhoc65u/u/k+9yvY+v2mu0D6rjUQp608gJeF6EKeEAwPqWEeoGv4ecLSckkchofhPMg/EC6WotUef0kcDl4ibt9xRJltC5JRwirKpPSPZquBoc41qF9wwwV2CFN4yGqQlPCnUIQoiACDPQvUYeB5M4T0omgKRAobHedtvZooZhnqSagrOgOq85ehdJCKvZY6190p996aZ0R7+WZ/mFH7uQgw3fobJeHbHIIYs+V1dc97ZsYrH3t9JiPj4oiKKY5MCVmBM1e4XVlMqnPjakkSQGzLvZs2hZxmTA9WFuRZcu4znkFmvMfYVAdqnqG+5zLdN4oTWWQbJJMk/1etzwpprP/d6DAW5ysVksSwiFa3P9yMVfdzpJBrhFy1j+sXIk1yd2RthHOO1fcdgZqtYQ5KIdZ9sGOQ1ueF6MA0LjCLzr4EScj0hEgFi9+Pa4Xvgk4PUDbZBxBqy79+Guo0mbW0FLCmqbbsmMP7Ki+BolEhnlJaQBshKvZzJpJTSjkq4JwfQszLq5GvfBarqqY8mAVG7CBoZl1imZL3oSjjNNUvNZJFdHHiQwuPtAImALJyED8plJGqCB/9sa8MKSjBsSZMCFkKKQ2x0ujTIWLsyqKLyxeju+2c62Q1mNbNSchoH1/Zlhf00zTabu6+j1eVx+t2wASm7qzKtY750wv8hhrDjdeVhcFgzlkBKAV7PIgskcEMQQrPqdY4F9/X97VbXKnv/jIw6dRgPREc+33sEycLHNwGQDOP55PT+pvzTEMb6qgpSr6ov2cEgY4lxE9v8acpRBsc2lgUpAxmwiR6SM4xdC8eXSpZx6Y0SIQw/8ZFE5CWXtRLbk3/be9c/dL1AqTjTnujXWLzj9bqGqSf9eF8bMJA0mci0ULHeKeWTUK+WKaKsdKtR2Oot7vnV+UvDPZ43eyYp9FMrmirLbQIRm/M5uSoN29qtapSbe9EhBDe6fHZvExWNPMgNSgBLgHoUeXt8zwBDvPL/NkiDijbASWtW9ELfmHM9a9PYznEzMmgDTqSFsj/4fZj8sCXo/VdDbkD6ntey6KEejmH+G2B91R4NDCgX5m/HCXHF/tCphVaZERW/Ji1a+5OB01P+5jqRYj+9Ov1he0cHrI3ZxIbpURiWfzODJ9/m8Amd7X4fnQNIqopqtVerfhmvwWgBLiirCfVrqsnMh/xN9jzyb/ZWdHOcl58cbcXlgrYtSIGTdOMzZnzRSbPiQq0/Fc9bO+7xb3pngRVmo7D7TpHbHALk2KHH0zTRl3gDdqLxoMuvbHFnxb5eJ9wCwZN4m0n3KZbMWSOUSoOuP9EwCjzzIHSq26ek2ib1m7xn5LBdGnsiGuruAFkL7axv/w5p7Lfh4AIv9Gq/15BgG/aUGFuwGlv+NhVNJa4hdIAmwXSmzkxRVpnU8gOk+gRRDgY4CkvFH7MoA0Ym2BjZ2BHXJy3RZLEFsa+9gV30N2jAJvXbqj2ffpbP3C987Oz07lgif2V0ELpIfCuJ5HrhqfMInJ72tPXgWPnSimv7x/i6NhWicnpOx0Cs4c0uLhn37rZ0vhKhOfhgfpfUwXp+LzNcDFtlj7mVDCvgywgOOu3ywFZZp8TOLOlwtzdvgpB57WiNZ7IF+zTtAZ5j4Upx/JHT+76Vi4jHEYbj1/CokBLhzjOsJXQVsU/D9f5sCwieKiw8ME/z6Fu7Akq4nS6nNPLU7Jc2FE2CRDrxU0M5tU+YTIn97WErRxyTt3j4DbHivLDW1T7TfFMA+cYh3dKBUvehpo/ixVKlEFon4VkGg84U0Bgu6hBoVeeRymXihB+If6UKyOBm9+AeY0yhZ+PTMFtRSaMyoYTKeKeS6mCubwPQB8BZhxTCOaj0wJVTMJipXFJ1wGwBK/FQia/5OdA9nnb4vShzIr+cu8zMAykNn9ykDmgsNWAYHNTjS0YDO8TmhA8zVWaHlFK+fUHuZbEQidvweDB6gW+OdhTEYLsCYznK78318kWwc5JgZ4xf1UVJKDqS25aSNRr5BDEcRDLcOBfxgDhd2ROXYH7ISMtnhvat/hPjw27zuODYL7aS1pE+FO9lxdj2nzJBo1EQ1lIcs0eWIBJrUH8QKHT1/1ZqTjJoHg05g+SB6r4QWwBkNGN1n0CcPBpU0TFID4iXFl5Qc1SPrR2fjF+Jn60DoUNjB+74/sc8y9rh5iYefTBf4SoNm8Ikxagh3z6q0oKUAzTjR1DaL0iEhYC7VoB6i9B3WCNHR01rxf5txcFibv3j+c+/PkusTTDLxBY715ndiJIXsR4CCFcod/iOno4XHHdKbgiP78aQG11i7DYPIGTLq83SroUv4oEDU3PP4NNJw6TOMGx2D5h+L9f+cluAd+6PPqKWKZDoPoA5P3nBjjEx1Xv6P/G0JSLshXEV+iuY75GpGxU8okn7dRU73CxYApXExs+CzQKTmwTph4TeQICJYxUTVvRkRaVWJS2m3ZUGZKbIT3snjaf9P5wtHWTiHFfEBUiKIfXuiTL8OQLTk0RmBrHD9IVleVdW39urxmU+4+5pbsbeU3FX+5n4tqcCegTNHwwflwTFXLl02lWkMzvzO8/wRFC6Eo3oHEhPNe0EWuRRBwrxDOU/eoI6lVqj5QnqzbSMzrKNf8ZYNhY2fuOHykMvAF5eY/QyflH3v7EPBriRhsdz/PeTzUs/wswNXFljpCWTO+GBVq0pWmhMPiqlKfvf0a7DvaX8mr7LILlWvCZQYmq5YlvwykrFCyIH5jhZwh72v6KBUOBTXBDdfjmr/Kkl+CUVqhlNL4cxFvHPuw1YQbXH9FGyyW6Ick0xvv/Okhj9J2PIq1vzPgqeU1GNFi0Cm37tM3rA/9ivshdjhkAd395SBfnVpxwZKIS/x0mS7B5o506nHu8qHCbEo7XpzQ9tPQshMwobm3NwKnOJR/pazeMzFoxp1C8iqD8ALuX7Rh8h7eSn4wAVAAhYCXRd/Z9jmpAzctDDaVX7OT+/ahyLv0h0WvRtLzgP49wEz3Pa4hdbBitAZrrQFKZClAnxTvXvIYu4tsX6oMeVudOAT/XYTMF5tKlrhbLMIKzHoR3prufcow7Kp1k499CVb2Nkc/7ViJgMQzyjFR2JET+myvVAonrnUPn36bK06IY+TqRi32GopLf3/ku9xEjANV1qDudDecq06+/xxKJHIuFiucfS9tNK7LJkDBv/n/zS0/kzV/iDO120gBOluLU81Jq3nTdILMIMJE414Apw9MTWh49GoCvENKwraG9TjmyAXc39CYfDa1OJpxlSnHhEgDHBMSkzXKzDvCxt0VdELh0wS9jBqYrzjwCXqFd9sGP3l/GfwlSVOnkn8m6204bcEvzaK56HTS3XT4qFdFlOF5Lwz0BlMmw2+kSiKTUxM5vv4BwJTqPp/l8I4Wy6yWTI5fQQrsxFAKnja3wqbdZYt6kW7LpYGNVadrhuJbNSwAUJ6eX328WDwAB7ib9OUvYuhwyeOIJcXPiKji/w75oYWI+kE+K/6vl2WLCa2rQCf+C4E43LuYM46pABZ8Ss2KzSBy3BOyb6AmX9W4H4B+yVBqbHF4FG/jVWK50B1TSRLFKSCK7y+ILKLfzpt25Nkw5bGuqZak8xzr9DD797lNuuzfYAQJ3uhoG51zmA0e+HWU29+YMVaXbUEv0GhtyLCnEiujn2Yfad6zGN52e3ETrD4PV76sYNP5weZXHdRoHg10u79hzupRM+rU3S2ee649m9ROM1el4f45XDKksowQjykEr0lUgqQkYlw/s0+D3IOD3Q3FLHLmvUVD1WCCwGNJY+w2980YOwWOnJJPodgqUqui5aaU2T6kRbgJdryi8+xZrs3tJ1iPP44QCx4jQqA=',
  'ddd7be9f31527277d8801835068c2863': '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',
};
const EGG_N = Object.keys(EGGS).length + Object.keys(VAULT).length;
let found = {};
try { found = JSON.parse(localStorage.getItem('eggs') || '{}') || {}; } catch (e) {}
const secretsEl = $('#secrets'), toastEl = $('#toast'), fx = $('#fx');
// where to look. hints only: never the phrases themselves
const HINTS = { honor: 'holliday has her pride. knock on her card.', offer: "verity has a deal for you. don't stop poking him.",
  terminal: 'keep time with the bpm counter, up in the corner.', idle: 'leave the tape running. hands off.',
  away: 'leave. then come back.', late: 'visit at the strangest hour of the night.', shake: 'on a phone: shake things up.',
  sticker: "tiana's cheek has company.",
  film: 'the photos on top of the page are only prints. knock twice on one.', duel: 'read what tiana likes. then ask her.',
  scratch: 'every tape has two reels. put a finger on one and turn it.', pads: 'one of the clips has four squares. they make noise. stay on the beat.',
  stars: 'the background sparkles. be quick.', eject: 'at the very end, one small light. press it, and don\'t let go.',
  code: 'up, up, down, down… you know the rest. (no keyboard? the terminal takes u, d, l, r.)',
  drop: 'gravity works in the clips too. so does the cowgirl.', temper: 'the small verity in the clips says stop. does he mean it?', signal: 'color only comes back when it means something. make it mean everything.',
  aim: 'project aura needs a steady hand. be quick.', replay: 'the buffer holds a minute. wait for all of it.' };
const PHRASE_HINT = 'a phrase. 15 letters. type it anywhere, or find the terminal.';
let names = {};
try { names = JSON.parse(localStorage.getItem('eggnames') || '{}') || {}; } catch (e) {}
const secList = $('#sec-list'), secItems = $('#sec-items');
function renderSecrets() {
  const n = Object.keys(found).filter((k) => EGGS[k] || VAULT[k]).length;
  secretsEl.textContent = `secrets ${n}/${EGG_N}`; secretsEl.classList.toggle('none', n === 0); secretsEl.classList.toggle('all', n === EGG_N);
  $('#sec-n').textContent = `${n}/${EGG_N}`;
  secItems.textContent = '';
  [...Object.keys(EGGS), ...Object.keys(VAULT)].forEach((k, i) => {
    const li = document.createElement('li'), got = !!found[k];
    li.className = got ? 'got' : 'hid';
    const name = got ? (EGGS[k] || names[k] || 'a phrase') : '???';
    li.innerHTML = '<b></b><span></span><em></em>';
    li.children[0].textContent = String(i + 1).padStart(2, '0');
    li.children[1].textContent = name;
    li.children[2].textContent = got ? 'found' : (EGGS[k] ? HINTS[k] : PHRASE_HINT);
    if (!got) { li.tabIndex = 0; li.setAttribute('role', 'button'); li.setAttribute('aria-label', `secret ${i + 1}, not found. show hint`); }
    secItems.appendChild(li);
  });
  return n;
}
// fades in and out. click (or tap) the button to open it; click it again, click anywhere else or press esc to close it.
// (on a computer the button itself only shows while you hover it: see style.css)
let secOpen = false, secT = 0;
function openSecrets(on) {
  if (on === secOpen) return; clearTimeout(secT); secOpen = on; secretsEl.setAttribute('aria-expanded', on);
  if (on) { secList.hidden = false; requestAnimationFrame(() => secList.classList.add('on')); sfx.blip(500); }
  else { secList.classList.remove('on'); secT = setTimeout(() => { if (!secOpen) secList.hidden = true; }, 260); }
}
secretsEl.addEventListener('click', (e) => { e.stopPropagation(); openSecrets(!secOpen); });
secItems.addEventListener('click', (e) => { const li = e.target.closest('li.hid'); if (li) { li.classList.toggle('show'); sfx.tick(); } });
secItems.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li.hid')) { e.preventDefault(); e.target.click(); } });
addEventListener('pointerdown', (e) => { if (!secList.hidden && !(e.target.closest && e.target.closest('#sec-list, #secrets'))) openSecrets(false); }, { passive: true });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !secList.hidden) openSecrets(false); });
let toastT = 0;
function toast(msg, ms = 2600) { toastEl.textContent = msg; toastEl.hidden = false; restart(toastEl, 'show'); clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, ms); }
function egg(id, name = EGGS[id]) {
  if (found[id] || !name) return;
  found[id] = 1; try { localStorage.setItem('eggs', JSON.stringify(found)); } catch (e) {}
  if (!EGGS[id]) { names[id] = name; try { localStorage.setItem('eggnames', JSON.stringify(names)); } catch (e) {} }
  const n = renderSecrets(); restart(secretsEl, 'bump');
  setTimeout(() => { sfx.found(); toast(n === EGG_N ? `all ${EGG_N} secrets found. verity is proud of you.` : `secret found: ${name} · ${n}/${EGG_N}`, n === EGG_N ? 5000 : 2600); }, 300);
}
renderSecrets();
const later = (ms) => new Promise((r) => setTimeout(r, ms));
function bigWord(text, ms) { const b = document.createElement('b'); b.className = 'x4'; b.textContent = text; fx.appendChild(b); restart(b, 'on'); setTimeout(() => b.remove(), ms); return b; }

function fx0(T) {
  if (vBusy) return; hideNow(); vBusy = true; sfx.e5(); restart(verity, 'roll');
  setTimeout(() => { verity.classList.remove('roll'); vBusy = false; say(vAngry ? T[0] : T[1], vAngry).then((d) => d && closeBox(1500)); }, 2600);
}
let x1T = 0, x1Say = '';
function fx1(T) { x1Say = T[0]; document.body.classList.add('x1'); clearTimeout(x1T); x1T = setTimeout(() => document.body.classList.remove('x1'), 15000); }
addEventListener('click', (e) => {
  if (!document.body.classList.contains('x1') || (e.target.closest && e.target.closest('.deck, .osd, #term, .v-box'))) return;
  e.preventDefault(); e.stopPropagation(); sfx.e1();
  const h = document.createElement('i'); h.className = 'x2'; h.style.left = e.pageX + 'px'; h.style.top = e.pageY + 'px';
  document.body.appendChild(h); setTimeout(() => h.remove(), 9000);
  if (e.target.closest && e.target.closest('#verity') && !vBusy) say(x1Say, true).then((d) => d && closeBox(1200));
}, true);
let x3Busy = false;
async function fx2() {
  if (x3Busy) return; x3Busy = true;
  const k = document.createElement('div'); k.className = 'x3'; fx.appendChild(k); sfx.e2();
  await later(1100); k.remove(); sfx.e3();
  if (navigator.vibrate) navigator.vibrate([250, 50, 120]);
  if (!reduce) { restart(impactEl, 'on'); restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 800); }
  const bits = [], cx = innerWidth / 2, cy = innerHeight / 2;
  for (let i = 0; i < (reduce ? 0 : 40); i++) {
    const b = document.createElement('i'); b.className = 'bit'; const sz = 4 + Math.random() * 9; b.style.width = b.style.height = sz + 'px';
    b.style.background = Math.random() < 0.5 ? '#ddd' : '#777'; fx.appendChild(b);
    const a = Math.random() * Math.PI * 2, v = 300 + Math.random() * 700; bits.push({ b, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 300, r: Math.random() * 720 });
  }
  const t0 = performance.now(); let last = t0;
  (function step(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t; const age = (t - t0) / 1400;
    for (const p of bits) { p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.b.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.r * age}deg)`; p.b.style.opacity = String(1 - age); }
    if (age < 1) requestAnimationFrame(step); else { bits.forEach((p) => p.b.remove()); x3Busy = false; }
  })(t0);
  if (reduce) x3Busy = false;
}
function fx3(T) {
  hcard.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => {
    if (hcard.classList.contains('dishonor')) { revive(T[0]); return; }
    restart(hcard, 'spin'); sfx.honorBack(); honorNote.textContent = T[0]; restart(honorNote, 'show');
  }, 700);
}
let x4Busy = false;
function fx4(W) {
  if (x4Busy) return; x4Busy = true;
  let i = 0;
  (function hit() {
    if (i >= W.length) { x4Busy = false; return; }
    bigWord(W[i], BEAT / 2 - 10); sfx.e4(i);
    if (!reduce && (i === 3 || i === 7)) { document.documentElement.classList.add('neg'); setTimeout(() => document.documentElement.classList.remove('neg'), BEAT / 2); }
    i++; setTimeout(hit, BEAT / 2);
  })();
}
function fx5(T) {
  document.documentElement.classList.add('neg'); sfx.hiss(1); bigWord(T[0], 1600);
  if (!reduce) { restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 800); }
  setTimeout(() => document.documentElement.classList.remove('neg'), 3200);
}
function fx6(T) {
  if ($('#x5')) return;
  const m = document.createElement('div'); m.id = 'x5';
  const d = new Date(), hh = d.getHours() % 12 || 12, mm = String(d.getMinutes()).padStart(2, '0');
  m.innerHTML = T[0].replace('{time}', `${hh}:${mm}`);
  document.body.appendChild(m); sfx.e6();
  const close = () => { m.classList.add('out'); setTimeout(() => m.remove(), 300); };
  m.querySelector('.x5-ok').addEventListener('click', close); setTimeout(close, 7000);
}
const FX = [fx0, fx1, fx2, fx3, fx4, fx5, fx6], styled = {};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// phrase -> slow one-way hash. half of it finds the entry, the other half is the key that opens it.
async function unlock(phrase) {
  const p = phrase.toLowerCase().replace(/[^a-z]/g, '');
  if (p.length !== 15 || !window.crypto || !crypto.subtle) return false;
  try {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('dependszu.vhs'), iterations: 300000 }, base, 256));
    const id = [...bits.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!Object.prototype.hasOwnProperty.call(VAULT, id)) return false;
    const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['decrypt']), raw = unb64(VAULT[id]);
    const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))));
    if (!styled[id]) { styled[id] = 1; const sh = $('link[rel="stylesheet"]').sheet; d.css.forEach((r) => sh.insertRule(r, sh.cssRules.length)); }
    FX[d.f](d.t); egg(id, d.name); return true;
  } catch (e) { return false; }
}
let typed = '', checking = false, waiting = '';
async function checkTyped(p) {                   // one check at a time; while busy, remember only the newest
  if (checking) { waiting = p; return; }
  checking = true;
  while (p) { waiting = ''; if (await unlock(p)) { typed = waiting = ''; } p = waiting; }
  checking = false;
}
addEventListener('keydown', (e) => {
  if (!booted || e.ctrlKey || e.metaKey || e.altKey || !/^[a-z]$/i.test(e.key) || (e.target.closest && e.target.closest('input, textarea'))) return;
  typed = (typed + e.key.toLowerCase()).slice(-15);
  if (typed.length === 15) checkTyped(typed);
});
const term = $('#term'), termIn = $('#term-in'), termOut = $('#term-out');
let bpmTaps = 0, bpmT = 0;
$('.osd.tr').addEventListener('click', () => {
  if (!booted) return; bpmTaps++; clearTimeout(bpmT); bpmT = setTimeout(() => { bpmTaps = 0; }, 1500);
  if (bpmTaps >= 5) { bpmTaps = 0; term.hidden = false; termOut.textContent = 'type a secret phrase.'; termIn.value = ''; termIn.focus(); sfx.blip(900); egg('terminal'); }
});
termIn.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') { term.hidden = true; return; }
  if (e.key !== 'Enter') return; e.preventDefault();
  const w = termIn.value.trim().toLowerCase(); termIn.value = '';
  if (w === 'help') termOut.textContent = `there are ${EGG_N} secrets. some are phrases. some are not.`;
  else if (w === 'exit' || w === 'quit') term.hidden = true;
  else if (window.isOld && window.isOld(w)) { term.hidden = true; termIn.blur(); window.oldCode(); }
  else if (await unlock(w)) { term.hidden = true; termIn.blur(); }
  else { termOut.textContent = `unknown: "${w.slice(0, 24)}"`; sfx.hiss(0.4); }
});
addEventListener('pointerdown', (e) => { if (!term.hidden && !(e.target.closest && e.target.closest('#term, .osd.tr'))) term.hidden = true; }, { passive: true });

// --- screensaver: leave it alone for a minute ---
const idleEl = $('#idle'), iLogo = $('#i-logo'), iSp = $('#i-sp');
let lastInput = performance.now(), idleOn = false, idleStart = 0, wokeAt = -1e9;
function stopIdle() { idleOn = false; idleEl.hidden = true; }
addEventListener('click', (e) => { if (performance.now() - wokeAt < 500) { e.preventDefault(); e.stopPropagation(); } }, true);   // the tap that wakes the page shouldn't also press what was under it
['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, () => { lastInput = performance.now(); if (!idleOn) return; if (ev === 'pointerdown' || ev === 'touchstart') wokeAt = lastInput; stopIdle(); }, { passive: true }));
function startIdle() {
  idleOn = true; idleEl.hidden = false; idleStart = performance.now(); egg('idle');
  let x = Math.random() * (innerWidth - 220), y = Math.random() * (innerHeight - 80), vx = reduce ? 0 : 110, vy = reduce ? 0 : 80, last = performance.now(); if (reduce) { x = innerWidth / 2 - 100; y = innerHeight / 2 - 30; }   // calm mode: it stays in the middle
  (function step(t) {
    if (!idleOn) return;
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const W = innerWidth - iLogo.offsetWidth, H = innerHeight - iLogo.offsetHeight; let hx = false, hy = false;
    x += vx * dt; y += vy * dt;
    if (x <= 0 || x >= W) { vx = -vx; x = Math.max(0, Math.min(W, x)); hx = true; }
    if (y <= 0 || y >= H) { vy = -vy; y = Math.max(0, Math.min(H, y)); hy = true; }
    if (hx || hy) { restart(iLogo, 'hit'); if (hx && hy) { iLogo.textContent = 'corner!!'; sfx.found(); setTimeout(() => { iLogo.textContent = 'dependszu'; }, 1500); } else sfx.blip(500); }
    iLogo.style.transform = `translate(${x}px, ${y}px)`;
    const s = Math.floor((t - idleStart) / 1000); iSp.textContent = `sp ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    requestAnimationFrame(step);
  })(last);
}
setInterval(() => {
  if (booted && !idleOn && !auto && !vBusy && !document.hidden && performance.now() - lastInput > 60000) startIdle();
}, 1000);

// --- the tab title changes when you leave ---
const baseTitle = document.title, AWAY = ['verity is watching…', 'come back.', 'the tape is still running', '▮▮ paused?'];
let awayT = 0, awayI = 0, wasAway = false, backT = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!booted) return; clearTimeout(backT); wasAway = true; awayI = 0; document.title = AWAY[0];
    clearInterval(awayT); awayT = setInterval(() => { document.title = AWAY[++awayI % AWAY.length]; }, 2000);
  } else {
    clearInterval(awayT); lastInput = performance.now();
    if (wasAway) { wasAway = false; document.title = 'welcome back :)'; clearTimeout(backT); backT = setTimeout(() => { document.title = baseTitle; }, 2500); egg('away'); }
  }
});

// --- 3:00–3:59 am: the site gets creepy. verity turns to watch you, his face slips, words change for a moment ---
let lateOn = false;
addEventListener('pointermove', (e) => {
    if (!lateOn) return;
    const r = verity.getBoundingClientRect(), a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    if (!vFly) vBall.style.rotate = `${Math.max(-40, Math.min(40, (a * 180 / Math.PI + 90) * 0.4))}deg`;
}, { passive: true });
function lateMode() {
  if (lateOn) return; lateOn = true; document.body.classList.add('late'); egg('late');
  (function slip() {
    setTimeout(() => {
      if (new Date().getHours() !== 3) { lateOn = false; document.body.classList.remove('late'); vBall.style.rotate = ''; return; }   // four o'clock: everything is normal again
      if (!vAngry && !vBusy) { vImg.src = FACE_MAD; setTimeout(() => { if (!vAngry) vImg.src = FACE; }, 90); }
      const all = [...document.querySelectorAll('main h2, main h3, main p, main dd')].filter((el) => {
        const r = el.getBoundingClientRect(); return el.children.length === 0 && el.textContent.trim().length > 3 && r.top > 0 && r.bottom < innerHeight; });
      if (all.length) { const el = all[Math.floor(Math.random() * all.length)], was = el.textContent; el.textContent = 'i see you'; setTimeout(() => { el.textContent = was; }, 170); }
      slip();
    }, 9000 + Math.random() * 9000);
  })();
}
setInterval(() => { if (booted && new Date().getHours() === 3) lateMode(); }, 5000);

// --- shake your phone: the site glitches and verity falls over ---
let shakes = [], shakeCool = 0;
function onMotion(e) {
  const a = e.acceleration && e.acceleration.x != null ? e.acceleration : e.accelerationIncludingGravity; if (!a) return;
  const g = Math.hypot(a.x || 0, a.y || 0, a.z || 0), limit = a === e.acceleration ? 16 : 26, now = performance.now();
  if (g < limit || now < shakeCool || !booted) return;
  shakes = shakes.filter((t) => now - t < 900); shakes.push(now);
  if (shakes.length >= 3) { shakes = []; shakeCool = now + 4000; eggShake(); }
}
function eggShake() {
  egg('shake'); sfx.hiss(1); sfx.thock(0.5);
  if (!reduce) { restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 800);
    document.documentElement.classList.add('neg'); setTimeout(() => document.documentElement.classList.remove('neg'), 120); }
  if (!vBusy) { vBusy = true; hideNow(); restart(verity, 'fall');
    setTimeout(() => say(vAngry ? 'you did that on purpose.' : 'ow. why.', vAngry).then((d) => d && closeBox(1200)), 600);
    setTimeout(() => { verity.classList.remove('fall'); vBusy = false; }, 2600); }
}
// some browsers need permission before they report motion. on iphone that's a popup, so we only ask when someone taps verity.
// everywhere else it's silent, so we ask at the start tap.
let motionAsked = false;
function askMotion() {
  if (motionAsked) return; motionAsked = true;
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function')
    DeviceMotionEvent.requestPermission().then((s) => { if (s === 'granted') addEventListener('devicemotion', onMotion); }).catch(() => { motionAsked = false; });
}
verity.addEventListener('click', askMotion);
if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') addEventListener('devicemotion', onMotion);

/* ---------- 4. tiana: her picture in washed-out dots, her real colors when you hover or tap ---------- */
(() => {
  const draw = (canvas, src) => {
    const im = new Image();
    im.onload = () => inLine(() => {
      const W = canvas.width, H = canvas.height, x = canvas.getContext('2d', { willReadFrequently: true });
      const s = Math.max(W / im.naturalWidth, H / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      x.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
      const L = stretch(lumOf(x, 0, 0, W, H), 0.95); for (let i = 0; i < L.length; i++) L[i] *= 0.74;   // washed out, like verity
      x.putImageData(dither(L, W, H, 128, x.createImageData(W, H)), 0, 0);
    });
    im.src = src;
  };
  draw($('#ti-dots'), 'img/tiana-face.jpg?v=3');
  draw($('#ti-eyes'), 'img/tiana-eyes.jpg');
  const sec = $('#tiana'), card = $('#ti-card'), eyes = $('#ti-eyes-fig');
  // click or tap a picture: her real colors fade in, and stay until you click it again (the sticker is its own button)
  const toggle = (el) => () => { const on = el.classList.toggle('color'); sec.classList.toggle('color', card.classList.contains('color') || eyes.classList.contains('color')); if (on) sfx.hiss(0.5); };
  card.addEventListener('click', toggle(card));
  eyes.addEventListener('click', toggle(eyes));
})();

/* ---------- the sticker on tiana's cheek: a hidden way to a friend's site ---------- */
// put the link here when it's ready (https only). clicking the glowing sticker then takes you there.
const STICKER_URL = 'https://clemenstime.github.io/';
(() => {
  const url = (() => { try { const x = new URL(STICKER_URL); return x.protocol === 'https:' ? x.href : null; } catch (e) { return null; } })();
  let going = false;
  const tag = $('#stk-tag');
  function showTag(b) {                       // "simurgh / clemen's oc" just under the sticker (above it if there's no room below)
    const r = b.getBoundingClientRect(), below = r.bottom + 60 < innerHeight;
    tag.style.left = (r.left + r.width / 2) + 'px'; tag.style.top = (below ? r.bottom + 12 : r.top - 58) + 'px';
    restart(tag, 'on');
  }
  function hideTag() { if (!going) tag.classList.remove('on'); }
  addEventListener('scroll', () => { if (!going && tag.classList.contains('on')) tag.classList.remove('on'); }, { passive: true });
  document.querySelectorAll('.ti-stk').forEach((b) => {
    b.addEventListener('pointerdown', (e) => e.stopPropagation());          // don't tilt or recolor the card underneath
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { sfx.blip(400); showTag(b); } });
    b.addEventListener('pointerleave', hideTag);
    b.addEventListener('focus', () => showTag(b)); b.addEventListener('blur', hideTag);
    b.addEventListener('click', (e) => {
      e.stopPropagation(); egg('sticker');
      if (!url) { sfx.blip(300); restart(b, 'nope'); return; }                // no link yet: a little wiggle, nowhere to go
      if (going) return; going = true;
      showTag(b); sfx.peel(); if (navigator.vibrate) navigator.vibrate(30);
      if (!reduce) { const st = $('#static'); st.classList.add('burst'); }
      setTimeout(() => { location.href = url; }, reduce ? 300 : 750);
    });
  });
  addEventListener('pageshow', () => { going = false; tag.classList.remove('on'); $('#static').classList.remove('burst'); });   // coming back with the back button
})();

/* ---------- the background: the dot mesh glows near you (the chrome letters are in bg.js) ---------- */
(() => {
  const bg = $('#bg');
  // the glow is a small lamp that slides over the screen. the dots in it slide back by the same amount, so they stay where they are and nothing has to be painted again
  const lamp = bg.querySelector('.bg-lamp'), dots = lamp.firstElementChild, halo = bg.querySelector('.bg-halo');
  let raf = 0, mx = viewW / 2, my = viewH * 0.4, was = '', par = 1;
  const paint = () => { raf = 0; const x = Math.round(mx) - 190, y = Math.round(my) - 190, k = x + ' ' + y, p = reduce ? 0 : -Math.round(Math.min(pageY * 0.05, 260));
    if (k !== was) { was = k; lamp.style.transform = `translate(${x}px, ${y}px)`; dots.style.transform = `translate(${-x}px, ${-y}px)`; } if (p !== par) { par = p; halo.style.translate = `0 ${p}px`; } };
  const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mx = e.clientX; my = e.clientY; ask(); }, { passive: true });
  addEventListener('scroll', ask, { passive: true });
  // phones have no pointer to follow: the glow wanders slowly on its own
  if (matchMedia('(hover: none)').matches && !reduce) {
    let t = 0; setInterval(() => { if (document.hidden) return; t += 0.03; mx = viewW * (0.5 + 0.35 * Math.sin(t)); my = viewH * (0.45 + 0.3 * Math.sin(t * 1.7 + 1)); ask(); }, 90);
  }
  paint();
  if (reduce) return;
  onBeat(() => restart(bg, 'beat'));
})();

/* ---------- games: light all four pieces. they spin into the middle and become solomon's crystal queen, and she takes you somewhere ---------- */
// put the link here when it's ready (https only): clicking the glowing queen after the ult opens it. empty = she says it isn't open yet.
const KING_URL = 'https://cory-chess.pages.dev/';
(() => {
  const board = $('#board'); if (!board) return;
  const pieces = [...board.querySelectorAll('.piece')], say = $('#board-say'), count = $('#board-n'), flash = $('#board-flash');
  const SAY = ['light all four.', 'three to go.', 'two to go.', 'one more.'];
  const url = (() => { try { const u = new URL(KING_URL); return u.protocol === 'https:' ? u.href : null; } catch (e) { return null; } })();
  let busy = false;
  const lit = () => pieces.filter((p) => p.classList.contains('on')).length;
  function setSay(t, big) { say.textContent = t; say.classList.toggle('big', !!big); }
  function reset() {
    timers.forEach(clearTimeout); timers = []; busy = false; board.classList.remove('merge', 'crowned', 'done', 'ult'); kingBtn.hidden = go.hidden = true; pieces.forEach((p) => { p.classList.remove('on'); p.setAttribute('aria-pressed', 'false'); p.style.removeProperty('--dx'); });
    count.textContent = '0/4'; setSay(SAY[0]);
  }
  function spark(n) {
    for (let i = 0; i < n; i++) setTimeout(() => {
      const s = document.createElement('i'); s.className = 'bg-spark';
      s.style.left = rand(32, 68) + '%'; s.style.top = rand(22, 72) + '%'; s.style.setProperty('--s', Math.round(rand(22, 54)) + 'px');
      s.addEventListener('animationend', () => s.remove()); board.appendChild(s);
    }, i * 180);
  }
  // the timeline (ms after the 4th piece). games3d.js draws the same moments.
  const ARRIVE = 900, FUSE = 2050, FORM = 2600, IMPACT = 3650, LINES = 4350, POP = 95, MATE = LINES + 3 * POP + 250, BOXES = IMPACT + 950;
  let timers = []; const later = (ms, fn) => { timers.push(setTimeout(fn, reduce ? 0 : ms)); };
  function merge() {
    busy = true;
    setSay('…');
    board.classList.add('merge', 'ult');   // ult: the green shows even while the board is grey
    if (reduce) { board.classList.add('crowned', 'done'); board.classList.remove('ult'); setSay('develop queen.', true); kingBtn.hidden = false; go.hidden = !url; return; }
    later(120, () => sfx.ultCast());                                                         // all four launch
    later(ARRIVE - 200, () => sfx.ultSwirl());                                               // they spiral in, pulling the ghost smoke
    later(FUSE, () => { restart(flash, 'on'); sfx.ultMelt(); });              // they melt into one ghost light
    later(FUSE + 250, () => setSay(''));                                                     // the lights dim
    later(FORM, () => sfx.ultCrystal());                                                     // the crystal queen grows inside it
    later(IMPACT - 1000, () => {   // she's about to come down: solomon's cast sound, cut off the instant she hits the ground, where his impact sound takes over
      sfx.file('ult-cast', 0.35, null, 0, 1.0); sfx.file('ult-impact', 0.42, () => sfx.ultCrash(), 1.0);
    });
    later(IMPACT, () => {                                                                    // she crashes down
      restart(flash, 'on');                                                                  // she hits the ground (her impact sound is scheduled with the cast, above)
      if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate([80, 40, 160]);
      const st = $('#static'); st.classList.add('burst'); setTimeout(() => st.classList.remove('burst'), 380);
      restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 800);
      board.classList.add('crowned');
    });
    later(BOXES + 80, () => sfx.file('ult-boxes', 0.4));                                       // the white outlines come up around her (just as they start to show)
    for (const [ms, v] of [[200, 0.55], [420, 0.4], [680, 0.28]]) later(IMPACT + ms, () => sfx.thock(v));   // the shockwave's rings, one after another
    for (let k = 0; k < 4; k++) later(LINES + k * POP, () => sfx.ultPop(k));                // squares heave up along the lines
    later(MATE, () => { setSay('develop queen.', true); spark(9); });
    later(MATE + 900, () => { board.classList.add('done'); kingBtn.hidden = false; go.hidden = !url; });      // the queen stays, glowing: click it
    later(MATE + 2200, () => board.classList.remove('ult'));                                 // back to grey (hover brings the color)
  }
  // the queen, once she's down: a button. the link isn't ready yet, so for now she just says so.
  const kingBtn = $('#king-btn');
  // the small line under her says where she goes. a real link, so it can also be opened in a new tab
  const go = $('#board-go'); if (url) go.href = url;
  function leave() { sfx.peel(); const st = $('#static'); st.classList.add('burst'); setTimeout(() => { location.href = url; }, reduce ? 0 : 450); }
  go.addEventListener('click', (e) => { e.stopPropagation(); if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); leave(); });
  kingBtn.addEventListener('click', () => {
    if (!board.classList.contains('done')) return;
    if (url) { leave(); return; }
    sfx.blip(300); setSay('not open yet.'); clearTimeout(kingBtn.t); kingBtn.t = setTimeout(() => setSay('develop queen.', true), 1600);
  });
  pieces.forEach((p, i) => p.addEventListener('click', () => {
    if (busy || p.classList.contains('on')) return;
    p.classList.add('on'); p.setAttribute('aria-pressed', 'true');
    const n = lit(); count.textContent = `${n}/4`; sfx.blip(260 + n * 110); sfx.thock(0.25);
    if (n < 4) setSay(SAY[n]); else { busy = true; later(420, merge); }
  }));
  addEventListener('pageshow', (e) => { if (e.persisted) reset(); });   // back button: the board is fresh again
})();

/* ---------- all-time views, top right. each browser is counted once: reloading or coming back later doesn't add another view ---------- */
// counted by abacus (a free public counter, no sign-up). only the real site counts; a test copy uses its own test counter
(() => {
  const el = $('#views'), num = $('#views-n'), bpmEl = $('.osd.tr'); if (!el) return;
  const key = [HOME.hostname, 'dependszu.github.io'].includes(location.hostname) ? 'dependszu-github-io/views' : 'dependszu-github-io/views-test';
  let counted = false; try { counted = localStorage.getItem('viewed') === '1'; if (!counted) localStorage.setItem('viewed', '1'); } catch (e) {}   // marked before asking: the counter is slow, and leaving early mustn't count twice
  function place() {   // just left of the bpm (on phones css puts it under the bpm instead)
    if (innerWidth <= 760) { el.style.right = ''; return; }
    el.style.right = Math.round(innerWidth - bpmEl.getBoundingClientRect().left + 18) + 'px';
  }
  fetch(`https://abacus.jasoncameron.dev/${counted ? 'get' : 'hit'}/${key}`, { cache: 'no-store', referrerPolicy: 'no-referrer' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((d) => {
      if (typeof d.value !== 'number') return;
      num.textContent = d.value.toLocaleString('en-US'); el.lastChild.textContent = d.value === 1 ? ' view' : ' views'; el.hidden = false; place();
    })
    .catch(() => {});   // if the counter is down, nothing shows
  addEventListener('resize', place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(bpmEl);   // the bpm's width changes a little ("~140")
})();
