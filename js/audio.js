// Synthesized sound effects (WebAudio, no files). Starts on the first user tap.
import { storage } from './storage.js';

// Wrong-answer horns: lists of synth notes (see tone() for the fields).
const n = (freq, dur, at = 0, extra = {}) => ({ freq, dur, at, ...extra });
export const HORNS = [
  { id: 'classic', name: 'Beep beep', notes: [n(392, 0.18), n(494, 0.18, 0, { vol: 0.08 }), n(392, 0.28, 0.22), n(494, 0.28, 0.22, { vol: 0.08 })] },
  { id: 'goose', name: 'Campus goose', notes: [n(520, 0.16, 0, { type: 'sawtooth', to: 380, vol: 0.09 }), n(560, 0.22, 0.2, { type: 'sawtooth', to: 360, vol: 0.09 })] },
  { id: 'truck', name: 'Air horn', notes: [n(147, 0.75, 0, { type: 'sawtooth', vol: 0.11 }), n(185, 0.75, 0, { type: 'sawtooth', vol: 0.09 }), n(220, 0.75, 0, { type: 'sawtooth', vol: 0.07 })] },
  { id: 'train', name: 'Train', notes: [n(311, 0.9, 0, { type: 'triangle', vol: 0.11 }), n(370, 0.9, 0, { type: 'triangle', vol: 0.1 }), n(440, 0.9, 0, { type: 'triangle', vol: 0.09 })] },
  { id: 'clown', name: 'Clown horn', notes: [n(600, 0.14, 0, { type: 'sine', to: 900, vol: 0.12 }), n(900, 0.2, 0.15, { type: 'sine', to: 500, vol: 0.12 })] },
  { id: 'bike', name: 'Bike bell', notes: [n(2093, 0.3, 0, { type: 'sine', vol: 0.07 }), n(2637, 0.3, 0, { type: 'sine', vol: 0.04 }), n(2093, 0.45, 0.16, { type: 'sine', vol: 0.07 }), n(2637, 0.45, 0.16, { type: 'sine', vol: 0.04 })] },
  { id: 'charge', name: 'Charge!', notes: [n(392, 0.12), n(523, 0.12, 0.13), n(659, 0.12, 0.26), n(784, 0.2, 0.39), n(659, 0.12, 0.62), n(784, 0.45, 0.75)] },
  { id: 'sad', name: 'Sad trombone', notes: [n(392, 0.3, 0, { type: 'sawtooth', vol: 0.07 }), n(370, 0.3, 0.32, { type: 'sawtooth', vol: 0.07 }), n(349, 0.3, 0.64, { type: 'sawtooth', vol: 0.07 }), n(330, 0.6, 0.96, { type: 'sawtooth', to: 300, vol: 0.07 })] },
];
export const DEFAULT_HORN = 'classic';
export const hornById = id => HORNS.find(h => h.id === id) || HORNS[0];

export function createSfx() {
  let ac = null, master = null, engine = null;
  let muted = storage.get('muted', false);

  function ctx() {
    if (ac) return ac;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ac.destination);
    } catch { ac = null; }
    return ac;
  }

  function tone({ type = 'square', freq = 440, to = null, dur = 0.15, vol = 0.12, at = 0 }) {
    const a = ctx();
    if (!a || muted) return;
    const t0 = a.currentTime + at;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { const a = ctx(); if (a?.state === 'suspended') a.resume().catch(() => {}); },
    get muted() { return muted; },
    setMuted(m) {
      muted = !!m;
      storage.set('muted', muted);
      if (master) master.gain.value = muted ? 0 : 0.6;
      if (muted) this.engineStop();
    },
    engineStart() {
      const a = ctx();
      if (!a || muted || engine) return;
      const o = a.createOscillator(), o2 = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = 55;
      o2.type = 'square'; o2.frequency.value = 27.5;
      f.type = 'lowpass'; f.frequency.value = 420;
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.07, a.currentTime + 0.15);
      o.connect(f); o2.connect(f); f.connect(g).connect(master);
      o.start(); o2.start();
      engine = { o, o2, g, f };
    },
    engineSpeed(v) {
      if (!engine || !ac) return;
      const f = 55 + Math.min(1.5, v) * 70;
      engine.o.frequency.setTargetAtTime(f, ac.currentTime, 0.05);
      engine.o2.frequency.setTargetAtTime(f / 2, ac.currentTime, 0.05);
    },
    engineStop() {
      if (!engine || !ac) return;
      const e = engine; engine = null;
      e.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.06);
      setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch { /* already stopped */ } }, 300);
    },
    horn: DEFAULT_HORN,
    setHorn(id) { this.horn = hornById(id).id; },
    // Plays the chosen horn (or `id`, for previews in the garage).
    honk(id = this.horn) {
      for (const note of hornById(id).notes) tone({ vol: 0.1, ...note });
    },
    chime() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'triangle', freq: f, dur: 0.35, vol: 0.12, at: i * 0.09 }));
    },
    blip(points) {
      const f = 300 + points * 6;
      tone({ type: 'square', freq: f, to: f * 1.5, dur: 0.12, vol: 0.07 });
    },
    tick(last) { tone({ type: 'square', freq: last ? 880 : 660, dur: 0.05, vol: 0.05 }); },
    start() { tone({ type: 'square', freq: 220, to: 660, dur: 0.25, vol: 0.06 }); },
  };
}
