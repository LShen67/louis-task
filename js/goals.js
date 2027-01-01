// Louis Task: his goals for the year.
// A goal is a path of small steps. A grown-up ticks a step when it is done, and he is told the next time he opens the
// app. Beside each goal the app counts what he did himself: how often the task that belongs to it was ticked this year.
// He can add a goal of his own, and pick one plan for a day on which he does not feel like it.
//
// state.goals: { year, list: [goal], plan: null | { id } | { id: 'own', text }, lichess: null | { for, games, puzzles, on } }
//   goal: { id, name, icon, by: 'parent' | 'child', taskId: a task's id or null, ladder, on: the day it was added,
//           steps: [{ id, text, order, doneOn: a day or null }] }
//   ladder: a step stands for all the steps before it, as with a rating: "Reach 1000" is also "Reach 950".
// A step that is ticked leaves a note in the ledger ({ type: 'note', sub: 'step' or 'goal', key }): that is how he is
// told, once on each device, like anything else that arrives while he is away.
// Pure: no clock, no storage, no page.

import { LIMITS, appDay, addEntry, cleanText, fail, done, findTask, nextId, isId, seqOf, taskName } from './defaults.js';
import { isDayKey, mondayOf, toDate } from './time.js';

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

export const newGoals = () => ({ year: null, list: [], plan: null, lichess: null });

const path = (texts) => texts.map((text, i) => ({ id: `s${i + 1}`, text, order: i + 1, doneOn: null }));
const grade = (n, before) => path([
  ...before,
  'Pick my three pieces with my teacher', 'First piece: play all the notes', 'Second piece: play all the notes', 'Third piece: play all the notes',
  ...(before.length ? ['All of my scales from memory'] : ['Half of my scales from memory', 'All of my scales from memory', 'All three pieces at full speed', 'Try sight-reading and listening tests']),
  'A practice exam at home', `Pass my Grade ${n} exam`,
]);

/**
 * The three goals the app came with at the start of 2027, each with about ten steps a grown-up can change: the parts of
 * a music exam in the order they are learnt, and a rating in steps of 50. The first step of the violin was already done.
 */
export function readyGoals() {
  const day = `${SEED_YEAR}-01-01`;
  const violin = grade(1, ['Play my first tune', 'Play five tunes from my book', 'Play a scale with a steady bow']);
  violin[0].doneOn = day;
  const ratings = [];
  for (let n = 850; n <= 1300; n += 50) ratings.push(`Reach ${n}`);
  const goal = (id, name, icon, taskId, steps, ladder) => ({ id, name, icon, by: 'parent', taskId, ladder: !!ladder, on: day, steps });
  return [
    goal('g-piano', 'Piano Grade 4', '🎹', 'piano', grade(4, [])),
    goal('g-violin', 'Violin Grade 1', '🎻', 'violin', violin),
    goal('g-chess', 'Chess rating 1300', '♟️', 'chess', path(ratings), true),
  ];
}

/** An app in use when the goals came in gets the three ready-made ones, once. Each device makes exactly the same. */
export function seedGoals(state) {
  const g = state.goals;
  if (g.list.length) return false;
  g.year = SEED_YEAR;
  g.list = readyGoals();
  return true;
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
    if (!(e.sub === 'step' || e.sub === 'goal') || !e.key.startsWith(`goal:${goal.id}:`)) continue;
    if (!keys.has(e.key) && e.sub !== 'goal') continue;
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
export function saveGoal(state, { goalId, patch } = {}) {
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
  const steps = ordered(goal);
  const step = steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (step.doneOn) return fail('already-done', 'That step is ticked already.');
  const at = toDate(now);
  const day = appDay(state, at);
  const those = goal.ladder ? steps.slice(0, steps.indexOf(step) + 1).filter((s) => !s.doneOn) : [step];
  for (const s of those) s.doneOn = day;
  const finished = steps.every((s) => s.doneOn);
  tell(state, goal, step, at, finished);
  const next = steps.find((s) => !s.doneOn) || null;
  return done([], { finished, ticked: those.length, next });
}

/**
 * A tick that was a mistake. On a ladder the steps after it go back too. What he has not been told yet, he is not told;
 * but when a rating was ticked too high and is put right before he saw it, he is told the one that is true.
 */
export function untickStep(state, { goalId, stepId, now } = {}) {
  const goal = goalOf(state, goalId);
  if (!goal) return noGoal();
  const steps = ordered(goal);
  const step = steps.find((s) => s.id === stepId);
  if (!step) return noStep();
  if (!step.doneOn) return fail('not-done', 'That step is not ticked.');
  const those = goal.ladder ? steps.slice(steps.indexOf(step)).filter((s) => s.doneOn) : [step];
  for (const s of those) s.doneOn = null;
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
  const on = state.goals.list.some((g) => g.taskId === taskId && g.steps.some((s) => !s.doneOn));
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

/** Totals from his public Lichess page (chess.js). They only ever grow, unless the name in Settings is another one. */
export function setLichess(state, { names, games, puzzles, now } = {}) {
  const who = (names || []).map((x) => String(x).toLowerCase()).sort().join(',');
  const n = [games, puzzles].map((x) => Math.round(Number(x)));
  if (!who || n.some((x) => !Number.isFinite(x) || x < 0)) return fail('bad-totals', 'Those numbers cannot be read.');
  const was = state.goals.lichess;
  const same = was && was.for === who;
  state.goals.lichess = {
    for: who, games: same ? Math.max(was.games, n[0]) : n[0], puzzles: same ? Math.max(was.puzzles, n[1]) : n[1], on: appDay(state, toDate(now)),
  };
  return done([]);
}

// ---------------------------------------------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------------------------------------------

/**
 * Everything his page, Today and the grown-ups' pages show.
 * -> { year, title, goals, plan, plans, canAdd }
 *   goals: [{ id, name, icon, by, ladder, taskId, taskName, steps: [{ id, text, doneOn, isNext }], total, done, next, finished,
 *             times: null | { year, week }, lichess: null | { games, puzzles } }]
 *   next: the first step that is not done, or null. finished: it has steps and all are done.
 */
export function goalsView(state, now) {
  const g = state.goals;
  const today = appDay(state, toDate(now));
  const year = g.year || Number(today.slice(0, 4));
  const names = ((state.settings.chess && state.settings.chess.names) || []).map((x) => String(x).toLowerCase()).sort().join(',');
  const goals = g.list.map((goal) => {
    const steps = ordered(goal);
    const next = steps.find((s) => !s.doneOn) || null;
    const task = goal.taskId ? findTask(state, goal.taskId) : null;
    const chess = goal.taskId === 'chess' && g.lichess && g.lichess.for === names ? { games: g.lichess.games, puzzles: g.lichess.puzzles } : null;
    return {
      id: goal.id, name: goal.name, icon: goal.icon, by: goal.by, ladder: !!goal.ladder, taskId: task ? goal.taskId : null,
      taskName: task ? taskName(task, state.settings) : null,
      steps: steps.map((s) => ({ id: s.id, text: s.text, doneOn: s.doneOn, isNext: s === next })),
      total: steps.length, done: steps.filter((s) => s.doneOn).length, next: next ? { id: next.id, text: next.text } : null,
      finished: steps.length > 0 && !next,
      times: task ? timesOf(state, goal.taskId, year, today) : null,
      lichess: chess,
    };
  });
  return { year, title: `My ${year} goals`, goals, plan: planText(state), planId: g.plan ? g.plan.id : null, plans: PLANS, canAdd: g.list.length < MAX_GOALS };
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
      steps.push({ id: s.id, text, order: Number.isFinite(Number(s.order)) ? Number(s.order) : 1000 + steps.length, doneOn: isDayKey(s.doneOn) ? s.doneOn : null });
    }
    const goal = {
      id: g.id, name, icon: (typeof g.icon === 'string' && cleanText(g.icon, LIMITS.icon)) || ICON, by: g.by === 'child' ? 'child' : 'parent',
      taskId: typeof g.taskId === 'string' && hasTask(g.taskId) ? g.taskId : null, ladder: g.ladder === true,
      on: isDayKey(g.on) ? g.on : today, steps,
    };
    renumber(goal);
    out.list.push(goal);
  }
  if (dropped) note('A goal or a step that could not be read was left out.');
  if (out.list.length && !out.year) out.year = Number(today.slice(0, 4));

  const p = input.plan;
  if (obj(p) && p.id === 'own' && letters(cleanText(p.text, LIMITS.plan)) >= 8) out.plan = { id: 'own', text: cleanText(p.text, LIMITS.plan) };
  else if (obj(p) && PLANS.some((x) => x.id === p.id)) out.plan = { id: p.id };

  const l = input.lichess;
  const whole = (n) => Number.isInteger(n) && n >= 0 && n <= 1e7;
  if (obj(l) && typeof l.for === 'string' && l.for && whole(l.games) && whole(l.puzzles)) {
    out.lichess = { for: cleanText(l.for, 140), games: l.games, puzzles: l.puzzles, on: isDayKey(l.on) ? l.on : today };
  }
  return { goals: out, ids };
}
