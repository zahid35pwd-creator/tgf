"use strict";
/* Shuffleboard: 4 pucks each per round, thrown in turn. Only the side with the puck furthest down the
   table scores, one count for each of its pucks beyond the other side's best puck.
   Zones are worth 1, 2 and 3; a puck hanging over the far edge is worth 4. A puck must clear the
   foul line or it is taken off. First to the target score (15 or 21) wins. */

const FOUL_Y = 560, ZONES = [120, 240, 360];

function puckValue(b) {
  if (b.gone) return 0;
  if (b.y < BR) return 4;                 // hanging over the far edge
  const back = b.y + BR;                  // the whole puck must be past a line to count for that zone
  return back <= ZONES[0] ? 3 : back <= ZONES[1] ? 2 : back <= ZONES[2] ? 1 : 0;
}
function counting(bodies) {
  const live = bodies.filter(b => b.kind === "puck" && !b.gone && puckValue(b) > 0).sort((a, b) => a.y - b.y);
  if (!live.length) return { who:-1, pts:0, pucks:[] };
  const who = live[0].owner, other = live.find(b => b.owner !== who), lim = other ? other.y : Infinity;
  const pucks = live.filter(b => b.owner === who && b.y < lim);
  return { who, pts: pucks.reduce((s, b) => s + puckValue(b), 0), pucks };
}

// How far a lone puck slides at each power (0..1 in steps of 0.01); the computer aims with this.
const TRAVEL = [];
function calibrate(mode) {
  for (let k = 0; k <= 100; k++) {
    const b = mk("puck", W / 2, START_Y); b.vy = -(mode.v0 + (k / 100) * mode.vr);
    for (let i = 0; i < 4000 && (b.vx || b.vy) && !b.gone; i++) step([b]);
    TRAVEL[k] = b.gone ? START_Y + BR : START_Y - b.y;
  }
}
function powerFor(dist) {
  for (let k = 1; k <= 100; k++) if (TRAVEL[k] >= dist) {
    const a = TRAVEL[k - 1], b = TRAVEL[k];
    return (k - 1 + (b > a ? (dist - a) / (b - a) : 0)) / 100;
  }
  return 1;
}

MODES.shuffle = {
  id:"shuffle", name:"Shuffleboard", blurb:"Zones 1-2-3, hang it off the edge for 4. First to 15 wins.",
  thrownKind:"puck", v0:400, vr:440, closeup:[-12, 400],

  setup(G) {
    G.score = [0, 0]; G.round = 1; G.thrown = [0, 0]; G.first = 0; G.turn = 0;
    G.bodies = []; G.target = S.target; G.history = []; G.hangers = 0;
  },
  score: (G, i) => G.score[i],
  mid: G => ({ label:"ROUND", big:G.round, sub:`to ${G.target}` }),
  left: (G, i) => 4 - G.thrown[i],

  afterThrow(G) {
    const me = G.turn, t = G.puck;
    const knocked = G.bodies.filter(b => b.gone && b.owner !== me && !b.counted).length;
    G.bodies.push(t);
    for (const b of G.bodies) if (!b.gone && b.y > FOUL_Y && !(b.vx || b.vy)) { b.gone = true; b.fall = 0.6; }
    for (const b of G.bodies) if (b.gone) b.counted = true;
    let msg, v = 0;
    if (t.gone) msg = t.y > FOUL_Y ? "Too short" : t.y < 0 ? "Off the end!" : "Off the side!";
    else {
      v = puckValue(t);
      msg = v === 4 ? "HANGER! 4" : v ? String(v) : "No zone";
      if (v === 4) { tune([660, 880, 1320]); buzz(50); if (cur().human) G.hangers++; }
    }
    if (knocked) { msg = knocked > 1 ? `Knocked ${knocked} off!` : "Knocked off!"; tune([440, 660]); buzz(40); }
    toast(msg, v === 4 || knocked > 0);
    G.thrown[me]++;
    updHud();
    if (G.thrown[0] + G.thrown[1] >= 8) later(() => this.endRound(G), 900);
    else later(() => { G.bodies = G.bodies.filter(b => !b.gone); G.turn = 1 - me; beginTurn(); }, 800);
  },

  endRound(G) {
    G.bodies = G.bodies.filter(b => !b.gone);
    const c = counting(G.bodies);
    G.history.push({ who:c.who, pts:c.pts });
    if (c.who >= 0) { G.score[c.who] += c.pts; toast(`${G.players[c.who].name} +${c.pts}`, true); tune([523, 659, 784]); }
    else toast("No score");
    G.phase = "roundEnd"; updHud();
    later(() => {
      const [a, b] = G.score;
      if ((a >= G.target || b >= G.target) && a !== b) return finish();
      G.round++; G.thrown = [0, 0]; G.bodies = [];
      if (c.who >= 0) G.first = c.who;      // whoever scored throws first; the other side keeps the last throw
      G.turn = G.first; beginTurn();
    }, 1800);
  },

  // Gold rings on the pucks that would score if the round ended now.
  overlay(G, c) {
    if (!["aim", "cpu", "roundEnd"].includes(G.phase)) return;
    const k = counting(G.bodies);
    c.strokeStyle = "#ffd34d"; c.lineWidth = 2.5; c.setLineDash([5, 4]);
    for (const b of k.pucks) { c.beginPath(); c.arc(b.x, b.y, BR + 4, 0, 7); c.stroke(); }
    c.setLineDash([]);
  },

  cpuShot(G, lv) {
    const me = G.turn, theirs = G.bodies.filter(b => !b.gone && b.owner !== me);
    let best = null, bestV = -Infinity;
    const tries = Math.round(lv.tries * 1.2) + 2;
    for (let k = 0; k < tries; k++) {
      const x = 40 + Math.random() * (W - 80);
      let tx, ty, extra = 0;
      if (theirs.length && Math.random() < 0.45) {   // knock one of theirs off
        const t = theirs[Math.floor(Math.random() * theirs.length)];
        tx = t.x + (Math.random() - 0.5) * 16; ty = t.y; extra = 40 + Math.random() * 260;
      } else { tx = 30 + Math.random() * (W - 60); ty = 2 + Math.random() * 300; }   // draw into a zone
      const angle = Math.atan2(tx - x, START_Y - ty);
      if (Math.abs(angle) > MAX_ANGLE) continue;
      const shot = { x, angle, power: powerFor((START_Y - ty) / Math.cos(angle) + extra) };
      const v = evalBoard(simulate(G, G.bodies, shot).bodies, me) + Math.random() * 0.05;
      if (v > bestV) { bestV = v; best = shot; }
    }
    return best || { x:W / 2, angle:0, power:powerFor(START_Y - 180) };
  },

  saveStats(G, a, b) { S.hangers += G.hangers; if (a > b && b === 0) S.shutouts++; },

  cardHTML(G) {
    let tot = [0, 0], rows = "";
    G.history.forEach((h, i) => {
      if (h.who >= 0) tot[h.who] += h.pts;
      rows += `<tr><td>${i + 1}</td>` + [0, 1].map(p => `<td>${h.who === p ? "+" + h.pts : "·"}</td>`).join("") +
        `<td class="cum">${tot[0]} – ${tot[1]}</td></tr>`;
    });
    return `<tr><th>Round</th>${G.players.map((p, i) => `<th style="color:${TEAM[i]}">${p.name}</th>`).join("")}<th>Score</th></tr>` +
      (rows || `<tr><td colspan="4">No rounds finished yet</td></tr>`);
  },

  drawMarkings(c) {
    const fills = ["rgba(255,250,235,.30)", "rgba(255,250,235,.19)", "rgba(255,250,235,.10)"];
    let y0 = 0;
    ZONES.forEach((y, i) => { c.fillStyle = fills[i]; c.fillRect(0, y0, W, y - y0); y0 = y; });
    c.strokeStyle = "rgba(70,35,12,.75)"; c.lineWidth = 2.5;
    for (const y of ZONES) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = "rgba(70,35,12,.30)"; c.font = "bold 70px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    ["3", "2", "1"].forEach((n, i) => c.fillText(n, W / 2, (i ? ZONES[i - 1] : 0) + 60));
    c.font = "bold 13px system-ui, sans-serif"; c.fillStyle = "rgba(70,35,12,.6)";
    c.fillText("4 over the edge", W / 2, 10);
    c.strokeStyle = "rgba(160,40,30,.75)"; c.lineWidth = 2; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(0, FOUL_Y); c.lineTo(W, FOUL_Y); c.stroke(); c.setLineDash([]);
    c.font = "bold 11px system-ui, sans-serif"; c.fillStyle = "rgba(160,40,30,.8)"; c.fillText("FOUL LINE", W / 2, FOUL_Y + 12);
  },
  drawIdle(c) {
    drawDisc(c, 110, 70, 0, S.skin); drawDisc(c, 190, 180, 1, "classic"); drawDisc(c, 150, 8, 0, S.skin);
    drawDisc(c, W / 2, START_Y, 0, S.skin);
  },
};

// Score for the side `me` if the round ended with these pucks on the table.
function evalBoard(bodies, me) {
  const live = bodies.filter(b => !b.gone && b.kind === "puck" && b.y <= FOUL_Y);
  const c = counting(live);
  let v = c.who === me ? c.pts : c.who < 0 ? 0 : -c.pts;
  for (const b of live) v += (b.owner === me ? 0.25 : -0.25) * puckValue(b);
  return v;
}

calibrate(MODES.shuffle);
