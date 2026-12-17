'use strict';
// Menus, progress and boot.

const SAVE_KEY = 'rascal-ridge-v1';
const $ = id => document.getElementById(id);

function freshSave() {
  return { v: 1, t: 0, coins: 0, veh: 'mule', stage: 'meadow', owned: ['mule'], stages: ['meadow'], up: {}, best: {}, sound: true, help: false, runs: 0 };
}
function loadSave(hot) {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
  if (hot && hot.save && (!s || (hot.save.t || 0) > (s.t || 0))) s = hot.save;
  const base = freshSave();
  if (!s || typeof s !== 'object') return base;
  const out = Object.assign(base, s);
  if (!VEHICLES.some(v => v.id === out.veh)) out.veh = 'mule';
  if (!STAGES.some(v => v.id === out.stage)) out.stage = 'meadow';
  if (!Array.isArray(out.owned) || !out.owned.includes('mule')) out.owned = ['mule'].concat(Array.isArray(out.owned) ? out.owned : []);
  if (!Array.isArray(out.stages) || !out.stages.includes('meadow')) out.stages = ['meadow'].concat(Array.isArray(out.stages) ? out.stages : []);
  out.coins = Math.max(0, Math.floor(+out.coins || 0));
  return out;
}

class UI {
  constructor(save) {
    this.save = save;
    this.tab = 'veh';
    this.game = new Game($('cv'), {
      fuelFill: $('fuelFill'), fuelPill: $('fuelPill'), distNow: $('distNow'), distBest: $('distBest'),
      coinNow: $('coinNow'), coinPill: $('coinPill'), pops: $('pops'), hint: $('keysHint'),
    });
    const g = this.game;
    g.sound.on = save.sound;
    g.onEnd = run => this.results(run);
    g.onPauseKey = () => (g.mode === 'paused' ? this.resume() : this.pause());
    g.bindPedal($('gasBtn'), 'gas');
    g.bindPedal($('brakeBtn'), 'brake');
    this.bind();
    this.scene();
    this.renderAll();
    addEventListener('resize', () => this.layoutFocus());
    addEventListener('pointerdown', e => { document.body.classList.toggle('touch', e.pointerType === 'touch'); document.body.classList.toggle('keyboard', e.pointerType !== 'touch'); }, true);
    addEventListener('keydown', () => { document.body.classList.add('keyboard'); document.body.classList.remove('touch'); }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden && g.mode === 'run') this.pause(); });
    window.claude?.hot?.snapshot?.(() => ({ save: this.save }));
  }

  get veh() { return VEHICLES.find(v => v.id === this.save.veh); }
  get stage() { return STAGES.find(s => s.id === this.save.stage); }
  ups(id) { return this.save.up[id] || (this.save.up[id] = { engine: 0, tires: 0, susp: 0, fuel: 0 }); }
  best(id) { return this.save.best[id] || 0; }

  persist() {
    this.save.t = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* storage unavailable: keep playing */ }
  }

  scene() {
    this.game.toGarage(this.stage, this.veh, this.ups(this.veh.id), this.best(this.stage.id));
    this.layoutFocus();
  }

  layoutFocus() {
    // put the parked car in the open part of the screen
    const W = innerWidth, H = innerHeight, panel = document.querySelector('.panel').getBoundingClientRect();
    const top = document.querySelector('.g-top').getBoundingClientRect().bottom;
    const go = document.querySelector('.go').getBoundingClientRect();
    if (panel.left > W * 0.3) {
      this.game.focus = { fx: panel.left / 2 / W, fy: clamp((top + go.top) / 2 / H + 0.04, 0.3, 0.7) };
    } else {
      this.game.focus = { fx: 0.5, fy: clamp((top + panel.top) / 2 / H + 0.04, 0.15, 0.5) };
    }
  }

  bind() {
    const g = this.game, S = g.sound;
    document.querySelector('.tabs').addEventListener('click', e => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      S.init(); S.click();
      this.tab = b.dataset.tab;
      this.renderList();
    });
    document.querySelector('.tabs').addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const order = ['veh', 'up', 'stage'], i = order.indexOf(this.tab) + (e.key === 'ArrowRight' ? 1 : -1);
      this.tab = order[(i + 3) % 3];
      this.renderList();
      $('tab-' + this.tab).focus();
    });
    $('list').addEventListener('click', e => this.onListClick(e));
    $('driveBtn').addEventListener('click', () => this.drive());
    $('soundBtn').addEventListener('click', () => {
      this.save.sound = !this.save.sound;
      S.init(); S.setOn(this.save.sound); S.click();
      this.persist(); this.renderTop();
    });
    $('moreBtn').addEventListener('click', () => { S.init(); S.click(); this.openSettings(); });
    $('pauseBtn').addEventListener('click', () => this.pause());
    $('resumeBtn').addEventListener('click', () => this.resume());
    $('restartBtn').addEventListener('click', () => { this.close('pauseM'); this.drive(); });
    $('quitBtn').addEventListener('click', () => { this.close('pauseM'); this.garage(); });
    $('retryBtn').addEventListener('click', () => { this.close('overM'); this.drive(); });
    $('garageBtn').addEventListener('click', () => { this.close('overM'); this.garage(); });
    $('helpOk').addEventListener('click', () => {
      this.close('helpM');
      if (!this.save.help) { this.save.help = true; this.persist(); }
      if (g.mode === 'paused') this.resume();
    });
    $('howBtn').addEventListener('click', () => { this.close('setM'); this.open('helpM'); });
    $('setClose').addEventListener('click', () => this.close('setM'));
    $('resetBtn').addEventListener('click', () => { $('resetAsk').hidden = false; $('resetYes').hidden = false; $('resetYes').focus(); });
    $('resetYes').addEventListener('click', () => {
      const sound = this.save.sound;
      this.save = freshSave(); this.save.sound = sound; this.save.help = true;
      this.persist(); this.close('setM'); this.scene(); this.renderAll();
    });
    addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.repeat && g.mode === 'garage' && !this.modalOpen() && document.activeElement === document.body) this.drive();
      if (e.key === 'Escape') {
        if (!$('setM').hidden) this.close('setM');
        else if (!$('helpM').hidden) $('helpOk').click();
      }
    });
  }

  modalOpen() { return [...document.querySelectorAll('.modal')].some(m => !m.hidden); }
  open(id) {
    $(id).hidden = false;
    const f = $(id).querySelector('.btn.primary') || $(id).querySelector('button');
    if (f) f.focus({ preventScroll: true });
  }
  close(id) { $(id).hidden = true; }

  // ------------------------------------------------------------ flow
  drive() {
    const g = this.game;
    g.sound.init(); g.sound.setOn(this.save.sound);
    g.releaseAll();
    $('garage').hidden = true;
    $('hud').hidden = false;
    const b = this.best(this.stage.id);
    $('distBest').textContent = b > 0 ? 'Best ' + fmtInt(b) + ' m' : this.stage.name;
    $('pops').textContent = '';
    $('keysHint').hidden = false;
    g.start(this.stage, this.veh, this.ups(this.veh.id), b);
    g.updateHud();
    if (!this.save.help) { g.pause(true); this.open('helpM'); }
  }
  pause() {
    if (this.game.mode !== 'run') return;
    this.game.releaseAll();
    this.game.pause(true);
    this.open('pauseM');
  }
  resume() {
    this.close('pauseM');
    this.game.releaseAll();
    this.game.pause(false);
  }
  garage() {
    $('hud').hidden = true;
    $('garage').hidden = false;
    this.scene();
    this.renderAll();
  }
  results(run) {
    const s = this.save, st = run.stage, T = run.tally;
    const dist = Math.floor(run.dist), prev = this.best(st.id);
    const record = dist > prev;
    if (record) s.best[st.id] = dist;
    s.coins += run.coins;
    s.runs++;
    this.persist();
    $('overT').textContent = run.reason === 'fuel' ? 'Out of fuel' : run.reason === 'stuck' ? 'Stuck on the roof' : 'Rascal down!';
    $('overDist').textContent = fmtInt(dist) + ' m';
    $('overBadge').hidden = !record || dist < 10;
    $('overSub').textContent = record ? (prev ? 'Beat your old best of ' + fmtInt(prev) + ' m on ' + st.name : 'First run on ' + st.name) : 'Best on ' + st.name + ': ' + fmtInt(prev) + ' m';
    const rows = [['Coins picked up', T.pickups], ['Distance bonuses', T.miles], ['Air time', T.air], ['Flips' + (T.flipCount ? ' (' + T.flipCount + ')' : ''), T.flips]];
    $('overRows').innerHTML = rows.filter(r => r[1] > 0 || r[0] === 'Coins picked up').map(r => '<div><span>' + r[0] + '</span><b>' + fmtInt(r[1]) + '</b></div>').join('');
    $('overTotal').textContent = '+' + fmtInt(run.coins);
    this.open('overM');
    $('retryBtn').focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ garage panel
  renderAll() { this.renderTop(); this.renderList(); }
  renderTop() {
    $('bank').textContent = fmtInt(this.save.coins);
    $('soundBtn').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-' + (this.save.sound ? 'sound' : 'mute') + '"/></svg>';
    $('soundBtn').setAttribute('aria-label', this.save.sound ? 'Sound on' : 'Sound off');
    $('driveSub').textContent = this.stage.name + ' with the ' + this.veh.name;
  }
  renderList() {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.tab === this.tab);
    const L = $('list');
    if (this.tab === 'veh') L.innerHTML = VEHICLES.map(v => this.vehCard(v)).join('');
    else if (this.tab === 'up') L.innerHTML = UPGRADES.map(u => this.upCard(u)).join('');
    else L.innerHTML = STAGES.map(s => this.stageCard(s)).join('');
    for (const c of L.querySelectorAll('canvas[data-veh]')) this.thumbVeh(c, VEHICLES.find(v => v.id === c.dataset.veh));
    for (const c of L.querySelectorAll('canvas[data-stage]')) this.thumbStage(c, STAGES.find(s => s.id === c.dataset.stage));
    this.renderTop();
  }
  price(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-coin"/></svg>' + fmtInt(n); }
  vehCard(v) {
    const s = this.save, own = s.owned.includes(v.id), sel = s.veh === v.id;
    const tot = v.mass + v.wheels.reduce((a, w) => a + w.m, 0);
    const bars = [['Speed', v.vmax / 27], ['Power', v.force / tot / 11], ['Grip', v.grip / 1.25], ['Flip', Math.min(1, v.air / v.inertia / 9)], ['Fuel', v.fuel / 30]];
    const btn = sel ? '<button class="btn" disabled>Driving</button>'
      : own ? '<button class="btn" data-act="pick" data-id="' + v.id + '">Choose</button>'
      : '<button class="btn primary' + (s.coins < v.cost ? ' poor' : '') + '" data-act="buyveh" data-id="' + v.id + '">' + this.price(v.cost) + '</button>';
    return '<div class="card' + (sel ? ' sel' : '') + '"><canvas data-veh="' + v.id + '" width="240" height="152"></canvas>'
      + '<div><h3>' + v.name + (own ? '' : ' <small>Locked</small>') + '</h3><p>' + v.blurb + '</p></div>'
      + '<div class="stats">' + bars.map(b => '<span>' + b[0] + '</span><i style="--w:' + Math.round(clamp(b[1], 0.08, 1) * 100) + '%"></i>').join('') + '</div>'
      + '<div class="act"><span class="tag">' + (sel ? 'In use' : own ? 'Owned' : '') + '</span>' + btn + '</div></div>';
  }
  upCard(u) {
    const v = this.veh, lv = this.ups(v.id)[u.id], cost = upgradeCost(v, lv), max = lv >= UP_MAX;
    const icon = { engine: 'engine', tires: 'tire', susp: 'susp', fuel: 'fuel' }[u.id];
    const btn = max ? '<button class="btn" disabled>Maxed</button>'
      : '<button class="btn primary' + (this.save.coins < cost ? ' poor' : '') + '" data-act="up" data-id="' + u.id + '">' + this.price(cost) + '</button>';
    return '<div class="card up"><svg class="ico" aria-hidden="true"><use href="#i-' + icon + '"/></svg>'
      + '<div><h3>' + u.name + ' <small>Level ' + lv + ' of ' + UP_MAX + '</small></h3><p>' + u.blurb + ' for the ' + v.name + '</p></div>'
      + '<div class="pips">' + Array.from({ length: UP_MAX }, (_, i) => '<i' + (i < lv ? ' class="on"' : '') + '></i>').join('') + '</div>'
      + '<div class="act"><span></span>' + btn + '</div></div>';
  }
  stageCard(st) {
    const s = this.save, own = s.stages.includes(st.id), sel = s.stage === st.id, b = this.best(st.id);
    const btn = sel ? '<button class="btn" disabled>Selected</button>'
      : own ? '<button class="btn" data-act="stage" data-id="' + st.id + '">Choose</button>'
      : '<button class="btn primary' + (s.coins < st.cost ? ' poor' : '') + '" data-act="buystage" data-id="' + st.id + '">' + this.price(st.cost) + '</button>';
    return '<div class="card' + (sel ? ' sel' : '') + '"><canvas data-stage="' + st.id + '" width="240" height="152"></canvas>'
      + '<div><h3>' + st.name + (own ? '' : ' <small>Locked</small>') + '</h3><p>' + st.blurb + '</p></div>'
      + '<div class="act"><span class="tag">' + (b ? 'Best ' + fmtInt(b) + ' m' : own ? 'No runs yet' : '') + '</span>' + btn + '</div></div>';
  }

  onListClick(e) {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const s = this.save, S = this.game.sound, id = b.dataset.id;
    S.init();
    const pay = n => {
      if (s.coins < n) { S.nope(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return false; }
      s.coins -= n; S.buy(); return true;
    };
    switch (b.dataset.act) {
      case 'pick': s.veh = id; S.click(); break;
      case 'buyveh': { const v = VEHICLES.find(x => x.id === id); if (!pay(v.cost)) return; s.owned.push(id); s.veh = id; break; }
      case 'stage': s.stage = id; S.click(); break;
      case 'buystage': { const st = STAGES.find(x => x.id === id); if (!pay(st.cost)) return; s.stages.push(id); s.stage = id; break; }
      case 'up': {
        const u = this.ups(this.veh.id), cost = upgradeCost(this.veh, u[id]);
        if (u[id] >= UP_MAX || !pay(cost)) return;
        u[id]++;
        break;
      }
    }
    this.persist();
    this.scene();
    const top = $('list').scrollTop;
    this.renderList();
    $('list').scrollTop = top;
    const again = $('list').querySelector('[data-id="' + id + '"]') || $('list').querySelector('.card.sel .btn');
    if (again && !again.disabled) again.focus({ preventScroll: true });
  }

  thumbVeh(c, v) {
    const ctx = c.getContext('2d'), W = c.width, H = c.height;
    ctx.fillStyle = '#d9f0fb'; ctx.fillRect(0, 0, W, H);
    const span = v.wheels[1].x - v.wheels[0].x + v.wheels[0].r + v.wheels[1].r + 0.9;
    const s = Math.min(W / (span + 0.6), H / 3.4);
    const gy = v.wheels.reduce((a, w) => Math.min(a, w.y - w.r), 0);
    ctx.fillStyle = '#9bd17a'; ctx.fillRect(0, H * 0.86, W, H);
    ctx.setTransform(s, 0, 0, -s, W / 2 - ((v.wheels[0].x + v.wheels[1].x) / 2) * s, H * 0.86 + gy * s);
    const wheels = v.wheels.map(w => ({ x: w.x, y: w.y, a: 0.4, r: w.r }));
    drawVehicle(ctx, v, { x: 0, y: 0, a: 0 }, wheels, { t: 1, wind: 0.3, crashed: false });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.save.owned.includes(v.id)) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 0, W, H); }
  }
  thumbStage(c, st) {
    const ctx = c.getContext('2d'), W = c.width, H = c.height;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, st.sky[0]); g.addColorStop(1, st.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (st.sun) { ctx.fillStyle = st.sun.core; ctx.beginPath(); ctx.arc(W * st.sun.x, H * st.sun.y, 14, 0, TAU); ctx.fill(); }
    if (st.planet) { ctx.fillStyle = '#3d7fd6'; ctx.beginPath(); ctx.arc(W * 0.75, H * 0.25, 12, 0, TAU); ctx.fill(); }
    const fake = { s: 9, y: 0, x: 60 };
    st.layers.forEach(L => {
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) {
        const u = (x - W / 2 + fake.x * fake.s * L.par) / (fake.s * L.sc);
        ctx.lineTo(x, H * 0.72 - this.game.layerH(L, u) * fake.s * L.sc);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = L.color; ctx.fill();
    });
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 3) ctx.lineTo(x, H * 0.8 - st.height(150 + x * 0.35, st.seed) * 2.2);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = st.ground.soil; ctx.fill();
    ctx.beginPath();
    for (let x = 0; x <= W; x += 3) ctx.lineTo(x, H * 0.8 - st.height(150 + x * 0.35, st.seed) * 2.2 + 3);
    ctx.lineWidth = 6; ctx.strokeStyle = st.ground.top; ctx.stroke();
    if (!this.save.stages.includes(st.id)) { ctx.fillStyle = 'rgba(42,38,51,0.35)'; ctx.fillRect(0, 0, W, H); }
  }

  openSettings() {
    $('resetAsk').hidden = true; $('resetYes').hidden = true;
    this.open('setM');
  }
}

// boot (state survives a republish through claude.hot when it is available)
{
  const start = data => {
    const ui = new UI(loadSave(data));
    window.rascal = ui;
    const fonts = document.fonts && document.fonts.ready;
    if (fonts) fonts.then(() => ui.renderList()).catch(() => {});
  };
  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? {});
}
