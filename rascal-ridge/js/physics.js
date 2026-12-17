'use strict';
// A compact rigid-body solver built for one job: vehicles rolling over a heightfield.
// Bodies carry circle shapes; wheels hang off the chassis on wheel joints (suspension
// spring + drive motor + travel limits). Contacts with the static ground are solved with
// sequential impulses, then penetration is removed with a few position passes.
// World units: metres, kilograms, seconds, y pointing up.

class Body {
  constructor(m, I) {
    this.x = 0; this.y = 0; this.a = 0;
    this.vx = 0; this.vy = 0; this.w = 0;
    this.m = m; this.im = m > 0 ? 1 / m : 0;
    this.I = I; this.iI = I > 0 ? 1 / I : 0;
    this.shapes = [];
    this.torque = 0;      // external torque applied during the next step
    this.linDrag = 0;     // quadratic air drag coefficient
    this.angDamp = 0;
    this.maxW = 60;
  }
  addCircle(x, y, r, kind, mu) {
    const s = { x, y, r, kind, mu: mu == null ? 0.6 : mu, touch: false, depth: 0, nx: 0, ny: 1, px: 0, py: 0 };
    this.shapes.push(s);
    return s;
  }
  // world position of a local point
  toWorld(lx, ly) {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    return [this.x + c * lx - s * ly, this.y + s * lx + c * ly];
  }
}

// Wheel joint (after Box2D's b2WheelJoint): body A = chassis, body B = wheel.
// The wheel centre is kept on a line through the anchor on A (rigid), and a soft
// spring-damper holds it along that line. A velocity motor drives B relative to A.
class WheelJoint {
  constructor(A, B, lx, ly, o) {
    this.A = A; this.B = B;
    this.lx = lx; this.ly = ly;      // anchor on chassis (local)
    this.axX = 0; this.axY = 1;      // suspension axis (local to A)
    this.k = o.k; this.c = o.c;      // spring stiffness and damping
    this.rest = o.rest || 0;         // spring rest offset along axis
    this.lower = o.lower; this.upper = o.upper;
    this.motorOn = false; this.motorSpeed = 0; this.maxTorque = 0;
    this.pImp = 0; this.sImp = 0; this.mImp = 0; this.loImp = 0; this.upImp = 0;
    this.translation = 0;
  }
  _geom() {
    const A = this.A, B = this.B;
    const c = Math.cos(A.a), s = Math.sin(A.a);
    const rAx = c * this.lx - s * this.ly, rAy = s * this.lx + c * this.ly;
    const dx = B.x - A.x - rAx, dy = B.y - A.y - rAy;
    const axx = c * this.axX - s * this.axY, axy = s * this.axX + c * this.axY;
    const ayx = -axy, ayy = axx;
    this.axx = axx; this.axy = axy; this.ayx = ayx; this.ayy = ayy;
    this.sAx = (dx + rAx) * axy - (dy + rAy) * axx;
    this.sAy = (dx + rAx) * ayy - (dy + rAy) * ayx;
    this.dx = dx; this.dy = dy;
  }
  prep(h) {
    const A = this.A, B = this.B;
    this._geom();
    this.pMass = 1 / (A.im + B.im + A.iI * this.sAy * this.sAy);
    const invAx = A.im + B.im + A.iI * this.sAx * this.sAx;
    this.axMass = 1 / invAx;
    const C = this.dx * this.axx + this.dy * this.axy;
    this.translation = C;
    let gamma = h * (this.c + h * this.k);
    gamma = gamma > 0 ? 1 / gamma : 0;
    this.gamma = gamma;
    this.bias = (C - this.rest) * h * this.k * gamma;
    this.sMass = 1 / (invAx + gamma);
    this.mMass = 1 / (A.iI + B.iI);
    // warm start
    const axial = this.sImp + this.loImp - this.upImp;
    const Px = this.pImp * this.ayx + axial * this.axx;
    const Py = this.pImp * this.ayy + axial * this.axy;
    const LA = this.pImp * this.sAy + axial * this.sAx + this.mImp;
    A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.iI * LA;
    B.vx += B.im * Px; B.vy += B.im * Py; B.w += B.iI * this.mImp;
  }
  _axial(imp) {
    const A = this.A, B = this.B;
    const Px = imp * this.axx, Py = imp * this.axy;
    A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.iI * imp * this.sAx;
    B.vx += B.im * Px; B.vy += B.im * Py;
  }
  solveVel(h) {
    const A = this.A, B = this.B;
    // spring-damper
    {
      const Cdot = this.axx * (B.vx - A.vx) + this.axy * (B.vy - A.vy) - this.sAx * A.w;
      const imp = -this.sMass * (Cdot + this.bias + this.gamma * this.sImp);
      this.sImp += imp;
      this._axial(imp);
    }
    // motor
    if (this.motorOn) {
      const Cdot = B.w - A.w - this.motorSpeed;
      let imp = -this.mMass * Cdot;
      const old = this.mImp, max = h * this.maxTorque;
      this.mImp = clamp(old + imp, -max, max);
      imp = this.mImp - old;
      A.w -= A.iI * imp; B.w += B.iI * imp;
    } else this.mImp = 0;
    // travel limits
    {
      const C = this.translation - this.lower;
      const Cdot = this.axx * (B.vx - A.vx) + this.axy * (B.vy - A.vy) - this.sAx * A.w;
      let imp = -this.axMass * (Cdot + Math.max(C, 0) / h);
      const n = Math.max(this.loImp + imp, 0);
      imp = n - this.loImp; this.loImp = n;
      this._axial(imp);
    }
    {
      const C = this.upper - this.translation;
      const Cdot = this.axx * (A.vx - B.vx) + this.axy * (A.vy - B.vy) + this.sAx * A.w;
      let imp = -this.axMass * (Cdot + Math.max(C, 0) / h);
      const n = Math.max(this.upImp + imp, 0);
      imp = n - this.upImp; this.upImp = n;
      this._axial(-imp);
    }
    // keep the wheel on its suspension line
    {
      const Cdot = this.ayx * (B.vx - A.vx) + this.ayy * (B.vy - A.vy) - this.sAy * A.w;
      const imp = -this.pMass * Cdot;
      this.pImp += imp;
      const Px = imp * this.ayx, Py = imp * this.ayy;
      A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.iI * imp * this.sAy;
      B.vx += B.im * Px; B.vy += B.im * Py;
    }
  }
  solvePos() {
    const A = this.A, B = this.B;
    let err = 0;
    this._geom();
    const tr = this.dx * this.axx + this.dy * this.axy;
    let C = 0;
    if (tr < this.lower) C = tr - this.lower;
    else if (tr > this.upper) C = tr - this.upper;
    if (C !== 0) {
      C = clamp(C, -0.2, 0.2);
      const inv = A.im + B.im + A.iI * this.sAx * this.sAx;
      const imp = -C / inv;
      const Px = imp * this.axx, Py = imp * this.axy;
      A.x -= A.im * Px; A.y -= A.im * Py; A.a -= A.iI * imp * this.sAx;
      B.x += B.im * Px; B.y += B.im * Py;
      err = Math.abs(C);
      this._geom();
    }
    {
      const C2 = clamp(this.dx * this.ayx + this.dy * this.ayy, -0.2, 0.2);
      const inv = A.im + B.im + A.iI * this.sAy * this.sAy;
      const imp = -C2 / inv;
      const Px = imp * this.ayx, Py = imp * this.ayy;
      A.x -= A.im * Px; A.y -= A.im * Py; A.a -= A.iI * imp * this.sAy;
      B.x += B.im * Px; B.y += B.im * Py;
      err = Math.max(err, Math.abs(C2));
    }
    return err;
  }
}

// Ground query for a circle against the terrain polyline. Writes up to two contacts
// (deepest first, normals at least ~25 degrees apart) into `out`.
const _q = { n: 0, nx: new Float64Array(12), ny: new Float64Array(12), d: new Float64Array(12), seg: new Int32Array(12) };
function groundQuery(T, cx, cy, r, margin, out) {
  const x0 = T.x0, dx = T.dx, H = T.h;
  const R = r + margin;
  let i0 = Math.floor((cx - R - x0) / dx) - 1, i1 = Math.floor((cx + R - x0) / dx) + 1;
  if (i0 < 0) i0 = 0;
  if (i1 > T.n - 2) i1 = T.n - 2;
  out.n = 0;
  if (i1 < i0) return 0;
  let cn = 0;
  const add = (nx, ny, d, seg) => {
    if (cn < 12) { _q.nx[cn] = nx; _q.ny[cn] = ny; _q.d[cn] = d; _q.seg[cn] = seg; cn++; }
  };
  // faces
  for (let i = i0; i <= i1; i++) {
    const ax = x0 + i * dx, ay = H[i], ey = H[i + 1] - ay;
    const len = Math.sqrt(dx * dx + ey * ey), ux = dx / len, uy = ey / len;
    const px = cx - ax, py = cy - ay;
    const t = px * ux + py * uy;
    if (t >= 0 && t <= len) {
      const s = -px * uy + py * ux;
      if (s < R && s > -3 * r - 1) add(-uy, ux, r - s, i);
    }
  }
  // convex corners
  for (let i = Math.max(i0, 1); i <= i1; i++) {
    const e1y = H[i] - H[i - 1], e2y = H[i + 1] - H[i];
    if (e2y >= e1y) continue;
    const vx = x0 + i * dx, vy = H[i];
    const px = cx - vx, py = cy - vy;
    const d2 = px * px + py * py;
    if (d2 >= R * R || d2 < 1e-12) continue;
    if (px * dx + py * e1y <= 0) continue;
    if (px * dx + py * e2y >= 0) continue;
    const d = Math.sqrt(d2);
    add(px / d, py / d, r - d, i);
  }
  // safety net: centre below the surface but no feature matched
  if (cn === 0) {
    const i = Math.floor((cx - x0) / dx);
    if (i >= 0 && i < T.n - 1) {
      const ax = x0 + i * dx, ay = H[i], ey = H[i + 1] - ay;
      const len = Math.sqrt(dx * dx + ey * ey), ux = dx / len, uy = ey / len;
      const s = -(cx - ax) * uy + (cy - ay) * ux;
      if (s < R) add(-uy, ux, r - s, i);
    }
  }
  if (!cn) return 0;
  // deepest first, keep at most two with distinct normals
  let best = 0;
  for (let k = 1; k < cn; k++) if (_q.d[k] > _q.d[best]) best = k;
  out.nx[0] = _q.nx[best]; out.ny[0] = _q.ny[best]; out.d[0] = _q.d[best]; out.seg[0] = _q.seg[best];
  out.n = 1;
  let second = -1;
  for (let k = 0; k < cn; k++) {
    if (k === best) continue;
    const dot = _q.nx[k] * out.nx[0] + _q.ny[k] * out.ny[0];
    if (dot < 0.9 && (second < 0 || _q.d[k] > _q.d[second])) second = k;
  }
  if (second >= 0) {
    out.nx[1] = _q.nx[second]; out.ny[1] = _q.ny[second]; out.d[1] = _q.d[second]; out.seg[1] = _q.seg[second];
    out.n = 2;
  }
  return out.n;
}

class World {
  constructor(terrain, gravity) {
    this.T = terrain;
    this.g = gravity;
    this.bodies = [];
    this.joints = [];
    this.velIters = 8;
    this.posIters = 3;
    this.margin = 0.03;
    this.slop = 0.005;
    this.baum = 0.3;
    this.maxCorr = 0.12;
    this.cs = [];   // contact pool
    this.nc = 0;
    this.q = { n: 0, nx: new Float64Array(2), ny: new Float64Array(2), d: new Float64Array(2), seg: new Int32Array(2) };
  }
  add(b) { this.bodies.push(b); return b; }
  joint(j) { this.joints.push(j); return j; }

  _contact() {
    if (this.nc >= this.cs.length) this.cs.push({});
    return this.cs[this.nc++];
  }

  _collide(h) {
    const T = this.T, q = this.q;
    this.nc = 0;
    for (const b of this.bodies) {
      const c = Math.cos(b.a), s = Math.sin(b.a);
      for (const sh of b.shapes) {
        const wx = b.x + c * sh.x - s * sh.y, wy = b.y + s * sh.x + c * sh.y;
        sh.touch = false; sh.depth = -1; sh.imp = 0;
        const n = groundQuery(T, wx, wy, sh.r, this.margin, q);
        for (let k = 0; k < n; k++) {
          const nx = q.nx[k], ny = q.ny[k], d = q.d[k];
          const ct = this._contact();
          const px = wx - nx * sh.r, py = wy - ny * sh.r;
          ct.b = b; ct.sh = sh;
          ct.rx = px - b.x; ct.ry = py - b.y;
          ct.nx = nx; ct.ny = ny; ct.d = d;
          ct.mu = sh.mu * T.muAt(q.seg[k]);
          const rn = ct.rx * ny - ct.ry * nx;
          const rt = ct.rx * nx + ct.ry * ny; // cross(r, t) with t = (-ny, nx)
          ct.nm = 1 / (b.im + b.iI * rn * rn);
          ct.tm = 1 / (b.im + b.iI * rt * rt);
          ct.bias = d < 0 ? -d / h : 0;
          ct.ni = 0; ct.ti = 0;
          if (k === 0) {
            sh.touch = true; sh.depth = d; sh.nx = nx; sh.ny = ny; sh.px = px; sh.py = py; sh.seg = q.seg[k];
          }
        }
      }
    }
  }

  step(h) {
    const B = this.bodies, J = this.joints;
    for (const b of B) {
      if (!b.im) continue;
      b.vy -= this.g * h;
      if (b.torque) b.w += b.torque * b.iI * h;
      if (b.linDrag) {
        const sp = Math.hypot(b.vx, b.vy), f = 1 / (1 + b.linDrag * sp * h * b.im);
        b.vx *= f; b.vy *= f;
      }
      if (b.angDamp) b.w *= 1 / (1 + b.angDamp * h);
    }
    this._collide(h);
    for (const j of J) j.prep(h);
    const cs = this.cs, nc = this.nc;
    for (let it = 0; it < this.velIters; it++) {
      for (const j of J) j.solveVel(h);
      for (let i = 0; i < nc; i++) {
        const c = cs[i], b = c.b;
        // friction (tangent t = (-ny, nx))
        let vx = b.vx - b.w * c.ry, vy = b.vy + b.w * c.rx;
        const tx = -c.ny, ty = c.nx;
        let imp = -c.tm * (vx * tx + vy * ty);
        const maxF = c.mu * c.ni;
        const nt = clamp(c.ti + imp, -maxF, maxF);
        imp = nt - c.ti; c.ti = nt;
        let px = imp * tx, py = imp * ty;
        b.vx += b.im * px; b.vy += b.im * py; b.w += b.iI * (c.rx * py - c.ry * px);
        // normal
        vx = b.vx - b.w * c.ry; vy = b.vy + b.w * c.rx;
        imp = -c.nm * (vx * c.nx + vy * c.ny + c.bias);
        const nn = Math.max(c.ni + imp, 0);
        imp = nn - c.ni; c.ni = nn;
        px = imp * c.nx; py = imp * c.ny;
        b.vx += b.im * px; b.vy += b.im * py; b.w += b.iI * (c.rx * py - c.ry * px);
      }
    }
    for (let i = 0; i < nc; i++) {
      const c = cs[i];
      if (c.ni > 0) c.sh.imp += c.ni;
    }
    for (const b of B) {
      if (b.w > b.maxW) b.w = b.maxW; else if (b.w < -b.maxW) b.w = -b.maxW;
      b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
      b.torque = 0;
    }
    // position correction
    const q = this.q, T = this.T;
    for (let it = 0; it < this.posIters; it++) {
      for (const j of J) j.solvePos();
      for (const b of B) {
        for (const sh of b.shapes) {
          const c = Math.cos(b.a), s = Math.sin(b.a);
          const wx = b.x + c * sh.x - s * sh.y, wy = b.y + s * sh.x + c * sh.y;
          if (!groundQuery(T, wx, wy, sh.r, 0, q)) continue;
          const C = clamp(this.baum * (this.slop - q.d[0]), -this.maxCorr, 0);
          if (C >= 0) continue;
          const nx = q.nx[0], ny = q.ny[0];
          const rx = wx - nx * sh.r - b.x, ry = wy - ny * sh.r - b.y;
          const rn = rx * ny - ry * nx;
          const imp = -C / (b.im + b.iI * rn * rn);
          b.x += b.im * imp * nx; b.y += b.im * imp * ny; b.a += b.iI * imp * rn;
        }
      }
    }
  }
}
