// A 1080x1920 story image of a finished dive: the player's car, total distance and the route.
import { SPRITES } from '../scene/sprites.js';
import { PALETTE } from '../scene/sprites.js';
import { resultScore } from '../tiers.js';

export const CARD_W = 1080, CARD_H = 1920;
const TIER_COLOR = { gelo: '#ffd23f', ryan: '#b48cff', niall: '#3fd0a4', meelad: '#5aa2ff', triston: '#ff6fa8', alex: '#c9c3d6', miss: '#8b8699' };
const PX = '"Press Start 2P", ui-monospace, monospace';
const BODY = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

function pixels(ctx, rows, colors, x, y, s, mask = null) {
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.' || (mask && !mask(c, r))) return;
    ctx.fillStyle = colors[ch] || PALETTE[ch];
    ctx.fillRect(x + c * s, y + r * s, s, s);
  }));
}

function wheel(ctx, cx, cy, s, rim) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(cx + x * s, cy + y * s, w * s, h * s); };
  R(-3, -5, 7, 11, '#1c1c1c'); R(-5, -3, 11, 7, '#1c1c1c'); R(-4, -4, 9, 9, '#1c1c1c');
  R(-2, -2, 5, 5, rim.hub);
  for (let k = 0; k < 5; k++) {
    const a = 0.3 + (k * Math.PI * 2) / 5;
    R(Math.round(Math.cos(a) * 2), Math.round(Math.sin(a) * 2), 1, 1, rim.spoke);
  }
  R(0, 0, 1, 1, rim.spoke);
  if (rim.caliper) R(2, -3, 1, 2, rim.caliper);
}

function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '...').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '...';
}

// `car` is a dressed car (dressCar), `clam` a clamSwap, `rounds` [{ prompt, answer, result }].
export function drawShareCard(canvas, { kicker, meters, points, rounds, car, clam, footer }) {
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // night-to-dusk sky, stars, road
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, '#140b26'); g.addColorStop(0.55, '#2c1858'); g.addColorStop(1, '#4F2683');
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 90; i++) { const s = rnd() < 0.2 ? 6 : 3; ctx.fillRect(Math.floor(rnd() * CARD_W), Math.floor(rnd() * 560), s, s); }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = `88px ${PX}`;
  ctx.fillText('GELOINA', CARD_W / 2, 170);
  ctx.fillStyle = '#b6a9d4';
  ctx.font = `26px ${PX}`;
  ctx.fillText('THE ROAD THROUGH WESTERN', CARD_W / 2, 225);
  ctx.font = `600 40px ${BODY}`;
  ctx.fillStyle = '#f3eefc';
  ctx.fillText(kicker, CARD_W / 2, 300);

  // the car, big, on a strip of road
  const s = Math.floor(Math.min(15, 860 / car.rows[0].length));
  const cw = car.rows[0].length * s, ch = car.rows.length * s;
  const cx = Math.round((CARD_W - cw) / 2), roadY = 640;
  const cy = roadY - ch + s;
  ctx.fillStyle = '#3a3a44'; ctx.fillRect(0, roadY + 4 * s, CARD_W, 7 * s);
  ctx.fillStyle = '#f2f2f2';
  for (let x = 20; x < CARD_W; x += 120) ctx.fillRect(x, roadY + 7 * s, 60, Math.max(4, s / 2));
  if (car.glow) { ctx.globalAlpha = 0.55; ctx.fillStyle = car.glow; ctx.fillRect(cx + 4 * s, roadY + 3 * s, cw - 8 * s, 3 * s); ctx.globalAlpha = 1; }
  pixels(ctx, car.rows, car.colors, cx, cy, s);
  const [kx, ky] = car.clam;
  pixels(ctx, SPRITES.clam, clam, cx + kx * s, cy + ky * s, s, (c, r) => 'Bb'.includes(car.rows[ky + r]?.[kx + c] ?? ''));
  for (const wx of car.wheels) wheel(ctx, cx + wx * s, roadY, s, car.rim);

  // total
  ctx.fillStyle = '#ffd23f';
  ctx.font = `110px ${PX}`;
  ctx.fillText(`${meters.toLocaleString('en-US')} m`, CARD_W / 2, 890);
  ctx.fillStyle = '#b6a9d4';
  ctx.font = `500 40px ${BODY}`;
  ctx.fillText(`${points.toLocaleString('en-US')} pts`, CARD_W / 2, 955);

  // the route
  const top = 1020, rowH = 96, left = 70, right = CARD_W - 70;
  rounds.forEach(({ prompt, answer, result }, i) => {
    const y = top + i * rowH;
    const tier = result.tier?.id || result.tierId || 'miss';
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(left, y, right - left, rowH - 14);
    ctx.fillStyle = TIER_COLOR[tier] || TIER_COLOR.miss;
    ctx.fillRect(left, y, 14, rowH - 14);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b6a9d4';
    ctx.font = `500 26px ${BODY}`;
    ctx.fillText(fitText(ctx, `${i + 1}. ${prompt}`, right - left - 260), left + 34, y + 34);
    ctx.fillStyle = '#f3eefc';
    ctx.font = `700 32px ${BODY}`;
    ctx.fillText(fitText(ctx, answer, right - left - 260), left + 34, y + 70);
    ctx.textAlign = 'right';
    ctx.fillStyle = TIER_COLOR[tier] || TIER_COLOR.miss;
    ctx.font = `18px ${PX}`;
    ctx.fillText(tier === 'miss' ? 'MISS' : (result.tier?.label || tier).toUpperCase().slice(0, 13), right - 22, y + 36);
    ctx.fillStyle = '#f3eefc';
    ctx.font = `700 30px ${BODY}`;
    const sc = resultScore(result);
    ctx.fillText(`${sc.meters.toLocaleString('en-US')} m${result.hint ? '*' : ''}`, right - 22, y + 72);
  });

  // footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3eefc';
  ctx.font = `600 40px ${BODY}`;
  ctx.fillText(footer, CARD_W / 2, 1800);
  return canvas;
}
