// dependszu.vhs — the tape player.
// Everything here moves on one clock. Change BPM and the whole site changes tempo.
'use strict';

// Don't let other sites wrap this page inside theirs.
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.hidden = true; } }

// The playlist. Each song sets the site's tempo (BPMs from songbpm.com and hooktheory; null = unknown, keep the last tempo).
const SONGS = [
  { id: 'SmTWi6kz3-k', title: 'pale flesh', artist: 'crystal castles', bpm: 140 },
  { id: '2dK3Tzf8KwA', title: 'air war', artist: 'crystal castles', bpm: 120 },
  { id: 'NBaM8eutHOg', title: 'child i will hurt you', artist: 'crystal castles', bpm: 130 },  // listed as 65; 130 is the same pulse counted twice
  { id: 'IffPAJC9G9Q', title: 'mercenary', artist: 'crystal castles', bpm: 127 },
  { id: '35zyk6xCmAw', title: 'back homë', artist: 'yeat', bpm: 114 },   // aftërlyfe, 2023. bpm from hooktheory
];
// shuffled on every visit (Fisher-Yates: each order is equally likely). skip and back follow this order.
for (let i = SONGS.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [SONGS[i], SONGS[j]] = [SONGS[j], SONGS[i]]; }
let song = 0;
let BPM = SONGS[0].bpm || 140;
let BEAT = 60000 / BPM;        // ~429 ms
let STEP = BEAT / 4;           // 1/16 note
const DISCORD_ID = '331643852383453184';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
function setTempo(bpm) {
  if (bpm) { BPM = bpm; BEAT = 60000 / BPM; STEP = BEAT / 4; }
  document.documentElement.style.setProperty('--beat', BEAT + 'ms');
  $('#bpm').textContent = (bpm ? '' : '~') + BPM;
  $('#site-bpm').textContent = BPM;
}
setTempo(BPM);
document.getElementById('d-cue').textContent = SONGS[0].title;          // the deck shows the first song of this visit's order
document.getElementById('d-artist').textContent = '— ' + SONGS[0].artist;

/* ---------- sound effects ---------- */
// Harsh, digital, cyberpunk. Each sound is built sample by sample, then "crushed": every value is held for a few
// samples (a lower, grittier sample rate) and snapped to a few volume steps (fewer bits). That's the broken-machine sound.
// They follow the music volume and mute. The honor sound is dependszu's own recording (honor.mp3).
const sfx = (() => {
  let ac = null, out = null, honorBuf = null;
  const last = {}, TAU = Math.PI * 2;
  const rnd = () => Math.random() * 2 - 1;
  function init() {                       // must run inside a click or key press (the drop screen)
    if (ac) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iphone: play even on silent, like the music
    ac = new C(); out = ac.createGain();
    const comp = ac.createDynamicsCompressor();            // squashes the loud ones so they crunch instead of clipping
    comp.threshold.value = -12; comp.ratio.value = 12; comp.attack.value = 0.001; comp.release.value = 0.09;
    out.connect(comp).connect(ac.destination);
    fetch('honor.mp3').then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then((b) => { honorBuf = b; }).catch(() => {});
    addEventListener('pointerdown', () => { if (ac.state === 'suspended') ac.resume(); }, { passive: true });
  }
  const ok = (name, gap) => {             // never the same sound twice within `gap` ms
    if (!ac || muted || volume === 0) return false;
    const t = performance.now(); if (last[name] && t - last[name] < gap) return false; last[name] = t;
    out.gain.value = Math.pow(volume / 100, 1.5); return true;
  };
  // fn(t, x, i) gives one sample (t = seconds, x = 0..1 through the sound). hold = keep each value this many samples. bits = volume steps.
  function play(dur, fn, { bits = 8, hold = 1, gain = 1 } = {}) {
    const sr = ac.sampleRate, n = Math.ceil(dur * sr), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0), q = Math.pow(2, bits - 1);
    let held = 0;
    for (let i = 0; i < n; i++) {
      const v = fn(i / sr, i / n, i);                        // always computed, so oscillators keep their phase
      if (i % hold === 0) held = Math.round(Math.max(-1, Math.min(1, v)) * q) / q;
      d[i] = held * gain * (i > n - 96 ? (n - i) / 96 : 1);   // a tiny fade at the very end
    }
    const src = ac.createBufferSource(); src.buffer = buf; src.connect(out); src.start(); return src;
  }
  const osc = () => { let ph = 0; return (f) => { ph += TAU * f / ac.sampleRate; return ph; }; };   // phase that follows a moving pitch
  const sq = (ph) => (Math.sin(ph) >= 0 ? 1 : -1);
  const TICKS = [880, 932, 1245, 1319, 1661, 1760, 1976, 2093, 2489, 2637];   // clashing, on purpose
  return {
    init,
    // hovering a photo: a 3-step data chirp, each photo its own pitch
    tick(i) { if (!ok('tick', 45)) return; const f0 = TICKS[i % TICKS.length], o = osc();
      play(0.07, (t, x) => { const step = [1, 1.5, 0.5][Math.floor(t / 0.018) % 3]; return (t < 0.002 ? rnd() : sq(o(f0 * step))) * Math.exp(-t * 38); },
        { bits: 4, hold: 3, gain: 0.2 }); },
    // landing on a card: a driven sub thump with a metallic zap on top
    thock(p = 1) { if (!ok('thock', 90)) return; const o = osc();
      play(0.2, (t) => Math.tanh(Math.sin(o(48 + 190 * p * Math.exp(-t * 34))) * 4) * Math.exp(-t * 17)
        + Math.sin(TAU * 1370 * p * t) * Math.sin(TAU * 2290 * t) * Math.exp(-t * 55) * 0.55, { bits: 6, hold: 2, gain: 0.42 }); },
    // buttons and links: a tiny harsh chirp up
    blip(f = 1200) { if (!ok('blip', 40)) return; const o = osc();
      play(0.035, (t, x) => sq(o(f * (1 + x))) * (1 - x), { bits: 3, hold: 4, gain: 0.1 }); },
    // glitches and section changes: data corruption. noise in stuttered chunks, each at a different broken sample rate
    hiss(level = 1) { if (!ok('hiss', 220)) return; const H = [2, 9, 26, 4, 44, 6, 17, 3], G = [1, 0, 1, 1, 0, 1, 1, 0]; let v = 0;
      play(0.16, (t, x, i) => { const c = Math.floor(t / 0.02) % 8; if (i % H[c] === 0) v = rnd(); return v * G[c] * (1 - x); },
        { bits: 4, gain: 0.16 * level }); },
    // holliday taps 1 and 2: a distorted kick and a stutter, harder each time
    knock(n) { if (!ok('knock', 60)) return; const o = osc();
      play(0.24, (t) => Math.tanh(Math.sin(o(45 + 20 * n + 260 * Math.exp(-t * 30))) * (3 + n * 2)) * Math.exp(-t * 13)
        + (t > 0.05 && Math.floor(t / 0.012) % 2 ? rnd() * 0.5 * Math.exp(-(t - 0.05) * 22) : 0), { bits: 5, hold: 2, gain: 0.5 }); },
    // each line of the X landing: noise falling apart into lower and lower sample rates, over a sub drop and a metal ring
    slash(k = 0) { if (!ok('slash' + k, 100)) return; const o = osc(); let v = 0;
      play(0.38, (t, x, i) => { if (i % (1 + Math.floor(x * 46)) === 0) v = rnd();
        return v * Math.exp(-t * 11) * 0.7 + Math.tanh(Math.sin(o(36 + 130 * Math.exp(-t * 20))) * 5) * Math.exp(-t * 8)
          + Math.sin(TAU * 3020 * t) * Math.sin(TAU * 4270 * t) * Math.exp(-t * 30) * 0.4; },
        { bits: 5, gain: 0.48 + k * 0.14 }); },
    // tap 3: dependszu's own honor sound. the first 0.42 s of the file is silence, so it starts after that, turned up.
    honorLost() { if (!ok('honor', 300)) return;
      if (!honorBuf) { this.slash(1); return; }
      const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 3.4;
      src.buffer = honorBuf; src.connect(g).connect(out); src.start(0, 0.42); },
    // a heart monitor flatlining: one long crushed beep
    flatline() { if (!ok('flat', 1000)) return; const o = osc();
      play(1.7, (t, x) => Math.sin(o(988)) * (x < 0.85 ? 1 : (1 - x) / 0.15), { bits: 5, hold: 2, gain: 0.11 }); },
    // verity talking: a tiny crushed click per letter
    type(c = 0) { if (!ok('type', 26)) return; const o = osc(), f = 300 + (c % 7) * 55;
      play(0.03, (t, x) => sq(o(f)) * (1 - x), { bits: 3, hold: 6, gain: 0.07 }); },
    // the jumpscare: a sub slam, then a wobbling, detuned, distorted scream torn apart by noise. long = the second, worse one
    scream(long = false) { if (!ok('scream', 400)) return; const a = osc(), b = osc(), c = osc(), sub = osc(), L = long ? 2.1 : 1.45; let v = 0;
      play(L, (t, x, i) => {
        const f = (long ? 330 : 430) * (1 - x * 0.35) + 160 * Math.sin(TAU * (9 + x * 14) * t);
        const saw = (ph) => ((ph / TAU) % 1) * 2 - 1;
        if (i % (2 + Math.floor(x * 9)) === 0) v = rnd();
        const body = (saw(a(f)) + saw(b(f * 1.013)) + saw(c(f * 0.497))) / 3 * (0.6 + 0.4 * v) * Math.sin(TAU * 1730 * t);
        const env = Math.min(1, t / 0.006) * (x < 0.75 ? 1 : (1 - x) / 0.25);
        return Math.tanh((body + v * 0.35) * 7) * env * 0.85 + Math.tanh(Math.sin(sub(40 + 140 * Math.exp(-t * 9))) * 6) * Math.exp(-t * 3);
      }, { bits: 4, hold: 3, gain: 0.85 }); },
    // easter eggs
    found() { if (!ok('found', 300)) return; const o = osc();
      play(0.28, (t) => sq(o([660, 990, 1320, 1760][Math.min(3, Math.floor(t / 0.06))])) * Math.exp(-(t % 0.06) * 20) * (1 - t / 0.28), { bits: 4, hold: 2, gain: 0.16 }); },
    shot() { if (!ok('shot', 70)) return; const o = osc(); let v = 0;
      play(0.3, (t, x, i) => { if (i % (1 + Math.floor(x * 20)) === 0) v = rnd(); return v * Math.exp(-t * 22) + Math.tanh(Math.sin(o(60 + 200 * Math.exp(-t * 40))) * 5) * Math.exp(-t * 14); }, { bits: 4, gain: 0.5 }); },
    fuse() { if (!ok('fuse', 500)) return; let v = 0;
      play(1.1, (t, x, i) => { if (i % 3 === 0) v = Math.random() < 0.08 ? rnd() : v * 0.6; return v * (0.4 + x * 0.6); }, { bits: 5, gain: 0.3 }); },
    boom() { if (!ok('boom', 500)) return; const o = osc(); let v = 0;
      play(1.6, (t, x, i) => { if (i % (1 + Math.floor(x * 60)) === 0) v = rnd(); return v * Math.exp(-t * 3) * 0.8 + Math.tanh(Math.sin(o(30 + 90 * Math.exp(-t * 6))) * 6) * Math.exp(-t * 2.2); }, { bits: 4, gain: 0.8 }); },
    cowbell(k = 0) { if (!ok('cow', 40)) return; const a = osc(), b = osc(), p = k % 4 === 3 ? 1.12 : 1;
      play(0.22, (t) => (sq(a(587 * p)) + sq(b(845 * p))) * 0.5 * Math.exp(-t * 16), { bits: 5, hold: 2, gain: 0.32 }); },
    roll() { if (!ok('roll', 1000)) return; const o = osc(); let v = 0;
      play(2.6, (t, x, i) => { if (i % 40 === 0) v = rnd(); return (Math.sin(o(55 + 10 * Math.sin(TAU * 6 * t))) * 0.6 + v * 0.3) * Math.sin(Math.PI * x); }, { bits: 5, hold: 2, gain: 0.35 }); },
    chime() { if (!ok('chime', 800)) return; const a = osc(), b = osc(), c = osc();
      play(1.4, (t, x) => (Math.sin(a(370)) + Math.sin(b(466)) + Math.sin(c(554))) / 3 * Math.min(1, t / 0.01) * Math.pow(1 - x, 2), { bits: 6, gain: 0.3 }); },
    revive() { if (!ok('revive', 500)) return; const o = osc(), w = osc();
      play(1.4, (t) => {
        const b1 = t < 0.14 ? Math.sin(o(52 + 70 * Math.exp(-t * 30))) * Math.exp(-t * 22) : 0;
        const b2 = t > 0.2 && t < 0.36 ? Math.sin(o(50 + 60 * Math.exp(-(t - 0.2) * 30))) * Math.exp(-(t - 0.2) * 22) * 0.85 : 0;
        const k = (t - 0.3) / 1.1, sweep = k > 0 ? sq(w(180 * Math.pow(9, k))) * Math.sin(Math.PI * Math.min(1, k)) * 0.3 : 0;
        return Math.tanh((b1 + b2) * 4) * 0.9 + sweep; }, { bits: 5, hold: 2, gain: 0.45 }); },
    // 3 more taps: a rising crushed "system restore" arpeggio
    honorBack() { if (!ok('honor', 300)) return; const o = osc(), N = [220, 330, 440, 660, 880, 1320, 1760];
      play(0.42, (t, x) => sq(o(N[Math.min(6, Math.floor(t / 0.045))])) * (1 - x * x), { bits: 4, hold: 2, gain: 0.2 }); },
  };
})();

/* ---------- 0. boot: wait for drop ---------- */
const wave = $('#wave'), wx = wave.getContext('2d');
const bars = Array.from({ length: 240 }, (_, i) =>
  0.15 + Math.abs(Math.sin(i * 0.31) * Math.sin(i * 0.07)) * 0.85 * (0.6 + Math.random() * 0.4));
let waveOff = 0, booted = false;
(function drawWave() {
  if (booted) return;
  wx.clearRect(0, 0, 1440, 200);
  wx.fillStyle = '#fff'; wx.shadowColor = '#fff'; wx.shadowBlur = 10;
  wx.fillRect(0, 52, 1440, 6);
  for (let i = 0; i < 240; i++) { const h = bars[(i + waveOff) % 240] * 50; wx.fillRect(i * 6, 130 - h, 4, h * 2); }
  waveOff++;
  setTimeout(() => requestAnimationFrame(drawWave), STEP);
})();

const boot = $('#boot'), crt = $('#crt-line');
function drop() {
  if (booted) return;
  booted = true;
  play();                                  // must happen right inside the click, or browsers block the sound
  sfx.init();
  if (!isIOS) askMotion();
  startBeat();
  setTimeout(checkStarted, 2000);
  if (reduce) { boot.remove(); document.body.classList.remove('booting'); return; }
  // the smooth way in: squash the wave into a line, flare it, then open the screen from that line
  boot.classList.add('squash');
  crt.classList.add('on');
  setTimeout(() => {
    boot.classList.add('open');
    document.body.classList.remove('booting');
    document.body.classList.add('power-on');
  }, 200);
  setTimeout(() => { boot.remove(); crt.remove(); document.body.classList.remove('power-on'); }, 1150);
}
boot.addEventListener('click', drop);
addEventListener('keydown', (e) => { if (!booted && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); drop(); } });
boot.focus();

/* ---------- music: youtube player, driven by our own deck ---------- */
const deck = $('#deck'), btnPlay = $('#d-play'), btnMute = $('#d-mute'), vol = $('#d-vol'), seek = $('#d-seek');
const posEl = $('#d-pos'), durEl = $('#d-dur'), cue = $('#d-cue'), artistEl = $('#d-artist'), btnPrev = $('#d-prev'), btnNext = $('#d-next');
const isIOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isIOS) vol.hidden = true;  // iphones only allow the side buttons to change volume
let yt = null, ready = false, wantPlay = false, playing = false, seeking = false;
let volume = 70, muted = false;
try { const v = parseInt(localStorage.getItem('vol'), 10); if (v >= 0 && v <= 100) volume = v; } catch (e) {}
vol.value = volume;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fill = (el) => el.style.setProperty('--fill', (el.value / el.max * 100) + '%');
fill(vol);

window.onYouTubeIframeAPIReady = () => {
  yt = new YT.Player('yt', {
    host: 'https://www.youtube-nocookie.com',   // no tracking cookies until someone presses play
    videoId: SONGS[0].id,
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1, origin: location.origin },
    events: {
      onReady: () => { ready = true; yt.setVolume(volume); if (wantPlay) play(); },
      onStateChange: (e) => {
        playing = e.data === YT.PlayerState.PLAYING;
        if (playing) fails = 0;
        if (playing) starting = false;   // (youtube says "paused" for a moment while swapping songs, so only a real start counts)
        if (e.data === YT.PlayerState.ENDED) goTo(song + 1, true);   // next song; after the last one, back to the first
        render();
      },
      // a video that won't play (removed, or blocked on other sites) is skipped, but never more than once round the list
      onError: () => { if (++fails < SONGS.length) goTo(song + 1, true); },
    },
  });
};
const api = document.createElement('script');
api.src = 'https://www.youtube.com/iframe_api';
document.head.appendChild(api);

let fails = 0, starting = false, startT = 0;
// "starting": we asked for a song and it hasn't begun yet (loading, or YouTube is showing an ad first). Gives up after 40 s.
function startingNow(ms = 40000) { starting = true; clearTimeout(startT); startT = setTimeout(() => { starting = false; render(); }, ms); }
// the drop screen's try: phones often block it, so after 4 s the play button starts blinking
function play() { if (!ready) { wantPlay = true; return; } wantPlay = false; startingNow(4000); yt.playVideo(); }
// change song. autoplay = start it right away (true when it was already playing)
function goTo(n, autoplay) {
  song = (n + SONGS.length) % SONGS.length;
  const s = SONGS[song];
  setTempo(s.bpm);
  posEl.textContent = '0:00'; seek.value = 0; fill(seek);
  if (ready) { if (autoplay) { startingNow(); yt.loadVideoById(s.id); } else yt.cueVideoById(s.id); }
  render();
}
btnNext.addEventListener('click', () => goTo(song + 1, true));   // pressing skip always starts the song
// back: restart the song if it's more than 3 seconds in, otherwise go to the one before (like a normal music app)
btnPrev.addEventListener('click', () => {
  if (ready && (yt.getCurrentTime() || 0) > 3) { yt.seekTo(0, true); return; }
  goTo(song - 1, true);
});
function render() {
  btnPlay.textContent = playing ? '▮▮' : '►';
  btnPlay.setAttribute('aria-label', playing ? 'pause music' : 'play music');
  btnMute.textContent = muted || volume === 0 ? 'mute' : 'vol';
  btnMute.setAttribute('aria-pressed', String(muted));
  checkStarted();
}
// Browsers only allow sound after a click. If the drop couldn't start it, the play button blinks on the beat.
function checkStarted() {
  const blocked = booted && !playing && !starting;
  deck.classList.toggle('nudge', blocked && !reduce);
  cue.textContent = blocked ? '► press play' : starting && !playing ? 'starting… ' + SONGS[song].title : SONGS[song].title;
  artistEl.textContent = '— ' + (blocked ? SONGS[song].title + ' · ' : '') + SONGS[song].artist;
  $('#d-track').textContent = `${song + 1}/${SONGS.length}`;
}
btnPlay.addEventListener('click', () => { if (!ready) { wantPlay = true; return; } if (playing) { starting = false; yt.pauseVideo(); } else { startingNow(); yt.playVideo(); } render(); });
btnMute.addEventListener('click', () => {
  if (!ready) return;
  muted = !muted; muted ? yt.mute() : yt.unMute(); render();
});
vol.addEventListener('input', () => {
  volume = +vol.value; fill(vol);
  if (ready) { yt.setVolume(volume); if (muted && volume > 0) { muted = false; yt.unMute(); } }
  try { localStorage.setItem('vol', volume); } catch (e) {}
  render();
});
seek.addEventListener('input', () => { seeking = true; fill(seek); });
seek.addEventListener('change', () => {
  if (ready) yt.seekTo(seek.value / 1000 * (yt.getDuration() || 0), true);
  seeking = false;
});
setInterval(() => {
  if (!ready || typeof yt.getCurrentTime !== 'function') return;
  const t = yt.getCurrentTime() || 0, d = yt.getDuration() || 0;
  if (d) durEl.textContent = fmt(d);
  if (!seeking) { posEl.textContent = fmt(t); seek.value = d ? Math.round(t / d * 1000) : 0; fill(seek); }
}, 250);
// space bar = music play / pause (unless you're on a control)
addEventListener('keydown', (e) => {
  if (booted && e.code === 'Space' && !/INPUT|BUTTON|A/.test(document.activeElement.tagName)) { e.preventDefault(); btnPlay.click(); }
});

/* ---------- the play button, top left: the tape plays itself (auto-scroll) ---------- */
// Scrolls the page slowly from where you are to the end. Scroll, swipe or press a key yourself and it pauses.
const autoBtn = $('#autoplay');
let auto = false, autoY = 0, lastT = 0, speedX = 1;
const speedsEl = $('#speeds');
const maxY = () => document.documentElement.scrollHeight - innerHeight;
function setAuto(on) {
  auto = on;
  if (on) {
    if (scrollY >= maxY() - 2) scrollTo({ top: 0, behavior: 'instant' });  // at the end? rewind first
    autoY = scrollY; lastT = performance.now(); requestAnimationFrame(autoStep);
  }
  const atEnd = scrollY >= maxY() - 2;
  autoBtn.textContent = on ? '▮▮ pause' : (atEnd ? '↺ rewind' : '► play');
  autoBtn.setAttribute('aria-pressed', String(on));
  speedsEl.hidden = !on;   // 1x 2x 3x 4x only while it's scrolling
  autoBtn.setAttribute('aria-label', on ? 'pause: stop scrolling' : 'play: scroll through the page by itself');
}
function autoStep(t) {
  if (!auto) return;
  const speed = Math.min(90, Math.max(38, maxY() / 150));   // the whole page in about 2.5 minutes
  autoY += speed * speedX * Math.min(0.1, (t - lastT) / 1000); lastT = t;
  scrollTo({ top: autoY, behavior: 'instant' });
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
$('#rew').addEventListener('click', () => { setTimeout(() => setAuto(false), 50); });

// small sounds for links and buttons
addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest && e.target.closest('a, .osd-btn, .d-btn, .speeds button');
  if (el && !el.contains(e.relatedTarget)) sfx.blip(el.matches('a') ? 1600 : 1100);
});
addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.d-btn, .osd-btn, .rail a')) sfx.blip(800); });

/* ---------- verity ---------- */
// a washed-out yellow ball in the corner. click him: he offers to take you to a random website.
// say yes and he jumpscares you instead, then sits back in the corner, angry. poke him enough and he does it again.
const verity = $('#verity'), vImg = verity.querySelector('img'), vBox = $('#v-box'), vText = $('#v-text'),
  vAct = $('#v-act'), vLoad = $('#v-load'), vUrl = $('#v-url'), vBar = $('#v-bar'), scareEl = $('#scare'), scareText = $('#scare-text');
let vAngry = false, vBusy = false, vPokes = 0, vTyping = 0, vHide = 0;
const LINES = ['leave me alone.', "don't make me do it again.", 'i said leave me alone.', "you clicked yes. that's on you.", 'stop touching me.',
  'i can see your cursor, you know.', 'go look at the collage or something.', 'why are you still here.', "i'm not a toy.", 'one more time. i dare you.',
  "i'm not mad. i'm just going to remember this.", 'you think this is funny?'];
const WARN = ["don't make me do it again.", 'last warning.', 'you asked for it.'];
const FAKE = ['https://www.████████.com', 'https://free-robux.████.net', 'https://totally-safe.link', 'https://your-ip-is.████', 'https://dependszu.github.io/?', 'https://▓▓▓▓▓▓▓▓.▓▓▓'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function setFace(angry) { vAngry = angry; verity.classList.toggle('angry', angry); vImg.src = angry ? 'img/verity-angry.png?v=2' : 'img/verity.png?v=2';
  verity.setAttribute('aria-label', angry ? 'verity. he looks angry' : 'verity, a smiling ball. click him'); }
async function say(text, mad = false) {
  const my = ++vTyping; clearTimeout(vHide);
  vBox.hidden = false; vBox.classList.toggle('mad', mad); if (mad) { vBox.classList.remove('mad'); void vBox.offsetWidth; vBox.classList.add('mad'); }
  vAct.hidden = true; vLoad.hidden = true; vText.textContent = '';
  for (let i = 0; i < text.length; i++) {
    if (my !== vTyping) return false;
    vText.textContent += text[i]; if (text[i] !== ' ') sfx.type(i);
    await wait(text[i] === '.' || text[i] === '?' ? 140 : mad ? 22 : 34);
  }
  return my === vTyping;
}
function closeBox(ms) { clearTimeout(vHide); vHide = setTimeout(() => { vBox.hidden = true; }, ms); }
async function jumpscare(second) {
  vBusy = true; vBox.hidden = true; egg('offer');
  const musicOn = ready && !muted && volume > 0;
  if (musicOn) yt.setVolume(0);                               // the music cuts out first. silence.
  verity.classList.add('hidden-v');
  await wait(second ? 700 : 450);
  scareText.textContent = second ? 'i told you' : ''; scareText.dataset.t = scareText.textContent;
  restart(scareEl, 'on'); sfx.scream(second);
  if (navigator.vibrate) navigator.vibrate(second ? [400, 60, 400, 60, 600] : [300, 80, 500]);
  await wait(1500);
  scareEl.classList.remove('on');
  if (musicOn) yt.setVolume(volume);
  setFace(true); verity.classList.remove('hidden-v'); restart(verity, 'land');
  await wait(700); verity.classList.remove('land');
  vBusy = false; vPokes = 0;
  say(second ? 'happy now?' : 'heh. gotcha.', true).then((done) => done && closeBox(1600));
}
verity.addEventListener('click', async () => {
  if (!booted || vBusy) return;
  sfx.thock(vAngry ? 0.6 : 1.4);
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
  if (!vBox.hidden && !vAct.hidden) { vBox.hidden = true; return; }   // clicking him again closes the box
  if (await say('hey :) want me to take you to a random website?')) vAct.hidden = false;
});
$('#v-no').addEventListener('click', async () => { sfx.blip(500); if (await say('...ok. maybe later :)')) closeBox(1400); });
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
  await wait(500);
  jumpscare(false);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !vBusy) vBox.hidden = true; });

/* ---------- the beat ---------- */
const beatHandlers = [];
const onBeat = (fn) => beatHandlers.push(fn);
let beatN = 0;
// each beat schedules the next one, so a tempo change (new song) takes effect right away
function startBeat() { (function tick() { beatN++; beatHandlers.forEach((fn) => fn(beatN)); setTimeout(tick, BEAT); })(); }
const dot = $('#beatdot');
onBeat(() => { dot.classList.add('on'); setTimeout(() => dot.classList.remove('on'), STEP); });

/* ---------- dithering: every picture becomes pure black and white dots ---------- */
// Atkinson dithering: each pixel becomes black or white, and the leftover error spreads to its neighbours.
function dither(src, W, H, threshold, out) {
  const l = Float32Array.from(src), spread = [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, old = l[i], v = old < threshold ? 0 : 255, err = (old - v) / 8;
    l[i] = v;
    for (const [dx, dy] of spread) { const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y < H) l[Y * W + X] += err; }
  }
  for (let i = 0; i < W * H; i++) { out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = l[i]; if (out.data[i * 4 + 3] === 0) out.data[i * 4 + 3] = 255; }
  return out;
}
function lumOf(ctx, x, y, w, h) {
  const d = ctx.getImageData(x, y, w, h).data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return L;
}
function stretch(L, gamma) {   // darkest 2% -> black, brightest 1% -> white
  const s = Float32Array.from(L).sort(), lo = s[Math.floor(s.length * 0.02)], hi = s[Math.floor(s.length * 0.99)] || 255;
  for (let i = 0; i < L.length; i++) L[i] = 255 * Math.pow(Math.min(1, Math.max(0, (L[i] - lo) / ((hi - lo) || 1))), gamma);
  return L;
}

/* ---------- 1. the collage ---------- */
// Laid out like a moodboard: photos of different sizes packed edge to edge, a few lying on top of the others.
// Every visit shuffles which photo goes in which spot, and sometimes mirrors the whole layout.
// Spots, in a 100 x 100 square: [x, y, width, height, on top?]. The "on top" ones come last so they're drawn over the rest.
const SLOTS = [
  [0, 0, 24, 36, 0], [54, 0, 46, 40, 0], [0, 36, 24, 28, 0], [24, 40, 34, 24, 0],
  [0, 64, 30, 36, 0], [58, 72, 22, 28, 0], [80, 72, 20, 28, 0],
  [24, 0, 30, 40, 1], [30, 64, 28, 36, 1], [58, 40, 42, 32, 1],
];
// How each photo is cropped, whatever spot it gets: [focus x, focus y, trim, brightness, tall spots only?]
const LOOK = {
  0: [.3, .35, 0, .8, 0], 1: [.45, .35, 0, 1, 0], 2: [.45, .4, 0, 1.05, 0], 3: [.74, .36, 0, 1, 1],   // 3: a tall crop hides the sword
  4: [.5, .3, 0, 1, 0], 5: [.5, .4, 0, 1, 0], 6: [.5, .4, 0, 1, 0], 7: [.5, .27, 0, 1.05, 0],
  8: [.5, .35, 0, 1, 0], 9: [.5, .45, .08, 1, 0],
};
function shuffleTiles() {
  const files = Object.keys(LOOK).map(Number);
  for (let i = files.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [files[i], files[j]] = [files[j], files[i]]; }
  // a "tall spots only" photo that landed in a wide spot swaps with a photo in a random tall spot
  const tall = (n) => SLOTS[n][2] / SLOTS[n][3] <= 0.9;
  files.forEach((f, n) => {
    if (!LOOK[f][4] || tall(n)) return;
    const options = SLOTS.map((_, m) => m).filter((m) => tall(m) && !LOOK[files[m]][4]);
    const m = options[Math.floor(Math.random() * options.length)];
    [files[n], files[m]] = [files[m], files[n]];
  });
  const flipX = Math.random() < 0.5, flipY = Math.random() < 0.5;
  return SLOTS.map(([x, y, w, h, top], n) => {
    const f = files[n], [fx, fy, trim, gain] = LOOK[f];
    return [f, flipX ? 100 - x - w : x, flipY ? 100 - y - h : y, w, h, fx, fy, trim, top, gain];
  });
}
// [file, x, y, width, height, focus x, focus y, trim, on top?, brightness]
const TILES = shuffleTiles();
const col = $('#collage'), cx = col.getContext('2d', { willReadFrequently: true }), wrap = $('#collage-wrap');
const pics = {};
let S = 0, rects = [], base = null, hitFrame = null, work = null;
Promise.all(TILES.map(([f]) => new Promise((ok) => { const im = new Image(); im.onload = () => { pics[f] = im; ok(); }; im.onerror = ok; im.src = `img/collage/${f}.jpg`; })))
  .then(buildCollage);
function buildCollage() {
  // sharp on every screen: draw at the real pixel size of the screen (capped so phones stay fast)
  const css = col.getBoundingClientRect().width || 500;
  const want = Math.round(Math.min(1000, Math.max(320, css * Math.min(2, devicePixelRatio || 1))));
  if (base && Math.abs(want - S) < S * 0.12) return;
  S = want; col.width = col.height = S;
  const u = S / 100, lift = 1.3 * u;   // photos on top stick out a little past their spot
  cx.fillStyle = '#0b0b0b'; cx.fillRect(0, 0, S, S);
  rects = [];
  const tc = document.createElement('canvas'), tx = tc.getContext('2d', { willReadFrequently: true });
  for (const [f, X, Y, W, H, fx, fy, trim, top, gain] of TILES) {
    let x = Math.round(X * u), y = Math.round(Y * u), tw = Math.round((X + W) * u) - x, th = Math.round((Y + H) * u) - y;
    if (top) { x = Math.round(x - lift); y = Math.round(y - lift); tw = Math.round(tw + lift * 2); th = Math.round(th + lift * 2); }
    rects.push({ x, y, w: tw, h: th });
    const im = pics[f]; if (!im) continue;
    // "cover" crop around the focus point
    const iw = im.naturalWidth * (1 - trim * 2), ih = im.naturalHeight * (1 - trim * 2), ox = im.naturalWidth * trim, oy = im.naturalHeight * trim;
    const scale = Math.max(tw / iw, th / ih), sw = tw / scale, sh = th / scale;
    const sx = ox + Math.min(iw - sw, Math.max(0, iw * fx - sw / 2)), sy = oy + Math.min(ih - sh, Math.max(0, ih * fy - sh / 2));
    tc.width = tw; tc.height = th;
    tx.drawImage(im, sx, sy, sw, sh, 0, 0, tw, th);
    // grey, own contrast per photo, then a soft "matte print" tone: blacks lifted a bit, whites toned down
    const L = stretch(lumOf(tx, 0, 0, tw, th), 1), img = tx.getImageData(0, 0, tw, th), d = img.data;
    for (let i = 0; i < L.length; i++) { const v = Math.min(228, 16 + 196 * Math.pow(L[i] / 255, 1.18) * gain); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
    tx.putImageData(img, 0, 0);
    cx.save();
    if (top) { cx.shadowColor = 'rgba(0,0,0,.8)'; cx.shadowBlur = 2.4 * u; cx.shadowOffsetY = 0.7 * u; }
    cx.drawImage(tc, x, y);
    cx.restore();
    cx.strokeStyle = top ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.55)'; cx.lineWidth = Math.max(1, u * 0.25);
    cx.strokeRect(x + cx.lineWidth / 2, y + cx.lineWidth / 2, tw - cx.lineWidth, th - cx.lineWidth);
  }
  // the whole board: darker toward the edges, plus film grain
  const all = cx.getImageData(0, 0, S, S), d = all.data;
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const dx = x / S - 0.5, dy = y / S - 0.48, v = Math.max(0.55, 1 - (dx * dx + dy * dy) * 1.5), g = (Math.random() - 0.5) * 16;
    d[i] = d[i + 1] = d[i + 2] = d[i] * v + g;
  }
  base = all;
  // the beat frame: a quick lift in brightness
  hitFrame = new ImageData(Uint8ClampedArray.from(d, (c, i) => (i & 3) === 3 ? c : c * 1.22 + 8), S, S);
  work = cx.createImageData(S, S);
  // every photo becomes its own tile, so each one can turn, zoom and light up on its own (like deadlock's hero portraits).
  // the board underneath keeps the shadows; the tiles copy their part of it.
  layers.forEach((l) => l.el.remove()); layers = [];
  TILES.forEach((t, n) => {
    const r = rects[n], el = document.createElement('div'), inner = document.createElement('div'), c = document.createElement('canvas');
    el.className = 'tile' + (t[8] ? ' top' : ''); el.setAttribute('aria-hidden', 'true');
    inner.className = 'tile-in'; c.width = r.w; c.height = r.h;
    Object.assign(el.style, { left: r.x / S * 100 + '%', top: r.y / S * 100 + '%', width: r.w / S * 100 + '%', height: r.h / S * 100 + '%' });
    inner.innerHTML = '<i class="t-light"></i><i class="t-sweep"></i>';
    inner.prepend(c); el.append(inner);
    inner.querySelector('.t-sweep').addEventListener('animationend', () => el.classList.remove('reveal'));
    wrap.insertBefore(el, wrap.querySelector('.sheen'));
    layers.push({ el, c, r });
  });
  focused = null; wrap.classList.remove('focus');
  present(base);
}
let layers = [];
function present(frame) {
  cx.putImageData(frame, 0, 0);
  layers.forEach(({ c, r }) => c.getContext('2d').drawImage(col, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h));
}

// one photo at a time comes forward: it turns toward you, zooms in, a light sweeps over it and follows your pointer.
// the others dim, like the hero grid in deadlock.
let focused = null;
function focusTileAt(x, y) {
  const hit = document.elementFromPoint(x, y), t = hit && wrap.contains(hit) ? hit.closest('.tile') : null;
  if (t !== focused) {
    if (focused) { focused.classList.remove('on'); ['--tx', '--ty', '--try', '--trx'].forEach((v) => focused.style.setProperty(v, 0)); }
    focused = t;
    wrap.classList.toggle('focus', !!t);
    if (t) { t.classList.add('on'); t.classList.remove('reveal'); void t.offsetWidth; t.classList.add('reveal'); sfx.tick(layers.findIndex((l) => l.el === t)); }
  }
  if (!t) return;
  const r = t.getBoundingClientRect(), px = Math.max(-1, Math.min(1, (x - r.left) / r.width * 2 - 1)), py = Math.max(-1, Math.min(1, (y - r.top) / r.height * 2 - 1));
  t.style.setProperty('--tx', px.toFixed(3)); t.style.setProperty('--ty', py.toFixed(3));
  t.style.setProperty('--try', (px * 14).toFixed(2) + 'deg'); t.style.setProperty('--trx', (-py * 11).toFixed(2) + 'deg');
}
function unfocusTiles() { focusTileAt(-1, -1); }
let resizeT = 0;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (Object.keys(pics).length) buildCollage(); }, 250); });

// the vhs glitch: hover or touch the collage and the part under you tears, shifts and loses tracking
let glitch = 0, gx = 0, gy = 0, hovering = false, glitchTimer = 0, lastMove = null, collageVisible = true;
new IntersectionObserver(([e]) => { collageVisible = e.isIntersecting; }).observe(col);
function toCanvas(e) { const r = col.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * S, (e.clientY - r.top) / r.height * S]; }
wrap.addEventListener('pointermove', (e) => {
  if (!base) return;
  if (e.pointerType === 'mouse' && !reduce) focusTileAt(e.clientX, e.clientY);
  const [x, y] = toCanvas(e);
  const speed = lastMove ? Math.hypot(x - lastMove[0], y - lastMove[1]) / S : 0;
  lastMove = [x, y]; gx = x; gy = y; hovering = true;
  glitch = Math.min(1, glitch + 0.12 + speed * 3);
  startGlitch();
});
wrap.addEventListener('pointerdown', (e) => {
  if (!base) return; [gx, gy] = toCanvas(e); hovering = e.pointerType === 'mouse'; glitch = 1; startGlitch(); sfx.hiss(1);
  // a quick tap on a phone shows that photo for a moment
  if (e.pointerType !== 'mouse' && !reduce) { focusTileAt(e.clientX, e.clientY); clearTimeout(tapT); tapT = setTimeout(() => { if (!wrap.classList.contains('held')) unfocusTiles(); }, 1100); }
});
let tapT = 0;
wrap.addEventListener('pointerleave', (e) => { hovering = false; lastMove = null; if (e.pointerType === 'mouse') unfocusTiles(); });
wrap.addEventListener('pointercancel', () => { hovering = false; lastMove = null; });
function startGlitch() { if (!reduce && !glitchTimer) { glitchTimer = setInterval(glitchFrame, STEP); glitchFrame(); } }
function glitchFrame() {
  if (!hovering) glitch *= 0.62;
  if (glitch < 0.04 || !base) {
    clearInterval(glitchTimer); glitchTimer = 0; glitch = 0;
    if (base) present(base);
    wrap.classList.remove('glitch'); col.style.translate = '';
    return;
  }
  const src = base.data, d = work.data; d.set(src);
  let tile = { x: 0, y: 0, w: S, h: S };   // the photo under the pointer (the top one, if two overlap)
  for (const r of rects) if (gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) tile = r;
  const k = glitch, unit = S / 560;
  // 1. torn rows: bands near your pointer slide sideways inside that picture
  const bands = 2 + Math.round(k * 6);
  for (let b = 0; b < bands; b++) {
    const y0 = Math.round(gy + rand(-0.6, 0.6) * tile.h * 0.6), h = Math.round(rand(2, 14) * unit), shift = Math.round(rand(-1, 1) * tile.w * 0.18 * k);
    for (let y = Math.max(tile.y, y0); y < Math.min(tile.y + tile.h, y0 + h); y++) {
      for (let x = tile.x; x < tile.x + tile.w; x++) {
        let sx = x - shift; if (sx < tile.x) sx += tile.w; if (sx >= tile.x + tile.w) sx -= tile.w;
        const i = (y * S + x) * 4, j = (y * S + sx) * 4; d[i] = d[i + 1] = d[i + 2] = src[j];
      }
    }
  }
  // 2. ghost: a bright echo of the picture, offset to the right (the "colour bleed" of old tapes, in grey)
  if (Math.random() < 0.5 + k * 0.4) {
    const off = Math.round(rand(4, 12) * unit);
    for (let y = tile.y; y < tile.y + tile.h; y++) for (let x = tile.x + off; x < tile.x + tile.w; x++) {
      const i = (y * S + x) * 4, j = (y * S + x - off) * 4; d[i] = d[i + 1] = d[i + 2] = Math.max(d[i], src[j] * 0.75 + 20);
    }
  }
  // 3. lost tracking: a band of white noise rolling across the picture
  if (k > 0.25) {
    const ty = tile.y + Math.round((beatN * 37 + performance.now() / 6) % tile.h), th = Math.round(rand(4, 12) * unit);
    for (let y = ty; y < Math.min(tile.y + tile.h, ty + th); y++) for (let x = tile.x; x < tile.x + tile.w; x++) {
      const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.random() * 255;
    }
  }
  // 4. a small block flips to negative
  if (Math.random() < 0.3 * k) {
    const bw = Math.round(rand(20, 70) * unit), bh = Math.round(rand(6, 30) * unit), bx = Math.round(gx - bw / 2), by = Math.round(gy - bh / 2);
    for (let y = Math.max(tile.y, by); y < Math.min(tile.y + tile.h, by + bh); y++) for (let x = Math.max(tile.x, bx); x < Math.min(tile.x + tile.w, bx + bw); x++) {
      const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
    }
  }
  // 5. dropped lines across the whole collage
  for (let n = 0; n < Math.round(k * 4); n++) { const y = Math.floor(rand(0, S)); d.fill(0, y * S * 4, (y + 1) * S * 4); for (let x = 0; x < S; x++) d[(y * S + x) * 4 + 3] = 255; }
  present(work);
  wrap.classList.add('glitch');
  col.style.translate = `${rand(-2, 2) * k}px ${rand(-1, 1) * k}px`;
}
// on every beat while the music plays, the collage takes a small hit
onBeat(() => {
  if (reduce || !collageVisible || !hitFrame || !playing || glitchTimer) return;
  present(hitFrame);
  setTimeout(() => { if (!glitchTimer) present(base); }, STEP);
});

/* ---------- 2. about: words arrive two per beat ---------- */
const lines = ['dependszu. 18.', 'i cut video to the beat.', 'right now: building with claude and learning macos.', 'next stop: electrical engineering.', 'after hours: call of duty and deadlock.'];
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
  glow(bg); bg.putImageData(dither(stretch(lumOf(bg, 0, 0, W, H), 0.95), W, H, 128, bg.createImageData(W, H)), 0, 0);
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const o = off.getContext('2d', { willReadFrequently: true });
  function bake(name, src) {
    const im = new Image();
    im.onload = () => {
      const s = Math.min(W / im.naturalWidth, H / im.naturalHeight) * 1.02, dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      o.clearRect(0, 0, W, H); o.drawImage(im, (W - dw) / 2, H - dh, dw, dh);
      const alpha = o.getImageData(0, 0, W, H).data;                  // her outline (where the picture isn't see-through)
      o.clearRect(0, 0, W, H); glow(o); o.drawImage(im, (W - dw) / 2, H - dh, dw, dh);
      const out = dither(stretch(lumOf(o, 0, 0, W, H), 0.95), W, H, 128, o.createImageData(W, H));
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = alpha[i] > 110 ? 255 : 0;
      PORTRAITS[name] = out;
      if (name === portraitNow) x.putImageData(out, 0, 0);
    };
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
// 2) cut back: her picture tears into glitch slices, a grey X is slashed over her in two hits, the screen shakes, the edges go dark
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
    const beam = document.createElement('i'); beam.className = 'hl-rise'; hlArt.insertBefore(beam, hlX); setTimeout(() => beam.remove(), 1000);
    for (let i = 0; i < 22; i++) {
      const m = document.createElement('i'); m.className = 'mote';
      m.style.left = (8 + Math.random() * 84) + '%'; m.style.animationDelay = (150 + Math.random() * 900) + 'ms';
      m.style.animationDuration = (1100 + Math.random() * 900) + 'ms'; const z = 2 + Math.random() * 3; m.style.width = m.style.height = z + 'px';
      hlArt.insertBefore(m, hlX); setTimeout(() => m.remove(), 2400);
    }
  }
  setTimeout(() => { if (!reduce) tearArt(180); setPortrait('gloat'); }, 120);
  honorNote.textContent = note; restart(honorNote, 'show');
  reviveT = setTimeout(() => {
    if (!reduce) tearArt(220); setPortrait('default');
    hcard.classList.remove('revive'); if (flatB) flatB.textContent = 'flatlined';
  }, 3200);
}
const honorNote = $('#honor-note'), impactEl = $('#impact'), cutEl = $('#cut'), hlArt = $('.hl-art'), hlX = $('.honor-x');
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
// tv static that sits over her once she's lost her honor (drawn once, jiggled by css)
(() => { const c = document.createElement('canvas'); c.className = 'hl-noise'; c.width = 90; c.height = 120; c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d'), im = g.createImageData(90, 120);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); hlArt.insertBefore(c, hlX); })();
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
hcard.addEventListener('click', () => {
  const t0 = performance.now();
  if (t0 - lastHold < 400 || t0 < honorBusy) return;   // letting go of a phone "hold" isn't a tap; and let the moment finish
  clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 1200);   // the 3 taps must come within ~1 s of each other
  taps++;
  restart(hcard, 'tap');
  if (!reduce && taps < 3) tearArt(90);
  if (taps < 3) { sfx.knock(taps); return; }
  taps = 0;
  const lost = !hcard.classList.contains('dishonor');
  if (!lost) { honorBusy = t0 + 3400; revive('▲ honor restored'); return; }
  honorBusy = t0 + 1700;
  sfx.honorLost(); egg('honor');
  if (navigator.vibrate) navigator.vibrate([140, 560, 70, 170, 110]);   // the cut, then the two slashes
  const CUT = reduce ? 0 : 560;
  if (!reduce) { restart(cutEl, 'on'); setTimeout(() => cutEl.classList.remove('on'), CUT); }
  setTimeout(() => {
    clearTimeout(reviveT); hcard.classList.remove('revive'); setPortrait('critical');
    hcard.classList.add('dishonor'); restart(hcard, 'shame');
    honorNote.textContent = '▼ honor lost'; restart(honorNote, 'show');
    setTimeout(() => sfx.slash(0), 140); setTimeout(() => sfx.slash(1), 380);   // the moments each line of the X lands
    setTimeout(() => { if (hcard.classList.contains('dishonor')) sfx.flatline(); }, 1100);   // "flatlined" shows up
    if (!reduce) {
      tearArt(800); restart(impactEl, 'on');
      restart(document.body, 'quake'); document.body.classList.add('dim');
      setTimeout(() => document.body.classList.remove('quake'), 800);
      setTimeout(() => document.body.classList.remove('dim'), 1500);
    }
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
  const frame = (now) => {
    let ax = tx, ay = ty;
    if (!mouse && !held) { ax = Math.sin(now / 2600) * 0.18; ay = Math.cos(now / 3400) * 0.12; }   // idle sway
    const k = mouse || held ? 0.14 : 0.04;
    x += (ax - x) * k; y += (ay - y) * k;
    el.style.setProperty('--ry', (x * maxDeg).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-y * maxDeg * 0.8).toFixed(2) + 'deg');
    el.style.setProperty('--px', x.toFixed(3)); el.style.setProperty('--py', y.toFixed(3));
    if (visible) requestAnimationFrame(frame); else running = false;
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !running) { running = true; requestAnimationFrame(frame); } }).observe(el);
}
if (!reduce) {
  depthTilt(wrap, wrap.closest('figure'), 5, focusTileAt, unfocusTiles);   // the board turns gently; each photo does the big move
  depthTilt($('#hero-grid'), $('#main'), 7, (x, y) => lightHolliday(x, y), () => { lightHolliday(-1, -1); lastHold = performance.now(); });
}

// live discord status, through lanyard (a free service that shares discord presence with websites)
const dc = { live: $('#dc-live'), av: $('#dc-av'), ring: $('#dc-ring'), status: $('#dc-status'), custom: $('#dc-custom'), acts: $('#dc-acts') };
const STATUS = { online: 'online ●', idle: 'idle ◐', dnd: 'do not disturb ⊘', offline: 'offline ○' };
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
  const custom = (p.activities || []).find((a) => a.type === 4);
  dc.custom.textContent = custom && custom.state ? '“' + custom.state + '”' : '';
  // only the name of what's playing is shown (not file names or other details), plus the song if it's spotify
  actTimers.forEach(clearInterval); actTimers = [];
  dc.acts.replaceChildren();
  for (const a of (p.activities || []).filter((a) => a.type !== 4).slice(0, 3)) {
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
function noSignal() { dc.live.textContent = 'no signal'; dc.live.classList.remove('on'); }
function connectLanyard() {
  let hb = 0, ws;
  try { ws = new WebSocket('wss://api.lanyard.rest/socket'); } catch (e) { return; }
  ws.onmessage = (m) => {
    let msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
    if (msg.op === 1) { hb = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ op: 3 })), msg.d.heartbeat_interval); ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: DISCORD_ID } })); }
    if (msg.op === 0 && msg.d && (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE')) showPresence(msg.d);
  };
  ws.onclose = () => { clearInterval(hb); noSignal(); setTimeout(startDiscord, 30000); };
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
const aura = $('.s-aura'), ae = $('.s-ae'), aeTc = $('.ae-tc'), siteBars = [...document.querySelectorAll('#bars b')];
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
function layoutRail() {
  const M = maxY() || 1, railH = $('.rail').getBoundingClientRect().height || 1, minGap = 16 / railH;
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
  const M = maxY() || 1;
  head.style.top = `calc(${(Math.min(1, scrollY / M) * 100).toFixed(2)}% - 4px)`;
  // the section you're in: the last one whose top has reached a third of the way down the screen (or the end, at the bottom)
  let i = 0;
  starts.forEach((t, n) => { if (t <= scrollY + innerHeight * 0.33) i = n; });
  if (scrollY >= M - 2) i = secs.length - 1;
  const ch = secs[i] && secs[i].dataset.ch;
  if (ch !== current) {
    current = ch;
    Object.values(railLinks).forEach((a) => a.classList.toggle('on', a.dataset.ch === ch));
    const now = performance.now();
    if (booted && !reduce && now - lastStatic > BEAT) { lastStatic = now; staticEl.classList.add('on'); setTimeout(() => staticEl.classList.remove('on'), STEP * 2); sfx.hiss(0.5); }
  }
  if (!auto && booted) { const atEnd = scrollY >= M - 2; const want = atEnd ? '↺ rewind' : '► play'; if (autoBtn.textContent !== want) autoBtn.textContent = want; }
}
addEventListener('scroll', onScroll, { passive: true });
// re-measure whenever the page changes size (screen turned, pictures or fonts loaded)
new ResizeObserver(() => layoutRail()).observe(document.body);
addEventListener('resize', layoutRail);
layoutRail();


/* ---------- easter eggs ---------- */
// 14 secrets. a counter (top right) shows up once you find the first one, and remembers what you've found.
const EGGS = { honor: 'honor lost', offer: "verity's offer", terminal: 'the terminal', verity: 'verity rolls', crackshot: 'crackshot',
  powderkeg: 'powder keg', holliday: 'howdy', phonk: 'phonk mode', dependszu: 'negative', macos: 'macos', idle: 'screensaver',
  away: 'come back', late: '3:33', shake: 'shaken' };
const EGG_N = Object.keys(EGGS).length;
let found = {};
try { found = JSON.parse(localStorage.getItem('eggs') || '{}') || {}; } catch (e) {}
const secretsEl = $('#secrets'), toastEl = $('#toast'), fx = $('#fx');
function renderSecrets() { const n = Object.keys(found).filter((k) => EGGS[k]).length; secretsEl.hidden = n === 0; secretsEl.textContent = `secrets ${n}/${EGG_N}`; return n; }
let toastT = 0;
function toast(msg, ms = 2600) { toastEl.textContent = msg; toastEl.hidden = false; restart(toastEl, 'show'); clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, ms); }
function egg(id) {
  if (found[id] || !EGGS[id]) return;
  found[id] = 1; try { localStorage.setItem('eggs', JSON.stringify(found)); } catch (e) {}
  const n = renderSecrets(); restart(secretsEl, 'bump');
  setTimeout(() => { sfx.found(); toast(n === EGG_N ? `all ${EGG_N} secrets found. verity is proud of you.` : `secret found: ${EGGS[id]} · ${n}/${EGG_N}`, n === EGG_N ? 5000 : 2600); }, 300);
}
renderSecrets();
const later = (ms) => new Promise((r) => setTimeout(r, ms));
function bigWord(text, ms) { const b = document.createElement('b'); b.className = 'phonk'; b.textContent = text; fx.appendChild(b); restart(b, 'on'); setTimeout(() => b.remove(), ms); return b; }

// --- typed secret words (keyboard), or the secret terminal (tap the bpm counter 5 times; works on phones) ---
function eggVerity() {
  if (vBusy) return; vBox.hidden = true; vBusy = true; sfx.roll(); restart(verity, 'roll');
  setTimeout(() => { verity.classList.remove('roll'); vBusy = false; say(vAngry ? 'that was not for you.' : 'wheee :)', vAngry).then((d) => d && closeBox(1500)); }, 2600);
}
let crackT = 0;
function eggCrack() { document.body.classList.add('crack'); clearTimeout(crackT); crackT = setTimeout(() => document.body.classList.remove('crack'), 15000); }
addEventListener('click', (e) => {               // crackshot: every click is a shot for 15 seconds
  if (!document.body.classList.contains('crack') || (e.target.closest && e.target.closest('.deck, .osd, #term, .v-box'))) return;
  e.preventDefault(); e.stopPropagation(); sfx.shot();
  const h = document.createElement('i'); h.className = 'hole'; h.style.left = e.pageX + 'px'; h.style.top = e.pageY + 'px';
  document.body.appendChild(h); setTimeout(() => h.remove(), 9000);
  if (e.target.closest && e.target.closest('#verity') && !vBusy) say('OW.', true).then((d) => d && closeBox(1200));
}, true);
let kegBusy = false;
async function eggKeg() {
  if (kegBusy) return; kegBusy = true;
  const k = document.createElement('div'); k.className = 'keg'; fx.appendChild(k); sfx.fuse();
  await later(1100); k.remove(); sfx.boom();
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
    if (age < 1) requestAnimationFrame(step); else { bits.forEach((p) => p.b.remove()); kegBusy = false; }
  })(t0);
  if (reduce) kegBusy = false;
}
function eggHolliday() {
  hcard.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => {
    if (hcard.classList.contains('dishonor')) { revive('★ howdy'); return; }
    restart(hcard, 'spin'); sfx.honorBack(); honorNote.textContent = '★ howdy'; restart(honorNote, 'show');
  }, 700);
}
let phonkBusy = false;
function eggPhonk() {                            // 8 hits of crushed cowbell on the beat, a word cut on each, two negative flashes
  if (phonkBusy) return; phonkBusy = true;
  const W = ['phonk', 'mode', 'on', 'no', 'color', 'only', 'the', 'beat']; let i = 0;
  (function hit() {
    if (i >= W.length) { phonkBusy = false; return; }
    bigWord(W[i], BEAT / 2 - 10); sfx.cowbell(i);
    if (!reduce && (i === 3 || i === 7)) { document.documentElement.classList.add('neg'); setTimeout(() => document.documentElement.classList.remove('neg'), BEAT / 2); }
    i++; setTimeout(hit, BEAT / 2);
  })();
}
function eggNeg() {
  document.documentElement.classList.add('neg'); sfx.hiss(1); bigWord("that's me.", 1600);
  if (!reduce) { restart(document.body, 'quake'); setTimeout(() => document.body.classList.remove('quake'), 800); }
  setTimeout(() => document.documentElement.classList.remove('neg'), 3200);
}
function eggMac() {
  if ($('#mac')) return;
  const m = document.createElement('div'); m.id = 'mac';
  const d = new Date(), hh = d.getHours() % 12 || 12, mm = String(d.getMinutes()).padStart(2, '0');
  m.innerHTML = `<div class="mac-bar"><b>⌘</b><b>finder</b><span>file</span><span>edit</span><span>view</span><span>go</span><span>window</span><span>help</span><i>${hh}:${mm}</i></div>
    <div class="mac-win" role="dialog" aria-label="about this mac"><p class="mac-title"><s></s><s></s><s></s><span>about this mac</span></p>
    <p class="mac-body">dependszu is still learning macos.<br><small>please be patient.</small></p><button class="mac-ok">ok</button></div>`;
  document.body.appendChild(m); sfx.chime();
  const close = () => { m.classList.add('out'); setTimeout(() => m.remove(), 300); };
  m.querySelector('.mac-ok').addEventListener('click', close); setTimeout(close, 7000);
}
const WORDS = { verity: eggVerity, crackshot: eggCrack, powderkeg: eggKeg, holliday: eggHolliday, phonk: eggPhonk, dependszu: eggNeg, macos: eggMac };
function runWord(w) { WORDS[w](); egg(w); }
let typed = '';
addEventListener('keydown', (e) => {
  if (!booted || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || (e.target.closest && e.target.closest('input, textarea'))) return;
  typed = (typed + e.key.toLowerCase()).slice(-12);
  for (const w in WORDS) if (typed.endsWith(w)) { typed = ''; runWord(w); break; }
});
const term = $('#term'), termIn = $('#term-in'), termOut = $('#term-out');
let bpmTaps = 0, bpmT = 0;
$('.osd.tr').addEventListener('click', () => {
  if (!booted) return; bpmTaps++; clearTimeout(bpmT); bpmT = setTimeout(() => { bpmTaps = 0; }, 1500);
  if (bpmTaps >= 5) { bpmTaps = 0; term.hidden = false; termOut.textContent = 'type a secret word.'; termIn.value = ''; termIn.focus(); sfx.blip(900); egg('terminal'); }
});
termIn.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { term.hidden = true; return; }
  if (e.key !== 'Enter') return; e.preventDefault();
  const w = termIn.value.trim().toLowerCase(); termIn.value = '';
  if (WORDS[w]) { term.hidden = true; termIn.blur(); runWord(w); }
  else if (w === 'help') termOut.textContent = `there are ${EGG_N} secrets. some are words. some are not.`;
  else if (w === 'exit' || w === 'quit') term.hidden = true;
  else { termOut.textContent = `unknown: "${w.slice(0, 24)}"`; sfx.hiss(0.4); }
});
addEventListener('pointerdown', (e) => { if (!term.hidden && !(e.target.closest && e.target.closest('#term, .osd.tr'))) term.hidden = true; }, { passive: true });

// --- screensaver: leave it alone for a minute ---
const idleEl = $('#idle'), iLogo = $('#i-logo'), iSp = $('#i-sp');
let lastInput = performance.now(), idleOn = false, idleStart = 0;
function stopIdle() { idleOn = false; idleEl.hidden = true; }
['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, () => { lastInput = performance.now(); if (idleOn) stopIdle(); }, { passive: true }));
function startIdle() {
  idleOn = true; idleEl.hidden = false; idleStart = performance.now(); egg('idle');
  let x = Math.random() * (innerWidth - 220), y = Math.random() * (innerHeight - 80), vx = 110, vy = 80, last = performance.now();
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
let awayT = 0, awayI = 0, wasAway = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!booted) return; wasAway = true; awayI = 0; document.title = AWAY[0];
    clearInterval(awayT); awayT = setInterval(() => { document.title = AWAY[++awayI % AWAY.length]; }, 2000);
  } else {
    clearInterval(awayT);
    if (wasAway) { wasAway = false; document.title = 'welcome back :)'; setTimeout(() => { document.title = baseTitle; }, 2500); egg('away'); }
  }
});

// --- 3:00–3:59 am: the site gets creepy. verity turns to watch you, his face slips, words change for a moment ---
let lateOn = false;
function lateMode() {
  if (lateOn) return; lateOn = true; document.body.classList.add('late'); egg('late');
  addEventListener('pointermove', (e) => {
    const r = verity.getBoundingClientRect(), a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
    vImg.style.transform = `rotate(${Math.max(-40, Math.min(40, (a * 180 / Math.PI + 90) * 0.4))}deg)`;
  }, { passive: true });
  (function slip() {
    setTimeout(() => {
      if (!vAngry && !vBusy) { vImg.src = 'img/verity-angry.png?v=2'; setTimeout(() => { if (!vAngry) vImg.src = 'img/verity.png?v=2'; }, 90); }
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
  if (!vBusy) { vBusy = true; vBox.hidden = true; restart(verity, 'fall');
    setTimeout(() => say(vAngry ? 'you did that on purpose.' : 'ow. why.', vAngry).then((d) => d && closeBox(1200)), 600);
    setTimeout(() => { verity.classList.remove('fall'); vBusy = false; }, 2600); }
}
// some browsers need permission before they report motion. on iphone that's a popup, so we only ask when someone taps verity.
// everywhere else it's silent, so we ask at the "wait for drop" tap.
let motionAsked = false;
function askMotion() {
  if (motionAsked) return; motionAsked = true;
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function')
    DeviceMotionEvent.requestPermission().then((s) => { if (s === 'granted') addEventListener('devicemotion', onMotion); }).catch(() => { motionAsked = false; });
}
verity.addEventListener('click', askMotion);
if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') addEventListener('devicemotion', onMotion);
