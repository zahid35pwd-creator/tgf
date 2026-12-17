'use strict';
// Every sound is synthesised with Web Audio: no files to load.

class Sound {
  constructor() {
    this.ac = null;
    this.on = true;
    this.eng = null;
  }
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ac = new AC(); } catch (e) { return; }
    const ac = this.ac;
    this.master = ac.createGain();
    this.master.gain.value = this.on ? 0.7 : 0;
    this.master.connect(ac.destination);
    const len = ac.sampleRate;
    this.noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setOn(on) {
    this.on = on;
    if (this.ac) this.master.gain.setTargetAtTime(on ? 0.7 : 0, this.ac.currentTime, 0.03);
  }
  get ok() { return !!this.ac && this.on; }

  engineStart() {
    if (!this.ac || this.eng) return;
    const ac = this.ac, t = ac.currentTime;
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o1.type = 'sawtooth'; o2.type = 'square';
    o1.frequency.value = 45; o2.frequency.value = 22.5;
    f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 3;
    g.gain.value = 0;
    const g2 = ac.createGain(); g2.gain.value = 0.5;
    o1.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.master);
    o1.start(t); o2.start(t);
    g.gain.setTargetAtTime(0.05, t, 0.1);
    this.eng = { o1, o2, f, g };
  }
  engineUpdate(rpm, gas) {
    const e = this.eng;
    if (!e) return;
    const t = this.ac.currentTime, fr = 38 + rpm * 105;
    e.o1.frequency.setTargetAtTime(fr, t, 0.04);
    e.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.04);
    e.f.frequency.setTargetAtTime(260 + rpm * 1300 + gas * 300, t, 0.05);
    e.g.gain.setTargetAtTime(0.035 + gas * 0.045 + rpm * 0.02, t, 0.06);
  }
  engineStop() {
    const e = this.eng;
    if (!e) return;
    const t = this.ac.currentTime;
    e.g.gain.setTargetAtTime(0, t, 0.08);
    e.o1.stop(t + 0.5); e.o2.stop(t + 0.5);
    this.eng = null;
  }

  tone(freq, dur, type, vol, slide, delay) {
    if (!this.ok) return;
    const ac = this.ac, t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(dur, vol, freq, delay) {
    if (!this.ok) return;
    const ac = this.ac, t = ac.currentTime + (delay || 0);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  coin(n) {
    const k = Math.pow(1.059, Math.min(n, 12));
    this.tone(1046 * k, 0.07, 'square', 0.05);
    this.tone(1568 * k, 0.12, 'square', 0.045, 0, 0.05);
  }
  fuel() {
    this.tone(200, 0.18, 'sine', 0.18, 520);
    this.tone(660, 0.1, 'triangle', 0.1, 0, 0.16);
    this.tone(990, 0.18, 'triangle', 0.1, 0, 0.24);
  }
  land(v) {
    const k = Math.min(1, v / 14);
    this.hiss(0.16, 0.08 + 0.3 * k, 500);
    this.tone(110, 0.16, 'sine', 0.1 + 0.25 * k, 45);
  }
  crash() {
    this.hiss(0.6, 0.5, 1200);
    this.tone(160, 0.5, 'sawtooth', 0.15, 40);
    this.tone(523, 0.12, 'square', 0.06, 0, 0.5);
    this.tone(392, 0.12, 'square', 0.06, 0, 0.62);
    this.tone(262, 0.3, 'square', 0.06, 0, 0.74);
  }
  bonus() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.09, 0, i * 0.06));
  }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, i === 5 ? 0.35 : 0.12, 'square', 0.06, 0, i * 0.09));
  }
  beep() { this.tone(880, 0.08, 'square', 0.05); }
  click() { this.tone(700, 0.04, 'triangle', 0.06); }
  buy() { this.tone(784, 0.08, 'square', 0.06); this.tone(1175, 0.2, 'square', 0.06, 0, 0.08); }
  nope() { this.tone(220, 0.15, 'square', 0.05, 160); }
}
