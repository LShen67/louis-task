// Louis Task: My coins.
// The plain history from the engine, newest first, grouped by the day it happened,
// with the balance and any coins "on their way" at the top, and his savings pot. Only the pot can be changed here.

import * as ui from '../ui.js';
import { history, earlierCoins, today, wallet, opensOn } from '../rules.js';
import { levelView } from '../levels.js';
import { potView, putIn, takeOut } from '../pot.js';
import { POT } from '../defaults.js';
import * as audio from '../audio.js';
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
    h('p', null, (o.n ? 'You opened the app on the iPad ' + (o.n === 1 ? 'once' : ui.fmt(o.n) + ' times') + ' today just to look. ' : 'You can open the app on the iPad just to look. ') + o.free + ' times a day are free. After that each time costs ' + ui.coinsText(o.price) + '. When you do a task or feed your monster, it is always free.')));
  if (w.lifetime > 0) {
    card.append(h('div.co-top__life', null,
      h('p', null, 'You have earned ' + ui.coinsText(w.lifetime) + ' so far.')));
  }
  return card;
}

const AMOUNTS = [50, 100, 200, 500];

/** Which coins? One tap moves them, and they can always go back the other way. */
function openMove(app, into) {
  const all = into ? wallet(app.state).balance : potView(app.state, app.now()).coins;
  const sheet = ui.sheet({
    title: into ? 'How many coins go in?' : 'How many coins come out?',
    class: 'co-move',
    body: [
      h('p', null, into
        ? 'You have ' + ui.coinsText(all) + ' in your wallet. You can take coins out of your pot at any time.'
        : 'You have ' + ui.coinsText(all) + ' in your pot. Coins you take out do not help it grow this week.'),
      h('div.co-move__amounts', null, [...AMOUNTS.filter((n) => n < all), all].map((n) => ui.button(n === all ? 'All ' + ui.fmt(n) : ui.fmt(n), {
        kind: n === all ? 'ghost' : 'primary', id: 'co-move-' + (n === all ? 'all' : n),
        label: (n === all ? 'All ' : '') + ui.coinsText(n),
        onClick: () => {
          if (moved) return;                                   // a second tap on the same button moves nothing more
          const result = app.commit((state) => (into ? putIn : takeOut)(state, { coins: n, now: app.now() }));
          moved = !!result.ok;
          if (moved) audio.done();
          app.toast(result.ok ? ui.coinsText(n) + (into ? ' are in your pot.' : ' are back in your wallet.') : result.message);
          sheet.close();
        },
      }))),
    ],
    actions: [{ label: 'Leave them', kind: 'ghost', id: 'co-move-no' }],
  });
  let moved = false;
}

function potCard(app, w) {
  const v = potView(app.state, app.now());
  if (!v.coins && !w.balance) return null;
  const rule = POT.grow + ' coins grow for every ' + POT.each + ' that stay in for a whole week, Monday to Sunday. ' + POT.most + ' a week at most.';
  return ui.card({ class: 'co-pot', id: 'co-pot' },
    h('div.co-pot__head', null,
      h('span.co-pot__icon.emoji', { 'aria-hidden': 'true' }, '🐷'),
      h('h2.co-pot__title', null, 'My savings pot'),
      v.coins ? ui.coins(v.coins, { label: ui.coinsText(v.coins) + ' in your savings pot' }) : null),
    h('p', { id: 'co-pot-next' }, v.next
      ? '🌱 Leave them in, and ' + ui.coinsText(v.next.coins) + ' more grow on ' + ui.fmtDayLong(v.next.day) + '.'
      : v.coins ? 'With ' + POT.each + ' coins or more in it, your pot grows.' : 'Put coins aside here, and more grow.'),
    h('p.muted.small', null, rule),
    h('div.btn-row', null,
      w.balance ? ui.button('Put coins in', { id: 'co-pot-in', kind: v.coins ? 'ghost' : 'primary', onClick: () => openMove(app, true) }) : null,
      v.coins ? ui.button('Take coins out', { id: 'co-pot-out', kind: 'ghost', onClick: () => openMove(app, false) }) : null));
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
  const pot = potCard(app, w);
  if (pot) body.append(pot);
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
