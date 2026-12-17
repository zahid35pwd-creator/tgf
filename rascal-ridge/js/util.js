'use strict';
// Small math + noise helpers shared by every other script.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const smoothStep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const sign = v => (v < 0 ? -1 : 1);

// Integer hash -> [0, 1)
function hash1(i, seed) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Seeded PRNG
function rng32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1D gradient noise, roughly in [-1, 1]
function gnoise(x, seed) {
  const i = Math.floor(x), f = x - i;
  const g0 = hash1(i, seed) * 2 - 1;
  const g1 = hash1(i + 1, seed) * 2 - 1;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return 2 * (g0 * f * (1 - u) + g1 * (f - 1) * u);
}

// 1D value noise in [0, 1]
function vnoise(x, seed) {
  const i = Math.floor(x), f = x - i;
  const a = hash1(i, seed), b = hash1(i + 1, seed);
  return a + (b - a) * smooth(f);
}

function fmtInt(n) {
  return Math.floor(n).toLocaleString('en-US');
}

// Colour helpers for shading drawn shapes
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  return '#' + ((1 << 24) | (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255)).toString(16).slice(1);
}
function mix(c1, c2, t) {
  const a = hexToRgb(c1), b = hexToRgb(c2);
  return rgbToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
}
const shade = (c, t) => mix(c, '#000000', t);
const tint = (c, t) => mix(c, '#ffffff', t);
