// Louis Task: the setup wizard.
// Four short steps, about 3 minutes: (1) names, PIN and recovery word; (2) wake-up, lights-out and school days;
// (3) the task list: "My list" or "Gentle start"; (4) the starter shop with its "about N days" lines.
// Then "Hand over": start the child's welcome now, or leave it for the morning, with install help.
// Nothing is typed anywhere but on this device.

import * as ui from '../ui.js';
import * as install from '../install.js';
import {
  NAMED_TASKS, GENTLE_TASKS, GENTLE_NEXT, EXTRAS_ORDER, LIMITS, SHELVES, taskName, tasksInOrder, coinsForward, findTask,
} from '../defaults.js';
import { saveSettings, finishSetup, setupPreview } from '../rules.js';
import { typicalDay } from '../shop.js';
import { isGoodnight } from '../time.js';
import { setPin, hasPin } from '../pin.js';
import { askToPersist } from '../store.js';
import { formError, pinChooser, weekdayChips, taskWhen, estimateWords } from './pinpad.js';
import { timeFields, importBackup, installHelp, stepsBlock, watchInstall } from './parent-settings.js';
import { openConnect } from './parent-sync.js';

const { h } = ui;
const STEP_NAMES = ['Names and PIN', 'Times', 'Tasks', 'Shop'];

function memOf(app) {
  if (!app.mem.setup) {
    const s = app.state.settings || {};
    app.mem.setup = {
      step: 1,
      childName: s.childName || '', friendName: s.friendName || '',
      wake: s.wake || '07:00', lightsOut: s.lightsOut || '20:00',
      schoolDays: Array.isArray(s.schoolDays) ? [...s.schoolDays] : [1, 2, 3, 4, 5],
      gentle: false, rewardsOff: [], persist: null,
    };
  }
  return app.mem.setup;
}

function goStep(app, mem, step) {
  mem.step = step;
  app.rerender();
  window.scrollTo(0, 0);
  const title = document.getElementById('su-title');
  if (title) {
    try { title.focus({ preventScroll: true }); } catch (err) { /* not needed */ }
  }
}

function stepsBar(step, first) {
  const names = [first, ...STEP_NAMES.slice(1)];
  return h('div.su-steps', { role: 'group', 'aria-label': 'Step ' + step + ' of 4: ' + names[step - 1] },
    h('ol.su-steps__dots', { 'aria-hidden': 'true' }, [1, 2, 3, 4].map((n) => h('li', {
      class: ['su-steps__dot', n < step && 'is-done', n === step && 'is-now'],
    }, n < step ? ui.icon('check') : String(n)))),
    h('p.su-steps__words', null, 'Step ' + step + ' of 4: ' + names[step - 1]));
}

function heading(text) {
  return h('h2.h2.su-title', { id: 'su-title', tabindex: '-1' }, text);
}

function form(onSubmit, ...children) {
  return h('form.su-form', { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); onSubmit(); } }, children);
}

/** One more child on a device where others are set up already: shorter words, and a way back. */
const another = (app) => app.kids.adding();

function actions(...buttons) {
  return h('div.su-actions', null, buttons);
}

// ---------------------------------------------------------------------------
// Step 1: names, PIN, recovery word
// ---------------------------------------------------------------------------

function stepOne(app, body, mem) {
  const err = formError('su-error');
  const chooser = pinChooser({ idPrefix: 'su-pin' });
  const kept = hasPin(app.state);
  const more = another(app);
  let busy = false;

  const next = async () => {
    if (busy) return;
    err.clear();
    if (!mem.childName.trim()) {
      err.show("Type the child's first name.");
      return;
    }
    const read = chooser.read(kept);
    if (!read.ok) {
      err.show(read.message);
      return;
    }
    busy = true;
    const result = await app.commit(async (state) => {
      if (!read.empty) {
        const set = await setPin(state, read.pin, read.word);
        if (!set.ok) return set;
      }
      return saveSettings(state, { patch: { childName: mem.childName, friendName: mem.friendName }, now: app.now() });
    }, { silent: true });
    busy = false;
    if (!result || !result.ok) {
      err.show(result && result.message);
      return;
    }
    goStep(app, mem, 2);
  };

  // On an iPad or iPhone, nothing typed in Safari reaches the Home Screen app: say so before anything is typed.
  if (install.shouldAddFirst() && !more) {
    body.append(ui.card({ tint: true, class: 'su-card', id: 'su-ios-first' },
      h('h3.h3', null, 'On an iPad or iPhone: add it to the Home Screen first'),
      h('p', null, 'The app on the Home Screen keeps its own data. What you type here in Safari does not move across, so add it now and do the setup there.'),
      stepsBlock(install.installSteps('ios'), true),
      h('p', null, 'Then open Louis Task from its new icon and start here again. The first time, it needs the internet.')));
  }

  body.append(form(next,
    ui.card({ class: 'su-card' },
      heading('Who is it for?'),
      h('p.muted', null, more
        ? 'Four short steps, about 3 minutes. This child gets their own coins, pet, tasks and shop. The PIN is the one you have.'
        : 'Four short steps, about 3 minutes. Everything you type stays on this device, unless you switch on sync later.'),
      h('div.pa-pair', null,
        ui.field("Child's first name", ui.textInput({
          id: 'su-child', value: mem.childName, maxLength: LIMITS.childName, autocapitalize: 'words',
          onInput: (v) => { mem.childName = v; },
        })),
        ui.field("Playmate's name (optional)", ui.textInput({
          id: 'su-friend', value: mem.friendName, maxLength: LIMITS.friendName, autocapitalize: 'words',
          onInput: (v) => { mem.friendName = v; },
        }), { hint: 'Used for the card "Play with ...".' }))),
    more && kept ? null : ui.card({ class: 'su-card' },
      h('h3.h3', null, 'A PIN for grown-ups'),
      h('p.muted', null, 'The PIN opens the grown-up area: approvals, tasks, rewards and settings. It is typed on this device only.'),
      kept ? ui.note('A PIN is already saved. Leave these boxes empty to keep it.', { icon: '🔑' }) : null,
      chooser.el,
      ui.note('This is a child lock, not security.', { icon: '💡', line: true })),
    err.el,
    actions(
      more ? ui.button('Cancel', { kind: 'ghost', id: 'su-cancel', onClick: () => app.kids.cancel() }) : null,
      ui.button('Next', { id: 'su-next', type: 'submit' })),
    more ? null : h('p.su-import', null,
      h('span', null, 'Does he already use it on another device?'),
      ui.button('Connect it', {
        kind: 'link', id: 'su-connect',
        onClick: async () => {
          err.clear();
          if (!app.sync) return;
          // The PIN first: it is never shared, so this device needs its own.
          const read = chooser.read(hasPin(app.state));
          if (!read.ok) {
            err.show('Choose a PIN and a recovery word for this device above first. They are never shared.');
            return;
          }
          const connected = await openConnect(app, {
            fresh: true,
            before: () => (read.empty ? { ok: true } : app.commit((state) => setPin(state, read.pin, read.word), { silent: true })),
          });
          if (!connected || !app.state.meta.setupDone) return;
          app.mem.setup = null;
          app.parent.unlock();
          app.go('#/parent');
        },
      })),
    h('p.su-import', null,
      h('span', null, 'Moving with a file?'),
      ui.button('Bring in a backup file', {
        kind: 'link', id: 'su-import',
        onClick: async () => {
          err.clear();
          // The PIN first: a backup never carries one, and without it anybody could open the grown-up area.
          const read = chooser.read(hasPin(app.state));
          if (!read.ok) {
            err.show('Choose the PIN and the recovery word above first. A backup file never carries them.');
            return;
          }
          const done = await importBackup(app, {
            fresh: true,
            before: () => (read.empty ? { ok: true } : app.commit((state) => setPin(state, read.pin, read.word), { silent: true })),
          });
          if (done && done.error === 'before') err.show(done.message);
          if (!done || !done.ok || !app.state.meta.setupDone) return;
          app.parent.unlock();
          app.go('#/parent');
        },
      }))));
}

// ---------------------------------------------------------------------------
// Step 2: wake-up, lights-out, school days
// ---------------------------------------------------------------------------

function stepTwo(app, body, mem) {
  const err = formError('su-error');
  const fields = timeFields({
    wake: mem.wake, lightsOut: mem.lightsOut, idPrefix: 'su',
    onChange: (v) => { mem.wake = v.wake; mem.lightsOut = v.lightsOut; },
  });
  const next = () => {
    err.clear();
    const result = app.commit((state) => saveSettings(state, {
      patch: { wake: mem.wake, lightsOut: mem.lightsOut, schoolDays: mem.schoolDays }, now: app.now(),
    }), { silent: true });
    if (!result || !result.ok) {
      err.show(result && result.message);
      return;
    }
    goStep(app, mem, 3);
  };
  body.append(form(next,
    ui.card({ class: 'su-card' },
      heading('The shape of the day'),
      h('p.muted', null, 'The parts of the day, Goodnight mode and shop hours all come from these two times.'),
      fields.el),
    ui.card({ class: 'su-card' },
      h('h3.h3', null, 'School days'),
      weekdayChips({ value: mem.schoolDays, idPrefix: 'su-school', label: 'School days', onChange: (days) => { mem.schoolDays = days; } }),
      h('p.muted.small', null, 'Homework and other school-only tasks show on these days. A holiday switch is in Settings.')),
    err.el,
    actions(
      ui.button('Back', { kind: 'ghost', id: 'su-back', onClick: () => goStep(app, mem, 1) }),
      ui.button('Next', { id: 'su-next', type: 'submit' }))));
}

// ---------------------------------------------------------------------------
// Step 3: the task list
// ---------------------------------------------------------------------------

function taskRow(app, task, off) {
  return ui.row({
    icon: task.icon, title: taskName(task, app.state.settings), sub: taskWhen(task),
    end: ui.coins(coinsForward(task), { size: 'sm' }), class: off ? 'su-task is-off' : 'su-task',
  });
}

function stepThree(app, body, mem) {
  const state = app.state;
  const now = app.now();
  const named = setupPreview(state, { gentle: false, now });
  const gentle = setupPreview(state, { gentle: true, now });

  const choice = (isGentle, title, text, id) => {
    const on = !!mem.gentle === isGentle;
    const b = h('button.su-choice', { type: 'button', id, 'aria-pressed': on ? 'true' : 'false' },
      h('span.su-choice__mark', { 'aria-hidden': 'true' }, on ? ui.icon('check') : null),
      h('span.su-choice__main', null,
        h('span.su-choice__title', null, title),
        h('span.su-choice__text', null, text)));
    b.addEventListener('click', () => {
      if (!!mem.gentle === isGentle) return;
      mem.gentle = isGentle;
      app.rerender();
    });
    return b;
  };

  const onIds = mem.gentle ? GENTLE_TASKS : NAMED_TASKS;
  const on = tasksInOrder(state).filter((t) => onIds.includes(t.id));
  const later = mem.gentle ? GENTLE_NEXT.map((id) => findTask(state, id)).filter(Boolean) : [];
  const extras = EXTRAS_ORDER.map((id) => findTask(state, id)).filter(Boolean);
  const typical = mem.gentle ? gentle.typical : named.typical;

  body.append(form(() => goStep(app, mem, 4),
    ui.card({ class: 'su-card' },
      heading('The task list'),
      h('p.muted', null, 'Pick a starting list. You can switch tasks on and off, and add your own, at any time.'),
      h('div.su-choices', { role: 'group', 'aria-label': 'Starting list' },
        choice(false, 'My list', NAMED_TASKS.length + ' cards. About ' + ui.fmt(named.typical) + ' coins on a typical day.', 'su-list-mine'),
        choice(true, 'Gentle start', 'Six cards to begin with. About ' + ui.fmt(gentle.typical) + ' coins on a typical day. Add one a week.', 'su-list-gentle')),
      ui.note('A sunny day needs only 3 tasks, so a long list is never pass or fail. Every task pays at least 10 coins.', { icon: '☀️' })),
    ui.section('On from day one (' + on.length + ')', ui.list({ class: 'su-tasks' }, on.map((t) => taskRow(app, t, false)))),
    later.length
      ? ui.section('Add later, one a week', ui.list({ class: 'su-tasks' }, later.map((t) => taskRow(app, t, true))))
      : null,
    ui.section('Extras, off for now (' + extras.length + ')',
      h('p.muted.small', null, 'A suggested order for adding them, one a week.'),
      ui.list({ class: 'su-tasks' }, extras.map((t) => taskRow(app, t, true)))),
    h('p.muted.small', { id: 'su-typical' }, 'With this list a typical day is about ' + ui.fmt(typical) + ' coins. The shop on the next step is priced to match.'),
    actions(
      ui.button('Back', { kind: 'ghost', id: 'su-back', onClick: () => goStep(app, mem, 2) }),
      ui.button('Next', { id: 'su-next', type: 'submit' }))));
}

// ---------------------------------------------------------------------------
// Step 4: the starter shop
// ---------------------------------------------------------------------------

function stepFour(app, body, mem) {
  const err = formError('su-error');
  const pv = setupPreview(app.state, { gentle: !!mem.gentle, now: app.now() });
  const off = new Set(mem.rewardsOff || []);

  const rewardRow = (r, long) => {
    const input = h('input', { type: 'checkbox', role: 'switch', id: 'su-reward-' + r.id });
    input.checked = !off.has(r.id);
    input.addEventListener('change', () => {
      if (input.checked) off.delete(r.id);
      else off.add(r.id);
      mem.rewardsOff = [...off];
    });
    return h('div.su-reward', { dataset: { reward: r.id } },
      h('label.switch.su-reward__head', null,
        h('span.emoji.su-reward__icon', { 'aria-hidden': 'true' }, r.icon),
        h('span.switch__text', null, h('span.switch__label', null, r.name)),
        ui.coins(r.price, { size: 'sm' }),
        input, h('span.switch__track', { 'aria-hidden': 'true' })),
      h('p.su-reward__hint', null, estimateWords(r.estimate, long) + (long ? '' : ' of saving.')));
  };

  const finish = () => {
    err.clear();
    const result = app.commit((state) => finishSetup(state, {
      childName: mem.childName, friendName: mem.friendName, wake: mem.wake, lightsOut: mem.lightsOut,
      schoolDays: mem.schoolDays, gentle: !!mem.gentle, rewardsOff: mem.rewardsOff || [], now: app.now(),
    }));
    if (!result || !result.ok) {
      err.show(result && result.message);
      return;
    }
    mem.step = 5;
    window.scrollTo(0, 0);
    // The shell has asked the browser already; asking again only reads the answer, for the line on the last page.
    askToPersist().then((answer) => {
      mem.persist = answer;
      if (app.route.name === 'setup') app.rerender();
    });
  };

  const shelves = SHELVES.map((shelf) => {
    const list = pv.rewards.filter((r) => r.shelf === shelf.id && r.active !== false);
    if (!list.length) return null;
    return ui.section(shelf.label, h('div.list.su-rewards', null, list.map((r) => rewardRow(r, shelf.id !== 'today'))));
  });
  const hats = pv.rewards.filter((r) => r.shelf === 'hat' && r.active !== false);

  body.append(form(finish,
    ui.card({ class: 'su-card' },
      heading('The starter shop'),
      h('p.muted', null, 'Tick through it together. Switch off anything you would not give. Prices and rewards can be changed later.'),
      h('p.bold', { id: 'su-shop-typical' }, 'At about ' + ui.fmt(pv.typical) + ' coins a day:')),
    shelves,
    hats.length
      ? ui.section('In the app',
        ui.list(ui.row({
          icon: '🐾', title: 'His pet: food, colours, hats, rooms and toys',
          sub: 'His at once, from 10 coins. Small swaps that need no grown-up.', end: ui.coins(10, { size: 'sm' }),
        })))
      : null,
    ui.note('Rewards here are time together, small choices and now and then a meal he picks. No later bedtimes are suggested.', { icon: '🎟️' }),
    err.el,
    actions(
      ui.button('Back', { kind: 'ghost', id: 'su-back', onClick: () => goStep(app, mem, 3) }),
      ui.button('Finish setup', { id: 'su-finish', type: 'submit' }))));
}

// ---------------------------------------------------------------------------
// After setup: hand over, install help
// ---------------------------------------------------------------------------

function drawDone(app, root) {
  const state = app.state;
  const mem = memOf(app);
  const name = (state.settings.childName || '').trim();
  const who = name || 'him';
  const tasksOn = state.tasks.filter((t) => t.active && t.stage === 'earning').length;
  const typical = typicalDay(state, app.now());
  const night = isGoodnight(state.settings, app.now());
  const body = ui.page(app, root, { kind: 'parent', title: 'All set', done: false, class: 'su-page' });
  window.setTimeout(() => {
    const title = document.getElementById('su-title');
    if (title && app.route.name === 'setup' && mem.step === 5 && !mem.focused) {
      mem.focused = true;
      try { title.focus({ preventScroll: true }); } catch (err) { /* not needed */ }
    }
  }, 0);

  body.append(ui.card({ tint: true, class: 'su-card', id: 'su-done' },
    h('h2.h2.su-title', { id: 'su-title', tabindex: '-1' }, (app.kids.several() && name ? name : 'Louis Task') + ' is ready'),
    h('p', null, ui.plural(tasksOn, 'task') + ' on. A typical day is about ' + ui.fmt(typical) + ' coins.'),
    h('p', null, 'Tell ' + who + ': a good day is about ' + ui.fmt(typical) + ' coins.')));

  if (!state.meta.welcomeDone) {
    body.append(ui.card({ title: 'Hand over to ' + who, class: 'su-card', id: 'su-handover' },
      h('p', null, 'His welcome takes about a minute: he picks a monster, names it, picks a colour and a goal.'),
      night ? ui.note('It is Goodnight time now. "Start now" opens his screens for 10 minutes all the same.', { icon: '🌙' }) : null,
      h('div.btn-row', null,
        ui.button('Start his welcome now', {
          id: 'su-start', icon: '👋',
          onClick: () => {
            // "A grown-up is here" is switched on so the welcome also works in the evening and with the shop shut.
            if (!app.parent.startPreview()) app.go('#/today');
          },
        }),
        ui.button('Leave it for the morning', {
          kind: 'ghost', id: 'su-later',
          onClick: () => {
            app.toast('The welcome will be waiting when he first opens the app.');
            app.go('#/parent');
          },
        })),
      h('p.muted.small', null, 'A banner says "A grown-up is here" while his screens are open from here. It ends by itself after 10 minutes.')));
  } else {
    body.append(ui.card({ title: 'Setup is finished', class: 'su-card' },
      h('p', null, 'Everything can be changed in the grown-up area.'),
      h('div', null, ui.button('Go to Grown-ups', { id: 'su-home', onClick: () => app.go('#/parent') }))));
  }

  if (app.kids.several()) return undefined;             // the rest was said when the first child was set up

  const keep = mem.persist;
  const inSafari = install.shouldAddFirst();
  body.append(ui.card({ title: 'Keep it on this device', class: 'su-card', id: 'su-install' },
    installHelp(app),
    keep && keep.persisted
      ? ui.note('This browser has agreed to keep the app\'s data.', { icon: '✅' })
      : h('p.muted.small', null, inSafari
        ? 'Safari can clear a web page\'s data after 7 days without a visit. That is one more reason to use the Home Screen app, and to export a backup now and then.'
        : 'A browser can clear a web page\'s data when the device runs low on room. Installing the app helps, and so does a backup now and then (Settings, Backup).'),
    ui.note('Write the recovery word down. To use more than one device, switch on sync in Settings.', { icon: '📝', line: true })));
  return watchInstall(app);
}

export function render(app, root) {
  if (app.state.meta && app.state.meta.setupDone) return drawDone(app, root);
  const mem = memOf(app);
  if (!(mem.step >= 1 && mem.step <= 4)) mem.step = 1;
  const body = ui.page(app, root, {
    kind: 'parent', title: another(app) ? 'Add a child' : 'Set up Louis Task', done: false, class: 'su-page',
    back: mem.step > 1 ? () => goStep(app, mem, mem.step - 1) : another(app) ? () => app.kids.cancel() : null,
  });
  body.append(stepsBar(mem.step, another(app) && hasPin(app.state) ? 'Names' : STEP_NAMES[0]));
  [stepOne, stepTwo, stepThree, stepFour][mem.step - 1](app, body, mem);
  return undefined;
}
