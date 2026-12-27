// Louis Task: grown-ups' Tasks.
// The library with on and off switches, up and down arrows and the coins shown; the add and change form with
// its "More" fold; the note that a coin change starts tomorrow; a gentle note when a day is long; and "Graduate".
// Coins can only be 10, 15, 20 or 30: the form has no lower choice, and the engine raises anything lower.

import * as ui from '../ui.js';
import {
  COIN_CHOICES, MIN_COINS, BLOCKS, EMOJI, LIMITS, GENTLE_NEXT, EXTRAS_ORDER, GRADUATION_BONUS,
  taskName, tasksInOrder, findTask, blankTask, coinsForward,
} from '../defaults.js';
import { today, saveTask, setTaskActive, moveTask, graduateTask } from '../rules.js';
import { flags } from '../insight.js';
import { addDays } from '../time.js';
import { formError, weekdayChips, item, switchEl, taskWhen } from './pinpad.js';

const { h } = ui;

function wordCount(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function kindTags(task) {
  const tags = [];
  if (task.kind === 'fun') tags.push(h('span.tag', null, 'Fun shelf'));
  if (task.kind === 'focus') tags.push(h('span.tag', null, 'Eye-break timer'));
  if (task.mode === 'check' && task.kind === 'must') tags.push(h('span.tag.tag--line', null, 'A grown-up checks'));
  const timer = task.timer ? task.timer.type : 'none';
  if (timer === 'brush') tags.push(h('span.tag.tag--line', null, '2-minute timer'));
  if (timer === 'music') tags.push(h('span.tag.tag--line', null, 'Count-up timer'));
  if (task.after > 0) tags.push(h('span.tag.tag--line', null, 'Shows up after ' + ui.plural(task.after, 'other task')));
  if (task.steps > 0) tags.push(h('span.tag.tag--line', null, ui.plural(task.steps, 'step')));
  return tags;
}

// ---------------------------------------------------------------------------
// Graduate
// ---------------------------------------------------------------------------

async function askGraduate(app, taskId) {
  const task = findTask(app.state, taskId);
  if (!task) return;
  const name = taskName(task, app.state.settings);
  const yes = await ui.confirmBox({
    title: 'Graduate "' + name + '"?', parent: true, class: 'pa-graduate-sheet',
    body: h('div.stack', null,
      h('p', null, 'It moves to "Things I just do" with a gold medal and a gift of ' + GRADUATION_BONUS + ' coins. After that it no longer pays coins.'),
      h('p', null, 'Do this together, when the task has become something he simply does. Then let him pick the next task from the list, so his day stays about the same size.'),
      h('p.muted.small', null, 'Graduating is never automatic and cannot be undone here. A task that stays on the list always pays at least ' + MIN_COINS + '.')),
    yes: 'Yes, graduate it', no: 'Not yet',
  });
  if (!yes) return;
  const result = app.commit((state) => graduateTask(state, { taskId, now: app.now() }));
  if (result && result.ok) app.toast('Graduated. The medal and the ' + GRADUATION_BONUS + ' coins arrive when he next opens the app.');
  else app.toast((result && result.message) || 'That did not work.');
}

// ---------------------------------------------------------------------------
// The add and change form
// ---------------------------------------------------------------------------

function openTaskForm(app, taskId) {
  const state = app.state;
  const orig = taskId ? findTask(state, taskId) : null;
  const isNew = !orig;
  const base = orig ? JSON.parse(JSON.stringify(orig)) : blankTask();
  const isFocus = base.kind === 'focus';
  const day = today(state, app.now());
  const shownName = orig ? taskName(orig, state.settings) : '';
  const repeat = base.repeat || { type: 'daily' };
  const timer = base.timer || { type: 'none' };
  const d = {
    name: shownName, icon: base.icon || '⭐', coins: coinsForward(base), block: base.block || 'afternoon',
    repeatType: repeat.type || 'daily',
    days: Array.isArray(repeat.days) ? [...repeat.days] : [...(state.settings.schoolDays || [1, 2, 3, 4, 5])],
    date: repeat.date || day,
    fun: base.kind === 'fun', mode: base.mode === 'check' ? 'check' : 'trust',
    timerType: timer.type === 'brush' || timer.type === 'music' ? timer.type : 'none',
    fullMinutes: Number(timer.fullMinutes) || 10,
    steps: Number(base.steps) || 0, stepLabels: (base.stepLabels || []).join(', '),
    doneMeans: base.doneMeans || '', why: base.why || '', schoolOnly: !!base.schoolOnly, note: base.note || '',
    jobs: (base.jobs || []).join('\n'),
  };
  const dirty = new Set();
  const newName = () => isNew || d.name.trim() !== shownName.trim();      // typing it back again is no change
  const touch = (key) => dirty.add(key);
  const err = formError('task-error');

  // Coins: only 10, 15, 20 or 30 (a value from an old backup that is none of these is kept as a fifth choice).
  const coinChoices = COIN_CHOICES.includes(d.coins) ? [...COIN_CHOICES] : [...COIN_CHOICES, d.coins].sort((a, b) => a - b);
  const waiting = orig && orig.coinsNext !== null && orig.coinsNext !== undefined;
  const coinNote = h('p.muted.small', { id: 'task-coin-note' });
  const refreshCoinNote = () => {
    if (isNew || !state.meta.setupDone || (orig.createdOn && orig.createdOn >= day)) {
      coinNote.textContent = 'Every task pays at least ' + MIN_COINS + ' coins.';
    } else if (d.coins !== orig.coins) {
      coinNote.textContent = 'Today it still pays ' + orig.coins + '. The new coins start tomorrow, so a price is never raised on the day.';
    } else if (waiting) {
      coinNote.textContent = 'Back to ' + orig.coins + ': the change that was waiting for tomorrow is dropped.';
    } else {
      coinNote.textContent = 'A coin change starts tomorrow. Every task pays at least ' + MIN_COINS + ' coins.';
    }
  };
  refreshCoinNote();

  // Picture
  const icons = [...new Set([d.icon, ...EMOJI])];
  const shown = h('span.pa-picture__now.emoji', { 'aria-hidden': 'true' }, d.icon);
  const grid = ui.pickGrid({
    label: 'Picture', value: d.icon, options: icons, class: 'pa-emoji',
    onChange: (v) => { d.icon = v; shown.textContent = v; touch('icon'); showGrid(false); },
  });
  const gridBtn = ui.button('Choose a picture', { kind: 'ghost', small: true, id: 'task-picture', onClick: () => showGrid(grid.hidden) });
  function showGrid(open) {
    grid.hidden = !open;
    gridBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  showGrid(isNew);

  // Repeat
  const daysBox = h('div.stack.stack--tight', { id: 'task-days-box' },
    weekdayChips({ value: d.days, idPrefix: 'task-day', label: 'Which days', onChange: (v) => { d.days = v; touch('repeat'); } }));
  const dateBox = h('div', { id: 'task-date-box' },
    ui.textInput({ type: 'date', id: 'task-date', value: d.date, min: day, label: 'The date', onInput: (v) => { d.date = v; touch('repeat'); } }));
  const showRepeat = () => {
    daysBox.hidden = d.repeatType !== 'weekdays';
    dateBox.hidden = d.repeatType !== 'once';
  };
  showRepeat();

  // "More"
  const funTip = ui.note('Things he already enjoys go on the Fun shelf with quiet coins: no star and no bonus, so the fun stays the point.', { icon: '💡' });
  funTip.id = 'task-fun-tip';
  const modeBox = h('div.stack.stack--tight', { id: 'task-mode-box' },
    h('span.field__label', null, 'Trust or check'),
    ui.segmented({
      label: 'Trust or check', value: d.mode, class: 'pa-seg-mode',
      options: [{ value: 'trust', label: 'Trust: coins at once' }, { value: 'check', label: 'Check: a grown-up approves' }],
      onChange: (v) => { d.mode = v; touch('mode'); },
    }),
    h('p.muted.small', null, 'A checked task shows its coins as "on their way" until you approve them on Home.'));
  const lengthBox = h('div.pa-setting', { id: 'task-length-box' },
    h('div.pa-setting__text', null,
      h('span.bold', null, 'Full session, in minutes'),
      h('span.muted.small', null, 'A mini of ' + ((timer.type === 'music' && Number(timer.miniMinutes)) || 5) + ' minutes pays 10 coins. He picks mini or full, not both.')),
    ui.stepper({ value: Math.max(5, Math.min(20, d.fullMinutes)), min: 5, max: 20, label: 'Full session in minutes', onChange: (n) => { d.fullMinutes = n; touch('timer'); matchDoneMeans(n); } }));
  // The usual "Done means" line names the length: keep the two in step, unless the family wrote its own line.
  function matchDoneMeans(n) {
    const mini = (timer.type === 'music' && Number(timer.miniMinutes)) || 5;
    const was = /^\d+ minutes of playing(?: \((\d+) on a busy day\))?\.$/.exec(d.doneMeans);
    if (!was) return;
    const short = Number(was[1]) || mini;
    d.doneMeans = n + ' minutes of playing' + (short < n ? ' (' + short + ' on a busy day)' : '') + '.';
    touch('doneMeans');
    const box = document.getElementById('task-done-means');
    if (box) box.value = d.doneMeans;
  }
  const showMore = () => {
    funTip.hidden = !d.fun;
    modeBox.hidden = d.fun;
    lengthBox.hidden = d.timerType !== 'music';
  };
  showMore();

  const moreBits = [];
  if (!isFocus) {
    moreBits.push(
      ui.toggle({
        label: 'Does he already enjoy this?', hint: 'Yes moves it to the Fun shelf.', checked: d.fun, id: 'task-fun',
        onChange: (on) => { d.fun = on; touch('kind'); showMore(); },
      }),
      funTip, modeBox,
      ui.field('Timer', ui.select({
        id: 'task-timer', value: d.timerType,
        options: [
          { value: 'none', label: 'No timer' },
          { value: 'brush', label: '2-minute brush timer' },
          { value: 'music', label: 'Count-up timer (music practice)' },
        ],
        onChange: (v) => { d.timerType = v; touch('timer'); showMore(); },
      })),
      lengthBox,
      h('div.pa-setting', null,
        h('div.pa-setting__text', null,
          h('span.bold', null, 'Step ticks'),
          h('span.muted.small', null, 'Small boxes to tick on the way, for example 3 puzzles. 0 means none.')),
        ui.stepper({ value: d.steps, min: 0, max: 6, label: 'Step ticks', onChange: (n) => { d.steps = n; touch('steps'); } })),
      ui.field('Step names (optional)', ui.textInput({
        id: 'task-step-labels', value: d.stepLabels, maxLength: 160, placeholder: 'Dressed, Shoes on, Bag by the door',
        onInput: (v) => { d.stepLabels = v; touch('stepLabels'); },
      }), { hint: 'Separate them with commas.' }));
  } else {
    moreBits.push(ui.note('This card is the eye-break timer. Its lengths and the number of paid sessions are in Settings.', { icon: '👀' }));
  }
  moreBits.push(
    ui.field('"Done means"', ui.textInput({
      id: 'task-done-means', value: d.doneMeans, maxLength: LIMITS.line, placeholder: 'One line he can check himself',
      onInput: (v) => { d.doneMeans = v; touch('doneMeans'); },
    })),
    ui.field('Why', ui.textInput({
      id: 'task-why', value: d.why, maxLength: LIMITS.line, placeholder: 'One short reason, in his words',
      onInput: (v) => { d.why = v; touch('why'); },
    })),
    ui.toggle({
      label: 'School days only', hint: 'Hidden at weekends and while the school holiday switch is on.', checked: d.schoolOnly, id: 'task-school',
      onChange: (on) => { d.schoolOnly = on; touch('schoolOnly'); },
    }),
    ui.field('Weekly note', ui.textInput({
      id: 'task-note', value: d.note, maxLength: LIMITS.note, placeholder: 'For example what the music teacher set',
      onInput: (v) => { d.note = v; touch('note'); },
    }), { hint: 'Shown on his task sheet until you change it.' }));
  if (base.id === 'help' || (base.jobs || []).length) {
    const jobs = h('textarea.textarea', { id: 'task-jobs', rows: 5, maxLength: 240, 'aria-label': 'Jobs, one on each line' });
    jobs.value = d.jobs;
    jobs.addEventListener('input', () => { d.jobs = jobs.value; touch('jobs'); });
    moreBits.push(ui.field('Jobs he can pick from', jobs, { hint: 'One job on each line, 3 to 5 of them.' }));
  }
  if (!isNew && !isFocus && base.stage === 'earning') {
    moreBits.push(h('div.pa-graduate', null,
      h('p.muted.small', null, 'When this has become something he simply does, it can graduate to "Things I just do" with a medal and ' + GRADUATION_BONUS + ' coins.'),
      h('div', null, ui.button('Graduate this task', {
        kind: 'ghost', small: true, icon: '🏅', id: 'task-graduate',
        onClick: () => {
          sheet.close();
          askGraduate(app, base.id);
        },
      }))));
  }

  function buildPatch() {
    const p = {};
    if (!isNew) p.id = orig.id;
    if (newName()) p.name = d.name;
    if (isNew || dirty.has('icon')) p.icon = d.icon;
    if (isNew || dirty.has('coins')) p.coins = d.coins;
    if (isNew || dirty.has('block')) p.block = d.block;
    if (isNew || dirty.has('repeat')) {
      if (d.repeatType === 'weekdays') p.repeat = { type: 'weekdays', days: [...d.days] };
      else if (d.repeatType === 'once') p.repeat = { type: 'once', date: d.date };
      else p.repeat = { type: 'daily' };
    }
    if (!isFocus) {
      if (isNew || dirty.has('kind')) p.kind = d.fun ? 'fun' : 'must';
      if (isNew || dirty.has('mode')) {
        p.mode = d.fun ? 'trust' : d.mode;
        // A checked task the family added works like homework: its card offers "Nothing set today" as well.
        if (isNew || (orig && orig.custom)) p.allowNoneSet = !d.fun && d.mode === 'check';
      }
      if (isNew || dirty.has('timer')) {
        if (d.timerType === 'brush') p.timer = { type: 'brush', seconds: 120 };
        else if (d.timerType === 'music') {
          const old = timer.type === 'music' ? timer : {};
          p.timer = { type: 'music', fullMinutes: d.fullMinutes, miniMinutes: Number(old.miniMinutes) || 5, miniCoins: Number(old.miniCoins) || MIN_COINS };
        } else p.timer = { type: 'none' };
      }
      const names = d.stepLabels.split(',').map((x) => x.trim()).filter(Boolean);
      // Names that were typed are steps, also when the number beside them was left as it was.
      const steps = dirty.has('stepLabels') ? Math.min(6, Math.max(d.steps, names.length)) : d.steps;
      if (isNew || dirty.has('stepLabels') || dirty.has('steps')) {
        p.steps = steps;
        p.stepLabels = names.slice(0, steps);
      }
    }
    if (isNew || dirty.has('doneMeans')) p.doneMeans = d.doneMeans;
    if (isNew || dirty.has('why')) p.why = d.why;
    if (isNew || dirty.has('schoolOnly')) p.schoolOnly = d.schoolOnly;
    if (isNew || dirty.has('note')) p.note = d.note;
    if (dirty.has('jobs')) p.jobs = d.jobs.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 5);
    return p;
  }

  function submit() {
    err.clear();
    const name = d.name.trim();
    if (!name) {
      err.show('Give it a name first.');
      return false;
    }
    if (newName() && wordCount(name) > 4) {
      err.show('Keep the name to 4 words or fewer, so he can read it at a glance.');
      return false;
    }
    if (d.repeatType === 'weekdays' && !d.days.length && (isNew || dirty.has('repeat'))) {
      err.show('Pick at least one day.');
      return false;
    }
    if (d.repeatType === 'once' && !d.date && (isNew || dirty.has('repeat'))) {
      err.show('Pick the date.');
      return false;
    }
    if (d.repeatType === 'once' && d.date < day && (isNew || dirty.has('repeat'))) {
      err.show('That date has gone. Pick today or a later date.');
      return false;
    }
    if (!(d.coins >= MIN_COINS)) {
      err.show('Every task pays at least ' + MIN_COINS + ' coins.');
      return false;
    }
    const patch = buildPatch();
    const result = app.commit((s) => saveTask(s, { task: patch, now: app.now() }));
    if (!result || !result.ok) {
      err.show(result && result.message);
      return false;
    }
    const bits = [];
    if (result.created && d.repeatType === 'once' && d.date > day) bits.push('Added. It is on his list on ' + ui.fmtDay(d.date) + '.');
    else if (result.created) bits.push('Added. It is on his list from today.');
    else if (result.coinsFrom && dirty.has('coins')) bits.push('Saved. The new coins start tomorrow.');
    else bits.push('Saved. His screen shows it at once.');
    for (const n of result.notes || []) bits.push(n);
    app.toast(bits.join(' '));
    return true;
  }

  const sheet = ui.sheet({
    title: isNew ? 'Add a task' : 'Change a task', parent: true, class: 'pa-form-sheet',
    body: [
      ui.field('Name', ui.textInput({
        id: 'task-name', value: d.name, maxLength: LIMITS.taskName, placeholder: 'For example: Feed the cat',
        onInput: (v) => { d.name = v; touch('name'); },
      }), { hint: 'Up to 4 words.' }),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'Picture'),
        h('div.pa-picture', null, shown, gridBtn),
        grid),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, isFocus ? 'Coins for each session' : 'Coins'),
        ui.segmented({
          label: 'Coins', value: d.coins, class: 'pa-seg-coins',
          options: coinChoices.map((n) => ({ value: n, label: String(n), icon: ui.svg(ui.artMarkup('coinSvg'), 'pa-seg-coin') })),
          onChange: (v) => { d.coins = v; touch('coins'); refreshCoinNote(); },
        }),
        coinNote),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'When'),
        ui.segmented({
          label: 'When', value: d.block, class: 'pa-seg-when',
          options: BLOCKS.map((b) => ({ value: b.id, label: b.label })),
          onChange: (v) => { d.block = v; touch('block'); },
        })),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'Repeat'),
        ui.segmented({
          label: 'Repeat', value: d.repeatType, class: 'pa-seg-repeat',
          options: [{ value: 'daily', label: 'Every day' }, { value: 'weekdays', label: 'Chosen days' }, { value: 'once', label: 'One date' }],
          onChange: (v) => { d.repeatType = v; touch('repeat'); showRepeat(); },
        }),
        daysBox, dateBox),
      h('details.pa-fold', { id: 'task-more' }, h('summary', null, 'More'), h('div.stack.pa-fold__body', null, moreBits)),
      err.el,
    ],
    actions: [
      { label: isNew ? 'Add the task' : 'Save', id: 'task-save', onClick: submit },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

// ---------------------------------------------------------------------------
// The Tasks screen
// ---------------------------------------------------------------------------

function taskItem(app, task, index, list, ready) {
  const state = app.state;
  const name = taskName(task, state.settings);
  const forward = coinsForward(task);
  const waiting = task.coinsNext !== null && task.coinsNext !== undefined && forward !== task.coins;
  const visible = () => tasksInOrder(app.state).filter((t) => t.stage === 'earning').map((t) => t.id);
  const move = (dir) => () => {
    app.commit((s) => {
      // Tasks that have graduated keep their place in the order but are not shown here: step over them.
      const before = visible().indexOf(task.id);
      let result = null;
      for (let i = 0; i < 30; i += 1) {
        result = moveTask(s, { taskId: task.id, dir });
        if (!result.ok || visible().indexOf(task.id) !== before) break;
      }
      return result;
    });
  };
  return item({
    icon: task.icon, title: name, sub: taskWhen(task), off: !task.active, dataset: { task: task.id },
    end: switchEl({
      id: 'task-on-' + task.id, checked: !!task.active, label: name + ': on his list',
      onChange: (on) => {
        const result = app.commit((s) => setTaskActive(s, { taskId: task.id, active: on, now: app.now() }));
        if (!result || !result.ok) app.toast((result && result.message) || 'That did not work.');
        else app.toast(on ? 'On. It is on his list from today.' : 'Off. Ticks already made stay.');
      },
    }),
    under: [
      ...kindTags(task),
      ready ? h('span.tag.pa-ready-tag', null, '🏅 Ready to graduate') : null,
      !task.active ? h('span.tag.tag--line', null, 'Off') : null,
    ],
    tags: [
      ui.coins(task.coins, { size: 'sm' }),
      waiting ? h('span.tag.pa-coin-next', null, forward + ' from ' + (task.coinsNextFrom === addDays(today(state, app.now()), 1) ? 'tomorrow' : ui.fmtDay(task.coinsNextFrom))) : null,
    ],
    actions: [
      ui.button('', { kind: 'ghost', small: true, icon: ui.icon('up'), label: 'Move ' + name + ' up', id: 'task-up-' + task.id, disabled: index === 0, onClick: move('up'), class: 'pa-icon-btn' }),
      ui.button('', { kind: 'ghost', small: true, icon: ui.icon('down'), label: 'Move ' + name + ' down', id: 'task-down-' + task.id, disabled: index === list.length - 1, onClick: move('down'), class: 'pa-icon-btn' }),
      ui.button('Change', { kind: 'ghost', small: true, label: 'Change ' + name, id: 'task-edit-' + task.id, onClick: () => openTaskForm(app, task.id) }),
    ],
  });
}

export function render(app, root) {
  const state = app.state;
  const now = app.now();
  const body = ui.page(app, root, { kind: 'parent', title: 'Tasks', tab: 'tasks' });
  const all = tasksInOrder(state);
  const earning = all.filter((t) => t.stage === 'earning');
  const graduated = all.filter((t) => t.stage === 'graduated');
  const flagList = flags(state, now);
  const ready = new Set(flagList.filter((f) => f.kind === 'graduate').map((f) => f.taskId));
  const busy = flagList.find((f) => f.kind === 'busy');

  const top = h('div.stack', null,
    h('div.pa-toolbar', null,
      ui.button('Add a task', { icon: ui.icon('plus'), id: 'task-add', onClick: () => openTaskForm(app, null) }),
      h('p.muted.small', null, earning.filter((t) => t.active).length + ' on, ' + earning.filter((t) => !t.active).length + ' off. The arrows set the order of his cards.')),
    ui.note('Changes show on his screen at once. Only a coin change waits until tomorrow, so a price is never raised on the day.', { icon: '💡' }));
  if (busy) top.append(ui.note(busy.text + ' A sunny day needs only a few, so nothing is lost by switching one off.', { icon: '📋', line: true, class: 'pa-busy-note' }));
  const suggest = [...GENTLE_NEXT, ...EXTRAS_ORDER].map((id) => findTask(state, id)).find((t) => t && !t.active && t.stage === 'earning');
  if (suggest) {
    top.append(h('p.muted.small', { id: 'task-suggest' }, 'Next to switch on, when he is ready: ' + taskName(suggest, state.settings) + '. One new task a week is plenty.'));
  }
  body.append(top);

  body.append(ui.section('His tasks',
    h('div.list', { id: 'task-list' }, earning.map((t, i) => taskItem(app, t, i, earning, ready.has(t.id))))));

  if (graduated.length) {
    body.append(ui.section('Things he just does',
      ui.list(graduated.map((t) => ui.row({
        icon: t.icon, title: taskName(t, state.settings),
        sub: t.graduatedOn ? 'Graduated on ' + ui.fmtDate(t.graduatedOn) : 'Graduated',
        end: ui.art('medalSvg', 'task'), class: 'pa-graduated',
      }))),
      h('p.muted.small', null, 'These no longer pay coins. He sees them under My coins.')));
  }
}
