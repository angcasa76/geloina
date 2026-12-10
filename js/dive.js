import { buildMatcher, matchAnswer } from './match.js';
import { tierById, MISS, resultScore } from './tiers.js';

export const TIME_LIMIT_MS = 25000;
export const HARD_TIME_LIMIT_MS = 15000;
export const PROMPTS_PER_DIVE = 7;

// One 7-prompt run. State is plain data so it can be saved and resumed.
// Hard mode: 15 seconds per prompt and a single guess (a wrong one is a miss).
export function createDive({ mode, prompts, date = null, now = () => Date.now(), saved = null, hard = false, rng = Math.random }) {
  const state = saved
    ? { wrong: [], ...saved, results: saved.results.map(r => ({ ...r })) }
    : { mode, date, hard: !!hard, promptIds: prompts.map(p => p.id), index: 0, deadline: null, startedAt: null, pending: '', wrong: [], results: [] };
  const LIMIT = state.hard ? HARD_TIME_LIMIT_MS : TIME_LIMIT_MS;
  const byId = new Map(prompts.map(p => [p.id, p]));
  const matchers = new Map();
  const promptAt = i => byId.get(state.promptIds[i]);
  const matcherFor = p => {
    if (!matchers.has(p.id)) matchers.set(p.id, buildMatcher(p));
    return matchers.get(p.id);
  };

  function record(input, m = matchAnswer(matcherFor(promptAt(state.index)), input)) {
    const p = promptAt(state.index);
    const elapsed = state.startedAt == null ? LIMIT : now() - state.startedAt;
    const result = {
      promptId: p.id,
      input: String(input ?? ''),
      accepted: m.accepted,
      answerName: m.answer?.name ?? null,
      tierId: m.tier.id,
      corrected: m.corrected,
      ms: Math.max(0, Math.min(LIMIT, elapsed)),
      wrong: [...state.wrong],
    };
    if (state.hint) result.hint = true;
    state.results.push(result);
    state.index += 1;
    state.deadline = null;
    state.startedAt = null;
    state.pending = '';
    state.wrong = [];
    state.hint = null;
    return withTier(result);
  }

  const withTier = r => ({ ...r, tier: tierById(r.tierId) || MISS });

  return {
    get mode() { return state.mode; },
    get date() { return state.date; },
    get hard() { return !!state.hard; },
    get timeLimit() { return LIMIT; },
    prompts() { return state.promptIds.map(id => byId.get(id)); },
    current() {
      return { index: state.index, prompt: promptAt(state.index), deadline: state.deadline };
    },
    started() { return state.deadline != null; },
    start() {
      if (state.deadline != null || this.done()) return;
      // Get the answer list ready before the clock starts, so a huge list never costs the player time.
      matcherFor(promptAt(state.index));
      state.startedAt = now();
      state.deadline = state.startedAt + LIMIT;
    },
    remainingMs() {
      if (state.deadline == null) return LIMIT;
      return Math.max(0, state.deadline - now());
    },
    setPending(text) { state.pending = String(text ?? ''); },
    pending() { return state.pending; },
    submit(text) { return record(text); },
    // A guess: accepted ends the prompt; a wrong guess is remembered and the prompt stays open.
    attempt(text) {
      const input = String(text ?? '').trim();
      if (!input) return { done: false, empty: true };
      const m = matchAnswer(matcherFor(promptAt(state.index)), input);
      // A spelling fix is only a suggestion: the player confirms it by sending it.
      if (m.accepted && m.fuzzy) return { done: false, input, suggest: m.answer.name };
      if (m.accepted) return { done: true, result: record(input, m) };
      if (!state.wrong.includes(input)) state.wrong.push(input);
      state.pending = '';
      if (state.hard) return { done: true, input, result: record('', { accepted: false, tier: MISS, answer: null, corrected: false }) };
      return { done: false, input };
    },
    wrongs() { return [...state.wrong]; },
    // The first letter of an uncommon (Meelad to Ryan) answer. Costs half this prompt's score.
    hint() {
      if (state.hard || this.done()) return null;
      if (!state.hint) {
        const p = promptAt(state.index);
        const pool = (p.answers || []).filter(a => ['meelad', 'niall', 'ryan'].includes(a.tier) && /^[a-z0-9]/i.test(a.name));
        const pick = pool.length ? pool[Math.floor(rng() * pool.length)] : null;
        if (!pick) return null;
        state.hint = { letter: pick.name[0].toUpperCase(), tierId: pick.tier };
      }
      return { ...state.hint };
    },
    hinted() { return !!state.hint; },
    // Time's up: the typed-but-unsent text still counts if it's an exact answer (not an unconfirmed spelling fix).
    expire() {
      const typed = state.pending.trim();
      const m = matchAnswer(matcherFor(promptAt(state.index)), typed);
      const ok = m.accepted && !m.fuzzy;
      if (!ok && typed && !state.wrong.includes(typed)) state.wrong.push(typed);
      return record(ok ? typed : '', ok ? m : undefined);
    },
    done() { return state.index >= state.promptIds.length; },
    results() { return state.results.map(withTier); },
    totals() {
      const rs = this.results();
      return {
        points: rs.reduce((n, r) => n + resultScore(r).points, 0),
        meters: rs.reduce((n, r) => n + resultScore(r).meters, 0),
        timeMs: rs.reduce((n, r) => n + r.ms, 0),
      };
    },
    toJSON() { return JSON.parse(JSON.stringify(state)); },
  };
}

const fmt = n => n.toLocaleString('en-US');

// Plain-text share, no emojis.
export function shareText(dive) {
  const t = dive.totals();
  const head = dive.mode === 'daily'
    ? `Geloina Daily ${dive.date}: ${fmt(t.meters)} m (${fmt(t.points)} pts)`
    : `Geloina ${dive.mode === 'challenge' ? 'Challenge' : 'Unlimited'}${dive.hard ? ' (Hard)' : ''}: ${fmt(t.meters)} m (${fmt(t.points)} pts)`;
  const lines = dive.results().map((r, i) => `${i + 1}. ${r.tier.label}${r.hint ? ' (hint)' : ''}, ${fmt(resultScore(r).meters)} m`);
  return [head, ...lines].join('\n');
}
