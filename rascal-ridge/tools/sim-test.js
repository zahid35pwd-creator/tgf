// Headless driving test: loads the game's simulation scripts and lets a simple bot drive.
// Usage: node tools/sim-test.js [stageId|all] [vehicleId|all] [seconds]
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Int32Array, Uint8Array });
for (const f of ['util', 'physics', 'data', 'terrain', 'sim']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
}
vm.runInContext(`
function bot(run) {
  const ch = run.car.chassis, a = Math.atan2(Math.sin(ch.a), Math.cos(ch.a));
  if (!run.car.touching) {               // in the air: level out
    if (a > 0.25) return [0, 1];
    if (a < -0.25) return [1, 0];
    return [0, 0];
  }
  if (a > 0.75) return [0, ch.w > 0.3 ? 1 : 0];   // tipping back: ease off
  return [1, 0];
}
function drive(stage, veh, secs, up) {
  const run = new Run(stage, veh, up || {});
  const h = 1 / 240;
  let t = 0, maxPen = 0, nan = false, maxW = 0;
  while (!run.over && t < secs) {
    const [g, b] = bot(run);
    for (let k = 0; k < 4; k++) run.step(h, g, b);
    t += 4 * h;
    const ch = run.car.chassis;
    if (!isFinite(ch.x + ch.y + ch.a)) { nan = true; break; }
    for (const w of run.car.wheels) maxPen = Math.max(maxPen, w.b.shape.depth);
    maxW = Math.max(maxW, Math.abs(ch.w));
  }
  run.events.length = 0;
  return { run, t, maxPen, nan, maxW };
}
`, ctx);
const [stArg = 'all', vArg = 'all', secs = '200', upLvl = '0'] = process.argv.slice(2);
const stages = vm.runInContext('STAGES', ctx).filter(s => stArg === 'all' || s.id === stArg);
const vehs = vm.runInContext('VEHICLES', ctx).filter(v => vArg === 'all' || v.id === vArg);
const L = +upLvl;
for (const st of stages) for (const v of vehs) {
  const r = ctx.drive(st, v, +secs, { engine: L, tires: L, susp: L, fuel: L });
  const run = r.run, T = run.tally;
  console.log(`${st.id.padEnd(7)} ${v.id.padEnd(8)} up${L} dist ${run.dist.toFixed(0).padStart(5)}m  ${(run.reason || 'timeout').padEnd(7)} t ${r.t.toFixed(0).padStart(4)}s coins ${String(run.coins).padStart(5)} cans ${T.cans} flips ${T.flipCount} top ${(T.top * 3.6).toFixed(0)}km/h maxPen ${r.maxPen.toFixed(3)} maxW ${r.maxW.toFixed(1)}${r.nan ? ' NaN!' : ''}`);
}
