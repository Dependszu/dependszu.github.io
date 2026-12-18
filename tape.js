// dependszu.vhs — the tape player.
// Everything here moves on one clock. Change BPM and the whole site changes tempo.
'use strict';

// Don't let other sites wrap this page inside theirs.
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.hidden = true; } }

const BPM = 140;               // pale flesh, crystal castles (songbpm.com)
const BEAT = 60000 / BPM;      // ~429 ms
const STEP = BEAT / 4;         // 1/16 note
const VIDEO = 'SmTWi6kz3-k';   // crystal castles "pale flesh", official upload
const DISCORD_ID = '331643852383453184';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
document.documentElement.style.setProperty('--beat', BEAT + 'ms');
$('#bpm').textContent = BPM;
$('#site-bpm').textContent = BPM;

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
const posEl = $('#d-pos'), durEl = $('#d-dur'), cue = $('#d-cue');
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
  btnPlay.setAttribute('aria-label', playing ? 'pause music' : 'play music');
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
// space bar = music play / pause (unless you're on a control)
addEventListener('keydown', (e) => {
  if (booted && e.code === 'Space' && !/INPUT|BUTTON|A/.test(document.activeElement.tagName)) { e.preventDefault(); btnPlay.click(); }
});

/* ---------- the play button, top left: the tape plays itself (auto-scroll) ---------- */
// Scrolls the page slowly from where you are to the end. Scroll, swipe or press a key yourself and it pauses.
const autoBtn = $('#autoplay');
let auto = false, autoY = 0, lastT = 0;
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
  autoBtn.setAttribute('aria-label', on ? 'pause: stop scrolling' : 'play: scroll through the page by itself');
}
function autoStep(t) {
  if (!auto) return;
  const speed = Math.min(90, Math.max(38, maxY() / 150));   // the whole page in about 2.5 minutes
  autoY += speed * Math.min(0.1, (t - lastT) / 1000); lastT = t;
  scrollTo({ top: autoY, behavior: 'instant' });
  if (autoY >= maxY()) { setAuto(false); return; }
  requestAnimationFrame(autoStep);
}
autoBtn.addEventListener('click', () => { if (booted) setAuto(!auto); });
['wheel', 'touchstart'].forEach((ev) => addEventListener(ev, (e) => {
  if (auto && !(e.target.closest && e.target.closest('.deck, .osd'))) setAuto(false);
}, { passive: true }));
addEventListener('keydown', (e) => { if (auto && /Arrow|Page|Home|End/.test(e.key)) setAuto(false); });
$('#rew').addEventListener('click', () => { setTimeout(() => setAuto(false), 50); });

/* ---------- the beat ---------- */
const beatHandlers = [];
const onBeat = (fn) => beatHandlers.push(fn);
let beatN = 0;
function startBeat() { setInterval(() => { beatN++; beatHandlers.forEach((fn) => fn(beatN)); }, BEAT); }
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
// Positions are in a 100 x 100 square. [file, x, y, width, height, focus x, focus y, trim, on top?, brightness]
const TILES = [
  [4, 0, 0, 24, 36, .5, .3, 0, 0, 1],   [8, 54, 0, 46, 40, .5, .35, 0, 0, 1],
  [0, 0, 36, 24, 28, .3, .35, 0, 0, .8], [6, 24, 40, 34, 24, .5, .4, 0, 0, 1],
  [1, 0, 64, 30, 36, .45, .35, 0, 0, 1], [5, 58, 72, 22, 28, .5, .4, 0, 0, 1], [3, 80, 72, 20, 28, .74, .36, 0, 0, 1],
  [2, 24, 0, 30, 40, .45, .4, 0, 1, 1.05], [9, 30, 64, 28, 36, .5, .45, .08, 1, 1], [7, 58, 40, 42, 32, .5, .27, 0, 1, 1.05],
];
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
  cx.putImageData(base, 0, 0);
}
let resizeT = 0;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (Object.keys(pics).length) buildCollage(); }, 250); });

// the vhs glitch: hover or touch the collage and the part under you tears, shifts and loses tracking
let glitch = 0, gx = 0, gy = 0, hovering = false, glitchTimer = 0, lastMove = null, collageVisible = true;
new IntersectionObserver(([e]) => { collageVisible = e.isIntersecting; }).observe(col);
function toCanvas(e) { const r = col.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * S, (e.clientY - r.top) / r.height * S]; }
col.addEventListener('pointermove', (e) => {
  if (!base) return;
  const [x, y] = toCanvas(e);
  const speed = lastMove ? Math.hypot(x - lastMove[0], y - lastMove[1]) / S : 0;
  lastMove = [x, y]; gx = x; gy = y; hovering = true;
  glitch = Math.min(1, glitch + 0.12 + speed * 3);
  startGlitch();
});
col.addEventListener('pointerdown', (e) => { if (!base) return; [gx, gy] = toCanvas(e); hovering = e.pointerType === 'mouse'; glitch = 1; startGlitch(); });
col.addEventListener('pointerleave', () => { hovering = false; lastMove = null; });
col.addEventListener('pointercancel', () => { hovering = false; lastMove = null; });
function startGlitch() { if (!reduce && !glitchTimer) { glitchTimer = setInterval(glitchFrame, STEP); glitchFrame(); } }
function glitchFrame() {
  if (!hovering) glitch *= 0.62;
  if (glitch < 0.04 || !base) {
    clearInterval(glitchTimer); glitchTimer = 0; glitch = 0;
    if (base) cx.putImageData(base, 0, 0);
    wrap.classList.remove('glitch'); col.style.transform = '';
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
  cx.putImageData(work, 0, 0);
  wrap.classList.add('glitch');
  col.style.transform = `translate(${rand(-2, 2) * k}px, ${rand(-1, 1) * k}px)`;
}
// on every beat while the music plays, the collage takes a small hit
onBeat(() => {
  if (reduce || !collageVisible || !hitFrame || !playing || glitchTimer) return;
  cx.putImageData(hitFrame, 0, 0);
  setTimeout(() => { if (!glitchTimer) cx.putImageData(base, 0, 0); }, STEP);
});

/* ---------- 2. about: words arrive two per beat ---------- */
const lines = ['dependszu. 18.', 'i cut video to the beat.', 'right now: building with claude and learning linux.', 'next stop: electrical engineering.', 'after hours: call of duty and deadlock.'];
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
    card.classList.add('hover');
  };
  const leave = () => { card.classList.remove('hover'); card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); };
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerdown', move);
  card.addEventListener('pointerleave', leave);
  card.addEventListener('pointercancel', leave);
  card.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(leave, 400); });
});

// holliday's portrait, dithered, with a dotted spotlight behind her
(() => {
  const c = $('#holliday-art'), x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height;
  const im = new Image();
  im.onload = () => {
    const g = x.createRadialGradient(W * 0.5, H * 0.42, 4, W * 0.5, H * 0.45, W * 0.72);
    g.addColorStop(0, '#9a9a9a'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const s = Math.min(W / im.naturalWidth, H / im.naturalHeight) * 1.02;
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    x.drawImage(im, (W - dw) / 2, H - dh, dw, dh);
    const L = stretch(lumOf(x, 0, 0, W, H), 0.95);
    x.putImageData(dither(L, W, H, 128, x.createImageData(W, H)), 0, 0);
  };
  im.src = 'img/holliday.png';
})();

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
  lastHit = now; c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), STEP);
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
const head = $('#head'), staticEl = $('#static');
addEventListener('scroll', () => {
  const r = scrollY / (maxY() || 1);
  head.style.top = `calc(${(Math.min(1, r) * 100).toFixed(2)}% - 4px)`;
  if (!auto && booted) { const atEnd = scrollY >= maxY() - 2; const want = atEnd ? '↺ rewind' : '► play'; if (autoBtn.textContent !== want) autoBtn.textContent = want; }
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
