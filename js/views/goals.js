// Louis Task: My goals for the year.
// Each goal is a path of steps: what is done, the next one, and what comes later. A grown-up ticks the steps; here he
// looks, adds a goal of his own, and picks his plan for a hard day. Everything comes from goals.goalsView().

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { goalsView, addGoal, removeGoal, setPlan, pickPace, pickWeekly, claimStep, monthView, weekCheers, cheered, typePuzzles, MOST_TYPED } from '../goals.js';
import { EMOJI, LIMITS } from '../defaults.js';

const h = ui.h;
const PICTURES = ['🎯', '🏊', '🚲', '⚽', '📚', '🎨', '🧩', '🏃', '🤸', '🎸', '🥁', '🎤', '🌍', '🔬', '💻', '🧮'];

/** 1 -> 'once', 2 -> 'twice', 34 -> '34 times'. */
export function timesWords(n) {
  return n === 1 ? 'once' : n === 2 ? 'twice' : `${ui.fmt(n)} times`;
}

/** What he did himself, in words. Never a zero: with nothing yet it says what will be counted. */
export function countWords(goal) {
  const lines = [];
  const t = goal.times;
  // Practising has his own number for the week: what is left of it is not said, only where he is.
  const p = goal.practice;
  if (p) {
    const week = p.have >= p.to ? `${timesWords(p.have)} this week. That is this week done!`
      : p.have > 0 ? `${p.have} of ${p.to} this week.` : `${timesWords(p.to)} this week is the plan.`;
    const year = t.year > 0 ? timesWords(t.year) : '';
    return [`${goal.taskName}: ${week}${year ? ` ${year[0].toUpperCase()}${year.slice(1)} this year.` : ''}`];
  }
  if (t && t.year > 0) lines.push(`${goal.taskName}: ${timesWords(t.year)} this year${t.week > 0 ? `, ${timesWords(t.week)} this week` : ''}.`);
  else if (t) lines.push(`Every time you tick "${goal.taskName}", it is counted here.`);
  return lines;
}

/** One number of a goal that counts by itself, as a bar. Never a zero: before the first one it says what comes first. */
function meterNode(goal, m, app) {
  const mine = m.id === 'times';                            // what his own card counts: no puzzles "solved", and no "first 10"
  const text = m.done ? `${ui.plural(m.to, m.one)}${mine ? '' : ` ${m.did}`}. You reached your number!`
    : m.have > 0 ? `${ui.fmt(m.have)} of ${ui.fmt(m.to)}. Next: ${ui.fmt(m.next)}.`
      : !mine ? `The first ${ui.plural(m.next, m.one)} ${m.next === 1 ? 'comes' : 'come'} next.`
        : goal.taskOn ? `Every time you tick "${goal.taskName}", it is counted here.` : 'A grown-up counts these for you.';
  return h('div.gl-meter', { id: `gl-meter-${goal.id}-${m.id}`, dataset: { meter: m.id, have: String(m.have) } },
    h('p.gl-meter__label', null, m.label, m.pace ? h('span.tag.tag--line.gl-meter__pace', null, `about ${ui.fmt(m.pace.n)} a ${m.pace.per}`) : null),
    ui.progress({ value: m.have, max: m.to, gold: true, text, label: m.label }),
    m.week && !m.done && weekLine(goal, m) ? h('p.gl-meter__week', { id: mine ? `gl-week-${goal.id}` : `gl-week-${goal.id}-${m.id}` }, weekLine(goal, m)) : null,
    // How many a day is his own choice, also when he has reached his number: then he can pick a bigger one.
    m.id === 'puzzles' && app ? h('div.gl-meter__pick', null, ui.button(goal.typedToday ? `Today: ${ui.fmt(goal.typedToday)}. Change it` : 'I solved puzzles today', {
      kind: goal.typedToday ? 'ghost' : 'primary', id: `gl-type-${goal.id}`, onClick: () => openTyped(app, goal),
    })) : null,
    m.choice && app ? h('div.gl-meter__pick', null, ui.button('Pick how many a day', {
      kind: 'ghost', id: `gl-pace-${goal.id}-${m.id}`, onClick: () => openPace(app, goal, m),
    })) : null);
}

/** He picks how often a week he practises for this goal. */
function openWeekly(app, goal) {
  let saved = false;
  const sheet = ui.sheet({
    title: `${goal.taskName}: how many times a week?`,
    class: 'gl-sheet',
    body: [
      h('p', null, 'You choose. You can change it whenever you like.'),
      h('div.gl-plans', { role: 'group', 'aria-label': 'Pick how many times a week' }, goal.weeklyPicks.map((n) => h('button.gl-plan.gl-weekly', {
        type: 'button', id: `gl-weekly-pick-${n}`, 'aria-pressed': goal.weekly === n ? 'true' : 'false',
        onclick: () => {
          if (saved) return;                                   // a second fast tap picks nothing else
          const result = app.commit((state) => pickWeekly(state, { goalId: goal.id, times: n }));
          if (!result.ok) {
            app.toast(result.message);
            return;
          }
          saved = true;
          audio.done();
          app.toast(`${n} times a week it is.`);
          sheet.close();
        },
      }, `${n} times a week`))),
    ],
    actions: [{ label: 'Not now', kind: 'ghost', id: 'gl-weekly-no' }],
  });
}

const PUZZLES_URL = 'https://lichess.org/training';

/**
 * For the chess goal: a way to the puzzles on Lichess, and (with his Lichess name in Settings) a button that asks
 * Lichess now, with a word about when it was last asked. Used on his goals page and on Today.
 */
export function lichessTools(app, goal, where) {
  const status = app.chessStatus ? app.chessStatus() : { at: 0, ok: null };
  const minutes = status.at ? Math.max(0, Math.round((app.now().getTime() - status.at) / 60000)) : null;
  const words = !goal.named || minutes === null ? null
    : !status.ok ? 'Lichess could not be reached. Your puzzles and games will be counted later.'
      : `Lichess was checked ${minutes < 1 ? 'just now' : minutes === 1 ? '1 minute ago' : minutes < 60 ? `${minutes} minutes ago` : 'over an hour ago'}.`;
  const check = goal.named ? ui.button('Check Lichess now', { kind: 'ghost', small: true, id: `${where}-check` }) : null;
  if (check) {
    check.addEventListener('click', async () => {
      if (check.disabled) return;
      check.disabled = true;
      check.textContent = 'Checking...';
      let ok = true;
      try { await app.chessNow(); } catch (err) { ok = false; }
      app.toast(ok ? 'Lichess is checked. Your numbers are up to date.' : 'Lichess could not be reached. Your puzzles and games will be counted later.', { ms: 5000 });
      app.rerender();
    });
  }
  // It opens outside the app, in the browser or the Lichess app.
  const open = ui.button('Open puzzles on Lichess', { kind: 'ghost', small: true, href: PUZZLES_URL, id: `${where}-open` });
  open.target = '_blank';
  open.rel = 'noopener';
  return h('div.gl-tools', { id: `${where}-tools` },
    h('div.gl-tools__row', null, check, open),
    words ? h('p.gl-tools__words', { id: `${where}-status` }, words) : null);
}

/** He types how many puzzles he solved today: the whole number for the day. */
export function openTyped(app, goal) {
  let saved = false;
  const input = ui.textInput({ value: goal.typedToday || '', type: 'number', inputMode: 'numeric', min: 0, max: MOST_TYPED, step: 1, id: 'gl-typed', label: 'Puzzles today', placeholder: '20' });
  const error = h('p.form-error', { id: 'gl-typed-error', role: 'alert', hidden: true });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  ui.sheet({
    title: 'How many puzzles today?',
    class: 'gl-sheet',
    body: [
      h('p', null, 'Type all the puzzles you solved today. If you solve more later, come back and type the new number.'),
      ui.field('Puzzles today', input),
      error,
    ],
    actions: [
      {
        label: 'Save', id: 'gl-typed-save',
        onClick: () => {
          if (saved) return true;                                // a second fast tap saves nothing twice
          const n = input.value.trim() === '' ? NaN : Number(input.value);
          const result = app.commit((state) => typePuzzles(state, { n, now: app.now() }));
          if (!result.ok) {
            error.textContent = result.message;
            error.hidden = false;
            return false;
          }
          saved = true;
          audio.done();
          app.toast(n ? `${ui.plural(result.today, 'puzzle')} today. Well done!` : 'Today is taken off again.');
          return true;
        },
      },
      { label: 'Not now', kind: 'ghost', id: 'gl-typed-no' },
    ],
  });
}

/** He picks how many a day: each choice says what it makes in a year. */
function openPace(app, goal, m) {
  let saved = false;
  const sheet = ui.sheet({
    title: `How many ${m.one}s a day?`,
    class: 'gl-sheet',
    body: [
      h('p', null, 'You choose. You can change it whenever you like.'),
      h('div.gl-plans', { role: 'group', 'aria-label': 'Pick how many a day' }, m.picks.map((p) => h('button.gl-plan.gl-pace', {
        type: 'button', id: `gl-pace-pick-${p.n}`, 'aria-pressed': m.to === p.to ? 'true' : 'false',
        onclick: () => {
          if (saved) return;                                   // a second fast tap picks nothing else
          const result = app.commit((state) => pickPace(state, { goalId: goal.id, what: m.id, pace: p.n, now: app.now() }));
          if (!result.ok) {
            app.toast(result.message);
            return;
          }
          saved = true;
          audio.done();
          app.toast(`${ui.fmt(p.n)} a day it is.`);
          sheet.close();
        },
      }, h('span.gl-pace__n', null, `${ui.fmt(p.n)} a day`), h('span.gl-pace__year', null, `${ui.plural(p.to, m.one)} this year`)))),
    ],
    actions: [{ label: 'Not now', kind: 'ghost', id: 'gl-pace-no' }],
  });
}

/** A pace a week: where this week stands. Never a zero, and a week without any is nothing to speak of. */
function weekWords(w) {
  if (w.have >= w.to) return `This week: ${timesWords(w.have)}. That is this week done!`;
  return w.have > 0 ? `This week: ${w.have} of ${w.to}.` : `This week: ${timesWords(w.to)} is the plan.`;
}

/** A card that is switched off cannot be ticked: then the week is not spoken of until it is full. */
function weekLine(goal, m) {
  const w = m.week;
  // What Lichess or a grown-up counts: the week in numbers.
  if (m.id !== 'times') {
    if (w.have >= w.to) return `This week: ${ui.plural(w.have, m.one)}. That is this week done!`;
    return w.have > 0 ? `This week: ${ui.fmt(w.have)} of ${ui.fmt(w.to)}.` : `This week: ${ui.plural(w.to, m.one)} is the plan.`;
  }
  return goal.taskOn || w.have >= w.to ? weekWords(w) : w.have > 0 ? `This week: ${timesWords(w.have)}.` : null;
}

function stepNode(step, n) {
  const done = !!step.doneOn;
  return h('li', {
    class: ['gl-step', done && 'is-done', step.isNext && 'is-next'], dataset: { step: step.id },
    'aria-label': `Step ${n}: ${step.text}. ${done ? 'Done' : step.isNext ? 'This is your next step' : 'Later'}${step.note ? `. A grown-up says: ${step.note}` : ''}`,
  },
  h('span.gl-step__mark', { 'aria-hidden': 'true' }, done ? ui.svg(ui.artMarkup('tickSvg', { badge: true }), 'gl-step__tick') : h('span.gl-step__n', null, String(n))),
  h('span.gl-step__text', { 'aria-hidden': 'true' }, step.text,
    // A grown-up's own words about a step that is done.
    step.note ? h('span.gl-step__note', null, step.note) : null),
  step.isNext ? h('span.tag.gl-step__tag', { 'aria-hidden': 'true' }, 'Next') : null);
}

function goalCard(app, goal) {
  const card = ui.card({ class: 'gl-goal', id: 'gl-' + goal.id });
  card.dataset.goal = goal.id;
  card.append(h('div.gl-goal__head', null,
    h('span.gl-goal__icon.emoji', { 'aria-hidden': 'true' }, goal.icon),
    h('h2.gl-goal__name', null, goal.name),
    // Never a zero: a path he has not started says how many steps it has.
    goal.total ? h('span.gl-goal__count', { 'aria-label': goal.done ? `${goal.done} of ${goal.total} steps done` : ui.plural(goal.total, 'step') },
      goal.done ? `${goal.done} of ${goal.total}` : ui.plural(goal.total, 'step')) : null));
  if (goal.by === 'child') card.append(h('p.gl-goal__own', null, h('span.tag.tag--line', null, 'My own goal')));
  if (goal.finished) card.append(h('p.gl-goal__finished', { id: 'gl-finished-' + goal.id }, ui.svg(ui.artMarkup('starSvg'), 'gl-goal__star'), goal.meters ? (goal.meters.length > 1 ? ' You reached both numbers. You did it!' : ' You reached your number. You did it!') : ' Every step is done. You did it!'));
  if (goal.meters) {
    // This goal counts by itself: what he solves and plays on Lichess, or how often he ticks its card.
    card.append(h('div.gl-meters', null, goal.meters.map((m) => meterNode(goal, m, app))));
    if (goal.lichess) {
      card.append(lichessTools(app, goal, 'gl-lichess'));
      card.append(h('p.gl-goal__empty', { id: 'gl-counts-' + goal.id }, goal.named
        ? 'The app counts these by itself, from Lichess. A puzzle counts when you get it right. A grown-up can add what you did somewhere else.'
        : 'Type the puzzles you solved each day. With your Lichess name in Settings, the app counts by itself.'));
    }
  } else if (goal.total) {
    card.append(h('ol.gl-steps', { 'aria-label': 'Steps' }, goal.steps.map((s, i) => stepNode(s, i + 1))));
    // He can say that his next step is done. A grown-up has the last word.
    const next = goal.steps.find((s) => s.isNext);
    if (next && next.asked) card.append(h('p.gl-goal__asked', { id: 'gl-asked-' + goal.id }, 'You said you did your next step. A grown-up will look at it.'));
    else if (next) {
      card.append(h('div.gl-goal__claim', null, ui.button('I did my next step!', {
        kind: 'ghost', id: 'gl-claim-' + goal.id, label: `${goal.name}: I did my next step, ${next.text}`,
        onClick: () => {
          ui.tapShield();
          const result = app.commit((state) => claimStep(state, { goalId: goal.id, stepId: next.id, now: app.now() }));
          if (result.ok) audio.done();
          app.toast(result.ok ? 'Well done for saying so. A grown-up will look at it.' : result.message);
        },
      })));
    }
  } else {
    card.append(h('p.gl-goal__empty', null, 'A grown-up will help you pick the first steps.'));
    if (goal.by === 'child') {
      card.append(h('div', null, ui.button('Take it off my list', {
        kind: 'link', id: 'gl-off-' + goal.id,
        onClick: () => {
          const result = app.commit((state) => removeGoal(state, { goalId: goal.id, by: 'child' }));
          app.toast(result.ok ? 'It is off your list.' : result.message);
        },
      })));
    }
  }
  // A goal that counts his ticks says so in its bar: once is enough.
  const words = goal.meters && goal.meters.some((m) => m.id === 'times') ? [] : countWords(goal);
  if (words.length) card.append(h('div.gl-goal__did', { id: 'gl-did-' + goal.id }, words.map((w) => h('p', null, w))));
  // How often a week he practises is his own choice.
  if (goal.weeklyPicks && !goal.finished) {
    card.append(h('div.gl-goal__claim', null, ui.button('Pick how many times a week', { kind: 'ghost', id: 'gl-weekly-' + goal.id, onClick: () => openWeekly(app, goal) })));
  }
  return card;
}

// ---------------------------------------------------------------------------
// His plan for a hard day
// ---------------------------------------------------------------------------

function openPlan(app, v) {
  let own = v.planId === 'own' ? v.plan : '';
  let saved = false;
  const save = (args) => {
    if (saved) return true;                                  // a second fast tap picks nothing else
    const result = app.commit((state) => setPlan(state, args));
    if (!result.ok) {
      app.toast(result.message);
      return false;
    }
    saved = true;
    audio.done();
    app.toast('That is your plan now.');
    return true;
  };
  const input = ui.textInput({
    value: own, maxLength: LIMITS.plan, id: 'gl-plan-own', placeholder: 'If ..., then I ...', label: 'My own plan',
    onInput: (value) => { own = value; },
  });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  const sheet = ui.sheet({
    title: 'My plan for a hard day',
    class: 'gl-sheet',
    body: [
      h('p', null, 'Some days you will not feel like it. That is normal. Pick what you will do then.'),
      h('div.gl-plans', { role: 'group', 'aria-label': 'Pick a plan' }, v.plans.map((p) => h('button.gl-plan', {
        type: 'button', id: 'gl-plan-' + p.id, 'aria-pressed': v.planId === p.id ? 'true' : 'false',
        onclick: () => { if (save({ id: p.id })) sheet.close(); },
      }, p.text))),
      ui.field('Or write your own', input),
    ],
    actions: [
      { label: 'Use my own words', id: 'gl-plan-save', onClick: () => save({ id: 'own', text: own }) },
      { label: 'Not now', kind: 'ghost', id: 'gl-plan-no' },
    ],
  });
}

/** His week at a glance: one bar for every number of this week. Never a zero: an empty week says what the plan is. */
/**
 * A number of this week has just become full: once on each device it is cheered, with a sound and a few words.
 * -> the keys ('goal:number') that are new, for the page to make sparkle. Used here and on Today.
 */
export function cheerWeek(app) {
  const fresh = weekCheers(app.state, app.now());
  if (!fresh.length) return new Set();
  app.commit((state) => cheered(state, { keys: fresh.map((w) => w.key), now: app.now() }), { silent: true, itself: true });
  audio.done();
  const names = fresh.map((w) => w.label);
  app.toast(goalsView(app.state, app.now()).weekDone ? 'Everything is done this week. What a week!'
    : names.length > 1 ? `This week is done for ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}!` : `${names[0]}: this week is done!`, { ms: 5000 });
  return new Set(fresh.map((w) => w.key));
}

function weekCard(v, fresh) {
  if (!v.week.length) return null;
  return ui.card({ class: 'gl-week', id: 'gl-thisweek' },
    h('h2.gl-plancard__title', null, ui.emoji('🗓️'), ' This week'),
    v.weekDone ? h('p.gl-week__all', { id: 'gl-week-all' }, ui.svg(ui.artMarkup('starSvg'), 'gl-goal__star'), ' Everything is done this week. What a week!') : null,
    h('div.gl-week__rows', null, v.week.map((w) => h('div', { class: ['gl-week__row', fresh && fresh.has(`${w.goalId}:${w.id}`) && 'is-cheer'], dataset: { goal: w.goalId, what: w.id, done: String(w.done) } },
      h('p.gl-week__label', null, h('span.emoji', { 'aria-hidden': 'true' }, w.icon), ` ${w.label}`),
      ui.progress({
        value: w.have, max: w.to, gold: w.done, label: `${w.label} this week`,
        text: w.done ? `${ui.plural(w.have, w.one)}. Done!` : w.have > 0 ? `${ui.fmt(w.have)} of ${ui.fmt(w.to)}` : `${ui.plural(w.to, w.one)} is the plan`,
      })))));
}

function planCard(app, v) {
  return ui.card({ class: 'gl-plancard', id: 'gl-plan' },
    h('h2.gl-plancard__title', null, ui.emoji('💡'), ' My plan for a hard day'),
    v.plan
      ? h('p.gl-plancard__words', { id: 'gl-plan-words' }, v.plan)
      : h('p', null, 'Some days you will not feel like it. Pick now what you will do then.'),
    h('div', null, ui.button(v.plan ? 'Change my plan' : 'Pick my plan', {
      kind: v.plan ? 'ghost' : 'primary', id: 'gl-plan-pick', onClick: () => openPlan(app, v),
    })));
}

// ---------------------------------------------------------------------------
// A goal of his own
// ---------------------------------------------------------------------------

function openOwn(app) {
  let icon = PICTURES[0];
  let name = '';
  let sent = false;
  const input = ui.textInput({
    value: '', maxLength: LIMITS.goalName, id: 'gl-own-name', placeholder: 'Swim 25 metres', label: 'My goal',
    onInput: (value) => { name = value; },
  });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  ui.sheet({
    title: 'A goal of my own',
    class: 'gl-sheet',
    body: [
      h('p', null, 'What do you want to learn or do this year? It is your choice.'),
      ui.field('My goal', input),
      h('p.gl-sheet__label', null, 'Pick a picture'),
      ui.pickGrid({ label: 'Pick a picture', value: icon, options: PICTURES.concat(EMOJI.filter((e) => !PICTURES.includes(e))), onChange: (value) => { icon = value; } }),
    ],
    actions: [
      {
        label: 'This is my goal', icon: '🎯', id: 'gl-own-save',
        onClick: () => {
          if (sent) return true;                             // one goal for one sheet, however fast he taps
          const result = app.commit((state) => addGoal(state, { name, icon, by: 'child', now: app.now() }));
          if (!result.ok) {
            app.toast(result.message);
            return false;
          }
          sent = true;
          audio.done();
          app.toast('It is on your list. A grown-up will help with the steps.');
          return true;
        },
      },
      { label: 'Not now', kind: 'ghost', id: 'gl-own-no' },
    ],
  });
}

export function render(app, root) {
  const v = goalsView(app.state, app.now());
  const body = ui.page(app, root, { title: v.title, tab: 'goals', back: '#/today', class: 'gl-page', wallet: false });      // not about coins
  const add = v.canAdd ? ui.button('Add a goal of my own', { kind: 'ghost', icon: ui.icon('plus'), id: 'gl-own', onClick: () => openOwn(app) }) : null;

  if (!v.goals.length) {
    body.append(ui.empty({ icon: '🎯', title: 'No goals yet', text: 'Pick something you want to learn or do this year.', action: add }));
    return;
  }
  const week = weekCard(v, cheerWeek(app));
  if (week) body.append(week);
  body.append(h('div.gl-goals', null, v.goals.map((g) => goalCard(app, g))));
  // The month that is over, in one sentence: only what he did.
  const month = monthView(app.state, app.now());
  if (month) body.append(ui.card({ class: 'gl-month', id: 'gl-month' }, h('h2.gl-plancard__title', null, ui.emoji('📅'), ` ${month.name}`), h('p', null, month.text)));
  body.append(planCard(app, v));
  if (add) body.append(h('div.gl-add', null, add));
}
