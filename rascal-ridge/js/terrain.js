'use strict';
// Endless heightfield for one stage, generated lazily as the car moves right,
// plus the things placed along it: coins, fuel cans, scenery and distance signs.

class Terrain {
  constructor(stage) {
    this.st = stage;
    this.seed = stage.seed;
    this.dx = 0.5;
    this.x0 = -48;
    this.cap = 8192;
    this.h = new Float32Array(this.cap);
    this.s = new Uint8Array(this.cap);
    this.n = 0;
    this.mus = stage.surfaces.map(s => s.mu);
    this.items = [];
    this.decos = [];
    this.rng = rng32(this.seed * 7 + 3);
    this.drng = rng32(this.seed * 13 + 5);
    this.fuelXs = [];
    this.nextFuel = stage.fuel.first;
    this.fuelK = 0;
    this.nextCoin = 34;
    this.nextDeco = -44;
    this.nextSign = 100;
    this.mileK = 0;
    this.itemsTo = -50;
    this.decoW = stage.decor.reduce((a, d) => a + d[1], 0);
    this.ensure(160);
  }

  muAt(i) { return this.mus[this.s[i]]; }

  ensure(x) {
    const to = x + 20 > this.itemsTo ? Math.ceil((x + 20) / 50) * 50 + 50 : this.itemsTo;
    this._heights(Math.max(x + 60, to + 30));
    if (to > this.itemsTo) this._gen(to);
  }

  _heights(x) {
    const need = Math.ceil((x - this.x0) / this.dx) + 2;
    if (need > this.cap) {
      let cap = this.cap;
      while (cap < need) cap *= 2;
      const h = new Float32Array(cap), s = new Uint8Array(cap);
      h.set(this.h); s.set(this.s);
      this.h = h; this.s = s; this.cap = cap;
    }
    const st = this.st, seed = this.seed, m = st.maxSlope * this.dx;
    while (this.n < need) {
      const wx = this.x0 + this.n * this.dx;
      const raw = st.height(wx, seed);
      if (wx <= 8) this.h[this.n] = raw;
      else {
        // soft cap on steepness so no hill becomes a sheer wall
        const ds = raw - this.prevRaw, q = ds / m;
        this.h[this.n] = this.h[this.n - 1] + ds / Math.sqrt(Math.sqrt(1 + q * q * q * q));
      }
      this.prevRaw = raw;
      this.s[this.n] = st.surface ? st.surface(wx, seed) : 0;
      this.n++;
    }
  }

  idx(x) { return clamp(Math.floor((x - this.x0) / this.dx), 0, this.n - 2); }
  heightAt(x) {
    let f = (x - this.x0) / this.dx;
    const i = Math.floor(f);
    if (i < 0) return this.h[0];
    if (i >= this.n - 1) return this.h[this.n - 1];
    f -= i;
    return this.h[i] + (this.h[i + 1] - this.h[i]) * f;
  }
  slopeAt(x) {
    const i = this.idx(x);
    return (this.h[i + 1] - this.h[i]) / this.dx;
  }
  surfAt(x) { return this.s[this.idx(x)]; }

  _nearFuel(x, pad) {
    if (Math.abs(x - this.nextFuel) < pad + 24) return true;
    for (let k = this.fuelXs.length - 1; k >= 0 && k >= this.fuelXs.length - 3; k--) {
      if (Math.abs(x - this.fuelXs[k]) < pad) return true;
    }
    return false;
  }

  _gen(toX) {
    const st = this.st, R = this.rng, D = this.drng;
    const start = this.items.length;
    while (this.nextFuel < toX) {
      // settle the can just up the slope after the lowest spot nearby: cars climbing
      // out of a dip are on their wheels there, rather than flying over it
      let x = this.nextFuel, low = 1e9;
      for (let cx = this.nextFuel - 24; cx <= this.nextFuel + 24; cx += 1) {
        const hh = this.heightAt(cx);
        if (hh < low) { low = hh; x = cx; }
      }
      for (let k = 0; k < 20 && this.heightAt(x) < low + 1.1; k++) x += 0.5;
      this.items.push({ type: 'fuel', x, y: this.heightAt(x) + 0.95, r: 0.8, taken: false, t: R() * 6 });
      this.fuelXs.push(x);
      this.fuelK++;
      this.nextFuel += st.fuel.gap + st.fuel.grow * this.fuelK;
    }
    while (this.nextCoin < toX) {
      const x0 = this.nextCoin;
      const n = 5 + Math.floor(R() * 5);
      const arc = R() < 0.3;
      const v = coinValueAt(x0);
      for (let k = 0; k < n; k++) {
        const x = x0 + k * 1.25;
        if (this._nearFuel(x, 4)) continue;
        let y = this.heightAt(x) + 1.05;
        if (arc) y += 1.7 * Math.sin(Math.PI * k / (n - 1));
        this.items.push({ type: 'coin', x, y, r: 0.38, v, taken: false, t: k * 0.35 });
      }
      this.nextCoin = x0 + n * 1.25 + st.coinGap[0] + R() * (st.coinGap[1] - st.coinGap[0]);
    }
    if (this.items.length > start) {
      const fresh = this.items.splice(start).sort((a, b) => a.x - b.x);
      for (const it of fresh) this.items.push(it);
    }
    // scenery
    while (this.nextDeco < toX) {
      const x = this.nextDeco;
      this.nextDeco += 2.5 + D() * 8;
      let pick = D() * this.decoW, type = st.decor[0][0];
      for (const [t, w] of st.decor) { if ((pick -= w) <= 0) { type = t; break; } }
      const sl = Math.abs(this.slopeAt(x));
      if (sl > 0.55 || (x > -6 && x < 8)) continue;
      const big = type === 'windmill' || type === 'igloo' || type === 'lander' || type === 'dish';
      if (big && sl > 0.25) continue;
      this.decos.push({ t: type, x, y: this.heightAt(x), s: 0.8 + D() * 0.45, v: D(), f: D() < 0.5 ? -1 : 1, sl: this.slopeAt(x) });
    }
    while (this.nextSign < toX) {
      const x = this.nextSign;
      const mile = MILESTONES.includes(x);
      this.decos.push({ t: mile ? 'arch' : 'sign', x, y: this.heightAt(x), text: x + ' m', s: 1, v: 0, f: 1 });
      this.nextSign += 100;
    }
    if (!this.started) {
      this.started = true;
      this.decos.push({ t: 'start', x: 4.5, y: 0, s: 1, v: 0, f: 1 });
    }
    this.decos.sort((a, b) => a.x - b.x);
    this.itemsTo = toX;
  }
}
