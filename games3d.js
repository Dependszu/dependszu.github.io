// games: solomon's board in 3D, seen from above. all the pieces stand in their places, the white king's square is empty.
// four of them glow: light the pawn, knight, bishop and rook. they rise, spiral into one light, and the king slams down
// in the middle like solomon's ultimate: a square shockwave rolls out and the whole board jumps.
// tape.js still runs the rules (which pieces are lit, the timing, sounds, text). this file only draws.
// if 3D can't run, the flat chrome pieces stay.
import * as THREE from './lib/three/three.module.js';
import { GLTFLoader } from './lib/three/GLTFLoader.js';

const board = document.getElementById('board');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAMES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
// the timeline after the 4th piece (ms from when the board gets .merge). tape.js adds .crowned at IMPACT.
const RISE = 500, MEET = 1100, ORB = 1320, IMPACT = 1500;

function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.className = 'gm-3d'; cv.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x111111, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

  const buttons = Object.fromEntries([...board.querySelectorAll('.piece')].map((b) => [b.dataset.p, b]));
  const loader = new GLTFLoader(), tpl = {};
  Promise.all(NAMES.map((n) => new Promise((ok, no) => loader.load(`models/${n}.glb?v=1`, (g) => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    m.position.set(-c.x, -box.min.y, -c.z);
    const grp = new THREE.Group(); grp.add(m); grp.userData.foot = Math.max(s.x, s.z);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    tpl[n] = grp; ok();
  }, undefined, no)))).then(build, () => {});

  // a soft round light, drawn once, used under lit pieces and around the orb
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();

  let T = 1, tiles = [], pieces = [], hot = [], king, orb, orbGlow, rings = [], shake = 0;
  const at = (file, rank) => new THREE.Vector3((file - 3.5) * T, 0, (4.5 - rank) * T);   // file a=0..h=7, rank 1..8
  const CENTER = { f: 4, r: 4 };   // e4: where the king lands

  function piece(name, file, rank, black, clickable) {
    const g = tpl[name].clone(true);
    g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (black) o.material.color.setHex(0x2c2c2c); if (clickable) { o.material.emissiveMap = null; o.material.emissive.setHex(0xffffff); o.material.emissiveIntensity = 0; } } });
    g.position.copy(at(file, rank)); if (black) g.rotation.y = Math.PI;
    const p = { g, name, file, rank, tile: tiles[rank - 1][file], home: g.position.clone(), rot: g.rotation.y, hot: !!clickable };
    scene.add(g); pieces.push(p); return p;
  }

  function build() {
    const foot = Math.max(...NAMES.map((n) => tpl[n].userData.foot)); T = foot / 0.74;
    // the board: 64 squares that can each jump, on a dark frame
    const geo = new THREE.BoxGeometry(T * 0.985, T * 0.22, T * 0.985);
    for (let r = 1; r <= 8; r++) { tiles[r - 1] = []; for (let f = 0; f < 8; f++) {
      const light = (f + r) % 2 === 1;
      const mat = new THREE.MeshStandardMaterial({ color: light ? 0x8e8e8e : 0x141414, roughness: light ? 0.55 : 0.35, metalness: light ? 0.05 : 0.4, emissive: 0xffffff, emissiveIntensity: 0 });
      const m = new THREE.Mesh(geo, mat); m.position.copy(at(f, r)); m.position.y = -T * 0.11; m.receiveShadow = true; scene.add(m);
      tiles[r - 1][f] = { m, f, r, d: Math.max(Math.abs(f - CENTER.f), Math.abs(r - CENTER.r)), y: 0 };
    } }
    const rim3 = new THREE.Mesh(new THREE.BoxGeometry(T * 8.7, T * 0.3, T * 8.7), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.5, metalness: 0.5 }));
    rim3.position.set(0, -T * 0.29, 0); rim3.receiveShadow = true; scene.add(rim3);

    const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let f = 0; f < 8; f++) { piece(BACK[f], f, 8, true); piece('pawn', f, 7, true); }
    for (let f = 0; f < 8; f++) {
      if (f !== 4) piece(BACK[f], f, 1, false, (f === 5 && 'bishop') || (f === 6 && 'knight') || (f === 7 && 'rook'));
      piece('pawn', f, 2, false, f === 4);
    }
    // the four that glow, tied to their buttons in the page
    for (const p of pieces) if (p.hot) {
      p.btn = buttons[p.name]; p.halo = new THREE.Mesh(new THREE.PlaneGeometry(T * 1.5, T * 1.5), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      p.halo.rotation.x = -Math.PI / 2; p.halo.position.copy(p.home).setY(0.01); scene.add(p.halo); hot.push(p);
    }
    king = tpl.king.clone(true); king.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissiveMap = null; o.material.emissive.setHex(0xffffff); o.material.emissiveIntensity = 0; } });
    king.visible = false; scene.add(king);
    orb = new THREE.Mesh(new THREE.SphereGeometry(T * 0.16, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    orbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    orb.visible = orbGlow.visible = false; scene.add(orb, orbGlow);
    // square shockwave rings (a ring with 4 sides is a square, turned 45°)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring); rings.push(ring);
    }

    const span = T * 8.7;
    key.position.set(span * 0.35, span * 1.1, span * 0.55); key.target.position.set(0, 0, 0);
    Object.assign(key.shadow.camera, { left: -span * 0.7, right: span * 0.7, top: span * 0.7, bottom: -span * 0.7, near: 0.1, far: span * 3 }); key.shadow.camera.updateProjectionMatrix();
    rim.position.set(-span * 0.6, span * 0.5, -span * 0.8);
    camera.position.set(0, span * 1.62, span * 0.98); camera.lookAt(0, -T * 0.15, T * 0.3);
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

  // pointing at and clicking the 3D pieces
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let hover = null, focus = null;
  function pick(e) {
    const r = cv.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    let best = null, bd = Infinity;
    for (const p of hot) { const h = ray.intersectObject(p.g, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = p; } }
    if (!best) {   // forgiving on phones: a tap on the piece's square counts too
      const hit = ray.intersectObjects(hot.map((p) => p.tile.m))[0]; if (hit) best = hot.find((p) => p.tile.m === hit.object);
    }
    return best;
  }
  cv.addEventListener('pointermove', (e) => { hover = pick(e); cv.style.cursor = hover && !hover.btn.classList.contains('on') ? 'pointer' : ''; });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('click', (e) => { const p = pick(e); if (p) p.btn.click(); });
  board.addEventListener('focusin', (e) => { focus = hot.find((p) => p.btn === e.target) || null; });
  board.addEventListener('focusout', () => { focus = null; });

  let seen = false, mergeT0 = 0, wasMerge = false;
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(board);
  const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  const kingSpot = () => at(CENTER.f, CENTER.r);

  function resetScene() {
    for (const p of pieces) { p.g.visible = true; p.g.position.copy(p.home); p.g.rotation.set(0, p.rot, 0); p.g.scale.setScalar(1); }
    king.visible = orb.visible = orbGlow.visible = false; rings.forEach((r) => { r.visible = false; });
    for (const row of tiles) for (const t of row) { t.m.position.y = -T * 0.11; t.m.material.emissiveIntensity = 0; }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!seen || document.hidden) return;
    const merge = board.classList.contains('merge');
    if (merge && !wasMerge) mergeT0 = now;
    if (!merge && wasMerge) resetScene();
    wasMerge = merge;
    const t = merge ? now - mergeT0 : -1, s = now / 1000;

    // the board jumps: a square wave from e4, one ring of squares at a time
    const sinceHit = t - IMPACT;
    for (const row of tiles) for (const tl of row) {
      let y = 0, glow = 0;
      if (merge && sinceHit >= 0 && !reduce) {
        const u = (sinceHit - tl.d * 85) / 300;
        if (u > 0 && u < 1) { const a = T * (0.55 * Math.pow(0.8, tl.d) + 0.12); y = Math.sin(u * Math.PI) * a; glow = Math.sin(u * Math.PI) * 0.9; }
        const u2 = (sinceHit - 380 - tl.d * 85) / 240;   // a smaller second bounce
        if (u2 > 0 && u2 < 1) y += Math.sin(u2 * Math.PI) * T * 0.12 * Math.pow(0.8, tl.d);
      } else if (merge && t > MEET && t < IMPACT) {   // the middle charges up before the hit
        glow = Math.max(0, 1 - tl.d / 3) * ((t - MEET) / (IMPACT - MEET)) * 0.5;
      }
      tl.y = y; tl.m.position.y = -T * 0.11 + y; tl.m.material.emissiveIntensity = glow * (((tl.f + tl.r) % 2) ? 0.6 : 1.4);
    }

    for (const p of pieces) {
      if (p.btn) continue;
      p.g.position.y = p.tile.y;
      // everything else on the board rattles as the wave passes under it
      const k = Math.min(1, p.tile.y / (T * 0.3)), seed = p.file * 7 + p.rank * 3;
      p.g.rotation.set(Math.sin(seed) * 0.35 * k, p.rot + Math.sin(seed * 2) * 0.25 * k, Math.cos(seed) * 0.35 * k);
    }

    const center = kingSpot(), H = T * 3.2;
    hot.forEach((p, i) => {
      const lit = p.btn.classList.contains('on'), m = p.g;
      let pos = p.home.clone(), sc = 1, emi = lit ? 0.55 + Math.sin(s * 4 + i) * 0.1 : 0.06 + (Math.sin(s * 2.4 + i * 1.6) * 0.5 + 0.5) * 0.12;
      if (!merge) {
        if (lit) pos.y = T * (0.28 + Math.sin(s * 3 + i) * 0.06); else if (hover === p || focus === p) { pos.y = T * 0.12; emi = 0.3; }
        m.rotation.set(0, p.rot + (lit && !reduce ? s * 0.8 : 0), 0);
        p.halo.material.opacity = lit ? 0.75 : (hover === p || focus === p ? 0.4 : 0.15 + Math.sin(s * 2.4 + i * 1.6) * 0.08);
      } else if (t < ORB) {
        p.halo.material.opacity = Math.max(0, 0.75 - t / 600);
        const a = ease(t / RISE), b = ease((t - RISE) / (MEET - RISE));
        const lift = p.home.clone().setY(T * 0.3 + a * (H - T * 0.3));
        // spiral in: the angle turns as the four close on the middle
        const off = lift.clone().sub(center).setY(0), ang = b * Math.PI * 1.5, r = 1 - b;
        off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).multiplyScalar(r);
        pos = center.clone().add(off).setY(lift.y);
        m.rotation.set(0, p.rot + t / 90, 0); sc = 1 - b * 0.75; emi = 0.6 + b * 2;
        m.visible = t < MEET + 60;
      } else m.visible = false;
      m.position.copy(pos); m.scale.setScalar(sc);
      m.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = emi; });
    });

    // the light the four become, then the king slamming down out of it
    if (merge) {
      const inOrb = t > MEET && t < IMPACT;
      orb.visible = orbGlow.visible = inOrb || (t >= IMPACT && t < IMPACT + 260);
      const pulse = inOrb ? 1 + Math.sin(t / 40) * 0.15 + (t - MEET) / (IMPACT - MEET) * 0.8 : Math.max(0, 1 - (t - IMPACT) / 260) * 3;
      orb.position.copy(center).setY(t < ORB ? H : H * (1 - ease((t - ORB) / (IMPACT - ORB))) + T * 0.5); orb.scale.setScalar(pulse);
      orbGlow.position.copy(orb.position); orbGlow.scale.setScalar(T * 2.6 * pulse);
      king.visible = t >= ORB;
      if (king.visible) {
        const d = Math.min(1, (t - ORB) / (IMPACT - ORB)), fall = d * d * d;   // falls faster and faster
        let y = H * (1 - fall) + center.y;
        let sq = 1;
        if (t >= IMPACT) { const u = (t - IMPACT) / 420; y = u < 1 ? Math.abs(Math.sin(u * Math.PI)) * T * 0.35 * (1 - u) : 0; sq = u < 0.12 ? 1 - (0.12 - u) * 1.6 : 1; }
        king.position.set(center.x, y + tiles[CENTER.r - 1][CENTER.f].y, center.z);
        king.scale.set(1.7 / Math.sqrt(sq), 1.7 * sq, 1.7 / Math.sqrt(sq));
        king.rotation.y = t < IMPACT ? (1 - d) * 6 : Math.sin(s * 0.6) * 0.3;
        const ke = t < IMPACT ? 1.2 : Math.max(0.18, 1.2 - (t - IMPACT) / 600);
        king.traverse((o) => { if (o.isMesh) o.material.emissiveIntensity = ke; });
      }
      if (t >= IMPACT && !reduce) {
        rings.forEach((ring, i) => {
          const u = (sinceHit - i * 140) / 900; ring.visible = u > 0 && u < 1;
          if (ring.visible) { const sz = T * (0.6 + u * 6.5); ring.scale.set(sz, sz, 1); ring.position.copy(center).setY(T * 0.05); ring.material.opacity = (1 - u) * 0.9; }
        });
        if (sinceHit < 30) shake = 1;
      }
    }
    // camera shake on the hit
    shake *= 0.9;
    const base = camera.userData.base;
    camera.position.set(base.x + (Math.random() - 0.5) * shake * T * 0.5, base.y + (Math.random() - 0.5) * shake * T * 0.35, base.z);
    renderer.render(scene, camera);
  }
}

if (board) {
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '900px 0px' });
  io.observe(board);
}
