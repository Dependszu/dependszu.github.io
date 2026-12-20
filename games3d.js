// games: solomon's board ("alekhine's gun" in deadlock): a worn wooden chess chest with brass corners,
// cream and green marble squares, cream stone and green-black pieces. seen from above at an angle.
// light the e-pawn, f-bishop, g-knight and h-rook. each moves onto the empty king square its own way and sinks in,
// the king rises out of it, leaps up, and crashes down like "develop queen": the 7x7 area is hit at once,
// then squares explode one at a time along 8 lines. the line that reaches the black king knocks him over: checkmate.
// after that the king stays, glowing. clicking him is handled in tape.js (KING_URL).
// tape.js runs the rules and sounds; this file only draws. if 3D can't run, the flat chrome pieces stay.
import * as THREE from './lib/three/three.module.js';
import { GLTFLoader } from './lib/three/GLTFLoader.js';

const board = document.getElementById('board');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAMES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
// the same timeline as tape.js (ms after the merge starts)
const HOP = 320, HOP_LEN = 380, SINK = 220, GATHER = 1340, RISEN = 1900, LEAPT = 2500, DROP = 2700, IMPACT = 2850, LINES = 3550, POP = 110;
const KING_SCALE = 2.1, GLOW = 0xffe6a8;

const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const bump = (u) => (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0);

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
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(0.35, 'rgba(255,225,160,.45)'); r.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});

function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'gm-3d'; cv.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x2a1d12, 0.75));
  const key = new THREE.DirectionalLight(0xfff0da, 2.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const back = new THREE.DirectionalLight(0xcfe0ff, 1.4); scene.add(back);
  const flashLight = new THREE.PointLight(GLOW, 0, 0, 1.6); scene.add(flashLight);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

  const buttons = Object.fromEntries([...board.querySelectorAll('.piece')].map((b) => [b.dataset.p, b]));
  const kingBtn = document.getElementById('king-btn');
  const loader = new GLTFLoader(), tpl = { white: {}, black: {} };
  const jobs = [];
  for (const side of ['white', 'black']) for (const n of NAMES) jobs.push(new Promise((ok, no) => loader.load(`models/${side === 'black' ? 'black/' : ''}${n}.glb?v=1`, (g) => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    m.position.set(-c.x, -box.min.y, -c.z);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const grp = new THREE.Group(); grp.add(m); grp.userData = { foot: Math.max(s.x, s.z), h: s.y };
    tpl[side][n] = grp; ok();
  }, undefined, no)));
  Promise.all(jobs).then(build, () => {});

  let T = 1, O = 5, tiles = [], pieces = [], hot = [], king, kingGlow, kingAura, pillar, telegraph, bKing, shake = 0;
  const at = (f, r, y = 0) => new THREE.Vector3((f - 3.5) * T, y, (4.5 - r) * T);   // file a=0..h=7, rank 1..8
  const C = { f: 4, r: 4 }, E1 = { f: 4, r: 1 };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function glowable(mat) { mat.emissive = new THREE.Color(GLOW); mat.emissiveMap = null; mat.emissiveIntensity = 0; }
  function addPiece(side, name, f, r, hotName) {
    const g = tpl[side][name].clone(true);
    g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); glowable(o.material); } });
    g.position.copy(at(f, r)); const rot = side === 'black' ? Math.PI : 0; g.rotation.y = rot;
    const p = { g, side, name, f, r, tile: tiles[r - 1][f], home: g.position.clone(), rot, hot: hotName || null };
    scene.add(g); pieces.push(p); return p;
  }
  function setGlow(obj, v) { obj.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = v; }); }

  function build() {
    T = Math.max(...NAMES.map((n) => tpl.white[n].userData.foot)) / 0.72;
    O = 5.1 * T;
    // squares: each its own block so it can jump. cream and green marble, every square turned a different way
    const light = marble('#e4d8bf', '#8a7b63', '#5b4f3c'), dark = marble('#23362f', '#9fbcae', '#0d1613');
    const geo = new THREE.BoxGeometry(T * 0.985, T * 0.24, T * 0.985);
    for (let r = 1; r <= 8; r++) { tiles[r - 1] = []; for (let f = 0; f < 8; f++) {
      const isLight = (f + r) % 2 === 1, map = (isLight ? light : dark).clone();
      map.needsUpdate = true; map.repeat.set(0.5, 0.5); map.offset.set(Math.random() * 0.5, Math.random() * 0.5); map.rotation = Math.floor(Math.random() * 4) * Math.PI / 2;
      const mat = new THREE.MeshStandardMaterial({ map, roughness: isLight ? 0.38 : 0.3, metalness: 0.02, emissive: new THREE.Color(GLOW), emissiveIntensity: 0 });
      const m = new THREE.Mesh(geo, mat); m.position.copy(at(f, r, -T * 0.12)); m.receiveShadow = true; scene.add(m);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.copy(at(f, r, T * 0.02)); ring.visible = false; scene.add(ring);
      tiles[r - 1][f] = { m, ring, f, r, d: Math.max(Math.abs(f - C.f), Math.abs(r - C.r)), y: 0, pop: Infinity };
    } }
    // the lines the ult fires along: every square on the 8 lines from the center, timed one after another
    for (const [df, dr] of DIRS) for (let k = 1; k < 8; k++) {
      const f = C.f + df * k, r = C.r + dr * k; if (f < 0 || f > 7 || r < 1 || r > 8) break;
      const tl = tiles[r - 1][f]; tl.pop = Math.min(tl.pop, LINES + (k - 1) * POP); tl.line = true;
    }

    // the chest: worn wood, brass corners, a drawer on the front and side
    const woodTex = wood(), woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xa89a8c, roughness: 0.85, metalness: 0.05 });
    const darkWood = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x5e554c, roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb48a4e, roughness: 0.32, metalness: 0.9, side: THREE.DoubleSide });
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const I = 4.14 * T, top = 0.3 * T, low = -1.45 * T, rimH = top - low, rimY = (top + low) / 2, rw = O - I;
    box(8.3 * T, 1.3 * T, 8.3 * T, darkWood, 0, -0.9 * T, 0);                                   // under the squares
    box(2 * O, rimH, rw, woodMat, 0, rimY, I + rw / 2); box(2 * O, rimH, rw, woodMat, 0, rimY, -I - rw / 2);
    box(rw, rimH, 2 * I, woodMat, I + rw / 2, rimY, 0); box(rw, rimH, 2 * I, woodMat, -I - rw / 2, rimY, 0);
    box(2 * O + 0.5 * T, 0.38 * T, 2 * O + 0.5 * T, darkWood, 0, low - 0.19 * T, 0);           // the foot
    for (const [x, z, ry] of [[0, O, 0], [O, 0, Math.PI / 2]]) {                                 // drawers with brass pulls
      const d = box(3.6 * T, 0.62 * T, 0.08 * T, darkWood, x + Math.sin(ry) * 0.04 * T, -0.78 * T, z + Math.cos(ry) * 0.04 * T); d.rotation.y = ry;
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.11 * T, 12, 8), brass); k.position.set(x + Math.sin(ry) * 0.14 * T, -0.78 * T, z + Math.cos(ry) * 0.14 * T); scene.add(k);
    }
    // brass corner caps (a flat triangle on top and at the foot) and brass along each standing corner
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.25 * T, 0), new THREE.Vector2(0, 1.25 * T)]);
    const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.07 * T, bevelEnabled: true, bevelSize: 0.02 * T, bevelThickness: 0.02 * T, bevelSegments: 1 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(triGeo, brass); m.rotation.x = -Math.PI / 2; m.scale.set(-sx, sz, 1); m.position.set(sx * O, top, sz * O); m.castShadow = true; scene.add(m);
      box(0.3 * T, rimH + 0.4 * T, 0.3 * T, brass, sx * (O - 0.1 * T), rimY - 0.2 * T, sz * (O - 0.1 * T));
      const b = new THREE.Mesh(triGeo, brass); b.rotation.x = -Math.PI / 2; b.scale.set(-sx * 0.7, sz * 0.7, 1); b.position.set(sx * (O + 0.25 * T), low + 0.01 * T, sz * (O + 0.25 * T)); scene.add(b);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(O * 6, O * 6), new THREE.ShadowMaterial({ opacity: 0.55 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = low - 0.38 * T; ground.receiveShadow = true; scene.add(ground);

    // the pieces: everything in its starting place, except the white king (he's what the four become)
    const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let f = 0; f < 8; f++) { const p = addPiece('black', BACK[f], f, 8); if (BACK[f] === 'king') bKing = p; addPiece('black', 'pawn', f, 7); }
    for (let f = 0; f < 8; f++) {
      if (f !== 4) addPiece('white', BACK[f], f, 1, f === 5 ? 'bishop' : f === 6 ? 'knight' : f === 7 ? 'rook' : null);
      addPiece('white', 'pawn', f, 2, f === 4 ? 'pawn' : null);
    }
    const order = ['pawn', 'bishop', 'knight', 'rook'];   // the order they walk onto e1
    hot = order.map((n) => pieces.find((p) => p.hot === n));
    hot.forEach((p) => {
      p.btn = buttons[p.hot];
      p.halo = new THREE.Mesh(new THREE.PlaneGeometry(T * 1.6, T * 1.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      p.halo.rotation.x = -Math.PI / 2; p.halo.position.copy(p.home).setY(0.03 * T); scene.add(p.halo);
    });

    king = tpl.white.king.clone(true); king.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); glowable(o.material); } });
    king.visible = false; scene.add(king);
    kingGlow = new THREE.Mesh(new THREE.PlaneGeometry(T * 3, T * 3), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    kingGlow.rotation.x = -Math.PI / 2; scene.add(kingGlow);
    kingAura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    scene.add(kingAura);   // the bright light around him once he's standing
    pillar = new THREE.Mesh(new THREE.CylinderGeometry(T * 0.42, T * 0.5, T * 5, 24, 1, true), new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    pillar.position.copy(at(E1.f, E1.r, T * 2.5)); scene.add(pillar);
    // the warning before the crash: the 7x7 square it will hit
    telegraph = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, side: THREE.DoubleSide }));
    telegraph.rotation.x = -Math.PI / 2; const ts = 3.5 * T * Math.SQRT2; telegraph.scale.set(ts, ts, 1); telegraph.position.copy(at(C.f, C.r, T * 0.04)); scene.add(telegraph);

    // light and camera: a three-quarter view from above, the way the chest is shown in deadlock
    const span = 2 * O;
    key.position.set(span * 0.45, span * 1.3, span * 0.7); key.target.position.set(0, 0, 0);
    Object.assign(key.shadow.camera, { left: -span * 0.8, right: span * 0.8, top: span * 0.8, bottom: -span * 0.8, near: 0.1, far: span * 4 }); key.shadow.camera.updateProjectionMatrix();
    back.position.set(-span * 0.7, span * 0.6, -span * 0.9);
    const yaw = -0.42, dist = span * 1.2;
    camera.position.set(Math.sin(yaw) * dist, span * 1.62, Math.cos(yaw) * dist); camera.lookAt(0, -0.55 * T, 0.15 * T);
    camera.userData.base = camera.position.clone();

    board.prepend(cv); board.classList.add('three'); fit();
    requestAnimationFrame(frame);
  }

  function fit() {
    const r = board.getBoundingClientRect(); if (!r.width) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  addEventListener('resize', fit);

  // pointing at and clicking things on the board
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
  const kingHit = () => board.classList.contains('done') && (ray.intersectObject(king, true).length > 0 || ray.intersectObject(tiles[C.r - 1][C.f].m).length > 0);
  cv.addEventListener('pointermove', (e) => {
    aim(e); hover = pick(); overKing = kingHit();
    cv.style.cursor = (hover && !hover.btn.classList.contains('on')) || overKing ? 'pointer' : '';
  });
  cv.addEventListener('pointerleave', () => { hover = null; overKing = false; });
  cv.addEventListener('click', (e) => { aim(e); if (kingHit()) { kingBtn.click(); return; } const p = pick(); if (p) p.btn.click(); });
  board.addEventListener('focusin', (e) => { focus = hot.find((p) => p.btn === e.target) || null; if (e.target === kingBtn) overKing = true; });
  board.addEventListener('focusout', () => { focus = null; overKing = false; });
  // phones have no hover: a tap on the board brings the color in, a tap anywhere else takes it away
  if (matchMedia('(hover: none)').matches) {
    addEventListener('pointerdown', (e) => { board.classList.toggle('color', board.contains(e.target)); }, { passive: true });
  }

  let seen = false, t0 = 0, was = false;
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(board);

  function resetScene() {
    for (const p of pieces) { p.g.visible = true; p.g.position.copy(p.home); p.g.rotation.set(0, p.rot, 0); p.g.scale.setScalar(1); setGlow(p.g, 0); }
    king.visible = false; kingGlow.material.opacity = 0; kingAura.material.opacity = 0; pillar.material.opacity = 0; telegraph.material.opacity = 0; flashLight.intensity = 0;
    for (const row of tiles) for (const tl of row) { tl.m.position.y = -T * 0.12; tl.m.material.emissiveIntensity = 0; tl.ring.visible = false; }
  }

  // the king's button sits over the 3D king, so keyboards and screen readers can reach him too
  const kb = new THREE.Box3(), v3 = new THREE.Vector3();
  function placeKingBtn() {
    kb.setFromObject(king); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v3.set(i & 1 ? kb.max.x : kb.min.x, i & 2 ? kb.max.y : kb.min.y, i & 4 ? kb.max.z : kb.min.z).project(camera);
      x0 = Math.min(x0, v3.x); x1 = Math.max(x1, v3.x); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y);
    }
    Object.assign(kingBtn.style, { left: ((x0 + 1) / 2 * 100).toFixed(1) + '%', width: ((x1 - x0) / 2 * 100).toFixed(1) + '%', top: ((1 - y1) / 2 * 100).toFixed(1) + '%', height: ((y1 - y0) / 2 * 100).toFixed(1) + '%' });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!seen || document.hidden) return;
    const merge = board.classList.contains('merge'), done = board.classList.contains('done');
    if (merge && !was) { t0 = now; resetScene(); }
    if (!merge && was) resetScene();
    was = merge;
    const t = !merge ? -1 : reduce ? LINES + 2000 : now - t0, s = now / 1000;
    const cpos = at(C.f, C.r), e1 = at(E1.f, E1.r);

    // ---- the squares ----
    const landed = merge ? hot.filter((_, i) => t > i * HOP + HOP_LEN).length : 0;
    for (const row of tiles) for (const tl of row) {
      let y = 0, glow = 0;
      if (merge && !reduce) {
        if (tl.f === E1.f && tl.r === E1.r && t < RISEN + 300) glow = landed / 4 * 0.9 + (t > GATHER ? 0.6 * bump((t - GATHER) / 900) : 0);
        if (t > LEAPT - 60 && t < IMPACT) {   // the warning: the hit area and the 8 lines light up faintly
          const w = clamp01((t - LEAPT + 60) / 300) * (0.55 + 0.25 * Math.sin(t / 45));
          if (tl.d <= 3) glow = 0.22 * w; if (tl.line) glow = 0.45 * w;
        }
        const h = t - IMPACT;
        if (h >= 0) {
          if (tl.d <= 3) { y += bump(h / 360) * T * (0.62 - tl.d * 0.08); glow = Math.max(glow, 1.3 * Math.max(0, 1 - h / 650)); }   // the whole area at once
          else { const u = (h - (tl.d - 3) * 70) / 280; y += bump(u) * T * 0.14; glow = Math.max(glow, bump(u) * 0.25); }
          const pu = (t - tl.pop) / 320;   // the lines: one square at a time
          if (pu > 0) { y += bump(pu) * T * 0.7; glow = Math.max(glow, 1.6 * Math.max(0, 1 - (t - tl.pop) / 520)); }
          const ru = (t - tl.pop) / 420; tl.ring.visible = ru > 0 && ru < 1;
          if (tl.ring.visible) { const sc = T * (0.5 + ru * 0.75); tl.ring.scale.set(sc, sc, 1); tl.ring.position.y = y + T * 0.03; tl.ring.material.opacity = (1 - ru) * 0.95; }
        }
      }
      tl.y = y; tl.m.position.y = -T * 0.12 + y; tl.m.material.emissiveIntensity = glow * ((tl.f + tl.r) % 2 ? 0.75 : 1.6);
    }

    // ---- everything that isn't moving on its own rides the squares ----
    for (const p of pieces) {
      if (p.hot) continue;
      const tl = p.tile, h = t - tl.pop, k = Math.min(1, tl.y / (T * 0.35)), seed = p.f * 7 + p.r * 3;
      p.g.position.y = tl.y * (h > 0 && h < 320 ? 1.5 : 1);
      if (p === bKing && merge && t > tl.pop) {   // checkmate: the line reaches the black king and knocks him over, away from the hit
        const fall = ease(clamp01((t - tl.pop - 60) / 450));
        p.g.rotation.set(-fall * Math.PI / 2 * 0.98, p.rot, 0); p.g.position.y = tl.y + fall * T * 0.12;
        continue;
      }
      p.g.rotation.set(Math.sin(seed) * 0.32 * k, p.rot + Math.sin(seed * 2) * 0.3 * k, Math.cos(seed) * 0.32 * k);
    }

    // ---- the four: glowing while lit, then each walks onto e1 its own way and sinks in ----
    hot.forEach((p, i) => {
      const lit = p.btn.classList.contains('on'), m = p.g, near = hover === p || focus === p;
      if (!merge) {
        m.visible = true; m.scale.setScalar(1);
        m.position.copy(p.home); m.position.y = lit ? T * (0.22 + Math.sin(s * 3 + i) * 0.05) : near ? T * 0.1 : 0;
        m.rotation.set(0, p.rot + (lit && !reduce ? s * 0.7 : 0), 0);
        setGlow(m, lit ? 0.5 + Math.sin(s * 4 + i) * 0.08 : near ? 0.3 : 0.05 + (Math.sin(s * 2.4 + i * 1.6) * 0.5 + 0.5) * 0.12);
        p.halo.material.opacity = lit ? 0.8 : near ? 0.45 : 0.18 + Math.sin(s * 2.4 + i * 1.6) * 0.08;
        return;
      }
      p.halo.material.opacity = Math.max(0, 0.8 - t / 400);
      const u = (t - i * HOP) / HOP_LEN, sink = (t - i * HOP - HOP_LEN) / SINK;
      if (sink >= 1 || reduce) { m.visible = false; return; }
      m.visible = true;
      const a = ease(clamp01(u));
      const pos = p.home.clone().lerp(e1, p.hot === 'knight' ? clamp01(u) : a);
      let rx = 0, ry = p.rot, rz = 0;
      if (p.hot === 'rook') { pos.y = 0; rz = Math.sin(clamp01(u) * Math.PI) * 0.12; }                                          // rook: slides along the rank
      else if (p.hot === 'knight') { pos.y = bump(u) * T * 2.3; ry += clamp01(u) * Math.PI * 2; pos.z -= bump(u) * T * 0.8; }    // knight: a high, bent jump
      else { pos.y = bump(u) * T * 1.05; rx = Math.sin(clamp01(u) * Math.PI * 2) * 0.15; }                                         // pawn and bishop: a hop
      if (u < 0) pos.y = T * (0.22 + Math.sin(s * 3 + i) * 0.05);
      let sy = 1;
      if (sink > 0) { sy = 1 - ease(sink); pos.y = -sink * T * 0.25; }
      m.position.copy(pos); m.rotation.set(rx, ry, rz); m.scale.set(1, Math.max(0.01, sy), 1);
      setGlow(m, 0.6 + clamp01(u) * 0.8 + (sink > 0 ? 1.5 : 0));
    });

    // ---- the king: rises out of e1, leaps, hangs, and crashes down ----
    if (merge) {
      let kp = null, sq = 1, kr = 0, kg = 0.9;
      pillar.material.opacity = t > GATHER - 200 && t < LEAPT ? 0.5 * bump((t - GATHER + 200) / (LEAPT - GATHER + 200)) : 0;
      if (t >= GATHER) {
        if (t < RISEN) { const v = ease((t - GATHER) / (RISEN - GATHER)); kp = e1.clone().setY(-(1 - v) * KING_SCALE * T * 1.1); kr = v * Math.PI * 2; kg = 1.4; }
        else if (t < LEAPT) { const v = (t - RISEN) / (LEAPT - RISEN), e = ease(v); kp = e1.clone().lerp(cpos, e); kp.y = e * T * 4.6 + bump(v) * T * 1.4; kr = Math.PI * 2 + e * Math.PI; kg = 1.2; }
        else if (t < DROP) { kp = cpos.clone().setY(T * 4.6 + Math.sin((t - LEAPT) / 70) * T * 0.06); kr = Math.PI * 3 + (t - LEAPT) / 300; kg = 1.2 + (t - LEAPT) / (DROP - LEAPT); }
        else if (t < IMPACT) { const v = (t - DROP) / (IMPACT - DROP); kp = cpos.clone().setY(T * 4.6 * (1 - v * v * v)); kr = Math.PI * 3 + 0.66; kg = 2.2; }
        else { const v = (t - IMPACT) / 460; kp = cpos.clone().setY(v < 1 ? Math.abs(Math.sin(v * Math.PI)) * T * 0.3 * (1 - v) : 0); if (v < 0.14) sq = 1 - (0.14 - v) * 1.8; kr = Math.PI * 3 + 0.66; kg = Math.max(0.5, 2.2 - (t - IMPACT) / 400); }
        if (reduce) { kp = cpos.clone(); sq = 1; kg = 0.9; }
        const lift = t >= IMPACT ? tiles[C.r - 1][C.f].y : 0;
        kp.y += lift;
        king.visible = true; king.position.copy(kp); king.rotation.set(0, kr, 0);
        king.scale.set(KING_SCALE / Math.sqrt(sq), KING_SCALE * sq, KING_SCALE / Math.sqrt(sq));
        if (done) kg = (overKing ? 2.1 : 1.6) + Math.sin(s * 3) * 0.3;   // after the ult: he stays and glows bright
        setGlow(king, kg);
        kingGlow.position.set(kp.x, T * 0.05 + lift, kp.z);
        kingGlow.material.opacity = t >= IMPACT ? (done ? 0.95 + Math.sin(s * 3) * 0.05 : 0.9) : t >= DROP ? 0.4 : 0;
        kingAura.position.set(kp.x, kp.y + T * 1.1 * KING_SCALE * 0.5, kp.z); kingAura.scale.set(T * 3.2, T * 4.6, 1);
        kingAura.material.opacity = done ? (overKing ? 0.75 : 0.55) + Math.sin(s * 3) * 0.12 : t >= IMPACT ? 0.5 : 0;
      }
      telegraph.material.opacity = t > LEAPT - 60 && t < IMPACT ? clamp01((t - LEAPT + 60) / 250) * (0.65 + 0.3 * Math.sin(t / 40)) : 0;
      flashLight.position.copy(cpos).setY(T * 1.5);
      flashLight.intensity = t >= IMPACT ? Math.max(0, 1 - (t - IMPACT) / 700) * 60 * T * T : 0;
      if (!reduce) {
        if (t >= IMPACT && t - IMPACT < 40) shake = 1;
        for (let k = 0; k < 7; k++) { const pt = LINES + k * POP; if (t >= pt && t - pt < 30) shake = Math.max(shake, 0.28); }
        for (let i = 0; i < 4; i++) { const lt = i * HOP + HOP_LEN; if (t >= lt && t - lt < 30) shake = Math.max(shake, 0.12); }
      }
      if (done && !kingBtn.hidden) placeKingBtn();
    }
    shake *= 0.88;
    const base = camera.userData.base;
    camera.position.set(base.x + (Math.random() - 0.5) * shake * T * 0.6, base.y + (Math.random() - 0.5) * shake * T * 0.45, base.z + (Math.random() - 0.5) * shake * T * 0.3);
    renderer.render(scene, camera);
  }
}

if (board) {
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '900px 0px' });
  io.observe(board);
}
