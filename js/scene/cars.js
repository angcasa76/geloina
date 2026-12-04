// The garage: every car the Geloina can drive, and the colours its shell can be.
// Cars are pixel sprites facing right. Each car's grid uses shared letters
// (o outline, K black trim, B/b glass, R tail light, L head light, G panel line,
// X body, s lower body, Y/Z accents) and its own colours for them.
// The bottom five rows (wheel arches, sills, bumpers) are generated so every car
// sits on the road the same way: wheels are centred on the last row.

const ARCH = [2, 4, 4, 5, 5]; // half-width of each wheel-arch row, top to bottom

function lowerBody({ W, L, R, wheels, panel }) {
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const row = Array(W).fill('.');
    if (i < 4) {
      row[L] = 'o'; row[R] = 'o';
      const fill = i === 2 ? 's' : i === 3 ? 'K' : 'X';
      for (let c = L + 1; c < R; c++) row[c] = fill;
      if (i === 0) { row[L + 1] = 'R'; row[L + 2] = 'R'; }
      if (i < 3) { row[R - 1] = 'K'; if (panel != null) row[panel] = 'G'; }
    } else {
      for (let c = L + 1; c < R; c++) row[c] = 'o';
    }
    for (const w of wheels) for (let c = w - ARCH[i]; c <= w + ARCH[i]; c++) if (c > L && c < R) row[c] = '.';
    rows.push(row.join(''));
  }
  return rows;
}

function car(spec) {
  const W = Math.max(...spec.upper.map(r => r.length), spec.W);
  const upper = spec.upper.map(r => r.padEnd(W, '.'));
  const rows = [...upper, ...lowerBody({ ...spec, W })];
  for (const [r, c, str] of spec.decals || []) {
    const at = upper.length + r;
    rows[at] = rows[at].slice(0, c) + str + rows[at].slice(c + str.length);
  }
  return {
    id: spec.id, name: spec.name, note: spec.note || '', unlockAt: spec.unlockAt || 0,
    rows, colors: spec.colors, wheels: spec.wheels, rim: spec.rim,
    clam: spec.clam, light: spec.light ?? [spec.R - 1, upper.length - 1],
  };
}

const RIM_BLACK = { hub: '#0b0b0d', spoke: '#4a4a52' };
const RIM_SILVER = { hub: '#7d838b', spoke: '#d3d8de' };
const RIM_GUNMETAL = { hub: '#2a2d33', spoke: '#8a9099' };

export const CARS = [
  car({
    id: 'audi-a5', unlockAt: 0, name: 'Audi A5 Sportback', note: 'White, black roof',
    W: 48, L: 1, R: 46, wheels: [12, 37], panel: 24,
    upper: [
      '..................ooooooooooooo',
      '...............ooBbbBBBBKBBBBBBoo',
      '............ooBbbBBBBBBBKBBBBBBBBoo',
      '.........ooBBbbBBBBBBBBBKBBBBBBBBBBoo',
      '......ooBBBBBBBBBBBBBBBBKBBBBBBBBBBBBoo',
      '....oKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKoo',
      '...oXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXo',
      '.oRRXXXXXXXXXXXXXXXGGXXXGXXXXXGGXXXXXXXXXXXLLLo',
    ],
    colors: { o: '#2a2a38', X: '#f5f6f8', s: '#cdd2da', G: '#9aa0a8', K: '#121216', B: '#2b3d55', b: '#7393b0', R: '#d23a3a', L: '#eaf8ff' },
    rim: RIM_BLACK, clam: [26, -1], light: [46, 7],
  }),
  car({
    id: 'golf-r', unlockAt: 65000, name: 'VW Golf R', note: 'Night blue hatch',
    W: 46, L: 1, R: 44, wheels: [11, 35], panel: 22,
    upper: [
      '.........ooooooooooooooooo',
      '........oBbbBBBBBKBBBBBBBoo',
      '.......oBbbBBBBBBKBBBBBBBBBoo',
      '......oBbBBBBBBBBKBBBBBBBBBBBoo',
      '.....oKBBBBBBBBBBKBBBBBBBBBBBBBoo',
      '....oXKKKKKKKKKKKKKKKKKKKKKKKKKKKKooooo',
      '..ooXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXooo',
      '.oRRXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXLo',
    ],
    decals: [[0, 40, 'KK'], [1, 40, 'K']],
    colors: { o: '#0c111c', X: '#1f2c4a', s: '#16203a', G: '#2f3f66', K: '#0a0a0e', B: '#25344d', b: '#6d87a6', R: '#d23a3a', L: '#eaf8ff' },
    rim: RIM_SILVER, clam: [22, 0],
  }),
  car({
    id: 'gt3-rs', unlockAt: 2500000, name: 'Porsche 911 GT3 RS', note: 'Grey, blue and yellow',
    W: 50, L: 1, R: 47, wheels: [10, 37], panel: 22,
    upper: [
      'KKKKKKKKKK',
      '..KK..........ooooooooooo',
      '..KK........ooBbbBBBKBBBBoo',
      '..KK......ooXBBbBBBBKBBBBBBoo',
      '..KK....ooXXXBBBBBBBKBBBBBBBBoo',
      '.oKKoooXXXXXXKKKKKKKKKKKKKKKKKKoooooooooo',
      '.oXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXXooo',
      '.oRRXXXXXXXXXXYYYYYYYYGYYYYYYYYYYYXXXXXXXXXXXLLo',
    ],
    decals: [[1, 18, 'ZZ.ZZ'.replace('.', 'X')], [0, 30, 'YYY']],
    colors: { o: '#26282c', X: '#8e9297', s: '#6c7075', G: '#777b80', K: '#141416', B: '#2a2f38', b: '#6f7c8c', R: '#e0303a', L: '#eef8ff', Y: '#2d62c8', Z: '#f2c40f' },
    rim: { hub: '#0b0b0d', spoke: '#2e2e34', caliper: '#f2c40f' }, clam: [18, 1],
  }),
  car({
    id: 'sienna', unlockAt: 0, name: 'Toyota Sienna', note: 'Grey minivan',
    W: 54, L: 1, R: 51, wheels: [11, 41], panel: 25,
    upper: [
      '.....GGGG..............GGGG',
      '....ooooooooooooooooooooooooooooo',
      '...oBbbBBBBBKBBBBBBBBBKBBBBBBBBBBoo',
      '..oBbBBBBBBBKBBBBBBBBBKBBBBBBBBBBBBoo',
      '..oBBBBBBBBBKBBBBBBBBBKBBBBBBBBBBBBBBoo',
      '..oBBBBBBBBBKBBBBBBBBBKBBBBBBBBBBBBBBBBoo',
      '.oXKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKoooo',
      '.oXXXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXXXXoo',
      '.oRRXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXXXXXLo',
    ],
    colors: { o: '#2e2c2e', X: '#6f6b6e', s: '#58555a', G: '#5c595c', K: '#141416', B: '#2c3644', b: '#71879e', R: '#d23a3a', L: '#f2f7ff' },
    rim: RIM_SILVER, clam: [29, 1],
  }),
  car({
    id: 'fiesta-st', unlockAt: 150000, name: 'Ford Fiesta ST', note: 'Race red hot hatch',
    W: 44, L: 1, R: 42, wheels: [10, 33], panel: 21,
    upper: [
      '........oooooooooooooooo',
      '.......oBbbBBBBKBBBBBBBoo',
      '......oBbBBBBBBKBBBBBBBBBoo',
      '.....oKBBBBBBBBKBBBBBBBBBBBoo',
      '....oXKKKKKKKKKKKKKKKKKKKKKKKKoooo',
      '..ooXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXooo',
      '.oRRXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXLLo',
    ],
    colors: { o: '#3a0b10', X: '#c8202a', s: '#951820', G: '#a51a23', K: '#111113', B: '#262f3d', b: '#6d82a0', R: '#ff6a5a', L: '#f2f7ff' },
    rim: RIM_GUNMETAL, clam: [19, -1],
  }),
  car({
    id: 'lexus-rx', unlockAt: 1375000, name: 'Lexus RX', note: 'Black SUV',
    W: 52, L: 1, R: 49, wheels: [12, 39], panel: 25,
    upper: [
      '.......ooooooooooooooooooooooo',
      '......oBbbBBBBBBKBBBBBBBBKBBBoo',
      '.....oBbBBBBBBBBKBBBBBBBBKBBBBBoo',
      '....oBBBBBBBBBBBKBBBBBBBBKBBBBBBBoo',
      '...oKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKoooooo',
      '..oXXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXooo',
      '.oXXXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXoo',
      '.oRRXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXXLo',
    ],
    decals: [[0, 45, 'KK'], [1, 45, 'KK']],
    colors: { o: '#000000', X: '#1c1d21', s: '#121316', G: '#2e3036', K: '#08080a', B: '#2a3442', b: '#62788f', R: '#e0303a', L: '#eef8ff' },
    rim: RIM_GUNMETAL, clam: [27, -1],
  }),
  car({
    id: 'civic', unlockAt: 0, name: 'Honda Civic', note: 'Silver sedan',
    W: 50, L: 1, R: 47, wheels: [12, 38], panel: 24,
    upper: [
      '...............oooooooooooo',
      '............ooBbbBBBKBBBBBoo',
      '..........ooBbBBBBBBKBBBBBBBoo',
      '........ooBBBBBBBBBBKBBBBBBBBBoo',
      '..ooooooKKKKKKKKKKKKKKKKKKKKKKKKKKoooo',
      '.oXXXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXooo',
      '.oRRXXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXLo',
    ],
    colors: { o: '#3a3d44', X: '#c3c8ce', s: '#9da3aa', G: '#a6abb2', K: '#141416', B: '#2b3a4c', b: '#7a93ad', R: '#d23a3a', L: '#eef8ff' },
    rim: RIM_GUNMETAL, clam: [22, -1],
  }),
  car({
    id: 'model-3', unlockAt: 500000, name: 'Tesla Model 3', note: 'Deep blue',
    W: 48, L: 1, R: 46, wheels: [12, 37], panel: 23,
    upper: [
      '..............ooooooooooooo',
      '...........ooBbbBBBBBBBBBBBoo',
      '.........ooBbbBBBBBBBBBBBBBBBoo',
      '.......ooBBBBBBBBBBBBBBBBBBBBBBoo',
      '....ooKKKKKKKKKKKKKKKKKKKKKKKKKKKKoooo',
      '..ooXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXooo',
      '.oRRXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXLo',
    ],
    colors: { o: '#0d1530', X: '#22386e', s: '#192a54', G: '#2d4580', K: '#0b0b10', B: '#1c2433', b: '#5f7593', R: '#e0303a', L: '#eef8ff' },
    rim: RIM_GUNMETAL, clam: [23, -1],
  }),
  car({
    id: 'wrangler', unlockAt: 300000, name: 'Jeep Wrangler', note: 'Western purple',
    W: 48, L: 2, R: 44, wheels: [12, 36], panel: 22,
    upper: [
      '...oooooooooooooooooooooooooo',
      '...oBbBBBBBBKBBBBBBBBKBBBBBo',
      '...oBBBBBBBBKBBBBBBBBKBBBBBBo',
      '...oBBBBBBBBKBBBBBBBBKBBBBBBBo',
      '..oXKKKKKKKKKKKKKKKKKKKKKKKKKKKooooooooooooo',
      'KKoXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXLo',
      'KKoXXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXKo',
      'KKoRXXXXXXXXXXXXXXXXXXGXXXXXXXXXXXXXXXXXXXKo',
    ],
    colors: { o: '#1c0f33', X: '#4F2683', s: '#3a1c62', G: '#43206f', K: '#121214', B: '#28303e', b: '#6b819c', R: '#d23a3a', L: '#fff7d0' },
    rim: RIM_BLACK, clam: [23, 0], light: [43, 5],
  }),
  car({
    id: 'f150', unlockAt: 875000, name: 'Ford F-150', note: 'Blue pickup',
    W: 58, L: 1, R: 55, wheels: [11, 45], panel: 34,
    upper: [
      '......................ooooooooooooo',
      '.....................oBbbBBBKBBBBBoo',
      '.....................oBbBBBBKBBBBBBBoo',
      '.....................oBBBBBBKBBBBBBBBBoo',
      '.oooooooooooooooooooooKKKKKKKKKKKKKKKKKKKoooooooo',
      '.oXXXXXXXXXXXXXXXXXXXoXXXXXXXXXXXXGXXXXXXXXXXXXXXXoo',
      '.oXXXXXXXXXXXXXXXXXXXoXXXXXXXXXXXXGXXXXXXXXXXXXXXXXKo',
      '.oRRXXXXXXXXXXXXXXXXXoXXXXXXXXXXXXGXXXXXXXXXXXXXXXXLo',
    ],
    decals: [[0, 21, 'o'], [1, 21, 'o'], [2, 21, 'o']],
    colors: { o: '#0b1a33', X: '#1f5296', s: '#173f75', G: '#1a4683', K: '#111114', B: '#283447', b: '#6c86a6', R: '#d23a3a', L: '#f2f7ff' },
    rim: RIM_SILVER, clam: [24, 0],
  }),
];

export const DEFAULT_CAR = 'audi-a5';
export const carById = id => CARS.find(c => c.id === id) || CARS[0];

// Cars unlock as the player's lifetime distance (metres, all dives) grows.
export const isUnlocked = (car, meters) => meters >= (car.unlockAt || 0);
export const nextCarUnlock = meters => CARS.filter(c => !isUnlocked(c, meters)).sort((a, b) => a.unlockAt - b.unlockAt)[0] || null;
export const carsUnlockedBetween = (before, after) => CARS.filter(c => c.unlockAt > 0 && !isUnlocked(c, before) && isUnlocked(c, after));

// Shell colours: d outline, C shell, c growth rings (see the CLAM sprite).
export const CLAM_COLORS = [
  { id: 'classic', name: 'Mangrove', shell: '#7d6c2c' },
  { id: 'purple', name: 'Western purple', shell: '#5a2d96' },
  { id: 'gold', name: 'Gold', shell: '#d4a017' },
  { id: 'pink', name: 'Pink', shell: '#e07aa5' },
  { id: 'blue', name: 'Ocean blue', shell: '#2f6fa8' },
  { id: 'mint', name: 'Mint', shell: '#3fae88' },
  { id: 'red', name: 'Red', shell: '#c23030' },
  { id: 'orange', name: 'Orange', shell: '#e07a1f' },
  { id: 'black', name: 'Black pearl', shell: '#33333d' },
  { id: 'white', name: 'White pearl', shell: '#e6e8ee' },
];
export const DEFAULT_CLAM = '#7d6c2c';

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (rgb, to, t) => rgb.map((v, i) => v + (to[i] - v) * t);

// Sprite colour swap for a shell colour: darker outline, lighter growth rings.
export function clamSwap(shell) {
  const rgb = hexToRgb(shell) || hexToRgb(DEFAULT_CLAM);
  const light = rgb.reduce((a, b) => a + b, 0) / 3 > 200;
  return {
    C: toHex(rgb),
    d: toHex(mix(rgb, [0, 0, 0], light ? 0.45 : 0.42)),
    c: toHex(mix(rgb, light ? [150, 155, 170] : [255, 255, 255], light ? 0.35 : 0.3)),
  };
}

export const isHexColor = v => !!hexToRgb(v);

// ---------- extras: paint, rims, tint, spoiler, stripe, underglow ----------

const shade = (hex, t) => toHex(mix(hexToRgb(hex), [0, 0, 0], t));

// Choices shown in the garage. `value` null means stock. Rewards come from badges (js/achievements.js).
export const EXTRAS = {
  rims: [
    { value: null, label: 'Stock' }, { value: '#2e2e34', label: 'Black' }, { value: '#d3d8de', label: 'Silver' },
    { value: '#a86a3a', label: 'Bronze' }, { value: '#f4f4f4', label: 'White' }, { value: '#d4a017', label: 'Gold' },
    { value: '#eef6ff', label: 'Chrome' },
  ],
  tint: [{ value: null, label: 'None' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'limo', label: 'Limo' }],
  spoiler: [{ value: null, label: 'None' }, { value: 'lip', label: 'Lip' }, { value: 'wing', label: 'Big wing' }],
  stripe: [{ value: null, label: 'None' }, { value: true, label: 'Racing stripe' }],
  glow: [{ value: null, label: 'None' }, { value: '#8a4dff', label: 'Purple underglow' }, { value: '#f2c40f', label: 'Gold underglow' }],
};
const TINT = { light: 0.3, dark: 0.6, limo: 0.85 };

// Where the car's rear deck starts: the top body row at the very back.
function rearDeck(rows) {
  const firstBody = r => r.search(/[XR]/);
  const back = Math.min(...rows.map(firstBody).filter(c => c >= 0));
  const r = rows.findIndex(row => { const c = firstBody(row); return c >= 0 && c <= back + 2; });
  return { r, c: back };
}

// The car with the player's extras applied. Returns a new sprite; the original is untouched.
export function dressCar(car, extras = {}) {
  let rows = [...car.rows];
  const colors = { ...car.colors };
  let rim = { ...car.rim };
  let clam = [...car.clam], light = [...car.light];
  if (isHexColor(extras.paint)) {
    colors.X = extras.paint;
    colors.s = shade(extras.paint, 0.25);
    colors.G = shade(extras.paint, 0.15);
  }
  if (isHexColor(extras.rims)) rim = { ...rim, spoke: extras.rims, hub: shade(extras.rims, 0.55) };
  if (TINT[extras.tint]) { colors.B = shade(colors.B, TINT[extras.tint]); colors.b = shade(colors.b, TINT[extras.tint] * 1.1); }
  if (extras.stripe) {
    // One band along the beltline: the first full row of body paint below the windows.
    const r = rows.findIndex((row, i) => i > 0 && (row.match(/X/g) || []).length > row.length * 0.6);
    if (r >= 0) { rows[r] = rows[r].replace(/X/g, 'S'); colors.S = car.id === 'gt3-rs' ? '#f2c40f' : '#f4f4f4'; }
  }
  const hasWing = car.rows[0].startsWith('KKKK');
  if (extras.spoiler && !hasWing) {
    const w = rows[0].length, add = extras.spoiler === 'wing' ? 3 : 1;
    rows = [...Array(add).fill('.'.repeat(w)), ...rows];
    clam[1] += add; light[1] += add;
    const { r, c } = rearDeck(rows);
    const put = (row, col, str) => { rows[row] = rows[row].slice(0, col) + str + rows[row].slice(col + str.length); };
    if (extras.spoiler === 'lip') put(r - 1, c, 'KKKK');
    else { put(r - 3, Math.max(0, c - 1), 'KKKKKKKK'); put(r - 2, c + 1, 'K'); put(r - 1, c + 1, 'K'); put(r - 2, c + 5, 'K'); put(r - 1, c + 5, 'K'); }
  }
  return { ...car, rows, colors, rim, clam, light, glow: isHexColor(extras.glow) ? extras.glow : null };
}

// A look's extras for its current car (paint is saved per car).
export const extrasFor = look => ({ ...(look.extras || {}), paint: look.paints?.[look.car] || null });
