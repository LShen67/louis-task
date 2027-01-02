// Louis Task: grown-ups, his goals for the year.
// Tick a step when it is done (he is told next time he opens the app), and change the paths: steps, names, the task
// that is counted beside a goal. Everything goes through goals.js.

import * as ui from '../ui.js';
import {
  goalsView, addGoal, addCountGoal, adjustCount, saveGoal, removeGoal, addStep, saveStep, removeStep, moveStepUp, tickStep, untickStep, noteStep, unclaimStep, monthNumbers, setMonth, recentGames, removeGame, GAMES_DAYS, MAX_STEPS, COUNTED, WEEKLY,
} from '../goals.js';
import { EMOJI, LIMITS, tasksInOrder, taskName } from '../defaults.js';
import { setTaskActive, correctEntry, lichessPaid } from '../rules.js';
import { lichessTools } from './goals.js';
import { formError, item } from './pinpad.js';

const { h } = ui;
const PICTURES = ['🎯', '🎹', '🎻', '♟️', '🏊', '🚲', '⚽', '📚', '🎨', '🏃'];

/** Ticks a step and says what happens next. Used here and on Home. -> the result */
export function tickAndTell(app, goal, step) {
  const result = app.commit((state) => tickStep(state, { goalId: goal.id, stepId: step.id, now: app.now() }));
  if (!result.ok) app.toast(result.message);
  else app.toast(result.finished ? 'Ticked. That was the last step.' : 'Ticked. He will see it next time he opens the app.');
  return result;
}

/** The cards that can be counted: those that are on, and the one this goal counts now, also when it is switched off. */
function taskOptions(app, now) {
  const tasks = tasksInOrder(app.state).filter((t) => (t.active || t.id === now) && t.kind !== 'focus');
  return [{ value: '', label: 'Nothing' }].concat(tasks.map((t) => ({ value: t.id, label: `${t.icon || ''} ${taskName(t, app.state.settings)}${t.active ? '' : ' (switched off)'}`.trim() })));
}

/** Name, picture and the task that is counted beside it: for a new goal, or one that is there. */
function openGoal(app, goal) {
  const d = { name: goal ? goal.name : '', icon: goal ? goal.icon : PICTURES[0], taskId: goal ? goal.taskId || '' : '', weekly: goal && goal.weekly ? String(goal.weekly) : '' };
  // A goal that counts by itself has a number for the year in place of steps.
  const numbers = goal && goal.meters ? goal.meters.filter((m) => !m.fixed).map((m) => {
    const limits = COUNTED.find((c) => c.id === m.id);
    const input = ui.textInput({ value: m.to, type: 'number', inputMode: 'numeric', min: limits.min, max: limits.max, step: 1, id: 'goal-count-' + m.id });
    // A pace a day, turned into the number for the whole year with one tap.
    const chips = m.picks.map((p) => ui.chip(`About ${ui.fmt(p.n)} a ${p.per}: ${ui.fmt(p.to)}`, {
      id: `goal-pick-${m.id}-${p.n}`, on: m.to === p.to,
      onClick: () => {
        input.value = String(p.to);
        for (const c of chips) c.setAttribute('aria-pressed', c.id === `goal-pick-${m.id}-${p.n}` ? 'true' : 'false');
      },
    }));
    input.addEventListener('input', () => { for (const c of chips) c.setAttribute('aria-pressed', 'false'); });
    const field = h('div.stack.stack--tight', null,
      ui.field(`${m.label} this year`, input, { hint: `For the whole year, from ${ui.fmt(limits.min)} to ${ui.fmt(limits.max)}. He is told at round numbers on the way.` }),
      h('div.chips', null, chips));
    return { id: m.id, input, field };
  }) : [];
  const ticked = !!(goal && goal.meters && goal.meters.some((m) => m.id === 'times'));       // this goal counts the ticks of a card: twice a week, always
  const err = formError('goal-error');
  const name = ui.textInput({ value: d.name, maxLength: LIMITS.goalName, id: 'goal-name', placeholder: 'Swim 25 metres', onInput: (v) => { d.name = v; } });
  const pictures = [d.icon].concat(PICTURES.filter((e) => e !== d.icon), EMOJI.filter((e) => e !== d.icon && !PICTURES.includes(e)));
  const sheet = ui.sheet({
    title: goal ? 'Change this goal' : 'Add a goal', parent: true,
    body: [
      ui.field('Name', name),
      numbers.map((n) => n.field),
      ui.field(ticked ? 'The card it counts' : 'Count beside it how often he ticks', ui.select({ id: 'goal-task', value: d.taskId, options: taskOptions(app, d.taskId), onChange: (v) => { d.taskId = v; } }),
        { hint: ticked ? 'Each tick of this card is one time.' : 'He sees "34 times this year" under the goal. It counts by itself.' }),
      goal && !goal.meters ? ui.field('How often a week he ticks that card', ui.select({
        id: 'goal-weekly', value: d.weekly, onChange: (v) => { d.weekly = v; },
        options: [{ value: '', label: 'No number for the week' }].concat(WEEKLY.map((n) => ({ value: String(n), label: `${n} times a week` }))),
      }), { hint: 'He can pick this himself on his goals page. He sees "3 of 5 this week".' }) : null,
      h('div.stack.stack--tight', null, h('span.field__label', null, 'Picture'), ui.pickGrid({ label: 'Picture', value: d.icon, options: pictures, onChange: (v) => { d.icon = v; } })),
      err.el,
    ],
    actions: [
      {
        label: goal ? 'Save' : 'Add this goal', id: 'goal-save',
        onClick: () => {
          err.clear();
          const result = app.commit((state) => (goal
            ? saveGoal(state, {
              goalId: goal.id, now: app.now(),
              patch: { name: d.name, icon: d.icon, taskId: d.taskId || null, ...(goal.meters ? {} : { weekly: d.weekly ? Number(d.weekly) : null }), ...(numbers.length ? { count: Object.fromEntries(numbers.map((n) => [n.id, Number(n.input.value)])) } : {}) },
            })
            : addGoal(state, { name: d.name, icon: d.icon, taskId: d.taskId || null, by: 'parent', now: app.now() })));
          if (!result.ok) {
            err.show(result.message);
            return false;
          }
          app.toast(goal ? 'Saved.' : 'Added. Now give it its first steps.');
          return true;
        },
      },
      goal ? {
        label: 'Take this goal off', kind: 'danger', id: 'goal-remove', close: false,
        onClick: async () => {
          const sure = await ui.confirmBox({
            title: `Take "${goal.name}" off?`, text: 'The goal and its steps go. What he did himself stays counted in the app.', yes: 'Take it off', no: 'Keep it', danger: true, parent: true,
          });
          if (!sure) return false;
          const result = app.commit((state) => removeGoal(state, { goalId: goal.id }));
          if (!result.ok) app.toast(result.message);
          sheet.close();
          return true;
        },
      } : null,
      { label: 'Cancel', kind: 'ghost', id: 'goal-cancel' },
    ].filter(Boolean),
  });
}

/** The words of a step, for a new one or one that is there; an old one can also move up or go. */
function openStep(app, goal, step) {
  let text = step ? step.text : '';
  const err = formError('step-error');
  const input = ui.textInput({ value: text, maxLength: LIMITS.goalStep, id: 'step-text', placeholder: 'B flat major, hands together', onInput: (v) => { text = v; } });
  const act = (change, words) => () => {
    err.clear();
    const result = app.commit(change);
    if (!result.ok) {
      err.show(result.message);
      return false;
    }
    if (words) app.toast(words);
    return true;
  };
  const first = step && goal.steps[0].id === step.id;
  ui.sheet({
    title: step ? 'Change this step' : `A new step for "${goal.name}"`, parent: true,
    body: [
      ui.field('The step, in words he can read', input, { hint: step ? null : 'It goes to the end of the path. "Move up" brings it forward.' }),
      err.el,
    ],
    actions: [
      { label: step ? 'Save' : 'Add this step', id: 'step-save', onClick: act((state) => (step ? saveStep(state, { goalId: goal.id, stepId: step.id, text }) : addStep(state, { goalId: goal.id, text })), step ? 'Saved.' : 'Added.') },
      step && !first ? { label: 'Move up', kind: 'ghost', icon: ui.icon('up'), id: 'step-up', onClick: act((state) => moveStepUp(state, { goalId: goal.id, stepId: step.id })) } : null,
      step ? { label: 'Remove this step', kind: 'danger', id: 'step-remove', onClick: act((state) => removeStep(state, { goalId: goal.id, stepId: step.id }), 'Removed.') } : null,
      { label: 'Cancel', kind: 'ghost', id: 'step-cancel' },
    ].filter(Boolean),
  });
}

/** What Lichess cannot know: games at a club, puzzles from a book. Or a number that is too high. */
function openAdjust(app, goal, m) {
  let taking = false;
  const err = formError('count-error');
  const input = ui.textInput({ value: 1, type: 'number', inputMode: 'numeric', min: 1, max: 9999, step: 1, id: 'count-by' });
  ui.sheet({
    title: `${m.label}: change by hand`, parent: true,
    body: [
      h('p', null, m.id === 'times' ? 'For a time that was not ticked on the day. It counts for this week too. A tick made by mistake you take off on Home, with "Undo".'
        : m.id === 'games' ? 'For games he played away from Lichess: at a club, in a tournament, at home.'
          : 'For puzzles he solved away from Lichess: in a book, in a lesson.'),
      ui.segmented({ label: 'Add or take away', value: 'add', options: [{ value: 'add', label: 'Add' }, { value: 'take', label: 'Take away' }], onChange: (v) => { taking = v === 'take'; } }),
      ui.field('How many', input, { hint: `Counted now: ${ui.fmt(m.have)} (${ui.fmt(m.auto)} from ${m.id === 'times' ? 'his ticks' : 'Lichess'}).` }),
      err.el,
    ],
    actions: [
      {
        label: 'Save', id: 'count-save',
        onClick: () => {
          err.clear();
          const n = Number(input.value);
          const result = app.commit((state) => adjustCount(state, { goalId: goal.id, what: m.id, by: taking ? -n : n, now: app.now() }));
          if (!result.ok) {
            err.show(result.message);
            return false;
          }
          app.toast(`${m.label}: ${ui.fmt(result.have)} now.`);
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost', id: 'count-cancel' },
    ],
  });
}

// ---- The games that Lichess told, one by one ----

const GAME_WORDS = { rw: 'Rapid game, won', rl: 'Rapid game, lost', rd: 'Rapid game, draw', cw: 'Classical game, won', cl: 'Classical game, lost', cd: 'Classical game, draw', x: 'A game' };
let gamesOpen = false;                                       // the list stays open while games are taken out

/** The games of the last two weeks, each with "Remove", or "Put back" when it was removed. */
function gamesFold(app, goal) {
  const days = recentGames(app.state, app.now());
  const names = new Set(days.map((d) => d.name));
  const left = days.reduce((n, d) => n + d.left, 0);
  const gone = days.reduce((n, d) => n + d.games.length, 0) - left;
  return ui.fold({ id: 'goal-games', title: 'Recent games from Lichess', count: left || null, open: gamesOpen, onToggle: (on) => { gamesOpen = on; } },
    h('p.muted.small', null, `The last ${GAMES_DAYS} days. A game you remove does not count any more: not now, and not when Lichess is checked again. Lichess tells the app the day, the kind and the result of each game, not the opponent or the time.`),
    days.length ? days.map((d, i) => h('div.pa-games', { dataset: { day: d.day, name: d.name } },
      h('p.pa-games__day', null, ui.fmtDay(d.day), names.size > 1 ? ` (${d.name})` : ''),
      h('ul.pa-goalsteps', null, d.games.map((g, k) => h('li', { class: ['pa-goalstep', g.removed && 'is-removed'], dataset: { game: g.key, removed: String(g.removed) } },
        h('span.pa-goalstep__main', null,
          h('span.pa-goalstep__text', null, GAME_WORDS[g.key]),
          g.removed ? h('span.pa-goalstep__sub', null, 'Removed: not counted') : null),
        g.removed
          ? ui.button('Put back', { kind: 'link', id: `game-back-${i}-${k}`, label: `${GAME_WORDS[g.key]}, ${ui.fmtDay(d.day)}: put back`, onClick: () => putBack(app, d, g) })
          : ui.button('Remove', { kind: 'link', id: `game-remove-${i}-${k}`, label: `${GAME_WORDS[g.key]}, ${ui.fmtDay(d.day)}: remove`, onClick: () => openRemove(app, d, g) }))))))
      : h('p', { id: 'goal-games-none' }, 'No rapid or classical games in these days.'),
    gone ? h('p.muted.small', { id: 'goal-games-gone' }, `${ui.plural(gone, 'game')} removed.`) : null,
    lichessTools(app, goal, 'pa-lichess'));
}

function putBack(app, d, g) {
  ui.tapShield();                                            // another button comes up under the finger
  const result = app.commit((state) => removeGame(state, { name: d.name, day: d.day, key: g.key, back: true, now: app.now() }));
  app.toast(result.ok ? 'It counts again. Coins that were taken back stay back.' : result.message);
}

/** Asks first. When it is the only game of that day and it ticked the chess card, the coins can go back too. */
function openRemove(app, d, g) {
  const day = ui.fmtDay(d.day);
  const others = recentGames(app.state, app.now()).filter((x) => x.day === d.day).reduce((n, x) => n + x.left, 0) - 1;
  const paid = others > 0 ? null : lichessPaid(app.state, d.day, app.now());
  const remove = (coins) => {
    let back = null;
    const result = app.commit((state) => {
      const gone = removeGame(state, { name: d.name, day: d.day, key: g.key, now: app.now() });
      if (gone.ok && coins && paid) back = correctEntry(state, { ledgerId: paid.ledgerId, reason: 'That game does not count', now: app.now() });
      return gone;
    });
    app.toast(!result.ok ? result.message : back && back.ok ? `Removed. ${ui.coinsText(back.amount)} taken back.` : 'Removed. It stays out when Lichess is checked again.');
  };
  ui.sheet({
    title: 'Remove this game?', parent: true,
    body: [
      h('p.bold', null, `${GAME_WORDS[g.key]}, ${day}`),
      h('p', null, 'It no longer counts for his games this week, this year or in the look-back, on any device. You can put it back here later.'),
      paid ? h('p', { id: 'game-paid' }, `It is the only game of that day, and it ticked "${paid.name}" for ${ui.coinsText(paid.amount)}. If you take them back, he sees it in his coin history. A later game of that day then has to be ticked by hand.`) : null,
    ],
    actions: [
      paid ? { label: `Remove, and take ${ui.coinsText(paid.amount)} back`, kind: 'danger', id: 'game-remove-coins', onClick: () => { remove(true); return true; } } : null,
      { label: paid ? 'Remove, he keeps the coins' : 'Remove', kind: paid ? 'ghost' : 'danger', id: 'game-remove-yes', onClick: () => { remove(false); return true; } },
      { label: 'Cancel', kind: 'ghost', id: 'game-remove-no' },
    ].filter(Boolean),
  });
}

/** The month of his look-back, with a way to type its numbers: for a month the app could not count whole. */
function monthRow(app) {
  const m = monthNumbers(app.state, app.now());
  if (!m) return null;
  return h('p.small', { id: 'month-row' }, `His look-back at ${m.name}: ${ui.plural(m.puzzles, 'puzzle')} and ${ui.plural(m.games, 'game')}${m.typed ? ', typed by hand' : ''}. `,
    ui.button('Change by hand', { kind: 'link', id: 'month-by-hand', label: `${m.name}: change by hand`, onClick: () => openMonth(app, m) }));
}

function openMonth(app, m) {
  const err = formError('month-error');
  const field = (id, value) => ui.textInput({ value, type: 'number', inputMode: 'numeric', min: 0, max: 99990, step: 1, id });
  const [puzzles, games] = [field('month-puzzles', m.puzzles), field('month-games', m.games)];
  const save = (args, words) => {
    err.clear();
    const result = app.commit((state) => setMonth(state, { month: m.key, ...args, now: app.now() }));
    if (!result.ok) {
      err.show(result.message);
      return false;
    }
    app.toast(words);
    return true;
  };
  ui.sheet({
    title: `${m.name}: what he did`, parent: true,
    body: [
      h('p', null, `For a month that the app could not count whole, like the one before it began. It changes only the sentence "In ${m.name}: ..." on his goals page, not this year's count.`),
      ui.field('Puzzles solved', puzzles),
      ui.field('Games played', games),
      err.el,
    ],
    actions: [
      { label: 'Save', id: 'month-save', onClick: () => save({ puzzles: puzzles.value === '' ? null : Number(puzzles.value), games: games.value === '' ? null : Number(games.value) }, `Saved. He reads it under "${m.name}" on his goals page.`) },
      m.typed ? { label: 'Use what was counted', kind: 'ghost', id: 'month-clear', onClick: () => save({ puzzles: null, games: null }, 'Your numbers are taken off.') } : null,
      { label: 'Cancel', kind: 'ghost', id: 'month-cancel' },
    ].filter(Boolean),
  });
}

const PRAISE = ['You worked hard on this.', 'You kept going when it was hard.', 'You practised a lot for this.'];

/** A few words about the work he put in. He reads them with the news of the step and under the step. */
export function openNote(app, goal, step) {
  const err = formError('note-error');
  const input = ui.textInput({ value: step.note || '', maxLength: LIMITS.goalNote, id: 'note-text', placeholder: 'You worked hard on the slow part.' });
  ui.sheet({
    title: 'A few words for him', parent: true,
    body: [
      h('p', null, `About "${step.text}". Say what he did to get there: the work, not the talent.`),
      ui.field('Your words', input),
      h('div.chips', null, PRAISE.map((p, i) => ui.chip(p, { id: 'note-pick-' + i, onClick: () => { input.value = p; } }))),
      err.el,
    ],
    actions: [
      {
        label: 'Save', id: 'note-save',
        onClick: () => {
          err.clear();
          const result = app.commit((state) => noteStep(state, { goalId: goal.id, stepId: step.id, text: input.value }));
          if (!result.ok) {
            err.show(result.message);
            return false;
          }
          app.toast(result.note ? 'Saved. He reads it with this step.' : 'Your words are taken off.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost', id: 'note-cancel' },
    ],
  });
}

function stepRow(app, goal, step) {
  const done = !!step.doneOn;
  const box = h('button.pa-goalstep__box', {
    type: 'button', id: `step-tick-${goal.id}-${step.id}`, 'aria-pressed': done ? 'true' : 'false',
    'aria-label': `${step.text}. ${done ? 'Ticked. Tap to take the tick off' : 'Tap to tick'}`,
    onclick: () => {
      ui.tapShield();                                         // the box stays under the finger: a second fast tap would undo the first
      if (!done) {
        tickAndTell(app, goal, step);
        return;
      }
      const result = app.commit((state) => untickStep(state, { goalId: goal.id, stepId: step.id, now: app.now() }));
      app.toast(result.ok ? 'The tick is off.' : result.message);
    },
  }, done ? h('span', { 'aria-hidden': 'true', html: ui.iconMarkup('check') }) : null);
  return h('li', { class: ['pa-goalstep', done && 'is-done', step.isNext && 'is-next'], dataset: { step: step.id } },
    box,
    h('span.pa-goalstep__main', null,
      h('span.pa-goalstep__text', null, step.text),
      done ? h('span.pa-goalstep__sub', null, 'Done ' + ui.fmtDay(step.doneOn), step.note ? `. You wrote: ${step.note}` : '') : step.isNext ? h('span.pa-goalstep__sub', null, step.asked ? 'He says he did this one. Tick it, or tap "Not yet".' : 'His next step') : null,
      done ? h('span', null, ui.button(step.note ? 'Change your words' : 'Add a few words for him', { kind: 'link', id: `step-note-${goal.id}-${step.id}`, onClick: () => openNote(app, goal, step) })) : null,
      step.asked ? h('span', null, ui.button('Not yet', {
        kind: 'link', id: `step-notyet-${goal.id}-${step.id}`,
        onClick: () => {
          const result = app.commit((state) => unclaimStep(state, { goalId: goal.id, stepId: step.id }));
          app.toast(result.ok ? 'It is his next step again. Nothing is said to him.' : result.message);
        },
      })) : null),
    ui.button('Change', { kind: 'link', id: `step-edit-${goal.id}-${step.id}`, label: `Change the step: ${step.text}`, onClick: () => openStep(app, goal, step) }));
}

function goalCard(app, goal) {
  const card = ui.card({ class: 'pa-goal', id: 'goal-' + goal.id });
  card.append(item({
    icon: goal.icon, title: goal.name,
    sub: `${goal.meters ? 'Counts by itself' : goal.total ? `${goal.done} of ${goal.total} steps done` : 'No steps yet'}${goal.practice ? `. "${goal.taskName}" this week: ${goal.practice.have} of ${goal.practice.to}` : ''}`,
    tags: [
      goal.by === 'child' ? h('span.tag.tag--line', null, 'He chose this one') : null,
      goal.taskName ? h('span.tag.tag--line', null, `Counts: ${goal.taskName}`) : null,
    ],
    actions: [ui.button('Change', { kind: 'ghost', small: true, id: 'goal-edit-' + goal.id, label: `Change the goal: ${goal.name}`, onClick: () => openGoal(app, goal) })],
  }));
  if (goal.meters) {
    card.append(...[
      h('ul.pa-goalsteps', null, goal.meters.map((m) => h('li.pa-goalstep', { dataset: { meter: m.id } },
        h('span.pa-goalstep__main', null,
          h('span.pa-goalstep__text', null, `${m.label}: ${ui.fmt(m.have)} of ${ui.fmt(m.to)} this year`),
          h('span.pa-goalstep__sub', null, `${m.pace ? `That is about ${ui.fmt(m.pace.n)} a ${m.pace.per}. ` : ''}${m.week ? `This week: ${ui.fmt(m.week.have)} of ${ui.fmt(m.week.to)}. ` : ''}${m.lately !== null && goal.named ? `Lately about ${ui.fmt(m.lately)} a day. ` : ''}${ui.fmt(m.auto)} ${m.id === 'times' ? (goal.taskName ? 'from his ticks' : 'from ticks') : m.id === 'puzzles' && goal.typed ? 'from Lichess and from what he typed himself' : 'from Lichess'}${m.by > 0 ? `, ${ui.fmt(m.by)} added by hand` : m.by < 0 ? `, ${ui.fmt(-m.by)} taken away by hand` : ''}.${m.id === 'times' ? '' : ` ${m.step === 1 ? 'He is told at each one.' : `He is told every ${ui.fmt(m.step)}.`}`}`)),
        ui.button('Change by hand', { kind: 'link', id: `count-by-${goal.id}-${m.id}`, label: `${m.label}: change by hand`, onClick: () => openAdjust(app, goal, m) })))),
      h('p.muted.small', null, goal.lichess
        ? 'This goal has no steps to tick. The app adds up what his public Lichess page shows for each day: puzzles he solved (one he got wrong does not count), and rapid and classical games. What he does elsewhere you add by hand.'
        : `This goal has no steps to tick. It counts how often he ticks ${goal.taskName ? `the card "${goal.taskName}"` : 'the card you choose under "Change"'}. A time that was not ticked you add by hand.`),
      // The card that it counts is switched off: nothing can be ticked until it is on again.
      goal.meters.some((m) => m.id === 'times') && goal.taskName && !goal.taskOn ? ui.note(h('span', { id: 'goal-card-off-' + goal.id }, `The card "${goal.taskName}" is switched off, so he cannot tick it. `,
        ui.button('Switch it on', {
          kind: 'link', id: 'goal-card-on-' + goal.id,
          onClick: () => {
            const result = app.commit((state) => setTaskActive(state, { taskId: goal.taskId, active: true, now: app.now() }));
            app.toast(result.ok ? 'It is on. He finds it on Today.' : 'That card cannot be switched on here. Look in Tasks.');
          },
        })), { warn: true }) : null,
      goal.lichess && goal.named ? gamesFold(app, goal) : null,
      goal.lichess ? monthRow(app) : null,
      !goal.lichess || goal.named ? null : ui.note(h('span', null, 'His Lichess name is not filled in yet. ', h('a', { href: '#/parent/settings' }, 'Open Settings')), { warn: true }),
    ].filter(Boolean));                                      // the browser would write a missing part as the word "null"
    return card;
  }
  if (goal.total) card.append(h('ol.pa-goalsteps', null, goal.steps.map((s) => stepRow(app, goal, s))));
  if (goal.ladder) card.append(h('p.muted.small', null, 'Ticking a step here also ticks the ones before it.'));
  card.append(h('div', null, goal.total < MAX_STEPS
    ? ui.button('Add a step', { kind: goal.total ? 'ghost' : 'primary', small: true, icon: ui.icon('plus'), id: 'goal-step-' + goal.id, onClick: () => openStep(app, goal, null) })
    : h('p.muted.small', null, `${MAX_STEPS} steps are the most for one goal.`)));
  return card;
}

export function render(app, root) {
  const v = goalsView(app.state, app.now());
  const body = ui.page(app, root, { kind: 'parent', title: `${v.year} goals`, tab: 'home', back: '#/parent' });
  const name = (app.state.settings.childName || '').trim() || 'He';

  body.append(ui.card({ id: 'goals-how' },
    h('p', null, 'Each goal is a path of small steps. Tick a step when it is done, for example after a lesson. ', name, ' sees only the next step on Today, and is told when you tick one.'),
    h('p.muted.small', null, 'Steps pay no coins: seeing the path fill up is the reward. The steps are suggestions, so change them to what the teacher says.')));
  const counting = v.goals.some((g) => g.lichess);

  const list = h('div.pa-goals', null, v.goals.map((g) => goalCard(app, g)));
  if (v.goals.length) body.append(list);
  else body.append(ui.empty({ icon: '🎯', title: 'No goals yet', text: 'Add one, then give it a few small steps.' }));

  body.append(ui.card({ title: 'His plan for a hard day', id: 'goals-plan' },
    v.plan ? h('p.bold', { id: 'goals-plan-words' }, v.plan) : h('p.muted', null, 'He has not picked one yet. He picks it himself, at the bottom of his goals page.'),
    h('p.muted.small', null, 'One sentence of his own, "If ..., then I ...". He sees it again when he taps "Not today" on a task that belongs to a goal.')));

  body.append(h('div.btn-row', null,
    v.canAdd ? ui.button('Add a goal', { icon: ui.icon('plus'), id: 'goals-add', onClick: () => openGoal(app, null) }) : h('p.muted.small', null, 'Six goals are the most.'),
    v.canAdd && !counting ? ui.button('Add the chess goal that counts by itself', {
      kind: 'ghost', icon: '♟️', id: 'goals-add-count',
      onClick: () => {
        const result = app.commit((state) => addCountGoal(state, { now: app.now() }));
        app.toast(result.ok ? 'Added. It counts his puzzles and games on Lichess.' : result.message);
      },
    }) : null,
    v.canAdd && !v.goals.some((g) => g.meters && !g.lichess) ? ui.button('Add the swimming goal: twice a week', {
      kind: 'ghost', icon: '🏊', id: 'goals-add-swim',
      onClick: () => {
        // The card that it counts comes back on with it.
        const result = app.commit((state) => {
          const added = addCountGoal(state, { what: 'swim', now: app.now() });
          if (added.ok) setTaskActive(state, { taskId: 'swim', active: true, now: app.now() });
          return added;
        });
        app.toast(result.ok ? 'Added. It counts how often he ticks "Go swimming".' : result.message);
      },
    }) : null,
    ui.button('Back to Home', { kind: 'ghost', href: '#/parent', id: 'goals-back' })));
}
