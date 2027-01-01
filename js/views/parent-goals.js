// Louis Task: grown-ups, his goals for the year.
// Tick a step when it is done (he is told next time he opens the app), and change the paths: steps, names, the task
// that is counted beside a goal. Everything goes through goals.js.

import * as ui from '../ui.js';
import {
  goalsView, addGoal, saveGoal, removeGoal, addStep, saveStep, removeStep, moveStepUp, tickStep, untickStep, MAX_STEPS,
} from '../goals.js';
import { EMOJI, LIMITS, tasksInOrder, taskName } from '../defaults.js';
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

function taskOptions(app) {
  const tasks = tasksInOrder(app.state).filter((t) => t.active && t.kind !== 'focus');
  return [{ value: '', label: 'Nothing' }].concat(tasks.map((t) => ({ value: t.id, label: `${t.icon || ''} ${taskName(t, app.state.settings)}`.trim() })));
}

/** Name, picture and the task that is counted beside it: for a new goal, or one that is there. */
function openGoal(app, goal) {
  const d = { name: goal ? goal.name : '', icon: goal ? goal.icon : PICTURES[0], taskId: goal ? goal.taskId || '' : '' };
  const err = formError('goal-error');
  const name = ui.textInput({ value: d.name, maxLength: LIMITS.goalName, id: 'goal-name', placeholder: 'Swim 25 metres', onInput: (v) => { d.name = v; } });
  const pictures = [d.icon].concat(PICTURES.filter((e) => e !== d.icon), EMOJI.filter((e) => e !== d.icon && !PICTURES.includes(e)));
  const sheet = ui.sheet({
    title: goal ? 'Change this goal' : 'Add a goal', parent: true,
    body: [
      ui.field('Name', name),
      ui.field('Count beside it how often he ticks', ui.select({ id: 'goal-task', value: d.taskId, options: taskOptions(app), onChange: (v) => { d.taskId = v; } }),
        { hint: 'He sees "34 times this year" under the goal. It counts by itself.' }),
      h('div.stack.stack--tight', null, h('span.field__label', null, 'Picture'), ui.pickGrid({ label: 'Picture', value: d.icon, options: pictures, onChange: (v) => { d.icon = v; } })),
      err.el,
    ],
    actions: [
      {
        label: goal ? 'Save' : 'Add this goal', id: 'goal-save',
        onClick: () => {
          err.clear();
          const result = app.commit((state) => (goal
            ? saveGoal(state, { goalId: goal.id, patch: { name: d.name, icon: d.icon, taskId: d.taskId || null } })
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
      done ? h('span.pa-goalstep__sub', null, 'Done ' + ui.fmtDay(step.doneOn)) : step.isNext ? h('span.pa-goalstep__sub', null, 'His next step') : null),
    ui.button('Change', { kind: 'link', id: `step-edit-${goal.id}-${step.id}`, label: `Change the step: ${step.text}`, onClick: () => openStep(app, goal, step) }));
}

function goalCard(app, goal) {
  const card = ui.card({ class: 'pa-goal', id: 'goal-' + goal.id });
  card.append(item({
    icon: goal.icon, title: goal.name,
    sub: goal.total ? `${goal.done} of ${goal.total} steps done` : 'No steps yet',
    tags: [
      goal.by === 'child' ? h('span.tag.tag--line', null, 'He chose this one') : null,
      goal.taskName ? h('span.tag.tag--line', null, `Counts: ${goal.taskName}`) : null,
    ],
    actions: [ui.button('Change', { kind: 'ghost', small: true, id: 'goal-edit-' + goal.id, label: `Change the goal: ${goal.name}`, onClick: () => openGoal(app, goal) })],
  }));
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

  const list = h('div.pa-goals', null, v.goals.map((g) => goalCard(app, g)));
  if (v.goals.length) body.append(list);
  else body.append(ui.empty({ icon: '🎯', title: 'No goals yet', text: 'Add one, then give it a few small steps.' }));

  body.append(ui.card({ title: 'His plan for a hard day', id: 'goals-plan' },
    v.plan ? h('p.bold', { id: 'goals-plan-words' }, v.plan) : h('p.muted', null, 'He has not picked one yet. He picks it himself, at the bottom of his goals page.'),
    h('p.muted.small', null, 'One sentence of his own, "If ..., then I ...". He sees it again when he taps "Not today" on a task that belongs to a goal.')));

  body.append(h('div.btn-row', null,
    v.canAdd ? ui.button('Add a goal', { icon: ui.icon('plus'), id: 'goals-add', onClick: () => openGoal(app, null) }) : h('p.muted.small', null, 'Six goals are the most.'),
    ui.button('Back to Home', { kind: 'ghost', href: '#/parent', id: 'goals-back' })));
}
