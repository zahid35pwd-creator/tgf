'use strict';
// Stages, vehicles and upgrades. Everything that tunes the game lives here.

function rampIn(x, g) {
  if (x < 8) {
    if (x < -26) { const u = -26 - x; return 0.1 * u * u; }   // wall behind the start
    return 0;
  }
  return g(x) * smoothStep(8, 75, x);
}

const STAGES = [
  {
    id: 'meadow', name: 'Greenvale', blurb: 'Rolling farm hills. Gentle at first, steep further out.',
    cost: 0, gravity: 12, seed: 1307, maxSlope: 1.1,
    surfaces: [{ mu: 1.0 }],
    height: (x, s) => rampIn(x, x => {
      const d = Math.min(x / 2000, 1.3);
      return (6 + 9 * d) * gnoise(x / 64, s) + (1.2 + 3.4 * d) * gnoise(x / 23, s + 11) + (0.2 + 0.8 * d) * gnoise(x / 7.5, s + 23);
    }),
    fuel: { first: 160, gap: 240, grow: 40 },
    coinGap: [18, 40],
    sky: ['#3fa9e6', '#bfe8fb'], horizon: '#e6f6ff',
    sun: { x: 0.8, y: 0.2, r: 42, core: '#fff6cf', glow: 'rgba(255,246,205,0.28)' },
    clouds: '#ffffff',
    layers: [
      { kind: 'mountain', color: '#a8cbe3', snow: '#eef7ff', base: 7, amp: 12, freq: 1 / 46, par: 0.05, sc: 0.34 },
      { kind: 'hill', color: '#88bf96', base: 2, amp: 6, freq: 1 / 30, par: 0.16, sc: 0.5 },
      { kind: 'hill', color: '#5ea862', base: -1, amp: 5, freq: 1 / 24, par: 0.32, sc: 0.68 },
    ],
    ground: { top: '#5cb83a', topHi: '#8ad85c', edge: '#3f8f2c', soil: '#8f5c36', deep: '#4e2f1b', stone: '#6e4a2f', speck: '#a5714a' },
    dust: '#a07a52',
    decor: [['tree', 4], ['pine', 3], ['bush', 4], ['flowers', 4], ['rock', 2], ['fence', 2], ['hay', 1], ['windmill', 0.35]],
  },
  {
    id: 'dunes', name: 'Sunscorch Dunes', blurb: 'Long sand waves with sharp crests. Big air, soft grip.',
    cost: 3000, gravity: 12, seed: 4111, maxSlope: 1.15,
    surfaces: [{ mu: 0.85 }],
    height: (x, s) => rampIn(x, x => {
      const d = Math.min(x / 2400, 1.3);
      const r = 1 - Math.abs(gnoise(x / 34, s));
      return (4 + 6.5 * d) * r * r + (5 + 5 * d) * gnoise(x / 140, s + 5) + (0.2 + 0.6 * d) * gnoise(x / 8, s + 9);
    }),
    fuel: { first: 160, gap: 250, grow: 42 },
    coinGap: [18, 40],
    sky: ['#f08a4b', '#ffd9a0'], horizon: '#fff0d0',
    sun: { x: 0.24, y: 0.3, r: 54, core: '#fff3c9', glow: 'rgba(255,226,160,0.35)' },
    clouds: '#ffe8c8',
    layers: [
      { kind: 'mesa', color: '#e9b48c', base: 6, amp: 9, freq: 1 / 50, par: 0.05, sc: 0.36 },
      { kind: 'dune', color: '#e3a066', base: 1, amp: 6, freq: 1 / 34, par: 0.16, sc: 0.5 },
      { kind: 'dune', color: '#d6884c', base: -1.5, amp: 5, freq: 1 / 26, par: 0.32, sc: 0.68 },
    ],
    ground: { top: '#f2c46c', topHi: '#ffe0a0', edge: '#d9a24e', soil: '#dba250', deep: '#9c6530', stone: '#b98040', speck: '#f6d38c' },
    dust: '#e8bd78',
    decor: [['cactus', 4], ['saguaro', 2], ['rock', 3], ['skull', 1], ['tumbleweed', 2], ['bones', 1]],
  },
  {
    id: 'arctic', name: 'Frostbite Pass', blurb: 'Snowy climbs with patches of glare ice. Feather the gas.',
    cost: 8000, gravity: 12, seed: 9001, maxSlope: 1.0,
    surfaces: [{ mu: 0.92 }, { mu: 0.3 }],
    height: (x, s) => rampIn(x, x => {
      const d = Math.min(x / 1800, 1.3);
      return (8 + 9 * d) * gnoise(x / 72, s) + (1.8 + 3.6 * d) * gnoise(x / 24, s + 3) + (0.25 + 0.7 * d) * gnoise(x / 8, s + 7);
    }),
    surface: (x, s) => {
      const d = Math.min(x / 1800, 1);
      return x > 60 && gnoise(x / 24, s + 99) > 0.36 - 0.26 * d ? 1 : 0;
    },
    fuel: { first: 160, gap: 240, grow: 40 },
    coinGap: [18, 40],
    sky: ['#3b6fb5', '#cbe3f6'], horizon: '#eaf5ff',
    sun: { x: 0.7, y: 0.24, r: 36, core: '#ffffff', glow: 'rgba(235,245,255,0.35)' },
    clouds: '#f4f9ff',
    layers: [
      { kind: 'mountain', color: '#8eabcf', snow: '#f3f8ff', base: 9, amp: 15, freq: 1 / 40, par: 0.05, sc: 0.34 },
      { kind: 'mountain', color: '#7798c0', snow: '#e8f1fb', base: 3, amp: 9, freq: 1 / 28, par: 0.16, sc: 0.5 },
      { kind: 'hill', color: '#dbe8f4', base: -1, amp: 5, freq: 1 / 24, par: 0.32, sc: 0.68 },
    ],
    ground: { top: '#f5f9fd', topHi: '#ffffff', edge: '#c3d6e6', soil: '#9fb6ca', deep: '#5b7189', stone: '#7d93a9', speck: '#c9d8e6', ice: '#a5ddf3', iceHi: '#e2f6ff' },
    dust: '#ffffff',
    decor: [['snowpine', 6], ['rock', 2], ['snowman', 1], ['crystal', 2], ['igloo', 0.5], ['flag', 0.7]],
  },
  {
    id: 'moon', name: 'Lunar Flats', blurb: 'Low gravity and crater rims. Every bump is a launch pad.',
    cost: 16000, gravity: 4.4, seed: 777, maxSlope: 1.1, power: 0.45,
    surfaces: [{ mu: 0.95 }],
    height: (x, s) => rampIn(x, x => {
      const d = Math.min(x / 2400, 1.3);
      let h = (4 + 5 * d) * gnoise(x / 90, s) + (0.6 + 1.4 * d) * gnoise(x / 17, s + 4);
      const cell = 32, c0 = Math.floor(x / cell);
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 3 || hash1(c, s + 50) > 0.7) continue;
        const R = 3.5 + hash1(c, s + 51) * (3.5 + 3.5 * Math.min(d, 1));
        const cx = c * cell + cell / 2 + (hash1(c, s + 52) - 0.5) * (cell - 2 * R - 6);
        const u = Math.abs(x - cx) / R;
        if (u > 3) continue;
        const D = R * (0.15 + 0.08 * d);
        if (u < 1) h -= D * (1 - u * u);
        const t = (u - 1) * R / 2.4;
        h += D * 0.42 * Math.exp(-t * t);
      }
      return h;
    }),
    fuel: { first: 170, gap: 270, grow: 45 },
    coinGap: [20, 44],
    sky: ['#04050d', '#1f2547'], horizon: '#2c3160',
    planet: { x: 0.74, y: 0.22, r: 40 },
    stars: true,
    layers: [
      { kind: 'mountain', color: '#2f3452', base: 6, amp: 10, freq: 1 / 44, par: 0.05, sc: 0.34 },
      { kind: 'crater', color: '#3d4263', base: 1, amp: 4, freq: 1 / 30, par: 0.16, sc: 0.5 },
      { kind: 'crater', color: '#4b5072', base: -1.5, amp: 3, freq: 1 / 22, par: 0.32, sc: 0.68 },
    ],
    ground: { top: '#c3c4cf', topHi: '#e6e7ee', edge: '#9a9cab', soil: '#8a8c9c', deep: '#4c4e5e', stone: '#6f7183', speck: '#a9abb9' },
    dust: '#c9cad6',
    decor: [['moonrock', 5], ['antenna', 1], ['dish', 0.8], ['lander', 0.4], ['pennant', 0.8]],
  },
  {
    id: 'ember', name: 'Ember Ridge', blurb: 'Jagged volcanic switchbacks under a glowing sky. Expert only.',
    cost: 28000, gravity: 12, seed: 6660, maxSlope: 1.3,
    surfaces: [{ mu: 1.08 }],
    height: (x, s) => rampIn(x, x => {
      const d = Math.min(x / 2000, 1.4);
      const r = 1 - Math.abs(gnoise(x / 26, s + 2));
      return (8 + 10 * d) * gnoise(x / 70, s) + (2 + 5 * d) * r * r + (0.4 + 1.1 * d) * gnoise(x / 6.5, s + 8);
    }),
    fuel: { first: 150, gap: 220, grow: 40 },
    coinGap: [16, 36],
    sky: ['#1d0b16', '#c4472c'], horizon: '#f07b3c',
    sun: { x: 0.3, y: 0.42, r: 60, core: '#ffb070', glow: 'rgba(255,120,60,0.3)' },
    embers: true,
    layers: [
      { kind: 'volcano', color: '#5c1f24', glow: '#ff7a2e', base: 8, amp: 13, freq: 1 / 48, par: 0.05, sc: 0.34 },
      { kind: 'mountain', color: '#401a1f', base: 2, amp: 8, freq: 1 / 28, par: 0.16, sc: 0.5 },
      { kind: 'hill', color: '#2f1618', base: -1, amp: 5, freq: 1 / 22, par: 0.32, sc: 0.68 },
    ],
    ground: { top: '#5a4040', topHi: '#7c5a52', edge: '#3a2626', soil: '#3b2a29', deep: '#1c1212', stone: '#4c3433', speck: '#ff7a2e' },
    dust: '#6b5654',
    decor: [['deadtree', 3], ['rock', 3], ['vent', 1.5], ['bones', 1], ['obsidian', 2]],
  },
];

// Vehicles. Coordinates are metres in the chassis frame (origin = centre of mass, +x forward, +y up).
// force: total drive force (N) shared across wheels by `drive`; vmax: top speed (m/s).
const VEHICLES = [
  {
    id: 'mule', name: 'Mule', blurb: 'A sturdy little pickup. Balanced, forgiving, four-wheel drive.',
    cost: 0, upMul: 1,
    mass: 250, inertia: 300,
    hull: [[-1.55, -0.18, 0.26], [-1.6, 0.22, 0.18], [-0.55, 0.98, 0.1], [0.5, 0.86, 0.1], [0.95, 0.36, 0.2], [1.58, 0.02, 0.24], [0.0, -0.22, 0.3]],
    head: [0.02, 1.08, 0.3],
    wheels: [
      { x: -1.18, y: -0.5, r: 0.44, m: 20, drive: 0.5 },
      { x: 1.18, y: -0.5, r: 0.44, m: 20, drive: 0.5 },
    ],
    susp: { f: 1.9, z: 0.38, comp: 0.2, ext: 0.12 },
    force: 1900, vmax: 17.5, brake: 2400, grip: 1.0,
    air: 1150, airW: 4.6, fuel: 22, idle: 0.35, drag: 0.35,
    exhaust: [-1.78, -0.26],
    driver: { hip: [-0.14, 0.3], hand: [0.3, 0.66], tail: [-0.42, 0.42] },
    colors: { body: '#f2a93b', dark: '#c47a1c', trim: '#2e2a38', accent: '#e5533d', glass: '#c3e8f6', rim: '#e9e4d8' },
  },
  {
    id: 'dart', name: 'Dart', blurb: 'Featherweight dirt bike. Flips on a dime, tiny fuel tank.',
    cost: 5000, upMul: 1.3,
    mass: 125, inertia: 62,
    hull: [[0.0, -0.28, 0.22], [-0.82, 0.16, 0.14], [-0.98, -0.05, 0.12], [0.62, 0.78, 0.1], [0.88, 0.12, 0.12]],
    head: [0.12, 1.3, 0.28],
    wheels: [
      { x: -0.74, y: -0.46, r: 0.38, m: 11, drive: 1 },
      { x: 0.8, y: -0.46, r: 0.38, m: 11, drive: 0 },
    ],
    susp: { f: 2.1, z: 0.42, comp: 0.22, ext: 0.14 },
    force: 1050, vmax: 21, brake: 1200, grip: 1.05,
    air: 560, airW: 6.6, fuel: 17, idle: 0.3, drag: 0.2,
    exhaust: [-0.92, 0.12],
    driver: { hip: [-0.26, 0.46], hand: [0.5, 0.88], tail: [-0.5, 0.5], bike: true },
    colors: { body: '#2f7de1', dark: '#1c56a6', trim: '#1f2430', accent: '#ffd23f', glass: '#c3e8f6', rim: '#d8dde6' },
  },
  {
    id: 'tractor', name: 'Clodhopper', blurb: 'Farm tractor with a monster rear wheel. Climbs anything, slowly.',
    cost: 10000, upMul: 1.6,
    mass: 430, inertia: 520,
    hull: [[1.72, -0.12, 0.3], [1.05, 0.44, 0.26], [-0.92, 0.5, 0.32], [-1.55, -0.32, 0.2], [0.35, -0.42, 0.26], [-1.18, 1.52, 0.1], [0.72, 1.18, 0.08]],
    head: [-0.5, 1.42, 0.3],
    wheels: [
      { x: -0.85, y: -0.34, r: 0.78, m: 55, drive: 0.82 },
      { x: 1.26, y: -0.7, r: 0.42, m: 20, drive: 0.18 },
    ],
    susp: { f: 2.2, z: 0.5, comp: 0.12, ext: 0.08 },
    force: 3900, vmax: 12.5, brake: 4200, grip: 1.25,
    air: 1500, airW: 3.6, fuel: 30, idle: 0.3, drag: 0.4,
    exhaust: [0.72, 1.22],
    driver: { hip: [-0.62, 0.7], hand: [-0.12, 0.96], tail: [-0.92, 0.78] },
    colors: { body: '#d9452b', dark: '#9e2c1b', trim: '#2b2626', accent: '#f4d35e', glass: '#c3e8f6', rim: '#f4d35e' },
  },
  {
    id: 'buggy', name: 'Sandpiper', blurb: 'Long-travel dune buggy. Fast, floaty and happy in the air.',
    cost: 18000, upMul: 2,
    mass: 210, inertia: 255,
    hull: [[-1.62, 0.08, 0.26], [-0.42, 1.06, 0.1], [0.5, 0.86, 0.1], [1.72, -0.06, 0.2], [0.0, -0.28, 0.26], [0.95, 0.2, 0.2]],
    head: [-0.12, 1.08, 0.3],
    wheels: [
      { x: -1.3, y: -0.44, r: 0.47, m: 18, drive: 0.65 },
      { x: 1.34, y: -0.44, r: 0.47, m: 18, drive: 0.35 },
    ],
    susp: { f: 1.6, z: 0.5, comp: 0.28, ext: 0.16 },
    force: 2300, vmax: 27, brake: 2200, grip: 1.1,
    air: 1250, airW: 5.2, fuel: 21, idle: 0.35, drag: 0.28,
    exhaust: [-1.72, 0.3],
    driver: { hip: [-0.3, 0.26], hand: [0.3, 0.62], tail: [-0.62, 0.36] },
    colors: { body: '#14a39a', dark: '#0b7068', trim: '#22262e', accent: '#ff8a3d', glass: '#c3e8f6', rim: '#e6e9ee' },
  },
  {
    id: 'goliath', name: 'Goliath', blurb: 'Monster truck on giant tyres. Shrugs off rocks, drinks fuel.',
    cost: 32000, upMul: 2.5,
    mass: 520, inertia: 760,
    hull: [[-1.82, 0.02, 0.3], [1.85, 0.02, 0.3], [-0.5, 1.22, 0.12], [0.48, 1.08, 0.12], [0.0, -0.42, 0.34]],
    head: [0.0, 1.32, 0.3],
    wheels: [
      { x: -1.38, y: -0.72, r: 0.9, m: 60, drive: 0.5 },
      { x: 1.38, y: -0.72, r: 0.9, m: 60, drive: 0.5 },
    ],
    susp: { f: 1.35, z: 0.45, comp: 0.38, ext: 0.22 },
    force: 5600, vmax: 23, brake: 6000, grip: 1.2,
    air: 2700, airW: 4.0, fuel: 18, idle: 0.4, drag: 0.5,
    exhaust: [-1.95, -0.1],
    driver: { hip: [-0.14, 0.52], hand: [0.36, 0.86], tail: [-0.44, 0.62] },
    colors: { body: '#6c4fd6', dark: '#4a33a0', trim: '#1e1b2b', accent: '#ff9a3c', glass: '#c3e8f6', rim: '#c9c3e6' },
  },
];

const UPGRADES = [
  { id: 'engine', name: 'Engine', blurb: 'More pull and a higher top speed' },
  { id: 'tires', name: 'Tyres', blurb: 'Grip on steep and slippery ground' },
  { id: 'susp', name: 'Suspension', blurb: 'Softer landings, steadier body' },
  { id: 'fuel', name: 'Fuel tank', blurb: 'Drive further between cans' },
];
const UP_MAX = 8;
const UP_COST = [250, 500, 850, 1300, 2000, 3000, 4200, 6000];

function upgradeCost(veh, level) {
  return level >= UP_MAX ? 0 : Math.round(UP_COST[level] * veh.upMul / 10) * 10;
}

// Effective vehicle numbers once upgrades are applied.
function tunedStats(veh, up) {
  up = up || {};
  const e = up.engine || 0, t = up.tires || 0, s = up.susp || 0, f = up.fuel || 0;
  return {
    force: veh.force * (1 + 0.1 * e),
    vmax: veh.vmax * (1 + 0.05 * e),
    grip: veh.grip + 0.075 * t,
    suspZ: veh.susp.z + 0.05 * s,
    suspF: veh.susp.f * (1 - 0.02 * s),
    travel: 1 + 0.05 * s,
    fuel: veh.fuel * (1 + 0.13 * f),
  };
}

// Coin values grow the further out you get.
function coinValueAt(x) {
  return x < 400 ? 5 : x < 1000 ? 10 : x < 2000 ? 20 : x < 3000 ? 40 : 75;
}

const MILESTONES = [250, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000, 8000, 10000];
function milestoneBonus(d) {
  return d <= 500 ? d / 5 : d <= 2000 ? d / 4 : d / 4 + 250;
}
