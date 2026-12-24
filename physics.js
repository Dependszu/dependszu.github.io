// real falling for the chess pieces. a small physics engine made for one thing: turned pieces (round, heavier at the foot) on a board.
// every piece is a stack of round slices measured from its own 3D model, so it tips over its foot, rolls in a curve on its side like
// a real one, and knocks into the others. units: T = one square. games3d.js draws; this file only moves things.
const STEP = 1 / 120, ROUNDS = 10, SLICES = 9, GRIP = 0.42, BOUNCE = 0.32;

// o: { T, inner (half the board's width), floor(x, z, t) -> height of the square there, hit(speed, body, other) }
export function makePhysics(o) {
  const { T } = o, G = 21 * T, bodies = [], contacts = [];
  let queen = null, time = 0;

  // measure a model: how wide it is at each height
  function measure(points, SLICES = 9) {   // points: flat [x, y, z, ...] with the foot at y = 0
    let h = 0; for (let i = 1; i < points.length; i += 3) h = Math.max(h, points[i]);
    const r = new Array(SLICES).fill(0);
    for (let i = 0; i < points.length; i += 3) { const k = Math.min(SLICES - 1, Math.max(0, Math.round(points[i + 1] / h * (SLICES - 1)))); r[k] = Math.max(r[k], Math.hypot(points[i], points[i + 2])); }
    for (let k = 1; k < SLICES; k++) if (!r[k]) r[k] = r[k - 1];
    return { h, r };
  }

  function add(shape, home, rot, seed) {
    const { h, r } = shape, foot = Math.max(r[0], r[1]), hc = h * 0.36, mean = r.reduce((a, b) => a + b * b, 0) / r.length;
    const side = 1 / (mean / 4 + h * h / 13), spin = 1 / (mean / 2);   // how easily it tips and how easily it spins (mass is 1)
    const balls = [0, 1, 2, 3].map((i) => { const y = h * (0.12 + i * 0.25), k = Math.round(y / h * (SLICES - 1)); return { y, r: r[k] * 0.96 }; });
    const b = { h, r: r.map((v, k) => (k === 0 ? foot : v)), foot, hc, side, spin, balls, home, rot, seed, size: h * 0.62 + foot * 0.4,
      x: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0, 1], a: [0, 1, 0], ux: [1, 0, 0], uz: [0, 0, 1], awake: false, still: 0, popped: 0, at: balls.map(() => [0, 0, 0]) };
    bodies.push(b); rest(b); return b;
  }
  function rest(b) { b.x = [b.home.x, b.home.y + b.hc, b.home.z]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.q = [0, Math.sin(b.rot / 2), 0, Math.cos(b.rot / 2)]; b.awake = false; b.still = 0; b.popped = 0; b.tick = 0; b.mark = null; turn(b); }
  function turn(b) {   // the piece's own directions, from its rotation
    const [x, y, z, w] = b.q;
    b.ux = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
    b.a = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    b.uz = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
    b.balls.forEach((s, i) => { const d = s.y - b.hc, p = b.at[i]; p[0] = b.x[0] + b.a[0] * d; p[1] = b.x[1] + b.a[1] * d; p[2] = b.x[2] + b.a[2] * d; });
  }
  function twist(b, tx, ty, tz, k) {   // turn a push into spin
    const a = b.a, d = a[0] * tx + a[1] * ty + a[2] * tz, m = (b.spin - b.side) * d;
    b.w[0] += k * (tx * b.side + a[0] * m); b.w[1] += k * (ty * b.side + a[1] * m); b.w[2] += k * (tz * b.side + a[2] * m);
  }
  function give(b, rx, ry, rz, nx, ny, nz) {   // how much one push at this spot moves it
    const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx, a = b.a, d = a[0] * cx + a[1] * cy + a[2] * cz;
    return 1 + b.side * (cx * cx + cy * cy + cz * cz) + (b.spin - b.side) * d * d;
  }
  function push(b, r, nx, ny, nz, j) {
    b.v[0] += nx * j; b.v[1] += ny * j; b.v[2] += nz * j;
    twist(b, r[1] * nz - r[2] * ny, r[2] * nx - r[0] * nz, r[0] * ny - r[1] * nx, j);
  }
  // b touches c (or the world, when c is null) at p. n points toward b
  function touch(b, c, px, py, pz, nx, ny, nz, deep, up = 0, grip = GRIP) {
    const r = [px - b.x[0], py - b.x[1], pz - b.x[2]], s = c && [px - c.x[0], py - c.x[1], pz - c.x[2]];
    const k = { b, c, r, s, n: [nx, ny, nz], j: 0, up, grip, m: 1 / (give(b, r[0], r[1], r[2], nx, ny, nz) + (c ? give(c, s[0], s[1], s[2], nx, ny, nz) : 0)), want: 0 };
    const vn = speed(k, nx, ny, nz); k.want = Math.max(0, deep - 0.012 * T) * 14; k.hard = -vn;
    if (vn < -1.6 * T) k.want = Math.max(k.want, -vn * BOUNCE);
    contacts.push(k);
  }
  function speed(k, nx, ny, nz) {
    const { b, c, r, s } = k; let x = b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], y = b.v[1] + b.w[2] * r[0] - b.w[0] * r[2] - k.up, z = b.v[2] + b.w[0] * r[1] - b.w[1] * r[0];
    if (c) { x -= c.v[0] + c.w[1] * s[2] - c.w[2] * s[1]; y -= c.v[1] + c.w[2] * s[0] - c.w[0] * s[2]; z -= c.v[2] + c.w[0] * s[1] - c.w[1] * s[0]; }
    k.vx = x; k.vy = y; k.vz = z; return x * nx + y * ny + z * nz;
  }

  // one point of a piece against the board: the squares under it
  function world(b, x, y, z) {
    const f = o.floor(x, z, time), deep = f - y;
    if (deep > 0) {
      const up = Math.max(-2 * T, Math.min(5 * T, (f - o.floor(x, z, time - STEP * 1000)) / STEP));
      touch(b, null, x, y, z, 0, 1, 0, deep, up);
    }
  }
  // the frame around the squares: a smooth wall that goes up further than you can see, so every piece stays on the board
  function fence(b) {
    const a = b.a, room = o.inner - b.h; if (Math.abs(b.x[0]) < room && Math.abs(b.x[2]) < room) return;
    for (let k = 0; k < SLICES; k++) {
      const d = b.h * k / (SLICES - 1) - b.hc, r = b.r[k], c = [b.x[0] + a[0] * d, b.x[1] + a[1] * d, b.x[2] + a[2] * d];
      for (const i of [0, 2]) {
        const g = Math.sign(c[i]) || 1, l = Math.sqrt(Math.max(0, 1 - a[i] * a[i])), deep = Math.abs(c[i]) + r * l - o.inner; if (deep <= 0) continue;
        const p = c.slice(); if (l > 0.05) for (let m = 0; m < 3; m++) p[m] += ((m === i ? 1 : 0) - a[i] * a[m]) * g * r / l;   // the side of the slice nearest the frame
        touch(b, null, p[0], p[1], p[2], i ? 0 : -g, 0, i ? -g : 0, Math.min(deep, 0.2 * T), 0, 0);
      }
    }
  }
  function grounded(b) {
    const a = b.a; let l = Math.sqrt(Math.max(0, 1 - a[1] * a[1]));
    if (l > 0.02) for (let k = 0; k < SLICES; k++) {   // the lowest spot of each slice. this is what makes it roll like a round thing
      const d = b.h * k / (SLICES - 1) - b.hc, r = b.r[k] / l;
      world(b, b.x[0] + a[0] * d + a[1] * a[0] * r, b.x[1] + a[1] * d - (1 - a[1] * a[1]) * r, b.x[2] + a[2] * d + a[1] * a[2] * r);
    }
    if (l < 0.5) for (let i = 0; i < 6; i++) {   // (almost) upright: it stands on the edge of its foot, or its head
      const c = Math.cos(i * Math.PI / 3), s = Math.sin(i * Math.PI / 3), top = a[1] < 0, r = top ? b.r[SLICES - 1] * 0.5 : b.foot, d = top ? b.h - b.hc : -b.hc;
      world(b, b.x[0] + a[0] * d + (b.ux[0] * c + b.uz[0] * s) * r, b.x[1] + a[1] * d + (b.ux[1] * c + b.uz[1] * s) * r, b.x[2] + a[2] * d + (b.ux[2] * c + b.uz[2] * s) * r);
    }
  }
  // the big crystal queen. she's solid and nobody moves her: every slice of a piece is checked against her real outline, wherever she is
  // right now (the floor throws her up too). under her it's a solid column, so nothing can slip in below before she's back down
  function solid(b) {
    if (Math.hypot(b.x[0], b.x[2]) > queen.wide + b.h) return;
    const low = queen.at(time), up = Math.max(-12 * T, Math.min(12 * T, (low - queen.at(time - STEP * 1000)) / STEP)), a = b.a, n = queen.r.length - 1, dh = queen.h / n;
    // how deep a spot is inside her, and which way is out: sideways along her outline, or up and off at the very top
    const inside = (p) => {
      const y = (p[1] - low) / dh, l = Math.hypot(p[0], p[2]) || 1e-6; if (y >= n) return { deep: (n - y) * dh, nr: 0.5, ny: 0.866, l };
      const i = Math.max(0, Math.min(n - 1, Math.floor(y))), f = Math.max(0, y - i), dr = queen.r[i + 1] - queen.r[i], slope = y < 0 ? 0 : dr / dh, c = Math.hypot(1, slope), deep = (queen.r[i] + dr * f - l) / c;
      return (n - y) * dh < deep ? { deep: (n - y) * dh, nr: 0.5, ny: 0.866, l, y } : { deep, nr: 1 / c, ny: Math.max(-0.5, -slope / c), l, y };
    };
    for (let k = 0; k < SLICES; k++) {
      const d = b.h * k / (SLICES - 1) - b.hc, r = b.r[k], cx = b.x[0] + a[0] * d, cy = b.x[1] + a[1] * d, cz = b.x[2] + a[2] * d, cl = Math.hypot(cx, cz) || 1e-6, ox = cx / cl, oz = cz / cl;
      // the spot of this slice that sticks out most toward her
      const lean = (nr, ny) => { const nx = ox * nr, nz = oz * nr, g = nx * a[0] + ny * a[1] + nz * a[2], x = g * a[0] - nx, y = g * a[1] - ny, z = g * a[2] - nz, l = Math.hypot(x, y, z); return l < 0.05 ? [cx, cy, cz] : [cx + x / l * r, cy + y / l * r, cz + z / l * r]; };
      let best = null, bp = null;   // try straight sideways, straight down and along her slope, and keep the deepest
      const look = (nr, ny) => { const p = lean(nr, ny), q = inside(p); if (p[0] * ox + p[2] * oz < 0 && q.y !== undefined && q.ny < 0.8) q.deep += q.l * q.nr * 2; if (!best || q.deep > best.deep) { best = q; bp = p; } return q; };
      const q = look(1, 0); look(0, 1); look(q.nr, q.ny);
      if (best.deep > 0) touch(b, null, bp[0], bp[1], bp[2], ox * best.nr, best.ny, oz * best.nr, Math.min(0.4 * T, best.deep), best.y < 0 ? 0 : up, 0.12);
    }
  }
  function pairs() {
    for (let i = 0; i < bodies.length; i++) { const b = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) { const c = bodies[j]; if (!b.awake && !c.awake) continue;
        const R = b.size + c.size, dx = b.x[0] - c.x[0], dy = b.x[1] - c.x[1], dz = b.x[2] - c.x[2]; if (dx * dx + dy * dy + dz * dz > R * R) continue;
        for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) {
          const p = b.at[m], q = c.at[n], r = b.balls[m].r + c.balls[n].r, x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], d2 = x * x + y * y + z * z; if (d2 >= r * r || d2 < 1e-9) continue;
          const d = Math.sqrt(d2), k = c.balls[n].r / d; const go = Math.hypot(...b.v) + Math.hypot(...c.v) > 0.5 * T; if (go) for (const e of [b, c]) if (!e.awake) { e.awake = true; e.still = 0; }   // a real bump wakes a resting piece, a tremble doesn't
          touch(b, c, q[0] + x * k, q[1] + y * k, q[2] + z * k, x / d, y / d, z / d, r - d);
        } }
      if (queen && b.awake) solid(b);
    }
  }
  function solve() {
    for (let n = 0; n < ROUNDS; n++) for (const k of contacts) {
      const [nx, ny, nz] = k.n, vn = speed(k, nx, ny, nz); let j = (k.want - vn) * k.m; const was = k.j; k.j = Math.max(0, was + j); j = k.j - was;
      if (j) { push(k.b, k.r, nx, ny, nz, j); if (k.c) push(k.c, k.s, nx, ny, nz, -j); }
      const v = speed(k, nx, ny, nz), tx = k.vx - nx * v, ty = k.vy - ny * v, tz = k.vz - nz * v, l = Math.hypot(tx, ty, tz); if (l < 1e-6 * T) continue;   // rubbing
      const max = k.grip * k.j, e = Math.min(max, l * k.m * 0.9), f = -e / l; if (!e) continue;
      push(k.b, k.r, tx, ty, tz, f); if (k.c) push(k.c, k.s, tx, ty, tz, -f);
    }
  }
  function step() {
    time += STEP * 1000; contacts.length = 0;
    for (const b of bodies) {
      if (!b.awake) { if (Math.abs(o.floor(b.x[0], b.x[2], time) - o.floor(b.x[0], b.x[2], time - STEP * 1000)) > 0.002 * T) { b.awake = true; b.still = 0; } else { b.v[0] = b.v[1] = b.v[2] = b.w[0] = b.w[1] = b.w[2] = 0; continue; } }
      b.v[1] -= G * STEP;
    }
    for (const b of bodies) if (b.awake) { grounded(b); fence(b); }
    pairs(); solve();
    const held = new Set(); for (const k of contacts) { held.add(k.b); if (k.c) held.add(k.c); if (k.hard > 2.2 * T && k.j > 0) o.hit(k.hard / T, k.b, k.c); }
    for (const b of bodies) {
      if (!b.awake) continue; const on = held.has(b), slow = Math.hypot(...b.v) < 0.7 * T, wd = on ? 1 - (slow ? 5 : 1.5) * STEP : 1 - 0.15 * STEP, vd = on ? 1 - (slow ? 2.5 : 0.7) * STEP : 1;
      for (let i = 0; i < 3; i++) { b.w[i] *= wd; b.v[i] *= vd; b.x[i] += b.v[i] * STEP; }
      const wl = Math.hypot(...b.w); if (wl > 22) for (let i = 0; i < 3; i++) b.w[i] *= 22 / wl;
      const [x, y, z, w] = b.q, [p, q, r] = b.w, h = STEP / 2; b.q = [x + h * (p * w + q * z - r * y), y + h * (q * w + r * x - p * z), z + h * (r * w + p * y - q * x), w - h * (p * x + q * y + r * z)];
      const ql = Math.hypot(...b.q); for (let i = 0; i < 4; i++) b.q[i] /= ql; turn(b);
      b.still = Math.hypot(...b.v) < 0.25 * T && wl < 0.9 ? b.still + (on ? STEP : 0) : 0;
      // trembling on the spot isn't moving: if it's still in the same place, leaning the same way, after 0.6 seconds, it's at rest too
      if ((b.tick += STEP) > 0.6) { const m = b.mark, now = [...b.x, ...b.a.map((v) => v * T)]; if (on && m && now.every((v, i) => Math.abs(v - m[i]) < 0.05 * T)) b.still = 1; b.mark = now; b.tick = 0; }
      if (b.still > 0.5) { b.awake = false; b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
    }
  }
  return {
    bodies, measure, add,
    // { h, r: how wide she is at each height, at(t): how high she stands at moment t }
    set queen(q) { queen = q; queen.wide = Math.max(...q.r); },
    reset(t) { bodies.forEach(rest); time = t; },
    get time() { return time; }, get busy() { return bodies.some((b) => b.awake); },
    // move on to moment t (ms). if you looked away it catches up, but never works too long in one go
    run(t, each) { let n = 0; if (t - time > 20000 && !this.busy) time = t - 100; while (time + STEP * 1000 <= t && n++ < 90) { if (each) each(time); step(); } },
    // throw a piece: speed in squares a second, spin in turns
    // it's aimed: if it would come down past the edge, it's thrown a bit less far (or back toward the middle)
    toss(b, vx, vy, vz, wx, wy, wz) {
      b.awake = true; b.still = 0; b.tick = 0; b.mark = null; b.v[1] = Math.max(b.v[1], vy * T); const air = 2 * b.v[1] / G, edge = o.inner - b.h * 0.7;
      for (const [i, v] of [[0, vx], [2, vz]]) { const land = b.x[i] + (b.v[i] + v * T) * air; b.v[i] = (Math.max(-edge, Math.min(edge, land)) - b.x[i]) / air; } b.w[0] += wx; b.w[1] += wy; b.w[2] += wz;
    },
    // where the model's foot goes
    place(b, pos, quat) { pos.set(b.x[0] - b.a[0] * b.hc, b.x[1] - b.a[1] * b.hc, b.x[2] - b.a[2] * b.hc); quat.set(b.q[0], b.q[1], b.q[2], b.q[3]); },
    // the first piece a line of sight goes through
    pick(from, dir) {
      let best = null, bd = Infinity;
      for (const b of bodies) b.at.forEach((p, i) => { const x = p[0] - from.x, y = p[1] - from.y, z = p[2] - from.z, d = x * dir.x + y * dir.y + z * dir.z, r = b.balls[i].r * 1.1; if (d > 0 && d < bd && x * x + y * y + z * z - d * d < r * r) { bd = d; best = b; } });
      return best && { body: best, far: bd };
    },
  };
}
