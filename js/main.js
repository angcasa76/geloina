import { $, h, show, fmt, tierVar, whenTag } from './ui/dom.js';
import { whenLabel } from './timeline.js';
import { openSheet, initSheet } from './ui/sheet.js';
import { renderBoard, recordText } from './ui/board.js';
import { TIERS, tierById, resultScore } from './tiers.js';
import { loadBank, torontoDate, pickDaily, createUnlimitedPicker, promptsFor, hydrate, genresOf, filterByGenres } from './bank.js';
import { createDive, shareText } from './dive.js';
import { encodeChallenge, decodeChallenge, compareChallenge } from './challenge.js';
import { makePid, addFriend, removeFriend, friendsBoard } from './friends.js';
import { storage } from './storage.js';
import { createLeaderboard, cleanNickname } from './leaderboard/index.js';
import { createMemoryDriver } from './leaderboard/memory.js';
import { createArtifactDbDriver } from './leaderboard/artifactdb.js';
import { createFirestoreDriver } from './leaderboard/firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { createWorld } from './scene/world.js';
import { dressCar, clamSwap, carById, isHexColor, isUnlocked, EXTRAS, extrasFor, nextCarUnlock, carsUnlockedBetween, DEFAULT_CAR, DEFAULT_CLAM } from './scene/cars.js';
import { renderGarage, carSVG, clamSVG } from './ui/garage.js';
import { drawShareCard } from './ui/sharecard.js';
import { createSfx, hornById } from './audio.js';
import { emptyProgress, recordDive, currentStreak, rebuildStreak, migrateProgress } from './progress.js';
import { ACHIEVEMENTS, achievementById, isRewardUnlocked } from './achievements.js';

const params = new URLSearchParams(location.search);
const app = {
  bank: [],
  lb: createLeaderboard(null),
  dive: null,
  world: null,
  sfx: createSfx(),
  lastTick: null,
  tick: null,
  driveAbort: null,
  revealing: false,
};

/* ---------- boot ---------- */

async function fetchJson(path) {
  const inlined = globalThis.__FILES__?.[path];
  if (inlined) return structuredClone(inlined);
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json();
}

async function loadPrompts() {
  if (params.get('bank') === 'sample') {
    const prompts = await fetchJson('data/genres/sample.json');
    return prompts.map(p => ({ ...p, genre: 'sample', genreName: 'Sample' }));
  }
  return loadBank(fetchJson);
}

async function pickLeaderboard() {
  const want = params.get('lb');
  try {
    if (want === 'memory') return createLeaderboard(createMemoryDriver());
    if (want === 'artifact' || globalThis.__GELOINA_LB__ === 'artifact') return createLeaderboard(await createArtifactDbDriver());
    if (firebaseConfig) return createLeaderboard(await createFirestoreDriver(firebaseConfig));
  } catch (e) {
    console.warn('Leaderboard unavailable:', e);
  }
  return createLeaderboard(null);
}

function legend(list) {
  list.replaceChildren(...TIERS.map(t => h('li', {},
    h('span', { class: 'dot', style: `background: var(--t-${t.id})` }),
    h('span', {}, h('strong', {}, t.label), t.subtitle ? ` (${t.subtitle})` : '', h('span', { class: 'where' }, t.place)),
    h('span', { class: 'pts' }, `${t.points} pts / ${fmt(t.meters)} m`))));
}

const ICONS = {
  soundOn: ['...K....', '..KK.W..', 'KKKK..W.', 'KKKK.W.W', 'KKKK.W.W', 'KKKK..W.', '..KK.W..', '...K....'],
  soundOff: ['...K....', '..KK....', 'KKKK.R.R', 'KKKK..R.', 'KKKK..R.', 'KKKK.R.R', '..KK....', '...K....'],
  flame: ['...O....', '..OO..O.', '..OOO.O.', '.OOYOOO.', '.OYYYOO.', 'OOYYYYOO', 'OOYYYYOO', '.OOOOOO.'],
  medal: ['.RR..RR.', '..RRRR..', '...RR...', '..GGGG..', '.GGWWGG.', '.GWGGWG.', '.GGWWGG.', '..GGGG..'],
  medalLocked: ['.LL..LL.', '..LLLL..', '...LL...', '..LLLL..', '.LLLLLL.', '.LLLLLL.', '.LLLLLL.', '..LLLL..'],
  trophy: ['GGGGGGGG', 'G.GGGG.G', 'G.GGGG.G', '.GGGGGG.', '..GGGG..', '...GG...', '..GGGG..', '.GGGGGG.'],
};
const ICON_PAL = { K: '#ffffff', W: '#ffd23f', R: '#ff5a5a', G: '#ffd23f', O: '#ff7a1a', Y: '#ffd23f', L: '#4a4268' };
function iconSVG(rows) {
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${ICON_PAL[ch]}"/>`;
  }));
  return `<svg viewBox="0 0 8 8" shape-rendering="crispEdges">${rects}</svg>`;
}
function renderSoundButton() {
  const muted = app.sfx.muted;
  const btn = $('#btn-sound');
  btn.innerHTML = iconSVG(muted ? ICONS.soundOff : ICONS.soundOn);
  btn.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  btn.setAttribute('aria-pressed', String(!muted));
}

const reducedMotion = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();

async function boot() {
  app.progress = loadProgress();
  applyLook(loadLook());
  $('#btn-board').innerHTML = iconSVG(ICONS.trophy);
  $('.streak-chip .flame').innerHTML = iconSVG(ICONS.flame);
  renderSoundButton();
  legend($('#howto-legend'));
  app.world = createWorld($('#scene'), { sfx: app.sfx, reducedMotion });
  app.world.setLook(app.look);
  initSheet();
  wire();
  showScreen('home');
  try {
    app.bank = await loadPrompts();
  } catch (e) {
    $('#daily-status').textContent = 'Could not load prompts. Check your connection and reload.';
    console.error(e);
    return;
  }
  refreshHome();
  const incoming = decodeChallenge(location.search);
  if (incoming) showChallengeCard(incoming);
  app.lb = await pickLeaderboard();
  show($('#btn-board'), app.lb.available);
  refreshHome();
}

/* ---------- navigation ---------- */

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) show(s, s.id === id);
  document.body.classList.remove('mode-home', 'mode-play', 'mode-end', 'mode-garage');
  document.body.classList.add(`mode-${id}`);
  const sceneMode = id === 'garage' ? (app.garageFrom === 'home' ? 'home' : 'play') : id === 'home' ? 'home' : 'play';
  app.world?.setMode(sceneMode);
  window.scrollTo(0, 0);
}

/* ---------- customize ---------- */

function loadLook() {
  const saved = storage.get('look', {}) || {};
  const car = carById(saved.car || DEFAULT_CAR);
  return {
    car: isUnlocked(car, app.progress?.meters || 0) ? car.id : DEFAULT_CAR,
    clam: isHexColor(saved.clam) && isRewardUnlocked(app.progress, 'clam', saved.clam) ? saved.clam : DEFAULT_CLAM,
    paints: Object.fromEntries(Object.entries(saved.paints || {}).filter(([, v]) => isHexColor(v))),
    extras: cleanExtras(saved.extras || {}),
    horn: hornById(saved.horn).id,
  };
}

// Keep only known extras the player has unlocked.
function cleanExtras(extras) {
  const out = {};
  for (const [k, opts] of Object.entries(EXTRAS)) {
    const v = extras[k];
    if (v != null && opts.some(o => String(o.value) === String(v)) && isRewardUnlocked(app.progress, 'extra', `${k}:${v}`)) out[k] = v;
  }
  return out;
}

function applyLook(look) {
  app.look = look;
  app.world?.setLook(look);
  app.sfx.setHorn(look.horn);
  $('.brand-clam').innerHTML = clamSVG(look.clam);
  $('.tab-car').innerHTML = carSVG(look.car, look.clam, '', { extras: extrasFor(look) });
}

function openGarage() {
  if (document.body.classList.contains('mode-garage')) return;
  app.garageFrom = document.body.classList.contains('mode-end') ? 'end' : 'home';
  renderBadges();
  renderGarage($('#garage'), { ...app.look }, look => { storage.set('look', look); applyLook(look); }, { progress: app.progress, sfx: app.sfx });
  showScreen('garage');
}

function renderBadges() {
  const got = app.progress.achievements || {};
  $('#badge-count').textContent = `${ACHIEVEMENTS.filter(a => got[a.id]).length}/${ACHIEVEMENTS.length}`;
  $('#badge-list').replaceChildren(...ACHIEVEMENTS.map(a => h('li', { class: `badge${got[a.id] ? ' earned' : ''}` },
    h('span', { class: 'badge-icon', 'aria-hidden': 'true', html: badgeSVG(!!got[a.id]) }),
    h('span', { class: 'badge-text' },
      h('strong', {}, a.name, got[a.id] ? '' : h('span', { class: 'sr-only' }, ' (not earned yet)')),
      h('span', {}, a.desc),
      a.reward ? h('em', {}, `Reward: ${a.reward.label}`) : null))));
}

function closeGarage() {
  if (app.garageFrom === 'end') showScreen('end');
  else { refreshHome(); showScreen('home'); }
}

/* ---------- progress (streak, lifetime distance) ---------- */

function loadProgress() {
  const saved = storage.get('progress', null);
  if (saved?.v >= 2) return migrateProgress(saved);
  // Older saves: count the dives already finished on this device.
  const done = storage.keys('daily:').map(k => [k.slice(6), storage.get(k, null)]).filter(([, v]) => v?.finished && v.dive);
  let p = saved || { ...rebuildStreak(emptyProgress(), done.map(([date]) => date)), meters: done.reduce((n, [, v]) => n + totalsOf(v).meters, 0), dives: done.length };
  const unl = storage.get('unlimited:current', null);
  const past = [...done.map(([, v]) => v.dive), ...(unl?.finished && unl.dive ? [unl.dive] : [])];
  p = migrateProgress(p, past);
  storage.set('progress', p);
  return p;
}

// Count a finished dive once (the end screen can be reopened).
function countDive() {
  const d = app.dive;
  const key = diveKey(d);
  if (!d.done() || storage.get(key, {})?.counted) return null;
  const { progress, events } = recordDive(app.progress, d.toJSON());
  app.progress = progress;
  storage.set('progress', progress);
  saveDive({ counted: true });
  return events;
}

const km = m => (m / 1000).toLocaleString('en-US', { maximumFractionDigits: m < 10000 ? 1 : 0 });

// Short celebrations at the bottom of the screen, one after another, each with an optional button.
function toast(item, ms = 6000) {
  (app.toasts ||= []).push({ ...item, ms });
  if (!app.toastShowing) nextToast();
}

function nextToast() {
  const el = $('#toast');
  const item = app.toasts.shift();
  app.toastShowing = !!item;
  if (!item) return show(el, false);
  const { title, text, pic = '', action = null, ms } = item;
  el.replaceChildren();
  if (pic) el.append(h('span', { class: 'toast-pic', 'aria-hidden': 'true', html: pic }));
  el.append(h('span', { class: 'toast-text' }, h('strong', {}, title), text));
  if (action) el.append(h('button', { class: 'px-btn primary', type: 'button', onclick: () => { clearTimeout(app.toastTimer); app.toasts = []; nextToast(); action.run(); } }, action.label));
  show(el);
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(nextToast, ms);
}

function renderLifetime() {
  const m = app.progress.meters, next = nextCarUnlock(m);
  $('#end-lifetime').textContent = `Lifetime: ${km(m)} km` + (next ? ` | Next car: ${next.name} at ${km(next.unlockAt)} km` : ' | Every car unlocked');
}

function celebrateUnlocks(events) {
  if (!events) return;
  const badges = (events.achievements || []).map(achievementById).filter(Boolean);
  if (badges.length) {
    const rewards = badges.filter(a => a.reward).map(a => a.reward.label);
    const text = badges.length === 1 ? `${badges[0].name}: ${badges[0].desc}.` : `${badges.map(a => a.name).join(', ')}.`;
    toast({ title: badges.length > 1 ? `${badges.length} BADGES EARNED` : 'BADGE EARNED',
      text: text + (rewards.length ? ` Unlocked: ${rewards.join(', ')}.` : ''),
      pic: badgeSVG(true), action: rewards.length ? { label: 'SEE IT', run: openGarage } : null }, 7000);
  }
  const after = app.progress.meters;
  const cars = carsUnlockedBetween(after - events.meters, after);
  if (!cars.length) return;
  const last = cars[cars.length - 1];
  toast({ title: cars.length > 1 ? 'NEW CARS UNLOCKED' : 'NEW CAR UNLOCKED', text: cars.map(c => c.name).join(', '),
    pic: carSVG(last.id, app.look.clam, '', { extras: extrasFor({ ...app.look, car: last.id }) }), action: { label: 'TRY IT', run: openGarage } }, 9000);
}

function badgeSVG(earned) {
  return iconSVG(earned ? ICONS.medal : ICONS.medalLocked);
}

function renderStreak() {
  const n = currentStreak(app.progress, today());
  show($('#streak-chip'), n > 0);
  $('#streak-n').textContent = String(n);
  $('#streak-chip').title = `${n}-day Daily streak (best ${app.progress.bestStreak})`;
}

const dailyKey = date => `daily:${date}`;
const today = () => torontoDate(new Date());

function refreshHome() {
  const d = storage.get(dailyKey(today()), null);
  const streak = currentStreak(app.progress, today());
  $('#daily-status').textContent = d?.finished
    ? `Played today: ${fmt(totalsOf(d).meters)} m`
    : d ? 'Continue today\'s dive'
    : streak ? `Play today to keep your ${streak}-day streak` : '7 prompts, the same for everyone today';
  renderStreak();
  const best = storage.get('best', 0);
  $('#unl-status').textContent = best ? `Your best: ${fmt(best * 10)} m` : 'Endless dives';
  renderCatsButton();
  const hard = !!storage.get('unl:hard', false);
  $('#btn-hard').textContent = `HARD MODE: ${hard ? 'ON' : 'OFF'}`;
  $('#btn-hard').setAttribute('aria-pressed', String(hard));
  if (hard) $('#unl-status').textContent = `Hard: 15 s, one guess${storage.get('best:hard', 0) ? ` | Best ${fmt(storage.get('best:hard', 0) * 10)} m` : ''}`;
}

function totalsOf(saved) {
  return saved.dive.results.reduce((t, r) => {
    const sc = resultScore(r);
    return { meters: t.meters + sc.meters, points: t.points + sc.points };
  }, { meters: 0, points: 0 });
}

/* ---------- starting dives ---------- */

async function startDaily() {
  if (!app.bank.length) return;
  const date = today();
  const saved = storage.get(dailyKey(date), null);
  const savedPrompts = saved?.dive ? promptsFor(app.bank, saved.dive.promptIds) : null;
  if (savedPrompts) {
    if (!(await ready(savedPrompts))) return;
    app.dive = createDive({ mode: 'daily', prompts: savedPrompts, saved: saved.dive });
    app.world.restore(app.dive.toJSON().results);
    if (saved.finished || app.dive.done()) return showEnd({ fromHome: true });
    return enterPlay({ resume: true });
  }
  const prompts = pickDaily(app.bank, date);
  if (!(await ready(prompts))) return;
  app.dive = createDive({ mode: 'daily', date, prompts });
  saveDive();
  enterPlay();
}

// Load answers for the picked prompts (big generated genres load on demand).
async function ready(prompts) {
  try {
    await hydrate(prompts, fetchJson);
    return true;
  } catch (e) {
    console.error(e);
    $('#daily-status').textContent = "Couldn't load prompts. Check your connection and try again.";
    return false;
  }
}

/* ---------- Unlimited categories ---------- */

// Chosen genre ids (empty = everything), limited to genres still in the bank.
function chosenGenres() {
  const have = new Set(app.bank.map(p => p.genre));
  return (storage.get('unl:genres', []) || []).filter(g => have.has(g)).sort();
}

function renderCatsButton() {
  const chosen = chosenGenres();
  const names = genresOf(app.bank).filter(g => chosen.includes(g.id)).map(g => g.name);
  $('#btn-cats').textContent = !chosen.length ? 'CATEGORIES: ALL' : chosen.length === 1 ? `CATEGORY: ${names[0].toUpperCase()}` : `CATEGORIES: ${chosen.length} PICKED`;
  show($('#btn-cats'), app.bank.length > 0);
}

function openCats() {
  const picked = new Set(chosenGenres());
  const genres = genresOf(app.bank);
  const list = $('#cats-list');
  const update = () => {
    for (const b of list.children) b.setAttribute('aria-pressed', String(picked.has(b.dataset.id)));
    $('#cats-all').setAttribute('aria-pressed', String(!picked.size));
    const n = picked.size ? genres.filter(g => picked.has(g.id)).reduce((t, g) => t + g.count, 0) : app.bank.length;
    $('#cats-count').textContent = `${fmt(n)} prompts`;
  };
  list.replaceChildren(...genres.map(g => h('button', {
    class: 'chip', type: 'button', 'data-id': g.id,
    onclick: () => { picked.has(g.id) ? picked.delete(g.id) : picked.add(g.id); update(); },
  }, g.name)));
  $('#cats-all').onclick = () => { picked.clear(); update(); };
  $('#cats-done').onclick = () => {
    storage.set('unl:genres', [...picked].sort());
    show($('#cats'), false);
    refreshHome();
  };
  update();
  show($('#cats'));
}

async function startUnlimited(forceNew = false) {
  if (!app.bank.length) return;
  const genres = chosenGenres();
  const hard = !!storage.get('unl:hard', false);
  const genresKey = genres.join(',') + (hard ? '|hard' : '');
  const saved = forceNew ? null : storage.get('unlimited:current', null);
  const sameCats = (saved?.genresKey || '') === genresKey;
  const resumePrompts = saved && sameCats && !saved.finished && saved.dive ? promptsFor(app.bank, saved.dive.promptIds) : null;
  if (resumePrompts && (await ready(resumePrompts))) {
    app.dive = createDive({ mode: 'unlimited', prompts: resumePrompts, saved: saved.dive });
    app.world.restore(app.dive.toJSON().results);
    return enterPlay({ resume: true });
  }
  const picker = createUnlimitedPicker(filterByGenres(app.bank, genres), storage.get('seen', []));
  const prompts = picker.next(7);
  if (!(await ready(prompts))) return;
  const pool = new Set(filterByGenres(app.bank, genres).map(p => p.id));
  storage.set('seen', [...storage.get('seen', []).filter(id => !pool.has(id)), ...picker.seen()]);
  app.dive = createDive({ mode: 'unlimited', prompts, hard });
  storage.set('unlimited:current', { genresKey });
  saveDive();
  enterPlay();
}

const diveKey = d => (d.mode === 'daily' ? dailyKey(d.date) : d.mode === 'challenge' ? 'challenge:current' : 'unlimited:current');

function saveDive(extra = {}) {
  const d = app.dive;
  const key = diveKey(d);
  const prev = storage.get(key, {});
  storage.set(key, { ...prev, ...extra, dive: d.toJSON(), finished: d.done() });
}

/* ---------- playing ---------- */

async function enterPlay({ resume = false } = {}) {
  showScreen('play');
  $('#mode-label').textContent = app.dive.mode === 'daily' ? 'DAILY' : app.dive.mode === 'challenge' ? 'CHALLENGE' : app.dive.hard ? 'HARD' : 'UNLIMITED';
  $('#mode-label').classList.toggle('hard-chip', !!app.dive.hard);
  $('#run-meters').textContent = `${fmt(runMeters())} m`;
  show($('#prompt-card'), false);
  show($('#reveal'), false);
  if (!resume) {
    app.world.reset();
    await app.world.enterGates();
  }
  nextPrompt();
}

function runMeters() {
  return app.dive.totals().meters;
}

function nextPrompt() {
  stopTick();
  const d = app.dive;
  if (d.done()) return showEnd();
  app.revealing = false;
  app.lastTick = null;
  const { index, prompt } = d.current();
  $('#prompt-count').textContent = `${index + 1}/7`;
  $('#run-meters').textContent = `${fmt(runMeters())} m`;
  $('#prompt-genre').textContent = prompt.genreName || '';
  $('#prompt-text').textContent = prompt.text;
  const when = whenLabel(prompt.when);
  $('#prompt-when').textContent = when;
  show($('#prompt-when'), !!when);
  show($('#reveal'), false);
  show($('#prompt-card'));
  setFeedback('');
  renderWrongs();
  renderHint();
  const input = $('#answer');
  input.value = d.pending();
  input.disabled = false;
  d.start();
  saveDive();
  updateTimer();
  app.tick = setInterval(updateTimer, 100);
  input.focus({ preventScroll: true });
}

function renderHint() {
  const d = app.dive, btn = $('#btn-hint'), out = $('#hint-text');
  show(btn.parentElement, !d.hard);
  const hint = d.hinted() ? d.hint() : null;
  btn.disabled = !!hint;
  out.replaceChildren();
  if (hint) out.append('Try one starting with ', h('b', {}, hint.letter), ` (a ${tierById(hint.tierId).label} answer)`);
}

function useHint() {
  const d = app.dive;
  if (!d || app.revealing || d.hinted()) return;
  const hint = d.hint();
  if (!hint) { $('#hint-text').textContent = 'No hint for this one.'; $('#btn-hint').disabled = true; return; }
  saveDive();
  renderHint();
  $('#answer').focus({ preventScroll: true });
}

function stopTick() {
  if (app.tick) clearInterval(app.tick);
  app.tick = null;
}

function updateTimer() {
  const d = app.dive;
  if (!d || app.revealing) return;
  const ms = d.remainingMs();
  const secs = Math.ceil(ms / 1000);
  $('#timer').textContent = String(secs);
  $('#ring-fg').style.strokeDashoffset = String(119.4 * (1 - ms / d.timeLimit));
  $('.timer-wrap').classList.toggle('low', ms <= 5000);
  if (secs <= 5 && secs > 0 && secs !== app.lastTick) { app.lastTick = secs; app.sfx.tick(secs === 1); }
  if (ms <= 0) finishPrompt();
}

function renderWrongs() {
  const list = $('#wrong-list');
  list.replaceChildren(...(app.dive?.wrongs() || []).map(w => h('li', {}, w)));
}

// A guess from the form. Wrong guesses keep the prompt open until time runs out.
function guess(text) {
  if (app.revealing) return;
  const d = app.dive;
  const prompt = d.current().prompt;
  const a = d.attempt(text);
  if (a.empty) return;
  if (a.done) return revealResult(a.result, prompt);
  const input = $('#answer');
  if (a.suggest) {
    // Autocorrect: put the corrected answer in the box and let the player confirm it.
    input.value = a.suggest;
    d.setPending(a.suggest);
    saveDive();
    input.classList.add('suggesting');
    setFeedback(`Did you mean "${a.suggest}"? Press Go to submit it, or keep typing.`, 'suggest');
    input.focus({ preventScroll: true });
    input.setSelectionRange(a.suggest.length, a.suggest.length);
    app.sfx.blip?.(30);
    return;
  }
  saveDive();
  input.value = '';
  input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
  setFeedback(`"${a.input}" isn't on the list. Keep trying!`);
  renderWrongs();
  app.world.drive('miss');
  input.focus({ preventScroll: true });
}

function setFeedback(text, kind = '') {
  const fb = $('#answer-feedback');
  fb.textContent = text;
  fb.className = `feedback ${kind}`.trim();
  if (kind !== 'suggest') $('#answer').classList.remove('suggesting');
}

function finishPrompt() {
  if (app.revealing) return;
  const d = app.dive;
  revealResult(d.expire(), d.current().prompt);
}

function revealResult(result, prompt) {
  app.revealing = true;
  stopTick();
  saveDive();
  $('#answer').disabled = true;
  showReveal(result, prompt);
}

function showReveal(r, prompt) {
  const t = r.tier;
  const card = $('#reveal');
  card.setAttribute('style', tierVar(t.id));
  card.classList.toggle('gelo', t.id === 'gelo');
  $('#reveal-tier').textContent = t.label;
  $('#reveal-sub').textContent = t.id === 'miss' ? 'No distance this time' : `${t.subtitle ? t.subtitle + ' | ' : ''}${t.place}`;
  const sc = resultScore(r);
  $('#reveal-points').textContent = `${sc.points} pts${r.hint && sc.points ? ' (hint: half)' : ''}`;
  $('#reveal-meters').textContent = `${fmt(sc.meters)} m`;
  let note = '';
  if (r.accepted && r.corrected) note = `Accepted as "${r.answerName}"`;
  else if (r.accepted) note = `"${r.answerName}"`;
  else if (app.dive.hard && r.wrong?.length) note = `One guess only: "${r.wrong[r.wrong.length - 1]}" isn't on the list`;
  else if (r.wrong?.length) note = `Time's up. Tried: ${r.wrong.join(', ')}`;
  else note = "Time's up";
  $('#reveal-note').textContent = note;
  show($('#prompt-card'), false);
  show(card);
  // The next prompt only comes on a click of NEXT DRIVE. Focus goes to the card, not the button,
  // so a held or repeated Enter from the answer box cannot skip ahead.
  $('#btn-next').textContent = app.dive.done() ? 'SEE RESULTS' : 'NEXT DRIVE';
  card.focus({ preventScroll: true });
  app.sfx.blip(t.points);
  app.driveAbort = new AbortController();
  app.world.drive(t.id, {
    meters: sc.meters,
    signal: app.driveAbort.signal,
    onMeters: m => { $('#run-meters').textContent = `${fmt(m)} m`; },
  });
  void prompt;
}

/* ---------- end ---------- */

async function showEnd({ fromHome = false } = {}) {
  stopTick();
  const d = app.dive;
  saveDive();
  showScreen('end');
  const isDaily = d.mode === 'daily';
  const t = d.totals();
  const events = countDive();
  renderStreak();
  const streak = currentStreak(app.progress, today());
  const es = $('#end-streak');
  es.textContent = streak > 1 ? `${streak}-day streak (best ${app.progress.bestStreak})` : streak === 1 ? 'Streak started: come back tomorrow' : '';
  es.classList.toggle('up', !!events?.streakUp);
  show(es, isDaily && streak > 0);
  renderLifetime();
  celebrateUnlocks(events);
  $('#run-meters').textContent = `${fmt(t.meters)} m`;
  show($('#daily-done'), isDaily && fromHome);
  const isChallenge = d.mode === 'challenge';
  $('#end-kicker').textContent = isDaily ? `Daily, ${d.date}` : isChallenge ? `Challenge from ${app.challenge?.name || 'a friend'}` : d.hard ? 'Unlimited dive, Hard mode' : 'Unlimited dive';
  $('#end-total').textContent = `${fmt(t.meters)} m`;
  $('#end-points').textContent = `${fmt(t.points)} pts`;
  show($('#share-text'), false);
  show($('#btn-again'), d.mode === 'unlimited');
  renderVersus();

  const rows = $('#end-rows');
  rows.replaceChildren();
  const prompts = d.prompts();
  d.results().forEach((r, i) => {
    const p = prompts[i];
    const missed = r.tier.id === 'miss';
    const last = r.wrong?.length ? r.wrong[r.wrong.length - 1] : '';
    const answer = !missed ? (r.answerName || r.input) : last ? `"${last}"` : 'No answer';
    rows.append(h('li', {}, h('button', {
      class: `row${missed ? ' missed' : ''}`, type: 'button', style: tierVar(r.tier.id),
      onclick: () => openSheet(p, r), 'aria-label': `Round ${i + 1}: ${p.text}. ${answer}. ${resultScore(r).points} points${r.hint ? ' (used a hint)' : ''}. See every answer.`,
    },
    h('span', { class: 'row-num' }, String(i + 1)),
    h('span', { class: `row-badge${missed ? ' miss' : ''}`, title: r.tier.label }, missed ? '' : r.tier.label[0]),
    h('span', { class: 'row-main' },
      h('span', { class: 'row-prompt' }, p.text, whenTag(p) ? ' ' : null, whenTag(p)),
      h('span', { class: 'row-answer' }, answer)),
    h('span', { class: 'row-pts', title: r.hint ? 'Hint used: half points' : null }, String(resultScore(r).points) + (r.hint ? '*' : '')),
    h('span', { class: 'row-more', 'aria-hidden': 'true' }, '+'))));
  });


  const nick = storage.get('nickname', '');
  $('#nickname').value = nick;
  show($('#post-box'), false);
  show($('#board'), false);
  show($('#unl-box'), d.mode === 'unlimited');
  $('#post-status').textContent = '';

  if (isDaily) {
    const saved = storage.get(dailyKey(d.date), {});
    if (app.lb.available) {
      if (saved.posted) {
        await loadBoard(d.date, saved.posted);
      } else if (nick) {
        await postDaily(nick);
      } else {
        $('#post-label').textContent = 'Nickname for the leaderboard';
        $('#btn-post').textContent = 'Post score';
        show($('#post-box'));
        await loadBoard(d.date, null);
      }
    }
  } else if (d.mode === 'unlimited') {
    await finishUnlimited(nick);
  }
  refreshHome();
}

async function loadBoard(date, me) {
  show($('#board'));
  try {
    renderBoard($('#board-rows'), await app.lb.getDaily(date), me);
  } catch (e) {
    $('#board-rows').replaceChildren(h('li', { class: 'empty' }, "Couldn't load the leaderboard."));
  }
}

async function postDaily(nickname) {
  const d = app.dive;
  const name = cleanNickname(nickname);
  if (!name) {
    show($('#post-box'));
    $('#post-status').textContent = 'Pick a nickname first.';
    return;
  }
  storage.set('nickname', name);
  const t = d.totals();
  const row = { nickname: name, points: t.points };
  $('#post-status').textContent = 'Posting...';
  try {
    await app.lb.submitDaily({ date: d.date, nickname: name, points: t.points, timeMs: t.timeMs, pid: myPid() });
    const key = dailyKey(d.date);
    storage.set(key, { ...storage.get(key, {}), posted: row });
    show($('#post-box'), false);
    await loadBoard(d.date, row);
  } catch (e) {
    console.warn(e);
    show($('#post-box'));
    $('#post-label').textContent = "Couldn't post score";
    $('#btn-post').textContent = 'Retry';
    $('#post-status').textContent = 'Check your connection and try again.';
  }
}

async function finishUnlimited(nick) {
  const d = app.dive;
  const { points } = d.totals();
  storage.set('unlimited:current', { ...storage.get('unlimited:current', {}), dive: d.toJSON(), finished: true });
  const bestKey = d.hard ? 'best:hard' : 'best';
  const best = Math.max(storage.get(bestKey, 0), points);
  storage.set(bestKey, best);
  $('#best').textContent = `Your ${d.hard ? 'Hard mode ' : ''}best: ${fmt(best * 10)} m (${best} pts)`;
  $('#record').textContent = app.lb.available ? 'All-time record: loading...' : '';
  if (!app.lb.available) return;
  try {
    if (nick) {
      const { isRecord } = await app.lb.submitUnlimitedBest({ nickname: nick, points });
      if (isRecord) $('#post-status').textContent = 'New all-time record!';
    } else {
      $('#post-label').textContent = 'Nickname (for the all-time record)';
      $('#btn-post').textContent = 'Save';
      show($('#post-box'));
    }
    $('#record').textContent = recordText(await app.lb.getGlobalBest());
  } catch (e) {
    $('#record').textContent = "Couldn't load the all-time record.";
  }
}

async function onPost() {
  const name = cleanNickname($('#nickname').value);
  if (!name) {
    $('#post-status').textContent = 'Pick a nickname first.';
    return;
  }
  storage.set('nickname', name);
  if (app.dive.mode === 'daily') await postDaily(name);
  else {
    show($('#post-box'), false);
    await finishUnlimited(name);
  }
}

async function onShare() {
  const text = shareText(app.dive);
  const pre = $('#share-text');
  pre.textContent = text;
  show(pre);
  try {
    await navigator.clipboard.writeText(text);
    $('#btn-share').textContent = 'Copied!';
  } catch {
    $('#btn-share').textContent = 'Copy the text below';
  }
  setTimeout(() => { $('#btn-share').textContent = 'Copy result'; }, 2500);
}

/* ---------- share image ---------- */

async function openShareCard() {
  const d = app.dive, t = d.totals();
  try { await document.fonts?.load?.('20px "Press Start 2P"'); } catch { /* fallback font */ }
  const prompts = d.prompts();
  const rounds = d.results().map((r, i) => {
    const last = r.wrong?.length ? r.wrong[r.wrong.length - 1] : '';
    return { prompt: prompts[i]?.text || '', answer: r.tier.id !== 'miss' ? (r.answerName || r.input) : last ? `"${last}" (miss)` : 'No answer', result: r };
  });
  const kicker = d.mode === 'daily' ? `Daily, ${d.date}` : d.mode === 'challenge' ? `Challenge vs ${app.challenge?.name || 'a friend'}` : d.hard ? 'Unlimited, Hard mode' : 'Unlimited';
  const canvas = drawShareCard(document.createElement('canvas'), {
    kicker, meters: t.meters, points: t.points, rounds,
    car: dressCar(carById(app.look.car), extrasFor(app.look)), clam: clamSwap(app.look.clam),
    footer: 'Can you drive farther?',
  });
  const url = canvas.toDataURL('image/png');
  $('#card-img').src = url;
  $('#card-img').dataset.url = url;
  $('#card-status').textContent = '';
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  $('#card-download').onclick = () => saveImage(blob, url);
  const file = blob && typeof File === 'function' ? new File([blob], 'geloina-result.png', { type: 'image/png' }) : null;
  const canShare = !!(file && navigator.canShare?.({ files: [file] }));
  show($('#card-share'), canShare);
  $('#card-share').onclick = () => navigator.share({ files: [file], text: 'Can you drive farther? #Geloina' }).catch(() => {});
  show($('#card-dialog'));
}

// In the Claude-hosted copy files go through the page's downloads capability; elsewhere a plain download link.
async function saveImage(blob, url) {
  const status = $('#card-status');
  const claude = globalThis.claude;
  if (typeof claude?.use === 'function') {
    const downloads = await claude.use('downloads').catch(() => null);
    if (downloads) {
      try {
        await downloads.save({ filename: 'geloina-result.png', data: blob });
        status.textContent = 'Saved.';
      } catch (e) {
        status.textContent = e?.code === 'declined' ? '' : 'Could not save here. Long-press or right-click the image instead.';
      }
      return;
    }
  }
  const a = h('a', { href: url, download: 'geloina-result.png' });
  document.body.append(a); a.click(); a.remove();
}

/* ---------- challenges ---------- */

// A link to this page with the code, when the page lives somewhere shareable.
function challengeLink(code) {
  try {
    const { protocol, hostname, origin, pathname } = location;
    if (!/^https?:$/.test(protocol) || /claudeusercontent|claude\.ai|^$/.test(hostname)) return null;
    return `${origin}${pathname}?c=${code}`;
  } catch { return null; }
}

function challengeMessage(code) {
  const d = app.dive, t = d.totals();
  const who = storage.get('nickname', '') || 'Someone';
  const link = challengeLink(code);
  return [
    `${who} challenged you on Geloina: ${fmt(t.meters)} m on 7 prompts${d.hard ? ' in Hard mode' : ''}. Can you drive farther?`,
    link ? `Play: ${link}` : 'In Geloina, tap CHALLENGE CODE and paste this:',
    link ? `Or paste this code: ${code}` : code,
  ].join('\n');
}

async function onChallenge() {
  const d = app.dive;
  const code = encodeChallenge({ ids: d.toJSON().promptIds, name: storage.get('nickname', '') || 'A friend', results: d.toJSON().results, hard: d.hard });
  const text = challengeMessage(code);
  const pre = $('#share-text');
  pre.textContent = text;
  show(pre);
  const btns = ['#btn-challenge', '#btn-challenge-back'].map($);
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); for (const b of btns) b.textContent = 'Copied! Send it'; }
  } catch {
    for (const b of btns) b.textContent = 'Copy the text below';
  }
  setTimeout(() => { $('#btn-challenge').textContent = 'CHALLENGE A FRIEND'; $('#btn-challenge-back').textContent = 'CHALLENGE THEM BACK'; }, 3000);
}

function showChallengeCard(c) {
  app.pendingChallenge = c;
  const total = c.results.reduce((n, r) => n + resultScore(r).meters, 0);
  $('#challenge-text').textContent = `${c.name} drove ${fmt(total)} m on 7 prompts${c.hard ? ' in Hard mode' : ''}. Play the same prompts and beat it.`;
  show($('#challenge-card'), true);
}

async function startChallenge(c) {
  if (!app.bank.length || !c) return false;
  const prompts = promptsFor(app.bank, c.ids);
  if (!prompts) return 'This challenge uses prompts from a different version of the game.';
  const saved = storage.get('challenge:current', null);
  const resume = saved && !saved.finished && saved.challenge?.code === c.code && saved.dive;
  if (!(await ready(prompts))) return "Couldn't load the prompts. Check your connection.";
  app.challenge = c;
  show($('#challenge-card'), false);
  if (resume) {
    app.dive = createDive({ mode: 'challenge', prompts, saved: saved.dive });
    app.world.restore(app.dive.toJSON().results);
    enterPlay({ resume: true });
    return true;
  }
  app.dive = createDive({ mode: 'challenge', prompts, hard: c.hard });
  storage.set('challenge:current', { challenge: c });
  saveDive();
  enterPlay();
  return true;
}

function renderVersus() {
  const d = app.dive, box = $('#vs-box');
  const c = d.mode === 'challenge' ? (app.challenge || storage.get('challenge:current', {})?.challenge) : null;
  show(box, !!c);
  if (!c) return;
  app.challenge = c;
  const mine = d.toJSON().results;
  const cmp = compareChallenge(mine, c.results);
  $('#vs-title').textContent = cmp.winner === 'me' ? 'YOU WIN!' : cmp.winner === 'them' ? `${c.name.toUpperCase()} WINS` : "IT'S A TIE";
  $('#vs-sub').textContent = `You ${fmt(cmp.me)} m, ${c.name} ${fmt(cmp.them)} m`;
  const prompts = d.prompts();
  $('#vs-rows').replaceChildren(
    h('li', { class: 'vs-head' }, h('span', {}, '#'), h('span', {}, 'PROMPT'), h('span', { class: 'vs-m' }, 'YOU'), h('span', { class: 'vs-m' }, c.name.toUpperCase().slice(0, 8))),
    ...cmp.rounds.map((r, i) => h('li', {},
      h('span', { class: 'vs-n' }, String(i + 1)),
      h('span', { class: 'vs-p' }, prompts[i]?.text || ''),
      h('span', { class: `vs-m${r.winner === 'me' ? ' win' : ''}` }, `${fmt(r.me)} m`),
      h('span', { class: `vs-m${r.winner === 'them' ? ' win' : ''}` }, `${fmt(r.them)} m`))));
}

function openCodeDialog() {
  $('#code-input').value = '';
  $('#code-status').textContent = '';
  show($('#code-dialog'));
  $('#code-input').focus();
}

async function playCode() {
  const c = decodeChallenge($('#code-input').value);
  if (!c) { $('#code-status').textContent = "That isn't a challenge code. Paste the whole code or link."; return; }
  app.sfx.unlock(); app.sfx.start();
  const r = await startChallenge(c);
  if (r === true) show($('#code-dialog'), false);
  else $('#code-status').textContent = r || 'Could not start this challenge.';
}

/* ---------- friends ---------- */

function myPid() {
  let pid = storage.get('pid', null);
  if (!pid) { pid = makePid(); storage.set('pid', pid); }
  return pid;
}

const friends = () => storage.get('friends', []) || [];

function renderFriends() {
  $('#my-code').textContent = myPid();
  $('#friend-list').replaceChildren(...friends().map(f => h('li', {},
    f.name, ' ', h('span', {}, f.pid),
    h('button', { type: 'button', 'aria-label': `Remove ${f.name}`, onclick: () => { storage.set('friends', removeFriend(friends(), f.pid)); renderFriends(); renderBoardModal(); } }, '\u00d7'))));
}

function onAddFriend() {
  const code = $('#friend-code').value, name = $('#friend-name').value;
  const before = friends();
  const after = addFriend(before, code, name, myPid());
  const status = $('#friend-status');
  if (after === before) {
    status.textContent = code.trim().toUpperCase().replace(/[\s-]/g, '') === myPid() ? "That's your own code." : "That isn't a friend code (6 letters and numbers).";
    return;
  }
  storage.set('friends', after);
  status.textContent = `Added ${after[after.length - 1].name}.`;
  $('#friend-code').value = ''; $('#friend-name').value = '';
  renderFriends(); renderBoardModal();
}

function renderBoardModal() {
  const tab = app.boardTab || 'all';
  $('#tab-all').setAttribute('aria-selected', String(tab === 'all'));
  $('#tab-friends').setAttribute('aria-selected', String(tab === 'friends'));
  show($('#friends-panel'), tab === 'friends');
  if (!app.boardRows) return;
  const rows = tab === 'friends' ? friendsBoard(app.boardRows, friends(), myPid()) : app.boardRows.slice(0, 50);
  renderBoard($('#board-modal-rows'), rows, app.boardMe);
  if (tab === 'friends' && !rows.length) {
    $('#board-modal-rows').replaceChildren(h('li', { class: 'empty' }, friends().length ? 'None of your friends has posted today yet.' : 'Add a friend with their code to see them here.'));
  }
}

async function openBoardModal() {
  show($('#board-modal'));
  const date = today();
  app.boardMe = storage.get(dailyKey(date), {})?.posted || null;
  app.boardRows = null;
  renderFriends();
  renderBoardModal();
  $('#board-modal-title').textContent = `Today's leaderboard (${date})`;
  try {
    app.boardRows = await app.lb.getDaily(date, 500);
    renderBoardModal();
    $('#board-modal-record').textContent = recordText(await app.lb.getGlobalBest());
  } catch {
    $('#board-modal-rows').replaceChildren(h('li', { class: 'empty' }, "Couldn't load the leaderboard."));
  }
}

/* ---------- events ---------- */

function wire() {
  $('#btn-home').addEventListener('click', () => {
    stopTick(); app.driveAbort?.abort(); app.world.reset(); refreshHome(); showScreen('home');
  });
  const go = fn => () => { app.sfx.unlock(); app.sfx.start(); fn(); };
  $('#btn-daily').addEventListener('click', go(startDaily));
  $('#btn-unlimited').addEventListener('click', go(() => startUnlimited()));
  $('#btn-again').addEventListener('click', go(() => startUnlimited(true)));
  $('#btn-sound').addEventListener('click', () => { app.sfx.unlock(); app.sfx.setMuted(!app.sfx.muted); renderSoundButton(); });
  $('#scene').addEventListener('click', () => app.driveAbort?.abort());
  $('#btn-board').addEventListener('click', openBoardModal);
  $('#btn-garage').addEventListener('click', openGarage);
  $('#garage-done').addEventListener('click', closeGarage);
  $('#board-close').addEventListener('click', () => show($('#board-modal'), false));
  $('#tab-all').addEventListener('click', () => { app.boardTab = 'all'; renderBoardModal(); });
  $('#tab-friends').addEventListener('click', () => { app.boardTab = 'friends'; renderBoardModal(); });
  $('#add-friend').addEventListener('click', onAddFriend);
  $('#friend-name').addEventListener('keydown', e => { if (e.key === 'Enter') onAddFriend(); });
  $('#copy-code').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(myPid()); $('#copy-code').textContent = 'Copied'; } catch { $('#copy-code').textContent = myPid(); }
    setTimeout(() => { $('#copy-code').textContent = 'Copy'; }, 2000);
  });
  $('#btn-howto').addEventListener('click', () => show($('#howto')));
  $('#btn-cats').addEventListener('click', openCats);
  $('#btn-code').addEventListener('click', openCodeDialog);
  $('#code-close').addEventListener('click', () => show($('#code-dialog'), false));
  $('#code-play').addEventListener('click', playCode);
  $('#btn-challenge').addEventListener('click', onChallenge);
  $('#btn-card').addEventListener('click', openShareCard);
  $('#card-close').addEventListener('click', () => show($('#card-dialog'), false));
  $('#btn-challenge-back').addEventListener('click', onChallenge);
  $('#btn-challenge-play').addEventListener('click', go(() => startChallenge(app.pendingChallenge)));
  $('#btn-challenge-skip').addEventListener('click', () => show($('#challenge-card'), false));
  $('#btn-hard').addEventListener('click', () => { storage.set('unl:hard', !storage.get('unl:hard', false)); refreshHome(); });
  $('#cats-close').addEventListener('click', () => show($('#cats'), false));
  $('#howto-close').addEventListener('click', () => show($('#howto'), false));
  for (const id of ['#howto', '#board-modal', '#cats', '#code-dialog', '#card-dialog']) {
    $(id).addEventListener('click', e => { if (e.target === $(id)) show($(id), false); });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') for (const id of ['#sheet', '#howto', '#board-modal', '#cats', '#code-dialog', '#card-dialog']) show($(id), false);
  });
  $('#answer-form').addEventListener('submit', e => {
    e.preventDefault();
    guess($('#answer').value);
  });
  $('#answer').addEventListener('input', e => {
    if (!app.dive || app.revealing) return;
    app.dive.setPending(e.target.value);
    if (e.target.classList.contains('suggesting')) setFeedback('');
    saveDive();
  });
  $('#btn-hint').addEventListener('click', useHint);
  $('#btn-next').addEventListener('click', () => {
    app.driveAbort?.abort();
    nextPrompt();
  });
  $('#btn-share').addEventListener('click', onShare);
  $('#btn-post').addEventListener('click', onPost);
  $('#nickname').addEventListener('keydown', e => { if (e.key === 'Enter') onPost(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateTimer(); });
}

boot();
