// Procedural pixel buildings. x is the centre (where the car stops), g is ground y.
// env = { night: 0..1, emit(x, y, w, h, color) } — emit registers lit windows drawn after dusk.

const C = {
  sand: '#d9c393', sandD: '#b39b68', trim: '#86724c', purple: '#4F2683', purpleD: '#331a58',
  conc: '#bcb7ad', concD: '#8f8a80', concL: '#d3cfc6', glass: '#8fb8d0', glassD: '#5f88a3',
  brick: '#a65a43', brickD: '#7f4433', steel: '#6f7a85', door: '#5a4630', iron: '#1d1d24', white: '#f4f1ea',
  lamp: '#ffe08a', lit: '#ffd86b',
};

const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

function win(ctx, env, x, y, w, h, glass = C.glass) {
  R(ctx, x, y, w, h, glass);
  R(ctx, x, y, w, 1, C.glassD);
  if (env.night > 0.45) env.emit(x, y, w, h, C.lit);
}

function flag(ctx, x, y) {
  R(ctx, x, y, 1, 12, C.iron);
  R(ctx, x + 1, y, 6, 4, C.purple);
  R(ctx, x + 2, y + 1, 2, 2, C.white);
}

export const BUILDINGS = {
  gates(ctx, x, g, env) {
    // iron fence either side
    for (let i = -78; i <= 70; i += 3) {
      if (i > -40 && i < 32) continue;
      R(ctx, x + i, g - 13, 1, 13, C.iron);
    }
    R(ctx, x - 78, g - 12, 38, 1, C.iron); R(ctx, x + 32, g - 12, 39, 1, C.iron);
    R(ctx, x - 78, g - 5, 38, 1, C.iron); R(ctx, x + 32, g - 5, 39, 1, C.iron);
    for (const px of [x - 40, x + 30]) {
      R(ctx, px - 1, g - 38, 12, 38, C.sandD);
      R(ctx, px, g - 38, 10, 38, C.sand);
      R(ctx, px - 2, g - 40, 14, 3, C.trim);
      for (let yy = g - 32; yy < g; yy += 6) R(ctx, px, yy, 10, 1, C.sandD);
      R(ctx, px + 4, g - 46, 2, 6, C.iron);
      R(ctx, px + 2, g - 50, 6, 5, C.iron);
      R(ctx, px + 3, g - 49, 4, 3, env.night > 0.35 ? C.lamp : '#f3e7c0');
      if (env.night > 0.35) env.emit(px + 3, g - 49, 4, 3, C.lamp);
    }
    // wrought iron arch with sign
    for (let i = 0; i <= 60; i++) {
      const ax = x - 30 + i;
      const ay = g - 40 - Math.round(Math.sin((i / 60) * Math.PI) * 9);
      R(ctx, ax, ay, 1, 2, C.iron);
    }
    R(ctx, x - 20, g - 47, 40, 9, C.purple);
    R(ctx, x - 20, g - 47, 40, 1, C.purpleD);
  },

  uc(ctx, x, g, env) { // University College: sandstone hall with central tower (background)
    R(ctx, x - 40, g - 30, 80, 30, C.sand);
    R(ctx, x - 40, g - 32, 80, 3, C.trim);
    for (let i = -34; i < 34; i += 10) win(ctx, env, x + i, g - 24, 4, 8);
    R(ctx, x - 9, g - 70, 18, 70, C.sand);
    R(ctx, x - 9, g - 70, 2, 70, C.sandD);
    R(ctx, x - 11, g - 72, 22, 3, C.trim);
    for (let i = -10; i <= 8; i += 4) R(ctx, x + i, g - 76, 2, 4, C.trim);
    win(ctx, env, x - 3, g - 60, 6, 10);
    win(ctx, env, x - 3, g - 42, 6, 10);
    R(ctx, x - 4, g - 12, 8, 12, C.door);
    flag(ctx, x - 1, g - 88);
  },

  alumni(ctx, x, g, env) { // Alumni Hall: gym with a curved purple roof
    R(ctx, x - 34, g - 26, 68, 26, C.sand);
    for (let i = 0; i <= 70; i++) {
      const h = Math.round(Math.sin((i / 70) * Math.PI) * 12);
      R(ctx, x - 35 + i, g - 27 - h, 1, h + 2, i % 7 === 0 ? C.purpleD : C.purple);
    }
    for (let i = -28; i < 28; i += 8) win(ctx, env, x + i, g - 20, 5, 6);
    R(ctx, x - 9, g - 12, 18, 12, C.door);
    R(ctx, x - 1, g - 12, 1, 12, C.trim);
  },

  middlesex(ctx, x, g, env) { // Middlesex College: gothic hall with clock tower
    R(ctx, x - 30, g - 28, 60, 28, C.sand);
    R(ctx, x - 30, g - 30, 60, 3, C.trim);
    for (let i = -26; i < 26; i += 9) if (Math.abs(i) > 6) win(ctx, env, x + i, g - 22, 4, 9);
    R(ctx, x - 8, g - 66, 16, 66, C.sand);
    R(ctx, x - 8, g - 66, 2, 66, C.sandD);
    for (let i = 0; i < 9; i++) R(ctx, x - 9 + i, g - 66 - i, 18 - i * 2, 1, C.purpleD);
    R(ctx, x - 5, g - 56, 10, 10, C.white);
    R(ctx, x - 5, g - 56, 10, 1, C.trim); R(ctx, x - 5, g - 47, 10, 1, C.trim);
    R(ctx, x, g - 54, 1, 4, C.iron); R(ctx, x, g - 51, 3, 1, C.iron);
    win(ctx, env, x - 2, g - 38, 4, 8);
    R(ctx, x - 4, g - 13, 8, 13, C.door);
  },

  ucc(ctx, x, g, env) { // University Community Centre
    R(ctx, x - 36, g - 28, 72, 28, '#d8cdb5');
    R(ctx, x - 37, g - 32, 74, 5, C.purple);
    for (let i = -32; i < 32; i += 8) if (Math.abs(i) > 10) win(ctx, env, x + i, g - 22, 6, 8);
    R(ctx, x - 10, g - 20, 20, 20, C.glassD);
    win(ctx, env, x - 9, g - 19, 18, 19);
    R(ctx, x - 1, g - 19, 1, 19, C.steel);
    flag(ctx, x + 30, g - 44);
  },

  aceb(ctx, x, g, env) { // Amit Chakma Engineering Building: steel and glass
    R(ctx, x - 40, g - 40, 80, 40, C.steel);
    for (let i = 0; i < 80; i++) R(ctx, x - 40 + i, g - 40 - Math.floor(i / 10), 1, Math.floor(i / 10) + 1, C.steel);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) win(ctx, env, x - 37 + c * 8, g - 36 + r * 8, 6, 6);
    R(ctx, x - 6, g - 12, 12, 12, C.purple);
    R(ctx, x - 5, g - 11, 10, 11, C.glassD);
  },

  weldon(ctx, x, g, env) { // Weldon Library: big brutalist concrete block
    R(ctx, x - 46, g - 48, 92, 48, C.conc);
    R(ctx, x - 48, g - 50, 96, 4, C.concD);
    for (let r = 0; r < 4; r++) {
      R(ctx, x - 46, g - 42 + r * 10, 92, 1, C.concL);
      for (let c = 0; c < 11; c++) win(ctx, env, x - 42 + c * 8, g - 40 + r * 10, 5, 5, '#5d6b75');
    }
    R(ctx, x - 12, g - 10, 24, 10, C.concD);
    R(ctx, x - 10, g - 9, 20, 9, C.glassD);
  },

  taylor(ctx, x, g, env) { // Allyn & Betty Taylor Library: brick with a glass front
    R(ctx, x - 38, g - 40, 76, 40, C.brick);
    R(ctx, x - 38, g - 42, 76, 3, C.purple);
    for (let yy = g - 36; yy < g; yy += 4) R(ctx, x - 38, yy, 76, 1, C.brickD);
    R(ctx, x - 22, g - 34, 44, 34, C.steel);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) win(ctx, env, x - 20 + c * 9, g - 32 + r * 8, 7, 6);
    R(ctx, x - 5, g - 10, 10, 10, C.glassD);
  },

  // Background filler: plain campus buildings in a few styles.
  filler(ctx, x, g, env, seed) {
    const w = 40 + (seed % 4) * 10, h = 22 + (seed % 3) * 8;
    const wall = [C.sand, C.conc, C.brick, '#c9b48a'][seed % 4];
    R(ctx, x - w / 2, g - h, w, h, wall);
    R(ctx, x - w / 2, g - h - 2, w, 2, [C.trim, C.concD, C.brickD, C.purpleD][seed % 4]);
    for (let r = 0; r < Math.floor(h / 9); r++) {
      for (let c = 0; c < Math.floor(w / 8) - 1; c++) win(ctx, env, x - w / 2 + 4 + c * 8, g - h + 4 + r * 9, 4, 5);
    }
  },
};

export const BUILDING_WIDTH = { gates: 150, uc: 80, alumni: 70, middlesex: 60, ucc: 74, aceb: 80, weldon: 96, taylor: 76 };
export const BUILDING_NAME = {
  alumni: 'FRIES', middlesex: "YOU'RE NOT CLEVER", ucc: 'HIT THE BOOKS', aceb: 'CHI KNOWLEDGE', weldon: 'BALL KNOWLEDGE', taylor: 'TAYLOR LIBRARY', gates: 'WESTERN',
};
