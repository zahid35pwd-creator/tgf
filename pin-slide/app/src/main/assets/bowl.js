"use strict";
/* Pin Bowl: slide a heavy puck into 10 pins; ten frames scored like bowling. */

const PIN_GAP = 30, PIN_BACK_Y = 150;
const SPOTS = (() => {
  const s = [], dy = PIN_GAP * 0.866;
  for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) s.push({ x:W / 2 + (i - r / 2) * PIN_GAP, y:PIN_BACK_Y + (3 - r) * dy });
  return s;
})();
const rackPins = G => { G.bodies = SPOTS.map(s => mk("pin", s.x, s.y)); };

function frameScores(rolls) {
  const out = []; let i = 0, total = 0;
  for (let f = 0; f < 10; f++) {
    if (i >= rolls.length) break;
    if (rolls[i] === 10) {
      if (rolls.length < i + 3) { out.push(null); break; }
      total += 10 + rolls[i + 1] + rolls[i + 2]; i += 1;
    } else {
      if (rolls.length < i + 2) { out.push(null); break; }
      if (rolls[i] + rolls[i + 1] === 10) {
        if (rolls.length < i + 3) { out.push(null); break; }
        total += 10 + rolls[i + 2];
      } else total += rolls[i] + rolls[i + 1];
      i += 2;
    }
    out.push(total);
  }
  return out;
}
function runningTotal(rolls) { const fs = frameScores(rolls).filter(v => v != null); return fs.length ? fs[fs.length - 1] : 0; }
function rollMarks(frames) {
  return frames.map((r, f) => {
    if (f < 9) {
      if (r[0] === 10) return ["", "X"];
      return r.map((v, k) => k === 1 && r[0] + v === 10 ? "/" : v === 0 ? "-" : String(v));
    }
    const m = []; let left = 10;
    r.forEach((v, k) => {
      if (v === 10 && left === 10) m.push("X");
      else if (k > 0 && left < 10 && v === left) m.push("/");
      else m.push(v === 0 ? "-" : String(v));
      left -= v; if (left === 0) left = 10;
    });
    return m;
  });
}

MODES.bowl = {
  id:"bowl", name:"Pin Bowl", blurb:"Ten pins, ten frames, bowling scores.",
  thrownKind:"ball", v0:300, vr:820, closeup:[80, 370],

  setup(G) { G.frame = 0; G.turn = 0; G.strikes = 0; for (const p of G.players) p.frames = Array.from({ length:10 }, () => []); rackPins(G); },
  score: (G, i) => runningTotal(G.players[i].frames.flat()),
  mid: G => ({ label:"FRAME", big:Math.min(10, G.frame + 1), sub:"" }),
  left: () => -1,

  afterThrow(G) {
    const knocked = G.bodies.filter(p => p.down).length, full = G.bodies.length === 10;
    const r = cur().frames[G.frame]; r.push(knocked);
    const f = G.frame, n = r.length, standing = G.bodies.length - knocked;
    let msg, frameOver = false, reset = false;
    if (knocked === 10 && full) { msg = "STRIKE!"; if (cur().human) G.strikes++; tune([523, 659, 784, 1047]); buzz(60); }
    else if (standing === 0) { msg = "SPARE!"; tune([523, 784, 1047]); buzz(40); }
    else if (knocked === 0) msg = G.puck.gone && G.puck.x > 0 && G.puck.x < W ? "Miss" : "Gutter";
    else msg = String(knocked);
    toast(msg, msg.length > 3);
    if (f < 9) frameOver = (n === 1 && knocked === 10) || n === 2;
    else if (n === 1) reset = knocked === 10;
    else if (n === 2) {
      if (r[0] === 10) reset = standing === 0;
      else if (r[0] + r[1] === 10) reset = true;
      else frameOver = true;
    } else frameOver = true;
    updHud();
    later(() => {
      G.bodies = G.bodies.filter(p => !p.down);
      if (frameOver) {
        if (G.turn === 0) G.turn = 1; else { G.turn = 0; G.frame++; }
        if (G.frame >= 10) return finish();
        rackPins(G);
      } else if (reset || !G.bodies.length) rackPins(G);
      beginTurn();
    }, 1100);
  },

  cpuShot(G, lv) {
    const standing = G.bodies;
    let best = null, bestV = -1;
    for (let k = 0; k < lv.tries; k++) {
      const t = standing[Math.floor(Math.random() * standing.length)];
      const x = clamp(W / 2 + (Math.random() - 0.5) * (W - 60), BR + 4, W - BR - 4);
      const angle = Math.atan2(t.x + (Math.random() - 0.5) * 24 - x, START_Y - t.y - 10);
      if (Math.abs(angle) > MAX_ANGLE) continue;
      const shot = { x, angle, power:0.55 + Math.random() * 0.45 };
      const v = simulate(G, standing, shot).bodies.filter(b => b.kind === "pin" && b.down).length + Math.random() * 0.1;
      if (v > bestV) { bestV = v; best = shot; }
      if (v >= standing.length) break;
    }
    return best || { x:W / 2, angle:0, power:0.8 };
  },

  saveStats(G, a) { S.strikes += G.strikes; S.bestBowl = Math.max(S.bestBowl, a); },

  cardHTML(G) {
    let h = '<colgroup><col class="n">' + "<col>".repeat(10) + '<col class="t"></colgroup><tr><th></th>' +
      Array.from({ length:10 }, (_, i) => `<th>${i + 1}</th>`).join("") + "<th>Tot</th></tr>";
    G.players.forEach((p, pi) => {
      const marks = rollMarks(p.frames), fs = frameScores(p.frames.flat());
      h += `<tr><td class="nm" rowspan="2"><span style="color:${TEAM[pi]}">●</span><br>${p.name.split(" ")[0]}</td>` +
        marks.map(m => `<td class="rl">${m.join(" ") || "&nbsp;"}</td>`).join("") +
        `<td class="cum" rowspan="2">${runningTotal(p.frames.flat())}</td></tr><tr>` +
        Array.from({ length:10 }, (_, i) => `<td class="cum">${fs[i] ?? ""}</td>`).join("") + "</tr>";
    });
    return h;
  },

  drawMarkings(c) {
    c.fillStyle = "rgba(110,55,20,.55)";
    for (let i = -3; i <= 3; i++) { const x = W / 2 + i * 32, y = 600 + Math.abs(i) * 14; c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x - 6, y + 4); c.lineTo(x + 6, y + 4); c.fill(); }
    c.fillStyle = "rgba(255,240,210,.18)"; c.fillRect(0, PIN_BACK_Y - 40, W, 140);
    c.fillStyle = "rgba(90,45,15,.35)";
    for (const p of SPOTS) { c.beginPath(); c.arc(p.x, p.y, 3, 0, 7); c.fill(); }
  },
  drawIdle(c) { for (const s of SPOTS) drawPin(c, { x:s.x, y:s.y, down:false }, 1); drawDisc(c, W / 2, START_Y, 0, S.skin); },
};
