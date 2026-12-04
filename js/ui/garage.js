// The Customize screen: pick a car and the Geloina's shell colour.
import { CARS, CLAM_COLORS, EXTRAS, carById, clamSwap, isUnlocked, dressCar, extrasFor, isHexColor } from '../scene/cars.js';
import { SPRITES, PALETTE, spriteSVG } from '../scene/sprites.js';
import { isRewardUnlocked, rewardBadge } from '../achievements.js';
import { HORNS, hornById } from '../audio.js';

const svgRect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w + 0.02}" height="${h + 0.02}" fill="${fill}"/>`;

function wheelRects(cx, cy, rim) {
  let s = svgRect(cx - 3, cy - 5, 7, 11, '#1c1c1c') + svgRect(cx - 5, cy - 3, 11, 7, '#1c1c1c') + svgRect(cx - 4, cy - 4, 9, 9, '#1c1c1c');
  s += svgRect(cx - 2, cy - 2, 5, 5, rim.hub);
  for (let k = 0; k < 5; k++) {
    const a = 0.3 + (k * Math.PI * 2) / 5;
    s += svgRect(cx + Math.round(Math.cos(a) * 2), cy + Math.round(Math.sin(a) * 2), 1, 1, rim.spoke);
  }
  s += svgRect(cx, cy, 1, 1, rim.spoke);
  if (rim.caliper) s += svgRect(cx + 2, cy - 3, 1, 2, rim.caliper);
  return s;
}

// A car exactly as it looks on the road: body, the Geloina in the window, wheels.
// A locked car is drawn as a dark silhouette.
export function carSVG(carId, shell, cls = '', { locked = false, extras = {} } = {}) {
  const car = locked ? carById(carId) : dressCar(carById(carId), extras), rows = car.rows, w = rows[0].length, h = rows.length + 6;
  const clam = clamSwap(shell);
  const SHADOW = '#423a66';
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') rects += svgRect(x, y, 1, 1, locked ? SHADOW : car.colors[ch]); }));
  const [cx, cy] = car.clam;
  if (!locked) SPRITES.clam.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '.' && 'Bb'.includes(rows[cy + r]?.[cx + c] ?? '')) rects += svgRect(cx + c, cy + r, 1, 1, clam[ch] || PALETTE[ch]);
  }));
  if (car.glow) rects = `<rect x="2" y="${rows.length + 3}" width="${w - 4}" height="2" fill="${car.glow}" opacity="0.7"/><rect x="0" y="${rows.length + 5}" width="${w}" height="1" fill="${car.glow}" opacity="0.3"/>` + rects;
  for (const x of car.wheels) rects += wheelRects(x, rows.length - 1, locked ? { hub: '#2b2546', spoke: '#2b2546' } : car.rim);
  return `<svg class="${cls}" viewBox="-1 0 ${w + 2} ${h}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${rects}</svg>`;
}

export const clamSVG = (shell, cls = '') => spriteSVG(SPRITES.clam, cls, clamSwap(shell));

const km = m => (m / 1000).toLocaleString('en-US', { maximumFractionDigits: m < 10000 ? 1 : 0 });

const PAINTS = [
  { value: null, label: 'Stock' }, { value: '#15161a', label: 'Black' }, { value: '#f2f3f5', label: 'White' },
  { value: '#4F2683', label: 'Western purple' }, { value: '#c8202a', label: 'Red' }, { value: '#1f5296', label: 'Blue' },
  { value: '#1e6b3a', label: 'Green' }, { value: '#f2c40f', label: 'Yellow' }, { value: '#8e9297', label: 'Grey' },
];
const EXTRA_TITLES = { rims: 'Rims', tint: 'Window tint', spoiler: 'Spoiler', stripe: 'Stripe', glow: 'Underglow' };
const same = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

// Fill the garage screen. `look` is { car, clam, paints, extras }; `onChange` gets the new look.
// `progress` (js/progress.js) holds the lifetime distance that unlocks cars and the badges
// that unlock shell colours.
export function renderGarage(root, look, onChange, { progress = {}, sfx = null } = {}) {
  const meters = progress.meters || 0;
  const $ = s => root.querySelector(s);
  const pick = next => { Object.assign(look, next); onChange({ ...look }); paint(); };

  const carGrid = $('#car-grid');
  $('#garage-distance').textContent = `Lifetime distance: ${km(meters)} km`;
  const cars = [...CARS].sort((a, b) => a.unlockAt - b.unlockAt);
  carGrid.replaceChildren(...cars.map(car => {
    const b = document.createElement('button');
    const open = isUnlocked(car, meters);
    b.type = 'button'; b.className = `car-opt${open ? '' : ' locked'}`; b.dataset.id = car.id;
    b.setAttribute('role', 'radio');
    if (open) {
      b.innerHTML = `<span class="car-pic"></span><span class="car-name">${car.name}</span><span class="car-note">${car.note}</span>`;
      b.addEventListener('click', () => pick({ car: car.id }));
    } else {
      const pct = Math.min(100, (meters / car.unlockAt) * 100).toFixed(1);
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-label', `${car.name}, locked. Drive ${km(car.unlockAt)} km in total to unlock.`);
      b.innerHTML = `<span class="car-pic"></span><span class="car-name">&#128274; ${car.name}</span>
        <span class="car-note">Drive ${km(car.unlockAt)} km total</span>
        <span class="unlock-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
        <span class="car-note">${km(meters)} / ${km(car.unlockAt)} km</span>`;
    }
    return b;
  }));

  const clamGrid = $('#clam-grid');
  clamGrid.replaceChildren(...CLAM_COLORS.map(c => {
    const b = document.createElement('button');
    const open = isRewardUnlocked(progress, 'clam', c.shell);
    b.type = 'button'; b.className = `clam-opt${open ? '' : ' locked'}`; b.dataset.shell = c.shell;
    b.setAttribute('role', 'radio');
    if (open) {
      b.setAttribute('aria-label', c.name); b.title = c.name;
      b.addEventListener('click', () => pick({ clam: c.shell }));
    } else {
      const badge = rewardBadge('clam', c.shell);
      const why = `${c.name}: earn the ${badge.name} badge (${badge.desc.toLowerCase()})`;
      b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', `${why}. Locked.`); b.title = why;
    }
    b.innerHTML = clamSVG(c.shell) + (open ? '' : '<span class="lock" aria-hidden="true">&#128274;</span>');
    return b;
  }));
  const custom = $('#clam-custom');
  custom.oninput = () => pick({ clam: custom.value });

  // Car extras: paint (per car), rims, tint, spoiler, stripe, underglow.
  look.paints ||= {}; look.extras ||= {};
  const setPaint = v => pick({ paints: { ...look.paints, [look.car]: v } });
  const setExtra = (k, v) => pick({ extras: { ...look.extras, [k]: v } });
  const chip = (label, { on, locked, title, swatch, onClick }) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `chip${locked ? ' locked' : ''}`; b.setAttribute('role', 'radio');
    b.innerHTML = `${swatch ? `<span class="sw" style="background:${swatch}"></span>` : ''}${locked ? '&#128274; ' : ''}${label}`;
    if (title) b.title = title;
    if (locked) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', `${label}, locked. ${title}`); }
    else b.addEventListener('click', onClick);
    b.dataset.on = on;
    return b;
  };
  function renderExtras() {
    const paintNow = look.paints[look.car] || null;
    const paintRow = $('#paint-row');
    paintRow.replaceChildren(...PAINTS.map(p => chip(p.label, { swatch: p.value || carById(look.car).colors.X, onClick: () => setPaint(p.value) })));
    [...paintRow.children].forEach((b, i) => b.setAttribute('aria-checked', String(same(PAINTS[i].value, paintNow) || (!PAINTS[i].value && !paintNow))));
    const pc = $('#paint-custom');
    pc.value = isHexColor(paintNow) ? paintNow : carById(look.car).colors.X;
    pc.oninput = () => setPaint(pc.value);
    $('.paint-custom').classList.toggle('on', !!paintNow && !PAINTS.some(p => same(p.value, paintNow)));
    $('#paint-for').textContent = carById(look.car).name;

    $('#extras-rows').replaceChildren(...Object.entries(EXTRAS).map(([k, opts]) => {
      const row = document.createElement('div');
      row.className = 'extra-row';
      const label = document.createElement('span'); label.className = 'extra-label'; label.textContent = EXTRA_TITLES[k];
      const list = document.createElement('div'); list.className = 'chips'; list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', EXTRA_TITLES[k]);
      for (const o of opts) {
        const key = `${k}:${o.value}`;
        const badge = o.value != null && rewardBadge('extra', key);
        const locked = !!badge && !isRewardUnlocked(progress, 'extra', key);
        const b = chip(o.label, {
          swatch: k === 'rims' || k === 'glow' ? o.value || undefined : undefined, locked,
          title: badge ? `Earn the ${badge.name} badge (${badge.desc.toLowerCase()})` : '',
          onClick: () => setExtra(k, o.value),
        });
        b.setAttribute('aria-checked', String(same(look.extras[k] ?? null, o.value)));
        list.append(b);
      }
      row.append(label, list);
      return row;
    }));

    const hornRow = $('#horn-row');
    const current = hornById(look.horn).id;
    hornRow.replaceChildren(...HORNS.map(hn => {
      const b = chip(`&#128227; ${hn.name}`, { onClick: () => { sfx?.unlock?.(); sfx?.honk?.(hn.id); pick({ horn: hn.id }); } });
      b.setAttribute('aria-checked', String(hn.id === current));
      b.setAttribute('aria-label', `${hn.name} horn (plays a preview)`);
      return b;
    }));
  }

  function paint() {
    const car = carById(look.car);
    $('#garage-car').innerHTML = carSVG(car.id, look.clam, '', { extras: extrasFor(look) });
    $('#garage-clam').innerHTML = clamSVG(look.clam);
    const preset = CLAM_COLORS.find(c => c.shell.toLowerCase() === look.clam.toLowerCase());
    $('#garage-name').textContent = `${car.name} · ${preset ? preset.name : 'Custom'} Geloina`;
    for (const b of carGrid.children) {
      const on = b.dataset.id === car.id;
      b.setAttribute('aria-checked', String(on));
      b.querySelector('.car-pic').innerHTML = carSVG(b.dataset.id, look.clam, '', { locked: b.classList.contains('locked'), extras: extrasFor({ ...look, car: b.dataset.id }) });
    }
    for (const b of clamGrid.children) b.setAttribute('aria-checked', String(b.dataset.shell.toLowerCase() === look.clam.toLowerCase()));
    custom.value = look.clam;
    $('.custom-colour').classList.toggle('on', !preset);
    renderExtras();
  }
  paint();
}
