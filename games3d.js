// games: the real 3D chess pieces (solomon set). one hidden 3D renderer draws every piece,
// then each picture is copied onto its own button, so the clicks and animations in tape.js stay the same.
// if 3D can't run, the flat chrome drawings stay.
import * as THREE from './lib/three/three.module.js';
import { GLTFLoader } from './lib/three/GLTFLoader.js';

const board = document.getElementById('board');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); }
  catch (e) { return; }   // no 3D on this device: keep the drawings
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(1.2, 2, 2.5); scene.add(key);
  // two bright lights behind the piece give it a white edge, like the chrome logo
  const rimL = new THREE.DirectionalLight(0xffffff, 3.2); rimL.position.set(-2.5, 1.2, -2); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xffffff, 2.2); rimR.position.set(2.5, 0.6, -1.5); scene.add(rimR);

  const camera = new THREE.PerspectiveCamera(28, 60 / 100, 0.1, 20);
  camera.position.set(0, 0.68, 2.35); camera.lookAt(0, 0.52, 0);

  // every slot: a button (or the king) + its own flat canvas to copy the picture onto
  const slots = [...board.querySelectorAll('.piece')].map((el) => ({ el, name: el.dataset.p }));
  slots.push({ el: document.getElementById('king'), name: 'king' });
  slots.forEach((s, i) => {
    s.cv = document.createElement('canvas'); s.cv.className = 'pc-3d'; s.cv.setAttribute('aria-hidden', 'true');
    s.ctx = s.cv.getContext('2d'); s.el.prepend(s.cv); s.turn = i * 1.3;
  });

  const loader = new GLTFLoader();
  slots.forEach((s) => loader.load(`models/${s.name}.glb?v=1`, (g) => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -box.min.y, -c.z);   // centered, standing on the floor
    s.h = box.max.y - box.min.y;
    s.obj = new THREE.Group(); s.obj.add(m); s.obj.visible = false; scene.add(s.obj);
    s.el.classList.add('has3d'); dirty = true;
  }, undefined, () => {}));

  const W = 240, H = 400; renderer.setSize(W, H, false);
  let dirty = true, seen = false, last = performance.now();
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(board);

  function size(s) {
    const r = s.el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (w && (s.cv.width !== w || s.cv.height !== h)) { s.cv.width = w; s.cv.height = h; }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!seen || document.hidden || (reduce && !dirty)) return;
    dirty = false;
    for (const s of slots) {
      if (!s.obj) continue;
      if (s.el.id === 'king' && !board.classList.contains('crowned')) continue;
      const lit = s.el.classList.contains('on') || s.el.id === 'king';
      if (!reduce) s.turn += dt * (lit ? 1.4 : 0.45);
      s.obj.rotation.y = reduce ? -0.5 : Math.sin(s.turn) * 0.7 + s.turn * 0.15;
      size(s);
      // frame each piece close up (short pieces not blown up past a point)
      const fh = Math.max(s.h || 1, 0.62) * 1.1, d = fh / (2 * Math.tan(THREE.MathUtils.degToRad(14)));
      camera.position.set(0, (s.h || 1) * 0.55 + d * 0.06, d); camera.lookAt(0, (s.h || 1) * 0.5, 0);
      slots.forEach((o) => { if (o.obj) o.obj.visible = o === s; });
      renderer.render(scene, camera);
      s.ctx.clearRect(0, 0, s.cv.width, s.cv.height);
      s.ctx.drawImage(renderer.domElement, 0, 0, W, H, 0, 0, s.cv.width, s.cv.height);
    }
  }
  requestAnimationFrame(frame);
  new MutationObserver(() => { dirty = true; }).observe(board, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

// load the 3D part only when the board is getting close, so the top of the page stays fast
if (board) {
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '900px 0px' });
  io.observe(board);
}
