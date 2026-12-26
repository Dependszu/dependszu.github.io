// games: solomon's board ("alekhine's gun" in deadlock): a worn wooden chess chest with brass corners,
// cream and green marble squares, cream stone and green-black pieces. seen from above at an angle.
// light the e-pawn, f-bishop, g-knight and h-rook. then, in solomon's own green (matched to the game):
//   the four launch together and spiral into the middle of the board, pulling green ghost-smoke in with them.
//   they melt into one green ghost light, and a see-through teal crystal queen grows inside it.
//   then "develop queen": she rises, the green square warning shows, she crashes down: a dome-shaped
//   shockwave, the 7x7 area's squares and pieces are thrown into the air tumbling, the whole floor lights up
//   in a mint-and-teal checkerboard, and squares heave up one by one along 8 lines in puffs of green smoke,
//   and every piece left on the board falls for real (physics.js): it tips, rolls and bumps the others, and always stays on the board. "develop queen." the queen stays, glowing; clicking her is in tape.js.
// the scene is drawn bigger than the board, so things fly out past its frame.
// tape.js runs the rules and sounds; this file only draws. if 3D can't run, the flat chrome pieces stay.
import * as THREE from './lib/three/three.module.js';
import { GLTFLoader } from './lib/three/GLTFLoader.js';
import { makePhysics } from './physics.js?v=2';

const board = document.getElementById('board');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAMES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
// the same timeline as tape.js (ms after the merge starts)
const CROUCH = 160, ARRIVE = 900, FUSE = 2050, DARK = 2300, FORM = 2600, FORMED = 3050, HANG = 3450, IMPACT = 3650, LINES = 4350, POP = 95;
const BOXES = IMPACT + 950;   // the white outlines rise once the thrown floor has landed (tape.js plays their sound then)
const KING_SCALE = 2.0, GLOW = 0x3ff0c2, MINT = 0xb4ffe9;   // GLOW: solomon's teal-green
const H0 = 2.3, R0 = 1.8;
// the shockwave rings: when each starts (ms after the crash), how high it lifts the floor (squares), how far it runs (squares)
const WAVES = [{ at: 0, amp: 0.6, reach: 9 }, { at: 200, amp: 0.45, reach: 8.5 }, { at: 420, amp: 0.32, reach: 8 }, { at: 680, amp: 0.2, reach: 7.5 }], WAVE_MS = 1000;   // the orbit: height and radius, in squares

const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const bump = (u) => (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0);
const fade = (t, a, b) => clamp01((t - a) / (b - a));

// ---- painted textures (drawn here, so no extra files) ----
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function marble(base, vein, speck) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = speck; g.globalAlpha = Math.random() * 0.12; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.globalAlpha = 1; g.strokeStyle = vein; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      g.lineWidth = 0.6 + Math.random() * 2.2; g.globalAlpha = 0.15 + Math.random() * 0.35;
      let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { const nx = x + (Math.random() - 0.3) * 90, ny = y + (Math.random() - 0.5) * 90; g.quadraticCurveTo((x + nx) / 2 + (Math.random() - 0.5) * 40, (y + ny) / 2 + (Math.random() - 0.5) * 40, nx, ny); x = nx; y = ny; }
      g.stroke();
    }
  }, true);
}
const wood = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#4a3523'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * h, c = ['#5e4430', '#3a291a', '#6b4f37', '#2e2014'][i % 4];
    g.strokeStyle = c; g.globalAlpha = 0.25 + Math.random() * 0.4; g.lineWidth = 0.5 + Math.random() * 2.5;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 70 + i) * 3); g.stroke();
  }
  g.globalAlpha = 0.35; g.fillStyle = '#1a120b';   // worn, dark knots
  for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 18, 3 + Math.random() * 4, 0, 0, Math.PI * 2); g.fill(); }
}, true);
const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const smokeTex = canvasTex(128, 128, (g) => {   // a soft, lumpy puff of ghost smoke
  for (let i = 0; i < 14; i++) {
    const x = 64 + (Math.random() - 0.5) * 50, y = 64 + (Math.random() - 0.5) * 50, rr = 14 + Math.random() * 26;
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }
});
const additive = (o = {}) => Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, forceSinglePass: true }, o);   // forceSinglePass: light on light adds up the same in one go. in two goes three.js looks for the right shader again, for each of them, on every frame

// the board gets ready while you're still on the start screen. hurry: you're almost at the board, so stop being polite and load at full speed
let hurry = false, more = () => {};
const breathe = () => new Promise((ok) => {   // let the page draw between pieces of work
  if (!hurry && document.body.classList.contains('entering')) setTimeout(() => breathe().then(ok), 150);   // you just tapped to come in: the opening goes first
  else if (hurry) setTimeout(ok, 0); else { const go = () => { if (!hurry && document.body.classList.contains('entering')) breathe().then(ok); else ok(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 120 }); else setTimeout(go, 40); }
});
let biteT = 0; const nibble = async () => { if (performance.now() - biteT < 5) return; await breathe(); biteT = performance.now(); };   // the same, but only when this piece of work has lasted long enough

function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'gm-3d'; cv.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xdfe6ff, 0x2a1d12, 0.75); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0da, 2.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const back = new THREE.DirectionalLight(0xcfe0ff, 1.4); scene.add(back);
  const LIGHTS = [[hemi, 0.75], [key, 2.7], [back, 1.4]];
  const orbLight = new THREE.PointLight(GLOW, 0, 0, 1.5); scene.add(orbLight);   // the green light the ult throws on everything
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const FOV = 34;

  const buttons = Object.fromEntries([...board.querySelectorAll('.piece')].map((b) => [b.dataset.p, b]));
  const kingBtn = document.getElementById('king-btn');
  const loader = new GLTFLoader(), tpl = { white: {}, black: {} };
  const jobs = [], queue = [];
  for (const side of ['white', 'black']) for (const n of NAMES) jobs.push(new Promise((ok, no) => queue.push(() => loader.load(`models/${side === 'black' ? 'black/' : ''}${n}.glb?v=1`, (g) => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    m.position.set(-c.x, -box.min.y, -c.z);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const grp = new THREE.Group(); grp.add(m); grp.userData = { foot: Math.max(s.x, s.z), h: s.y };
    tpl[side][n] = grp; ok(); breathe().then(pull);
  }, undefined, no))));
  // two files at a time, so the music and pictures aren't slowed down. all at once when you're in a hurry
  function pull() { const job = queue.shift(); if (job) job(); }
  more = () => { while (queue.length) pull(); };
  if (hurry) more(); else { pull(); pull(); }
  Promise.all(jobs).then(breathe).then(build).then(warm).catch(() => {});

  let T = 1, O = 5, tiles = [], pieces = [], hot = [], king, kingGlow, kingAura, telegraph, orb, dome, waves = [], slabs = [], shake = 0;   // king = the crystal queen the four become
  let vortex, dust, embers, dustV, phys = null, loud = 0;
  const at = (f, r, y = 0) => new THREE.Vector3((f - 3.5) * T, y, (4.5 - r) * T);   // file a=0..h=7, rank 1..8
  const C = { f: 3.5, r: 4.5 };   // the ult hits the exact middle of the board (where d4, e4, d5 and e5 meet)
  const MID = [[3, 4], [4, 4], [3, 5], [4, 5]];   // those four squares: [file, rank]

  function glowable(mat) { mat.emissive = new THREE.Color(GLOW); mat.emissiveMap = null; mat.emissiveIntensity = 0; }
  function addPiece(side, name, f, r, hotName) {
    const g = tpl[side][name].clone(true);
    g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); glowable(o.material); } });
    g.position.copy(at(f, r)); const rot = side === 'black' ? Math.PI : 0; g.rotation.y = rot;
    const p = { g, side, name, f, r, tile: tiles[r - 1][f], home: g.position.clone(), rot, hot: hotName || null, seed: f * 7.3 + r * 3.1 };
    scene.add(g); pieces.push(p); return p;
  }
  function setGlow(obj, v) { obj.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = v; }); }
  function points(n, size, map = glowTex) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial(additive({ map, size: size * T, color: GLOW, opacity: 0 })));
    p.frustumCulled = false; scene.add(p); return p;
  }

  // every point of a model, with its foot at the bottom
  function outline(grp) {
    const pts = [], v = new THREE.Vector3(); grp.updateMatrixWorld(true);
    grp.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pts.push(v.x, v.y, v.z); } });
    return pts;
  }
  // how high a square stands at moment t after the crash. the picture and the physics both use this, so pieces really are thrown by the floor
  function floorY(tl, t) {
    const h = t - IMPACT; if (h < 0) return 0; let y = 0;
    if (tl.d <= 3) { const k = (1.1 - tl.d * 0.15) * tl.lift; y += bump(h / 900) * T * 2.3 * k + bump((h - 900) / 260) * T * 0.18 * k; }   // the area: thrown into the air, then slammed back down
    for (const wv of WAVES) { const u = (h - wv.at) / WAVE_MS; if (u > 0 && u < 1) y += Math.exp(-(((tl.rad - 0.4 - wv.reach * ease(Math.min(1, u * 1.15))) / 0.75) ** 2)) * (1 - u) * T * wv.amp; }   // each ring lifts the floor as it rolls under it
    return y + bump((t - tl.pop) / 440) * T * 1.5;   // the lines: one square at a time heaves up
  }
  // how high the queen stands after the crash: a small bounce of her own, plus the squares under her
  function queenY(t) { const v = (t - IMPACT) / 520; return (v > 0 && v < 1 ? Math.abs(Math.sin(v * Math.PI)) * T * 0.35 * (1 - v) : 0) + Math.max(...MID.map(([f, r]) => floorY(tiles[r - 1][f], t))); }
  // the throws: at the crash everything near her flies up and out, and later each square on the lines kicks what stands on it
  const K = { out: 0.2, near: 1.8, up: 4.5, line: 0.8 };   // speeds, in squares a second: out at the edge, extra out near her, up, and out when a line kicks
  function throwPieces(t) {
    for (const b of phys.bodies) {
      const p = b.p, sd = b.seed;
      if (!b.popped && t >= IMPACT) {
        b.popped = 1; const dx = b.x[0], dz = b.x[2], l = Math.hypot(dx, dz) || 1, near = Math.max(0, 1.25 - l / (5.5 * T)), out = K.out + K.near * near;
        phys.toss(b, dx / l * out + Math.sin(sd * 5) * 0.6, K.up + 6 * near, dz / l * out + Math.cos(sd * 4) * 0.6, Math.sin(sd) * 7 * near + dz / l * 1.6, Math.sin(sd * 3) * 4, Math.cos(sd) * 7 * near - dx / l * 1.6); p.heat = 0.5 + near;
      }
      if (b.popped === 1 && t >= LINES) {
        const f = Math.round(b.x[0] / T + 3.5), r = Math.round(4.5 - b.x[2] / T), tl = tiles[r - 1] && tiles[r - 1][f]; if (!tl || !tl.line || t < tl.pop) continue;
        b.popped = 2; if (b.x[1] > floorY(tl, t) + 1.2 * T) continue; const l = Math.hypot(b.x[0], b.x[2]) || 1;
        phys.toss(b, b.x[0] / l * K.line, 6, b.x[2] / l * K.line, Math.sin(sd * 2) * 5 + b.x[2] / l * 2, Math.cos(sd * 6) * 3, Math.cos(sd * 2) * 5 - b.x[0] / l * 2); p.heat = 0.9;
      }
    }
  }
  function knock(v, b, c) { loud = Math.max(loud, v); b.p.heat = Math.max(b.p.heat, Math.min(0.7, v * 0.05)); if (c) c.p.heat = Math.max(c.p.heat, Math.min(0.7, v * 0.05)); }

  async function build() {
    T = Math.max(...NAMES.map((n) => tpl.white[n].userData.foot)) / 0.72;
    O = 5.1 * T;
    // squares: each its own block so it can jump. cream and green marble, every square turned a different way
    const light = marble('#e4d8bf', '#8a7b63', '#5b4f3c'); await nibble(); const dark = marble('#23362f', '#9fbcae', '#0d1613'); await nibble();
    const geo = new THREE.BoxGeometry(T * 0.985, T * 0.24, T * 0.985);
    for (let r = 1; r <= 8; r++) { await nibble(); tiles[r - 1] = []; for (let f = 0; f < 8; f++) {
      const isLight = (f + r) % 2 === 1, map = (isLight ? light : dark).clone();
      map.needsUpdate = true; map.repeat.set(0.5, 0.5); map.offset.set(Math.random() * 0.5, Math.random() * 0.5); map.rotation = Math.floor(Math.random() * 4) * Math.PI / 2;
      const mat = new THREE.MeshStandardMaterial({ map, roughness: isLight ? 0.38 : 0.3, metalness: 0.02, emissive: new THREE.Color(GLOW), emissiveIntensity: 0 });
      const m = new THREE.Mesh(geo, mat); m.position.copy(at(f, r, -T * 0.12)); m.receiveShadow = true; m.castShadow = true; scene.add(m);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial(additive({ color: GLOW, opacity: 0, side: THREE.DoubleSide })));
      ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
      const col = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: smokeTex, color: GLOW, opacity: 0 })));
      col.material.rotation = Math.random() * 6.3; col.position.copy(at(f, r, T * 0.4)); col.visible = false; scene.add(col);   // a puff of green smoke when a line square heaves up
      const dx = f - C.f, dz = r - C.r;
      tiles[r - 1][f] = { m, ring, col, f, r, rad: Math.hypot(dx, dz), d: Math.max(Math.abs(dx), Math.abs(dz)), ang: Math.atan2(dz, dx), y: 0, pop: Infinity,
        tx: (Math.random() - 0.5) * 2.4, tz: (Math.random() - 0.5) * 2.4, ty: (Math.random() - 0.5) * 1.6, lift: 0.75 + Math.random() * 0.6 };
    } }
    // the lines the ult fires along: every square on the 8 lines from the center, one after another
    // from the middle, the lines run out straight (the two middle files and ranks) and along both long diagonals
    for (const row of tiles) for (const tl of row) {
      const ax = Math.abs(tl.f - C.f), az = Math.abs(tl.r - C.r);
      if (ax === az || ax === 0.5 || az === 0.5) { tl.line = true; tl.pop = LINES + (tl.d - 0.5) * POP; }
    }

    // the chest: worn wood, brass corners, a drawer on the front and side
    await nibble(); const woodTex = wood(), woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xa89a8c, roughness: 0.85, metalness: 0.05 });
    const darkWood = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x5e554c, roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb48a4e, roughness: 0.32, metalness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(GLOW), emissiveIntensity: 0 });
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const I = 4.14 * T, top = 0.3 * T, low = -1.45 * T, rimH = top - low, rimY = (top + low) / 2, rw = O - I;
    box(8.3 * T, 1.3 * T, 8.3 * T, darkWood, 0, -0.9 * T, 0);
    box(2 * O, rimH, rw, woodMat, 0, rimY, I + rw / 2); box(2 * O, rimH, rw, woodMat, 0, rimY, -I - rw / 2);
    box(rw, rimH, 2 * I, woodMat, I + rw / 2, rimY, 0); box(rw, rimH, 2 * I, woodMat, -I - rw / 2, rimY, 0);
    box(2 * O + 0.5 * T, 0.38 * T, 2 * O + 0.5 * T, darkWood, 0, low - 0.19 * T, 0);
    for (const [x, z, ry] of [[0, O, 0], [O, 0, Math.PI / 2]]) {
      const d = box(3.6 * T, 0.62 * T, 0.08 * T, darkWood, x + Math.sin(ry) * 0.04 * T, -0.78 * T, z + Math.cos(ry) * 0.04 * T); d.rotation.y = ry;
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.11 * T, 12, 8), brass); k.position.set(x + Math.sin(ry) * 0.14 * T, -0.78 * T, z + Math.cos(ry) * 0.14 * T); scene.add(k);
    }
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.25 * T, 0), new THREE.Vector2(0, 1.25 * T)]);
    const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.07 * T, bevelEnabled: true, bevelSize: 0.02 * T, bevelThickness: 0.02 * T, bevelSegments: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(triGeo, brass); m.rotation.x = -Math.PI / 2; m.scale.set(-sx, sz, 1); m.position.set(sx * O, top, sz * O); m.castShadow = true; scene.add(m);
      box(0.3 * T, rimH + 0.4 * T, 0.3 * T, brass, sx * (O - 0.1 * T), rimY - 0.2 * T, sz * (O - 0.1 * T));
      const b = new THREE.Mesh(triGeo, brass); b.rotation.x = -Math.PI / 2; b.scale.set(-sx * 0.7, sz * 0.7, 1); b.position.set(sx * (O + 0.25 * T), low + 0.01 * T, sz * (O + 0.25 * T)); scene.add(b);
    }
    await nibble(); board.userData = { brass, get phys() { return phys; }, throwPieces, K, queenY };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(O * 6, O * 6), new THREE.ShadowMaterial({ opacity: 0.55 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = low - 0.38 * T; ground.receiveShadow = true; scene.add(ground);

    // the pieces: everything in its starting place
    const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let f = 0; f < 8; f++) { addPiece('black', BACK[f], f, 8); addPiece('black', 'pawn', f, 7); await nibble(); }
    for (let f = 0; f < 8; f++) {
      addPiece('white', BACK[f], f, 1, f === 5 ? 'bishop' : f === 6 ? 'knight' : f === 7 ? 'rook' : null);
      addPiece('white', 'pawn', f, 2, f === 4 ? 'pawn' : null); await nibble();
    }
    // the ones that stay on the board can really fall. their shapes are measured from the models
    phys = makePhysics({ T, inner: I - 0.02 * T, hit: knock,
      floor(x, z, t) { const f = Math.round(x / T + 3.5), r = Math.round(4.5 - z / T); return floorY(tiles[Math.max(0, Math.min(7, r - 1))][Math.max(0, Math.min(7, f))], t); } });
    const shapes = {}, shapeOf = (side, n) => shapes[side + n] || (shapes[side + n] = phys.measure(outline(tpl[side][n])));
    for (const p of pieces) if (!p.hot) { await nibble(); p.body = phys.add(shapeOf(p.side, p.name), p.home, p.rot, p.seed); p.body.p = p; p.heat = 0; }
    await nibble(); const q = phys.measure(outline(tpl.white.queen), 33); await nibble(); phys.queen = { h: q.h * KING_SCALE, r: q.r.map((v) => v * KING_SCALE), at: queenY };
    hot = ['pawn', 'bishop', 'knight', 'rook'].map((n) => pieces.find((p) => p.hot === n));
    hot.forEach((p, i) => {
      p.btn = buttons[p.hot]; p.a0 = Math.PI * 0.75 + i * Math.PI / 2;   // where each one joins the orbit
      p.halo = new THREE.Mesh(new THREE.PlaneGeometry(T * 1.6, T * 1.6), new THREE.MeshBasicMaterial(additive({ map: glowTex, color: GLOW, opacity: 0 })));
      p.halo.rotation.x = -Math.PI / 2; p.halo.position.copy(p.home).setY(0.03 * T); scene.add(p.halo);
      p.trail = []; p.ghosts = [];   // a glowing tail behind it while it flies
      for (let k = 0; k < 16; k++) { const g = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: smokeTex, color: GLOW, opacity: 0 }))); g.material.rotation = k * 1.7; g.visible = false; scene.add(g); p.ghosts.push(g); }
    });

    await nibble();
    // the queen: see-through teal crystal, like the one solomon's ult drops, with a faint ghostly shell around her
    const crystal = new THREE.MeshStandardMaterial({ color: 0x1a9a78, emissive: new THREE.Color(GLOW), emissiveIntensity: 0, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.95 });
    king = tpl.white.queen.clone(true); king.traverse((o) => { if (o.isMesh) { o.material = crystal; o.castShadow = true; } });
    const shell = tpl.white.queen.clone(true);
    shell.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial(additive({ color: GLOW, opacity: 0.4, side: THREE.BackSide })); o.castShadow = false; } });
    shell.scale.set(1.09, 1.04, 1.09); king.add(shell);
    king.visible = false; scene.add(king);
    kingGlow = new THREE.Mesh(new THREE.PlaneGeometry(T * 3.4, T * 3.4), new THREE.MeshBasicMaterial(additive({ map: glowTex, color: GLOW, opacity: 0 })));
    kingGlow.rotation.x = -Math.PI / 2; scene.add(kingGlow);
    kingAura = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: smokeTex, color: GLOW, opacity: 0 }))); scene.add(kingAura);
    orb = new THREE.Group();   // the four melt into this: a ball of green ghost light, no white
    orb.halo = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: glowTex, color: GLOW, depthTest: false })));
    orb.core = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: glowTex, color: MINT, depthTest: false })));
    orb.smoke = new THREE.Sprite(new THREE.SpriteMaterial(additive({ map: smokeTex, color: GLOW, depthTest: false })));
    orb.add(orb.smoke, orb.halo, orb.core); orb.visible = false; scene.add(orb);
    await nibble();
    // the crash: a dome of green energy swelling out of the board (bright at its edges, like a soap bubble)
    dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(GLOW) }, o: { value: 0 } },
      vertexShader: 'varying vec3 n; varying vec3 v; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 c; uniform float o; varying vec3 n; varying vec3 v; void main() { float f = pow(1.0 - abs(dot(n, v)), 2.0); gl_FragColor = vec4(c * (0.12 + 1.7 * f) * o, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }));
    dome.visible = false; scene.add(dome);
    const ringMat = () => new THREE.MeshBasicMaterial(additive({ color: GLOW, opacity: 0, side: THREE.DoubleSide }));
    // the shockwave: rings of green that roll out one after another, like ripples in water
    for (let i = 0; i < WAVES.length; i++) {
      const w = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96), ringMat()); w.rotation.x = -Math.PI / 2; scene.add(w);
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 96), new THREE.MeshBasicMaterial(additive({ map: glowTex, color: GLOW, opacity: 0, side: THREE.DoubleSide }))); glow.rotation.x = -Math.PI / 2; scene.add(glow);
      waves.push({ w, glow });
    }
    telegraph = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial(additive({ color: GLOW, opacity: 0, side: THREE.DoubleSide })));
    telegraph.rotation.x = -Math.PI / 2; const ts = 3 * T * Math.SQRT2; telegraph.scale.set(ts, ts, 1); telegraph.position.copy(at(C.f, C.r, T * 0.05)); scene.add(telegraph);   // the green warning square
    king.userData.mat = crystal;
    // the white squares around the queen after the crash, like in solomon's ult: set into the board, a very faint fill with a glowing outline.
    // only the dark squares next to her (the 4x4 block around the middle)
    const slabGeo = new THREE.BoxGeometry(T * 0.94, T * 0.03, T * 0.94), edgeGeo = new THREE.RingGeometry(0.84, 1, 4, 1, Math.PI / 4);
    for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of [-1.5, -0.5, 0.5, 1.5]) {
      if ((3.5 + x + 4.5 - z) % 2 === 1) continue;   // a light square: skip it
      const m = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: 0xf2fffa, emissive: new THREE.Color(MINT), emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0 }));
      const e = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial(additive({ color: 0xffffff, opacity: 0, side: THREE.DoubleSide })));   // a white outline: a thin flat frame
      e.rotation.x = -Math.PI / 2; e.position.y = T * 0.02; e.scale.setScalar(T * 0.47 * Math.SQRT2);
      m.add(e); m.visible = false; scene.add(m); slabs.push({ m, e, x, z, tile: tiles[4.5 - z - 1][3.5 + x] });
    }
    await nibble();
    // ghost smoke: pulled into the middle while they orbit, thrown out by the crash, and slow embers after
    vortex = points(300, 0.7, smokeTex); vortex.userData.p = Array.from({ length: 300 }, () => ({ a: Math.random() * Math.PI * 2, r: (2.5 + Math.random() * 3.5), h: (Math.random() - 0.3) * 2.5, s: 0.6 + Math.random() * 0.9, o: Math.random() }));
    dust = points(300, 0.9, smokeTex); dustV = Array.from({ length: 300 }, () => { const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 7; return [Math.cos(a) * sp, 2 + Math.random() * 6, Math.sin(a) * sp]; });
    embers = points(70, 0.14); embers.userData.p = Array.from({ length: 70 }, () => ({ a: Math.random() * Math.PI * 2, r: 0.4 + Math.random() * 2.2, v: 0.3 + Math.random() * 0.7, o: Math.random() }));

    await nibble(); const span = 2 * O;
    key.position.set(span * 0.45, span * 1.3, span * 0.7); key.target.position.set(0, 0, 0);
    Object.assign(key.shadow.camera, { left: -span * 0.8, right: span * 0.8, top: span * 0.8, bottom: -span * 0.8, near: 0.1, far: span * 4 }); key.shadow.camera.updateProjectionMatrix();
    back.position.set(-span * 0.7, span * 0.6, -span * 0.9);
    // frame the chest exactly: measure where its corners land on screen, then move and zoom until it's centered
    // with the same small margin on every side (works the same on any screen size)
    const dir = new THREE.Vector3(Math.sin(-0.42) * 1.2, 1.62, Math.cos(-0.42) * 1.2).normalize();
    const E = O + 0.3 * T, corners = [];
    for (const x of [-E, E]) for (const z of [-E, E]) for (const y of [low - 0.38 * T, top + 0.9 * T]) corners.push(new THREE.Vector3(x, y, z));
    const aimAt = new THREE.Vector3(0, -0.5 * T, 0), right = new THREE.Vector3(), upv = new THREE.Vector3();
    let dist = span * 2;
    camera.aspect = 1;
    for (let i = 0; i < 40; i++) {
      camera.position.copy(aimAt).addScaledVector(dir, dist); camera.lookAt(aimAt); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) { const v = c.clone().project(camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const half = dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      right.setFromMatrixColumn(camera.matrixWorld, 0); upv.setFromMatrixColumn(camera.matrixWorld, 1);
      aimAt.addScaledVector(right, (x0 + x1) / 2 * half * 0.8).addScaledVector(upv, (y0 + y1) / 2 * half * 0.8);
      dist *= Math.max(x1 - x0, y1 - y0) / 2 / 0.86;
    }
    camera.userData.base = camera.position.clone();

    fit();
  }

  // hand everything to the graphics card now, in small bites, so neither the first look nor the first ult has to wait for it
  async function warm() {
    renderer.debug.checkShaderErrors = false;   // checking makes the page stand still until the graphics card answers
    const kids = scene.children.filter((o) => !o.isLight && o !== key.target), shown = kids.map((o) => o.visible), parts = (o) => { const l = []; o.traverse((m) => { if (m.material) l.push(m); }); return l; };
    if (renderer.compileAsync) { const wait = []; for (const o of kids) { await nibble(); wait.push(renderer.compileAsync(o, camera, scene)); } await Promise.all(wait); }   // the card works on these by itself
    const texs = new Set(); scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v && v.isTexture) texs.add(v); });
    for (const x of texs) { await breathe(); renderer.initTexture(x); }
    kids.forEach((o) => { o.visible = false; });
    const met = new Set(), isNew = (o) => { let y = false; for (const m of parts(o)) for (const k of [renderer.properties.get(m.material).currentProgram, m.geometry.attributes.position.count > 1500 && m.geometry]) if (k && !met.has(k)) { met.add(k); y = true; } return y; };
    for (const o of kids) if (isNew(o)) { await breathe(); o.visible = true; renderer.render(scene, camera); o.visible = false; }   // one new thing at a time. the rest is more of the same, and costs nothing
    kids.forEach((o, i) => { o.visible = shown[i]; });
    await breathe(); if (board.classList.contains('merge')) return;   // someone was faster than the download and already played it with the flat pieces: leave it at that
    cv.addEventListener('webglcontextlost', () => board.classList.remove('three')); cv.addEventListener('webglcontextrestored', () => { board.classList.add('three'); wake(); });   // a phone took the graphics back: the flat pieces step in
    fit(); board.prepend(cv); board.classList.add('three'); ready = true; draw(performance.now()); wake();
    // paused whenever it's off screen. the drawing sticks out past the board, so watch the drawing itself; 80px early, so it's moving when you see it
    new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; wake(); }, { rootMargin: '80px 0px' }).observe(cv);
    document.addEventListener('visibilitychange', wake);
  }

  // the canvas is bigger than the board (so things can fly out of it); the camera keeps the board framed in the middle
  let M = 0.32;
  function fit() {
    const r = board.getBoundingClientRect(); if (!r.width) return;
    M = innerWidth < 761 ? 0.1 : 0.32;
    board.style.setProperty('--m', (M * 100) + '%');
    const W = r.width, H = r.height, cw = W * (1 + 2 * M), ch = H * (1 + 2 * M);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6)); renderer.setSize(cw, ch, false);
    camera.aspect = W / H; camera.setViewOffset(W, H, -M * W, -M * H, cw, ch); camera.updateProjectionMatrix();
  }
  addEventListener('resize', fit);

  // pointing at and clicking things on the board (the canvas lets clicks through; the board listens)
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let hover = null, focus = null, overKing = false;
  function aim(e) { const r = cv.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); }
  function pick() {
    if (board.classList.contains('merge')) return null;
    let best = null, bd = Infinity;
    for (const p of hot) { const h = ray.intersectObject(p.g, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = p; } }
    if (!best) { const hit = ray.intersectObjects(hot.map((p) => p.tile.m))[0]; if (hit) best = hot.find((p) => p.tile.m === hit.object); }   // a tap on its square counts too
    return best;
  }
  const kingHit = () => board.classList.contains('done') && (ray.intersectObject(king, true).length > 0 || ray.intersectObjects(MID.map(([f, r]) => tiles[r - 1][f].m)).length > 0);
  // after the ult: a fallen piece in front of the queen can be flicked
  function looseHit() {
    if (!falling || !board.classList.contains('done')) return null;
    const h = phys.pick(ray.ray.origin, ray.ray.direction); if (!h) return null;
    const k = ray.intersectObject(king, true)[0]; return k && k.distance < h.far ? null : h.body;
  }
  function flick(b) {
    const d = ray.ray.direction, l = Math.hypot(d.x, d.z) || 1, r = Math.random;
    phys.toss(b, d.x / l * 1.6 + r() - 0.5, 6.5, d.z / l * 1.6 + r() - 0.5, (r() - 0.5) * 16, (r() - 0.5) * 8, (r() - 0.5) * 16); b.p.heat = 1;
    if (typeof sfx !== 'undefined' && sfx.clack) sfx.clack(0.6);
  }
  board.addEventListener('pointermove', (e) => {
    if (!king) return; aim(e); hover = pick(); const loose = looseHit(); overKing = !loose && kingHit();
    board.style.cursor = (hover && !hover.btn.classList.contains('on')) || overKing || loose ? 'pointer' : '';
  });
  board.addEventListener('pointerleave', () => { hover = null; overKing = false; });
  board.addEventListener('click', (e) => {
    if (!king || e.target === kingBtn || e.target.closest('.piece')) return;
    aim(e); const loose = looseHit(); if (loose) { flick(loose); return; } if (kingHit()) { kingBtn.click(); return; } const p = pick(); if (p) p.btn.click();
  });
  board.addEventListener('focusin', (e) => { focus = hot.find((p) => p.btn === e.target) || null; if (e.target === kingBtn) overKing = true; });
  board.addEventListener('focusout', () => { focus = null; overKing = false; });
  // phones have no hover: a tap on the board brings the color in, a tap anywhere else takes it away
  if (matchMedia('(hover: none)').matches) addEventListener('pointerdown', (e) => { board.classList.toggle('color', board.contains(e.target)); }, { passive: true });

  let seen = false, ready = false, raf = 0, t0 = 0, was = false, lastT = 0;
  // the clock only runs while you can see the board. off screen or in a hidden tab, nothing runs at all
  function wake() { if (ready && seen && !document.hidden) { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } } else { cancelAnimationFrame(raf); raf = 0; } }
  function frame(now) { raf = requestAnimationFrame(frame); draw(now); }

  // the board listens to the song (feel.js). every row shows the sound a moment later than the row in front of it, so the music rolls away from you
  // over the squares: the deep notes rise in the middle, the bright ones at the sides. the pieces ride along
  const F = !reduce && typeof feel !== 'undefined' ? feel : null, rowLv = Array.from({ length: 8 }, () => new Float32Array(16)), soft = new Float32Array(16), SIDE = [[0, 2], [2, 5], [5, 9], [9, 14]]; let sway = 0, dropSeen = -1e9;
  function listen(now, dt, on) {
    F.tick(now); sway += ((on && playing ? 1 : 0) - sway) * Math.min(1, dt * 4); if (sway < 0.003) { sway = 0; return; }
    for (let r = 0; r < 8; r++) { const s = music.time - r * 0.085, a = rowLv[r]; music.at(s, a); music.at(s - 0.06, soft); for (let i = 0; i < 16; i++) a[i] = (a[i] + soft[i]) / 2; }
  }
  const levelOf = (tl) => { const [a, b] = SIDE[Math.floor(Math.abs(tl.f - 3.5))], l = rowLv[tl.r - 1]; let v = 0; for (let i = a; i < b; i++) v += l[i]; return v / (b - a); };

  // in black and white her green light turns plain white, and the big queen melted into the bright squares under her. so when the board is grey,
  // the floor goes dark around her and her glow calms down: she's the brightest thing there, and you see her shape. in color nothing changes
  let mono = 0; const mouse = matchMedia('(hover: hover)');
  const inColor = () => board.classList.contains('color') || board.classList.contains('ult') || (mouse.matches && board.matches(':hover'));

  let falling = false;
  function resetScene() {
    falling = false;
    for (const p of pieces) { p.g.visible = true; p.g.position.copy(p.home); p.g.rotation.set(0, p.rot, 0); p.g.scale.setScalar(1); setGlow(p.g, 0); if (p.trail) { p.trail.length = 0; p.ghosts.forEach((g) => { g.visible = false; }); } }
    king.visible = false; orb.visible = false; dome.visible = false; slabs.forEach((sb) => { sb.m.visible = false; });
    for (const m of [kingGlow, kingAura, telegraph, vortex, dust, embers, ...waves.flatMap((v) => [v.w, v.glow])]) m.material.opacity = 0;
    for (const row of tiles) for (const tl of row) { tl.m.position.y = -T * 0.12; tl.m.rotation.set(0, 0, 0); tl.m.material.emissiveIntensity = 0; tl.ring.visible = false; tl.col.visible = false; }
    LIGHTS.forEach(([l, v]) => { l.intensity = v; }); orbLight.intensity = 0;
  }

  const kb = new THREE.Box3(), v3 = new THREE.Vector3();
  function placeKingBtn() {   // the king's button sits over the 3D king (for keyboards and screen readers)
    kb.setFromObject(king); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v3.set(i & 1 ? kb.max.x : kb.min.x, i & 2 ? kb.max.y : kb.min.y, i & 4 ? kb.max.z : kb.min.z).project(camera);
      x0 = Math.min(x0, v3.x); x1 = Math.max(x1, v3.x); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y);
    }
    // project() gives the big canvas; turn it into the board's own box
    const k = 1 + 2 * M, bx = (x) => ((x + 1) / 2 * k - M) * 100, by = (y) => ((1 - y) / 2 * k - M) * 100;
    Object.assign(kingBtn.style, { left: bx(x0).toFixed(1) + '%', width: (bx(x1) - bx(x0)).toFixed(1) + '%', top: by(y1).toFixed(1) + '%', height: (by(y0) - by(y1)).toFixed(1) + '%' });
  }

  function draw(now) {
    const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000)); lastT = now;
    const merge = board.classList.contains('merge'), done = board.classList.contains('done');
    if (merge && !was) { t0 = now; resetScene(); }
    if (!merge && was) resetScene();
    was = merge;
    const t = !merge ? -1 : reduce ? LINES + 3000 : now - t0, s = now / 1000;
    const cpos = at(C.f, C.r), up = new THREE.Vector3(0, 1, 0);
    const charge = merge ? fade(t, ARRIVE, FUSE) : 0;
    const orbitAng = (v) => Math.PI * 2 * (0.5 * v + 2.6 * v * v * v);   // turns faster and faster

    // ---- lights: they go out after the fuse, and blast back on at the crash ----
    let amb = 1;
    if (merge && !reduce) {
      if (t >= FUSE && t < IMPACT) amb = 1 - 0.6 * fade(t, FUSE, DARK);   // dimmer, so the green carries the scene
      else if (t >= IMPACT) amb = 1 + 1.4 * Math.max(0, 1 - (t - IMPACT) / 600);
      else amb = 1 - 0.25 * charge;
    }
    LIGHTS.forEach(([l, v]) => { l.intensity = v * amb; });
    const want = merge && (reduce || t >= IMPACT) && !inColor() ? 1 : 0; mono = reduce || Math.abs(want - mono) < 0.004 ? want : mono + (want - mono) * Math.min(1, dt * 6);   // as fast as the color fades (style.css)

    if (F) listen(now, dt, !merge); const hit = F ? (now - F.dropAt) / 1000 : 99, hold = F ? F.tension * sway : 0;
    // a drop after the ult: what lies around her hops once
    if (F && F.dropAt !== dropSeen) { dropSeen = F.dropAt; if (hit < 0.5 && done && falling) for (const b of phys.bodies) { const r = () => Math.random() - 0.5; phys.toss(b, r(), 3.4 + Math.random() * 1.6, r(), r() * 9, r() * 5, r() * 9); b.p.heat = 0.8; } }

    // ---- the squares ----
    for (const row of tiles) for (const tl of row) {
      let y = 0, glow = 0, rx = 0, ry = 0, rz = 0;
      if (sway && (!merge || t < FUSE)) {
        const v = levelOf(tl) * (1 - hold * 0.75); y = sway * T * 0.42 * v ** 1.6; glow = sway * 0.5 * v ** 2.4 * ((tl.f + tl.r) % 2 ? 1 : 0.6);
        if (hold) y += hold * T * (Math.sin(now / 24 + tl.f * 2.1 + tl.r * 3.7) * 0.022 - 0.1 * Math.max(0, 1 - tl.d / 5));   // a drop is coming: everything ducks and trembles
        if (hit < 1.5) { const k = sway * Math.exp(-(((tl.rad - hit * 6.5) / 1.1) ** 2)) * (1 - hit / 1.5); y += k * T * 0.8; glow = Math.max(glow, k * 1.5); }   // and there it is: one ring, out from the middle
      }
      if (merge && !reduce) {
        if (t < FUSE) {   // charging: a sweep of light circles the middle with the orbit, and the board sinks toward it
          const sweep = Math.cos(tl.ang - orbitAng(charge) * 1.0 - Math.PI / 2);
          glow += charge * Math.max(0, sweep) ** 6 * (1.1 - tl.d * 0.12) + charge * 0.3 * Math.max(0, 1 - tl.d / 2.5);
          y += -charge * T * 0.12 * Math.max(0, 1 - tl.d / 5) + Math.sin(t / 60 + tl.d) * charge * T * 0.015;
        } else if (t < IMPACT) {   // in the dark: the orb lights the middle; then the warning
          glow = 0.25 * Math.max(0, 1 - tl.d / 2) * (1 - fade(t, FUSE, DARK) * 0.6);
          const w = fade(t, FORMED, FORMED + 250) * (0.6 + 0.3 * Math.sin(t / 38));
          if (tl.d <= 3) glow = Math.max(glow, 0.25 * w); if (tl.line) glow = Math.max(glow, 0.55 * w);
          y = -T * 0.06 * Math.max(0, 1 - tl.d / 5);
        }
        const h = t - IMPACT;
        if (h >= 0) {
          y = floorY(tl, t);
          // the whole floor lights up: a mint-and-teal checkerboard that slowly fades
          glow = Math.max(glow, 1.15 * Math.max(0, 1 - h / 1900) * ((tl.f + tl.r) % 2 ? 1 : 0.5));
          if (tl.d <= 3) {   // the area: thrown high into the air, tumbling, then slammed back down
            const u = h / 900, k = (1.1 - tl.d * 0.15) * tl.lift, b = bump(u);
            rx = b * tl.tx * k; rz = b * tl.tz * k; ry = b * tl.ty * k;
            glow = Math.max(glow, 2.6 * Math.max(0, 1 - h / 1100) * k);
          }
          for (const wv of WAVES) {   // each ring tilts and lights the floor as it rolls under it
            const u = (h - wv.at) / WAVE_MS; if (u <= 0 || u >= 1) continue;
            const R = 0.4 + wv.reach * ease(Math.min(1, u * 1.15)), k = Math.exp(-(((tl.rad - R) / 0.75) ** 2)) * (1 - u);
            rx += k * Math.sin(tl.ang) * 0.12; rz -= k * Math.cos(tl.ang) * 0.12; glow = Math.max(glow, k * 1.6);
          }
          const pu = (t - tl.pop) / 440;   // the lines: one square at a time heaves up
          if (pu > 0) { rx += bump(pu) * tl.tz * 0.35; rz += bump(pu) * tl.tx * 0.35; glow = Math.max(glow, 2.6 * Math.max(0, 1 - (t - tl.pop) / 650)); }
          if (tl.line && t > tl.pop + 650) glow = Math.max(glow, 0.14 + (F && playing ? F.low * 0.3 : 0));   // a faint green scar stays on the lines
          const ru = (t - tl.pop) / 480; tl.ring.visible = ru > 0 && ru < 1;
          if (tl.ring.visible) { const sc = T * (0.55 + ru * 1.1); tl.ring.scale.set(sc, sc, 1); tl.ring.position.set(tl.m.position.x, y + T * 0.05, tl.m.position.z); tl.ring.material.opacity = (1 - ru); }
          const cu = (t - tl.pop) / 850; tl.col.visible = cu > 0 && cu < 1;   // its puff of green smoke
          if (tl.col.visible) { const sc = T * (0.8 + 2.4 * ease(Math.min(1, cu * 1.6))); tl.col.scale.set(sc, sc, 1); tl.col.material.opacity = (1 - cu) ** 1.5 * 0.85; tl.col.position.y = T * (0.35 + 1.3 * cu) + y; tl.col.material.rotation += dt * 0.8; }
        }
      }
      if (merge && reduce && tl.line) glow = 0.12;
      tl.y = y; tl.m.position.y = -T * 0.12 + y; tl.m.rotation.set(rx, ry, rz);
      const dim = mono * 0.88 * Math.max(0, 1 - (tl.rad / 6) ** 2);
      tl.m.material.color.setScalar(1 - dim); tl.m.material.emissiveIntensity = glow * ((tl.f + tl.r) % 2 ? 0.75 : 1.6) * (1 - dim);
    }

    // ---- everything else rides the squares until the crash. from then on it's real physics ----
    const fall = merge && !reduce && t >= IMPACT;
    if (fall) {
      if (!falling) { falling = true; phys.reset(IMPACT - 10); }
      phys.run(t, throwPieces);
      if (loud > 2.5 && t > IMPACT + 500 && typeof sfx !== 'undefined' && sfx.clack) sfx.clack(Math.min(1, loud / 12)); loud = 0;   // stone on stone
    }
    for (const p of pieces) {
      if (p.hot) continue;
      if (fall) { phys.place(p.body, p.g.position, p.g.quaternion); p.heat *= Math.pow(0.12, dt); setGlow(p.g, p.heat < 0.01 ? 0 : p.heat); continue; }
      const tl = p.tile, h = t - IMPACT, sd = p.seed;
      let y = tl.y, rx = 0, ry = p.rot, rz = 0;
      if (merge && !reduce && h > 0 && tl.d <= 3) { const u = h / 1000, b = bump(u); y += b * T * 2.4 * (1.15 - tl.d * 0.15); rx += b * Math.sin(sd) * 2.6; rz += b * Math.cos(sd) * 2.6; ry += u < 1 ? u * Math.sin(sd * 3) * 9 : Math.sin(sd * 3) * 9; }
      const hitAt = tl.pop;
      if (merge && t > hitAt) {
        const u = (t - hitAt) / 520;
        y += bump(u) * T * 1.8; ry += bump(u) * Math.sin(sd * 2) * 4;
        if (p.side === 'black') {   // knocked over, away from the crash
          const fall = ease(clamp01((t - hitAt - 120) / 420)), away = Math.atan2(tl.r - C.r, tl.f - C.f);
          rx += -Math.sin(away) * fall * Math.PI / 2 * 0.97; rz += -Math.cos(away) * fall * Math.PI / 2 * 0.97;
          y += fall * T * 0.12; ry = p.rot;
        } else { rx += bump(u) * Math.sin(sd) * 0.8; rz += bump(u) * Math.cos(sd) * 0.8; }
      } else if (!merge || t < IMPACT) {
        const k = Math.min(1, Math.max(0, tl.y) / (T * 0.35)) * (merge ? 1 : 0.3); rx += Math.sin(sd) * 0.3 * k; rz += Math.cos(sd) * 0.3 * k;
        if (merge && t > ARRIVE && t < FUSE) { rx += Math.sin(t / 37 + sd) * 0.03 * charge; rz += Math.cos(t / 41 + sd) * 0.03 * charge; }   // they rattle as it charges
      }
      p.g.position.y = y; p.g.rotation.set(rx, ry, rz);
    }

    // ---- the four: glowing while lit; then launch, orbit, fuse ----
    hot.forEach((p, i) => {
      const lit = p.btn.classList.contains('on'), m = p.g, near = hover === p || focus === p;
      if (!merge) {
        m.visible = true; m.scale.setScalar(1);
        m.position.copy(p.home); m.position.y = p.tile.y + (lit ? T * (0.22 + Math.sin(s * 3 + i) * 0.05) : near ? T * 0.1 : 0);
        m.rotation.set(0, p.rot + (lit && !reduce ? s * 0.7 : 0), 0);
        setGlow(m, lit ? 0.5 + Math.sin(s * 4 + i) * 0.08 : near ? 0.3 : 0.05 + (Math.sin(s * 2.4 + i * 1.6) * 0.5 + 0.5) * 0.12);
        p.halo.material.opacity = lit ? 0.8 : near ? 0.45 : 0.18 + Math.sin(s * 2.4 + i * 1.6) * 0.08;
        return;
      }
      p.halo.material.opacity = Math.max(0, 0.8 - t / 300);
      if (reduce || t > FUSE + 260) { m.visible = false; p.ghosts.forEach((g) => { g.visible = false; }); return; }
      m.visible = true;
      const orbitPos = (v) => { const a = p.a0 + orbitAng(v), r = R0 * T * (1 - 0.88 * ease(v)); return new THREE.Vector3(cpos.x + Math.cos(a) * r, T * (H0 + 0.7 * v) + Math.sin(t / 90 + i * 1.7) * T * 0.08, cpos.z + Math.sin(a) * r); };
      let pos, sx = 1, sy = 1, rx = 0, ry = p.rot, glow;
      if (t < CROUCH) {   // crouch before the jump
        const c = ease(t / CROUCH); pos = p.home.clone().setY(T * 0.22 * (1 - c)); sy = 1 - 0.3 * c; sx = 1 + 0.12 * c; glow = 0.6 + c * 0.6;
      } else if (t < ARRIVE) {   // launch: all four at once, up and over to the orbit
        const u = (t - CROUCH) / (ARRIVE - CROUCH), e = ease(u), target = orbitPos(0);
        pos = p.home.clone().lerp(target, e); pos.y = THREE.MathUtils.lerp(0, target.y, e) + bump(u) * T * 1.6;
        sy = 1 + 0.35 * bump(u * 1.4); sx = 1 - 0.12 * bump(u * 1.4); ry += u * Math.PI * 4; rx = bump(u) * 0.5; glow = 1.2 + u;
      } else if (t < FUSE) {   // orbit, faster and faster, spiraling in
        const v = charge; pos = orbitPos(v); ry += (t - ARRIVE) / 70 * (1 + 4 * v); rx = Math.sin(t / 120 + i) * 0.3 * v;
        const sc = 1 - 0.45 * v; sx = sy = sc; glow = 2.2 + v * 4;
      } else {   // collapse into the middle
        const v = ease((t - FUSE) / 260), from = orbitPos(1);
        pos = from.lerp(new THREE.Vector3(cpos.x, T * (H0 + 0.7), cpos.z), v); sx = sy = 0.55 * (1 - v); glow = 8;
      }
      m.position.copy(pos); m.rotation.set(rx, ry, 0); m.scale.set(sx, Math.max(0.01, sy), sx);
      setGlow(m, glow);
      // the glowing tail
      p.trail.unshift(pos.clone()); if (p.trail.length > p.ghosts.length) p.trail.length = p.ghosts.length;
      p.ghosts.forEach((g, k) => {
        const q = p.trail[k]; g.visible = !!q && t > CROUCH;
        if (g.visible) { g.position.copy(q); g.position.y += T * 0.4 * sy; const f = 1 - k / p.ghosts.length; g.scale.setScalar(T * (1.5 * f + 0.3)); g.material.opacity = 0.6 * f * (t < FUSE ? 1 : 0.5); }
      });
    });

    if (merge) {
      // ---- the ghost light: the four melt into it; it beats like a heart; the queen grows inside it ----
      const oc = new THREE.Vector3(cpos.x, T * (H0 + 0.7), cpos.z);
      orb.visible = !reduce && t > FUSE - 60 && t < FORMED + 300;
      if (orb.visible) {
        const beat = t > DARK ? 1 + 0.3 * Math.max(0, Math.sin((t - DARK) / 300 * Math.PI * 2)) ** 8 : 1;
        const implode = t < FUSE + 120 ? 0.4 + ease((t - FUSE + 60) / 180) * 1.4 : 1.8 - 0.6 * fade(t, FUSE + 120, DARK);
        const k = implode * beat, gone = 1 - fade(t, FORMED, FORMED + 300);
        orb.position.copy(oc);
        orb.halo.scale.setScalar(T * 3.6 * k); orb.halo.material.opacity = 0.9 * gone;
        orb.core.scale.setScalar(T * 1.3 * k); orb.core.material.opacity = (1 - fade(t, FORM, FORMED)) * gone;
        orb.smoke.scale.setScalar(T * 6 * k); orb.smoke.material.rotation = t / 380; orb.smoke.material.opacity = 0.8 * gone;
      }
      orbLight.position.copy(oc);
      orbLight.intensity = reduce ? 0 : t > FUSE && t < IMPACT ? 40 * T * T * (1 - 0.3 * fade(t, FORM, HANG)) : t >= IMPACT ? Math.max(0, 1 - (t - IMPACT) / 900) * 60 * T * T : charge * 15 * T * T;
      if (t >= IMPACT || reduce) orbLight.position.copy(cpos).setY(T * (reduce ? 3.4 : 1.5 + 1.9 * fade(t, IMPACT, IMPACT + 900)));   // then it hangs high, so the green spreads wide and the squares under her don't burn out
      if (done || reduce) orbLight.intensity = Math.max(orbLight.intensity, (overKing ? 34 : 24) * T * T * (1 + Math.sin(s * 3) * 0.15)) * (1 - mono * 0.9);   // she lights the board green around her

      // ---- green ghost smoke spiraling into the middle ----
      const vp = vortex.geometry.attributes.position, vk = reduce ? 0 : fade(t, ARRIVE - 300, ARRIVE + 200) * (1 - fade(t, FORMED, HANG));
      vortex.material.opacity = vk * 0.8;
      if (vk > 0) vortex.userData.p.forEach((q, j) => {
        const u = ((t - ARRIVE + 300) / 1000 * q.s * (1 + 2 * charge) + q.o) % 1, r = q.r * T * (1 - u) ** 1.5, a = q.a + u * 7 + t / 300;
        vp.setXYZ(j, cpos.x + Math.cos(a) * r, T * (H0 + 0.6) + q.h * T * (1 - u), cpos.z + Math.sin(a) * r);
      });
      vp.needsUpdate = true;

      // ---- the queen: grows in the ghost light, rises, hangs, crashes ----
      let kp = null, sq = 1, kr = 0, kg = 1, ks = 1, ko = 0.92;
      if (t >= FORM || reduce) {
        if (reduce) { kp = cpos.clone(); }
        else if (t < FORMED) { const v = fade(t, FORM, FORMED); kp = oc.clone().setY(oc.y - T * 0.8); ks = ease(v) * (1 + 0.15 * bump(v)); kr = (1 - v) ** 2 * 18; kg = 3 - 1.5 * v; ko = 0.3 + 0.62 * v; }
        else if (t < HANG) { const v = ease(fade(t, FORMED, HANG)); kp = oc.clone().setY(oc.y - T * 0.8 + v * T * 3.4); kr = (t - FORMED) / 260; kg = 1.5 + v * 0.5; }
        else if (t < IMPACT) { const v = fade(t, HANG, IMPACT); kp = oc.clone().setY((oc.y + T * 2.6) * (1 - v * v * v)); kr = (HANG - FORMED) / 260; kg = 2.2; sq = 1 + 0.25 * v; }
        else { const v = (t - IMPACT) / 520; kp = cpos.clone().setY(queenY(t)); if (v < 0.16) sq = 1 - (0.16 - v) * 2.2; kr = (HANG - FORMED) / 260; kg = Math.max(0.6, 2.4 - (t - IMPACT) / 300); }
        const lift = t >= IMPACT && !reduce ? Math.max(...MID.map(([f, r]) => tiles[r - 1][f].y)) : 0;
        king.visible = true; king.position.copy(kp); king.rotation.set(0, kr, 0);
        const S = KING_SCALE * ks; king.scale.set(S / Math.sqrt(sq), S * sq, S / Math.sqrt(sq));
        if (done || reduce) kg = (overKing ? 1.5 : 1.15) + Math.sin(s * 3) * 0.2 + (F && playing ? F.low * 0.35 : 0);   // after the ult: she stays and glows bright
        king.userData.mat.emissiveIntensity = kg * (1 - mono * 0.6); king.userData.mat.opacity = ko;
        kingGlow.position.set(kp.x, T * 0.05 + lift, kp.z);
        kingGlow.material.opacity = t >= IMPACT || reduce ? (done ? 0.75 + Math.sin(s * 3) * 0.1 : 0.9) : t >= HANG ? 0.5 * fade(t, HANG, IMPACT) : 0;
        kingGlow.material.opacity *= 1 - mono * 0.8;
        kingAura.position.set(kp.x, kp.y + T * KING_SCALE * 0.55, kp.z); kingAura.scale.set(T * 3.6, T * 5, 1); kingAura.material.rotation = s * 0.4;
        kingAura.material.opacity = done || reduce ? (overKing ? 0.5 : 0.36) + Math.sin(s * 3) * 0.08 : t >= IMPACT ? 0.6 : t >= FORM ? 0.4 * (1 - fade(t, FORMED, HANG)) : 0;
        kingAura.material.opacity *= 1 - mono * 0.6;
      }
      // ---- the white squares: they pop up out of the floor around her, then settle into the board as glowing outlines ----
      slabs.forEach((sb, i) => {
        const u = reduce ? 1 : (t - BOXES - (Math.abs(sb.x) + Math.abs(sb.z) - 1) * 60) / 500;
        sb.m.visible = u > 0; if (!sb.m.visible) return;
        const e = ease(Math.min(1, u)), pop = bump(Math.min(1, u));
        sb.m.position.set(cpos.x + sb.x * T, sb.tile.y + T * 0.02 + pop * T * 0.4, cpos.z + sb.z * T);
        sb.m.rotation.set(pop * 0.5 * Math.sin(i * 2.1), 0, pop * 0.5 * Math.cos(i * 2.1));
        sb.m.material.opacity = 0.1 * e + pop * 0.5;   // very faint once it's settled
        sb.e.material.opacity = e * ((overKing ? 1 : 0.75) + 0.25 * Math.sin(s * 3 + i));
        sb.m.material.emissiveIntensity = 0.35 + pop * 0.8;
      });
      // ---- the crash: a dome of green energy and two shockwaves along the floor ----
      const dh = t - IMPACT;
      dome.visible = !reduce && dh > 0 && dh < 950;
      if (dome.visible) { const u = dh / 950, r = T * (0.8 + 6.2 * (1 - (1 - u) ** 3)); dome.position.copy(cpos).setY(0); dome.scale.set(r, r * 0.7, r); dome.material.uniforms.o.value = (1 - u) ** 1.5 * 1.3; }
      waves.forEach((v, i) => {
        const wv = WAVES[i], u = (dh - wv.at) / WAVE_MS, on = !reduce && u > 0 && u < 1;
        v.w.material.opacity = on ? (1 - u) ** 1.3 * (1 - i * 0.15) : 0; v.glow.material.opacity = on ? (1 - u) * 0.55 * (1 - i * 0.15) : 0;
        if (on) {
          const R = T * (0.4 + wv.reach * ease(Math.min(1, u * 1.15)));
          v.w.scale.set(R, R, 1); v.glow.scale.set(R * 1.08, R * 1.08, 1);
          v.w.position.copy(cpos).setY(T * (0.1 + 0.6 * wv.amp * (1 - u))); v.glow.position.copy(v.w.position);   // it rides on top of the wave it lifts
        }
      });
      telegraph.material.opacity = !reduce && t > FORMED && t < IMPACT ? fade(t, FORMED, FORMED + 250) * (0.7 + 0.3 * Math.sin(t / 32)) : 0;

      // ---- dust thrown out by the crash, and embers rising after ----
      const dp = dust.geometry.attributes.position, dsh = (t - IMPACT) / 1000;
      dust.material.opacity = !reduce && dsh > 0 && dsh < 2 ? (1 - dsh / 2) * 0.55 : 0;
      if (dust.material.opacity > 0) dustV.forEach((v, j) => dp.setXYZ(j, cpos.x + v[0] * T * dsh * (1 - dsh * 0.3) * 0.7, Math.max(0, v[1] * T * dsh * 0.5 - 1.2 * T * dsh * dsh), cpos.z + v[2] * T * dsh * (1 - dsh * 0.3) * 0.7));
      dp.needsUpdate = true;
      const ep = embers.geometry.attributes.position;
      embers.material.opacity = done ? 0.8 : t > IMPACT ? 0.5 * fade(t, IMPACT, IMPACT + 800) : 0;
      if (embers.material.opacity > 0) embers.userData.p.forEach((q, j) => {
        const u = (s * q.v * 0.25 + q.o) % 1, a = q.a + s * 0.3;
        ep.setXYZ(j, cpos.x + Math.cos(a) * q.r * T, T * (0.2 + u * 4.5), cpos.z + Math.sin(a) * q.r * T);
      });
      ep.needsUpdate = true;

      // ---- camera: creeps in while it charges, then a hard kick at the crash ----
      if (!reduce) {
        if (t >= IMPACT && t - IMPACT < 40) shake = 1.4;
        for (const wv of WAVES) { const wt = IMPACT + wv.at; if (wv.at && t >= wt && t - wt < 30) shake = Math.max(shake, wv.amp); }   // a jolt as each wave goes out
        for (let k = 0; k < 7; k++) { const pt = LINES + k * POP; if (t >= pt && t - pt < 30) shake = Math.max(shake, 0.4); }
        if (t > ARRIVE && t < FUSE) shake = Math.max(shake, 0.08 * charge);
        if (t >= FUSE && t - FUSE < 40) shake = Math.max(shake, 0.6);
      }
      if (done && !kingBtn.hidden) placeKingBtn();
    }
    let fov = FOV;
    if (merge && !reduce) {
      fov -= 5 * ease(fade(t, ARRIVE, FUSE)) * (1 - fade(t, HANG, IMPACT));
      if (t >= IMPACT) fov += 7 * Math.max(0, 1 - (t - IMPACT) / 900) ** 2;
    }
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    shake *= Math.pow(0.0015, dt);
    const base = camera.userData.base;
    camera.position.set(base.x + (Math.random() - 0.5) * shake * T * 0.7, base.y + (Math.random() - 0.5) * shake * T * 0.5, base.z + (Math.random() - 0.5) * shake * T * 0.35);
    renderer.render(scene, camera);
  }
}

if (board) {
  let begun = false;
  const go = () => { if (!begun) { begun = true; start(); } };
  // at launch: once the page is up and the first song has enough to play (or after 4 seconds), load the board in the background
  const launch = async () => {
    if (navigator.connection && navigator.connection.saveData) return;   // "data saver" is on: only load it when you get near
    for (let i = 0; i < 40 && typeof music !== 'undefined' && music.probe.first.readyState < 3; i++) await new Promise((ok) => setTimeout(ok, 100));
    await breathe(); go();
  };
  if (document.readyState === 'complete') launch(); else addEventListener('load', launch, { once: true });
  // got there first? then everything at once
  const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); hurry = true; more(); go(); } }, { rootMargin: '900px 0px' });
  io.observe(board);
}
