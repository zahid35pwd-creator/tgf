'use strict';
// Game rules on top of the physics: the vehicle and its controls, fuel, pickups, tricks,
// milestones and how a run ends. No DOM in here, so it also runs headless for tests.

class Vehicle {
  constructor(def, up, world, x, gravity, power) {
    this.def = def;
    const st = (this.st = tunedStats(def, up));
    this.power = power || 1;
    st.force *= this.power;
    const W = (this.world = world);
    const ch = (this.chassis = new Body(def.mass, def.inertia));
    for (const [hx, hy, hr] of def.hull) ch.addCircle(hx, hy, hr, 'hull', 0.55);
    this.head = ch.addCircle(def.head[0], def.head[1], def.head[2], 'head', 0.5);
    ch.linDrag = def.drag;
    ch.maxW = 14;
    W.add(ch);
    // static load on each axle decides its spring rate
    const ws = def.wheels, span = ws[1].x - ws[0].x;
    const share = [ws[1].x / span, -ws[0].x / span];
    const om = TAU * st.suspF;
    this.wheels = ws.map((wd, i) => {
      const w = new Body(wd.m, 0.6 * wd.m * wd.r * wd.r);
      w.maxW = 160;
      w.angDamp = 0.05;
      w.shape = w.addCircle(0, 0, wd.r, 'wheel', st.grip);
      W.add(w);
      const sm = def.mass * share[i];
      const k = sm * om * om, c = 2 * sm * st.suspZ * om;
      const j = W.joint(new WheelJoint(ch, w, wd.x, wd.y, {
        k, c, rest: -sm * gravity / k,
        lower: -def.susp.ext * st.travel, upper: def.susp.comp * st.travel,
      }));
      return { b: w, j, r: wd.r, drive: wd.drive, spin: 0 };
    });
    this.place(x);
    this.grounded = false;
    this.touching = false;
    this.gas = 0; this.brake = 0;
    this.rpm = 0;
  }

  place(x) {
    const T = this.world.T, ch = this.chassis;
    let y = -1e9;
    for (const wd of this.def.wheels) y = Math.max(y, T.heightAt(x + wd.x) - wd.y + wd.r);
    ch.x = x; ch.y = y + 0.02; ch.a = 0; ch.vx = ch.vy = ch.w = 0;
    for (const w of this.wheels) {
      w.b.x = x + w.j.lx; w.b.y = ch.y + w.j.ly; w.b.vx = w.b.vy = w.b.w = 0; w.b.a = 0;
      w.j.pImp = w.j.sImp = w.j.mImp = w.j.loImp = w.j.upImp = 0;
    }
  }

  get speed() { return Math.hypot(this.chassis.vx, this.chassis.vy); }
  get fwd() { const c = this.chassis; return c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a); }

  control(gas, brake, canDrive) {
    const ch = this.chassis, st = this.st, def = this.def;
    let wheelTouch = false, any = false;
    for (const w of this.wheels) if (w.b.shape.touch) wheelTouch = true;
    for (const s of ch.shapes) if (s.touch) any = true;
    this.grounded = wheelTouch;
    this.touching = wheelTouch || any;
    const throttle = canDrive && gas ? 1 : 0;
    const braking = brake ? 1 : 0;
    this.gas = throttle; this.brake = braking;
    const fwd = this.fwd;
    for (const w of this.wheels) {
      const j = w.j, wmax = st.vmax / w.r;
      if (throttle && !braking) {
        j.motorOn = w.drive > 0;
        j.motorSpeed = -wmax;
        j.maxTorque = st.force * w.drive * w.r;
      } else if (braking) {
        if (fwd > 0.8 || !canDrive || throttle) {
          j.motorOn = true; j.motorSpeed = 0;
          j.maxTorque = def.brake * w.r / this.wheels.length * 2;
        } else {
          j.motorOn = w.drive > 0;
          j.motorSpeed = wmax * 0.3;
          j.maxTorque = st.force * 0.55 * w.drive * w.r;
        }
      } else {
        j.motorOn = true; j.motorSpeed = 0;
        j.maxTorque = st.force * 0.035 * w.r;
      }
    }
    // lean control: strong in the air, a nudge while on the ground
    const dir = throttle - braking;
    if (dir) {
      let tq = def.air * dir * (wheelTouch ? 0.22 * this.power : any ? 0.55 : 1);
      if (ch.w * dir > st.airW) tq = 0;
      ch.torque += tq;
    }
    // engine note
    let ws = 0;
    for (const w of this.wheels) if (w.drive) ws = Math.max(ws, Math.abs(w.b.w - ch.w) * w.r / st.vmax);
    const target = throttle ? 0.35 + 0.65 * Math.min(1, ws) : 0.12 + 0.5 * Math.min(1, ws);
    this.rpm += (target - this.rpm) * 0.04;
  }
}

class Run {
  constructor(stage, veh, up, opts) {
    opts = opts || {};
    this.stage = stage; this.veh = veh;
    this.T = new Terrain(stage);
    this.W = new World(this.T, stage.gravity);
    this.car = new Vehicle(veh, up, this.W, 0, stage.gravity, stage.power);
    this.startX = this.car.chassis.x;
    this.best = opts.best || 0;
    this.fuel = 1;
    this.dist = 0;
    this.coins = 0;
    this.time = 0;
    this.airT = 0; this.rot = 0; this.airVy = 0;
    this.crashed = false; this.crashT = 0;
    this.over = false; this.reason = '';
    this.noFuel = false; this.noFuelT = 0; this.slowT = 0; this.stuckT = 0;
    this.itemIdx = 0; this.mileIdx = 0;
    this.events = [];
    this.tally = { pickups: 0, air: 0, flips: 0, miles: 0, cans: 0, flipCount: 0, bestAir: 0, top: 0 };
  }

  emit(e) { this.events.push(e); }

  step(h, gas, brake) {
    const car = this.car, ch = car.chassis, T = this.T;
    this.time += h;
    T.ensure(ch.x + 80);
    const alive = !this.crashed && !this.over;
    const canDrive = alive && this.fuel > 0;
    car.control(alive && gas, alive && brake, canDrive);
    this.W.step(h);

    // fuel
    if (canDrive) {
      const st = car.st, idle = car.def.idle;
      this.fuel -= h * (idle + (1 - idle) * car.gas) / st.fuel;
      if (this.fuel <= 0) { this.fuel = 0; this.noFuel = true; this.emit({ type: 'nofuel' }); }
    }

    // distance and milestones
    const d = ch.x - this.startX;
    if (d > this.dist) this.dist = d;
    while (this.mileIdx < MILESTONES.length && this.dist >= MILESTONES[this.mileIdx]) {
      const m = MILESTONES[this.mileIdx++];
      const b = milestoneBonus(m);
      this.coins += b; this.tally.miles += b;
      this.emit({ type: 'mile', d: m, v: b });
    }
    const sp = car.speed;
    if (sp > this.tally.top) this.tally.top = sp;

    // pickups
    const its = T.items;
    while (this.itemIdx < its.length && its[this.itemIdx].x < ch.x - 8) this.itemIdx++;
    if (alive) {
      for (let i = this.itemIdx; i < its.length && its[i].x < ch.x + 8; i++) {
        const it = its[i];
        if (it.taken || !this._overlaps(it)) continue;
        it.taken = true;
        if (it.type === 'coin') {
          this.coins += it.v; this.tally.pickups += it.v;
          this.emit({ type: 'coin', v: it.v, x: it.x, y: it.y });
        } else if (it.type === 'fuel') {
          this.fuel = 1; this.noFuel = false; this.noFuelT = 0; this.tally.cans++;
          this.emit({ type: 'fuel', x: it.x, y: it.y });
        }
      }
    }

    // head on the ground ends the run
    if (alive && car.head.touch) this._crash('crash');

    // air time and flips
    if (!car.touching) {
      this.airT += h;
      this.rot += ch.w * h;
      this.airVy = ch.vy;
    } else {
      if (this.airT > 0.25 && !this.crashed) {
        this.emit({ type: 'land', v: Math.max(0, -this.airVy), air: this.airT });
        if (car.grounded) {
          const flips = Math.floor((Math.abs(this.rot) + 0.75) / TAU);
          if (flips > 0) {
            const b = 100 * flips;
            this.coins += b; this.tally.flips += b; this.tally.flipCount += flips;
            this.emit({ type: 'flip', n: flips, back: this.rot > 0, v: b });
          }
          if (this.airT >= 1.0) {
            const b = Math.round(this.airT * 2) * 10;
            this.coins += b; this.tally.air += b;
            this.tally.bestAir = Math.max(this.tally.bestAir, this.airT);
            this.emit({ type: 'air', t: this.airT, v: b });
          }
        }
      }
      this.airT = 0; this.rot = 0;
    }

    // stuck on the roof without the head touching
    if (alive && Math.cos(ch.a) < -0.2 && sp < 0.8 && car.touching) {
      this.stuckT += h;
      if (this.stuckT > 2.2) this._crash('stuck');
    } else this.stuckT = 0;

    // out of fuel: roll to a stop
    if (this.noFuel && alive) {
      this.noFuelT += h;
      if (sp < 0.5) this.slowT += h; else this.slowT = 0;
      if (this.slowT > 1.4 || this.noFuelT > 15) this._end('fuel');
    }

    if (this.crashed && !this.over) {
      this.crashT += h;
      if (this.crashT > 1.6) this._end(this.reason);
    }
  }

  _overlaps(it) {
    const car = this.car;
    // fuel cans also catch a car passing a few metres overhead
    const reach = it.type === 'fuel' ? (this.stage.gravity < 8 ? 6 : 3) : 0;
    for (const b of [car.chassis, car.wheels[0].b, car.wheels[1].b]) {
      const c = Math.cos(b.a), s = Math.sin(b.a);
      for (const sh of b.shapes) {
        const x = b.x + c * sh.x - s * sh.y, y = b.y + s * sh.x + c * sh.y;
        const dx = x - it.x, rr = sh.r + it.r;
        let dy = y - it.y;
        if (dy > 0) dy = Math.max(0, dy - reach);
        if (dx * dx + dy * dy < rr * rr) return true;
      }
    }
    return false;
  }

  _crash(reason) {
    this.crashed = true;
    this.reason = reason;
    this.emit({ type: 'crash', reason });
  }

  _end(reason) {
    if (this.over) return;
    this.over = true;
    this.reason = reason;
    this.emit({ type: 'end', reason });
  }
}
