// Sky colours keyed to distance driven: morning at 0 m, night at 7000 m.
const KEYS = [
  { m: 0, top: '#5fb0ea', bottom: '#cfeefa', sun: '#ffe9a3', night: 0 },
  { m: 2500, top: '#3f9ee6', bottom: '#bfe6f8', sun: '#fff2b8', night: 0 },
  { m: 4500, top: '#e79a52', bottom: '#ffdca0', sun: '#ffd06a', night: 0.15 },
  { m: 5800, top: '#6a3f8f', bottom: '#f2875a', sun: '#ff9a4a', night: 0.55 },
  { m: 7000, top: '#0c1230', bottom: '#2b2f5e', sun: '#f4f1d0', night: 1 },
];

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

export function skyAt(meters) {
  const m = Math.max(0, Math.min(7000, meters));
  let i = 0;
  while (i < KEYS.length - 2 && m > KEYS[i + 1].m) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = (m - a.m) / (b.m - a.m);
  return {
    top: mix(a.top, b.top, t),
    bottom: mix(a.bottom, b.bottom, t),
    sun: mix(a.sun, b.sun, t),
    night: +(a.night + (b.night - a.night) * t).toFixed(4),
    // 0 = sun rising on the left, 1 = setting on the right
    arc: m / 7000,
  };
}
