// Louis Task: the task sheet. It slides up from a card on Today.
// Not a route: today.js and timer.js import what they need from here.
//   openTaskSheet(app, taskId)     the sheet for one of today's cards or Fun tiles
//   openFocusSheet(app, opts)      the start sheet of the Focus timer
//   openRuleSheet()                the three-picture rule behind "?"
//   doneButtons(opts), askHeader() the two equal buttons and their "?"
//   startTimerFor(app, taskId, o)  start (or reopen) a timer and go to the timer screen

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import * as rules from '../rules.js';
import { planFor } from '../goals.js';
import { SKIP_REASONS, FOCUS_ACTIVITIES, isScheduled } from '../defaults.js';
import { addDays } from '../time.js';

const FACES = ['tired', 'tricky', 'no-time'];

function todayMem(app) {
  return app.mem.today || (app.mem.today = { more: {} });
}

/** During Goodnight: has a grown-up opened the app, or is a timer from that time still going? */
function isOpen(app) {
  return app.parent.preview || rules.startedAtNight(app.state);
}

function findCard(app, taskId) {
  const view = rules.dayView(app.state, null, app.now(), { open: isOpen(app) });
  const card = view.cards.concat(view.fun).find((c) => c.taskId === taskId) || null;
  return { view, card };
}

/** Where a card is on the page now (for coins that fly from it), or null. */
export function rectOfTask(taskId) {
  try {
    for (const el of document.querySelectorAll('#app [data-task]')) {
      if (el.dataset.task === String(taskId)) return el.getBoundingClientRect();
    }
  } catch (err) { /* no card on the page */ }
  return null;
}

/** Draws a sheet's contents again and keeps the keyboard focus where it was (or at least inside the sheet). */
function redrawKeepingFocus(sheet, draw) {
  if (!sheet.el.isConnected) return;
  const active = document.activeElement;
  const inside = !!active && sheet.el.contains(active);
  const id = inside ? active.id : '';
  draw();
  if (!inside || !sheet.el.isConnected) return;
  let next = null;
  if (id) {
    for (const el of sheet.el.querySelectorAll('[id]')) {
      if (el.id === id && !el.disabled) next = el;
    }
  }
  try {
    (next || sheet.el).focus({ preventScroll: true });
  } catch (err) { /* focus is a nicety */ }
}

function stamp(name, className) {
  return ui.h('span', { class: ['td-stamp', className], 'aria-hidden': 'true', html: ui.artMarkup(name) });
}

/**
 * The two equal buttons that end every must-do.
 * doneButtons({ onPick(how), disabled, idPrefix }) where how is 'solo' or 'reminded'.
 */
export function doneButtons(opts) {
  const o = opts || {};
  const prefix = o.idPrefix || 'td-done';
  const make = (how, label, kind, art) => {
    const b = ui.h('button', {
      type: 'button', class: ['btn', `btn--${kind}`, 'td-done__btn'], id: `${prefix}-${how}`, dataset: { how },
    }, stamp(art, 'td-done__stamp'), ui.h('span.btn__label', null, label));
    if (o.disabled) b.disabled = true;
    b.addEventListener('click', () => {
      if (typeof o.onPick === 'function') o.onPick(how, b);
    });
    return b;
  };
  return ui.h('div.td-done', { role: 'group', 'aria-label': 'How did it go?' },
    make('solo', 'I did it by myself', 'gold', 'starSvg'),
    make('reminded', 'Someone reminded me', 'primary', 'tickSvg'));
}

/** The round "?" that opens the rule. */
export function helpButton(id) {
  const help = ui.h('button.td-help', { type: 'button', 'aria-label': 'What do the two buttons mean?', id: id || 'td-help' },
    ui.h('span.td-help__face', { html: ui.iconMarkup('help') }));
  help.addEventListener('click', () => openRuleSheet());
  return help;
}

/** "How did it go?" with the "?" that opens the rule. */
export function askHeader(text, id) {
  return ui.h('div.td-ask', null, ui.h('span.td-ask__text', null, text || 'How did it go?'), helpButton(id));
}

/** The rule, always behind "?": three pictures. */
export function openRuleSheet() {
  const pic = (icon, words, art, label) => ui.h('li.td-rule__pic', null,
    ui.h('span.td-rule__icon.emoji', { 'aria-hidden': 'true' }, icon),
    ui.h('span.td-rule__words', null, words),
    ui.h('span.td-rule__means', null, stamp(art, 'td-rule__stamp'), ui.h('span', null, label)));
  return ui.sheet({
    title: 'By myself, or a reminder?',
    class: 'td-rule',
    body: [
      ui.h('ul.td-rule__pics', null,
        pic('💭', 'I remembered', 'starSvg', 'By myself'),
        pic('📋', 'I looked at my list', 'starSvg', 'By myself'),
        pic('🗣️', 'A grown-up told me to', 'tickSvg', 'Reminder')),
      ui.h('p.td-rule__text', null,
        '"By myself" means I remembered, or I looked at my list. "Reminder" means a grown-up told me to.'),
      ui.h('p.td-rule__same', null, ui.svg(ui.artMarkup('coinSvg'), 'td-rule__coin'), 'Both give the same coins.'),
    ],
    actions: [{ label: 'OK', id: 'td-rule-ok' }],
  });
}

/**
 * Starts the timer for a task (or reopens the one that is running) and goes to the timer screen.
 * opts: activity (focus only), replace, onStarted().
 */
export function startTimerFor(app, taskId, opts) {
  const o = opts || {};
  audio.unlock();
  const result = app.commit((s) => rules.startTimer(s, {
    taskId, activity: o.activity || undefined, now: app.now(), replace: !!o.replace, open: app.parent.preview,
  }), { silent: true });
  if (result.ok) {
    if (app.mem.timer) {
      app.mem.timer.result = null;
      app.mem.timer.ask = null;
    }
    if (typeof o.onStarted === 'function') o.onStarted();
    if (app.route.name === 'timer') app.rerender();
    else app.go('#/timer');
    return result;
  }
  if (result.error === 'timer-running' && result.running) {
    const running = rules.timerView(app.state, app.now());
    // A session that has already earned its coins is never thrown away from here.
    const earned = !!running && running.type === 'music' && running.miniReached;
    ui.sheet({
      title: 'Another timer is running',
      class: 'td-sheet',
      body: [ui.h('p', { id: 'td-other-words' }, earned
        ? `${running.name} has earned its coins. Finish that one first.`
        : `${running ? running.name : 'A timer'} is still going.`)],
      actions: [
        {
          label: 'Go to that timer', icon: '⏱️', id: 'td-other-open',
          onClick: () => {
            if (typeof o.onStarted === 'function') o.onStarted();
            app.go('#/timer');
          },
        },
        earned ? null : {
          label: 'Stop it and start this one', kind: 'ghost', id: 'td-other-replace',
          onClick: () => { startTimerFor(app, taskId, Object.assign({}, o, { replace: true })); },
        },
      ],
    });
    return result;
  }
  app.toast(result.message);
  return result;
}

function fact(icon, label, text) {
  return ui.h('div.td-fact', null,
    ui.h('span.td-fact__icon.emoji', { 'aria-hidden': 'true' }, icon),
    ui.h('div.td-fact__main', null, ui.h('span.td-fact__label', null, label), ui.h('span.td-fact__text', null, text)));
}

/** Will this card be on tomorrow's list too? */
function backTomorrow(app, card) {
  return isScheduled(app.state, card.task, addDays(rules.today(app.state, app.now()), 1));
}

function statusLine(app, card) {
  if (card.status === 'solo') return ['starSvg', 'You did this by yourself today.'];
  if (card.status === 'reminded') return ['tickSvg', 'Done today, with a reminder.'];
  if (card.status === 'done') return ['tickSvg', 'Done today.'];
  if (card.status === 'pending') return ['coinSvg', 'On its way. A grown-up will take a look.'];
  if (card.status === 'skipped') return ['leafSvg', `Not today: ${card.skip ? card.skip.label : 'folded away'}.${backTomorrow(app, card) ? ' It will be here tomorrow.' : ''}`];
  if (card.status === 'nextDay') return [null, 'You can collect this one tomorrow.'];
  return null;
}

function isPlayTask(card) {
  return card.taskId === 'play' || String((card.task && card.task.name) || '').includes('{friend}');
}

function focusActivityFor(card) {
  if (card.mode === 'check' || card.taskId === 'maths' || card.taskId === 'english') return 'homework';
  if (card.taskId === 'read') return 'reading';
  return null;
}

/** "I have already done it": the way past a timer for something he did without it. */
export function alreadyButton(onClick) {
  return ui.button('I have already done it', { kind: 'ghost', icon: '✅', block: true, id: 'td-already', onClick });
}

/**
 * Opens the sheet for one of today's cards. Returns the sheet, or null when the task is not on today's list.
 * opts.already: open it at "I have already done it" (from the timer screen).
 */
export function openTaskSheet(app, taskId, opts) {
  const first = findCard(app, taskId).card;
  if (!first) return null;
  const local = { mode: opts && opts.already ? 'already' : 'main', job: null, variant: null };
  const sheet = ui.sheet({ title: first.name, class: 'td-sheet', label: first.name });
  sheet.el.dataset.sheetTask = String(taskId);

  const redraw = () => redrawKeepingFocus(sheet, draw);

  function tick(how, more) {
    const from = rectOfTask(taskId);
    const onTimer = app.route.name === 'timer';
    if (!onTimer) todayMem(app).fresh = taskId;
    const result = app.commit((s) => rules.completeTask(s, Object.assign({ taskId, how, job: local.job || undefined, now: app.now() }, more)), { silent: onTimer });
    if (!result.ok) {
      app.toast(result.message);
      redraw();
      return;
    }
    sheet.close();
    if (onTimer) {
      // As after a timer: the coins land on Today.
      app.mem.pendingFx = { events: result.events, taskId, at: Date.now() };
      app.go('#/today');
      return;
    }
    if (result.events && result.events.length) app.celebrate(result.events, { from, onClose: backToCard });
    else backToCard();
  }

  /** The keyboard focus goes back to the card, once whatever lies over it has gone. */
  function backToCard() {
    const el = ui.reachable(document.getElementById(`td-card-${taskId}`) || document.getElementById(`td-fun-${taskId}`));
    if (!el || ui.hasOpenLayer()) return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) { /* focus is a nicety */ }
  }

  function skip(reason) {
    const result = app.commit((s) => rules.skipTask(s, { taskId, reason, now: app.now() }));
    if (!result.ok) {
      app.toast(result.message);
      redraw();
      return;
    }
    sheet.close();
    app.toast(reason === 'none-set' ? 'OK. Nothing set today.' : backTomorrow(app, findCard(app, taskId).card) ? 'OK. It will be here tomorrow.' : 'OK. Not today.');
    if (result.events && result.events.length) app.celebrate(result.events, { onClose: backToCard });
    else backToCard();
  }

  function unfold() {
    const result = app.commit((s) => rules.unskipTask(s, { taskId, now: app.now() }));
    if (!result.ok) app.toast(result.message);
    redraw();
  }

  function undo(card) {
    const result = app.commit((s) => rules.undoTick(s, { tickId: card.undo.tickId, now: app.now() }));
    if (!result.ok) {
      app.toast(result.message);
      redraw();
      return;
    }
    sheet.close();
    app.toast('Undone. The card is back.');
  }

  function setStep(card, index) {
    const n = index < card.steps.done ? index : index + 1;
    const result = app.commit((s) => rules.setSteps(s, { taskId, n }));
    if (!result.ok) app.toast(result.message);
    else if (n > card.steps.done) audio.done();
    redraw();
  }

  function drawSkip(card) {
    const faces = SKIP_REASONS.filter((r) => FACES.includes(r.id) || (r.id === 'none-set' && card.allowNoneSet));
    const grid = ui.h('div.td-faces', { role: 'group', 'aria-label': 'Why not today?' });
    for (const face of faces) {
      const b = ui.h('button.td-face', { type: 'button', id: `td-face-${face.id}`, dataset: { reason: face.id } },
        ui.h('span.td-face__icon.emoji', { 'aria-hidden': 'true' }, face.icon),
        ui.h('span.td-face__label', null, face.label));
      b.addEventListener('click', () => skip(face.id));
      grid.append(b);
    }
    // His own plan for a day like this (goals.js), for a task that belongs to one of his goals. Said once, and no more.
    const plan = planFor(app.state, taskId);
    sheet.body.replaceChildren(...[
      plan ? ui.h('p.td-sheet__plan', { id: 'td-plan' }, ui.emoji('💡'), ' Your plan for a hard day: ', ui.h('b', null, plan)) : null,
      ui.h('p.td-sheet__lead', null, 'Not today? Pick a face.'),
      grid,
      ui.h('p.td-sheet__quiet', null, 'No coins this time, and nothing is lost. You can unfold it later today.'),
    ].filter(Boolean));                                      // the browser would write a missing part as the word "null"
    sheet.actions.replaceChildren(ui.button('Back', {
      kind: 'ghost', id: 'td-skip-back',
      onClick: () => {
        local.mode = 'main';
        redraw();
      },
    }));
  }

  /** How it went, for the whole time or, with one tap more, for a mini. */
  function drawAlready(card) {
    const t = card.timer;
    const lengths = t.type === 'music' && t.miniCoins !== t.fullCoins;
    const pick = (how) => tick(how, { already: true, variant: t.type === 'music' ? local.variant || 'full' : undefined });
    const body = [];
    if (lengths) {
      // The whole time, unless he says otherwise.
      const mini = local.variant === 'mini';
      const say = (minutes, coins) => `${ui.plural(minutes, 'minute', 'minutes')}: ${ui.coinsText(coins)}`;
      body.push(ui.h('div.td-facts', null, fact(card.icon, mini ? 'A mini' : 'The whole time', mini ? say(t.miniMinutes, t.miniCoins) : say(t.fullMinutes, t.fullCoins))),
        ui.button(mini ? `No, it was the whole ${ui.plural(t.fullMinutes, 'minute', 'minutes')}` : `It was a mini (${say(t.miniMinutes, t.miniCoins)})`, {
          kind: 'link', id: mini ? 'td-length-full' : 'td-length-mini',
          onClick: () => {
            local.variant = mini ? 'full' : 'mini';
            redraw();
          },
        }));
    } else if (card.doneMeans) body.push(ui.h('div.td-facts', null, fact('✅', 'Done means', card.doneMeans)));
    const acts = ui.h('div.td-acts');
    if (card.kind === 'fun') {
      acts.append(ui.button('Done', { icon: '✅', big: true, block: true, id: 'td-done-fun', onClick: () => pick(null) }));
    } else {
      acts.append(askHeader('How did it go?', 'td-help'), doneButtons({ onPick: pick }));
    }
    acts.append(ui.button('Back', {
      kind: 'ghost', id: 'td-already-back',
      onClick: () => {
        if (opts && opts.already) {
          sheet.close();
          return;
        }
        local.mode = 'main';
        redraw();
      },
    }));
    sheet.body.replaceChildren(...body);
    sheet.actions.replaceChildren(acts);
  }

  function draw() {
    const { view, card } = findCard(app, taskId);
    if (!card) {
      sheet.close();
      return;
    }
    if (local.mode === 'skip' && card.canSkip) {
      drawSkip(card);
      return;
    }
    const canSay = card.status === 'todo' && !!card.timer && (card.canTick || card.needsTimer);
    if (local.mode === 'already' && canSay) {
      drawAlready(card);
      return;
    }
    local.mode = 'main';
    const fun = card.kind === 'fun';
    const todo = card.status === 'todo';
    const body = [];
    const acts = ui.h('div.td-acts');

    // Picture, coins and where it stands.
    let badge;
    if (card.status === 'pending') badge = ui.coins(card.paid, { pending: true, size: 'lg' });
    else if (fun) badge = ui.coins(card.paid || card.coins, { quiet: !card.tick, size: card.tick ? 'lg' : 'md' });
    else badge = ui.coins(card.paid || card.coins, { size: 'lg' });
    const meta = ui.h('div.td-sheet__meta', null, badge);
    if (todo && card.timer && card.timer.type === 'music' && card.timer.miniCoins !== card.timer.fullCoins) {
      meta.append(ui.h('span.td-sheet__mini', null, `or ${ui.fmt(card.timer.miniCoins)} for a mini`));
    }
    const status = statusLine(app, card);
    if (status) {
      meta.append(ui.h('p.td-sheet__status', { dataset: { status: card.status } },
        status[0] ? stamp(status[0], 'td-sheet__stamp') : ui.h('span.emoji', { 'aria-hidden': 'true' }, '🌙'),
        ui.h('span', null, status[1])));
    }
    body.push(ui.h('div.td-sheet__top', null,
      ui.h('span.td-sheet__pic.emoji', { 'aria-hidden': 'true' }, card.icon), meta));

    const facts = ui.h('div.td-facts');
    if (card.doneMeans) facts.append(fact('✅', 'Done means', card.doneMeans));
    if (card.why) facts.append(fact('💡', 'Why', card.why));
    if (card.note) facts.append(fact('📝', 'This week', card.note));
    if (card.job) facts.append(fact('🧹', 'My job', card.job));
    if (facts.childNodes.length) body.push(facts);

    let ready = true;          // every step ticked and a job picked
    let hint = '';
    if (todo && card.steps && card.steps.total > 0) {
      const steps = ui.h('div.td-steps', { role: 'group', 'aria-label': 'Steps' });
      for (let i = 0; i < card.steps.total; i += 1) {
        const on = i < card.steps.done;
        const label = card.steps.labels[i] || `Step ${i + 1}`;
        const b = ui.h('button.td-step', {
          type: 'button', id: `td-step-${i + 1}`, 'aria-pressed': on ? 'true' : 'false', class: on ? 'is-on' : null,
        }, ui.h('span.td-step__box', { 'aria-hidden': 'true', html: on ? ui.iconMarkup('check') : '' }),
        ui.h('span.td-step__label', null, label));
        b.addEventListener('click', () => setStep(card, i));
        steps.append(b);
      }
      body.push(ui.h('div.td-block', null,
        ui.h('p.td-block__title', null, `Tick each step: ${card.steps.done} of ${card.steps.total}`), steps));
      if (card.steps.done < card.steps.total) {
        ready = false;
        hint = 'Tick each step first.';
      }
    }
    if (todo && card.jobs && card.jobs.length && !card.timer) {
      if (local.job && !card.jobs.includes(local.job)) local.job = null;
      const jobs = ui.h('div.td-jobs', { role: 'group', 'aria-label': 'Pick a job' });
      card.jobs.forEach((job, i) => {
        jobs.append(ui.chip(job, {
          on: local.job === job, id: `td-job-${i + 1}`,
          onClick: () => {
            local.job = local.job === job ? null : job;
            redraw();
          },
        }));
      });
      body.push(ui.h('div.td-block', null, ui.h('p.td-block__title', null, 'Pick one job'), jobs));
      if (!local.job) {
        ready = false;
        hint = hint || 'Pick a job first.';
      }
    }

    const focusFor = todo ? focusActivityFor(card) : null;
    if (focusFor && view.focus && view.focus.canStart) {
      body.push(ui.button(view.focus.running ? 'Open the Focus timer' : 'Use the Focus timer', {
        kind: 'link', icon: '👀', id: 'td-sheet-focus', class: 'td-sheet__focus',
        onClick: () => {
          sheet.close();
          if (view.focus.running) app.go('#/timer');
          else openFocusSheet(app, { activity: focusFor });
        },
      }));
    }

    // What can be done now.
    if (todo && card.timer) {
      const running = card.timer.running;
      const label = running
        ? (card.timer.finished && card.timer.type === 'brush' ? 'Timer finished: open it' : 'Open the timer')
        : (card.timer.type === 'brush' ? `Start the ${Math.round(card.timer.seconds / 60) || 2}-minute timer` : 'Start the timer');
      acts.append(ui.button(label, {
        icon: '⏱️', big: true, block: true, id: 'td-start',
        onClick: () => startTimerFor(app, taskId, { onStarted: () => sheet.close() }),
      }));
      if (card.timer.type === 'music') {
        acts.append(ui.h('p.td-acts__hint', null,
          card.timer.miniMinutes < card.timer.fullMinutes
            ? `The full ${ui.fmt(card.timer.fullMinutes)} minutes, or a mini from ${ui.fmt(card.timer.miniMinutes)}.`
            : `${ui.plural(card.timer.fullMinutes, 'minute', 'minutes')} in all.`));
      }
      if (canSay) {
        acts.append(alreadyButton(() => {
          local.mode = 'already';
          redraw();
        }));
      }
    } else if (todo && fun) {
      acts.append(ui.button(isPlayTask(card) ? 'We played' : 'Done', {
        icon: '✅', big: true, block: true, id: 'td-done-fun', disabled: !card.canTick || !ready,
        onClick: () => tick(null),
      }));
      if (card.canTick && !ready && hint) acts.append(ui.h('p.td-acts__hint', { id: 'td-hint' }, hint));
    } else if (todo) {
      acts.append(doneButtons({ disabled: !card.canTick || !ready, onPick: (how) => tick(how) }));
      if (card.canTick && !ready && hint) acts.append(ui.h('p.td-acts__hint', { id: 'td-hint' }, hint));
    }
    if (todo && !card.canTick && !card.needsTimer && !card.timer && card.blocked) {
      acts.append(ui.h('p.td-acts__hint', null, rules.MESSAGES[card.blocked] || 'This one cannot be ticked now.'));
    }
    if (card.status === 'skipped' && card.canUnskip) {
      acts.append(ui.button('Unfold it', { icon: '🍃', big: true, block: true, id: 'td-unfold', onClick: unfold }));
    }
    if (card.undo && card.undo.offered) {
      acts.append(ui.button('Oops, undo', { kind: 'ghost', icon: '↩️', block: true, id: 'td-sheet-undo', onClick: () => undo(card) }));
    }
    // Underneath: the small "Not today" link, and "?" for the rule beside the two answers.
    const foot = ui.h('div.td-acts__foot');
    if (todo && card.canSkip && !fun) {
      foot.append(ui.button('Not today', {
        kind: 'link', id: 'td-not-today', class: 'td-acts__skip',
        onClick: () => {
          local.mode = 'skip';
          redraw();
        },
      }));
    }
    if (todo && !fun && !card.timer) foot.append(helpButton('td-help'));
    if (foot.childNodes.length) acts.append(foot);

    sheet.body.replaceChildren(...body);
    if (acts.childNodes.length) sheet.actions.replaceChildren(acts);
    else sheet.actions.replaceChildren();
  }

  draw();
  return sheet;
}

/**
 * The start sheet of the Focus timer: what it is, one optional tap for what he is doing, and Start.
 * opts.activity preselects 'homework', 'reading' or 'screen'.
 */
export function openFocusSheet(app, opts) {
  const local = { activity: (opts && opts.activity) || null };
  const sheet = ui.sheet({ title: 'Focus timer', class: 'td-sheet td-sheet--focus' });

  function already() {
    const { focus } = rules.dayView(app.state, null, app.now(), { open: isOpen(app) });
    const onTimer = app.route.name === 'timer';
    const result = app.commit((s) => rules.focusAlready(s, { taskId: focus && focus.taskId, now: app.now(), open: isOpen(app) }), { silent: onTimer });
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    sheet.close();
    if (onTimer) {
      app.mem.pendingFx = { events: result.events, taskId: focus.taskId, at: Date.now() };
      app.go('#/today');
    } else app.celebrate(result.events);
  }

  function draw() {
    if (!sheet.el.isConnected) return;
    const view = rules.dayView(app.state, null, app.now(), { open: isOpen(app) });
    const f = view.focus;
    if (!f) {
      sheet.close();
      return;
    }
    const means = f.minutes === 20 && f.lookSeconds === 20 && f.doneMeans
      ? f.doneMeans
      : `${f.minutes} minutes of work, then ${f.lookSeconds} seconds looking far away.`;
    const body = [];
    body.push(ui.h('div.td-sheet__top', null,
      ui.h('span.td-sheet__pic.emoji', { 'aria-hidden': 'true' }, f.icon || '👀'),
      ui.h('div.td-sheet__meta', null,
        f.coinsLeft ? ui.coins(f.coins, { size: 'lg' }) : null,
        eyeDots(f),
        ui.h('p.td-sheet__status', null, f.coinsLeft
          ? `${f.paid} of ${f.cap} eye breaks today`
          : 'Coins for this are done for today. The timer still works.'))));
    const facts = ui.h('div.td-facts');
    facts.append(fact('✅', 'Done means', means));
    if (f.why) facts.append(fact('💡', 'Why', f.why));
    facts.append(fact('🔔', 'When it chimes', 'Look far away within 10 minutes.'));
    body.push(facts);

    if (!f.running) {
      const chips = ui.h('div.td-kinds', { role: 'group', 'aria-label': 'What are you doing?' });
      for (const a of FOCUS_ACTIVITIES) {
        chips.append(ui.chip(a.label, {
          icon: a.icon, on: local.activity === a.id, id: `td-activity-${a.id}`,
          onClick: () => {
            local.activity = local.activity === a.id ? null : a.id;
            redrawKeepingFocus(sheet, draw);
          },
        }));
      }
      body.push(ui.h('div.td-block', null, ui.h('p.td-block__title', null, 'What are you doing? (You can skip this.)'), chips));
    }

    const acts = ui.h('div.td-acts');
    if (f.running) {
      acts.append(ui.button('Open the timer', {
        icon: '⏱️', big: true, block: true, id: 'td-start',
        onClick: () => {
          sheet.close();
          app.go('#/timer');
        },
      }));
    } else if (f.canStart) {
      acts.append(ui.button(`Start ${f.minutes} minutes`, {
        icon: '⏱️', big: true, block: true, id: 'td-start',
        onClick: () => startTimerFor(app, f.taskId, { activity: local.activity, onStarted: () => sheet.close() }),
      }));
    } else {
      acts.append(ui.h('p.td-acts__hint', null, 'The Focus timer is for the daytime.'));
    }
    if (f.canStart && f.coinsLeft) acts.append(alreadyButton(already));
    sheet.body.replaceChildren(...body);
    sheet.actions.replaceChildren(acts);
  }

  draw();
  return sheet;
}

/** The eye dots: one for each paid session today, small ones for extras. */
export function eyeDots(focus) {
  const f = focus || { dots: [], extra: 0 };
  const dots = ui.h('span.td-eyes', { 'aria-hidden': 'true' });
  for (const on of f.dots || []) dots.append(ui.h('span', { class: ['td-eye', on && 'is-on'] }));
  for (let i = 0; i < Math.min(8, f.extra || 0); i += 1) dots.append(ui.h('span.td-eye.td-eye--extra'));
  return dots;
}

/** tasksheet.js is not a route. If it is ever asked to draw a page, it sends the person to Today. */
export function render(app, root) {
  const body = ui.page(app, root, { title: 'Today', back: '#/today' });
  body.append(ui.empty({
    icon: '📋', title: 'Pick a card on Today',
    action: ui.button('Go to Today', { href: '#/today' }),
  }));
}
