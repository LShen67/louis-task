// Louis Task: grown-ups' Week.
// One line on what is worth a look, and the grid for any week. Tap a task for its numbers: the share done over 4 and 10
// weeks and the share done by himself. Folded away: "not today" reasons, what the marks mean, the printable A4 chart,
// and "Fix a day": add a missed tick (last 7 days, shown to him as "Added by a grown-up", full coins), the rest day
// switch (last 14 days), "Undo this entry" with a reason, and star changed to tick or back.

import * as ui from '../ui.js';
import { CORRECTION_REASONS, SKIP_REASONS, LIMITS, PARENT_DAYS, REST_DAYS_BACK } from '../defaults.js';
import { today, dayView, completeTask, canTickAgain, correctableList, correctEntry, setHow, setRestDay } from '../rules.js';
import { weekView, weekLine, weekReport, dayByDay } from '../insight.js';
import { addDays, diffDays } from '../time.js';
import { formError, reasonPicker, item } from './pinpad.js';

const { h } = ui;

const STATUS_WORDS = {
  solo: 'by himself', reminded: 'with a reminder', dot: 'done', pending: 'waiting for a grown-up',
  skipped: 'not today', blank: 'nothing yet', off: 'not scheduled',
};

function mark(status) {
  if (status === 'solo') return ui.art('starSvg');
  if (status === 'reminded') return ui.art('tickSvg');
  if (status === 'pending') return ui.svg(ui.artMarkup('coinSvg', { outline: true }), 'art--coin');
  if (status === 'skipped') return ui.art('leafSvg');
  if (status === 'dot') return h('span.pa-dot');
  return null;
}

// ---------------------------------------------------------------------------
// The printable week chart (A4, for the fridge)
// ---------------------------------------------------------------------------

/** Builds the chart for a week and prints it. The boxes are empty, to tick by hand. */
export function printWeekChart(app, monday) {
  const view = weekView(app.state, monday || null, app.now());
  const name = (app.state.settings.childName || '').trim();
  const rows = view.rows.filter((r) => r.active && r.stage === 'earning');
  const table = h('table.pa-print__table', null,
    h('thead', null, h('tr', null,
      h('th.pa-print__task', { scope: 'col' }, 'Task'),
      view.days.map((d) => h('th', { scope: 'col' }, h('span.pa-print__day', null, d.label), h('span.pa-print__date', null, d.date))))),
    h('tbody', null, rows.map((r) => h('tr', null,
      h('th.pa-print__task', { scope: 'row' }, h('span.pa-print__icon', null, r.icon), h('span', null, r.name)),
      r.cells.map((c) => h('td', { class: c.scheduled ? 'pa-print__box' : 'pa-print__box pa-print__box--off' }, c.scheduled ? '' : '·'))))));
  // One page: the boxes get shorter when the list is long.
  const rowHeight = Math.max(5, Math.min(13, Math.floor(1280 / Math.max(1, rows.length)) / 10));
  const node = h('div.pa-print', { class: rowHeight < 8 ? 'pa-print--dense' : null, style: { '--pa-print-row': rowHeight + 'mm' } },
    h('h1.pa-print__title', null, name ? name + "'s week" : 'My week'),
    h('p.pa-print__sub', null, view.label + '. Tick a box when it is done. A star means "by myself".'),
    table,
    h('p.pa-print__foot', null, 'A sunny day is ' + ui.plural(app.state.settings.sunnyThreshold || 3, 'task') + ' done. Grey boxes are days off for that task.'));
  ui.printArea(app, node);
  return node;
}

// ---------------------------------------------------------------------------
// The week: pager, numbers, grid
// ---------------------------------------------------------------------------

function pager(app, mem, view) {
  const go = (monday) => () => { mem.monday = monday; app.rerender(); };
  return h('div.pa-pager', null,
    ui.button('', { kind: 'ghost', small: true, icon: ui.icon('chevron'), label: 'The week before', id: 'wk-prev', disabled: !view.hasPrev, onClick: go(view.prevMonday), class: 'pa-icon-btn pa-icon-btn--flip' }),
    h('div.pa-pager__label', { id: 'wk-label', 'aria-live': 'polite' },
      h('span.bold', null, view.label),
      h('span.muted.small', null, view.isThisWeek ? 'This week' : 'An earlier week')),
    ui.button('', { kind: 'ghost', small: true, icon: ui.icon('chevron'), label: 'The week after', id: 'wk-next', disabled: !view.hasNext, onClick: go(view.nextMonday), class: 'pa-icon-btn' }),
    view.isThisWeek ? null : ui.button('This week', { kind: 'link', id: 'wk-now', onClick: go(null) }));
}

function tile(label, value, last, id) {
  return h('div.pa-tile', { id },
    h('span.pa-tile__n.num', null, value),
    h('span.pa-tile__label', null, label),
    last !== null && last !== undefined ? h('span.pa-tile__last', null, 'Week before: ' + last) : null);
}

function tiles(view) {
  const s = view.summary;
  const l = view.hasLast ? view.last : null;
  return h('div.pa-tiles.pa-tiles--four', null,
    tile('coins earned', ui.fmt(s.earned), l ? ui.fmt(l.earned) : null, 'wk-earned'),
    tile(s.sunnyDays === 1 ? 'sunny day' : 'sunny days', String(s.sunnyDays), l ? String(l.sunnyDays) : null, 'wk-sunny'),
    tile(s.soloStars === 1 ? 'star by himself' : 'stars by himself', String(s.soloStars), l ? String(l.soloStars) : null, 'wk-stars'),
    s.opens === null ? null : tile(s.opens === 1 ? 'time he opened the app on the iPad' : 'times he opened the app on the iPad', ui.fmt(s.opens), l && l.opens !== null ? ui.fmt(l.opens) : null, 'wk-opens'));
}

function grid(view) {
  const head = h('tr', null,
    h('th.pa-grid__corner', { scope: 'col' }, h('span.sr-only', null, 'Task')),
    view.days.map((d) => h('th', { scope: 'col', class: ['pa-grid__day', d.isToday && 'is-today', d.isFuture && 'is-future'] },
      h('span.pa-grid__dayname', null, d.label),
      h('span.pa-grid__date', null, d.date.split(' ')[0]),
      d.sunny ? h('span.pa-grid__sun', { role: 'img', 'aria-label': 'Sunny day' }, ui.art('sunSvg', { face: false }))
        : (d.restDay ? h('span.pa-grid__rest', null, 'rest') : h('span.pa-grid__sun', { 'aria-hidden': 'true' })))));
  const body = view.rows.map((r) => h('tr', { dataset: { task: r.taskId } },
    h('th.pa-grid__task', { scope: 'row' },
      h('span.emoji.pa-grid__icon', { 'aria-hidden': 'true' }, r.icon),
      r.stats
        ? h('button.pa-grid__name.pa-grid__ask', { type: 'button', id: 'wk-task-' + r.taskId, 'aria-label': r.name + '. See its numbers', onclick: () => openNumbers(r) }, r.name)
        : h('span.pa-grid__name', null, r.name)),
    r.cells.map((c, i) => {
      const words = STATUS_WORDS[c.status] || '';
      const count = c.status === 'dot' && c.count > 1 ? c.count : 0;
      return h('td', {
        class: ['pa-grid__cell', 'pa-grid__cell--' + c.status, c.future && 'is-future'],
        'aria-label': view.days[i].label + ': ' + (c.status === 'skipped' && c.label ? 'not today, ' + c.label.toLowerCase() : words) + (count ? ', ' + count + ' times' : ''),
        dataset: { status: c.status },
      }, h('span.pa-grid__mark', { 'aria-hidden': 'true' }, mark(c.status), count ? h('span.pa-grid__count', null, '×' + count) : null));
    })));
  return h('div.pa-grid-wrap', null,
    h('table.pa-grid', { id: 'wk-grid' }, h('caption.sr-only', null, 'Tasks by day for ' + view.label), h('thead', null, head), h('tbody', null, body)));
}

function legend() {
  const one = (node, words) => h('span.pa-legend__one', null, h('span.pa-legend__mark', { 'aria-hidden': 'true' }, node), words);
  return h('div.pa-legend', null,
    one(mark('solo'), 'by himself'),
    one(mark('reminded'), 'with a reminder'),
    one(mark('dot'), 'fun task or eye break'),
    one(mark('pending'), 'waiting for a grown-up'),
    one(mark('skipped'), 'not today'),
    one(h('span.pa-legend__hatch'), 'not scheduled'));
}

function skipsOfWeek(view) {
  const lines = [];
  for (const r of view.rows) {
    r.cells.forEach((c, i) => {
      if (c.status === 'skipped') lines.push(view.days[i].label + ': ' + r.name + ' (' + (c.label || 'Not today') + ')');
    });
  }
  return lines;
}

function pct(n) {
  return n === null || n === undefined ? 'no days yet' : n + '%';
}

/** The numbers for one task, when a grown-up asks for them by tapping its name. */
function openNumbers(row) {
  const s = row.stats;
  const labels = Object.fromEntries(SKIP_REASONS.map((r) => [r.id, r.label]));
  const skips = Object.keys(s.skips || {}).filter((k) => s.skips[k] > 0).map((k) => (labels[k] || k) + ' ' + s.skips[k]);
  const counted = s.of10 > 0;
  const fact = (n, words) => h('span.pa-stat', null, h('strong', null, n), words);
  ui.sheet({
    title: row.name, parent: true,
    body: h('div.stack', { id: 'wk-numbers', dataset: { stats: row.taskId } },
      h('p', null, counted ? s.last7.text + '.' : 'No days to count yet. Today counts once it is ticked.'),
      counted ? h('div.pa-stats', null, fact(pct(s.pct4), ' done, 4 weeks'), fact(pct(s.pct10), ' done, 10 weeks'),
        row.kind === 'must' && s.soloShare !== null ? fact(s.soloShare + '%', ' by himself') : null) : null,
      skips.length ? h('p', null, 'Not today in 4 weeks: ' + skips.join(', ') + '.') : null,
      h('p.muted.small', null, 'Days he was not scheduled, rest days and "Nothing set today" are left out. He is only ever compared with his own past weeks.')),
    actions: [{ label: 'OK' }],
  });
}

// ---------------------------------------------------------------------------
// The report: a week in words, and the weeks before it
// ---------------------------------------------------------------------------

/** One bar for each week: the share he did by himself. The number stands above it, the week below. */
function trend(weeks) {
  return h('div.pa-trend', { id: 'wk-report-trend', role: 'img', 'aria-label': 'By himself, week by week: ' + weeks.map((w) => w.label + ' ' + (w.share === null ? 'nothing yet' : w.share + '%')).join(', ') },
    weeks.map((w, i) => h('div.pa-trend__week', { class: i === weeks.length - 1 ? 'is-here' : null, 'aria-hidden': 'true' },
      h('span.pa-trend__n.num', null, w.share === null ? '–' : w.share + '%'),
      h('span.pa-trend__room', null, h('span.pa-trend__bar', { style: { height: Math.max(2, w.share || 0) + '%' } })),
      h('span.pa-trend__week-label', null, w.label))));
}

/** The report of a week, to read, to send to somebody else in the family, or to print. */
export function openReport(app, monday) {
  const r = weekReport(app.state, monday || null, app.now());
  const words = [r.label, ...r.text].join('\n');
  const body = () => [
    h('p.bold', { id: 'wk-report-label' }, r.label),
    h('div.stack.stack--tight', { id: 'wk-report-text' }, r.text.map((x) => h('p', null, x))),
    r.weeks.filter((w) => w.share !== null).length > 1 ? h('div.stack.stack--tight', null, h('h3.pa-note-h', null, 'By himself, week by week'), trend(r.weeks)) : null,
    h('p.muted.small', null, 'Only the must-do cards are counted. "By himself" is his own answer. Rest days and days off are left out.'),
  ].filter(Boolean);
  ui.sheet({
    title: 'The week in words', parent: true, body: body(),
    actions: [
      { label: 'OK' },
      {
        label: 'Copy the words', kind: 'ghost', id: 'wk-report-copy',
        onClick: () => {
          const done = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(words) : Promise.reject(new Error('no clipboard'));
          done.then(() => app.toast('Copied. You can paste it into a message.'), () => app.toast('Copying is not possible here. Press and hold the words instead.'));
          return false;
        },
      },
      { label: 'Print', kind: 'ghost', id: 'wk-report-print', onClick: () => { ui.printArea(app, h('div.pa-print', null, h('h1.pa-print__title', null, 'The week in words'), body())); return false; } },
    ],
  });
  return r;
}

// ---------------------------------------------------------------------------
// Day by day: what he really earned and did, to set his numbers by
// ---------------------------------------------------------------------------

function daysTable(app) {
  const v = dayByDay(app.state, app.now(), 14);
  const cols = [['Coins earned', 'earned'], ...(v.chess ? [['Puzzles', 'puzzles'], ['Games', 'games']] : []), ...(v.ticked ? [[v.ticked, 'times']] : [])];
  const about = [`About ${ui.coinsText(v.perDay.earned)} a day`, ...(v.chess ? [`${ui.plural(v.perDay.puzzles, 'puzzle')} and ${ui.plural(v.perDay.games, 'game')} a day`] : [])];
  return h('div.stack.stack--tight', { id: 'wk-days-body' },
    h('p.bold', { id: 'wk-days-mean' }, `${about.join(', ')}, over ${v.days.length === 1 ? 'this day' : `these ${v.days.length} days`}.`),
    h('div.pa-days', null, h('table.pa-days__table', null,
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Day'), cols.map(([label]) => h('th', { scope: 'col' }, label)))),
      h('tbody', null, v.days.slice().reverse().map((d) => h('tr', { dataset: { day: d.day } },
        h('th', { scope: 'row' }, ui.fmtDay(d.day)), cols.map(([, key]) => h('td', null, ui.fmt(d[key])))))))),
    h('p.muted.small', null, `Coins are what he earned with tasks and bonuses, before he spent any.${v.chess ? ' Puzzles and games are what Lichess told for each day; what you added by hand has no day.' : ''} If a goal\'s number asks for much more than he really does, pick a smaller one: a number he can reach works better.`));
}

// ---------------------------------------------------------------------------
// Fix a day: add a missed tick, rest day, undo an entry, star to tick
// ---------------------------------------------------------------------------

/** Takes back a task he ticked. Also from the list on Home. */
export function openUndoEntry(app, entry) {
  const err = formError('undo-error');
  // "Have another go" is only true while he can still tick the card himself.
  const again = canTickAgain(app.state, { taskId: entry.taskId, day: entry.day, now: app.now() });
  const reason = reasonPicker({
    idPrefix: 'undo', picked: 'mistake', max: LIMITS.reason, placeholder: 'Or type a short reason',
    chips: CORRECTION_REASONS.filter((r) => again || r.id !== 'not-finished').map((r) => ({ id: r.id, text: r.text })),
  });
  ui.sheet({
    title: 'Undo this entry?', parent: true,
    body: [
      h('div.pa-wishline', null, h('span.emoji', { 'aria-hidden': 'true' }, entry.icon), h('span.bold', null, entry.name),
        ui.coins(entry.amount, { size: 'sm' })),
      h('p', null, 'This takes back the coins for this one task, never more than he has in his wallet and his savings pot. Bonuses, suns, eggs and his pet are not touched. '
        + (again ? 'The card goes back to to-do.' : 'He cannot tick that day again himself, but you can add the tick again here for 7 days.')),
      h('p.muted.small', null, 'He sees it in his coin history with your reason. A mistaken tap is not a fine.'),
      h('div.stack.stack--tight', null, h('span.field__label', null, 'Why? (needed)'), reason.el),
      err.el,
    ],
    actions: [
      {
        label: 'Undo this entry', kind: 'danger', id: 'undo-save',
        onClick: () => {
          const why = reason.get();
          if (!why) {
            err.show('Pick one of the reasons, or type one.');
            return false;
          }
          const result = app.commit((state) => correctEntry(state, { ledgerId: entry.ledgerId, reason: why, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast('Undone. ' + ui.coinsText(result.amount) + ' taken back, with your reason in his history.');
          return true;
        },
      },
      { label: 'Leave it', kind: 'ghost' },
    ],
  });
}

async function changeHow(app, entry, card) {
  const toTick = card.how === 'solo';
  const yes = await ui.confirmBox({
    title: toTick ? 'Change this star to a tick?' : 'Change this tick to a star?', parent: true,
    body: h('div.stack', null,
      h('p', null, toTick
        ? '"' + card.name + '" will show as done with a reminder.'
        : '"' + card.name + '" will show as done by himself.'),
      h('p', null, 'Coins never move. His history says a grown-up changed it.'),
      toTick ? h('p.muted.small', null, 'If a star looks wrong, ask about it. Do not fine it.') : null),
    yes: toTick ? 'Change to a tick' : 'Change to a star', no: 'Leave it',
  });
  if (!yes) return;
  const result = app.commit((state) => setHow(state, { tickId: entry.tickId, how: toTick ? 'reminded' : 'solo', now: app.now() }));
  if (result && result.ok) app.toast('Changed. Coins did not move.');
  else app.toast((result && result.message) || 'That did not work.');
}

function addTick(app, card, day, how) {
  ui.tapShield();                              // "Undo this entry" comes in the same place: a double tap must not press it
  const result = app.commit((state) => completeTask(state, { taskId: card.taskId, day, how, by: 'parent', now: app.now() }));
  if (result && result.ok) {
    const coins = result.tick ? result.tick.coins : card.coins;
    app.toast('Added. ' + ui.coinsText(coins) + ', shown to him as "Added by a grown-up".');
  } else {
    app.toast((result && result.message) || 'That did not work.');
  }
}

function statusLine(card) {
  if (card.status === 'solo') return 'Done by himself' + (card.by === 'parent' ? ' (added by a grown-up)' : '');
  if (card.status === 'reminded') return 'Done with a reminder' + (card.by === 'parent' ? ' (added by a grown-up)' : '');
  if (card.status === 'done') return 'Done' + (card.variant === 'mini' ? ' (mini)' : '') + (card.by === 'parent' ? ' (added by a grown-up)' : '');
  if (card.status === 'pending') return 'Waiting for a grown-up';
  if (card.status === 'skipped') return 'Not today' + (card.skip && card.skip.label ? ': ' + card.skip.label : '');
  if (card.status === 'nextDay') return 'Answered tomorrow morning';
  return 'Nothing yet';
}

function fixDay(app, mem, t) {
  const state = app.state;
  const now = app.now();
  const days = [];
  for (let i = 0; i <= REST_DAYS_BACK; i += 1) days.push(addDays(t, -i));
  const sel = days.includes(mem.fixDay) ? mem.fixDay : t;
  const back = diffDays(t, sel);
  const dv = dayView(state, sel, now, { all: true });

  const card = h('div.stack', null,
    h('p.muted', null, 'Add a tick he missed, mark a rest day, or undo a mistaken entry. Nothing here is a fine.'),
    ui.field('Which day', ui.select({
      id: 'wk-fix-day', value: sel,
      options: days.map((d, i) => ({ value: d, label: (i === 0 ? 'Today, ' : i === 1 ? 'Yesterday, ' : '') + ui.fmtDay(d) })),
      onChange: (v) => { mem.fixDay = v; app.rerender(); },
    })),
    ui.toggle({
      label: 'Rest day', hint: 'Illness, travel or a flat battery. A run of sunny days carries on over a rest day. For the last 14 days.',
      checked: dv.restDay, id: 'wk-rest',
      onChange: (on) => {
        const result = app.commit((s) => setRestDay(s, { day: sel, on, now: app.now() }));
        if (!result || !result.ok) app.toast((result && result.message) || 'That did not work.');
        else app.toast(on ? 'Marked as a rest day.' : 'No longer a rest day.');
      },
    }));

  if (back > PARENT_DAYS) {
    card.append(h('p.muted.small', { id: 'wk-fix-old' }, 'Ticks can be added or undone for the last 7 days. Older days can only be marked as rest days.'));
    return card;
  }

  const fixable = new Map(correctableList(state, now).map((e) => [e.tickId, e]));
  const cards = [...dv.cards, ...dv.fun];
  const rows = cards.map((c) => {
    const entry = c.tickId ? fixable.get(c.tickId) : null;
    const acts = [];
    if (c.canAdd && !c.nextDay) {
      if (c.kind === 'must') {
        acts.push(ui.button('By himself', { kind: 'ghost', small: true, icon: ui.art('starSvg'), id: 'wk-add-solo-' + c.taskId, onClick: () => addTick(app, c, sel, 'solo') }));
        acts.push(ui.button('With a reminder', { kind: 'ghost', small: true, icon: ui.art('tickSvg'), id: 'wk-add-reminded-' + c.taskId, onClick: () => addTick(app, c, sel, 'reminded') }));
      } else {
        acts.push(ui.button('Add a tick', { kind: 'ghost', small: true, icon: ui.icon('plus'), id: 'wk-add-' + c.taskId, onClick: () => addTick(app, c, sel, null) }));
      }
    }
    if (entry && entry.canSetHow && (c.how === 'solo' || c.how === 'reminded')) {
      acts.push(ui.button(c.how === 'solo' ? 'Change to a tick' : 'Change to a star', {
        kind: 'ghost', small: true, id: 'wk-how-' + c.taskId, onClick: () => changeHow(app, entry, c),
      }));
    }
    if (entry) {
      acts.push(ui.button('Undo this entry', { kind: 'ghost', small: true, id: 'wk-undo-' + c.taskId, onClick: () => openUndoEntry(app, entry) }));
    }
    if (c.status === 'pending') acts.push(h('a.pa-link', { href: '#/parent' }, 'Approve it on Home'));
    const m = mark(c.status === 'done' ? 'dot' : c.status);
    return item({
      icon: c.icon, title: c.name, sub: statusLine(c), dataset: { fix: c.taskId, status: c.status },
      end: m ? h('span.pa-fix__mark', { 'aria-hidden': 'true' }, m) : (c.canAdd ? ui.coins(c.coins, { size: 'sm' }) : null),
      actions: acts,
    });
  });

  // Eye breaks are one entry for each session.
  if (dv.focus && dv.focus.sessions.length) {
    for (const s of dv.focus.sessions) {
      const entry = fixable.get(s.id);
      rows.push(item({
        icon: dv.focus.icon, title: dv.focus.name + ', session ' + s.n,
        sub: s.paid ? 'Paid ' + ui.coinsText(dv.focus.coins) : 'Logged without coins', dataset: { fix: 'focus-' + s.n },
        end: h('span.pa-fix__mark', { 'aria-hidden': 'true' }, mark('dot')),
        actions: entry ? [ui.button('Undo this entry', { kind: 'ghost', small: true, id: 'wk-undo-focus-' + s.n, onClick: () => openUndoEntry(app, entry) })] : [],
      }));
    }
  }

  if (rows.length) card.append(h('div.list.pa-list--flat', { id: 'wk-fix-list' }, rows));
  else card.append(h('p.muted', null, 'No task was on the list that day.'));
  card.append(h('p.muted.small', null, 'An added tick pays full coins and shows in his history as "Added by a grown-up". Entries can be undone for 7 days.'));
  return card;
}

export function render(app, root) {
  const mem = app.mem.pweek || (app.mem.pweek = { monday: null, fixDay: null, open: {} });
  const state = app.state;
  const now = app.now();
  const t = today(state, now);
  const view = weekView(state, mem.monday, now);
  const body = ui.page(app, root, { kind: 'parent', title: 'Week', tab: 'week', wide: true });

  const skips = skipsOfWeek(view);
  const line = weekLine(state, now);
  const fold = (id, title, count, ...children) => ui.fold({ id, title, count, open: mem.open[id], onToggle: (on) => { mem.open[id] = on; } }, children);
  body.append(...[
    view.isThisWeek ? ui.note(line.text, { icon: line.ok ? '👍' : '🔎', id: 'wk-line' }) : null,
    h('div.card.stack', { id: 'wk-week' },
      pager(app, mem, view),
      tiles(view),
      grid(view),
      h('p.muted.small', null, 'Tap a task for its numbers.'),
      h('div', null, ui.button('This week in words', { kind: 'ghost', small: true, id: 'wk-report', onClick: () => openReport(app, view.monday) }))),
    h('div.card', { id: 'wk-more' },
      fold('wk-days', 'Day by day: coins and goals', 0, daysTable(app)),
      fold('wk-fix', 'Fix a day', 0, fixDay(app, mem, t)),
      skips.length ? fold('wk-skips', '"Not today" this week', skips.length, h('ul.pa-bullets.small', null, skips.map((x) => h('li', null, x)))) : null,
      fold('wk-legend', 'What the marks mean', 0, legend()),
      fold('wk-chart', 'Print a chart for the fridge', 0,
        h('div.pa-toolbar', null,
          ui.button('Print week chart', { kind: 'ghost', small: true, icon: ui.icon('print'), id: 'wk-print', onClick: () => printWeekChart(app, view.monday) }),
          h('span.muted.small', null, 'One A4 page with empty boxes.')))),
  ].filter(Boolean));
}
