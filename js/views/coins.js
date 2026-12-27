// Louis Task: My coins.
// The plain history from the engine, newest first, grouped by the day it happened,
// with the balance and any coins "on their way" at the top. Nothing can be changed here.

import * as ui from '../ui.js';
import { history, earlierCoins, today, wallet, opensOn } from '../rules.js';
import { levelView } from '../levels.js';
import { dayKey } from '../time.js';

const h = ui.h;
const STEP = 60;      // lines shown at first, and added by "Show older ones"

function safeDay(value, fallback) {
  try {
    return dayKey(value) || fallback;
  } catch (err) {
    return fallback;
  }
}

function amountNode(amount) {
  if (amount > 0) return ui.coins(amount, { plus: true, size: 'sm', label: ui.coinsText(amount) + ' in' });
  if (amount < 0) return ui.coins(amount, { size: 'sm', class: 'co-out', label: ui.coinsText(-amount) + ' out' });
  return null;
}

function topCard(app, w) {
  const card = ui.card({ class: 'co-top' },
    h('div.co-top__main', null,
      ui.coins(w.balance, { size: 'xl', label: ui.coinsText(w.balance) + ' in your wallet' }),
      h('p.co-top__words', null, w.balance === 1 ? 'coin in your wallet' : 'coins in your wallet')));
  if (w.pending > 0) {
    card.append(h('div.co-top__pending', null,
      ui.coins(w.pending, { pending: true, plus: true }),
      h('p', null, 'on their way. A grown-up will take a look.')));
  }
  const o = opensOn(app.state, today(app.state, app.now()));
  card.append(h('div.co-top__life', { id: 'co-opens' },
    h('p', null, 'You opened the app ' + (o.n === 1 ? 'once' : ui.fmt(o.n) + ' times') + ' today just to look. ' + o.free + ' times a day are free. After that each time costs ' + ui.coinsText(o.price) + '. When you do a task or feed your monster, it is always free.')));
  if (w.lifetime > 0) {
    card.append(h('div.co-top__life', null,
      h('p', null, 'You have earned ' + ui.coinsText(w.lifetime) + ' so far.')));
  }
  return card;
}

/** Tasks that have become a habit. They pay no coins now, and he can be proud of them. */
function graduatedSection(app) {
  const list = levelView(app.state, app.now()).graduated;
  if (!list.length) return null;
  return ui.section('Things I just do',
    h('p.co-words', null, 'You do these without coins now.'),
    ui.list(list.map((g) => ui.row({
      icon: g.icon, title: g.name, sub: g.graduatedOn ? 'Since ' + ui.fmtDate(g.graduatedOn) : null,
      end: ui.svg(ui.artMarkup('medalSvg', 'task'), 'tw-grad__medal'), class: 'tw-grad',
    }))));
}

export function render(app, root) {
  const mem = app.mem.coins || (app.mem.coins = { limit: STEP });
  const body = ui.page(app, root, { title: 'My coins', back: '#/today' });
  const todayKey = today(app.state, app.now());
  const w = wallet(app.state);

  body.append(topCard(app, w));
  const habits = graduatedSection(app);
  if (habits) body.append(habits);

  // One line more than we show, to know whether older ones exist.
  const all = history(app.state, { limit: mem.limit + 1 });
  const lines = all.slice(0, mem.limit);
  if (!lines.length) {
    body.append(ui.empty({
      icon: ui.art('coinSvg'),
      title: 'No coins yet',
      text: 'Tick a task on Today and your first coins will show here.',
      action: ui.button('Go to Today', { href: '#/today', id: 'co-today' }),
    }));
    return;
  }

  // Group lines that happened on the same day (the list is already newest first).
  const groups = [];
  for (const line of lines) {
    const key = safeDay(line.at, line.day);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.lines.push(line);
    else groups.push({ key, lines: [line] });
  }

  const listEl = h('div.co-days');
  for (const group of groups) {
    const rows = group.lines.map((line) => ui.row({
      icon: line.icon,
      title: line.text,
      // A "last night" answer or a grown-up's added tick belongs to another day: say which.
      sub: line.day && line.day !== group.key ? 'For ' + ui.fmtDay(line.day) : null,
      end: amountNode(line.amount),
      class: 'co-line',
    }));
    listEl.append(h('section.co-day', null,
      h('h2.co-day__title', null, ui.relDay(group.key, todayKey)),
      ui.list(rows)));
  }
  body.append(listEl);

  if (all.length > mem.limit) {
    body.append(h('div.co-more', null, ui.button('Show older ones', {
      kind: 'ghost', id: 'co-more',
      onClick: () => {
        mem.limit += STEP;
        app.rerender();
      },
    })));
  } else {
    // The list is at its end: older days are kept as one number.
    const earlier = earlierCoins(app.state);
    if (earlier) body.append(h('p.co-earlier', { id: 'co-earlier' }, earlier.text));
  }
}
