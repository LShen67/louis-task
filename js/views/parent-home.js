// Louis Task: grown-ups' Home, the daily job.
// The waiting list ("Approve all", "Not yet"), tickets to give or hand back, wishes to price or decline,
// today's digest with one sentence to say out loud, coins to add or give as a bonus, flags, "Open his screens now", links and "Lock".

import * as ui from '../ui.js';
import { GROWNUP_BONUS_CHOICES, LIMITS, MAX_GIFT } from '../defaults.js';
import {
  today, waitingList, approve, approveAll, notYet, canTickAgain, bonusReasons, grownupBonus, grownupBonusWeek,
  addCoins, lastAdded, takeBackAdded, correctableList,
} from '../rules.js';
import { shopView } from '../shop.js';
import { potOf } from '../levels.js';
import { goalsView, untickStep, unclaimStep, talkView, talked } from '../goals.js';
import { tickAndTell, openNote } from './parent-goals.js';
import { digest, flags, reportDue } from '../insight.js';
import { openReport, openUndoEntry } from './parent-week.js';
import { addDays, isGoodnight } from '../time.js';
import { formError, reasonPicker, item, priceControl } from './pinpad.js';
import { ticketItem, wishItem } from './parent-rewards.js';
import { exportBackup } from './parent-settings.js';
import { syncNote } from './parent-sync.js';

const { h } = ui;

const FLAG_ICONS = {
  graduate: '🏅', hard: '🪜', ticket: '🎟️', backup: '💾', clock: '🕰️', economy: '⚖️', bonus: '🎁', busy: '📋',
};
const FLAG_LINKS = {
  graduate: ['#/parent/tasks', 'Open Tasks'], hard: ['#/parent/tasks', 'Open Tasks'], busy: ['#/parent/tasks', 'Open Tasks'],
  backup: ['#/parent/settings?more=1', 'Open Settings'], clock: ['#/parent/settings', 'Open Settings'],
  economy: ['#/parent/rewards', 'Open Rewards'],
};

function howWords(how) {
  if (how === 'solo') return 'He said: by myself';
  if (how === 'reminded') return 'He said: someone reminded me';
  return '';
}

// ---------------------------------------------------------------------------
// The waiting list
// ---------------------------------------------------------------------------

function openNotYet(app, entry) {
  const note = ui.textInput({ id: 'notyet-note', maxLength: LIMITS.note, placeholder: 'For example: two questions left' });
  const err = formError('notyet-error');
  const again = () => canTickAgain(app.state, { taskId: entry.taskId, day: entry.day, now: app.now() });
  ui.sheet({
    title: 'Not yet', parent: true,
    body: [
      h('div.pa-wishline', null, h('span.emoji', { 'aria-hidden': 'true' }, entry.icon), h('span.bold', null, entry.name)),
      h('p', { id: 'notyet-words' }, again()
        ? 'The card goes back to to-do. Nothing is taken away, and he can tick it again when it is finished.'
        : 'Nothing is taken away, but it is too late now for him to tick this one again himself. When it is finished, add it for him in Week, under "Fix a day", within 7 days. He then gets his full coins.'),
      ui.field('A short note for him (optional)', note),
      err.el,
    ],
    actions: [
      {
        label: 'Send it back', id: 'notyet-save',
        onClick: () => {
          const result = app.commit((state) => notYet(state, { tickId: entry.tickId, note: note.value, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast(again() ? 'Sent back. No coins this time, and no fine.' : 'Not yet, and no fine. When it is finished, add it in Week, under "Fix a day".');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

function waitingCard(app, day) {
  const state = app.state;
  const list = waitingList(state);
  const card = ui.card({ title: 'Waiting for a grown-up', id: 'home-waiting' });
  if (!list.length) {
    card.append(h('p.muted', { id: 'home-waiting-none' }, 'Nothing is waiting. Cards that a grown-up checks show up here.'));
    return card;
  }
  const total = list.reduce((sum, e) => sum + (Number(e.coins) || 0), 0);
  card.append(h('div.list.pa-list--flat', null, list.map((entry) => item({
    icon: entry.icon, title: entry.name, dataset: { tick: entry.tickId },
    sub: [ui.relDay(entry.day, day), howWords(entry.how)].filter(Boolean).join(' · '),
    end: ui.coins(entry.coins, { size: 'sm', pending: true }),
    actions: [
      ui.button('Not yet', { kind: 'ghost', small: true, id: 'home-notyet-' + entry.tickId, onClick: () => openNotYet(app, entry) }),
      list.length > 1 ? ui.button('Approve', {
        kind: 'ghost', small: true, id: 'home-approve-' + entry.tickId,
        onClick: () => {
          ui.tapShield();                      // the next one moves up under the finger: a double tap is one approval
          const result = app.commit((s) => approve(s, { tickId: entry.tickId, now: app.now() }));
          if (result && result.ok) app.toast('Approved. ' + ui.coinsText(entry.coins) + ' are his.');
          else app.toast((result && result.message) || 'That did not work.');
        },
      }) : null,
    ],
  }))));
  card.append(ui.button(list.length > 1 ? 'Approve all (' + list.length + ')' : 'Approve', {
    id: 'home-approve-all', icon: ui.icon('check'), block: true,
    onClick: () => {
      ui.tapShield();
      const result = app.commit((s) => approveAll(s, { now: app.now() }));
      if (result && result.ok) app.toast('Approved. ' + ui.coinsText(total) + ' land on his screen when he next opens the app.');
      else app.toast((result && result.message) || 'That did not work.');
    },
  }));
  if (state.settings.autoApprove !== false) {
    card.append(h('p.muted.small', null, 'If nobody checks, the coins land by themselves at wake-up time the next morning.'));
  }
  return card;
}

// ---------------------------------------------------------------------------
// Tickets and wishes (shown only when something is there)
// ---------------------------------------------------------------------------

function ticketsCard(app, view) {
  const waiting = view.tickets.waiting;
  if (!waiting.length) return null;
  return ui.card({ title: 'Tickets to honour', id: 'home-tickets' },
    h('div.list.pa-list--flat', null, waiting.map((t) => ticketItem(app, t))),
    h('p.muted.small', null, 'Tap "Given" once he has had the reward. Until then a ticket can be handed back for all its coins.'));
}

function wishesCard(app, view) {
  const open = view.wishes.filter((w) => w.state === 'open');
  if (!open.length) return null;
  return ui.card({ title: 'Wishes', id: 'home-wishes' },
    h('div.list.pa-list--flat', null, open.map((w) => wishItem(app, w))));
}

// ---------------------------------------------------------------------------
// The digest
// ---------------------------------------------------------------------------

function markFor(entry) {
  if (entry.status === 'solo') return [ui.art('starSvg'), 'by himself'];
  if (entry.status === 'reminded') return [ui.art('tickSvg'), 'with a reminder'];
  if (entry.status === 'pending') return [ui.svg(ui.artMarkup('coinSvg', { outline: true }), 'art--coin'), 'waiting for you'];
  if (entry.kind === 'focus') return [h('span.pa-dot', { 'aria-hidden': 'true' }), entry.count === 1 ? '1 eye break' : entry.count + ' eye breaks'];
  return [h('span.pa-dot', { 'aria-hidden': 'true' }), 'done'];
}

function digestCard(app, mem, day) {
  const which = mem.digest === 'yesterday' ? addDays(day, -1) : day;
  const isToday = which === day;
  const dg = digest(app.state, which);
  let sentence = dg.sentence;
  if (!isToday) {
    sentence = dg.did.length
      ? sentence.replace(/\bthis morning\b/g, 'yesterday morning').replace(/\btoday\b/g, 'yesterday')
      : 'Nothing was ticked yesterday. No need to mention it.';
  }
  const card = ui.card({ title: isToday ? "Today's digest" : "Yesterday's digest", id: 'home-digest' },
    ui.segmented({
      label: 'Which day', value: isToday ? 'today' : 'yesterday', class: 'pa-seg-day',
      options: [{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }],
      onChange: (v) => { mem.digest = v; app.rerender(); },
    }),
    h('div.pa-say', { id: 'home-sentence' },
      h('span.pa-say__label', null, dg.did.length ? 'One thing to say out loud' : 'For today'),
      h('p.pa-say__words', null, sentence)));

  if (dg.did.length) {
    const fixable = correctableList(app.state, app.now()).filter((e) => e.day === which);
    const waits = waitingList(app.state);
    // Undo for each task: the coins come back, or, while it waits for a check, there are none to take. Of eye breaks, the last one.
    const undo = (entry) => {
      const paid = fixable.find((e) => (entry.kind === 'focus' ? e.taskId === entry.taskId : e.tickId === entry.tickId));
      const waiting = paid ? null : waits.find((e) => e.tickId === entry.tickId);
      if (!paid && !waiting) return null;
      return ui.button('Undo', {
        kind: 'ghost', small: true, id: 'home-undo-' + entry.taskId, label: 'Undo ' + entry.name, class: 'pa-did__undo',
        onClick: () => (paid ? openUndoEntry(app, paid) : openNotYet(app, waiting)),
      });
    };
    card.append(h('ul.pa-did', { id: 'home-did' }, dg.did.map((entry) => {
      const [mark, words] = markFor(entry);
      return h('li.pa-did__row', null,
        h('span.emoji.pa-did__icon', { 'aria-hidden': 'true' }, entry.icon),
        h('span.pa-did__name', null, entry.name + (entry.variant === 'mini' ? ' (mini)' : '')),
        h('span.pa-did__how', null, h('span.pa-did__mark', { 'aria-hidden': 'true' }, mark), words),
        undo(entry));
    })));
  }
  if (dg.skipped.length) {
    card.append(h('div.stack.stack--tight', { id: 'home-skipped' },
      h('p.bold.small', null, 'Not today'),
      h('ul.pa-bullets.small', null, dg.skipped.map((s) => h('li', null, s.name + ': ' + s.label))),
      h('p.muted.small', null, '"Not today" costs nothing. It is here only so you know.')));
  }
  const bits = [ui.coinsText(dg.coins) + (isToday ? ' so far' : '')];
  if (dg.opens !== null) bits.push('he opened the app on the iPad ' + (dg.opens === 1 ? 'once' : ui.fmt(dg.opens) + ' times') + (dg.looks ? ' (' + ui.fmt(dg.looks) + ' just to look)' : ''));
  if (dg.sunny) bits.push('a sunny day');
  if (dg.restDay) bits.push('a rest day');
  card.append(h('p.muted.small', { id: 'home-digest-sum' }, bits.join(' · ')));
  return card;
}

// ---------------------------------------------------------------------------
// Bonus coins
// ---------------------------------------------------------------------------

function openBonus(app) {
  const now = app.now();
  const chips = bonusReasons(app.state, now).map((r) => ({ id: r.id, text: r.text, disabled: !r.offered, hint: 'used this week' }));
  let amount = GROWNUP_BONUS_CHOICES[0];
  const err = formError('bonus-error');
  const reason = reasonPicker({ idPrefix: 'bonus', max: LIMITS.reason, chips, placeholder: 'Or type the reason (up to 60 letters)' });
  const week = grownupBonusWeek(app.state, now);
  ui.sheet({
    title: 'Surprise bonus', parent: true,
    body: [
      h('p', null, 'For something he has already done. He sees the coins and your reason the next time he opens the app.'),
      ui.field('How many coins?', ui.segmented({
        label: 'How many coins', value: amount, class: 'pa-seg-bonus',
        options: GROWNUP_BONUS_CHOICES.map((n) => ({ value: n, label: String(n) })),
        onChange: (v) => { amount = v; },
      })),
      h('div.stack.stack--tight', null, h('span.field__label', null, 'Why? (needed)'), reason.el),
      h('p.muted.small', { id: 'bonus-week' }, week > 0
        ? 'Surprise coins so far this week: ' + ui.fmt(week) + '. Above 60 a week they start to crowd out the tasks.'
        : 'Keep surprises rare, so tasks stay the main way to earn.'),
      err.el,
    ],
    actions: [
      {
        label: 'Give the coins', kind: 'gold', id: 'bonus-save',
        onClick: () => {
          const why = reason.get();
          if (!why) {
            err.show('Say why first.');
            return false;
          }
          const result = app.commit((state) => grownupBonus(state, { amount, reason: why, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast(ui.coinsText(amount) + ' given. He sees them, and why, when he next opens the app.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

const QUICK_AMOUNTS = [20, 50, 100, 200];

/** Any amount, straight into his wallet. */
function openAddCoins(app) {
  let saved = false;
  let amount = 50;
  let reason = '';
  const err = formError('add-error');
  const sum = h('p', { id: 'add-sum', role: 'status' });
  const quick = h('div.chips', { role: 'group', 'aria-label': 'Quick amounts' }, QUICK_AMOUNTS.map((n) => h('button.chip', {
    type: 'button', id: 'add-quick-' + n, onclick: () => { box.set(n); show(n); },
  }, String(n))));
  const box = priceControl({ id: 'add-amount', value: amount, max: MAX_GIFT, label: 'Coins to add', onChange: (n) => show(n) });
  function show(n) {
    amount = n;
    const has = app.wallet().balance;
    sum.textContent = 'His wallet goes from ' + ui.fmt(has) + ' to ' + ui.fmt(has + n) + ' coins.';
    for (const b of quick.children) b.setAttribute('aria-pressed', b.textContent === String(n) ? 'true' : 'false');
    const label = document.querySelector('#add-save .btn__label');
    if (label) label.textContent = 'Add ' + ui.coinsText(n);
  }
  ui.sheet({
    title: 'Add coins', parent: true,
    body: [
      quick,
      box.el,
      sum,
      ui.field('What for? (optional)', ui.textInput({ id: 'add-reason', maxLength: LIMITS.reason, onInput: (v) => { reason = v; } })),
      h('p.muted.small', null, 'He can spend them at once. They do not count as earned, so they bring no eggs.'),
      err.el,
    ],
    actions: [
      {
        label: 'Add ' + ui.coinsText(amount), kind: 'gold', id: 'add-save',
        onClick: () => {
          if (saved) return true;                              // one tap, one lot of coins
          const result = app.commit((state) => addCoins(state, { amount, reason, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          saved = true;
          app.toast(ui.coinsText(result.amount) + ' added to his wallet.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
  show(amount);
}

async function takeBack(app, last) {
  const yes = await ui.confirmBox({
    title: 'Take back ' + ui.coinsText(last.amount) + '?', parent: true,
    text: 'For coins that were added by mistake. Never more than he has in his wallet and his savings pot.',
    yes: 'Take them back', no: 'Leave them',
  });
  if (!yes) return;
  const result = app.commit((state) => takeBackAdded(state, { ledgerId: last.ledgerId, now: app.now() }));
  app.toast(result && result.ok ? ui.coinsText(result.amount) + ' taken back.' : (result && result.message) || 'That did not work.');
}

function coinsCard(app) {
  const name = (app.state.settings.childName || '').trim();
  const last = lastAdded(app.state, app.now());
  const pot = potOf(app.state);
  return ui.card({ title: name ? 'Coins for ' + name : 'Give him coins', id: 'home-bonus' },
    pot ? h('p', { id: 'home-pot' }, '🐷 In his savings pot: ' + ui.coinsText(pot) + '.') : null,
    h('p.muted', null, 'Add any amount straight to his wallet, or give a small bonus with a reason he will see.'),
    h('div.btn-row', null,
      ui.button('Add coins', { icon: ui.icon('plus'), id: 'home-add-open', onClick: () => openAddCoins(app) }),
      ui.button('Give a bonus', { kind: 'ghost', icon: '🎁', id: 'home-bonus-open', onClick: () => openBonus(app) })),
    last ? h('p.small', { id: 'home-added' }, 'Last added: ' + ui.coinsText(last.amount) + (last.reason ? ' (' + last.reason + ')' : '') + ', ' + ui.fmtDay(new Date(last.at)) + '. ',
      ui.button('Take back', { kind: 'link', id: 'home-take-back', onClick: () => { takeBack(app, last); } })) : null);
}

// ---------------------------------------------------------------------------
// His goals for the year: the next step of each, to tick after a lesson
// ---------------------------------------------------------------------------

/** Every three months (the first time after two weeks): look at his goals together. What he really did, and what to ask. */
function talkCard(app) {
  const v = talkView(app.state, app.now());
  if (!v) return null;
  const name = (app.state.settings.childName || '').trim();
  const done = (later) => {
    ui.tapShield();
    const result = app.commit((state) => talked(state, { later, now: app.now() }));
    app.toast(!result.ok ? result.message : later ? 'It comes back in a week.' : 'Good. The next one comes in about three months.');
  };
  return ui.card({ title: name ? `Time for a goal talk with ${name}` : 'Time for a goal talk', id: 'home-talk' },
    h('p', null, 'Five minutes together. This is what he really did, beside what each goal asks for:'),
    h('ul.pa-bullets', { id: 'home-talk-lines' }, v.lines.map((l) => h('li', { dataset: { goal: l.id } }, h('span.emoji', { 'aria-hidden': 'true' }, l.icon), ` ${l.name}: ${l.text}`))),
    h('p.bold', null, 'Ask him:'),
    h('ol.pa-bullets', { id: 'home-talk-ask' }, v.questions.map((q) => h('li', null, q))),
    h('p.muted.small', null, 'A number he can reach works better than a big one. He changes his own numbers on his goals page, and you change the rest in Goals. Week, "Day by day", has the numbers for each day.'),
    h('div.btn-row', null,
      ui.button('We talked', { id: 'home-talk-done', onClick: () => done(false) }),
      ui.button('Not now', { kind: 'ghost', id: 'home-talk-later', onClick: () => done(true) }),
      ui.button('Open Goals', { kind: 'ghost', href: '#/parent/goals', id: 'home-talk-goals' })));
}

function goalsCard(app, mem) {
  const v = goalsView(app.state, app.now());
  if (!v.goals.length) return null;
  const name = (app.state.settings.childName || '').trim();
  const card = ui.card({ title: name ? `${v.year} goals for ${name}` : `His ${v.year} goals`, id: 'home-goals' });
  for (const g of v.goals) {
    const last = mem.goalTick && mem.goalTick.goalId === g.id ? g.steps.find((s) => s.id === mem.goalTick.stepId && s.doneOn) : null;
    card.append(item({
      id: 'home-goal-' + g.id, icon: g.icon, title: g.name,
      sub: g.meters ? `${g.meters.some((m) => m.week) ? `This week: ${g.meters.filter((m) => m.week).map((m) => `${ui.fmt(m.week.have)} of ${ui.plural(m.week.to, m.one)}`).join(' and ')}. ` : ''}${g.meters.map((m) => `${ui.fmt(m.have)} of ${ui.plural(m.to, m.one)}`).join(' and ')} this year. ${!g.lichess ? (g.taskName ? `It counts the card "${g.taskName}".` : 'Add to it by hand in Goals.') : g.named ? 'It counts by itself.' : 'Add to it by hand in Goals, or fill in his Lichess name in Settings.'}`
        : g.finished ? 'Every step is done.' : g.asked ? `He says he did: ${g.asked.text}` : g.next ? `Next step: ${g.next.text}` : 'He chose this one himself. It has no steps yet.',
      end: g.total ? `${g.done} of ${g.total}` : null,
      under: [last ? h('span', { id: 'home-goal-ticked-' + g.id }, `Ticked: ${last.text}. `, ui.button(last.note ? 'Change your words' : 'Add a few words for him', {
        kind: 'link', id: 'home-goal-note-' + g.id, onClick: () => openNote(app, g, last),
      }), ' ', ui.button('Undo', {
        kind: 'link', id: 'home-goal-undo-' + g.id,
        onClick: () => {
          const result = app.commit((state) => untickStep(state, { goalId: g.id, stepId: last.id, now: app.now() }));
          mem.goalTick = null;
          app.toast(result.ok ? 'The tick is off.' : result.message);
          app.rerender();
        },
      })) : null],
      actions: [
        g.asked ? ui.button('Not yet', {
          kind: 'ghost', small: true, id: 'home-goal-notyet-' + g.id, label: `${g.name}: the step "${g.asked.text}" is not done yet`,
          onClick: () => {
            const result = app.commit((state) => unclaimStep(state, { goalId: g.id, stepId: g.asked.id }));
            app.toast(result.ok ? 'It is his next step again. Nothing is said to him.' : result.message);
          },
        }) : null,
        g.next && !g.meters ? ui.button(g.asked ? 'Yes, it is done' : 'Step done', {
          small: true, id: 'home-goal-done-' + g.id, label: `${g.name}: the step "${g.next.text}" is done`,
          onClick: () => {
            ui.tapShield();                                   // the next step's button comes up under the finger
            const result = tickAndTell(app, g, g.next);
            if (result.ok) mem.goalTick = { goalId: g.id, stepId: g.next.id };
            app.rerender();
          },
        }) : null,
        !g.total && !g.meters ? ui.button('Add steps', { kind: 'ghost', small: true, href: '#/parent/goals', id: 'home-goal-steps-' + g.id }) : null,
      ],
    }));
  }
  card.append(h('div', null, ui.button('All steps', { kind: 'link', href: '#/parent/goals', id: 'home-goals-open' })));
  return card;
}

// ---------------------------------------------------------------------------
// Flags, his screens, links
// ---------------------------------------------------------------------------

function flagsCard(app) {
  const list = flags(app.state, app.now());
  const storage = app.storage || {};
  const extra = [];
  if (storage.saveError) {
    extra.push(h('div.note.note--warn', { role: 'alert', id: 'home-save-problem' },
      h('span.note__icon', { 'aria-hidden': 'true' }, '⚠️'),
      h('div.stack.stack--tight', null,
        h('span', null, 'This device cannot save right now. Everything is still here while the app stays open. Export a backup so nothing is lost.'),
        h('div', null, ui.button('Export a backup', { small: true, id: 'home-export', onClick: () => exportBackup(app) })))));
  } else if (storage.error === 'unavailable') {
    extra.push(ui.note('This browser will not let the app save here. Private browsing may be on.', { warn: true, icon: '⚠️' }));
  }
  const sync = syncNote(app);
  if (sync) extra.push(sync);
  for (const text of storage.notes || []) extra.push(ui.note(text, { icon: '🧰', line: true }));
  if (!list.length && !extra.length) return null;
  const card = ui.card({ title: 'Worth a look', id: 'home-flags' }, extra);
  for (const f of list) {
    const to = FLAG_LINKS[f.kind];
    card.append(h('div', { class: ['pa-flag', 'pa-flag--' + f.kind], dataset: { flag: f.id } },
      h('span.emoji.pa-flag__icon', { 'aria-hidden': 'true' }, FLAG_ICONS[f.kind] || '💡'),
      h('div.pa-flag__main', null,
        h('p', null, f.text),
        to ? h('a.pa-link', { href: to[0] }, to[1]) : null)));
  }
  return card;
}

function screensCard(app) {
  const state = app.state;
  const name = (state.settings.childName || '').trim();
  if (isGoodnight(state.settings, app.now())) {
    return ui.card({ title: 'Goodnight time', id: 'home-screens' },
      ui.button('Open for 5 minutes', {
        id: 'home-preview', icon: ui.icon('lock'), block: true,
        onClick: () => { app.parent.startPreview({ short: true }); },
      }),
      h('p.muted.small', null, 'His screens are closed until morning. For 5 minutes everything works: tasks, timers, coins and the shop. Then they close again by themselves. A timer that is still running may finish.'));
  }
  return ui.card({ title: 'His screens', id: 'home-screens' },
    ui.button(name ? 'Open ' + name + "'s screens now" : 'Open his screens now', {
      id: 'home-preview', icon: '👀', block: true,
      onClick: () => { app.parent.startPreview(); },
    }),
    h('p.muted.small', null, 'For 10 minutes, also when the shop is shut. A banner says a grown-up is here. Ticks made then are ordinary ticks.'));
}

function linksCard() {
  return ui.list({ class: 'pa-links' },
    ui.row({ icon: ui.icon('week'), title: 'Week', sub: 'The grid, the numbers, day repair and corrections', href: '#/parent/week', chevron: true, id: 'home-link-week' }),
    ui.row({ icon: ui.icon('tasks'), title: 'Tasks', sub: 'Switch on and off, add, change, graduate', href: '#/parent/tasks', chevron: true, id: 'home-link-tasks' }),
    ui.row({ icon: ui.icon('gift'), title: 'Rewards', sub: 'Shelves, prices, tickets and wishes', href: '#/parent/rewards', chevron: true, id: 'home-link-rewards' }),
    ui.row({ icon: '🎯', title: 'Goals', sub: 'His goals for the year, step by step', href: '#/parent/goals', chevron: true, id: 'home-link-goals' }),
    ui.row({ icon: ui.icon('settings'), title: 'Settings', sub: 'Times, children, sync, backup and PIN', href: '#/parent/settings', chevron: true, id: 'home-link-settings' }));
}

export function render(app, root) {
  const mem = app.mem.home || (app.mem.home = { digest: 'today' });
  const now = app.now();
  const day = today(app.state, now);
  const view = shopView(app.state, now, { preview: true });
  const body = ui.page(app, root, { kind: 'parent', title: 'Grown-ups', tab: 'home' });

  const night = isGoodnight(app.state.settings, now);       // then opening the app comes first
  const last = reportDue(app.state, now);
  const main = h('div.stack.stack--loose', null,
    night ? screensCard(app) : null,
    last ? h('div.card.pa-reportline', { id: 'home-report' }, h('span', null, h('span.emoji', { 'aria-hidden': 'true' }, '📖 '), 'Last week in words is ready.'),
      ui.button('Read it', { kind: 'ghost', small: true, id: 'home-report-open', onClick: () => openReport(app, last) })) : null,
    waitingCard(app, day),
    ticketsCard(app, view),
    wishesCard(app, view),
    talkCard(app),
    goalsCard(app, mem),
    digestCard(app, mem, day));
  const side = h('div.stack.stack--loose', null,
    flagsCard(app),
    coinsCard(app),
    night ? null : screensCard(app),
    linksCard(),
    h('div', null, ui.button('Lock', {
      kind: 'ghost', icon: ui.icon('lock'), id: 'home-lock', block: true,
      onClick: () => app.go('#/today'),
    })));
  body.append(h('div.split.pa-home', null, main, side));
}
