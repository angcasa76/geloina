// Side-scrolling pixel world: Western's Richmond Gates, then campus to the right.
import { skyAt } from './sky.js';
import { SPRITES, drawSprite } from './sprites.js';
import { carById, clamSwap, dressCar, extrasFor, DEFAULT_CAR, DEFAULT_CLAM } from './cars.js';
import { BUILDINGS, BUILDING_NAME } from './buildings.js';
import { GATES_X, START_X, worldXFor, placeBuildings, TIER_BUILDING } from './layout.js';
import { tierById, resultScore } from '../tiers.js';

const H = 180;          // low-res buffer height
const GROUND = 132;     // building base / sidewalk top
const ROAD_Y = 138;
const GRASS_Y = 158;
const WHEEL_Y = 151;
const HOME_X = 40;      // where the car waits on the start screen
const LABEL_TOP = { gates: 47, alumni: 42, middlesex: 76, ucc: 36, aceb: 50, weldon: 54, taylor: 46 };

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const SHIRTS = ['#4F2683', '#d23a3a', '#2f6fd6', '#1f8a70', '#f2c14e', '#e9e6df', '#333a44', '#c2457a'];

export function createWorld(canvas, { sfx = null, reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d');
  const buf = document.createElement('canvas');
  const b = buf.getContext('2d');
  let viewW = 320, viewH = H, oy = 0, scale = 1;

  const st = {
    mode: 'home', carX: HOME_X, meters: 0, skyMeters: 0, camX: 0,
    buildings: [], particles: [], anim: null, wheel: 0, shake: 0, t: 0, last: 0,
  };
  // What the player drives: the car sprite and the Geloina's shell colours.
  const look = { car: carById(DEFAULT_CAR), clam: clamSwap(DEFAULT_CLAM) };
  const halfCar = () => Math.round(look.car.rows[0].length / 2);

  // Scenery generated once, deterministic.
  const r = rng(20261202);
  const clouds = Array.from({ length: 11 }, (_, i) => ({ x: i * 60 + r() * 50, yf: 0.06 + r() * 0.6, w: 18 + Math.floor(r() * 26), speed: 2 + r() * 4 }));
  const stars = Array.from({ length: 110 }, () => ({ x: r(), yf: r() * 0.85, p: r() * 6 }));
  const fillers = [];
  for (let x = 260; x < 4400; x += 70 + Math.floor(r() * 60)) fillers.push({ x, seed: Math.floor(r() * 1000) });
  const trees = [];
  for (let x = -200; x < 4600; x += 26 + Math.floor(r() * 40)) trees.push({ x, s: 5 + Math.floor(r() * 5), tone: r() });
  const critters = [];
  for (let x = -120; x < 4400; x += 34 + Math.floor(r() * 70)) {
    critters.push({ kind: 'student', home: x, x, dir: r() < 0.5 ? -1 : 1, speed: 6 + r() * 8, shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], hair: r() < 0.5 ? '#3b2a1e' : r() < 0.5 ? '#d9b26b' : '#111', range: 30 + r() * 40 });
  }
  for (let x = 30; x < 4400; x += 150 + Math.floor(r() * 200)) {
    if (r() < 0.6) critters.push({ kind: 'squirrel', home: x, x, dir: -1, speed: 10 + r() * 10, range: 30, hop: r() * 6 });
    else for (let k = 0; k < 3; k++) critters.push({ kind: 'goose', home: x + k * 10, x: x + k * 10, dir: -1, speed: 3, range: 40 });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || 360, ch = canvas.clientHeight || 300;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    // Square pixels. Show at least 240 (170 on tall phones) and at most 420 world pixels across:
    // tall screens get extra sky above, wide short screens crop the top of the sky.
    // Tall phone screens zoom in further (down to 170 across) so the campus fills more of the screen.
    const minAcross = canvas.height > canvas.width * 1.3 ? 170 : 240;
    scale = Math.max(Math.min(canvas.height / H, canvas.width / minAcross), canvas.width / 420);
    viewW = Math.ceil(canvas.width / scale);
    viewH = Math.ceil(canvas.height / scale);
    oy = viewH - H;
    buf.width = viewW; buf.height = viewH;
  }

  const R = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), w, h); };
  const emits = [];
  const env = night => ({ night, emit: (x, y, w, h, c) => emits.push([x, y, w, h, c]) });

  /* ---------- drawing ---------- */

  function drawSky(sky) {
    const skyH = GROUND + oy;
    const g = b.createLinearGradient(0, 0, 0, skyH);
    g.addColorStop(0, sky.top); g.addColorStop(1, sky.bottom);
    b.fillStyle = g; b.fillRect(0, 0, viewW, skyH);
    if (sky.night < 0.75) {
      const sx = viewW * (0.12 + 0.76 * sky.arc), sy = skyH * (0.62 - Math.sin(Math.PI * Math.min(1, sky.arc * 1.1)) * 0.45);
      b.globalAlpha = 0.25; R(sx - 9, sy - 9, 18, 18, sky.sun); b.globalAlpha = 1;
      R(sx - 6, sy - 4, 12, 8, sky.sun); R(sx - 4, sy - 6, 8, 12, sky.sun);
    }
  }

  function drawClouds(sky) {
    const span = viewW + 140;
    for (const c of clouds) {
      const drift = reducedMotion ? 0 : st.t * c.speed;
      const x = (((c.x - st.camX * 0.12 + drift) % span) + span) % span - 70;
      const cy = Math.round(c.yf * (GROUND + oy - 30));
      const light = sky.night > 0.5 ? '#6b6f93' : '#ffffff', shade = sky.night > 0.5 ? '#4b4f73' : '#dbe9f3';
      R(x, cy + 4, c.w, 4, light);
      R(x + 4, cy, c.w * 0.5, 5, light);
      R(x + c.w * 0.45, cy + 1, c.w * 0.35, 4, light);
      R(x + 2, cy + 7, c.w - 4, 2, shade);
    }
  }

  function drawHills(sky) {
    const far = sky.night > 0.5 ? '#26304f' : '#7fae7a', near = sky.night > 0.5 ? '#1d2a3f' : '#5e9a5a';
    for (let sx = 0; sx < viewW; sx++) {
      const wx = sx + st.camX * 0.3;
      const h = 10 + Math.round(6 * Math.sin(wx / 41) + 4 * Math.sin(wx / 17));
      R(sx, 112 - h, 1, h + 20, far);
      const wx2 = sx + st.camX * 0.45;
      const h2 = 6 + Math.round(4 * Math.sin(wx2 / 23 + 2) + 3 * Math.sin(wx2 / 9));
      R(sx, 124 - h2, 1, h2 + 10, near);
    }
  }

  function drawBackground(sky) {
    const par = 0.6, e = env(sky.night);
    const off = st.camX * par;
    // University College tower just past the gates, up the hill
    const ucX = 230 - off;
    if (ucX > -60 && ucX < viewW + 60) BUILDINGS.uc(b, ucX, GROUND - 4, e);
    for (const f of fillers) {
      const x = f.x - off;
      if (x > -70 && x < viewW + 70 && Math.abs(f.x - 230) > 80) BUILDINGS.filler(b, x, GROUND - 4, e, f.seed);
    }
    for (const t of trees) {
      const x = t.x - st.camX * 0.8;
      if (x < -20 || x > viewW + 20) continue;
      const leaf = sky.night > 0.5 ? '#21402f' : t.tone < 0.5 ? '#3f8a45' : '#4e9b4d';
      R(x - 1, GROUND - t.s - 4, 2, t.s + 4, '#5b4632');
      R(x - t.s, GROUND - t.s * 2 - 4, t.s * 2, t.s + 2, leaf);
      R(x - t.s + 2, GROUND - t.s * 2 - 7, t.s * 2 - 4, 4, leaf);
    }
  }

  function drawGround(sky) {
    R(0, GROUND, viewW, ROAD_Y - GROUND, '#cfc8b8');
    for (let wx = Math.floor(st.camX / 8) * 8; wx < st.camX + viewW; wx += 8) R(wx - st.camX, GROUND, 1, ROAD_Y - GROUND, '#bdb5a3');
    R(0, ROAD_Y - 1, viewW, 1, '#9c9484');
    R(0, ROAD_Y, viewW, GRASS_Y - ROAD_Y, '#474852');
    for (let wx = Math.floor(st.camX / 14) * 14; wx < st.camX + viewW; wx += 14) R(wx - st.camX, ROAD_Y + 9, 7, 1, '#e8e3d2');
    R(0, GRASS_Y, viewW, H - GRASS_Y, sky.night > 0.5 ? '#2f5a35' : '#62a64e');
    for (let wx = Math.floor(st.camX / 5) * 5; wx < st.camX + viewW; wx += 5) {
      const n = Math.sin(wx * 12.9898) * 43758.5453;
      if (n - Math.floor(n) > 0.6) R(wx - st.camX, GRASS_Y + 3 + Math.floor((n * 7) % 16), 1, 2, sky.night > 0.5 ? '#24482a' : '#4c8a3c');
    }
    // lamp posts with purple Western banners
    for (let wx = Math.floor(st.camX / 96) * 96 + 48; wx < st.camX + viewW + 10; wx += 96) {
      const x = wx - st.camX;
      R(x, GROUND - 30, 1, 30, '#2b2b33');
      R(x - 2, GROUND - 31, 5, 2, '#2b2b33');
      R(x - 1, GROUND - 29, 3, 2, sky.night > 0.35 ? '#ffe08a' : '#d7d2bd');
      if (sky.night > 0.35) emits.push([x - 1, GROUND - 29, 3, 2, '#ffe08a'], ['glow', x, GROUND - 28]);
      R(x + 1, GROUND - 24, 4, 8, '#4F2683');
      R(x + 2, GROUND - 22, 2, 2, '#ffffff');
    }
  }

  function drawBuildings(sky) {
    const e = env(sky.night);
    const items = [{ kind: 'gates', x: GATES_X }, ...st.buildings];
    for (const it of items) {
      const x = it.x - st.camX;
      if (x < -120 || x > viewW + 120) continue;
      BUILDINGS[it.kind](b, x, GROUND, e);
    }
  }

  function drawCritters() {
    const frame = Math.floor(st.t * 4) % 2;
    for (const c of critters) {
      const x = c.x - st.camX;
      if (x < -10 || x > viewW + 10) continue;
      if (c.kind === 'student') {
        drawSprite(b, frame ? SPRITES.studentA : SPRITES.studentB, x, GROUND - 6, { flip: c.dir < 0, swap: { S: c.shirt, h: c.hair } });
      } else if (c.kind === 'squirrel') {
        const hop = reducedMotion ? 0 : Math.max(0, Math.sin(st.t * 8 + c.hop)) * 2;
        drawSprite(b, frame ? SPRITES.squirrelA : SPRITES.squirrelB, x, GRASS_Y + 8 - hop, { flip: c.dir > 0 });
      } else {
        drawSprite(b, frame ? SPRITES.gooseA : SPRITES.gooseB, x, GRASS_Y + 5, { flip: c.dir > 0 });
      }
    }
  }

  function wheel(cx, cy, rim) {
    R(cx - 3, cy - 5, 7, 11, '#1c1c1c'); R(cx - 5, cy - 3, 11, 7, '#1c1c1c'); R(cx - 4, cy - 4, 9, 9, '#1c1c1c');
    R(cx - 2, cy - 2, 5, 5, rim.hub);
    const a = st.wheel;
    for (let k = 0; k < 5; k++) {
      const ang = a + (k * Math.PI * 2) / 5;
      R(cx + Math.round(Math.cos(ang) * 2), cy + Math.round(Math.sin(ang) * 2), 1, 1, rim.spoke);
    }
    R(cx, cy, 1, 1, rim.spoke);
    if (rim.caliper) R(cx + 2, cy - 3, 1, 2, rim.caliper);
  }

  function drawCar(sky) {
    const car = look.car, rows = car.rows, w = rows[0].length;
    const shake = st.shake > 0 ? Math.round(Math.sin(st.t * 60)) : 0;
    const bounce = st.anim && !reducedMotion ? Math.round(Math.sin(st.t * 30) * 0.5) : 0;
    const x = Math.round(st.carX - st.camX) - halfCar() + shake, y = WHEEL_Y - (rows.length - 1) + bounce;
    R(x + 3, WHEEL_Y + 5, w - 6, 1, 'rgba(0,0,0,0.25)');
    if (car.glow) {
      b.globalAlpha = 0.35 + sky.night * 0.45;
      R(x + 4, WHEEL_Y + 3, w - 8, 3, car.glow);
      b.globalAlpha = 0.18 + sky.night * 0.3;
      R(x + 1, WHEEL_Y + 6, w - 2, 2, car.glow);
      b.globalAlpha = 1;
    }
    drawSprite(b, rows, x, y, { swap: car.colors });
    // the Geloina, visible only through the car's glass
    const [cx, cy] = car.clam;
    drawSprite(b, SPRITES.clam, x + cx, y + cy, { swap: look.clam, mask: (c, rr) => {
      const ch = rows[cy + rr]?.[cx + c];
      return ch === 'B' || ch === 'b';
    } });
    for (const wx of car.wheels) wheel(x + wx, WHEEL_Y, car.rim);
    if (sky.night > 0.4) emits.push(['beam', x + car.light[0] + 1, y + car.light[1]]);
  }

  function drawParticles(dt) {
    for (const p of st.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt;
      if (p.life > 0) { b.globalAlpha = Math.min(1, p.life * 2); R(p.x - st.camX, p.y, p.s, p.s, p.c); }
    }
    b.globalAlpha = 1;
    st.particles = st.particles.filter(p => p.life > 0);
  }

  function drawNight(sky) {
    b.restore();
    b.fillStyle = `rgba(8,12,40,${(sky.night * 0.5).toFixed(3)})`;
    b.fillRect(0, 0, viewW, viewH);
    if (sky.night > 0.5) {
      const skyH = GROUND + oy - 24;
      for (const s of stars) {
        const tw = reducedMotion ? 1 : 0.5 + 0.5 * Math.sin(st.t * 2 + s.p);
        b.globalAlpha = (sky.night - 0.5) * 2 * tw;
        R(((s.x * 600 - st.camX * 0.05) % 600 + 600) % 600 * (viewW / 600), s.yf * skyH, 1, 1, '#ffffff');
      }
      b.globalAlpha = 1;
      const mx = viewW * 0.8, my = Math.max(14, skyH * 0.18);
      R(mx - 5, my - 3, 10, 6, '#f4f1d0'); R(mx - 3, my - 5, 6, 10, '#f4f1d0'); R(mx, my - 3, 4, 4, '#cfcab0');
    }
    b.save(); b.translate(0, oy);
    for (const e of emits) {
      if (e[0] === 'glow') {
        b.globalAlpha = 0.18 * sky.night; R(e[1] - 6, e[2] - 2, 13, 30, '#ffe08a'); b.globalAlpha = 1;
      } else if (e[0] === 'beam') {
        b.globalAlpha = 0.22 * sky.night;
        for (let i = 0; i < 26; i++) R(e[1] + i, e[2] - Math.floor(i / 6), 1, 2 + Math.floor(i / 3), '#fff6c8');
        b.globalAlpha = 1;
      } else {
        b.globalAlpha = Math.min(1, (sky.night - 0.4) * 2);
        R(e[0], e[1], e[2], e[3], e[4]);
        b.globalAlpha = 1;
      }
    }
  }

  function drawLabels() {
    const px = Math.max(7, Math.round(scale * 4.2));
    ctx.font = `${px}px "Press Start 2P", ui-monospace, monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const items = [{ kind: 'gates', x: GATES_X }, ...st.buildings];
    const sx = scale;
    for (const it of items) {
      const x = (it.x - st.camX) * sx;
      if (x < -200 || x > canvas.width + 200) continue;
      const text = BUILDING_NAME[it.kind];
      if (it.kind === 'gates') {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, x, (GROUND - 42.5 + oy) * scale);
        continue;
      }
      const y = (GROUND - LABEL_TOP[it.kind] - 7 + oy) * scale;
      const w = ctx.measureText(text).width + px * 1.4;
      ctx.fillStyle = 'rgba(30,14,56,0.86)';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - px), Math.round(w), Math.round(px * 2));
      ctx.fillStyle = '#ffd23f';
      ctx.fillText(text, x, y + 1);
    }
  }

  /* ---------- animation ---------- */

  function cameraTarget() {
    if (st.mode === 'home') return GATES_X - viewW * 0.56;
    return st.carX - viewW * 0.32;
  }

  function updateCritters(dt) {
    if (reducedMotion) return;
    for (const c of critters) {
      c.x += c.dir * c.speed * dt;
      if (Math.abs(c.x - c.home) > c.range) { c.dir *= -1; c.x = c.home + Math.sign(c.x - c.home) * c.range; }
    }
  }

  function step(dt) {
    const a = st.anim;
    if (!a) return;
    a.elapsed += dt * 1000;
    const k = Math.min(1, a.elapsed / a.duration);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const prevX = st.carX;
    st.carX = a.fromX + (a.toX - a.fromX) * e;
    st.skyMeters = a.fromM + (a.toM - a.fromM) * e;
    st.wheel += (st.carX - prevX) * 0.35;
    a.onMeters?.(Math.round(a.fromM + (a.toM - a.fromM) * e));
    sfx?.engineSpeed?.(Math.abs(st.carX - prevX) / Math.max(dt, 0.001) / 200);
    if (Math.random() < 0.5 && st.carX !== prevX) puffAt(st.carX - halfCar(), WHEEL_Y - 2, 1, '#c9c9c9');
    if (k >= 1) finishAnim();
  }

  function finishAnim() {
    const a = st.anim;
    if (!a) return;
    st.anim = null;
    st.carX = a.toX; st.skyMeters = a.toM;
    a.onMeters?.(a.toM);
    sfx?.engineStop?.();
    a.resolve();
  }

  function puffAt(x, y, n = 6, c = '#9aa0a6') {
    for (let i = 0; i < n; i++) st.particles.push({ x, y, vx: -10 - Math.random() * 14, vy: -6 - Math.random() * 6, life: 0.7, s: 2, c });
  }

  function confetti(x) {
    const cs = ['#ffd23f', '#4F2683', '#ffffff', '#8f6bd1'];
    for (let i = 0; i < 60; i++) st.particles.push({ x: x + (Math.random() - 0.5) * 20, y: 60, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 40, g: 90, life: 1.6, s: 2, c: cs[i % 4] });
  }

  function render(ts) {
    const now = ts / 1000;
    const dt = st.last ? Math.min(0.05, now - st.last) : 0.016;
    st.last = now;
    st.t += dt;
    if (st.shake > 0) st.shake -= dt;
    step(dt);
    updateCritters(dt);
    const target = cameraTarget();
    st.camX += reducedMotion ? target - st.camX : (target - st.camX) * Math.min(1, dt * 6);
    emits.length = 0;
    const sky = skyAt(st.skyMeters);
    drawSky(sky); drawClouds(sky);
    b.save(); b.translate(0, oy);
    drawHills(sky); drawBackground(sky); drawGround(sky);
    drawBuildings(sky); drawCritters(); drawCar(sky); drawParticles(dt);
    if (sky.night > 0) drawNight(sky);
    b.restore();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(buf, 0, 0, viewW * scale, viewH * scale);
    drawLabels();
  }

  let raf = 0;
  const loop = ts => { render(ts); raf = requestAnimationFrame(loop); };
  resize();
  new ResizeObserver(() => resize()).observe(canvas);
  raf = requestAnimationFrame(loop);

  function animate({ toX, toM, duration, onMeters, signal }) {
    return new Promise(resolve => {
      if (st.anim) finishAnim();
      st.anim = { fromX: st.carX, toX, fromM: st.skyMeters, toM, duration, elapsed: 0, onMeters, resolve };
      if (reducedMotion || signal?.aborted || duration <= 0) return finishAnim();
      sfx?.engineStart?.();
      signal?.addEventListener('abort', finishAnim, { once: true });
    });
  }

  return {
    // Change the car and the Geloina's shell colour (takes effect on the next frame).
    // `l` is the saved look: { car, clam, paints, extras }.
    setLook(l = {}) {
      if (l.car) look.car = dressCar(carById(l.car), extrasFor(l));
      if (l.clam) look.clam = clamSwap(l.clam);
    },
    setMode(mode) { st.mode = mode; },
    // Back to the start screen: car waiting outside the gates in the morning.
    reset() {
      if (st.anim) finishAnim();
      Object.assign(st, { carX: HOME_X, meters: 0, skyMeters: 0, buildings: [], particles: [] });
    },
    // Rebuild the road for a resumed dive.
    restore(results) {
      if (st.anim) finishAnim();
      st.buildings = placeBuildings(results);
      const m = results.reduce((n, r) => n + resultScore(r).meters, 0);
      Object.assign(st, { carX: worldXFor(m), meters: m, skyMeters: m });
    },
    // Start of a dive: drive in through the gates.
    enterGates({ signal } = {}) {
      st.mode = 'play';
      st.buildings = []; st.meters = 0;
      return animate({ toX: START_X, toM: 0, duration: 1600, signal });
    },
    // Drive the tier's distance; the tier's building stands where the car stops.
    // `meters` overrides the tier's distance (a hinted answer drives half as far).
    drive(tierId, { onMeters, signal, meters = null } = {}) {
      const t = tierById(tierId);
      if (!t || t.id === 'miss') {
        sfx?.honk?.();
        st.shake = 0.45;
        puffAt(st.carX - halfCar(), WHEEL_Y - 2, 10);
        onMeters?.(st.meters);
        return new Promise(res => (reducedMotion || signal?.aborted ? res() : setTimeout(res, 650)));
      }
      const dist = meters ?? t.meters;
      const toM = st.meters + dist;
      const toX = worldXFor(toM);
      st.buildings.push({ kind: TIER_BUILDING[t.id], tierId: t.id, x: toX });
      st.meters = toM;
      const duration = Math.max(1200, Math.min(2500, 1200 + dist * 1.3));
      return animate({ toX, toM, duration, onMeters: m => onMeters?.(m), signal }).then(() => {
        if (t.id === 'gelo') { confetti(toX); sfx?.chime?.(); }
      });
    },
    get meters() { return st.meters; },
    destroy() { cancelAnimationFrame(raf); },
  };
}
