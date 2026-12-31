// Louis Task: the Shop.
// His goal, his tickets, and what he can get now. All the shelves are behind "See all". Things for his pet are in My Pet.
// Everything shown (what he can afford, "N to go", the words of the swap sheet, opening hours)
// comes from shop.shopView(). There are no sales, offers or countdowns.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { petView } from '../pet.js';
import { potView } from '../pot.js';
import { clothesNode, tripsNode } from './pet.js';
import { shopView, buy, handBack, setGoal, addWish } from '../shop.js';
import { EMOJI, LIMITS } from '../defaults.js';

const h = ui.h;
const NOW_SHOWN = 4;          // things he can get now; the rest is behind "See all"
const ANSWERED_SHOWN = 5;     // answered wishes kept on the page

function look(app) {
  return shopView(app.state, app.now(), { preview: app.parent.preview });
}

function findItem(v, id) {
  for (const shelf of v.shelves) {
    const item = shelf.items.find((x) => x.id === id);
    if (item) return item;
  }
  return null;
}

/**
 * A double tap must never land on "Yes". The centred sheet of a tablet can put its first button right where
 * the opening tap was: then the two buttons change places, so the safe one is under the finger.
 */
function keepClear(sheet, ev) {
  if (!ev || !ev.detail || !sheet || !sheet.actions) return;      // a key press has no spot on the screen
  const first = sheet.actions.firstElementChild;
  if (!first) return;
  const r = first.getBoundingClientRect();
  const pad = 48;
  if (ev.clientX >= r.left - pad && ev.clientX <= r.right + pad && ev.clientY >= r.top - pad && ev.clientY <= r.bottom + pad) {
    sheet.actions.classList.add('sh-flip');
  }
}

// ---------------------------------------------------------------------------
// The goal
// ---------------------------------------------------------------------------

function goalCard(app, v, mem) {
  const g = v.goal;
  if (!g) {
    const big = v.shelves.find((s) => s.id === 'big');
    if (!big || !big.items.length) return null;
    return ui.card({ flat: true, class: 'sh-goal sh-goal--none', id: 'sh-goal' },
      h('p', null, h('span.emoji', { 'aria-hidden': 'true' }, '📌 '), 'You have no goal yet.'),
      ui.button('Pick a big goal', {
        kind: 'ghost', small: true, id: 'sh-pick-goal',
        onClick: () => {
          mem.all = true;
          app.rerender();
          const shelf = document.querySelector('[data-shelf="big"]');
          if (shelf) shelf.closest('.section').scrollIntoView({ block: 'start', behavior: ui.reducedMotion() ? 'auto' : 'smooth' });
        },
      }));
  }
  return ui.card({ class: 'sh-goal', id: 'sh-goal' },
    h('div.sh-goal__head', null,
      h('span.sh-goal__icon.emoji', { 'aria-hidden': 'true' }, g.icon || '🎁'),
      h('div.sh-goal__main', null,
        h('p.sh-goal__tag', null, 'My goal'),
        h('p.sh-goal__name', null, g.name))),
    ui.progress({ value: g.have, max: g.price, gold: true, big: true, label: 'My goal: ' + g.text, text: g.text }));
}

// ---------------------------------------------------------------------------
// The rewards: one line each, a tap opens it
// ---------------------------------------------------------------------------

/** Would the coins in his savings pot make up what is missing? Then "N to go" is not true: his goal counts them too. */
function potCovers(app, item) {
  return item.toGo > 0 && potView(app.state, app.now()).coins >= item.toGo;
}

/** The same words, and the same number, wherever it is said how far a reward is. */
function farWords(app, item) {
  return potCovers(app, item) ? 'Use your pot' : ui.fmt(item.still) + ' to go';
}

function rewardRow(app, item) {
  const rests = !item.canBuy && item.canAfford && item.limitText;
  let sub = null;
  if (rests) sub = item.limitText;
  else if (item.isGoal) sub = 'My goal';
  else if (item.weekend) sub = 'Saturday and Sunday' + (item.perDay === 1 ? ', once a day' : '');
  else if (item.perDay) sub = item.perDay === 1 ? 'Once a day' : 'Up to ' + item.perDay + ' a day';
  return h('button.sh-row', {
    type: 'button', id: (item.canBuy ? 'sh-get-' : 'sh-see-') + item.id, dataset: { reward: item.id },
    class: [item.canBuy && 'sh-row--can', item.isGoal && 'sh-row--goal'],
    'aria-label': item.name + ', ' + ui.coinsText(item.price) + '. ' + (item.canBuy ? 'You can get this now' : rests ? item.limitText : farWords(app, item)),
    onclick: (ev) => openReward(app, item.id, ev),
  },
  h('span.sh-row__icon.emoji', { 'aria-hidden': 'true' }, item.icon || '🎁'),
  h('span.sh-row__main', null, h('span.sh-card__name', null, item.name), sub ? h('span.sh-row__sub', null, sub) : null),
  h('span.sh-row__end', null, ui.coins(item.price, { size: 'sm' }),
    item.canBuy || rests ? null : h('span.sh-row__togo', null, farWords(app, item))));
}

function rows(app, items, shelf) {
  return h('div.sh-rows', { dataset: shelf ? { shelf } : null }, items.map((item) => rewardRow(app, item)));
}

/** The way to his savings pot, which is in My coins. */
function potRow(app) {
  const v = potView(app.state, app.now());
  if (!v.coins && !app.wallet().balance) return null;
  return h('a.sh-row.sh-row--can', { href: '#/coins', id: 'sh-to-pot' },
    h('span.sh-row__icon.emoji', { 'aria-hidden': 'true' }, '🐷'),
    h('span.sh-row__main', null, h('span.sh-row__name', null, 'My savings pot'),
      h('span.sh-row__sub', null, v.coins ? ui.coinsText(v.coins) + ' in it' : 'Coins you put aside grow')),
    ui.icon('chevron'));
}

/** What he can have now: his goal first when it is ready, then the smaller things. */
function nowSection(app, v) {
  const all = v.shelves.flatMap((s) => s.items);
  const can = all.filter((x) => x.canBuy).sort((a, b) => Number(b.isGoal) - Number(a.isGoal) || a.price - b.price);
  const sec = ui.section('You can get now', petRow(app));
  if (can.length) sec.append(rows(app, can.slice(0, NOW_SHOWN)));
  else {
    const near = all.filter((x) => x.toGo > 0 && !x.limitText).sort((a, b) => a.still - b.still || a.price - b.price)[0];
    if (near) sec.append(h('p.sh-near', null, 'Next: ' + near.name + '. ' + farWords(app, near) + '.'));
  }
  return sec;
}

/** One reward: swap coins for it, or make it the goal. The words and sums are the engine's. */
function openReward(app, rewardId, tap) {
  const item = findItem(look(app), rewardId);
  if (!item) {
    app.rerender();
    return;
  }
  const buying = item.canBuy && !!item.after;
  const pot = potView(app.state, app.now()).coins;
  let got = null;
  const goal = item.shelf === 'big' && !item.isGoal ? {
    label: 'Make this my goal', kind: buying ? 'ghost' : 'primary', id: 'sh-goal-' + item.id,
    onClick: () => {
      const result = app.commit((state) => setGoal(state, { rewardId }));
      if (result.ok) audio.done();
      app.toast(result.ok ? 'Your goal is set.' : result.message);
    },
  } : null;
  const sheet = ui.sheet({
    title: buying ? 'Swap coins?' : item.name,
    class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', { 'aria-hidden': 'true' }, h('span.emoji', null, item.icon || '🎁')),
      buying
        ? h('p.sh-sheet__ask', { id: 'sh-ask' }, 'Swap ' + ui.fmt(item.price) + ' coins for: ' + item.name + '?')
        : h('p.sh-sheet__ask', { id: 'sh-ask' }, 'It costs ' + ui.fmt(item.price) + ' coins.'),
      h('p.sh-sheet__after', { id: 'sh-after' }, buying ? item.after.text
        : potCovers(app, item) ? 'Take ' + ui.coinsText(item.toGo) + ' out of your pot to get it.'
          : item.toGo > 0 ? ui.fmt(item.still) + ' to go.' + (!pot ? '' : item.isGoal ? ' That counts the ' + ui.coinsText(pot) + ' in your savings pot.' : ' You have ' + ui.coinsText(pot) + ' in your savings pot.') : item.limitText || ''),
    ],
    actions: [
      buying ? {
        label: 'Yes, get my ticket', kind: 'gold', id: 'sh-yes',
        onClick: () => {
          if (got) return;                                   // a second tap on the same button buys nothing more
          const result = app.commit((state) => buy(state, { rewardId, now: app.now(), preview: app.parent.preview }));
          if (result.ok) got = result;
          else app.toast(result.message);
        },
      } : null,
      goal,
      { label: buying ? 'Keep my coins' : 'OK', kind: 'ghost', id: 'sh-keep' },
    ],
  });
  keepClear(sheet, tap);
  sheet.closed.then(() => {
    if (!got) return;
    audio.done();
    showTicket(got.ticket);
  });
}

function ticketFace(ticket, extra) {
  return h('div', { class: ['sh-ticket', 'sh-ticket--' + ticket.state, extra], dataset: { ticket: ticket.id } },
    h('div.sh-ticket__top', null,
      ui.svg(ui.artMarkup('ticketSvg'), 'sh-ticket__art'),
      h('span.sh-ticket__icon.emoji', { 'aria-hidden': 'true' }, ticket.icon || '🎁'),
      h('div.sh-ticket__main', null,
        h('p.sh-ticket__name', null, ticket.name),
        h('p.sh-ticket__sub', null, ticket.state === 'enjoyed'
          ? 'Enjoyed ' + ui.fmtDay(new Date(ticket.closedAt || ticket.boughtAt))
          : 'Show this to a grown-up.'))));
}

function showTicket(ticket) {
  ui.sheet({
    title: 'Here is your ticket',
    class: 'sh-sheet',
    body: [
      ticketFace(ticket, 'sh-ticket--big'),
      h('p.center', null, 'It is in your ticket pocket. Show it to a grown-up when you are ready.'),
    ],
    actions: [{ label: 'OK', id: 'sh-ticket-ok' }],
  });
}

/** The way to My Pet, where small coins go. */
function petRow(app) {
  return h('a.sh-row.sh-row--can', { href: '#/pet', id: 'sh-to-pet' },
    ui.monster(app, { size: 'sm', class: 'sh-row__pet' }),
    h('span.sh-row__main', null, h('span.sh-row__name', null, 'Things for my pet'), h('span.sh-row__sub', null, 'Food, colours, rooms and toys')),
    ui.icon('chevron'));
}

/** For his monster: something to wear, and a trip to the playground or to the nursery. */
function monsterSection(app, mem) {
  const v = petView(app.state, app.now());
  if (!v) return null;
  const clothes = clothesNode(app, v);
  return h('div.stack', { id: 'sh-monster' },
    ui.fold({
      id: 'sh-wear', title: 'Clothes for ' + v.name, count: clothes.count, open: mem.wear, onToggle: (on) => { mem.wear = on; },
    }, clothes.el),
    tripsNode(app, v));
}

// ---------------------------------------------------------------------------
// The ticket pocket
// ---------------------------------------------------------------------------

async function askHandBack(app, ticket) {
  const yes = await ui.confirmBox({
    title: 'Hand this ticket back?',
    text: 'You get all ' + ui.fmt(ticket.price) + ' coins back.',
    yes: 'Yes, hand it back',
    no: 'Keep my ticket',
  });
  if (!yes) return;
  const result = app.commit((state) => handBack(state, { ticketId: ticket.id, by: 'child', now: app.now() }));
  app.toast(result.ok ? ui.coinsText(result.amount) + ' are back in your wallet.' : result.message);
}

/** Tickets waiting to be used. Nothing at all when there are none. */
function pocketSection(app, v, canHandBack) {
  if (!v.tickets.waiting.length) return null;
  const list = h('div.sh-tickets');
  for (const ticket of v.tickets.waiting) {
    const face = ticketFace(ticket);
    face.append(h('div.sh-ticket__foot', null,
      ui.coins(ticket.price, { size: 'sm' }),
      canHandBack
        ? ui.button('Hand back for my coins', { kind: 'ghost', id: 'sh-back-' + ticket.id, onClick: () => askHandBack(app, ticket) })
        : null));
    list.append(face);
  }
  const sec = ui.section('My tickets', list);
  sec.id = 'sh-pocket';
  return sec;
}

/** Tickets he has used, folded away. */
function enjoyedFold(v, mem) {
  const enjoyed = v.tickets.enjoyed;
  if (!enjoyed.length) return null;
  return ui.fold({ id: 'sh-enjoyed', title: 'Treats I have had', count: enjoyed.length, open: mem.enjoyed, onToggle: (on) => { mem.enjoyed = on; } },
    h('div.sh-tickets', null, enjoyed.map((ticket) => {
      const face = ticketFace(ticket);
      face.append(h('span.sh-stamp', { 'aria-hidden': 'true' }, 'Enjoyed'));
      return face;
    })));
}

// ---------------------------------------------------------------------------
// Wishes
// ---------------------------------------------------------------------------

function openWish(app) {
  let icon = '🎁';
  let text = '';
  let sent = false;
  const count = h('span.sh-wish__count', null, '0 of ' + LIMITS.wish + ' letters');
  const input = ui.textInput({
    value: '', maxLength: LIMITS.wish, id: 'sh-wish-text', placeholder: 'A trip to the park', class: 'sh-wish__input',
    onInput: (v) => {
      text = v;
      count.textContent = Array.from(v).length + ' of ' + LIMITS.wish + ' letters';
    },
  });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  ui.sheet({
    title: 'Make a wish',
    class: 'sh-sheet sh-sheet--wish',
    body: [
      h('p', null, 'What treat would you like on the shelves? A grown-up will look at it.'),
      ui.field('My wish', input),
      count,
      h('p.sh-wish__label', null, 'Pick a picture'),
      ui.pickGrid({ label: 'Pick a picture', value: icon, options: ['🎁'].concat(EMOJI.filter((e) => e !== '🎁')), onChange: (v) => { icon = v; } }),
    ],
    actions: [
      {
        label: 'Send my wish', icon: '🌠', id: 'sh-wish-send',
        onClick: () => {
          if (sent) return true;                             // one wish for one sheet, however fast he taps
          const result = app.commit((state) => addWish(state, { icon, text, now: app.now() }));
          if (!result.ok) {
            app.toast(result.message);
            return false;
          }
          sent = true;
          audio.done();
          app.toast('Your wish is with the grown-ups now.');
          return true;
        },
      },
      { label: 'Not now', kind: 'ghost', id: 'sh-wish-no' },
    ],
  });
}

function wishRow(w) {
  let sub;
  let tag;
  if (w.state === 'open') {
    tag = 'Waiting';
    sub = 'A grown-up will look at it.';
  } else if (w.state === 'granted') {
    tag = 'Yes';
    sub = 'It is on a shelf now.';
  } else {
    tag = 'Not this one';
    sub = w.reply ? 'A grown-up says: "' + w.reply + '"' : 'A grown-up said not this time.';
  }
  return h('li', { class: ['sh-wishrow', 'sh-wishrow--' + w.state], dataset: { wish: w.id } },
    h('span.sh-wishrow__icon.emoji', { 'aria-hidden': 'true' }, w.icon || '⭐'),
    h('div.sh-wishrow__main', null,
      h('p.sh-wishrow__text', null, w.text),
      h('p.sh-wishrow__sub', null, h('span.sh-wishrow__tag', null, tag), h('span', null, sub))));
}

function wishSection(app, v) {
  const open = v.wishes.filter((w) => w.state === 'open');
  const answered = v.wishes.filter((w) => w.state !== 'open').reverse().slice(0, ANSWERED_SHOWN);
  return h('section.section', { id: 'sh-wishes', 'aria-label': 'Wishes' },
    open.length || answered.length ? h('ul.sh-wishlist', null, open.map(wishRow), answered.map(wishRow)) : null,
    h('div.sh-wishask', null,
      ui.button('Wish for something else', { kind: 'ghost', icon: '🌠', id: 'sh-wish', disabled: !v.canWish, onClick: () => openWish(app) }),
      v.canWish ? null : h('p.sh-near', null, ui.plural(v.openWishes, 'wish', 'wishes') + ' are waiting. A grown-up will look at them.')));
}

// ---------------------------------------------------------------------------
// Closed
// ---------------------------------------------------------------------------

function closedCard(v) {
  return h('div.sh-closed', { id: 'sh-closed' },
    ui.svg(ui.artMarkup('shutterSvg'), 'sh-closed__pic'),
    h('h2.sh-closed__title', null, v.closedText || 'Open tomorrow'),
    h('p.sh-closed__text', null, 'The shop is closed for now. Your coins and tickets are safe.'));
}

export function render(app, root) {
  const mem = app.mem.shop || (app.mem.shop = { all: false, enjoyed: false });
  const v = look(app);
  const body = ui.page(app, root, { title: 'Shop', tab: 'shop', back: '#/today' });
  const add = (node) => { if (node) body.append(node); };

  if (!v.open) {
    add(closedCard(v));
    add(pocketSection(app, v, false));
    add(enjoyedFold(v, mem));
    return undefined;
  }

  add(goalCard(app, v, mem));
  add(potRow(app));
  add(pocketSection(app, v, true));
  const shelves = v.shelves.filter((s) => s.items.length);
  const total = shelves.reduce((n, s) => n + s.items.length, 0);
  if (!total) {
    add(petRow(app));
    add(ui.empty({ icon: '🛍️', title: 'The shelves are empty', text: 'A grown-up can put rewards here.' }));
  } else {
    if (mem.all) {
      add(petRow(app));
      for (const s of shelves) add(ui.section(s.label, rows(app, s.items, s.id)));
    } else {
      add(nowSection(app, v));
    }
    add(ui.button(mem.all ? 'Show less' : 'See all ' + total + ' rewards', {
      kind: 'ghost', id: 'sh-all', block: true, icon: ui.icon(mem.all ? 'up' : 'down'),
      onClick: () => {
        mem.all = !mem.all;
        app.rerender();
        if (!mem.all) window.scrollTo(0, 0);
      },
    }));
  }
  add(monsterSection(app, mem));
  add(wishSection(app, v));
  add(enjoyedFold(v, mem));
  // When the pet comes home the trips are there again.
  const out = (petView(app.state, app.now()) || {}).trip;
  if (!out) return undefined;
  const timer = setTimeout(() => app.rerender(), Math.max(1000, new Date(out.until).getTime() - app.now().getTime() + 500));
  return () => clearTimeout(timer);
}
