// dependszu.vhs — the tape player.
// Everything here moves on one clock. Change BPM and the whole site changes tempo.
const BPM = 120;
const BEAT = 60000 / BPM;      // 500 ms
const STEP = BEAT / 4;         // 125 ms (1/16 note)
const TRACK = 'spotify:track:7ojQ8mIAVGV1uogaOpOFhI'; // posição — gunbaou
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
document.documentElement.style.setProperty('--beat', BEAT + 'ms');
$('#bpm').textContent = BPM;

/* ---------- 0. boot: wait for drop ---------- */
document.body.classList.add('booting');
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
  wantPlay = true; tryPlay();
  startBeat();
  setTimeout(checkStarted, 1500);
}
boot.addEventListener('click', drop);
addEventListener('keydown', (e) => { if (!booted && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); drop(); } });
boot.focus();

/* ---------- music: spotify embed, driven from our own controls ---------- */
let spot = null, wantPlay = false, paused = true, looping = false;
const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function tryPlay() { if (spot && wantPlay) { spot.play(); wantPlay = false; } }
window.onSpotifyIframeApiReady = (API) => {
  API.createController($('#spotify-track'), { uri: TRACK, width: '100%', height: 80 }, (ctrl) => {
    spot = ctrl;
    ctrl.addListener('ready', tryPlay);
    ctrl.addListener('playback_update', (e) => {
      const d = e.data; paused = d.isPaused; checkStarted();
      $('#tc').textContent = `${fmt(d.position)} / ${fmt(d.duration)}`;
      $('#state').textContent = d.isPaused ? 'pause ▮▮' : 'play ►';
      // the tape loops: when the song (or spotify's preview) ends, rewind and play again
      if (d.isPaused && d.duration > 0 && d.position >= d.duration - 300 && !looping) {
        looping = true; ctrl.seek(0); ctrl.resume(); setTimeout(() => { looping = false; }, 2000);
      }
    });
  });
};
// Browsers only let sound start from a click on the player itself. If the drop couldn't start it,
// the deck blinks on the beat ("press play") until the visitor does.
const deck = $('#deck'), cue = $('#deck-cue');
function checkStarted() {
  const blocked = booted && paused;
  deck.classList.toggle('nudge', blocked);
  cue.textContent = blocked ? '► press play' : '♪ now playing';
}

/* ---------- the beat ---------- */
const beatHandlers = [];
const onBeat = (fn) => beatHandlers.push(fn);
let beatN = 0;
function startBeat() {
  setInterval(() => { beatN++; beatHandlers.forEach((fn) => fn(beatN)); }, BEAT);
}
const dot = $('#beatdot');
onBeat((n) => {
  dot.classList.add('on'); setTimeout(() => dot.classList.remove('on'), STEP);
  if (!reduce) deck.classList.toggle('off', n % 2 === 0);
});

/* ---------- 1. hero: the picture, crushed into black and white dots ---------- */
// Atkinson dithering: each pixel becomes pure black or white, and the error spreads to its neighbours.
const hero = $('#hero'), hx = hero.getContext('2d'), S = hero.width;
const frames = {};
const img = new Image();
img.onload = () => {
  hx.filter = 'blur(0.7px)';   // soften the scanlines baked into the photo, so ours are the only ones
  hx.drawImage(img, 0, 0, S, S);
  hx.filter = 'none';
  const d = hx.getImageData(0, 0, S, S).data, lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  // stretch contrast: darkest 2% -> black, brightest 1% -> white (rule 2: crush the middle)
  const sorted = Float32Array.from(lum).sort(), lo = sorted[Math.floor(S * S * 0.02)], hi = sorted[Math.floor(S * S * 0.99)];
  for (let i = 0; i < lum.length; i++) lum[i] = 255 * Math.pow(Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo))), 0.85);
  frames.normal = dither(lum, 128);
  frames.hit = dither(lum, 96);   // the same picture, a little brighter: shown for 1/16 note on each beat
  hx.putImageData(frames.normal, 0, 0);
};
img.src = 'img/hero.webp';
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
  if (reduce || !heroVisible || !frames.hit || paused) return;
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
document.querySelectorAll('.clip').forEach((c) => c.addEventListener('mouseenter', () => {
  const now = performance.now();
  if (reduce || now - lastHit < BEAT) return;
  lastHit = now; c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), STEP);
}));
// little live demos inside the screens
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
  head.style.top = `calc(${(r * 100).toFixed(2)}% - 4px)`;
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
}), { threshold: 0.35 });
document.querySelectorAll('section[data-ch]').forEach((s) => io.observe(s));
