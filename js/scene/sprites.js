// Pixel-art sprites as character grids. '.' is transparent.
export const PALETTE = {
  o: '#2a2a38', W: '#f5f6f8', s: '#cdd2da', K: '#121216', B: '#2b3d55', b: '#7393b0',
  R: '#d23a3a', L: '#eaf8ff', G: '#9aa0a8',
  d: '#4a3f19', C: '#7d6c2c', c: '#a89448', E: '#ffffff', P: '#111111', m: '#3a2a17', p: '#d98c74',
  h: '#3b2a1e', f: '#e9c09a', S: '#4F2683', J: '#34507a', k: '#222222',
  n: '#8a6a4a', t: '#a98a62',
  D: '#8b7d6b', O: '#e08a2a', w: '#e9e6df',
};

// The Geloina: a mangrove clam with a rounded-triangular shell.
const CLAM = [
  '...dddd...',
  '..dCCCCd..',
  '.dCcCCcCd.',
  'dCEPCCEPCd',
  'dCCCCCCCCd',
  'dpCmmmmCpd',
  'dCcCCCCcCd',
  '.dCCCCCCd.',
  '..dddddd..',
];

const STUDENT_A = ['..h..', '.hhh.', '.fff.', '..f..', '.SSS.', 'SSSSS', 'f.S.f', '.J.J.', 'J...J', 'k...k'];
const STUDENT_B = ['..h..', '.hhh.', '.fff.', '..f..', '.SSS.', 'SSSSS', 'f.S.f', '..J..', '.J.J.', '.k.k.'];
const SQUIRREL_A = ['.....tt', '....tt.', 'nPn.tt.', 'nnnnn..', '.n..n..'];
const SQUIRREL_B = ['.....tt', 'nPn.tt.', 'nnnnnt.', '.nnn...', 'n...n..'];
const GOOSE_A = ['KK......', 'KW......', 'K.......', 'K.......', 'KDDDDDD.', '.DDDwDDD', '..DDDDD.', '...O..O.'];
const GOOSE_B = ['KK......', 'KW......', 'K.......', 'K.......', 'KDDDDDD.', '.DDDwDDD', '..DDDDD.', '....OO..'];

export const SPRITES = {
  clam: CLAM,
  studentA: STUDENT_A, studentB: STUDENT_B,
  squirrelA: SQUIRREL_A, squirrelB: SQUIRREL_B,
  gooseA: GOOSE_A, gooseB: GOOSE_B,
};

export function drawSprite(ctx, rows, x, y, { flip = false, swap = null, mask = null } = {}) {
  const w = rows[0].length;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      if (mask && !mask(c, r)) continue;
      ctx.fillStyle = (swap && swap[ch]) || PALETTE[ch];
      ctx.fillRect(x + (flip ? w - 1 - c : c), y + r, 1, 1);
    }
  }
}

// Inline SVG of a sprite (header icon, garage previews). `swap` recolours letters.
export function spriteSVG(rows, cls = '', swap = null) {
  const w = rows[0].length, h = rows.length;
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${(swap && swap[ch]) || PALETTE[ch]}"/>`;
  }));
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}
