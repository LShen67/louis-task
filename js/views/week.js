// Louis Task: My Week (child-more).
// The week summary beside his own last week, the grid (rows are tasks, columns are Monday to Sunday),
// arrows to earlier weeks, and the totals that never go down. No crosses, no red, and no PIN:
// this is the page to show a grown-up.

import * as ui from '../ui.js';
import { weekView } from '../insight.js';

const h = ui.h;

/** One mark of the grid: the picture and the words a screen reader says. */
function mark(cell, row) {
  switch (cell.status) {
    case 'solo':
      return { node: ui.art('starSvg'), words: 'by myself' };
    case 'reminded':
      return { node: ui.art('tickSvg'), words: 'with a reminder' };
    case 'pending':
      return { node: ui.art('coinSvg', { outline: true }), words: 'waiting for a grown-up' };
    case 'skipped':
      return { node: ui.art('leafSvg'), words: 'not today' + (cell.label ? ' (' + cell.label + ')' : '') };
    case 'dot': {
      const n = Math.max(1, Math.min(4, Number(cell.count) || 1));
      const dots = h('span.wk-dots', { dataset: { n } });
      for (let i = 0; i < n; i += 1) dots.append(h('span.wk-dot'));
      const many = Number(cell.count) > 1;
      const words = row.kind === 'focus' ? (many ? cell.count + ' eye breaks' : 'eye break') : 'done';
      return { node: dots, words };
    }
    case 'off':
      return { node: null, words: 'not on this day' };
    default:
      return { node: null, words: cell.future ? 'still to come' : 'nothing' };
  }
}

function statTile(opts) {
  const zero = !(opts.value > 0);
  const tile = h('div.wk-stat', null,
    h('span.wk-stat__pic', { 'aria-hidden': 'true' }, opts.pic),
    h('div.wk-stat__main', null,
      // No bare zero for the things he is working towards.
      zero ? h('p.wk-stat__n.wk-stat__n--none', null, opts.none) : h('p.wk-stat__n.num', null, ui.fmt(opts.value)),
      h('p.wk-stat__label', null, opts.label)));
  if (opts.last !== null && opts.last !== undefined) {
    tile.append(h('p.wk-stat__last', null,
      opts.lastWords + ': ', h('span.num', null, opts.last > 0 ? ui.fmt(opts.last) : 'none')));
  }
  return tile;
}

function summaryCard(view) {
  const s = view.summary;
  const l = view.hasLast ? view.last : null;
  const lastWords = view.isThisWeek ? 'Last week' : 'Week before';
  // The week's name is already above, between the arrows: the card needs no second title on screen.
  return ui.card({ class: 'wk-summary' },
    h('h2.sr-only', null, view.isThisWeek ? 'This week in numbers' : 'That week in numbers'),
    h('div.wk-stats', null,
      statTile({ pic: ui.art('sunSvg'), value: s.sunnyDays, none: 'Not yet', label: 'Sunny days', last: l && l.sunnyDays, lastWords }),
      statTile({ pic: ui.art('starSvg'), value: s.soloStars, none: 'Not yet', label: 'Stars by myself', last: l && l.soloStars, lastWords }),
      statTile({ pic: ui.art('coinSvg'), value: s.earned, none: 'Not yet', label: 'Coins earned', last: l && l.earned, lastWords }),
      statTile({ pic: ui.art('ticketSvg'), value: s.spent, none: 'None', label: 'Coins swapped', last: l && l.spent, lastWords })));
}

function weekNav(app, mem, view) {
  const go = (monday) => {
    mem.monday = monday;
    app.rerender();
  };
  const prev = h('button.wk-nav__btn.wk-nav__btn--prev', {
    type: 'button', id: 'wk-prev', 'aria-label': 'Earlier week', disabled: !view.hasPrev,
    onclick: () => go(view.prevMonday),
  }, ui.icon('chevron'));
  const next = h('button.wk-nav__btn', {
    type: 'button', id: 'wk-next', 'aria-label': 'Later week', disabled: !view.hasNext,
    onclick: () => go(view.nextMonday),
  }, ui.icon('chevron'));
  const middle = h('div.wk-nav__label', { 'aria-live': 'polite' },
    h('p.wk-nav__title', null, view.isThisWeek ? 'This week' : view.label),
    view.isThisWeek ? h('p.wk-nav__sub', null, view.label) : null);
  const nav = h('div.wk-nav', null, prev, middle, next);
  if (view.isThisWeek) return nav;
  return h('div.wk-navwrap', null, nav,
    ui.button('Back to this week', { kind: 'link', id: 'wk-now', onClick: () => go(null) }));
}

function grid(view) {
  const table = h('div.wk-grid', { role: 'table', 'aria-label': 'My week: ' + view.label });

  const head = h('div.wk-row.wk-row--head', { role: 'row' }, h('div.wk-corner', { role: 'columnheader' }, h('span.sr-only', null, 'Task')));
  for (const d of view.days) {
    head.append(h('div', {
      class: ['wk-day', d.isToday && 'is-today', d.isFuture && 'is-future'], role: 'columnheader',
      'aria-label': ui.fmtDayLong(d.day) + (d.sunny ? ', a sunny day' : '') + (d.restDay ? ', a rest day' : '') + (d.isToday ? ', today' : ''),
    },
    h('span.wk-day__name', { 'aria-hidden': 'true' }, d.label),
    d.sunny
      ? h('span.wk-day__sun', { 'aria-hidden': 'true' }, ui.art('sunSvg', { face: false }))
      : h('span.wk-day__sun.wk-day__sun--none', { 'aria-hidden': 'true' }, d.restDay ? 'rest' : '')));
  }
  table.append(head);

  for (const row of view.rows) {
    const el = h('div.wk-row', { role: 'row', dataset: { task: row.taskId } },
      h('div.wk-task', { role: 'rowheader' },
        h('span.wk-task__icon.emoji', { 'aria-hidden': 'true' }, row.icon || ''),
        h('span.wk-task__name', null, row.name)));
    row.cells.forEach((cell, i) => {
      const d = view.days[i];
      const m = mark(cell, row);
      el.append(h('div', {
        class: ['wk-cell', 'wk-cell--' + cell.status, d.isToday && 'is-today', cell.future && 'is-future'],
        role: 'cell', 'aria-label': ui.weekdayName(d.weekday, true) + ': ' + m.words, dataset: { status: cell.status },
      }, m.node));
    });
    table.append(el);
  }
  return table;
}

function legend() {
  const dot = () => h('span.wk-dots', { dataset: { n: 1 } }, h('span.wk-dot'));
  const items = [
    [ui.art('starSvg'), 'By myself'],
    [ui.art('tickSvg'), 'With a reminder'],
    [dot(), 'Fun task or eye break'],
    [ui.art('coinSvg', { outline: true }), 'Waiting for a grown-up'],
    [ui.art('leafSvg'), 'Not today'],
    [h('span.wk-hatch'), 'Not on that day'],
  ];
  return h('ul.wk-legend', { 'aria-label': 'What the marks mean' },
    items.map(([pic, words]) => h('li.wk-legend__item', null, h('span.wk-legend__pic', { 'aria-hidden': 'true' }, pic), h('span', null, words))));
}

function totalsCard(view) {
  const t = view.totals;
  const card = ui.card({ class: 'wk-totals', title: 'All my sunny days' });
  const facts = h('div.wk-facts');
  if (t.sunnyDays > 0) {
    facts.append(h('p.wk-fact', null, h('span.wk-fact__pic', { 'aria-hidden': 'true' }, ui.art('sunSvg')),
      h('span', null, 'Sunny days: ', h('b.num', null, ui.fmt(t.sunnyDays)))));
  } else {
    facts.append(h('p.wk-fact', null, h('span.wk-fact__pic', { 'aria-hidden': 'true' }, ui.art('sunSvg')),
      h('span', null, 'Fill your star slots on Today to make a sunny day.')));
  }
  if (t.bestRun >= 2) {
    facts.append(h('p.wk-fact', null, h('span.wk-fact__pic', { 'aria-hidden': 'true' }, ui.art('medalSvg', 'run')),
      h('span', null, 'Best run: ', h('b.num', null, ui.fmt(t.bestRun)), ' sunny days')));
  }
  if (t.showRun) {
    facts.append(h('p.wk-fact', null, h('span.wk-fact__pic.emoji', { 'aria-hidden': 'true' }, '🔆'),
      h('span', null, 'Run right now: ', h('b.num', null, ui.fmt(t.currentRun)), ' sunny days')));
  }
  card.append(facts);

  const medals = h('div.wk-medals', { role: 'list', 'aria-label': 'Sunny-day medals' });
  for (const m of t.medals || []) {
    medals.append(h('div', {
      class: ['wk-medal', m.earned ? 'is-earned' : 'is-locked'], role: 'listitem',
      'aria-label': 'Medal for ' + m.n + ' sunny days: ' + (m.earned ? 'earned' : 'still to come'),
    }, ui.art('medalSvg', m.n, { locked: !m.earned }), h('span.wk-medal__n.num', { 'aria-hidden': 'true' }, String(m.n))));
  }
  card.append(medals);
  if (t.nextMedal) {
    card.append(h('p.wk-next', null,
      'Next medal at ' + ui.fmt(t.nextMedal.n) + ' sunny days: ' + ui.fmt(t.nextMedal.toGo) + ' to go.'));
  } else {
    card.append(h('p.wk-next', null, 'You have every sunny-day medal.'));
  }
  return card;
}

export function render(app, root) {
  const mem = app.mem.week || (app.mem.week = { monday: null });
  let view = weekView(app.state, mem.monday, app.now());
  // A week kept from before that is now in the future (a backup was brought in): go back to this week.
  if (mem.monday && !view.isThisWeek && !view.hasNext) {
    mem.monday = null;
    view = weekView(app.state, null, app.now());
  }

  const body = ui.page(app, root, { title: 'My Week', tab: 'week', back: '#/today', wide: true });

  body.append(weekNav(app, mem, view));
  body.append(summaryCard(view));

  if (view.rows.length) {
    body.append(h('section.wk-gridcard.card', { 'aria-label': 'The week grid' }, grid(view), legend()));
  } else {
    body.append(ui.empty({ icon: '🗓️', title: 'No tasks this week', text: 'Tasks a grown-up switches on will show here.' }));
  }

  body.append(totalsCard(view));
}
