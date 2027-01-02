// Louis Task: his goals for the year.
// A goal is a path of small steps. A grown-up ticks a step when it is done, and he is told the next time he opens the
// app. Beside each goal the app counts what he did himself: how often the task that belongs to it was ticked this year.
// He can add a goal of his own, and pick one plan for a day on which he does not feel like it.
//
// state.goals: { year, list: [goal], plan: null | { id } | { id: 'own', text }, lichess: null | { for, days, on } }
//   goal: { id, name, icon, by: 'parent' | 'child', taskId: a task's id or null, ladder, on: the day it was added,
//           steps: [{ id, text, order, doneOn: a day or null }], count (only for a goal that counts by itself) }
//   ladder: a step stands for all the steps before it, as with a rating: "Reach 1000" is also "Reach 950".
//   count: { puzzles: { to, told, by }, games: { to, told, by } }: the chess goal has no steps. It counts the puzzles he
//     solved and the games he played this year, as his public Lichess page shows them. `to` is the number for the year
//     (about 25 puzzles and 1 game a day to start with: 9,000 and 350), and he is told at the round numbers on the way. `by` is what a
//     grown-up added by hand, or took away: games at a club, puzzles from a book.
//     The swimming goal is the same with one number, count: { times: { to, told, by, week? } }: it counts how often its
//     task is ticked, towards twice a week (100 in the year, always). week: { of: a Monday, n } is what a grown-up
//     added by hand in that week, so that it counts for "this week" too.
//   lichess: what that page said about each day, { day: { g: games, p: puzzles solved } }, for the names in `for`.
// A step that is ticked leaves a note in the ledger ({ type: 'note', sub: 'step' or 'goal', key }): that is how he is
// told, once on each device, like anything else that arrives while he is away.
// Pure: no clock, no storage, no page.

import { LIMITS, appDay, addEntry, cleanText, fail, done, findTask, fmtCoins, nextId, isId, seqOf, taskName } from './defaults.js';
import { addDays, isDayKey, mondayOf, toDate } from './time.js';

export const MAX_GOALS = 6;
export const MAX_STEPS = 16;
const SEED_YEAR = 2027;
const ICON = '🎯';

/** One sentence for a hard day: "If ..., then I ...". He picks one, or writes his own. */
export const PLANS = [
  { id: 'mini', text: "If I don't feel like it, then I do the mini session." },
  { id: 'best', text: "If I don't feel like it, then I start with the bit I like best." },
  { id: 'help', text: 'If it is too hard, then I ask for help with one bit.' },
  { id: 'first', text: 'If I would rather play, then I do it first and play after.' },
];

/**
 * What a goal can count by itself. The number for the year comes from a pace a day, made round: 25 puzzles a day are
 * 9,000 in a year, 30 are 11,000, 35 are 13,000, and a game a day is 350. The first of `aDay` is what the app starts
 * with. Where there are several, he picks his own on his goals page (pickPace), and a grown-up can too. `round`: to the nearest so many. `min` and `max`: the least and the most for a year.
 */
export const COUNTED = [
  { id: 'puzzles', aDay: [25, 30, 35], round: 1000, min: 50, max: 20000, one: 'puzzle', did: 'solved', label: 'Puzzles solved' },
  { id: 'games', aDay: [1], round: 50, min: 10, max: 5000, one: 'game', did: 'played', label: 'Games played' },
  // How often the goal's own task was ticked: twice a week, so 100 in a year of 52 weeks. That number is not a choice.
  { id: 'times', aWeek: [2], fixed: true, round: 10, one: 'time', did: 'done', label: 'Times' },
];
const CHESS = ['puzzles', 'games'];
const WEEKS = 52;
/** What a goal that counts by itself counts: puzzles and games (chess), or the times its task was ticked. */
const kindsOf = (goal) => COUNTED.filter((c) => goal.count && goal.count[c.id]);
/** What the numbers were for a few hours on 1 January 2027, before they came from a pace a day. */
const FIRST_NUMBERS = { puzzles: 1000, games: 200 };
export const daysIn = (year) => ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365);
/** A pace a day, or a week, as a round number for the whole year. */
const yearOf = (c, pace, year) => Math.round((pace * (c.aWeek ? WEEKS : daysIn(year))) / c.round) * c.round;
const paces = (c) => c.aWeek || c.aDay;
const KEPT_DAYS = 400;        // how long a day's numbers from Lichess are kept: longer than a year

/** How often a week he can pick to practise for a goal with steps, and what the ready-made goals start with. */
export const WEEKLY = [4, 5, 6];
const WEEKLY_FIRST = 5;
export const newGoals = () => ({ year: null, list: [], plan: null, lichess: null, month: null });
const newCount = (year, ids = CHESS) => Object.fromEntries(COUNTED.filter((c) => ids.includes(c.id)).map((c) => [c.id, { to: yearOf(c, paces(c)[0], year), told: 0, by: 0 }]));
const SWIM_NAME = 'Swimming: twice a week';
const MOST_BY_HAND = 9999;      // at once; ten times that in all
const CHESS_NAME = 'Chess: puzzles and games';

const path = (texts) => texts.map((text, i) => ({ id: `s${i + 1}`, text, order: i + 1, doneOn: null }));
const grade = (n, before) => path([
  ...before,
  'Pick my three pieces with my teacher', 'First piece: play all the notes', 'Second piece: play all the notes', 'Third piece: play all the notes',
  ...(before.length ? ['All of my scales from memory'] : ['Half of my scales from memory', 'All of my scales from memory', 'All three pieces at full speed', 'Try sight-reading and listening tests']),
  'A practice exam at home', `Pass my Grade ${n} exam`,
]);

/**
 * The three goals the app came with at the start of 2027. Two music grades, each with ten steps a grown-up can change:
 * the parts of the exam in the order they are learnt (the first step of the violin was already done). And chess, which
 * counts by itself: the puzzles he solves and the games he plays.
 */
export function readyGoals() {
  const day = `${SEED_YEAR}-01-01`;
  const violin = grade(1, ['Play my first tune', 'Play five tunes from my book', 'Play a scale with a steady bow']);
  violin[0].doneOn = day;
  const goal = (id, name, icon, taskId, steps) => ({ id, name, icon, by: 'parent', taskId, ladder: false, on: day, steps });
  return [
    { ...goal('g-piano', 'Piano Grade 4', '🎹', 'piano', grade(4, [])), weekly: WEEKLY_FIRST },
    { ...goal('g-violin', 'Violin Grade 1', '🎻', 'violin', violin), weekly: WEEKLY_FIRST },
    { ...goal('g-chess', CHESS_NAME, '♟️', 'chess', []), count: newCount(SEED_YEAR) },
    { ...goal('g-swim', SWIM_NAME, '🏊', 'swim', []), count: newCount(SEED_YEAR, ['times']) },
  ];
}

/**
 * Practising for a goal with steps has a number for the week: how often he ticks its card. He picks 4, 5 or 6 himself;
 * the ready-made piano and violin goals start with 5. An app that has those two without a number gets it, once.
 */
export function practiceNumbers(state) {
  let changed = false;
  for (const goal of state.goals.list) {
    if (!['g-piano', 'g-violin'].includes(goal.id) || goal.count || !goal.taskId || goal.weekly) continue;
    goal.weekly = WEEKLY_FIRST;
    changed = true;
  }
  return changed;
}

const canJoin = (g) => g.list.length > 0 && g.list.length < MAX_GOALS && !g.list.some((x) => x.id === 'g-swim' || x.name === SWIM_NAME);

/**
 * Will swimming join these saved goals when they are put right (seedGoals for an app from before the goals, swimGoal
 * after)? Its card "Go swimming" is switched on only then. `from`: the saved shop.set.
 */
export function swimJoins(input, from) {
  const { goals } = cleanGoals(input, { hasTask: () => true, note: () => {}, today: `${SEED_YEAR}-01-01` });
  return from < 21 && !goals.list.length ? true : canJoin(goals);
}

/**
 * Swimming twice a week joined the ready-made goals a few hours after them: an app that has goals gets it too, once.
 * `hasTask`: is the card "Go swimming" there to be counted?
 */
export function swimGoal(state, hasTask) {
  const g = state.goals;
  if (!canJoin(g)) return false;
  const ready = readyGoals().find((x) => x.id === 'g-swim');
  g.list.push({ ...ready, taskId: hasTask('swim') ? 'swim' : null, count: newCount(g.year || SEED_YEAR, ['times']) });
  return true;
}

/** An app in use when the goals came in gets the three ready-made ones, once. Each device makes exactly the same. */
export function seedGoals(state) {
  const g = state.goals;
  if (g.list.length) return false;
  g.year = SEED_YEAR;
  g.list = readyGoals();
  return true;
}

/**
 * For a few days the ready-made chess goal was a rating in steps of 50 ("Reach 850" ... "Reach 1300"). Where it still is
 * what the app made, it becomes the goal that counts by itself, once. One that a grown-up gave other steps is left alone.
 */
export function chessCounts(state) {
  const goal = state.goals.list.find((g) => g.id === 'g-chess');
  if (!goal || goal.count || !goal.ladder || !goal.steps.length || !goal.steps.every((s) => /^Reach \d+$/.test(s.text))) return false;
  if (state.goals.list.some((g) => g.count && g.count.puzzles)) return false;       // there is only ever one that counts puzzles
  hush(state, goal, goal.steps);
  Object.assign(goal, { name: state.goals.list.some((g) => g !== goal && g.name === CHESS_NAME) ? goal.name : CHESS_NAME, ladder: false, steps: [], count: newCount(state.goals.year || SEED_YEAR) });
  return true;
}

/**
 * The numbers for the year come from a pace a day, made round: 9,000 puzzles and 350 games. Where a goal still has the
 * numbers the app first set (1,000 and 200), they are brought along, once. A number that a grown-up chose is left alone.
 */
export function paceNumbers(state) {
  let changed = false;
  for (const goal of state.goals.list) {
    if (!goal.count) continue;
    const now = newCount(state.goals.year || SEED_YEAR);
    for (const c of kindsOf(goal)) {
      if (goal.count[c.id].to !== FIRST_NUMBERS[c.id]) continue;
      goal.count[c.id].to = now[c.id].to;
      changed = true;
    }
  }
  return changed;
}

// ---------------------------------------------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------------------------------------------

const goalOf = (state, goalId) => state.goals.list.find((x) => x.id === goalId) || null;
const ordered = (goal) => [...goal.steps].sort((a, b) => (a.order - b.order) || (a.id < b.id ? -1 : 1));
const keyOf = (goal, step) => `goal:${goal.id}:${step.id}`;
const letters = (text) => Array.from(text).length;
const noGoal = () => fail('no-goal', 'That goal is not there any more.');
const noStep = () => fail('no-step', 'That step is not there any more.');
const counts = () => fail('counts', 'This goal counts by itself. It has no steps.');
const MOST_A_DAY = 9999;     // more than that in one day cannot be right, and is not kept
const MOST_KEPT = 8;         // Lichess names whose days are kept
const whole = (n) => (Number.isInteger(n) && n > 0 ? Math.min(n, MOST_A_DAY) : 0);
/** The days that count now: those of the names in Settings. Null without a name, or when nothing was counted for them. */
function daysNow(state) {
  const l = state.goals.lichess;
  const who = whoOf(state.settings.chess && state.settings.chess.names);
  const told = !l || !who ? null : l.by ? daysOf(keptGames(l.by, state.goals.removed), who.split(',')) : l.for === who ? l.days : null;
  // What he typed himself for a day is the whole of that day: of his number and the one from Lichess, the bigger counts,
  // so that nothing is counted twice.
  const typed = state.goals.typed;
  if (!typed || !Object.keys(typed).length) return told;
  const out = Object.fromEntries(Object.entries(told || {}).map(([day, n]) => [day, { ...n }]));
  for (const [day, p] of Object.entries(typed)) out[day] = { g: (out[day] || {}).g || 0, p: Math.max((out[day] || {}).p || 0, p) };
  return out;
}

/** How Lichess tells games apart for a day: rapid or classical, and won, lost or drawn. x: nothing more is known. */
const GAME_KEYS = ['rw', 'rl', 'rd', 'cw', 'cl', 'cd'];
const sumOf = (o) => Object.values(o || {}).reduce((sum, n) => sum + n, 0);
const isGameName = (x) => /^[a-z0-9][a-z0-9_-]{1,29}$/.test(x);

/** The larger number of each kind: what Lichess tells about a day only grows. Null when nothing is known. */
export function moreKinds(a, b) {
  const out = {};
  for (const key of GAME_KEYS) {
    const n = Math.max(whole((a || {})[key]), whole((b || {})[key]));
    if (n) out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** The days of every name without the games that a grown-up removed. What Lichess told stays as it is in the saved copy. */
function keptGames(by, removed) {
  if (!removed || !Object.keys(removed).length) return by;
  return Object.fromEntries(Object.entries(by).map(([name, days]) => [name, !removed[name] ? days
    : Object.fromEntries(Object.entries(days).map(([day, n]) => [day, { ...n, g: Math.max(0, n.g - sumOf(removed[name][day])) }]))]));
}

/** One day of one name as a list of games: [{ key, removed }]. */
function gamesOf(n, gone) {
  const rows = [];
  const less = { ...(gone || {}) };
  for (const key of GAME_KEYS) for (let i = 0; i < whole((n.k || {})[key]) && rows.length < n.g; i += 1) rows.push({ key, removed: false });
  while (rows.length < n.g) rows.push({ key: 'x', removed: false });
  for (const row of rows) {
    if (!less[row.key]) continue;
    less[row.key] -= 1;
    row.removed = true;
  }
  // Removed while nothing was known about the games of that day, and now more is known: as many of them stay removed.
  let rest = sumOf(less);
  for (const row of rows.slice().reverse()) {
    if (!rest) break;
    if (row.removed) continue;
    row.removed = true;
    rest -= 1;
  }
  return rows;
}

export const GAMES_DAYS = 14;

/**
 * For a grown-up: the games that Lichess told of the last two weeks, for the names in Settings, the newest day first.
 * -> [{ day, name, games: [{ key, removed }], left: how many of them count }]
 */
export function recentGames(state, now) {
  const l = state.goals.lichess;
  const who = whoOf(state.settings.chess && state.settings.chess.names);
  if (!l || !l.by || !who) return [];
  const from = addDays(appDay(state, toDate(now)), 1 - GAMES_DAYS);
  const out = [];
  for (const name of who.split(',')) {
    for (const [day, n] of Object.entries(l.by[name] || {})) {
      if (day < from || !n.g) continue;
      const games = gamesOf(n, ((state.goals.removed || {})[name] || {})[day]);
      out.push({ day, name, games, left: games.filter((x) => !x.removed).length });
    }
  }
  return out.sort((a, b) => (a.day === b.day ? (a.name < b.name ? -1 : 1) : a.day < b.day ? 1 : -1));
}

/**
 * A grown-up takes one game of a day out (or, with `back`, puts it back). It is kept beside what Lichess told, not taken
 * out of it: so the next look at Lichess, which tells that game again, does not bring it back.
 * key: what the game was, as in recentGames(). -> { left: the games of that day that still count, for all his names }
 */
export function removeGame(state, { name, day, key, back, now } = {}) {
  const found = recentGames(state, now).find((x) => x.name === name && x.day === day);
  if (!found || !found.games.some((x) => x.key === key && x.removed === !!back)) return fail('no-game', 'That game is not in the list any more.');
  const all = state.goals.removed || {};
  const gone = { ...((all[name] || {})[day] || {}) };
  if (!back) gone[key] = (gone[key] || 0) + 1;
  else {
    const from = gone[key] ? key : gone.x ? 'x' : Object.keys(gone)[0];
    gone[from] -= 1;
    if (!gone[from]) delete gone[from];
  }
  const days = { ...(all[name] || {}), [day]: gone };
  const oldest = addDays(appDay(state, toDate(now)), -KEPT_DAYS);
  for (const d of Object.keys(days)) if (d < oldest || !Object.keys(days[d]).length) delete days[d];
  const next = { ...all, [name]: days };
  if (!Object.keys(days).length) delete next[name];
  if (Object.keys(next).length) state.goals.removed = next;
  else delete state.goals.removed;
  tellCounts(state, toDate(now));
  return done([], { left: recentGames(state, now).filter((x) => x.day === day).reduce((sum, x) => sum + x.left, 0) });
}

export const MOST_TYPED = 500;      // puzzles he can type for one day

/**
 * He types how many puzzles he solved today: the whole number for the day. Typing again changes it, 0 takes it away.
 * Where Lichess counts the same day, the bigger of the two numbers counts. -> { today: the number that counts now }
 */
export function typePuzzles(state, { n, now } = {}) {
  if (!state.goals.list.some((x) => x.count && x.count.puzzles)) return fail('no-count', 'There is no goal that counts puzzles.');
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > MOST_TYPED) return fail('bad-number', `Type a whole number from 0 to ${MOST_TYPED}.`);
  const at = toDate(now);
  const today = appDay(state, at);
  const typed = { ...(state.goals.typed || {}) };
  if (n) typed[today] = n;
  else delete typed[today];
  const oldest = addDays(today, -KEPT_DAYS);
  for (const day of Object.keys(typed)) if (day < oldest) delete typed[day];
  if (Object.keys(typed).length) state.goals.typed = typed;
  else delete state.goals.typed;
  tellCounts(state, at);
  return done([], { today: countedBetween(state, today, today).puzzles });
}
/** 1 -> '1 game', 1200 -> '1,200 games'. */
const many = (n, one) => `${fmtCoins(n)} ${one}${n === 1 ? '' : 's'}`;
/** The Lichess names as one word, whatever their order and their capital letters. */
export const whoOf = (names) => (Array.isArray(names) ? names : []).map((x) => String(x).toLowerCase()).sort().join(',');

function renumber(goal) {
  ordered(goal).forEach((s, i) => { s.order = i + 1; });
}

/**
 * What he was going to be told about these steps is not told any more, nor that the goal is finished.
 * -> was any of it still waiting to be shown on this device?
 */
function hush(state, goal, steps) {
  const keys = new Set(steps.map((s) => keyOf(goal, s)));
  const shown = Number(state.meta.deliveredSeq) || 0;
  const late = new Set(state.meta.late || []);
  let untold = false;
  for (const e of state.ledger) {
    if (e.type !== 'note' || e.hidden || !e.key) continue;
    if (!['step', 'goal', 'count'].includes(e.sub) || !e.key.startsWith(`goal:${goal.id}:`)) continue;
    if (!keys.has(e.key) && e.sub === 'step') continue;
    e.hidden = true;
    if (seqOf(e.id) > shown || late.has(e.id)) untold = true;
  }
  return untold;
}

/** The note that tells him a step is done. */
function tell(state, goal, step, at, finished) {
  addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'note', sub: finished ? 'goal' : 'step', key: keyOf(goal, step), name: goal.name, reason: step.text,
    amount: 0, by: 'parent', away: true,
  });
}

/** The goal a note in the ledger is about (for its picture), or null. */
export function goalOfKey(state, key) {
  const m = /^goal:([^:]+):/.exec(String(key || ''));
  return m ? goalOf(state, m[1]) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------------------------------------------

/**
 * One more goal. by: 'child' is his own: it has no steps and no task yet, a grown-up adds those.
 * -> { ok, goal }
 */
export function addGoal(state, { name, icon, by, taskId, now } = {}) {
  const g = state.goals;
  if (g.list.length >= MAX_GOALS) return fail('too-many', `${MAX_GOALS} goals are plenty for one year.`);
  const text = cleanText(name, LIMITS.goalName);
  if (letters(text) < 2) return fail('bad-name', 'Give the goal a name.');
  if (g.list.some((x) => x.name.toLowerCase() === text.toLowerCase())) return fail('same-name', 'There is a goal with that name already.');
  const day = appDay(state, toDate(now));
  if (!g.year) g.year = Number(day.slice(0, 4));
  const own = by === 'child';
  const goal = {
    id: nextId(state, 'G', 4), name: text, icon: cleanText(icon, LIMITS.icon) || ICON, by: own ? 'child' : 'parent',
    taskId: !own && findTask(state, taskId) ? taskId : null, ladder: false, on: day, steps: [],
  };
  g.list.push(goal);
  return done([], { goal });
}

/** A grown-up changes its name, its picture, or the task that is counted beside it. */
export function saveGoal(state, { goalId, patch, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const p = patch || {};
  if (p.name !== undefined) {
    const text = cleanText(p.name, LIMITS.goalName);
    if (letters(text) < 2) return fail('bad-name', 'Give the goal a name.');
    if (state.goals.list.some((x) => x !== goal && x.name.toLowerCase() === text.toLowerCase())) return fail('same-name', 'There is a goal with that name already.');
    goal.name = text;
  }
  if (p.icon !== undefined) goal.icon = cleanText(p.icon, LIMITS.icon) || ICON;
  if (p.taskId !== undefined) goal.taskId = findTask(state, p.taskId) ? p.taskId : null;
  if (p.weekly !== undefined) {
    if (p.weekly !== null && (goal.count || !WEEKLY.includes(p.weekly))) return fail('bad-number', `Pick ${WEEKLY.join(', ')} times a week, or no number.`);
    if (p.weekly) goal.weekly = p.weekly;
    else delete goal.weekly;
  }
  if (p.count !== undefined) {
    if (!goal.count) return fail('no-count', 'This goal has steps. It does not count by itself.');
    const to = {};
    if (kindsOf(goal).some((c) => c.fixed)) return fail('bad-number', 'This goal is twice a week. Its number cannot be changed.');
    for (const c of kindsOf(goal)) {
      const n = Number(p.count && p.count[c.id]);
      if (typeof (p.count && p.count[c.id]) !== 'number' || !Number.isInteger(n) || n < c.min || n > c.max) return fail('bad-number', `Pick a whole number of ${c.one}s for the year, from ${fmtCoins(c.min)} to ${fmtCoins(c.max)}.`);
      to[c.id] = n;
    }
    for (const c of kindsOf(goal)) goal.count[c.id].to = to[c.id];
    tellCounts(state, toDate(now));
  }
  return done([], { goal });
}

/**
 * A goal that counts by itself, when it has been taken off and is wanted again. what: 'chess' (puzzles and games), or
 * 'swim' (how often the card "Go swimming" is ticked). There is only ever one of each.
 */
export function addCountGoal(state, { what = 'chess', now } = {}) {
  const g = state.goals;
  const swim = what === 'swim';
  if (g.list.some((x) => x.count && (swim ? x.count.times : x.count.puzzles))) return fail('there', 'That goal is there already.');
  if (g.list.length >= MAX_GOALS) return fail('too-many', `${MAX_GOALS} goals are plenty for one year.`);
  const day = appDay(state, toDate(now));
  if (!g.year) g.year = Number(day.slice(0, 4));
  const [fixed, first, second, icon, task] = swim ? ['g-swim', SWIM_NAME, 'Swimming: how often I go', '🏊', 'swim'] : ['g-chess', CHESS_NAME, 'Chess: what I do', '♟️', 'chess'];
  const goal = {
    id: g.list.some((x) => x.id === fixed) ? nextId(state, 'G', 4) : fixed, name: g.list.some((x) => x.name === first) ? second : first, icon, by: 'parent',
    taskId: findTask(state, task) ? task : null, ladder: false, on: day, steps: [], count: newCount(g.year, swim ? ['times'] : CHESS),
  };
  g.list.push(goal);
  tellCounts(state, toDate(now), goal.id);
  return done([], { goal });
}

/** A grown-up takes a goal off. He can take off only a goal of his own that has no steps yet (a slip of the finger). */
export function removeGoal(state, { goalId, by } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (by === 'child' && (goal.by !== 'child' || goal.steps.length)) return fail('not-yours', 'Ask a grown-up to take this one off.');
  hush(state, goal, goal.steps);
  state.goals.list = state.goals.list.filter((x) => x !== goal);
  return done([]);
}

// ---------------------------------------------------------------------------------------------------------------
// Steps: a grown-up's work
// ---------------------------------------------------------------------------------------------------------------

function stepText(text) {
  const clean = cleanText(text, LIMITS.goalStep);
  return letters(clean) < 2 ? null : clean;
}

export function addStep(state, { goalId, text } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  if (goal.steps.length >= MAX_STEPS) return fail('too-many', `${MAX_STEPS} steps are the most for one goal.`);
  const clean = stepText(text);
  if (!clean) return fail('bad-step', 'Say what the step is.');
  const step = { id: nextId(state, 'S', 4), text: clean, order: goal.steps.length + 1, doneOn: null };
  goal.steps.push(step);
  renumber(goal);
  hush(state, goal, []);                   // a goal that was finished has a step to go again
  return done([], { step });
}

export function saveStep(state, { goalId, stepId, text } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const step = goal.steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  const clean = stepText(text);
  if (!clean) return fail('bad-step', 'Say what the step is.');
  step.text = clean;
  return done([], { step });
}

export function removeStep(state, { goalId, stepId } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const step = goal.steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  hush(state, goal, [step]);
  goal.steps = goal.steps.filter((s) => s !== step);
  renumber(goal);
  return done([]);
}

/** One place earlier on the path. */
export function moveStepUp(state, { goalId, stepId } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const steps = ordered(goal);
  const i = steps.findIndex((s) => s.id === stepId);
  if (i < 0) return noStep();
  if (i === 0) return fail('first', 'That is the first step already.');
  [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
  steps.forEach((s, n) => { s.order = n + 1; });
  return done([]);
}

/** Done. On a ladder the steps before it are done too. He is told next time he opens the app. */
export function tickStep(state, { goalId, stepId, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const steps = ordered(goal);
  const step = steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (step.doneOn) return fail('already-done', 'That step is ticked already.');
  const at = toDate(now);
  const day = appDay(state, at);
  const those = goal.ladder ? steps.slice(0, steps.indexOf(step) + 1).filter((s) => !s.doneOn) : [step];
  for (const s of those) {
    s.doneOn = day;
    delete s.askedOn;
  }
  const finished = steps.every((s) => s.doneOn);
  tell(state, goal, step, at, finished);
  const next = steps.find((s) => !s.doneOn) || null;
  return done([], { finished, ticked: those.length, next });
}

/**
 * A few words from a grown-up about a step that is done: "You worked hard on the slow part." He reads them with the
 * news of the step, and under the step on his page. Empty words take them away again.
 */
export function noteStep(state, { goalId, stepId, text } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const step = goal.steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (!step.doneOn) return fail('not-done', 'That step is not ticked.');
  const words = cleanText(text, LIMITS.goalNote);
  if (words) step.note = words;
  else delete step.note;
  return done([], { note: words });
}

/** The words of a grown-up that go with a note about a step, or ''. */
export function noteOfKey(state, key) {
  const m = /^goal:([^:]+):([^:]+)$/.exec(String(key || ''));
  const goal = m ? goalOf(state, m[1]) : null;
  const step = goal ? goal.steps.find((s) => s.id === m[2]) : null;
  return (step && step.doneOn && step.note) || '';
}

/**
 * He says that he has done his next step. Nothing is ticked: a grown-up sees it on Home and says yes, or not yet.
 * Only the step that is next, and only once.
 */
export function claimStep(state, { goalId, stepId, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const step = ordered(goal).find((s) => !s.doneOn);
  if (!step || step.id !== stepId) return fail('not-next', 'That is not your next step.');
  if (step.askedOn) return fail('asked', 'A grown-up will look at it.');
  step.askedOn = appDay(state, toDate(now));
  return done([], { step });
}

/** "Not yet": the step is his next step again, and nothing is said about it. */
export function unclaimStep(state, { goalId, stepId } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const step = goal.steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (!step.askedOn) return fail('not-asked', 'He has not said that this one is done.');
  delete step.askedOn;
  return done([], { step });
}

/**
 * A tick that was a mistake. On a ladder the steps after it go back too. What he has not been told yet, he is not told;
 * but when a rating was ticked too high and is put right before he saw it, he is told the one that is true.
 */
export function untickStep(state, { goalId, stepId, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count) return counts();
  const steps = ordered(goal);
  const step = steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (!step.doneOn) return fail('not-done', 'That step is not ticked.');
  const those = goal.ladder ? steps.slice(steps.indexOf(step)).filter((s) => s.doneOn) : [step];
  for (const s of those) {
    s.doneOn = null;
    delete s.note;
  }
  const untold = hush(state, goal, those);
  const reached = goal.ladder ? steps.filter((s) => s.doneOn).pop() : null;
  if (untold && reached && !state.ledger.some((e) => e.type === 'note' && !e.hidden && e.key === keyOf(goal, reached))) tell(state, goal, reached, toDate(now), false);
  return done([], { unticked: those.length });
}

// ---------------------------------------------------------------------------------------------------------------
// His plan for a hard day
// ---------------------------------------------------------------------------------------------------------------

export function setPlan(state, { id, text } = {}) {
  if (id === 'own') {
    const clean = cleanText(text, LIMITS.plan);
    if (letters(clean) < 8) return fail('bad-plan', 'Write a few more words.');
    state.goals.plan = { id: 'own', text: clean };
  } else if (PLANS.some((p) => p.id === id)) state.goals.plan = { id };
  else return fail('bad-plan', 'Pick a plan.');
  return done([]);
}

/** His sentence, or null when he has not picked one. */
export function planText(state) {
  const p = state.goals.plan;
  if (!p) return null;
  if (p.id === 'own') return p.text;
  const found = PLANS.find((x) => x.id === p.id);
  return found ? found.text : null;
}

/** His plan, when this task belongs to a goal he is still working on: the moment the plan was made for. */
export function planFor(state, taskId) {
  const on = state.goals.list.some((g) => g.taskId === taskId && (g.count || g.steps.some((s) => !s.doneOn)));
  return on ? planText(state) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// What he did himself
// ---------------------------------------------------------------------------------------------------------------

/** How often a task was ticked in a year, and in the week of `today`. Days that were folded away are in the archive. */
export function timesOf(state, taskId, year, today) {
  const monday = mondayOf(today);
  const [from, to] = [`${year}-01-01`, `${year}-12-31`];
  const folded = state.archive && state.archive.ticks && state.archive.ticks[year];
  let inYear = (folded && folded[taskId]) || 0;
  let week = 0;
  for (const [day, d] of Object.entries(state.days)) {
    const n = ((d.ticks || {})[taskId] || []).length;
    if (!n) continue;
    if (day >= from && day <= to) inYear += n;
    if (day >= monday && day <= today) week += n;
  }
  return { year: inYear, week };
}
const ticksIn = (state, taskId, year) => (taskId ? timesOf(state, taskId, year, `${year}-01-01`).year : 0);

/** What the days Lichess has told about add up to in a year: { puzzles, games }, or null when nothing is known for his names. */
export function countedIn(state, year) {
  const days = daysNow(state);
  if (!days) return null;
  const out = { puzzles: 0, games: 0 };
  for (const [day, n] of Object.entries(days)) {
    if (day.slice(0, 4) !== String(year)) continue;
    out.puzzles += n.p;
    out.games += n.g;
  }
  return out;
}

/** The puzzles and games of the days from..to (day keys), as Lichess told them for the names in Settings. */
export function countedBetween(state, from, to) {
  const days = daysNow(state);
  const out = { puzzles: 0, games: 0 };
  if (!days) return out;
  for (const [day, n] of Object.entries(days)) {
    if (day < from || day > to) continue;
    out.puzzles += n.p;
    out.games += n.g;
  }
  return out;
}

/** How far apart the round numbers on the way are: about a tenth of the number for the year, and never an odd number. */
const ROUND = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
export const stepOf = (to) => ROUND.filter((n) => n <= to / 10).pop() || 1;

/** The round numbers on the way, and the number itself: 1,000 -> 100, 200, ... 1,000; 9,125 -> 500, 1,000, ... 9,000, 9,125. */
function marks(to) {
  const step = stepOf(to);
  const out = [];
  for (let n = step; n < to; n += step) out.push(n);
  out.push(to);
  return out;
}

/** For each thing a goal counts: what Lichess showed (auto), what a grown-up added by hand (by), and both together (have). */
function haveOf(state, goal, year) {
  const auto = countedIn(state, year);
  return Object.fromEntries(kindsOf(goal).map((c) => {
    const a = c.id === 'times' ? ticksIn(state, goal.taskId, year) : auto ? auto[c.id] : 0;
    const by = goal.count[c.id].by || 0;
    return [c.id, { auto: a, by, have: Math.max(0, a + by) }];
  }));
}

/**
 * A grown-up adds what Lichess cannot know (games at a club, puzzles from a book), or takes some away with a minus number.
 * -> { ok, have: what is counted now }
 */
export function adjustCount(state, { goalId, what, by, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const c = kindsOf(goal).find((x) => x.id === what);
  if (!goal.count || !c) return fail('no-count', 'This goal does not count that.');
  if (typeof by !== 'number' || !Number.isInteger(by) || !by || Math.abs(by) > MOST_BY_HAND) return fail('bad-number', `Type how many: a whole number from 1 to ${fmtCoins(MOST_BY_HAND)}.`);
  const had = haveOf(state, goal, state.goals.year)[what];
  if (had.auto + had.by + by < 0) return fail('too-few', `${many(had.have, c.one)} ${had.have === 1 ? 'is' : 'are'} counted. You cannot take away more than that.`);
  if (Math.abs(had.by + by) > MOST_BY_HAND * 10) return fail('bad-number', 'That is more than can be added by hand.');
  goal.count[what].by = had.by + by;
  {
    // What is added by hand counts for this week too. Taking away only takes back what was added in this week:
    // a tick made by mistake is undone where it was made.
    const monday = mondayOf(appDay(state, toDate(now)));
    const w = goal.count[what].week;
    const n = Math.max(0, (w && w.of === monday ? w.n : 0) + by);
    if (n) goal.count[what].week = { of: monday, n };
    else delete goal.count[what].week;
  }
  tellCounts(state, toDate(now));
  return done([], { have: haveOf(state, goal, state.goals.year)[what].have });
}

/** He picks how often a week he practises for a goal with steps: 4, 5 or 6 times. Its card is what is counted. */
export function pickWeekly(state, { goalId, times } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  if (goal.count || !goal.taskId || !findTask(state, goal.taskId)) return fail('no-choice', 'There is nothing to pick here.');
  if (!WEEKLY.includes(times)) return fail('bad-number', `Pick one of these: ${WEEKLY.join(', ')}.`);
  goal.weekly = times;
  return done([], { weekly: times });
}

/**
 * He picks his own pace, where a number offers some: 25, 30 or 35 puzzles a day. It becomes the number for the year.
 * -> { to }
 */
export function pickPace(state, { goalId, what, pace, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const c = kindsOf(goal).find((x) => x.id === what);
  if (!c || c.fixed || paces(c).length < 2) return fail('no-choice', 'There is nothing to pick here.');
  if (!paces(c).includes(pace)) return fail('bad-number', `Pick one of these: ${paces(c).join(', ')}.`);
  goal.count[what].to = yearOf(c, pace, state.goals.year || SEED_YEAR);
  tellCounts(state, toDate(now));
  return done([], { to: goal.count[what].to });
}

/**
 * Tells him, once, when a count has passed a round number on its way: "500 puzzles solved". Of several passed at once only
 * the highest is told. `quietFor`: the id of a goal that was just added, for which what was reached before is not news.
 */
function tellCounts(state, at, quietFor) {
  const g = state.goals;
  let told = 0;
  for (const goal of g.list) {
    if (!goal.count) continue;
    const have = haveOf(state, goal, g.year);
    const quiet = goal.id === quietFor;
    // What his own tick counts he sees at once, on the card he ticked: only what arrives from elsewhere is news.
    for (const c of kindsOf(goal).filter((x) => x.id !== 'times')) {
      const m = goal.count[c.id];
      const reached = marks(m.to).filter((n) => n <= have[c.id].have).pop() || 0;
      if (reached > m.told && !quiet) {
        addEntry(state, {
          at: at.toISOString(), day: appDay(state, at), type: 'note', sub: 'count', key: `goal:${goal.id}:${c.id}:${reached}`, name: goal.name,
          reason: `${many(reached, c.one)} ${c.did}${reached >= m.to ? '. That is your whole number' : ''}`, amount: 0, by: 'app', away: true,
        });
        told += 1;
      }
      if (reached > m.told || m.told > m.to) m.told = reached;
    }
  }
  return told;
}

/** The days of these Lichess names together: { day: { g, p } }. */
export function daysOf(by, names) {
  const out = {};
  for (const name of names) {
    for (const [day, n] of Object.entries((by || {})[name] || {})) {
      const had = out[day] || { g: 0, p: 0 };
      out[day] = { g: had.g + n.g, p: had.p + n.p };
    }
  }
  return out;
}

/**
 * What is kept for each Lichess name. A copy that was saved before the names were kept apart belongs to its name; of
 * several names it goes to the first one, without its last days, which Lichess tells again for each name.
 */
function byOf(l, today) {
  if (!l) return {};
  if (l.by) return Object.fromEntries(Object.entries(l.by).map(([name, days]) => [name, { ...days }]));
  const names = String(l.for || '').split(',').filter(Boolean);
  if (!names.length) return {};
  const recent = addDays(today, -8);
  return { [names[0]]: Object.fromEntries(Object.entries(l.days || {}).filter(([day]) => names.length === 1 || day < recent)) };
}

/** What would be saved when Lichess has told these days: { for, days, on, by }. */
function nextLichess(state, names, byDay, byName, today) {
  const asked = whoOf(names).split(',').filter(Boolean);
  const per = byName && typeof byName === 'object' ? byName : { [asked[0]]: byDay };
  const by = byOf(state.goals.lichess, today);
  for (const [name, days] of Object.entries(per)) {
    const key = String(name).toLowerCase();
    if (!asked.includes(key) || !days || typeof days !== 'object') continue;
    const mine = by[key] || (by[key] = {});
    for (const [day, n] of Object.entries(days)) {
      if (!isDayKey(day) || !n) continue;
      const had = mine[day] || { g: 0, p: 0 };
      const k = moreKinds(had.k, n.kinds);
      const now2 = { g: Math.max(had.g, whole(n.games)), p: Math.max(had.p, whole(n.solved)), ...(k ? { k } : {}) };
      if (now2.g || now2.p) mine[day] = now2;
    }
  }
  const oldest = addDays(today, -KEPT_DAYS);
  for (const name of Object.keys(by)) {
    for (const day of Object.keys(by[name])) if (day < oldest) delete by[name][day];
    if (!Object.keys(by[name]).length) delete by[name];
  }
  // The names in Settings are the ones that count. A name that was taken out keeps its days: it may come back.
  const who = (whoOf(state.settings.chess && state.settings.chess.names) || asked.join(',')).split(',');
  const kept = [...who, ...Object.keys(by).filter((name) => !who.includes(name)).sort()].filter((name) => by[name]).slice(0, MOST_KEPT);
  const out = Object.fromEntries(kept.map((name) => [name, by[name]]));
  return { for: who.join(','), days: daysOf(out, who), on: today, by: out };
}

const sameCount = (a, b) => JSON.stringify([a.for, a.days, a.by]) === JSON.stringify([b.for, b.days, b.by]);

/** Would these days from Lichess change anything that is saved? (So that nothing is saved when they would not.) */
export function countsChange(state, names, byDay, byName) {
  if (!whoOf(names) || (!byDay && !byName)) return false;
  const l = state.goals.lichess;
  if (!l || !l.by) return true;
  return !sameCount(l, nextLichess(state, names, byDay, byName, l.on));
}

/**
 * What his public Lichess page says he did on each of the last days (chess.js): for each name { day: { games, solved } }
 * in `byName`, or for one name in `byDay`. The numbers of a day only ever grow, so asking twice, or on two devices,
 * counts nothing twice. Each name keeps its own days: with another name in Settings nothing is lost, and the names that
 * are in Settings are the ones that count. -> { ok, changed, told }
 */
export function countLichess(state, { names, byDay, byName, now } = {}) {
  const who = whoOf(names);
  const given = byName && typeof byName === 'object' ? byName : byDay;
  if (!who || !given || typeof given !== 'object') return fail('bad-count', 'Those numbers cannot be read.');
  const at = toDate(now);
  const next = nextLichess(state, names, byDay, byName, appDay(state, at));
  const was = state.goals.lichess;
  if (was && was.by && sameCount(was, next)) return done([], { changed: false, told: 0 });
  state.goals.lichess = next;
  return done([], { changed: true, told: tellCounts(state, at) });
}

// ---------------------------------------------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------------------------------------------

/**
 * Everything his page, Today and the grown-ups' pages show.
 * -> { year, title, goals, plan, plans, canAdd }
 *   goals: [{ id, name, icon, by, ladder, taskId, taskName, steps: [{ id, text, doneOn, isNext }], total, done, next, finished,
 *             times: null | { year, week }, meters, named }]
 *   next: the first step that is not done, or null. finished: it has steps and all are done.
 *   (and beside the goals: week: [{ goalId, id, icon, label, one, have, to, done }], every number for this week at a glance,
 *   and weekDone: all of them are reached)
 *   meters: null, or for a goal that counts by itself [{ id, label, one, did, have, auto, by, to, next, done, step, pace, picks, week }]
 *     (have = auto, from Lichess or from his ticks, + by, added by hand; next: the next round number on the way, `step` apart;
 *     pace: about how many a day or a week `to` comes to, { n, per }, or null; picks: the paces a grown-up can take with one tap;
 *     week: { have: this week, to }; day: for a pace a day, { have: today, to }; choice: he can pick his own pace from `picks`; fixed: nobody can);
 *     then the goal's `next` is what comes next in words (`done`: this week is full), `lichess` says whether the numbers
 *     come from there, and `named` whether a Lichess name is filled in.
 */
export function goalsView(state, now) {
  const g = state.goals;
  const today = appDay(state, toDate(now));
  const year = g.year || Number(today.slice(0, 4));
  const named = whoOf(state.settings.chess && state.settings.chess.names) !== '';
  const goals = g.list.map((goal) => {
    const steps = ordered(goal);
    const step = steps.find((s) => !s.doneOn) || null;
    const task = goal.taskId ? findTask(state, goal.taskId) : null;
    // A goal that counts by itself has two meters in place of steps.
    const have = goal.count ? haveOf(state, goal, year) : null;
    const days = daysIn(year);
    const times = task ? timesOf(state, goal.taskId, year, today) : null;
    const monday = mondayOf(today);
    const inWeek = countedBetween(state, monday, today);
    const inDay = countedBetween(state, today, today);
    const lately = countedBetween(state, addDays(today, -6), today);
    const meters = goal.count ? kindsOf(goal).map((c) => {
      const n = have[c.id].have;
      const m = goal.count[c.id];
      const to = m.to;
      const per = c.aWeek ? 'week' : 'day';
      // A pace that was picked is named as it was picked: 35 a day, though 13,000 in 365 days comes nearer to 36.
      const picked = paces(c).find((a) => yearOf(c, a, year) === to);
      const pace = picked || Math.round(to / (c.aWeek ? WEEKS : days)) || null;
      return {
        // What his own card counts is named after the card: "Go swimming".
        id: c.id, label: c.id === 'times' && task ? taskName(task, state.settings) : c.label, one: c.one, did: c.did,
        have: n, auto: have[c.id].auto, by: have[c.id].by, to, next: marks(to).find((x) => x > n) || null, done: n >= to,
        step: stepOf(to), fixed: !!c.fixed, choice: !c.fixed && paces(c).length > 1, pace: pace ? { n: pace, per } : null, picks: [...paces(c)].sort((x, y) => x - y).map((a) => ({ n: a, per, to: yearOf(c, a, year) })),
        // A pace a week has its own nearer number: this week (his ticks, and what was added by hand), towards that pace.
        week: pace ? { have: (c.aWeek ? (times ? times.week : 0) : inWeek[c.id]) + (m.week && m.week.of === monday ? m.week.n : 0), to: c.aWeek ? pace : pace * 7 } : null,
        // For a grown-up: about how many a day in the last seven days, as Lichess told them.
        lately: c.aWeek ? null : Math.round(lately[c.id] / 7),
        // Today towards his pace a day (what Lichess told and what he typed; what a grown-up adds by hand has no day).
        day: !c.aWeek && pace ? { have: inDay[c.id], to: pace } : null,
      };
    }) : null;
    const open = meters ? meters.filter((m) => !m.done) : [];
    // The near number is the week: what is left of it, in words. A week that is full says so, all week. With the card
    // of a goal that counts ticks switched off there is nothing he could tick, so nothing is asked of him.
    const weekly = open.filter((m) => m.week);
    const left = weekly.filter((m) => m.week.have < m.week.to);
    const ticked = weekly.some((m) => m.id === 'times');
    const next = !meters ? (step ? { id: step.id, text: step.text } : null)
      : weekly.length && !left.length ? { id: null, text: ticked ? `${many(weekly[0].week.to, 'time')} this week: done!` : 'This week: done!', done: true }
        : weekly.length ? (ticked && !(task && task.active) ? null
          : { id: null, text: `${left.map((m) => (m.week.have > 0 ? many(m.week.to - m.week.have, `more ${m.one}`) : many(m.week.to, m.one))).join(' and ')} this week` })
          : open.length ? { id: null, text: open.map((m) => many(m.next, m.one)).join(' and ') } : null;
    return {
      id: goal.id, name: goal.name, icon: goal.icon, by: goal.by, ladder: !!goal.ladder, taskId: task ? goal.taskId : null,
      taskName: task ? taskName(task, state.settings) : null, taskOn: !!(task && task.active),
      steps: steps.map((s) => ({ id: s.id, text: s.text, doneOn: s.doneOn, isNext: s === step, note: (s.doneOn && s.note) || null, asked: !s.doneOn && !!s.askedOn })),
      asked: step && step.askedOn ? { id: step.id, text: step.text } : null,
      total: steps.length, done: steps.filter((s) => s.doneOn).length, next,
      finished: meters ? !open.length : steps.length > 0 && !step,
      times,
      // Practice for a goal with steps: this week towards his own number, while its card is there and switched on.
      practice: !meters && task && task.active && goal.weekly ? { have: times.week, to: goal.weekly } : null,
      weeklyPicks: !meters && task && task.active ? WEEKLY : null, weekly: !meters && goal.weekly ? goal.weekly : null,
      // What he typed himself for today (puzzles), for the sheet in which he types it again.
      typedToday: meters && goal.count.puzzles ? (g.typed || {})[today] || 0 : null, typed: !!(meters && goal.count.puzzles && g.typed),
      meters, named: meters ? named : null, lichess: meters ? meters.some((m) => CHESS.includes(m.id)) : false,
    };
  });
  // His week at a glance: every number for the week, of the goals that are not finished, in the order of his goals.
  // A card that is switched off asks nothing of him, so its week is only shown once something is counted.
  const week = goals.filter((x) => !x.finished).flatMap((x) => (x.meters
    ? x.meters.filter((m) => m.week && !m.done && (m.id !== 'times' || x.taskOn || m.week.have > 0)).map((m) => ({ goalId: x.id, id: m.id, icon: x.icon, label: m.label, one: m.one, have: m.week.have, to: m.week.to }))
    : x.practice ? [{ goalId: x.id, id: 'practice', icon: x.icon, label: x.taskName, one: 'time', have: x.practice.have, to: x.practice.to }] : []))
    .map((w) => ({ ...w, done: w.have >= w.to }));
  return {
    year, title: `My ${year} goals`, goals, plan: planText(state), planId: g.plan ? g.plan.id : null, plans: PLANS, canAdd: g.list.length < MAX_GOALS,
    week, weekDone: week.length > 0 && week.every((w) => w.done),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// A cheer when a number of the week is full
// ---------------------------------------------------------------------------------------------------------------

/**
 * The numbers of this week that are full now and were not cheered on this device yet: [{ key, goalId, id, label }].
 * Each device cheers once for each: it is kept with the device, not shared.
 */
export function weekCheers(state, now) {
  const monday = mondayOf(appDay(state, toDate(now)));
  const had = state.meta.weekCheer && state.meta.weekCheer.of === monday ? state.meta.weekCheer.keys : [];
  return goalsView(state, now).week.filter((w) => w.done).map((w) => ({ key: `${w.goalId}:${w.id}`, goalId: w.goalId, id: w.id, label: w.label }))
    .filter((w) => !had.includes(w.key));
}

/** These were cheered. */
export function cheered(state, { keys, now } = {}) {
  const monday = mondayOf(appDay(state, toDate(now)));
  const had = state.meta.weekCheer && state.meta.weekCheer.of === monday ? state.meta.weekCheer.keys : [];
  state.meta.weekCheer = { of: monday, keys: [...new Set([...had, ...(Array.isArray(keys) ? keys : []).filter((k) => typeof k === 'string')])].slice(-24) };
  return done([]);
}

// ---------------------------------------------------------------------------------------------------------------
// A goal talk: every three months a grown-up and he look at his goals together
// ---------------------------------------------------------------------------------------------------------------

const TALK_FIRST = 14;     // days after his goals arrived: by then there are numbers to look at
const TALK_EVERY = 91;
const TALK_LATER = 7;
const ticksBetween = (state, taskId, from, to) => Object.entries(state.days).reduce((n, [day, d]) => n + (day >= from && day <= to ? ((d.ticks || {})[taskId] || []).length : 0), 0);

/** The day the next goal talk is due: the one that was set, or two weeks after his first goal arrived. Null without goals. */
function talkDue(state) {
  const g = state.goals;
  if (!g.list.length) return null;
  return g.talk || addDays(g.list.map((x) => x.on).sort()[0], TALK_FIRST);
}

/**
 * For a grown-up's Home, when a goal talk is due: what he really did in the last two weeks beside what each goal asks
 * for, and three questions to ask him. -> { lines: [{ id, icon, name, text }], questions: [text] } or null.
 */
export function talkView(state, now) {
  const today = appDay(state, toDate(now));
  const due = talkDue(state);
  if (!due || today < due) return null;
  const from = addDays(today, -13);
  const lines = goalsView(state, now).goals.filter((g) => !g.finished).map((g) => {
    const parts = [];
    if (g.meters) {
      for (const m of g.meters) {
        const n = m.id === 'times' && g.taskId ? ticksBetween(state, g.taskId, from, today) : 0;
        if (m.id === 'times') parts.push(`${n ? `${many(n, 'time')} in the last two weeks` : 'Not ticked in the last two weeks'}. The plan is ${m.week ? m.week.to : 2} a week.`);
        else if (g.named) parts.push(`${m.lately ? `About ${many(m.lately, m.one)} a day lately` : `Hardly any ${m.one}s lately`}.${m.pace ? ` His number asks for ${fmtCoins(m.pace.n)}.` : ''}`);
        else parts.push(m.have ? `${many(m.have, m.one)} so far, added by hand.` : `No ${m.one}s counted yet.`);
      }
    } else {
      parts.push(g.total ? `${fmtCoins(g.done)} of ${many(g.total, 'step')} done.` : 'No steps yet.');
      const n = g.taskId ? ticksBetween(state, g.taskId, from, today) : 0;
      if (g.taskId) parts.push(`"${g.taskName}" ${n ? many(n, 'time') : 'was not ticked'} in the last two weeks.${g.weekly ? ` His number is ${g.weekly} a week.` : ''}`);
    }
    return { id: g.id, icon: g.icon, name: g.name, text: parts.join(' ') };
  });
  if (!lines.length) return null;
  return { lines, questions: ['What was fun?', 'What was hard?', 'Do you want to change a number, or a goal?'] };
}

/** The talk is done (the next one in three months), or put off for a week. */
export function talked(state, { later, now } = {}) {
  if (!state.goals.list.length) return noGoal();
  state.goals.talk = addDays(appDay(state, toDate(now)), later ? TALK_LATER : TALK_EVERY);
  return done([], { next: state.goals.talk });
}

// ---------------------------------------------------------------------------------------------------------------
// A look back at the month that is over
// ---------------------------------------------------------------------------------------------------------------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthBefore = (day) => (day.slice(5, 7) === '01' ? `${Number(day.slice(0, 4)) - 1}-12` : `${day.slice(0, 4)}-${String(Number(day.slice(5, 7)) - 1).padStart(2, '0')}`);

/**
 * What he did for his goals in the month before this one, in one sentence: only what there was, nothing about what
 * there was not, and no comparing. -> { key: 'YYYY-MM', name: 'January', text } or null when there is nothing to say.
 */
export function monthView(state, now) {
  return monthOf(state, monthBefore(appDay(state, toDate(now))));
}

/** The sentence that goes with a note about a month (its key ends in the month, 'YYYY-MM'), or ''. It is made when it is read: a note holds few words. */
export function monthOfKey(state, key) {
  const m = /^goal:month:(\d{4}-\d{2})$/.exec(String(key || ''));
  const view = m ? monthOf(state, m[1]) : null;
  return view ? view.text : '';
}

/**
 * The puzzles and games of a month for its look-back: what Lichess told, or what a grown-up typed for that month
 * (for a month that the app could not count whole, like the one before it began).
 */
function monthCounted(state, key) {
  const told = countedBetween(state, `${key}-01`, `${key}-31`);
  const typed = (state.goals.hand || {})[key] || {};
  return { puzzles: Number.isInteger(typed.puzzles) ? typed.puzzles : told.puzzles, games: Number.isInteger(typed.games) ? typed.games : told.games };
}

/**
 * For a grown-up: the month that his look-back is about, with its numbers and whether they were typed.
 * -> { key, name, puzzles, games, typed } or null without a goal that counts puzzles.
 */
export function monthNumbers(state, now) {
  if (!state.goals.list.some((x) => x.count && x.count.puzzles)) return null;
  const key = monthBefore(appDay(state, toDate(now)));
  return { key, name: MONTHS[Number(key.slice(5, 7)) - 1], ...monthCounted(state, key), typed: !!(state.goals.hand || {})[key] };
}

/**
 * A grown-up types what he did in the month of his look-back: "920 puzzles in December". It changes that sentence
 * only, never the count of the year. Both numbers empty (null) takes the typing away again.
 */
export function setMonth(state, { month, puzzles, games, now } = {}) {
  const view = monthNumbers(state, now);
  if (!view) return fail('no-count', 'There is no goal that counts puzzles.');
  if (month !== view.key) return fail('bad-month', 'Only the month that has just ended can be changed.');
  const ok = (n) => n === null || n === undefined || (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MOST_BY_HAND * 10);
  if (!ok(puzzles) || !ok(games)) return fail('bad-number', `Type whole numbers from 0 to ${fmtCoins(MOST_BY_HAND * 10)}.`);
  const typed = { ...(Number.isInteger(puzzles) ? { puzzles } : {}), ...(Number.isInteger(games) ? { games } : {}) };
  const hand = { ...(state.goals.hand || {}) };
  if (Object.keys(typed).length) hand[month] = typed;
  else delete hand[month];
  if (Object.keys(hand).length) state.goals.hand = hand;
  else delete state.goals.hand;
  return done([], { month: monthNumbers(state, now) });
}

function monthOf(state, key) {
  const g = state.goals;
  if (!g.list.length) return null;
  const inMonth = (day) => typeof day === 'string' && day.slice(0, 7) === key;
  const counted = monthCounted(state, key);
  const parts = [];
  if (g.list.some((x) => x.count && x.count.puzzles)) {
    if (counted.puzzles > 0) parts.push(`${many(counted.puzzles, 'puzzle')} solved`);
    if (counted.games > 0) parts.push(`${many(counted.games, 'game')} played`);
  }
  for (const goal of g.list.filter((x) => x.count && x.count.times && x.taskId)) {
    const task = findTask(state, goal.taskId);
    const n = Object.entries(state.days).reduce((sum, [day, d]) => sum + (inMonth(day) ? ((d.ticks || {})[goal.taskId] || []).length : 0), 0);
    if (task && n > 0) parts.push(`${taskName(task, state.settings)} ${n === 1 ? 'once' : n === 2 ? 'twice' : `${fmtCoins(n)} times`}`);
  }
  const steps = g.list.reduce((sum, goal) => sum + goal.steps.filter((s) => inMonth(s.doneOn)).length, 0);
  if (steps > 0) parts.push(`${many(steps, 'step')} done`);
  if (!parts.length) return null;
  const name = MONTHS[Number(key.slice(5, 7)) - 1];
  const words = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return { key, name, text: `In ${name}: ${words}.` };
}

/**
 * Once a month, the first time the app is open in a new month, he is told what he did in the month before.
 * The month in which his goals arrived is not looked back at from its own first day. -> was anything changed?
 */
export function monthNote(state, now) {
  const g = state.goals;
  if (!g.list.length) return false;
  const at = toDate(now);
  const key = monthBefore(appDay(state, at));
  if (g.month === key) return false;
  const first = !g.month;
  g.month = key;
  const view = first ? null : monthView(state, at);
  if (view) {
    addEntry(state, { at: at.toISOString(), day: appDay(state, at), type: 'note', sub: 'month', key: `goal:month:${key}`, name: 'My goals', reason: view.name, amount: 0, by: 'app', away: true });
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Saved data that cannot be trusted
// ---------------------------------------------------------------------------------------------------------------

/**
 * Puts the saved goals right, in place of whatever was there. `hasTask(id)`, `note(text)`, `today`: from rules.sanitize().
 * -> { goals, ids: the ids that came from the counter }
 */
export function cleanGoals(input, { hasTask, note, today }) {
  const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const out = newGoals();
  const ids = [];
  if (input === undefined) return { goals: out, ids };
  if (!obj(input)) {
    note('The goals were not valid and were cleared.');
    return { goals: out, ids };
  }
  const year = Number(input.year);
  out.year = Number.isInteger(year) && year >= 2020 && year <= 2200 ? year : null;

  const seen = new Set();
  let dropped = false;
  for (const g of Array.isArray(input.list) ? input.list : []) {
    const idOk = obj(g) && typeof g.id === 'string' && (/^g-[a-z]{2,12}$/.test(g.id) || isId('G', g.id)) && !seen.has(g.id);
    const name = idOk ? cleanText(g.name, LIMITS.goalName) : '';
    if (!name || out.list.length >= MAX_GOALS) {
      dropped = true;
      continue;
    }
    seen.add(g.id);
    if (isId('G', g.id)) ids.push(g.id);
    const stepIds = new Set();
    const steps = [];
    for (const s of Array.isArray(g.steps) ? g.steps : []) {
      const ok = obj(s) && typeof s.id === 'string' && (/^s\d{1,2}$/.test(s.id) || isId('S', s.id)) && !stepIds.has(s.id);
      const text = ok ? cleanText(s.text, LIMITS.goalStep) : '';
      if (!text || steps.length >= MAX_STEPS) {
        dropped = true;
        continue;
      }
      stepIds.add(s.id);
      if (isId('S', s.id)) ids.push(s.id);
      const doneOn = isDayKey(s.doneOn) ? s.doneOn : null;
      const words = doneOn ? cleanText(s.note, LIMITS.goalNote) : '';
      steps.push({
        id: s.id, text, order: Number.isFinite(Number(s.order)) ? Number(s.order) : 1000 + steps.length, doneOn,
        ...(words ? { note: words } : {}), ...(!doneOn && isDayKey(s.askedOn) ? { askedOn: s.askedOn } : {}),
      });
    }
    const goal = {
      id: g.id, name, icon: (typeof g.icon === 'string' && cleanText(g.icon, LIMITS.icon)) || ICON, by: g.by === 'child' ? 'child' : 'parent',
      taskId: typeof g.taskId === 'string' && hasTask(g.taskId) ? g.taskId : null, ladder: g.ladder === true,
      on: isDayKey(g.on) ? g.on : today, steps,
    };
    // It counts by itself, and has no steps: the times its task was ticked, or (one goal only) puzzles and games.
    if (!obj(g.count) && WEEKLY.includes(g.weekly)) goal.weekly = g.weekly;
    const kinds = !obj(g.count) ? [] : obj(g.count.times) ? ['times'] : out.list.some((x) => x.count && x.count.puzzles) ? [] : CHESS;
    if (kinds.length) {
      goal.steps = [];
      goal.ladder = false;
      goal.count = {};
      for (const c of COUNTED.filter((x) => kinds.includes(x.id))) {
        const m = obj(g.count[c.id]) ? g.count[c.id] : {};
        const to = !c.fixed && Number.isInteger(m.to) && m.to >= c.min && m.to <= c.max ? m.to : yearOf(c, paces(c)[0], SEED_YEAR);
        goal.count[c.id] = { to, told: Number.isInteger(m.told) && m.told >= 0 && m.told <= to ? m.told : 0, by: Number.isInteger(m.by) && Math.abs(m.by) <= MOST_BY_HAND * 10 ? m.by : 0 };
        const w = obj(m.week) ? m.week : null;
        if (w && isDayKey(w.of) && mondayOf(w.of) === w.of && Number.isInteger(w.n) && w.n > 0 && w.n <= MOST_BY_HAND * 10) goal.count[c.id].week = { of: w.of, n: w.n };
      }
    }
    renumber(goal);
    out.list.push(goal);
  }
  if (dropped) note('A goal or a step that could not be read was left out.');
  if (out.list.length && !out.year) out.year = Number(today.slice(0, 4));
  if (isDayKey(input.talk)) out.talk = input.talk;
  // The puzzles he typed himself, day by day.
  if (obj(input.typed)) {
    const typed = {};
    for (const [day, n] of Object.entries(input.typed)) if (isDayKey(day) && Number.isInteger(n) && n > 0 && n <= MOST_TYPED) typed[day] = n;
    if (Object.keys(typed).length) out.typed = typed;
  }
  // What a grown-up typed for a month: the last few months only.
  if (obj(input.hand)) {
    const hand = {};
    for (const key of Object.keys(input.hand).filter((k) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k)).sort().slice(-6)) {
      const m = obj(input.hand[key]) ? input.hand[key] : {};
      const fine = (n) => Number.isInteger(n) && n >= 0 && n <= MOST_BY_HAND * 10;
      const typed = { ...(fine(m.puzzles) ? { puzzles: m.puzzles } : {}), ...(fine(m.games) ? { games: m.games } : {}) };
      if (Object.keys(typed).length) hand[key] = typed;
    }
    if (Object.keys(hand).length) out.hand = hand;
  }
  if (typeof input.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) out.month = input.month;

  const p = input.plan;
  if (obj(p) && p.id === 'own' && letters(cleanText(p.text, LIMITS.plan)) >= 8) out.plan = { id: 'own', text: cleanText(p.text, LIMITS.plan) };
  else if (obj(p) && PLANS.some((x) => x.id === p.id)) out.plan = { id: p.id };

  // The games that a grown-up took out, for each name and day.
  if (obj(input.removed)) {
    const removed = {};
    for (const name of Object.keys(input.removed).filter(isGameName).slice(0, MOST_KEPT)) {
      const days = {};
      for (const [day, gone] of Object.entries(obj(input.removed[name]) ? input.removed[name] : {})) {
        const fine = {};
        for (const key of [...GAME_KEYS, 'x']) if (obj(gone) && whole(gone[key])) fine[key] = whole(gone[key]);
        if (isDayKey(day) && Object.keys(fine).length) days[day] = fine;
      }
      if (Object.keys(days).length) removed[name] = days;
    }
    if (Object.keys(removed).length) out.removed = removed;
  }
  // What Lichess said about each day. (For one day in January 2027 the app kept two totals here: those are let go.)
  const l = input.lichess;
  if (obj(l) && typeof l.for === 'string' && l.for && obj(l.days)) {
    const clean = (from) => {
      const days = {};
      for (const [day, n] of Object.entries(from)) {
        const [games, solved] = obj(n) ? [n.g, n.p].map((x) => (Number.isInteger(x) && x > 0 && x <= MOST_A_DAY ? x : 0)) : [0, 0];
        const k = games && obj(n.k) ? moreKinds(n.k) : null;
        if (isDayKey(day) && (games || solved)) days[day] = { g: games, p: solved, ...(k ? { k } : {}) };
      }
      return days;
    };
    const who = cleanText(l.for, 140);
    out.lichess = { for: who, days: clean(l.days), on: isDayKey(l.on) ? l.on : today };
    // Each name keeps its own days; together, the names that count make up `days`.
    if (obj(l.by)) {
      const by = {};
      for (const name of Object.keys(l.by).filter(isGameName).slice(0, MOST_KEPT)) {
        const days = obj(l.by[name]) ? clean(l.by[name]) : {};
        if (Object.keys(days).length) by[name] = days;
      }
      out.lichess.by = by;
      out.lichess.days = daysOf(by, who.split(','));
    }
  }
  return { goals: out, ids };
}
