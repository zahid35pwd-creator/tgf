'use strict';
// All drawing. World drawings use metres with y pointing up (the renderer sets that
// transform); light comes from the upper left. Outlines are a dark ink, sticker style.

const INK = '#2a2633';

function circ(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
function fillC(ctx, c) { ctx.fillStyle = c; ctx.fill(); }
function strokeC(ctx, c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); }
function ink(ctx, w) { ctx.strokeStyle = INK; ctx.lineWidth = w || 0.045; ctx.stroke(); }
function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// polygon with rounded corners: pts = [[x, y, radius?], ...]
function rpoly(ctx, pts, r0) {
  const n = pts.length;
  const a = pts[n - 1], b = pts[0];
  ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const r = p[2] != null ? p[2] : r0;
    if (r > 0) ctx.arcTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
}
function line(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}
// thick tube with an ink outline
function tube(ctx, pts, w, c) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); line(ctx, pts); strokeC(ctx, INK, w + 0.06);
  ctx.beginPath(); line(ctx, pts); strokeC(ctx, c, w);
}
// shape filled with base colour, a shadow plane on its lower part and an ink outline
function body(ctx, path, base, dark, cut) {
  ctx.beginPath(); path(); fillC(ctx, base);
  ctx.save();
  ctx.beginPath(); path(); ctx.clip();
  ctx.fillStyle = dark;
  ctx.fillRect(-5, -5, 10, 5 + cut);
  ctx.restore();
  ctx.beginPath(); path(); ink(ctx);
}
function worldText(ctx, text, x, y, size, color, align, weight) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, -size / 40);
  ctx.font = (weight || '') + ' 40px "Lilita One", "Arial Rounded MT Bold", system-ui, sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- wheels
function drawWheel(ctx, x, y, r, a, rim, spokes, tread) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); circ(ctx, 0, 0, r); fillC(ctx, '#26232c');
  ctx.rotate(a);
  if (tread) {
    const n = Math.max(10, Math.round(r * 24));
    ctx.fillStyle = '#26232c';
    for (let k = 0; k < n; k++) {
      ctx.save(); ctx.rotate(k * TAU / n);
      ctx.fillRect(r - 0.02, -r * 0.07, r * 0.09 + 0.02, r * 0.14);
      ctx.restore();
    }
  }
  ctx.beginPath(); circ(ctx, 0, 0, r * 0.8); fillC(ctx, '#3a3641');
  ctx.beginPath(); circ(ctx, 0, 0, r * 0.57); fillC(ctx, rim);
  ctx.beginPath(); circ(ctx, 0, 0, r * 0.57); strokeC(ctx, shade(rim, 0.35), r * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < spokes; k++) {
    const an = k * TAU / spokes;
    ctx.moveTo(Math.cos(an) * r * 0.16, Math.sin(an) * r * 0.16);
    ctx.lineTo(Math.cos(an) * r * 0.5, Math.sin(an) * r * 0.5);
  }
  strokeC(ctx, shade(rim, 0.3), r * 0.11);
  ctx.beginPath(); circ(ctx, 0, 0, r * 0.17); fillC(ctx, shade(rim, 0.45));
  ctx.beginPath(); circ(ctx, r * 0.05, r * 0.05, r * 0.06); fillC(ctx, tint(rim, 0.5));
  ctx.rotate(-a);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0.55 * Math.PI, 0.95 * Math.PI); strokeC(ctx, '#55505e', r * 0.07);
  ctx.beginPath(); circ(ctx, 0, 0, r); ink(ctx, 0.04);
  ctx.restore();
}

// ---------------------------------------------------------------- the raccoon
const FUR = '#8e8f9e', FUR_D = '#6a6b79', FUR_L = '#b9bac6', MASK = '#2b2a34', CREAM = '#f4f1ea';
const JACKET = '#3f6fb0', JACKET_D = '#2c5089', SCARF = '#e8413a', SCARF_D = '#b82a25';

function drawTail(ctx, x, y, fx) {
  const n = 8, pts = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const wag = Math.sin(fx.t * 5 + u * 2.5) * 0.07 * u + fx.wind * 0.1 * u * u;
    pts.push([x - 0.72 * u - fx.wind * 0.12 * u, y + 0.32 * u * u + wag, 0.15 * (1 - 0.5 * u) + 0.02]);
  }
  for (let i = n - 1; i >= 0; i--) { ctx.beginPath(); circ(ctx, pts[i][0], pts[i][1], pts[i][2] + 0.035); fillC(ctx, INK); }
  for (let i = n - 1; i >= 0; i--) {
    ctx.beginPath(); circ(ctx, pts[i][0], pts[i][1], pts[i][2]);
    fillC(ctx, i === n - 1 ? MASK : i % 2 ? MASK : FUR);
  }
}

function drawEar(ctx, x, y, r, rot, c) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); rpoly(ctx, [[-r * 0.3, 0], [r * 0.02, r * 0.5], [r * 0.32, 0]], r * 0.1);
  fillC(ctx, c); ink(ctx, 0.035);
  ctx.beginPath(); rpoly(ctx, [[-r * 0.16, r * 0.05], [r * 0.02, r * 0.34], [r * 0.18, r * 0.05]], r * 0.06);
  fillC(ctx, MASK);
  ctx.restore();
}

function drawHead(ctx, x, y, r, fx) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(fx.nod || 0);
  drawEar(ctx, -0.38 * r, 0.78 * r, r, 0.35, FUR_D);
  // head
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.04, r * 0.95, 0, 0, TAU); fillC(ctx, FUR);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.04, r * 0.95, 0, 0, TAU); ctx.clip();
  ctx.beginPath(); circ(ctx, r * 0.25, -r * 0.95, r * 1.0); fillC(ctx, FUR_D);
  // cheek fluff
  ctx.beginPath(); circ(ctx, -r * 0.55, -r * 0.55, r * 0.45); fillC(ctx, FUR_L);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.04, r * 0.95, 0, 0, TAU); ink(ctx, 0.04);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0.55 * Math.PI, 0.9 * Math.PI); strokeC(ctx, FUR_L, r * 0.08);
  drawEar(ctx, 0.12 * r, 0.86 * r, r * 1.05, -0.15, FUR);
  // brow, mask, muzzle
  ctx.beginPath(); ctx.ellipse(r * 0.45, r * 0.4, r * 0.4, r * 0.13, -0.1, 0, TAU); fillC(ctx, CREAM);
  ctx.beginPath(); ctx.ellipse(r * 0.42, r * 0.1, r * 0.56, r * 0.23, -0.12, 0, TAU); fillC(ctx, MASK);
  ctx.beginPath(); ctx.ellipse(r * 0.74, -r * 0.27, r * 0.42, r * 0.3, 0.12, 0, TAU); fillC(ctx, CREAM);
  ctx.beginPath(); ctx.ellipse(r * 0.74, -r * 0.27, r * 0.42, r * 0.3, 0.12, 0, TAU); ink(ctx, 0.025);
  ctx.beginPath(); circ(ctx, r * 1.1, -r * 0.13, r * 0.13); fillC(ctx, INK);
  ctx.beginPath(); circ(ctx, r * 1.07, -r * 0.09, r * 0.04); fillC(ctx, '#77727f');
  // mouth
  ctx.beginPath();
  if (fx.crashed) ctx.ellipse(r * 0.8, -r * 0.46, r * 0.1, r * 0.07, 0, 0, TAU);
  else ctx.arc(r * 0.84, -r * 0.36, r * 0.14, -0.15 * Math.PI, -0.8 * Math.PI, true);
  strokeC(ctx, INK, r * 0.07);
  // eye
  if (fx.crashed) {
    ctx.beginPath();
    const ex = r * 0.52, ey = r * 0.12, e = r * 0.11;
    ctx.moveTo(ex - e, ey - e); ctx.lineTo(ex + e, ey + e); ctx.moveTo(ex - e, ey + e); ctx.lineTo(ex + e, ey - e);
    strokeC(ctx, CREAM, r * 0.08);
  } else {
    const blink = (fx.t % 4.3) < 0.12;
    ctx.beginPath(); ctx.ellipse(r * 0.52, r * 0.12, r * 0.15, blink ? r * 0.02 : r * 0.15, 0, 0, TAU); fillC(ctx, CREAM);
    if (!blink) {
      ctx.beginPath(); circ(ctx, r * 0.58, r * 0.11, r * 0.085); fillC(ctx, INK);
      ctx.beginPath(); circ(ctx, r * 0.61, r * 0.15, r * 0.03); fillC(ctx, '#ffffff');
    }
  }
  // goggles pushed up on the forehead
  ctx.beginPath(); ctx.arc(0, 0, r * 0.97, 0.26 * Math.PI, 0.92 * Math.PI); strokeC(ctx, '#5b3a26', r * 0.16);
  ctx.beginPath(); circ(ctx, r * 0.38, r * 0.72, r * 0.22); fillC(ctx, '#d4a94a'); ink(ctx, 0.03);
  ctx.beginPath(); circ(ctx, r * 0.38, r * 0.72, r * 0.15); fillC(ctx, '#7fcff2');
  ctx.beginPath(); circ(ctx, r * 0.33, r * 0.77, r * 0.05); fillC(ctx, '#ffffff');
  ctx.restore();
}

function drawScarf(ctx, x, y, fx) {
  const len = 0.35 + fx.wind * 0.45;
  for (const off of [0, 0.09]) {
    ctx.beginPath();
    ctx.moveTo(x - 0.05, y - off * 0.4);
    for (let i = 1; i <= 6; i++) {
      const u = i / 6;
      ctx.lineTo(x - 0.05 - len * u, y - off - 0.1 * u + Math.sin(fx.t * 14 + u * 5 + off * 20) * 0.05 * u * (0.3 + fx.wind));
    }
    ctx.lineCap = 'round';
    strokeC(ctx, INK, 0.13);
    strokeC(ctx, off ? SCARF_D : SCARF, 0.08);
  }
  ctx.beginPath(); rrect(ctx, x - 0.2, y - 0.07, 0.38, 0.14, 0.07); fillC(ctx, SCARF); ink(ctx, 0.03);
}

function drawDriver(ctx, def, fx) {
  const D = def.driver, [hx, hy] = D.hip, [hdx, hdy, hr] = def.head;
  const bob = fx.bob || 0;
  const sx = hdx - 0.06, sy = hdy - hr * 0.95 + bob;
  drawTail(ctx, D.tail[0], D.tail[1], fx);
  if (D.bike) {
    // legs on the pegs
    tube(ctx, [[hx, hy], [hx + 0.42, hy - 0.02], [hx + 0.24, hy - 0.5]], 0.15, '#2f3d5c');
    ctx.beginPath(); rrect(ctx, hx + 0.16, hy - 0.6, 0.24, 0.12, 0.05); fillC(ctx, INK);
  }
  // torso
  tube(ctx, [[hx, hy], [sx, sy]], 0.34, JACKET);
  ctx.beginPath(); ctx.moveTo(hx + 0.08, hy + 0.05); ctx.lineTo(sx + 0.1, sy - 0.05); strokeC(ctx, JACKET_D, 0.07);
  // arm to the wheel or bars
  const [ax, ay] = D.hand;
  tube(ctx, [[sx + 0.04, sy - 0.04], [(sx + ax) / 2 + 0.04, (sy + ay) / 2 - 0.1], [ax, ay]], 0.11, JACKET);
  ctx.beginPath(); circ(ctx, ax, ay, 0.075); fillC(ctx, MASK);
  drawScarf(ctx, hdx - 0.02, hdy - hr * 0.82 + bob, fx);
  drawHead(ctx, hdx, hdy + bob, hr, fx);
  if (fx.crashed) {
    for (let k = 0; k < 3; k++) {
      const an = fx.t * 4 + k * TAU / 3;
      drawStar(ctx, hdx + Math.cos(an) * hr * 1.3, hdy + hr * 1.15 + Math.sin(an) * hr * 0.35, 0.09, '#ffd23f');
    }
  }
}

function drawStar(ctx, x, y, r, c) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const an = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
  }
  ctx.closePath(); fillC(ctx, c); ink(ctx, 0.02);
}

function spring(ctx, x1, y1, x2, y2, c, w) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  tube(ctx, [[x1, y1], [x2, y2]], w * 0.45, '#9aa1ad');
  ctx.beginPath();
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const u = 0.15 + 0.7 * i / n, s = (i % 2 ? 1 : -1) * w;
    ctx.lineTo(x1 + dx * u + nx * s, y1 + dy * u + ny * s);
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokeC(ctx, INK, 0.08); strokeC(ctx, c, 0.04);
}

// ---------------------------------------------------------------- vehicles
const VEHICLE_ART = {
  mule(ctx, d, wl, fx) {
    const C = d.colors;
    tube(ctx, [[-0.5, 0.36], [-0.52, 0.92], [-0.44, 1.0], [-0.3, 0.99]], 0.08, C.trim);
    // crate in the bed
    ctx.beginPath(); rrect(ctx, -1.48, 0.12, 0.62, 0.52, 0.04); fillC(ctx, '#c98b4f'); ink(ctx, 0.035);
    ctx.beginPath(); ctx.moveTo(-1.48, 0.38); ctx.lineTo(-0.86, 0.38); ctx.moveTo(-1.42, 0.16); ctx.lineTo(-0.92, 0.6); strokeC(ctx, '#9a6533', 0.03);
    drawDriver(ctx, d, fx);
    const path = () => {
      ctx.moveTo(-1.74, -0.38);
      ctx.lineTo(-1.76, 0.3);
      ctx.lineTo(-0.56, 0.3);
      ctx.lineTo(-0.56, 0.44);
      ctx.lineTo(0.34, 0.44);
      ctx.lineTo(0.48, 0.52);
      ctx.lineTo(1.2, 0.46);
      ctx.quadraticCurveTo(1.66, 0.4, 1.76, 0.18);
      ctx.lineTo(1.8, -0.1);
      ctx.quadraticCurveTo(1.8, -0.38, 1.7, -0.4);
      ctx.arc(1.18, -0.42, 0.52, 0, Math.PI);
      ctx.lineTo(-0.66, -0.38);
      ctx.arc(-1.18, -0.42, 0.52, 0, Math.PI);
      ctx.closePath();
    };
    body(ctx, path, C.body, C.dark, -0.12);
    ctx.save(); ctx.beginPath(); path(); ctx.clip();
    ctx.fillStyle = C.accent; ctx.fillRect(-1.8, 0.02, 3.7, 0.09);
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(-1.72, 0.27); ctx.lineTo(-0.6, 0.27); ctx.moveTo(-0.52, 0.41); ctx.lineTo(0.32, 0.41); ctx.moveTo(0.52, 0.49); ctx.lineTo(1.18, 0.43);
    strokeC(ctx, tint(C.body, 0.45), 0.035);
    // door, handle, grill, lights
    ctx.beginPath(); rrect(ctx, -0.46, -0.3, 0.74, 0.66, 0.08); strokeC(ctx, shade(C.body, 0.35), 0.025);
    ctx.beginPath(); rrect(ctx, 0.06, 0.2, 0.16, 0.05, 0.02); fillC(ctx, C.trim);
    ctx.beginPath(); rrect(ctx, 1.62, -0.32, 0.2, 0.3, 0.04); fillC(ctx, C.trim);
    ctx.beginPath(); circ(ctx, 1.66, 0.14, 0.09); fillC(ctx, '#fff3b0'); ink(ctx, 0.03);
    ctx.beginPath(); rrect(ctx, -1.82, 0.02, 0.1, 0.18, 0.03); fillC(ctx, '#e8413a'); ink(ctx, 0.025);
    ctx.beginPath(); rrect(ctx, -1.95, -0.33, 0.24, 0.08, 0.04); fillC(ctx, '#8a8f99'); ink(ctx, 0.025);
    // windshield + wheel
    ctx.beginPath(); ctx.moveTo(0.47, 0.52); ctx.lineTo(0.31, 0.93); ctx.lineTo(0.22, 0.9); ctx.lineTo(0.37, 0.5); ctx.closePath();
    ctx.globalAlpha = 0.55; fillC(ctx, C.glass); ctx.globalAlpha = 1;
    tube(ctx, [[0.48, 0.5], [0.31, 0.94]], 0.05, C.trim);
    tube(ctx, [[0.44, 0.48], [0.3, 0.66]], 0.04, C.trim);
    ctx.save(); ctx.translate(0.3, 0.67); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 0.04, 0.14, 0, 0, TAU); strokeC(ctx, INK, 0.05);
    ctx.restore();
    for (const w of wl) drawWheel(ctx, w.x, w.y, w.r, w.a, C.rim, 5, true);
  },

  dart(ctx, d, wl, fx) {
    const C = d.colors, [rw, fw] = wl;
    // swingarm and rear shock
    tube(ctx, [[-0.08, -0.12], [rw.x, rw.y]], 0.09, C.trim);
    spring(ctx, -0.34, 0.32, (rw.x - 0.08) / 2 - 0.04, (rw.y - 0.12) / 2 + 0.02, C.accent, 0.06);
    drawWheel(ctx, rw.x, rw.y, rw.r, rw.a, C.rim, 8, true);
    drawWheel(ctx, fw.x, fw.y, fw.r, fw.a, C.rim, 8, true);
    // fork
    tube(ctx, [[0.5, 0.74], [fw.x, fw.y]], 0.07, '#c9ced6');
    tube(ctx, [[0.5, 0.74], [0.62, 0.42]], 0.1, C.trim);
    // front fender rides with the wheel
    ctx.beginPath(); ctx.arc(fw.x, fw.y, fw.r + 0.08, 0.15 * Math.PI, 0.75 * Math.PI); ctx.lineCap = 'round';
    strokeC(ctx, INK, 0.12); strokeC(ctx, C.body, 0.07);
    // frame, engine, exhaust
    tube(ctx, [[0.5, 0.74], [0.02, 0.3], [-0.08, -0.12]], 0.08, C.trim);
    ctx.beginPath(); rrect(ctx, -0.24, -0.32, 0.56, 0.4, 0.08); fillC(ctx, '#3b3d46'); ink(ctx);
    ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(-0.1 + k * 0.1, -0.2); ctx.lineTo(-0.1 + k * 0.1, 0.0); } strokeC(ctx, '#5c5f6b', 0.03);
    tube(ctx, [[0.28, -0.18], [0.36, -0.34], [-0.3, -0.3], [-0.62, 0.12]], 0.06, '#b8bec8');
    ctx.save(); ctx.translate(-0.72, 0.16); ctx.rotate(0.45);
    ctx.beginPath(); rrect(ctx, -0.18, -0.07, 0.36, 0.14, 0.06); fillC(ctx, '#c9ced6'); ink(ctx, 0.03);
    ctx.restore();
    // rear fender, side panel, seat, tank
    ctx.beginPath(); rpoly(ctx, [[-0.4, 0.34], [-1.12, 0.56, 0.04], [-1.0, 0.4], [-0.3, 0.18]], 0.06);
    fillC(ctx, C.body); ink(ctx);
    ctx.beginPath(); rpoly(ctx, [[-0.62, 0.38], [-0.06, 0.4], [0.06, 0.06], [-0.4, 0.06]], 0.05);
    fillC(ctx, C.body); ink(ctx);
    ctx.beginPath(); ctx.moveTo(-0.3, 0.3); ctx.lineTo(-0.12, 0.3); strokeC(ctx, C.accent, 0.08);
    drawDriver(ctx, d, fx);
    ctx.beginPath(); rpoly(ctx, [[-0.86, 0.42], [-0.2, 0.52], [0.06, 0.44], [0.0, 0.36], [-0.86, 0.36]], 0.06);
    fillC(ctx, '#23212a'); ink(ctx, 0.03);
    body(ctx, () => rpoly(ctx, [[-0.02, 0.36], [0.24, 0.6], [0.5, 0.62], [0.58, 0.44], [0.32, 0.28]], 0.07), C.body, C.dark, 0.42);
    ctx.beginPath(); ctx.moveTo(0.12, 0.5); ctx.lineTo(0.46, 0.58); strokeC(ctx, C.accent, 0.05);
    // number plate and bars
    ctx.save(); ctx.translate(0.66, 0.64); ctx.rotate(-0.55);
    ctx.beginPath(); ctx.ellipse(0, 0, 0.1, 0.16, 0, 0, TAU); fillC(ctx, '#f7f7f2'); ink(ctx, 0.03);
    ctx.restore();
    tube(ctx, [[0.44, 0.9], [0.58, 0.86]], 0.05, INK);
  },

  tractor(ctx, d, wl, fx) {
    const C = d.colors, [rw, fw] = wl;
    // roll frame and seat
    tube(ctx, [[-1.28, 0.3], [-1.2, 1.46], [-1.08, 1.54], [-0.98, 1.52]], 0.08, C.trim);
    // front axle bracket
    tube(ctx, [[1.0, -0.2], [fw.x, fw.y]], 0.1, C.trim);
    drawWheel(ctx, fw.x, fw.y, fw.r, fw.a, C.rim, 5, true);
    // exhaust stack
    tube(ctx, [[0.72, 0.4], [0.72, 1.14]], 0.09, '#5e6068');
    ctx.beginPath(); rpoly(ctx, [[0.64, 1.1], [0.8, 1.1], [0.84, 1.25], [0.66, 1.2]], 0.01); fillC(ctx, '#3d3f46'); ink(ctx, 0.03);
    drawWheel(ctx, rw.x, rw.y, rw.r, rw.a, C.rim, 6, true);
    // hood / engine block
    const hood = () => rpoly(ctx, [[-0.3, -0.28], [1.7, -0.28], [1.76, 0.4], [1.5, 0.5], [-0.3, 0.5]], 0.1);
    body(ctx, hood, C.body, C.dark, -0.02);
    ctx.beginPath(); ctx.moveTo(-0.2, 0.46); ctx.lineTo(1.46, 0.46); strokeC(ctx, tint(C.body, 0.45), 0.035);
    ctx.beginPath(); ctx.moveTo(-0.25, 0.2); ctx.lineTo(1.58, 0.2); strokeC(ctx, C.accent, 0.07);
    ctx.beginPath(); rrect(ctx, 1.58, -0.18, 0.2, 0.52, 0.05); fillC(ctx, C.trim);
    ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(1.62, -0.08 + k * 0.12); ctx.lineTo(1.74, -0.08 + k * 0.12); } strokeC(ctx, '#6b6670', 0.03);
    ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(0.3 + k * 0.22, -0.05); ctx.lineTo(0.42 + k * 0.22, 0.12); } strokeC(ctx, C.dark, 0.05);
    ctx.beginPath(); rrect(ctx, 1.78, -0.42, 0.14, 0.4, 0.03); fillC(ctx, '#3d3f46'); ink(ctx, 0.03);
    ctx.beginPath(); circ(ctx, 1.6, 0.6, 0.08); fillC(ctx, '#fff3b0'); ink(ctx, 0.03);
    // rear fender with the seat on top
    ctx.beginPath();
    ctx.arc(-0.85, -0.34, 1.02, 0.1 * Math.PI, 0.95 * Math.PI);
    ctx.arc(-0.85, -0.34, 0.9, 0.95 * Math.PI, 0.1 * Math.PI, true);
    ctx.closePath(); fillC(ctx, C.body); ink(ctx);
    ctx.beginPath(); ctx.arc(-0.85, -0.34, 0.97, 0.25 * Math.PI, 0.7 * Math.PI); strokeC(ctx, tint(C.body, 0.4), 0.035);
    ctx.beginPath(); rrect(ctx, -0.98, 0.58, 0.5, 0.14, 0.06); fillC(ctx, '#23212a');
    drawDriver(ctx, d, fx);
    tube(ctx, [[0.02, 0.48], [-0.12, 0.92]], 0.045, C.trim);
    ctx.save(); ctx.translate(-0.13, 0.95); ctx.rotate(-0.2);
    ctx.beginPath(); ctx.ellipse(0, 0, 0.18, 0.05, 0, 0, TAU); strokeC(ctx, INK, 0.05);
    ctx.restore();
  },

  buggy(ctx, d, wl, fx) {
    const C = d.colors, [rw, fw] = wl;
    spring(ctx, -0.95, 0.32, rw.x, rw.y, C.accent, 0.07);
    spring(ctx, 0.95, 0.3, fw.x, fw.y, C.accent, 0.07);
    drawWheel(ctx, rw.x, rw.y, rw.r, rw.a, C.rim, 6, true);
    drawWheel(ctx, fw.x, fw.y, fw.r, fw.a, C.rim, 6, true);
    // engine and air filter
    ctx.beginPath(); rrect(ctx, -1.72, -0.2, 0.68, 0.56, 0.08); fillC(ctx, '#4a4d57'); ink(ctx);
    ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(-1.62 + k * 0.14, -0.1); ctx.lineTo(-1.62 + k * 0.14, 0.24); } strokeC(ctx, '#666a76', 0.035);
    ctx.beginPath(); rrect(ctx, -1.5, 0.34, 0.3, 0.2, 0.08); fillC(ctx, C.accent); ink(ctx, 0.035);
    tube(ctx, [[-1.62, 0.2], [-1.74, 0.3]], 0.07, '#b8bec8');
    drawDriver(ctx, d, fx);
    // tub and nose
    body(ctx, () => rpoly(ctx, [[-1.08, -0.3], [0.7, -0.3], [0.8, 0.14], [-1.02, 0.22]], 0.08), C.body, C.dark, -0.1);
    body(ctx, () => rpoly(ctx, [[0.6, -0.32], [1.8, -0.2], [1.84, 0.04], [0.72, 0.26]], 0.08), C.body, C.dark, -0.12);
    ctx.beginPath(); ctx.moveTo(-0.98, 0.18); ctx.lineTo(0.74, 0.11); ctx.moveTo(0.78, 0.23); ctx.lineTo(1.78, 0.03); strokeC(ctx, tint(C.body, 0.45), 0.035);
    ctx.beginPath(); ctx.moveTo(-0.9, -0.08); ctx.lineTo(0.6, -0.08); strokeC(ctx, C.accent, 0.06);
    // cage
    tube(ctx, [[-1.6, -0.22], [-1.2, 0.5], [-0.42, 1.06], [0.45, 0.88], [0.92, 0.24], [1.76, 0.0]], 0.07, C.trim);
    tube(ctx, [[-0.42, 1.06], [-0.92, 0.22]], 0.06, C.trim);
    for (let k = 0; k < 3; k++) {
      ctx.beginPath(); rrect(ctx, -0.32 + k * 0.2, 1.04 - k * 0.04, 0.14, 0.1, 0.03); fillC(ctx, '#fff3b0'); ink(ctx, 0.025);
    }
  },

  goliath(ctx, d, wl, fx) {
    const C = d.colors, [rw, fw] = wl;
    tube(ctx, [[0, -0.3], [rw.x, rw.y]], 0.1, C.trim);
    tube(ctx, [[0, -0.3], [fw.x, fw.y]], 0.1, C.trim);
    spring(ctx, -1.2, 0.05, rw.x, rw.y + 0.1, C.accent, 0.09);
    spring(ctx, 1.2, 0.05, fw.x, fw.y + 0.1, C.accent, 0.09);
    drawWheel(ctx, rw.x, rw.y, rw.r, rw.a, C.rim, 6, true);
    drawWheel(ctx, fw.x, fw.y, fw.r, fw.a, C.rim, 6, true);
    tube(ctx, [[-0.52, 0.5], [-0.54, 1.12], [-0.44, 1.22], [0.42, 1.08], [0.5, 0.66]], 0.08, C.trim);
    drawDriver(ctx, d, fx);
    const path = () => {
      ctx.moveTo(-1.95, -0.22);
      ctx.lineTo(-1.98, 0.36);
      ctx.lineTo(-0.6, 0.36);
      ctx.lineTo(-0.6, 0.52);
      ctx.lineTo(0.32, 0.52);
      ctx.lineTo(0.5, 0.58);
      ctx.lineTo(1.4, 0.5);
      ctx.quadraticCurveTo(1.9, 0.44, 1.98, 0.2);
      ctx.lineTo(2.0, -0.22);
      ctx.closePath();
    };
    body(ctx, path, C.body, C.dark, 0.02);
    ctx.save(); ctx.beginPath(); path(); ctx.clip();
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const x = 0.4 + k * 0.32;
      ctx.moveTo(x - 0.25, -0.1); ctx.quadraticCurveTo(x - 0.05, 0.05, x + 0.12, 0.3 - k * 0.02);
      ctx.quadraticCurveTo(x + 0.05, 0.08, x + 0.1, -0.1);
    }
    fillC(ctx, C.accent);
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(-1.94, 0.33); ctx.lineTo(-0.64, 0.33); ctx.moveTo(-0.56, 0.49); ctx.lineTo(0.3, 0.49); ctx.moveTo(0.54, 0.55); ctx.lineTo(1.38, 0.47); strokeC(ctx, tint(C.body, 0.45), 0.035);
    ctx.beginPath(); rrect(ctx, -0.5, -0.12, 0.76, 0.56, 0.08); strokeC(ctx, shade(C.body, 0.35), 0.025);
    // fender flares
    for (const x of [-1.38, 1.38]) {
      ctx.beginPath(); ctx.arc(x, -0.5, 1.06, 0.12 * Math.PI, 0.88 * Math.PI); ctx.lineCap = 'butt';
      strokeC(ctx, INK, 0.22); strokeC(ctx, '#3b3646', 0.14);
    }
    ctx.beginPath(); circ(ctx, 1.9, 0.18, 0.09); fillC(ctx, '#fff3b0'); ink(ctx, 0.03);
    ctx.beginPath(); rrect(ctx, -2.04, 0.04, 0.1, 0.2, 0.03); fillC(ctx, '#e8413a'); ink(ctx, 0.025);
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); rrect(ctx, -0.36 + k * 0.18, 1.16 - k * 0.035, 0.13, 0.1, 0.03); fillC(ctx, '#fff3b0'); ink(ctx, 0.025);
    }
    ctx.beginPath(); ctx.moveTo(0.5, 0.58); ctx.lineTo(0.36, 0.98); ctx.lineTo(0.27, 0.96); ctx.lineTo(0.4, 0.56); ctx.closePath();
    ctx.globalAlpha = 0.55; fillC(ctx, C.glass); ctx.globalAlpha = 1;
  },
};

// Draw a vehicle given its chassis pose and wheel poses in world space.
function drawVehicle(ctx, def, ch, wheels, fx) {
  ctx.save();
  ctx.translate(ch.x, ch.y);
  ctx.rotate(ch.a);
  const c = Math.cos(-ch.a), s = Math.sin(-ch.a);
  const wl = wheels.map(w => {
    const dx = w.x - ch.x, dy = w.y - ch.y;
    return { x: c * dx - s * dy, y: s * dx + c * dy, a: w.a - ch.a, r: w.r };
  });
  ctx.lineJoin = 'round';
  VEHICLE_ART[def.id](ctx, def, wl, fx);
  ctx.restore();
}

// ---------------------------------------------------------------- pickups
const COIN_STYLE = {
  5: ['#e0955a', '#a85d2a'], 10: ['#dfe4ea', '#8f9aa8'], 20: ['#ffd447', '#cf9418'],
  40: ['#53dccb', '#1d9786'], 75: ['#ff6b81', '#c42c4a'],
};
function drawCoin(ctx, x, y, v, t, r) {
  r = r || 0.38;
  const [c, d] = COIN_STYLE[v] || COIN_STYLE[20];
  const sx = 0.2 + 0.8 * Math.abs(Math.cos(t * 2.4));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, 1);
  ctx.beginPath(); circ(ctx, 0, 0, r); fillC(ctx, d); ink(ctx, 0.04 / sx);
  ctx.beginPath(); circ(ctx, -0.02, 0.02, r * 0.8); fillC(ctx, c);
  drawStarFlat(ctx, -0.02, 0.0, r * 0.45, d);
  ctx.beginPath(); ctx.arc(-0.02, 0.02, r * 0.62, 0.6 * Math.PI, 0.95 * Math.PI); strokeC(ctx, tint(c, 0.6), 0.05);
  ctx.restore();
}
function drawStarFlat(ctx, x, y, r, c) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const an = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
  }
  ctx.closePath(); fillC(ctx, c);
}
function drawFuel(ctx, x, y, t) {
  const bob = Math.sin(t * 3) * 0.08;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.beginPath(); circ(ctx, 0, 0, 0.95); ctx.fillStyle = 'rgba(255,220,120,0.22)'; ctx.fill();
  ctx.rotate(-0.08);
  // handle
  ctx.beginPath(); rrect(ctx, -0.22, 0.38, 0.4, 0.2, 0.08); strokeC(ctx, INK, 0.12); strokeC(ctx, '#3a3440', 0.06);
  // spout
  ctx.beginPath(); rrect(ctx, 0.12, 0.36, 0.18, 0.22, 0.04); fillC(ctx, '#ffd23f'); ink(ctx, 0.035);
  body(ctx, () => rrect(ctx, -0.34, -0.46, 0.68, 0.88, 0.1), '#ef4a3a', '#c2302a', -0.18);
  ctx.beginPath(); ctx.moveTo(-0.22, -0.34); ctx.lineTo(0.22, 0.26); ctx.moveTo(0.22, -0.34); ctx.lineTo(-0.22, 0.26); strokeC(ctx, '#b32820', 0.06);
  ctx.beginPath(); rrect(ctx, -0.34, -0.1, 0.68, 0.16, 0.02); fillC(ctx, '#ffd23f');
  ctx.beginPath(); ctx.moveTo(-0.27, 0.34); ctx.lineTo(-0.27, -0.3); strokeC(ctx, '#ff8a7c', 0.05);
  ctx.restore();
}

// ---------------------------------------------------------------- scenery
function trunk(ctx, w, h, c) { ctx.beginPath(); rrect(ctx, -w / 2, -0.2, w, h + 0.2, w * 0.3); fillC(ctx, c); ink(ctx, 0.04); }
function blob(ctx, pts, base, dark, light) {
  ctx.beginPath(); for (const [x, y, r] of pts) circ(ctx, x, y, r + 0.05); fillC(ctx, INK);
  ctx.beginPath(); for (const [x, y, r] of pts) circ(ctx, x, y, r); fillC(ctx, base);
  ctx.save(); ctx.beginPath(); for (const [x, y, r] of pts) circ(ctx, x, y, r); ctx.clip();
  ctx.beginPath(); for (const [x, y, r] of pts) circ(ctx, x + r * 0.35, y - r * 0.45, r * 0.95); fillC(ctx, dark);
  ctx.beginPath(); for (const [x, y, r] of pts) circ(ctx, x - r * 0.3, y + r * 0.35, r * 0.45); fillC(ctx, light);
  ctx.restore();
}
function spikes(ctx, pts, c) {
  ctx.beginPath(); rpoly(ctx, pts, 0.03); fillC(ctx, c); ink(ctx, 0.04);
}

const DECOR = {
  tree(ctx, d, t) {
    trunk(ctx, 0.32, 1.6, '#7a4f2e');
    const k = d.v > 0.5 ? 1 : 0.85;
    blob(ctx, [[0, 2.3 * k, 1.0], [-0.75, 1.7 * k, 0.75], [0.75, 1.75 * k, 0.8], [0.1, 1.55 * k, 0.8]], '#4fa64a', '#3a8238', '#7ccc5e');
  },
  pine(ctx, d) {
    trunk(ctx, 0.26, 0.8, '#6b4329');
    for (let k = 0; k < 3; k++) {
      const y = 0.6 + k * 0.85, w = 1.25 - k * 0.3;
      spikes(ctx, [[-w, y], [0, y + 1.3], [w, y]], k % 2 ? '#2f7a45' : '#348a4c');
    }
  },
  snowpine(ctx, d) {
    trunk(ctx, 0.26, 0.8, '#6b4329');
    for (let k = 0; k < 3; k++) {
      const y = 0.6 + k * 0.85, w = 1.25 - k * 0.3;
      spikes(ctx, [[-w, y], [0, y + 1.3], [w, y]], '#2f6b56');
      ctx.beginPath(); rpoly(ctx, [[-w * 0.55, y + 0.55], [0, y + 1.3], [w * 0.55, y + 0.55], [w * 0.2, y + 0.7], [-w * 0.2, y + 0.6]], 0.04); fillC(ctx, '#ffffff');
    }
  },
  bush(ctx) { blob(ctx, [[-0.4, 0.35, 0.45], [0.25, 0.45, 0.55], [0.75, 0.3, 0.35]], '#58b04e', '#3e8a3b', '#8ad66b'); },
  flowers(ctx, d) {
    const cols = ['#ff5d73', '#ffd23f', '#ffffff', '#b66dff'];
    for (let k = 0; k < 5; k++) {
      const x = -0.6 + k * 0.3, h = 0.3 + ((k * 37 + d.v * 100) % 7) / 20;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); strokeC(ctx, '#3e8a3b', 0.05);
      ctx.beginPath(); circ(ctx, x, h, 0.09); fillC(ctx, cols[(k + Math.floor(d.v * 4)) % 4]); ink(ctx, 0.02);
    }
  },
  rock(ctx, d, t, st) {
    const c = st.ground.stone;
    body(ctx, () => rpoly(ctx, [[-0.7, -0.1], [-0.55, 0.4], [-0.1, 0.62], [0.45, 0.5], [0.75, -0.1]], 0.12), tint(c, 0.15), shade(c, 0.2), 0.2);
    ctx.beginPath(); ctx.moveTo(-0.45, 0.38); ctx.lineTo(-0.1, 0.55); strokeC(ctx, tint(c, 0.45), 0.05);
  },
  moonrock(ctx) {
    body(ctx, () => rpoly(ctx, [[-0.8, -0.1], [-0.6, 0.35], [0.0, 0.55], [0.6, 0.4], [0.85, -0.1]], 0.15), '#9a9cad', '#727486', 0.18);
    ctx.beginPath(); circ(ctx, 0.1, 0.25, 0.1); circ(ctx, -0.35, 0.15, 0.06); fillC(ctx, '#7f8193');
  },
  obsidian(ctx) {
    spikes(ctx, [[-0.5, -0.1], [-0.35, 0.7], [-0.1, 0.3], [0.15, 1.0], [0.45, -0.1]], '#2a2230');
    ctx.beginPath(); ctx.moveTo(-0.3, 0.5); ctx.lineTo(-0.2, 0.25); ctx.moveTo(0.12, 0.8); ctx.lineTo(0.2, 0.3); strokeC(ctx, '#8d7aa6', 0.05);
  },
  fence(ctx) {
    ctx.beginPath(); rrect(ctx, -1.2, 0.35, 2.4, 0.13, 0.03); rrect(ctx, -1.2, 0.75, 2.4, 0.13, 0.03); fillC(ctx, '#c58d55'); ink(ctx, 0.03);
    for (const x of [-1.0, 0, 1.0]) { ctx.beginPath(); rrect(ctx, x - 0.08, -0.2, 0.16, 1.25, 0.04); fillC(ctx, '#a8713f'); ink(ctx, 0.03); }
  },
  hay(ctx) {
    body(ctx, () => rrect(ctx, -0.7, -0.1, 1.4, 1.05, 0.35), '#e9c35a', '#c99c34', 0.35);
    ctx.beginPath(); ctx.arc(0.35, 0.42, 0.3, 0, TAU * 0.8); ctx.arc(0.35, 0.42, 0.15, TAU * 0.8, 0, true); strokeC(ctx, '#b88a2a', 0.04);
  },
  windmill(ctx, d, t) {
    ctx.beginPath(); rpoly(ctx, [[-0.6, -0.2], [-0.25, 4.2], [0.25, 4.2], [0.6, -0.2]], 0.05); fillC(ctx, '#ece4d6'); ink(ctx, 0.04);
    ctx.beginPath(); ctx.moveTo(-0.45, 0.8); ctx.lineTo(0.42, 2.4); ctx.moveTo(0.45, 0.8); ctx.lineTo(-0.42, 2.4); strokeC(ctx, '#bfb4a1', 0.04);
    ctx.save(); ctx.translate(0, 4.25); ctx.rotate(-t * 1.2 + d.v * 6);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(TAU / 4);
      ctx.beginPath(); rrect(ctx, 0.1, -0.16, 1.9, 0.32, 0.05); fillC(ctx, '#f7f2e8'); ink(ctx, 0.035);
    }
    ctx.beginPath(); circ(ctx, 0, 0, 0.18); fillC(ctx, '#e8413a'); ink(ctx, 0.03);
    ctx.restore();
  },
  cactus(ctx, d) {
    for (const [x, y, w, h] of [[0, -0.2, 0.42, 1.0], [-0.42, 0.1, 0.36, 0.55], [0.42, 0.0, 0.32, 0.45]]) {
      body(ctx, () => rrect(ctx, x - w / 2, y, w, h, w / 2), '#4fa458', '#3a7e45', y + h * 0.4);
    }
    ctx.beginPath(); circ(ctx, 0, 0.82, 0.08); fillC(ctx, '#ff6b81');
  },
  saguaro(ctx) {
    const c = '#4a9a52', dk = '#357843';
    tube(ctx, [[0, -0.2], [0, 2.8]], 0.4, c);
    tube(ctx, [[0, 1.0], [-0.6, 1.0], [-0.6, 1.9]], 0.28, c);
    tube(ctx, [[0, 1.5], [0.55, 1.5], [0.55, 2.2]], 0.26, c);
    ctx.beginPath(); ctx.moveTo(0.08, 0.1); ctx.lineTo(0.08, 2.7); strokeC(ctx, dk, 0.05);
  },
  skull(ctx) {
    ctx.beginPath(); ctx.moveTo(-0.5, 0.45); ctx.quadraticCurveTo(-0.7, 0.75, -0.95, 0.7); ctx.moveTo(0.5, 0.45); ctx.quadraticCurveTo(0.7, 0.75, 0.95, 0.7);
    ctx.lineCap = 'round'; strokeC(ctx, INK, 0.14); strokeC(ctx, '#f3ead8', 0.08);
    body(ctx, () => rpoly(ctx, [[-0.45, 0.55], [0.45, 0.55], [0.3, 0.0], [0.12, -0.12], [-0.12, -0.12], [-0.3, 0.0]], 0.1), '#f3ead8', '#d8ccb4', 0.12);
    ctx.beginPath(); circ(ctx, -0.17, 0.32, 0.09); circ(ctx, 0.17, 0.32, 0.09); fillC(ctx, INK);
  },
  bones(ctx, d) {
    for (const [x, y, a] of [[-0.3, 0.05, 0.3], [0.35, 0.08, -0.5]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.beginPath(); rrect(ctx, -0.35, -0.05, 0.7, 0.1, 0.05); circ(ctx, -0.36, 0.05, 0.07); circ(ctx, -0.36, -0.05, 0.07); circ(ctx, 0.36, 0.05, 0.07); circ(ctx, 0.36, -0.05, 0.07);
      fillC(ctx, '#efe6d2'); ink(ctx, 0.025);
      ctx.restore();
    }
  },
  tumbleweed(ctx, d, t) {
    ctx.save(); ctx.translate(0, 0.45); ctx.rotate(t * 0.5 + d.v * 9);
    ctx.beginPath();
    for (let k = 0; k < 14; k++) { const a = k * 2.4; ctx.moveTo(Math.cos(a) * 0.45, Math.sin(a) * 0.45); ctx.quadraticCurveTo(0, 0, Math.cos(a + 2) * 0.42, Math.sin(a + 2) * 0.42); }
    strokeC(ctx, '#7a5a34', 0.05);
    ctx.beginPath(); circ(ctx, 0, 0, 0.45); strokeC(ctx, '#9a7444', 0.04);
    ctx.restore();
  },
  snowman(ctx, d) {
    for (const [y, r] of [[0.4, 0.5], [1.15, 0.36], [1.68, 0.26]]) { body(ctx, () => circ(ctx, 0, y, r), '#ffffff', '#d4e3f1', y - r * 0.2); }
    ctx.beginPath(); circ(ctx, 0.08, 1.74, 0.04); circ(ctx, -0.1, 1.74, 0.04); fillC(ctx, INK);
    ctx.beginPath(); ctx.moveTo(0.05, 1.66); ctx.lineTo(0.42, 1.62); ctx.lineTo(0.05, 1.6); fillC(ctx, '#ff8a3d');
    ctx.beginPath(); ctx.moveTo(0.3, 1.2); ctx.lineTo(0.8, 1.45); ctx.moveTo(-0.3, 1.2); ctx.lineTo(-0.75, 1.5); strokeC(ctx, '#6b4329', 0.05);
    ctx.beginPath(); rrect(ctx, -0.22, 1.88, 0.44, 0.36, 0.04); rrect(ctx, -0.34, 1.86, 0.68, 0.08, 0.03); fillC(ctx, '#2a2633');
    ctx.beginPath(); rrect(ctx, -0.25, 1.38, 0.5, 0.1, 0.04); fillC(ctx, '#e8413a');
  },
  crystal(ctx) {
    spikes(ctx, [[-0.4, -0.1], [-0.3, 0.6], [-0.15, 0.2]], '#a8e3f7');
    spikes(ctx, [[-0.2, -0.1], [0.0, 1.1], [0.2, -0.1]], '#c9efff');
    spikes(ctx, [[0.1, -0.1], [0.35, 0.7], [0.45, -0.1]], '#93d6f0');
    ctx.beginPath(); ctx.moveTo(-0.05, 0.1); ctx.lineTo(-0.02, 0.85); strokeC(ctx, '#ffffff', 0.04);
  },
  igloo(ctx) {
    body(ctx, () => { ctx.moveTo(-1.4, -0.1); ctx.arc(0, -0.1, 1.4, Math.PI, 0, true); ctx.closePath(); }, '#f4f9fe', '#cfe0ef', 0.4);
    ctx.beginPath();
    for (const y of [0.35, 0.75]) { ctx.moveTo(-Math.sqrt(1.96 - (y + 0.1) ** 2), y); ctx.lineTo(Math.sqrt(1.96 - (y + 0.1) ** 2), y); }
    strokeC(ctx, '#bcd2e6', 0.04);
    ctx.beginPath(); ctx.moveTo(0.3, -0.1); ctx.arc(0.75, -0.1, 0.45, Math.PI, 0, true); ctx.closePath(); fillC(ctx, '#2f4d6b'); ink(ctx, 0.035);
  },
  flag(ctx, d, t) {
    tube(ctx, [[0, -0.2], [0, 2.2]], 0.06, '#d7dde5');
    ctx.beginPath(); ctx.moveTo(0.03, 2.15);
    for (let k = 0; k <= 6; k++) ctx.lineTo(0.03 + k * 0.14, 2.0 + Math.sin(t * 6 + k) * 0.05 - k * 0.02);
    for (let k = 6; k >= 0; k--) ctx.lineTo(0.03 + k * 0.14, 1.62 + Math.sin(t * 6 + k) * 0.05 + k * 0.03);
    ctx.closePath(); fillC(ctx, '#e8413a'); ink(ctx, 0.03);
  },
  pennant(ctx, d, t) {
    tube(ctx, [[0, -0.2], [0, 2.0]], 0.05, '#d7dde5');
    ctx.beginPath(); ctx.moveTo(0.03, 1.95); ctx.lineTo(0.9, 1.75); ctx.lineTo(0.03, 1.5); ctx.closePath(); fillC(ctx, '#ff8a3d'); ink(ctx, 0.03);
  },
  antenna(ctx, d, t) {
    tube(ctx, [[0, -0.2], [0, 3.0]], 0.07, '#b9bfca');
    ctx.beginPath(); ctx.moveTo(-0.5, -0.1); ctx.lineTo(0, 1.6); ctx.lineTo(0.5, -0.1); strokeC(ctx, '#8e94a1', 0.04);
    ctx.beginPath(); circ(ctx, 0, 3.05, 0.12); fillC(ctx, (t + d.v * 3) % 1.2 < 0.6 ? '#ff4d4d' : '#6b2a2a'); ink(ctx, 0.03);
  },
  dish(ctx) {
    tube(ctx, [[0, -0.2], [0.1, 1.2]], 0.12, '#9aa1ad');
    ctx.save(); ctx.translate(0.1, 1.4); ctx.rotate(0.5);
    body(ctx, () => { ctx.moveTo(-0.9, 0); ctx.quadraticCurveTo(0, -0.7, 0.9, 0); ctx.closePath(); }, '#e6e9ef', '#b7bdc9', -0.2);
    tube(ctx, [[0, -0.3], [0, 0.6]], 0.04, '#9aa1ad');
    ctx.beginPath(); circ(ctx, 0, 0.65, 0.08); fillC(ctx, '#ff8a3d'); ink(ctx, 0.025);
    ctx.restore();
  },
  lander(ctx) {
    tube(ctx, [[-0.9, -0.1], [-0.55, 0.7]], 0.07, '#b9bfca');
    tube(ctx, [[0.9, -0.1], [0.55, 0.7]], 0.07, '#b9bfca');
    body(ctx, () => rpoly(ctx, [[-0.75, 0.5], [0.75, 0.5], [0.75, 1.1], [-0.75, 1.1]], 0.06), '#e2b44a', '#b98a2a', 0.7);
    body(ctx, () => rpoly(ctx, [[-0.5, 1.1], [0.5, 1.1], [0.55, 1.7], [0.0, 1.95], [-0.55, 1.7]], 0.08), '#e6e9ef', '#b7bdc9', 1.35);
    ctx.beginPath(); circ(ctx, 0.15, 1.5, 0.16); fillC(ctx, '#2f4d6b'); ink(ctx, 0.03);
  },
  deadtree(ctx, d) {
    tube(ctx, [[0, -0.2], [0.05, 1.8], [0.3, 2.6]], 0.2, '#3a2a28');
    tube(ctx, [[0.04, 1.2], [-0.55, 1.8], [-0.7, 2.2]], 0.1, '#3a2a28');
    tube(ctx, [[0.06, 1.6], [0.55, 1.95]], 0.08, '#3a2a28');
  },
  vent(ctx, d, t) {
    body(ctx, () => rpoly(ctx, [[-1.0, -0.15], [-0.3, 0.75], [0.3, 0.75], [1.0, -0.15]], 0.1), '#45302f', '#2f201f', 0.3);
    ctx.beginPath(); ctx.ellipse(0, 0.75, 0.32, 0.1, 0, 0, TAU); fillC(ctx, '#ff8a2e');
    ctx.beginPath(); ctx.ellipse(0, 0.78, 0.18, 0.05, 0, 0, TAU); fillC(ctx, '#ffd26b');
    const g = 0.5 + 0.5 * Math.sin(t * 3 + d.v * 9);
    ctx.globalAlpha = 0.25 + 0.2 * g; ctx.beginPath(); circ(ctx, 0, 1.0, 0.6); fillC(ctx, '#ff7a2e'); ctx.globalAlpha = 1;
  },
  sign(ctx, d) {
    tube(ctx, [[0, -0.2], [0, 1.3]], 0.12, '#8a5a34');
    ctx.beginPath(); rrect(ctx, -0.7, 1.15, 1.4, 0.62, 0.1); fillC(ctx, '#f2e2c4'); ink(ctx, 0.04);
    worldText(ctx, d.text, 0, 1.46, 0.42, '#5a3b22');
  },
  arch(ctx, d, t, st, best) {
    for (const x of [-2.6, 2.6]) tube(ctx, [[x, -0.3], [x, 3.7]], 0.16, '#e9edf2');
    ctx.save(); ctx.translate(0, 3.4);
    ctx.beginPath(); rrect(ctx, -2.8, -0.45, 5.6, 0.9, 0.12); fillC(ctx, '#ffffff'); ink(ctx, 0.05);
    for (let k = 0; k < 14; k++) { ctx.fillStyle = k % 2 ? '#2a2633' : '#ffffff'; ctx.fillRect(-2.8 + k * 0.4, 0.3, 0.4, 0.15); ctx.fillStyle = k % 2 ? '#ffffff' : '#2a2633'; ctx.fillRect(-2.8 + k * 0.4, -0.45, 0.4, 0.15); }
    worldText(ctx, d.text, 0, 0.0, 0.5, '#2a2633');
    ctx.restore();
  },
  start(ctx) {
    for (const x of [-2.4, 2.4]) tube(ctx, [[x, -0.3], [x, 3.5]], 0.16, '#e9edf2');
    ctx.save(); ctx.translate(0, 3.2);
    ctx.beginPath(); rrect(ctx, -2.6, -0.45, 5.2, 0.9, 0.12); fillC(ctx, '#ff5a36'); ink(ctx, 0.05);
    worldText(ctx, 'START', 0, 0.0, 0.6, '#ffffff');
    ctx.restore();
  },
};

function drawBestFlag(ctx, x, y, t) {
  tube(ctx, [[x, y - 0.2], [x, y + 2.8]], 0.08, '#f2f2f2');
  ctx.beginPath(); ctx.moveTo(x + 0.04, y + 2.75);
  for (let k = 0; k <= 6; k++) ctx.lineTo(x + 0.04 + k * 0.22, y + 2.62 + Math.sin(t * 5 + k) * 0.06 - k * 0.015);
  for (let k = 6; k >= 0; k--) ctx.lineTo(x + 0.04 + k * 0.22, y + 2.05 + Math.sin(t * 5 + k) * 0.06 + k * 0.03);
  ctx.closePath(); fillC(ctx, '#ffd23f'); ink(ctx, 0.04);
  worldText(ctx, 'Best', x + 0.7, y + 2.38, 0.32, '#2a2633');
}
