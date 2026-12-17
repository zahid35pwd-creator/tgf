"use strict";
/* Slide Table: the shared core (world, physics, storage, sound, drawing, input, game loop).
   The rules of each game live in shuffle.js and bowl.js; the menus live in ui.js. */

const W = 300, L = 1000, PR = 9, BR = 15;
const START_Y = 905, LAUNCH_LINE = 850, DT = 1 / 120, MAX_ANGLE = 0.32;
const TEAM = ["#3d8fe0", "#e0533d"];
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MODES = {};   // filled in by shuffle.js and bowl.js

const LEVELS = [
  { id:1, name:"Rookie Rex",    emoji:"🐣", desc:"Just learning",           tries:5,  angErr:0.034,  powErr:0.10,  blunder:0.20 },
  { id:2, name:"Lucky Lou",     emoji:"🍀", desc:"More luck than skill",    tries:8,  angErr:0.026,  powErr:0.08,  blunder:0.12 },
  { id:3, name:"Steady Sam",    emoji:"🙂", desc:"Keeps it simple",         tries:12, angErr:0.019,  powErr:0.06,  blunder:0.07 },
  { id:4, name:"Pro Paula",     emoji:"🎯", desc:"Smart and steady",        tries:20, angErr:0.013,  powErr:0.045, blunder:0.04 },
  { id:5, name:"Ace Ava",       emoji:"⚡", desc:"Loves knocking you off",  tries:30, angErr:0.009,  powErr:0.032, blunder:0.02 },
  { id:6, name:"Champ Charlie", emoji:"👑", desc:"Rarely misses",           tries:44, angErr:0.006,  powErr:0.022, blunder:0.01 },
  { id:7, name:"Master Mo",     emoji:"🧘", desc:"The final boss",          tries:64, angErr:0.0035, powErr:0.014, blunder:0 },
];
const FRIEND = { id:0, name:"Friend", emoji:"🧑", desc:"Pass-and-play", human:true };

const SKINS = [
  { id:"classic", name:"Classic", req:"Free",                       ok:() => true },
  { id:"chrome",  name:"Chrome",  req:"Play a game",                ok:s => s.played >= 1 },
  { id:"walnut",  name:"Walnut",  req:"Win 2 games",                ok:s => s.won >= 2 },
  { id:"neon",    name:"Neon",    req:"3 hangers or 5 strikes",     ok:s => s.hangers >= 3 || s.strikes >= 5 },
  { id:"galaxy",  name:"Galaxy",  req:"Beat Ace Ava",               ok:s => s.beaten >= 5 },
  { id:"gold",    name:"Gold",    req:"Beat Master Mo",             ok:s => s.beaten >= 7 },
];
const unlockedSkins = () => SKINS.filter(k => k.ok(S)).map(k => k.id);
const cpuSkin = lv => lv >= 7 ? "gold" : lv >= 5 ? "galaxy" : lv >= 3 ? "chrome" : "classic";

// ---------- Storage ----------
const DEFAULTS = { played:0, won:0, beaten:0, strikes:0, hangers:0, bestBowl:0, shutouts:0,
  mode:"shuffle", level:1, skin:"classic", style:"sling", sens:1, streaks:true, sound:true, vibe:true, target:15 };
let S = load();
function load() {
  let s = {};
  try {
    s = JSON.parse(localStorage.getItem("slidetable") || "null");
    if (!s) {   // carry over the record from the first version of the app
      const o = JSON.parse(localStorage.getItem("pinslide") || "{}");
      s = { played:o.played || 0, won:o.won || 0, strikes:o.strikes || 0, bestBowl:o.best || 0 };
    }
  } catch { s = {}; }
  return Object.assign({}, DEFAULTS, s);
}
function save() { try { localStorage.setItem("slidetable", JSON.stringify(S)); } catch {} }

// ---------- Physics ----------
const KINDS = {
  pin:  { r:PR, m:1,   dec:700 },
  ball: { r:BR, m:2.5, dec:250 },   // the heavy puck of Pin Bowl
  puck: { r:BR, m:1,   dec:250 },   // shuffleboard weights
};
function mk(kind, x, y, owner = -1, skin = "classic") {
  const k = KINDS[kind];
  return { kind, x, y, vx:0, vy:0, r:k.r, m:k.m, dec:k.dec, owner, skin, down:false, gone:false, fall:0, trail:[] };
}
const clone = b => Object.assign({}, b, { trail:[] });

function step(bodies) {
  for (const b of bodies) {
    if (b.gone) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp - b.dec * DT) * 0.9985;
      if (ns < 2) b.vx = b.vy = 0; else { b.vx *= ns / sp; b.vy *= ns / sp; }
      b.x += b.vx * DT; b.y += b.vy * DT;
    }
    if (b.x < 0 || b.x > W || b.y < 0 || b.y > L) { b.gone = true; b.vx = b.vy = 0; if (b.kind === "pin") b.down = true; }
  }
  let hit = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]; if (a.gone) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]; if (b.gone) continue;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ia = 1 / a.m, ib = 1 / b.m, over = rr - d;
      a.x -= nx * over * ia / (ia + ib); a.y -= ny * over * ia / (ia + ib);
      b.x += nx * over * ib / (ia + ib); b.y += ny * over * ib / (ia + ib);
      const vr = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vr < 0) {
        const jm = -(1 + 0.75) * vr / (ia + ib);
        a.vx -= jm * ia * nx; a.vy -= jm * ia * ny; b.vx += jm * ib * nx; b.vy += jm * ib * ny;
        if (a.kind === "pin") a.down = true;
        if (b.kind === "pin") b.down = true;
        hit = Math.max(hit, -vr);
      }
    }
  }
  return hit;
}
const moving = bodies => bodies.some(b => !b.gone && (b.vx || b.vy));

// A thrown puck/ball. shot = { x, y?, angle, power }; speed = v0 + power * vr of the current game.
function thrown(G, shot, owner) {
  const b = mk(G.mode.thrownKind, shot.x, shot.y ?? START_Y, owner, G.players[owner].skin);
  const v = Math.max(60, G.mode.v0 + shot.power * G.mode.vr);
  b.vx = Math.sin(shot.angle) * v; b.vy = -Math.cos(shot.angle) * v;
  return b;
}
// Play a shot to the end without drawing (the computer uses this to plan).
function simulate(G, bodies, shot) {
  const bs = bodies.filter(b => !b.gone).map(clone);
  for (const b of bs) b.down = false;
  const t = thrown(G, shot, G.turn); bs.push(t);
  for (let i = 0; i < 1500 && moving(bs); i++) step(bs);
  return { bodies: bs, thrown: t };
}

// ---------- Sound and vibration ----------
let ac = null;
function audio() { if (!ac && S.sound) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } if (ac && ac.state === "suspended") ac.resume(); return S.sound ? ac : null; }
function clack(vol) {
  const a = audio(); if (!a) return;
  const n = a.sampleRate * 0.06 | 0, buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500 + Math.random() * 900; bp.Q.value = 3;
  const g = a.createGain(); g.gain.value = Math.min(1, vol);
  src.connect(bp).connect(g).connect(a.destination); src.start();
}
function tune(notes) {
  const a = audio(); if (!a) return;
  notes.forEach((f, k) => {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + k * 0.09;
    o.type = "triangle"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.3);
  });
}
function buzz(ms) { if (!S.vibe) return; try { if (window.Android) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch {} }

// ---------- Game flow ----------
let G = null;
const cur = () => G.players[G.turn];
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 0.5; }

// setTimeout that is dropped when the game is quit, and waits while paused.
function later(fn, ms) {
  const g = G;
  const run = () => { if (G !== g) return; if (paused()) return setTimeout(run, 200); fn(); };
  setTimeout(run, ms);
}

function newGame() {
  const mode = MODES[S.mode], opp = S.level === 0 ? FRIEND : LEVELS[S.level - 1];
  G = { mode, opp, turn:0, phase:"idle", bodies:[], puck:null, rolling:[], aim:null, puckX:W / 2, puckY:START_Y,
        ff:false, closeup:false, rec:null, snap:[], doOvers:[1, 1], reviewId:0, timer:0,
        players:[
          { name: opp.human ? "Player 1" : "You", human:true, skin:S.skin },
          { name: opp.human ? "Player 2" : opp.name, human:!!opp.human, skin: opp.human ? "classic" : cpuSkin(opp.id) } ] };
  mode.setup(G);
  beginTurn();
}

function beginTurn() {
  G.puck = null; G.aim = null; G.puckX = W / 2; G.puckY = START_Y; G.ff = false;
  G.snap = G.bodies.map(clone);
  const p = cur();
  if (p.human) {
    G.phase = "aim"; G.closeup = false;
    const how = S.style === "flick" ? "Hold the puck, then flick it forward" : "Drag back from the puck and let go";
    hint(G.opp.human ? `${p.name}: ${how.toLowerCase()}` : how);
  } else { G.phase = "cpu"; hint(`${p.name} is thinking…`); later(cpuTurn, 700); }
  updHud(); showBtns();
}

function throwShot(shot) {
  for (const b of G.bodies) b.down = false;
  G.puck = thrown(G, shot, G.turn);
  G.rolling = G.bodies.concat([G.puck]);
  G.rec = { meta: G.rolling.map(b => ({ kind:b.kind, owner:b.owner, skin:b.skin })), frames:[] };
  G.phase = "rolling"; G.timer = 0; G.steps = 0; G.aim = null;
  hint("Tap and hold to speed up"); showBtns(); tune([180]);
}

function record() {
  const f = new Float32Array(G.rolling.length * 3);
  G.rolling.forEach((b, i) => { f[i * 3] = b.x; f[i * 3 + 1] = b.y; f[i * 3 + 2] = (b.gone ? 1 : 0) + (b.down ? 2 : 0); });
  G.rec.frames.push(f);
}

function settled() {
  G.ff = false;
  if (cur().human && G.doOvers[G.turn] > 0) {
    G.phase = "review"; hint(""); showBtns();
    const id = ++G.reviewId;
    later(() => { if (G.phase === "review" && G.reviewId === id) commit(); }, 2400);
  } else { G.phase = "settle"; showBtns(); later(commit, 350); }
}
function commit() { G.phase = "result"; G.reviewId++; hint(""); showBtns(); G.mode.afterThrow(G); }
function doOver() {
  if (!G || G.phase !== "review") return;
  G.doOvers[G.turn]--; G.reviewId++;
  G.bodies = G.snap.map(clone); G.puck = null; G.rolling = [];
  toast("Do-over"); beginTurn();
}

function startReplay() {
  if (!G || !G.rec || !G.rec.frames.length || !["aim", "review"].includes(G.phase)) return;
  G.reviewId++;   // a review in progress waits until the replay ends
  G.replay = { from:G.phase, i:0 }; G.phase = "replay"; hint("Instant replay"); showBtns();
}
function endReplay() {
  const from = G.replay.from; G.replay = null; G.phase = from; showBtns();
  if (from === "review") { const id = ++G.reviewId; later(() => { if (G.phase === "review" && G.reviewId === id) commit(); }, 2000); }
  else beginTurn();
}

function cpuTurn() {
  if (!G || G.phase !== "cpu") return;
  const lv = G.opp, best = G.mode.cpuShot(G, lv);
  let ang = best.angle + gauss() * lv.angErr, pow = best.power + gauss() * lv.powErr;
  if (Math.random() < lv.blunder) ang += (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.06);
  ang = clamp(ang, -MAX_ANGLE, MAX_ANGLE); pow = clamp(pow, 0.02, 1);
  const g = G, x0 = G.puckX, t0 = performance.now();
  const anim = now => {
    if (G !== g || G.phase !== "cpu") return;
    const u = Math.min(1, (now - t0) / 550);
    G.puckX = x0 + (best.x - x0) * (1 - Math.pow(1 - u, 3));
    if (u < 1) return requestAnimationFrame(anim);
    G.aim = { angle:ang, power:pow };
    later(() => { if (G.phase === "cpu") throwShot({ x:best.x, angle:ang, power:pow }); }, 600);
  };
  requestAnimationFrame(anim);
}

function finish() {
  G.phase = "over"; hint(""); showBtns();
  const a = G.mode.score(G, 0), b = G.mode.score(G, 1), before = unlockedSkins();
  if (!G.opp.human) {
    S.played++;
    if (a > b) { S.won++; S.beaten = Math.max(S.beaten, G.opp.id); }
    G.mode.saveStats(G, a, b); save();
  }
  let title;
  if (G.opp.human) title = a === b ? "It's a tie!" : `${G.players[a > b ? 0 : 1].name} wins!`;
  else title = a > b ? "You win! 🏆" : a === b ? "It's a tie!" : `${G.opp.name} wins`;
  const fresh = unlockedSkins().filter(id => !before.includes(id)).map(id => SKINS.find(k => k.id === id).name);
  showCard(title, `${a} – ${b}` + (fresh.length ? `  ·  New puck unlocked: ${fresh.join(", ")}!` : ""), G.mode.cardHTML(G), true);
  if (a > b || G.opp.human) tune([392, 523, 659, 784, 1047]);
}

// ---------- Drawing ----------
const cv = $("c"), ctx = cv.getContext("2d");
let V = { s:1, ox:0, oy:0, w:0, h:0, dpr:1 }, cam = null;
function layout() {
  const dpr = window.devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const top = 84, bottom = 46;
  let [y0, y1] = G && G.closeup ? G.mode.closeup : [-14, L + 14];
  const s = Math.min((w - 24) / (W + 28), (h - top - bottom) / (y1 - y0));
  const t = { s, ox:(w - W * s) / 2, oy: top + ((h - top - bottom) - (y1 - y0) * s) / 2 - y0 * s };
  if (!cam || cam.w !== w || cam.h !== h) cam = Object.assign({ w, h }, t);
  else for (const k of ["s", "ox", "oy"]) cam[k] += (t[k] - cam[k]) * 0.18;
  V = { dpr, w, h, s:cam.s, ox:cam.ox, oy:cam.oy };
}
const toWorld = e => ({ x:(e.clientX - V.ox) / V.s, y:(e.clientY - V.oy) / V.s });

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16), c = k => clamp(((n >> k) & 255) + amt, 0, 255); return `rgb(${c(16)},${c(8)},${c(0)})`; }

function drawTable(mode) {
  ctx.fillStyle = "#0d0805"; rr(ctx, -14, -14, W + 28, L + 28, 18); ctx.fill();
  ctx.fillStyle = "#4a2c16"; rr(ctx, -10, -10, W + 20, L + 20, 14); ctx.fill();
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "#c98f52"); g.addColorStop(0.5, "#e8bf85"); g.addColorStop(1, "#c98f52");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, L);
  ctx.strokeStyle = "rgba(90,50,20,.16)"; ctx.lineWidth = 1;
  for (let x = 20; x < W; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, L); ctx.stroke(); }
  for (let k = 0; k < 40; k++) { const x = (k * 20) % W, y = (k * 137) % L; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 20, y); ctx.stroke(); }
  const gl = ctx.createLinearGradient(0, 0, 0, L);
  gl.addColorStop(0, "rgba(255,255,255,.10)"); gl.addColorStop(.5, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(0,0,0,.10)");
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, L);
  if (mode) mode.drawMarkings(ctx);
  ctx.fillStyle = "rgba(60,30,10,.12)"; ctx.fillRect(0, LAUNCH_LINE, W, L - LAUNCH_LINE);
  ctx.strokeStyle = "rgba(160,40,30,.8)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, LAUNCH_LINE); ctx.lineTo(W, LAUNCH_LINE); ctx.stroke();
}

function drawPin(c, p, alpha) {
  c.save(); c.translate(p.x, p.y); c.globalAlpha = alpha;
  if (p.down) {
    if (p.ang == null) p.ang = Math.random() * Math.PI;
    if (p.vx || p.vy) p.ang = Math.atan2(p.vy, p.vx);
    c.rotate(p.ang); const sc = p.gone ? 1 - p.fall : 1; c.scale(sc, sc);
    c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(2, 3, 17, 7, 0, 0, 7); c.fill();
    const g = c.createLinearGradient(0, -7, 0, 7); g.addColorStop(0, "#fff"); g.addColorStop(1, "#c9c2b8");
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 16, 6.5, 0, 0, 7); c.fill();
    c.fillStyle = "#d3362a"; c.fillRect(4, -6, 3, 12);
  } else {
    c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.arc(2, 3, PR, 0, 7); c.fill();
    const g = c.createRadialGradient(-3, -3, 1, 0, 0, PR); g.addColorStop(0, "#fff"); g.addColorStop(1, "#cfc8bd");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, PR, 0, 7); c.fill();
    c.strokeStyle = "#d3362a"; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, PR * 0.62, 0, 7); c.stroke();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, PR * 0.35, 0, 7); c.fill();
  }
  c.restore();
}

// A puck in one of the designs; the team colour always shows so the two sides stay easy to tell apart.
function drawDisc(c, x, y, team, skin, alpha = 1, scale = 1) {
  const col = TEAM[team] || TEAM[0], r = BR;
  c.save(); c.translate(x, y); c.scale(scale, scale); c.globalAlpha = alpha;
  c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.arc(3, 4, r, 0, 7); c.fill();
  const rad = (a, b, r0, r1) => { const g = c.createRadialGradient(-4, -5, r0, 0, 0, r1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  const disc = (fill, rr2) => { c.fillStyle = fill; c.beginPath(); c.arc(0, 0, rr2, 0, 7); c.fill(); };
  const ring = (w, rr2, glow) => { c.strokeStyle = col; c.lineWidth = w; if (glow) { c.shadowColor = col; c.shadowBlur = glow; } c.beginPath(); c.arc(0, 0, rr2, 0, 7); c.stroke(); c.shadowBlur = 0; };
  switch (skin) {
    case "chrome":
      disc(rad("#ffffff", "#5c6268", 1, r), r); disc(rad("#f2f4f6", "#9aa2aa", 1, r * .7), r * .7); ring(3, r * .72); break;
    case "walnut":
      disc(rad("#f0c878", "#7a5520", 1, r), r); disc(rad("#9c6a3c", "#5a3618", 1, r * .72), r * .72);
      c.strokeStyle = "rgba(40,20,5,.35)"; c.lineWidth = .8;
      for (const k of [3, 6, 8.5]) { c.beginPath(); c.arc(1, 1, k, 0, 7); c.stroke(); }
      ring(2.4, r * .78); break;
    case "neon":
      disc("#111", r); ring(3, r * .68, 10); ring(1.2, r * .35, 6); break;
    case "galaxy":
      disc(rad("#4b3a78", "#14102a", 1, r), r); disc(rad("#5b3fae", "#160f33", 1, r * .74), r * .74);
      c.fillStyle = "#fff"; for (const [sx, sy] of [[-4, -3], [3, -5], [5, 3], [-2, 5], [1, 0]]) { c.beginPath(); c.arc(sx, sy, .8, 0, 7); c.fill(); }
      ring(2.2, r * .8); break;
    case "gold":
      disc(rad("#fff1b0", "#a07415", 1, r), r); disc(rad(shade(col, 50), col, 1, r * .66), r * .66);
      c.fillStyle = "#ffe27a"; c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 2.2 : 5; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      c.fill(); break;
    default:
      disc(rad("#f4f4f4", "#7d8288", 2, r), r); disc(rad(shade(col, 40), col, 1, r * .75), r * .72);
  }
  if (skin !== "gold") { c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.arc(0, 0, 2.2, 0, 7); c.fill(); }
  c.restore();
}

function drawBody(b) {
  const alpha = b.gone ? Math.max(0, 1 - b.fall * 2.5) : 1;
  if (alpha <= 0) return;
  if (b.kind === "pin") return drawPin(ctx, b, alpha);
  drawDisc(ctx, b.x, b.y, b.owner, b.skin, alpha, b.gone ? 1 - b.fall * 0.5 : 1);
}

function drawTrail(b) {
  if (!S.streaks || b.trail.length < 2) return;
  const col = TEAM[b.owner] || "#fff", n = b.trail.length;
  ctx.lineCap = "round";
  for (let i = 1; i < n; i++) {
    ctx.strokeStyle = col; ctx.globalAlpha = (i / n) * 0.45; ctx.lineWidth = b.r * 1.7 * (i / n);
    ctx.beginPath(); ctx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y); ctx.lineTo(b.trail[i].x, b.trail[i].y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawAim() {
  if (!G.aim) return;
  const { angle, power } = G.aim, len = 120 + clamp(power, 0, 1) * 520, dx = Math.sin(angle), dy = -Math.cos(angle);
  const col = `hsl(${120 - clamp(power, 0, 1) * 120},85%,55%)`, x = G.puckX, y = G.puckY;
  ctx.setLineDash([8, 10]); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.35)";
  ctx.beginPath(); ctx.moveTo(x + 1, y + 2); ctx.lineTo(x + dx * len + 1, y + dy * len + 2); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * len, y + dy * len); ctx.stroke();
  ctx.setLineDash([]);
  const ex = x + dx * len, ey = y + dy * len;
  ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(ex + dx * 12, ey + dy * 12); ctx.lineTo(ex - dy * 8, ey + dx * 8); ctx.lineTo(ex + dy * 8, ey - dx * 8); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.4)"; rr(ctx, W + 2, LAUNCH_LINE - 100, 8, 200, 4); ctx.fill();
  ctx.fillStyle = col; rr(ctx, W + 2, LAUNCH_LINE + 100 - 200 * clamp(power, 0, 1), 8, 200 * clamp(power, 0, 1), 4); ctx.fill();
}

// ---------- Input ----------
let drag = null;
const clampX = x => clamp(x, BR + 2, W - BR - 2);
const clampY = y => clamp(y, LAUNCH_LINE + BR, L - BR - 2);
cv.addEventListener("pointerdown", e => {
  audio();
  if (!G || paused()) return;
  if (G.phase === "rolling" || G.phase === "replay") { G.ff = true; drag = { mode:"ff" }; cv.setPointerCapture(e.pointerId); return; }
  if (G.phase !== "aim" || !cur().human) return;
  const p = toWorld(e), near = Math.hypot(p.x - G.puckX, p.y - G.puckY) < BR * 3;
  if (S.style === "flick") {
    if (!near && p.y < LAUNCH_LINE) return;
    drag = { mode:"flick", pts:[{ x:p.x, y:p.y, t:e.timeStamp }], offX:near ? G.puckX - p.x : 0, offY:near ? G.puckY - p.y : 0 };
    if (!near) { G.puckX = clampX(p.x); G.puckY = clampY(p.y); }
  } else if (near) drag = { mode:"aim" };
  else if (p.y > LAUNCH_LINE - 30) { drag = { mode:"move" }; G.puckX = clampX(p.x); }
  else return;
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", e => {
  if (!drag || !G) return;
  const p = toWorld(e);
  if (drag.mode === "move" && G.phase === "aim") G.puckX = clampX(p.x);
  else if (drag.mode === "aim" && G.phase === "aim") {
    const dx = G.puckX - p.x, dy = G.puckY - p.y, len = Math.hypot(dx, dy);
    if (len < 12 || dy > 0) { G.aim = null; return; }
    G.aim = { angle: clamp(Math.atan2(dx, -dy), -MAX_ANGLE, MAX_ANGLE), power: Math.min(1, len * S.sens / 190) };
  } else if (drag.mode === "flick" && G.phase === "aim") {
    G.puckX = clampX(p.x + drag.offX);
    drag.pts.push({ x:p.x, y:p.y, t:e.timeStamp }); if (drag.pts.length > 16) drag.pts.shift();
    const ny = p.y + drag.offY;
    if (ny < LAUNCH_LINE + BR) { G.puckY = LAUNCH_LINE + BR; releaseFlick(); }
    else G.puckY = clampY(ny);
  }
});
function releaseFlick() {
  const d = drag; drag = null;
  if (!d || !G || G.phase !== "aim") return;
  const last = d.pts[d.pts.length - 1];
  const first = d.pts.find(q => last.t - q.t <= 90) || last;
  const t = (last.t - first.t) / 1000;
  if (t < 0.008) return;
  const vx = (last.x - first.x) / t, vy = (last.y - first.y) / t;
  if (vy > -150) return;   // not a forward flick: the puck just stays where it was put
  const speed = Math.hypot(vx, vy) * 0.6 * S.sens, m = G.mode;
  throwShot({ x:G.puckX, y:G.puckY, angle: clamp(Math.atan2(vx, -vy), -MAX_ANGLE, MAX_ANGLE),
              power: clamp((speed - m.v0) / m.vr, (80 - m.v0) / m.vr, 1) });
}
cv.addEventListener("pointerup", () => {
  if (!drag || !G) { drag = null; return; }
  if (drag.mode === "ff") G.ff = false;
  else if (drag.mode === "aim") { if (G.phase === "aim" && G.aim && G.aim.power > 0.08) throwShot({ x:G.puckX, angle:G.aim.angle, power:G.aim.power }); else if (G.phase === "aim") G.aim = null; }
  else if (drag.mode === "flick") return releaseFlick();
  drag = null;
});
cv.addEventListener("pointercancel", () => { drag = null; if (G) { G.ff = false; if (G.phase === "aim") G.aim = null; } });

// ---------- Main loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  layout();
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  ctx.fillStyle = "#1a120c"; ctx.fillRect(0, 0, V.w, V.h);
  ctx.setTransform(V.dpr * V.s, 0, 0, V.dpr * V.s, V.dpr * V.ox, V.dpr * V.oy);
  const mode = G ? G.mode : MODES[S.mode];
  drawTable(mode);
  if (G && !paused()) tick(dt);
  if (G && G.phase === "replay") drawReplay();
  else if (G) {
    const list = G.phase === "rolling" || G.phase === "review" || G.phase === "settle" || G.phase === "result" ? G.rolling : G.bodies;
    for (const b of list) { if (b.gone) b.fall = Math.min(1, b.fall + dt); drawTrail(b); }
    for (const b of list) drawBody(b);
    if (mode.overlay) mode.overlay(G, ctx);
    if (G.phase === "aim" || G.phase === "cpu") { drawAim(); drawDisc(ctx, G.puckX, G.puckY, G.turn, cur().skin); }
  } else mode.drawIdle(ctx);
  requestAnimationFrame(frame);
}
function tick(dt) {
  if (G.phase === "rolling") {
    acc += dt * (G.ff ? 3 : 1);
    let n = 0;
    while (acc >= DT && n++ < 60) {
      const hit = step(G.rolling); acc -= DT; G.timer += DT;
      if (++G.steps % 2 === 0) record();
      if (hit > 40) { clack(hit / 500); if (hit > 200) buzz(12); }
    }
    for (const b of G.rolling) {
      if (b.kind === "pin") continue;
      if (!b.gone && Math.hypot(b.vx, b.vy) > 260) { b.trail.push({ x:b.x, y:b.y }); if (b.trail.length > 12) b.trail.shift(); }
      else if (b.trail.length) b.trail.shift();
    }
    if (!moving(G.rolling) || G.timer > 12) { acc = 0; record(); settled(); }
  } else if (G.phase === "replay") {
    G.replay.i += dt * 60 * (G.ff ? 3 : 1);
    if (G.replay.i >= G.rec.frames.length + 30) endReplay();
  }
}
function drawReplay() {
  const fr = G.rec.frames, f = fr[Math.min(fr.length - 1, Math.floor(G.replay.i))];
  G.rec.meta.forEach((m, k) => {
    const flags = f[k * 3 + 2], b = { kind:m.kind, owner:m.owner, skin:m.skin, x:f[k * 3], y:f[k * 3 + 1], r:m.kind === "pin" ? PR : BR,
      gone:!!(flags & 1), down:!!(flags & 2), fall:flags & 1 ? 1 : 0, vx:0, vy:0, ang:k * 0.7 };
    if (!b.gone) drawBody(b);
  });
}
