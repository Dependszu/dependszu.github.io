// dependszu.vhs — the tape player.
// Everything here moves on one clock. Change BPM and the whole site changes tempo.
'use strict';

// Don't let other sites wrap this page inside theirs.
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.hidden = true; } }

const BPM = 140;               // pale flesh, crystal castles (songbpm.com)
const BEAT = 60000 / BPM;      // ~429 ms
const STEP = BEAT / 4;         // 1/16 note
const VIDEO = 'SmTWi6kz3-k';   // crystal castles "pale flesh", official upload
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
document.documentElement.style.setProperty('--beat', BEAT + 'ms');
$('#bpm').textContent = BPM;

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

const boot = $('#boot'), flash = $('#flash');
function drop() {
  if (booted) return;
  booted = true;
  boot.remove();
  document.body.classList.remove('booting');
  if (!reduce) { flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), STEP); }
  play();
  startBeat();
  setTimeout(checkStarted, 2000);
}
boot.addEventListener('click', drop);
addEventListener('keydown', (e) => { if (!booted && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); drop(); } });
boot.focus();

/* ---------- music: youtube player, driven by our own deck ---------- */
// The video itself is shown as a tv in "side b". The deck at the bottom controls it from anywhere on the page.
const deck = $('#deck'), btnPlay = $('#d-play'), btnMute = $('#d-mute'), vol = $('#d-vol'), seek = $('#d-seek');
const posEl = $('#d-pos'), durEl = $('#d-dur'), cue = $('#d-cue'), stateEl = $('#state');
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
    videoId: VIDEO,
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1, origin: location.origin },
    events: {
      onReady: () => { ready = true; yt.setVolume(volume); if (wantPlay) play(); },
      onStateChange: (e) => {
        playing = e.data === YT.PlayerState.PLAYING;
        if (e.data === YT.PlayerState.ENDED) { yt.seekTo(0, true); yt.playVideo(); }  // the tape loops
        render();
      },
    },
  });
};
const api = document.createElement('script');
api.src = 'https://www.youtube.com/iframe_api';
document.head.appendChild(api);

function play() { if (!ready) { wantPlay = true; return; } wantPlay = false; yt.playVideo(); }
function render() {
  btnPlay.textContent = playing ? '▮▮' : '►';
  btnPlay.setAttribute('aria-label', playing ? 'pause' : 'play');
  stateEl.textContent = playing ? 'play ►' : (booted ? 'pause ▮▮' : 'stop ■');
  btnMute.textContent = muted || volume === 0 ? 'mute' : 'vol';
  btnMute.setAttribute('aria-pressed', String(muted));
  checkStarted();
}
// Browsers only allow sound after a click. If the drop couldn't start it, the play button blinks on the beat.
function checkStarted() {
  const blocked = booted && !playing;
  deck.classList.toggle('nudge', blocked && !reduce);
  cue.textContent = blocked ? '► press play' : 'pale flesh';
}
btnPlay.addEventListener('click', () => { if (!ready) { wantPlay = true; return; } playing ? yt.pauseVideo() : yt.playVideo(); });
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
// space bar = play / pause (unless you're typing or on a control)
addEventListener('keydown', (e) => {
  if (booted && e.code === 'Space' && !/INPUT|BUTTON|A/.test(document.activeElement.tagName)) { e.preventDefault(); btnPlay.click(); }
});

/* ---------- the beat ---------- */
const beatHandlers = [];
const onBeat = (fn) => beatHandlers.push(fn);
let beatN = 0;
function startBeat() { setInterval(() => { beatN++; beatHandlers.forEach((fn) => fn(beatN)); }, BEAT); }
const dot = $('#beatdot');
onBeat(() => { dot.classList.add('on'); setTimeout(() => dot.classList.remove('on'), STEP); });

/* ---------- 1. hero: the picture, crushed into black and white dots ---------- */
// Atkinson dithering: each pixel becomes pure black or white, and the error spreads to its neighbours.
const hero = $('#hero'), hx = hero.getContext('2d', { willReadFrequently: true }), S = hero.width;
const frames = {};
const img = new Image();
img.onload = () => {
  hx.filter = 'blur(0.5px)';
  hx.drawImage(img, 0, 0, S, S);
  hx.filter = 'none';
  const d = hx.getImageData(0, 0, S, S).data, lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  // stretch contrast, then sink the edges into black so the figure comes out of the dark (rules 2 and 3)
  const sorted = Float32Array.from(lum).sort(), lo = sorted[Math.floor(S * S * 0.02)], hi = sorted[Math.floor(S * S * 0.99)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = (x - S * 0.48) / S, dy = (y - S * 0.42) / S;
    const vignette = Math.max(0, 1 - (dx * dx + dy * dy) * 3.2);
    lum[i] = 255 * Math.pow(Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo))), 1.35) * vignette;
  }
  frames.normal = dither(lum, 128);
  frames.hit = dither(lum, 150);   // a little darker: shown for 1/16 note on each beat while music plays
  hx.putImageData(frames.normal, 0, 0);
};
img.src = 'img/hero.jpg';
function dither(src, threshold) {
  const l = Float32Array.from(src), out = hx.createImageData(S, S);
  const spread = [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, old = l[i], v = old < threshold ? 0 : 255, err = (old - v) / 8;
    l[i] = v;
    for (const [dx, dy] of spread) { const X = x + dx, Y = y + dy; if (X >= 0 && X < S && Y < S) l[Y * S + X] += err; }
  }
  for (let i = 0; i < S * S; i++) { out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = l[i]; out.data[i * 4 + 3] = 255; }
  return out;
}
let heroVisible = true;
new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe(hero);
onBeat(() => {
  if (reduce || !heroVisible || !frames.hit || !playing) return;
  hx.putImageData(frames.hit, 0, 0);
  setTimeout(() => hx.putImageData(frames.normal, 0, 0), STEP);
});

/* ---------- 2. about: words arrive two per beat ---------- */
const lines = ['dependszu.', 'i cut edits on the beat.', 'i take games apart and put them back better.', 'my discord runs in a vhs font.'];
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

/* ---------- 3. clips: one flash when you land on a clip (never more than one per beat) ---------- */
let lastHit = 0;
document.querySelectorAll('.clip').forEach((c) => c.addEventListener('pointerenter', (e) => {
  const now = performance.now();
  if (reduce || e.pointerType !== 'mouse' || now - lastHit < BEAT) return;
  lastHit = now; c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), STEP);
}));
const aura = $('.s-aura'), ae = $('.s-ae'), aeTc = $('.ae-tc');
let aePos = 0;
onBeat((n) => {
  aura.style.setProperty('--hp', (n % 8 === 0 ? 100 : Math.max(10, 100 - (n % 8) * 12)) + '%');
  aePos = (aePos + 1) % 8;
  ae.style.setProperty('--ph', 8 + aePos * 12 + '%');
  aeTc.textContent = `0;00;0${Math.floor(aePos / 2)};${String((aePos % 2) * 15).padStart(2, '0')}`;
});
const t0 = Date.now(), rpcEl = $('#rpc-el'), buf = $('#buf'), bufS = $('#buf-s');
setInterval(() => {
  const s = Math.floor((Date.now() - t0) / 1000);
  rpcEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} elapsed`;
  const b = Math.min(60, s); bufS.textContent = b; buf.style.width = (b / 60 * 100) + '%';
}, 1000);

/* ---------- the tape rail + channel static between sections ---------- */
const head = $('#head'), staticEl = $('#static');
addEventListener('scroll', () => {
  const r = scrollY / (document.documentElement.scrollHeight - innerHeight || 1);
  head.style.top = `calc(${(Math.min(1, r) * 100).toFixed(2)}% - 4px)`;
}, { passive: true });
let lastStatic = 0;
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  const ch = e.target.dataset.ch;
  document.querySelectorAll('.rail a').forEach((a) => a.classList.toggle('on', a.dataset.ch === ch));
  const now = performance.now();
  if (booted && !reduce && now - lastStatic > BEAT) {
    lastStatic = now; staticEl.classList.add('on'); setTimeout(() => staticEl.classList.remove('on'), STEP * 2);
  }
}), { threshold: 0.3 });
document.querySelectorAll('section[data-ch]').forEach((s) => io.observe(s));
