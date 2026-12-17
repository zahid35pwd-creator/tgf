"use strict";
/* Menus, HUD, settings and the puck picker. */

const show = (id, on) => $(id).classList.toggle("show", on);
const isShown = id => $(id).classList.contains("show");
function paused() { return isShown("pause"); }

let toastT = 0;
function toast(t, big) {
  const e = $("toast"); e.textContent = t; e.style.fontSize = big ? "46px" : "36px";
  e.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("show"), 1000);
}
function hint(t) { $("hint").textContent = t; }

function updHud() {
  if (!G) return;
  for (let i = 0; i < 2; i++) {
    $("n" + i).textContent = G.players[i].name;
    $("s" + i).textContent = G.mode.score(G, i);
    $("p" + i).classList.toggle("active", G.turn === i);
    const left = G.mode.left(G, i);
    $("d" + i).innerHTML = left < 0 ? "" : Array.from({ length:4 }, (_, k) =>
      `<i style="background:${k < left ? TEAM[i] : "transparent"};border-color:${TEAM[i]}"></i>`).join("");
  }
  const m = G.mode.mid(G);
  $("ml").textContent = m.label; $("mb").textContent = m.big; $("ms").textContent = m.sub;
}

// Which tool buttons make sense right now.
function showBtns() {
  const ph = G ? G.phase : "";
  $("tools").style.display = G ? "flex" : "none";
  $("bFF").classList.toggle("on", !!(G && G.ff));
  $("bFF").style.display = ph === "rolling" || ph === "replay" ? "" : "none";
  $("bReplay").style.display = G && G.rec && G.rec.frames.length && (ph === "aim" || ph === "review") ? "" : "none";
  $("bZoom").classList.toggle("on", !!(G && G.closeup));
  const undo = $("bUndo");
  undo.style.display = ph === "review" ? "" : "none";
  if (G) undo.textContent = `↶ Do-over (${G.doOvers[G.turn]} left)`;
}

function showCard(title, sub, html, final) {
  $("cardTitle").textContent = title; $("cardSub").textContent = sub || "";
  $("scTable").className = "sc " + (G ? G.mode.id : "");
  $("scTable").innerHTML = html;
  $("cardOk").textContent = final ? "Play again" : "Continue";
  $("cardMenu").style.display = final ? "" : "none";
  show("card", true);
}

// ---------- Menu ----------
function renderMenu() {
  $("modes").innerHTML = Object.values(MODES).map(m =>
    `<button class="tab ${m.id === S.mode ? "sel" : ""}" data-m="${m.id}">${m.id === "shuffle" ? "🥌" : "🎳"} ${m.name}</button>`).join("");
  $("blurb").textContent = MODES[S.mode].blurb.replace("15", S.target);
  $("modes").querySelectorAll(".tab").forEach(b => b.onclick = () => { S.mode = b.dataset.m; save(); renderMenu(); });
  $("opps").innerHTML = LEVELS.concat([FRIEND]).map(o => `<button class="opp ${o.id === S.level ? "sel" : ""}" data-l="${o.id}">
      <span class="av">${o.emoji}</span><span class="on">${o.name}<small>${o.human ? o.desc : "Level " + o.id}</small></span>
      ${!o.human && S.beaten >= o.id ? '<span class="tick">✓</span>' : ""}</button>`).join("");
  $("opps").querySelectorAll(".opp").forEach(b => b.onclick = () => { S.level = +b.dataset.l; save(); renderMenu(); });
  const lv = S.level ? LEVELS[S.level - 1] : FRIEND;
  $("oppDesc").textContent = lv.human ? "Two players take turns on this phone." : `${lv.name}: ${lv.desc.toLowerCase()}.`;
  $("stats").innerHTML = [["Played", S.played], ["Won", S.won], ["Levels beaten", `${S.beaten}/7`],
    ["Hangers", S.hangers], ["Strikes", S.strikes], ["Best bowl", S.bestBowl]]
    .map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join("");
}

function renderPucks() {
  const ok = unlockedSkins();
  $("puckGrid").innerHTML = SKINS.map(k => `<button class="sk ${k.id === S.skin ? "sel" : ""} ${ok.includes(k.id) ? "" : "locked"}" data-k="${k.id}">
      <canvas width="120" height="120"></canvas><b>${k.name}</b><small>${ok.includes(k.id) ? (k.id === S.skin ? "In use" : "Tap to use") : "🔒 " + k.req}</small></button>`).join("");
  $("puckGrid").querySelectorAll(".sk").forEach(b => {
    const c = b.querySelector("canvas").getContext("2d"); c.setTransform(3.2, 0, 0, 3.2, 60, 58);
    drawDisc(c, 0, 0, 0, b.dataset.k);
    b.onclick = () => { if (!ok.includes(b.dataset.k)) return toast("Locked"); S.skin = b.dataset.k; save(); renderPucks(); };
  });
}

const SETTINGS = [
  { key:"style",   label:"Throw",               opts:[["sling", "Drag back"], ["flick", "Flick"]] },
  { key:"sens",    label:"Throw sensitivity",   opts:[[0.75, "Low"], [1, "Normal"], [1.3, "High"]] },
  { key:"target",  label:"Shuffleboard game to", opts:[[15, "15"], [21, "21"]] },
  { key:"streaks", label:"Motion streaks",      opts:[[true, "On"], [false, "Off"]] },
  { key:"sound",   label:"Sound",               opts:[[true, "On"], [false, "Off"]] },
  { key:"vibe",    label:"Vibration",           opts:[[true, "On"], [false, "Off"]] },
];
function renderSettings() {
  $("setList").innerHTML = SETTINGS.map((s, i) => `<div class="setrow"><span>${s.label}</span><div class="seg">` +
    s.opts.map(([v, t], j) => `<button class="${S[s.key] === v ? "sel" : ""}" data-i="${i}" data-j="${j}">${t}</button>`).join("") + "</div></div>").join("");
  $("setList").querySelectorAll("button").forEach(b => b.onclick = () => {
    const s = SETTINGS[+b.dataset.i]; S[s.key] = s.opts[+b.dataset.j][0]; save(); renderSettings();
  });
}

// ---------- Navigation ----------
function startGame() {
  audio(); show("menu", false); show("card", false); show("pause", false);
  $("hud").style.display = "flex"; newGame();
}
function toMenu() {
  G = null; drag = null; show("pause", false); show("card", false);
  $("hud").style.display = "none"; hint(""); showBtns(); renderMenu(); show("menu", true);
}
$("playBtn").onclick = startGame;
$("puckBtn").onclick = () => { renderPucks(); show("pucks", true); };
$("setBtn").onclick = () => { renderSettings(); show("settings", true); };
$("pucksDone").onclick = () => { show("pucks", false); renderMenu(); };
$("setDone").onclick = () => { show("settings", false); renderMenu(); };
$("resumeBtn").onclick = () => show("pause", false);
$("quitBtn").onclick = toMenu;
$("cardBtn").onclick = () => G && G.phase !== "over" && showCard("Scores", G.opp.human ? "" : `vs ${G.opp.name}`, G.mode.cardHTML(G), false);
$("cardOk").onclick = () => { if (G && G.phase === "over") startGame(); else show("card", false); };
$("cardMenu").onclick = toMenu;
$("bPause").onclick = () => G && show("pause", true);
$("bZoom").onclick = () => { if (G) { G.closeup = !G.closeup; showBtns(); } };
$("bFF").onclick = () => { if (G) { G.ff = !G.ff; showBtns(); } };
$("bReplay").onclick = startReplay;
$("bUndo").onclick = doOver;

// Android back button: returns true when handled.
window.onAndroidBack = function () {
  for (const id of ["pucks", "settings"]) if (isShown(id)) { show(id, false); renderMenu(); return true; }
  if (isShown("card")) { if (G && G.phase === "over") toMenu(); else show("card", false); return true; }
  if (isShown("pause")) { show("pause", false); return true; }
  if (G) { show("pause", true); return true; }
  return false;
};

renderMenu(); showBtns();
requestAnimationFrame(frame);
// Test hooks (harmless in the app).
window.__st = { get G() { return G; }, S, MODES, simulate, throwShot, frameScores, counting, puckValue, powerFor, TRAVEL };
