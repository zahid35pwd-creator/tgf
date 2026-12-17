'use strict';
// Renderer, camera, particles, input and the main loop.

const STEP = 1 / 240;

class Game {
  constructor(cv, els) {
    this.cv = cv;
    this.ctx = cv.getContext('2d');
    this.els = els;
    this.sound = new Sound();
    this.mode = 'garage';
    this.run = null;
    this.keys = { gas: false, brake: false };
    this.pads = { gas: new Set(), brake: new Set() };
    this.cam = { x: 0, y: 2, s: 50, shake: 0, init: false };
    this.parts = [];
    this.pops = [];
    this.t = 0; this.acc = 0; this.last = 0;
    this.quality = 1; this.slow = 0;
    this.focus = { fx: 0.5, fy: 0.5 };
    this.hud = {};
    this.combo = 0; this.lastCoin = 0; this.beepT = 0; this.smokeT = 0;
    this.onEnd = null;
    const rnd = rng32(99);
    this.stars = Array.from({ length: 140 }, () => [rnd(), rnd() * 0.75, 0.6 + rnd() * 1.6, rnd() * 6]);
    this.clouds = Array.from({ length: 7 }, (_, i) => [i / 7 + rnd() * 0.08, 0.06 + rnd() * 0.26, 0.7 + rnd() * 0.7]);
    this.embers = Array.from({ length: 50 }, () => [rnd(), rnd(), 0.5 + rnd(), rnd() * 6]);
    this.resize();
    addEventListener('resize', () => this.resize());
    this.bindInput();
    requestAnimationFrame(ts => this.frame(ts));
  }

  // ------------------------------------------------------------ setup
  resize() {
    const W = innerWidth, H = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2) * this.quality;
    this.W = W; this.H = H; this.dpr = Math.max(1, dpr);
    this.cv.width = Math.round(W * this.dpr);
    this.cv.height = Math.round(H * this.dpr);
    this.sky = null;
  }

  scene(stage, veh, up, best) {
    this.run = new Run(stage, veh, up, { best });
    this.parts.length = 0; this.pops.length = 0;
    this.cam.init = false; this.sky = null;
    this.acc = 0;
    return this.run;
  }

  start(stage, veh, up, best) {
    this.sound.init();
    this.scene(stage, veh, up, best);
    this.mode = 'run';
    this.hud = {};
    this.combo = 0;
    this.updateCam(0.016);
    this.sound.engineStart();
  }

  pause(on) {
    if (on && this.mode === 'run') { this.mode = 'paused'; this.sound.engineStop(); }
    else if (!on && this.mode === 'paused') { this.mode = 'run'; this.last = performance.now(); this.sound.engineStart(); }
  }

  toGarage(stage, veh, up, best) {
    this.sound.engineStop();
    this.mode = 'garage';
    this.scene(stage, veh, up, best);
  }

  // ------------------------------------------------------------ input
  bindInput() {
    const map = { ArrowRight: 'gas', KeyD: 'gas', ArrowUp: 'gas', KeyW: 'gas', ArrowLeft: 'brake', KeyA: 'brake', ArrowDown: 'brake', KeyS: 'brake' };
    addEventListener('keydown', e => {
      const k = map[e.code];
      if (k && (this.mode === 'run' || this.mode === 'garage')) {
        if (this.mode === 'run') { this.keys[k] = true; e.preventDefault(); }
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && (this.mode === 'run' || this.mode === 'paused')) {
        e.preventDefault();
        this.onPauseKey && this.onPauseKey();
      }
    });
    addEventListener('keyup', e => { const k = map[e.code]; if (k) this.keys[k] = false; });
    addEventListener('blur', () => this.releaseAll());
  }
  bindPedal(el, kind) {
    const down = e => {
      e.preventDefault();
      this.sound.init();
      this.pads[kind].add(e.pointerId);
      el.classList.add('on');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const up = e => {
      this.pads[kind].delete(e.pointerId);
      if (!this.pads[kind].size) el.classList.remove('on');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  releaseAll() {
    this.keys.gas = this.keys.brake = false;
    this.pads.gas.clear(); this.pads.brake.clear();
    document.querySelectorAll('.pedal.on').forEach(p => p.classList.remove('on'));
  }
  get gas() { return this.keys.gas || this.pads.gas.size > 0; }
  get brake() { return this.keys.brake || this.pads.brake.size > 0; }

  // ------------------------------------------------------------ loop
  frame(ts) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.1, Math.max(0, (ts - (this.last || ts)) / 1000));
    this.last = ts;
    if (!this.run) return;
    // drop resolution if the device struggles
    if (dt > 0.026) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    if (this.slow > 90 && this.dpr > 1) { this.quality *= 0.8; this.slow = 0; this.resize(); }

    const run = this.run;
    if (this.mode !== 'paused') {
      this.t += dt;
      this.acc += dt;
      let n = 0;
      const live = this.mode === 'run';
      while (this.acc >= STEP && n < 30) {
        run.step(STEP, live && this.gas, live && this.brake);
        this.acc -= STEP; n++;
      }
      if (n >= 30) this.acc = 0;
      this.handleEvents(run);
      this.effects(dt);
      this.updateCam(dt);
      if (this.mode === 'run') this.updateHud();
    }
    this.render();
  }

  handleEvents(run) {
    const S = this.sound;
    for (const e of run.events) {
      switch (e.type) {
        case 'coin': {
          this.combo = this.t - this.lastCoin < 0.45 ? this.combo + 1 : 0;
          this.lastCoin = this.t;
          S.coin(this.combo);
          this.pops.push({ x: e.x, y: e.y + 0.4, text: '+' + e.v, life: 0.8, c: '#fff6c2' });
          for (let k = 0; k < 4; k++) this.spark(e.x, e.y, '#fff3a6');
          this.bump('coins');
          break;
        }
        case 'fuel':
          S.fuel();
          this.popup('Fuel refilled', 'fuel');
          for (let k = 0; k < 10; k++) this.spark(e.x, e.y, '#ffd23f');
          this.bump('fuel');
          break;
        case 'land': {
          if (e.v > 6) {
            S.land(e.v);
            this.cam.shake = Math.min(0.35, e.v * 0.02);
            for (const w of run.car.wheels) {
              const sh = w.b.shape;
              if (!sh.touch) continue;
              for (let k = 0; k < 6; k++) this.dust(sh.px, sh.py, (Math.random() - 0.5) * 6, Math.random() * 2.5, 0.5);
            }
          }
          break;
        }
        case 'flip': {
          const name = (e.n === 1 ? '' : e.n === 2 ? 'Double ' : e.n === 3 ? 'Triple ' : e.n + 'x ') + (e.back ? 'backflip' : 'frontflip');
          this.popup(name.charAt(0).toUpperCase() + name.slice(1) + '  +' + e.v, 'trick');
          S.bonus();
          break;
        }
        case 'air':
          this.popup('Air time ' + e.t.toFixed(1) + ' s  +' + e.v, 'trick');
          S.bonus();
          break;
        case 'mile':
          this.popup(fmtInt(e.d) + ' m  +' + e.v, 'mile');
          S.fanfare();
          for (let k = 0; k < 40; k++) this.confetti(run.car.chassis.x + 2, run.car.chassis.y + 3);
          break;
        case 'nofuel':
          this.popup('Out of fuel', 'warn');
          S.nope();
          break;
        case 'crash':
          S.crash();
          this.cam.shake = 0.4;
          S.engineStop();
          break;
        case 'end':
          S.engineStop();
          if (this.mode === 'run') {
            this.mode = 'over';
            const r = run;
            setTimeout(() => this.onEnd && this.onEnd(r), 500);
          }
          break;
      }
    }
    run.events.length = 0;
  }

  // ------------------------------------------------------------ particles
  part(o) { if (this.parts.length < 400) this.parts.push(o); }
  dust(x, y, vx, vy, size) {
    this.part({ k: 0, x, y, vx, vy, g: 1.5, life: 0.5 + Math.random() * 0.4, max: 0.9, s: size * (0.5 + Math.random() * 0.5), grow: 0.5, c: this.run.stage.dust, a: 0.6 });
  }
  smoke(x, y, vx, vy) {
    this.part({ k: 0, x, y, vx, vy, g: -1.2, life: 0.9, max: 0.9, s: 0.12, grow: 0.6, c: '#b9b6bd', a: 0.5 });
  }
  spark(x, y, c) {
    const a = Math.random() * TAU, v = 2 + Math.random() * 4;
    this.part({ k: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 4, life: 0.5, max: 0.5, s: 0.12, grow: -0.1, c, a: 1 });
  }
  confetti(x, y) {
    const cols = ['#ff5a36', '#ffd23f', '#3fa9e6', '#ffffff', '#ff6b81'];
    this.part({ k: 2, x: x + (Math.random() - 0.5) * 6, y, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 6, g: 7, life: 2, max: 2, s: 0.16, grow: 0, c: cols[(Math.random() * 5) | 0], a: 1, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12 });
  }

  effects(dt) {
    const run = this.run, car = run.car, ch = car.chassis;
    // tyre dust and spin-out spray
    if (this.mode !== 'paused') {
      for (const w of car.wheels) {
        const sh = w.b.shape;
        if (!sh.touch) continue;
        const rx = sh.px - w.b.x, ry = sh.py - w.b.y;
        const vx = w.b.vx - w.b.w * ry, vy = w.b.vy + w.b.w * rx;
        const slip = Math.abs(vx * -sh.ny + vy * sh.nx);
        const sp = Math.abs(w.b.vx);
        if ((slip > 2.5 && Math.random() < 0.5) || (sp > 7 && Math.random() < 0.12)) {
          this.dust(sh.px, sh.py + 0.05, -Math.sign(-w.b.w) * (1 + Math.random() * 2.5) * (slip > 2.5 ? 1.5 : 0.6), 0.5 + Math.random() * 2, slip > 2.5 ? 0.35 : 0.25);
        }
      }
      // exhaust
      this.smokeT -= dt;
      if (car.gas && this.smokeT <= 0 && !run.crashed) {
        this.smokeT = 0.07;
        const [ex, ey] = car.def.exhaust, c = Math.cos(ch.a), s = Math.sin(ch.a);
        const wx = ch.x + c * ex - s * ey, wy = ch.y + s * ex + c * ey;
        this.smoke(wx, wy, ch.vx * 0.5 - c * 1.2, ch.vy * 0.5 + 0.6);
      }
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      p.vx *= 1 - 1.5 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.s = Math.max(0.01, p.s + p.grow * dt);
      if (p.r != null) p.r += p.vr * dt;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt; p.y += dt * 1.2;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 1.2);
    // engine and low fuel beeps
    if (this.mode === 'run') {
      this.sound.engineUpdate(car.rpm, car.gas);
      if (run.fuel < 0.2 && run.fuel > 0 && !run.crashed) {
        this.beepT -= dt;
        if (this.beepT <= 0) { this.beepT = 0.9; this.sound.beep(); }
      }
    }
  }

  // ------------------------------------------------------------ camera
  updateCam(dt) {
    const run = this.run, ch = run.car.chassis, cam = this.cam, W = this.W, H = this.H;
    const sp = run.car.speed;
    const portrait = H > W * 1.05;
    let s, tx, ty;
    if (this.mode === 'garage') {
      s = Math.min(H / (portrait ? 11 : 8.5), W / (portrait ? 7.5 : 13));
      tx = ch.x + (0.5 - this.focus.fx) * W / s;
      ty = ch.y + (this.focus.fy - 0.5) * H / s;
    } else {
      // pull back on big jumps so the ground stays in view
      const air = clamp(ch.y - run.T.heightAt(ch.x) - 1.5, 0, 14);
      const vh = 13 + clamp(sp * 0.22, 0, 6) + air * 0.7;
      s = Math.min(H / vh, W / (portrait ? 11 + clamp(sp * 0.1, 0, 3) + air * 0.4 : 22 + air));
      tx = ch.x + clamp(ch.vx * 0.3, -3, 6) + W / s * 0.06;
      ty = ch.y + 1.2 - air * 0.4 + clamp(ch.vy * 0.12, -2.5, 2.5);
    }
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.s = s; cam.init = true; }
    const k1 = 1 - Math.exp(-5 * dt), k2 = 1 - Math.exp(-4 * dt), k3 = 1 - Math.exp(-1.6 * dt);
    cam.x += (tx - cam.x) * k1;
    cam.y += (ty - cam.y) * k2;
    cam.s += (s - cam.s) * k3;
  }

  // ------------------------------------------------------------ HUD
  updateHud() {
    const run = this.run, el = this.els, h = this.hud;
    if (!h.hint && (this.keys.gas || run.time > 6)) { h.hint = true; el.hint.hidden = true; }
    const f = Math.round(run.fuel * 200) / 2;
    if (f !== h.f) {
      h.f = f;
      el.fuelFill.style.width = f + '%';
      el.fuelPill.classList.toggle('low', run.fuel < 0.25);
    }
    const d = Math.floor(run.dist);
    if (d !== h.d) { h.d = d; el.distNow.textContent = fmtInt(d) + ' m'; }
    if (run.coins !== h.c) { h.c = run.coins; el.coinNow.textContent = fmtInt(run.coins); }
  }
  bump(which) {
    const el = which === 'coins' ? this.els.coinPill : this.els.fuelPill;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
  popup(text, kind) {
    const box = this.els.pops;
    const p = document.createElement('div');
    p.className = 'pop ' + (kind || '');
    p.textContent = text;
    box.appendChild(p);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => p.remove(), 1700);
  }

  // ------------------------------------------------------------ rendering
  render() {
    const ctx = this.ctx, W = this.W, H = this.H, dpr = this.dpr, run = this.run, st = run.stage, cam = this.cam;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(ctx, st);
    this.drawLayers(ctx, st);
    const s = cam.s;
    const sh = cam.shake, shx = sh ? (Math.random() - 0.5) * sh * s : 0, shy = sh ? (Math.random() - 0.5) * sh * s : 0;
    ctx.setTransform(s * dpr, 0, 0, -s * dpr, (W / 2 - cam.x * s + shx) * dpr, (H / 2 + cam.y * s + shy) * dpr);
    const x0 = cam.x - W / 2 / s - 1, x1 = cam.x + W / 2 / s + 1, yb = cam.y - H / 2 / s - 1;
    run.T.ensure(x1 + 10);
    this.drawDecos(ctx, run, x0, x1);
    this.drawTerrain(ctx, run, x0, x1, yb);
    this.drawItems(ctx, run, x0, x1);
    this.drawCar(ctx, run);
    this.drawParts(ctx);
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      worldText(ctx, p.text, p.x + 0.03, p.y - 0.03, 0.5, INK);
      worldText(ctx, p.text, p.x, p.y, 0.5, p.c);
    }
    ctx.globalAlpha = 1;
  }

  drawSky(ctx, st) {
    const W = this.W, H = this.H;
    if (!this.sky || this.skyFor !== st.id + H) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, st.sky[0]);
      g.addColorStop(0.62, st.sky[1]);
      g.addColorStop(1, st.horizon);
      this.sky = g; this.skyFor = st.id + H;
    }
    ctx.fillStyle = this.sky;
    ctx.fillRect(0, 0, W, H);
    const k = Math.min(W, H) / 700, t = this.t, cam = this.cam;
    if (st.stars) {
      ctx.fillStyle = '#ffffff';
      for (const [x, y, r, ph] of this.stars) {
        ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.5 + ph);
        const sx = ((x * W - cam.x * cam.s * 0.01) % W + W) % W;
        ctx.fillRect(sx, y * H, r, r);
      }
      ctx.globalAlpha = 1;
    }
    if (st.sun) {
      const S = st.sun, x = S.x * W, y = S.y * H, r = S.r * Math.max(0.7, k);
      ctx.fillStyle = S.glow;
      ctx.beginPath(); circ(ctx, x, y, r * 2.4); ctx.fill();
      ctx.beginPath(); circ(ctx, x, y, r * 1.55); ctx.fill();
      ctx.fillStyle = S.core;
      ctx.beginPath(); circ(ctx, x, y, r); ctx.fill();
    }
    if (st.planet) {
      const P = st.planet, x = P.x * W, y = P.y * H, r = P.r * Math.max(0.7, k);
      ctx.fillStyle = 'rgba(110,160,255,0.16)';
      ctx.beginPath(); circ(ctx, x, y, r * 1.35); ctx.fill();
      ctx.save();
      ctx.beginPath(); circ(ctx, x, y, r); ctx.clip();
      ctx.fillStyle = '#3d7fd6'; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.fillStyle = '#62b87c';
      ctx.beginPath(); circ(ctx, x - r * 0.3, y - r * 0.2, r * 0.45); circ(ctx, x + r * 0.45, y + r * 0.35, r * 0.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.5, r * 0.6, r * 0.08, -0.15, 0, TAU); ctx.ellipse(x + r * 0.2, y + r * 0.15, r * 0.7, r * 0.07, -0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(4,6,20,0.55)';
      ctx.beginPath(); circ(ctx, x + r * 0.55, y + r * 0.2, r * 1.05); ctx.fill();
      ctx.restore();
    }
    if (st.clouds) {
      ctx.fillStyle = st.clouds;
      const span = W + 600;
      for (const [cx, cy, sc] of this.clouds) {
        const x = (((cx * span - cam.x * cam.s * 0.04 - t * 6 * sc) % span) + span) % span - 300;
        const y = cy * H, r = 26 * sc * Math.max(0.8, k);
        ctx.beginPath();
        circ(ctx, x, y, r); circ(ctx, x + r * 1.1, y - r * 0.35, r * 1.25); circ(ctx, x + r * 2.3, y, r * 0.95);
        ctx.rect(x, y, r * 2.3, r * 0.95);
        ctx.fill();
      }
    }
  }

  layerH(L, u) {
    const f = L.freq;
    switch (L.kind) {
      case 'mountain': {
        const r = 1 - Math.abs(gnoise(u * f, 17));
        return L.base + L.amp * (0.12 + 0.88 * r * r + 0.1 * gnoise(u * f * 3.3, 5));
      }
      case 'dune': {
        const r = 1 - Math.abs(gnoise(u * f, 23));
        return L.base + L.amp * r * r;
      }
      case 'mesa': {
        const v = gnoise(u * f * 0.7, 31);
        return L.base + L.amp * (0.12 + 0.8 * smoothStep(0.02, 0.2, v) + 0.06 * gnoise(u * f * 4, 3));
      }
      case 'crater':
        return L.base + L.amp * (0.5 + 0.35 * gnoise(u * f, 41) + 0.25 * Math.abs(gnoise(u * f * 3.7, 43)));
      case 'volcano': {
        const r = 1 - Math.abs(gnoise(u * f, 17));
        let h = L.base + L.amp * (0.1 + 0.7 * r * r);
        const cw = 2.2 / f, c = Math.floor(u / cw), cx = (c + 0.5) * cw;
        if (hash1(c, 7) < 0.55) {
          const cone = L.base + L.amp * 1.25 * (1 - Math.abs(u - cx) / (cw * 0.42));
          h = Math.max(h, Math.min(cone, L.base + L.amp * 1.15));
        }
        return h;
      }
      default:
        return L.base + L.amp * (0.5 + 0.5 * gnoise(u * f, 11) + 0.12 * gnoise(u * f * 2.7, 13));
    }
  }

  drawLayers(ctx, st) {
    const W = this.W, H = this.H, cam = this.cam, step = 6;
    for (const L of st.layers) {
      const sc = cam.s * L.sc;
      const base = H * 0.62 + clamp(cam.y * cam.s * L.par * 0.5, -H * 0.2, H * 0.2);
      const off = cam.x * cam.s * L.par;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let sx = 0; sx <= W + step; sx += step) {
        const u = (sx - W / 2 + off) / sc;
        ctx.lineTo(sx, base - this.layerH(L, u) * sc);
      }
      ctx.lineTo(W + step, H);
      ctx.closePath();
      ctx.fillStyle = L.color;
      ctx.fill();
      if (L.snow) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = L.snow;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let sx = 0; sx <= W + step; sx += step) {
          const u = (sx - W / 2 + off) / sc;
          const cut = L.base + L.amp * (0.7 + 0.06 * gnoise(u * L.freq * 6, 9));
          ctx.lineTo(sx, base - cut * sc);
        }
        ctx.lineTo(W + step, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (L.glow) {
        const f = L.freq, cw = 2.2 / f;
        const u0 = (-W / 2 + off) / sc, u1 = (W / 2 + off) / sc;
        for (let c = Math.floor(u0 / cw); c <= Math.floor(u1 / cw); c++) {
          if (hash1(c, 7) >= 0.55) continue;
          const cx = (c + 0.5) * cw, sx = cx * sc - off + W / 2, sy = base - (L.base + L.amp * 1.15) * sc;
          const pulse = 0.6 + 0.4 * Math.sin(this.t * 2 + c);
          ctx.fillStyle = 'rgba(255,122,46,' + (0.18 * pulse) + ')';
          ctx.beginPath(); circ(ctx, sx, sy, 40 * pulse * Math.max(0.6, cam.s / 50)); ctx.fill();
          ctx.fillStyle = L.glow;
          ctx.beginPath(); ctx.ellipse(sx, sy + 2, Math.max(3, 0.034 * cw * sc), 3, 0, 0, TAU); ctx.fill();
        }
      }
    }
    if (st.embers) {
      ctx.fillStyle = '#ffb35c';
      for (const [x, y, sp, ph] of this.embers) {
        const yy = ((y - this.t * 0.04 * sp) % 1 + 1) % 1;
        const xx = ((x * W + Math.sin(this.t + ph) * 20 - cam.x * cam.s * 0.2) % W + W) % W;
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(this.t * 3 + ph);
        ctx.fillRect(xx, yy * H, 2.5 * sp, 2.5 * sp);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawTerrain(ctx, run, x0, x1, yb) {
    const T = run.T, G = run.stage.ground, dx = T.dx;
    const i0 = clamp(Math.floor((x0 - T.x0) / dx), 0, T.n - 1), i1 = clamp(Math.ceil((x1 - T.x0) / dx), 0, T.n - 1);
    const X = i => T.x0 + i * dx;
    const band = (off, close) => {
      ctx.beginPath();
      if (close) ctx.moveTo(X(i0), yb - 1);
      for (let i = i0; i <= i1; i++) ctx.lineTo(X(i), T.h[i] - off);
      if (close) { ctx.lineTo(X(i1), yb - 1); ctx.closePath(); }
    };
    band(0, true); ctx.fillStyle = G.soil; ctx.fill();
    band(1.7, true); ctx.fillStyle = mix(G.soil, G.deep, 0.45); ctx.fill();
    band(4.2, true); ctx.fillStyle = G.deep; ctx.fill();
    // buried stones and specks
    for (let i = i0; i <= i1; i++) {
      const hsh = hash1(i, 77);
      if (hsh < 0.1) {
        const d = 0.7 + hash1(i, 78) * 3.2, r = 0.12 + hash1(i, 79) * 0.22;
        ctx.beginPath(); ctx.ellipse(X(i), T.h[i] - d, r * 1.4, r, 0, 0, TAU);
        ctx.fillStyle = G.stone; ctx.fill();
        ctx.beginPath(); ctx.ellipse(X(i) - r * 0.3, T.h[i] - d + r * 0.3, r * 0.5, r * 0.28, 0, 0, TAU);
        ctx.fillStyle = tint(G.stone, 0.3); ctx.fill();
      } else if (hsh > 0.86) {
        ctx.fillStyle = G.speck;
        const d = 0.5 + hash1(i, 80) * 2.5;
        if (run.stage.id === 'ember') {
          ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.t * 2 + i);
          ctx.fillRect(X(i), T.h[i] - d, 0.5, 0.06);
          ctx.globalAlpha = 1;
        } else ctx.fillRect(X(i), T.h[i] - d, 0.1, 0.1);
      }
    }
    // surface bands
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    band(0.34); strokeC(ctx, G.edge, 0.7);
    band(0.25); strokeC(ctx, G.top, 0.5);
    if (G.ice) {
      for (let i = i0; i < i1; i++) {
        if (!T.s[i]) continue;
        let j = i; while (j < i1 && T.s[j]) j++;
        ctx.beginPath();
        for (let k = i; k <= j; k++) ctx.lineTo(X(k), T.h[k] - 0.25);
        strokeC(ctx, G.ice, 0.5);
        ctx.beginPath();
        for (let k = i; k <= j; k++) ctx.lineTo(X(k), T.h[k] - 0.08);
        strokeC(ctx, G.iceHi, 0.09);
        i = j;
      }
    }
    band(0.07); strokeC(ctx, G.topHi, 0.1);
    // grass tufts on the meadow
    if (run.stage.id === 'meadow') {
      ctx.fillStyle = G.top;
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        if (hash1(i, 91) > 0.45) continue;
        const x = X(i) + 0.25, y = T.h[i] + (T.h[i + 1] - T.h[i]) * 0.5;
        ctx.moveTo(x - 0.12, y - 0.05); ctx.lineTo(x - 0.05, y + 0.18); ctx.lineTo(x, y - 0.02); ctx.lineTo(x + 0.08, y + 0.14); ctx.lineTo(x + 0.13, y - 0.05);
      }
      ctx.fill();
    }
  }

  drawDecos(ctx, run, x0, x1) {
    const ds = run.T.decos, st = run.stage, t = this.t;
    for (const d of ds) {
      if (d.x < x0 - 8) continue;
      if (d.x > x1 + 8) break;
      ctx.save();
      ctx.translate(d.x, d.y - 0.12);
      ctx.scale(d.f * d.s, d.s);
      if (d.t === 'rock' || d.t === 'moonrock' || d.t === 'bones') ctx.rotate(Math.atan(d.sl || 0) * d.f);
      ctx.lineJoin = 'round';
      DECOR[d.t](ctx, d, t, st);
      ctx.restore();
    }
    if (run.best > 15) {
      const bx = run.startX + run.best;
      if (bx > x0 - 2 && bx < x1 + 2) drawBestFlag(ctx, bx, run.T.heightAt(bx) - 0.1, t);
    }
  }

  drawItems(ctx, run, x0, x1) {
    const its = run.T.items, t = this.t;
    let i = Math.max(0, run.itemIdx - 5);
    for (; i < its.length; i++) {
      const it = its[i];
      if (it.x > x1 + 2) break;
      if (it.taken || it.x < x0 - 2) continue;
      if (it.type === 'coin') drawCoin(ctx, it.x, it.y, it.v, t + it.t);
      else drawFuel(ctx, it.x, it.y, t + it.t);
    }
  }

  drawCar(ctx, run) {
    const car = run.car, ch = car.chassis, T = run.T;
    // flat shadow on the ground
    const gy = T.heightAt(ch.x), hgt = ch.y - gy;
    const a = clamp(0.28 - hgt * 0.03, 0, 0.28);
    if (a > 0.01) {
      ctx.save();
      ctx.translate(ch.x + 0.3, gy - 0.18);
      ctx.rotate(Math.atan(T.slopeAt(ch.x)));
      ctx.fillStyle = 'rgba(20,16,30,' + a + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, 2.1, 0.16, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const sp = car.speed;
    const fx = {
      t: this.t, crashed: run.crashed, wind: clamp(sp / 18, 0, 1),
      bob: clamp(-ch.vy * 0.004, -0.03, 0.03), nod: run.crashed ? 0.3 : clamp(ch.w * -0.02, -0.15, 0.15),
    };
    const wheels = car.wheels.map(w => ({ x: w.b.x, y: w.b.y, a: w.b.a, r: w.r }));
    drawVehicle(ctx, car.def, ch, wheels, fx);
  }

  drawParts(ctx) {
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.4)) * p.a;
      ctx.fillStyle = p.c;
      if (p.k === 2) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      } else {
        ctx.beginPath(); circ(ctx, p.x, p.y, p.s); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
