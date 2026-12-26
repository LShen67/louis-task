// Louis Task: grown-ups' Home, the daily job.
// The waiting list ("Approve all", "Not yet"), tickets to give or hand back, wishes to price or decline,
// today's digest with one sentence to say out loud, bonus coins, flags, "Open his screens now", links and "Lock".

import * as ui from '../ui.js';
import { GROWNUP_BONUS_CHOICES, LIMITS } from '../defaults.js';
import {
  today, waitingList, approve, approveAll, notYet, canTickAgain, bonusReasons, grownupBonus, grownupBonusWeek,
} from '../rules.js';
import { shopView } from '../shop.js';
import { digest, flags } from '../insight.js';
import { addDays, isGoodnight } from '../time.js';
import { formError, reasonPicker, item } from './pinpad.js';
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
    card.append(h('p.muted', { id: 'home-waiting-none' }, 'Nothing is waiting. Homework he ticks shows up here.'));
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
      ? sentence.replace(/\btoday\b/g, 'yesterday')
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
    card.append(h('ul.pa-did', { id: 'home-did' }, dg.did.map((entry) => {
      const [mark, words] = markFor(entry);
      return h('li.pa-did__row', null,
        h('span.emoji.pa-did__icon', { 'aria-hidden': 'true' }, entry.icon),
        h('span.pa-did__name', null, entry.name + (entry.variant === 'mini' ? ' (mini)' : '')),
        h('span.pa-did__how', null, h('span.pa-did__mark', { 'aria-hidden': 'true' }, mark), words));
    })));
  }
  if (dg.skipped.length) {
    card.append(h('div.stack.stack--tight', { id: 'home-skipped' },
      h('p.bold.small', null, 'Not today'),
      h('ul.pa-bullets.small', null, dg.skipped.map((s) => h('li', null, s.name + ': ' + s.label))),
      h('p.muted.small', null, '"Not today" costs nothing. It is here only so you know.')));
  }
  const bits = [ui.coinsText(dg.coins) + (isToday ? ' so far' : '')];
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

function bonusCard(app) {
  return ui.card({ title: 'Bonus coins', id: 'home-bonus' },
    h('p.muted', null, '10, 20 or 30 coins for something he has already done, with the reason written out.'),
    h('div', null, ui.button('Give a bonus', { kind: 'ghost', icon: '🎁', id: 'home-bonus-open', onClick: () => openBonus(app) })));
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
  const night = isGoodnight(state.settings, app.now());
  return ui.card({ title: 'His screens', id: 'home-screens' },
    ui.button(name ? 'Open ' + name + "'s screens now" : 'Open his screens now', {
      id: 'home-preview', icon: '👀', block: true,
      onClick: () => { app.parent.startPreview(); },
    }),
    h('p.muted.small', null, (night ? 'It is Goodnight time now. ' : '')
      + 'For 10 minutes, also during Goodnight and when the shop is shut. A banner says a grown-up is here. Ticks made then are ordinary ticks.'));
}

function linksCard() {
  return ui.list({ class: 'pa-links' },
    ui.row({ icon: ui.icon('week'), title: 'Week', sub: 'The grid, the numbers, day repair and corrections', href: '#/parent/week', chevron: true, id: 'home-link-week' }),
    ui.row({ icon: ui.icon('tasks'), title: 'Tasks', sub: 'Switch on and off, add, change, graduate', href: '#/parent/tasks', chevron: true, id: 'home-link-tasks' }),
    ui.row({ icon: ui.icon('gift'), title: 'Rewards', sub: 'Shelves, prices, tickets and wishes', href: '#/parent/rewards', chevron: true, id: 'home-link-rewards' }),
    ui.row({ icon: ui.icon('settings'), title: 'Settings', sub: 'Times, backup, PIN and the three notes', href: '#/parent/settings', chevron: true, id: 'home-link-settings' }));
}

export function render(app, root) {
  const mem = app.mem.home || (app.mem.home = { digest: 'today' });
  const now = app.now();
  const day = today(app.state, now);
  const view = shopView(app.state, now, { preview: true });
  const body = ui.page(app, root, { kind: 'parent', title: 'Grown-ups', tab: 'home' });

  const main = h('div.stack.stack--loose', null,
    waitingCard(app, day),
    ticketsCard(app, view),
    wishesCard(app, view),
    digestCard(app, mem, day));
  const side = h('div.stack.stack--loose', null,
    flagsCard(app),
    bonusCard(app),
    screensCard(app),
    linksCard(),
    h('div', null, ui.button('Lock', {
      kind: 'ghost', icon: ui.icon('lock'), id: 'home-lock', block: true,
      onClick: () => app.go('#/today'),
    })));
  body.append(h('div.split.pa-home', null, main, side));
}
