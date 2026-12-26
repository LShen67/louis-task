// Louis Task: the Shop.
// The goal bar, three shelves of real rewards, the ticket pocket and wishes. Things for his pet are in My Pet.
// Everything shown (what he can afford, "N to go", the words of the swap sheet, opening hours)
// comes from shop.shopView(). There are no sales, offers or countdowns.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { shopView, buy, handBack, setGoal, addWish } from '../shop.js';
import { EMOJI, LIMITS } from '../defaults.js';

const h = ui.h;
const ENJOYED_SHOWN = 3;      // enjoyed tickets shown before "Show all"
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

function toGoLine(n) {
  return h('p.sh-togo', null, ui.svg(ui.artMarkup('coinSvg', { outline: true }), 'sh-togo__coin'), h('span', null, ui.fmt(n) + ' to go'));
}

// ---------------------------------------------------------------------------
// The goal bar
// ---------------------------------------------------------------------------

function goalCard(v) {
  const g = v.goal;
  if (!g) {
    const big = v.shelves.find((s) => s.id === 'big');
    if (!big || !big.items.length) return null;
    return ui.card({ flat: true, class: 'sh-goal sh-goal--none', id: 'sh-goal' },
      h('p', null, h('span.emoji', { 'aria-hidden': 'true' }, '📌 '), 'No goal yet. Pick one from the Big goal shelf.'));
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
// The shelves
// ---------------------------------------------------------------------------

function rewardCard(app, item) {
  const foot = h('div.sh-card__foot');
  if (item.canBuy) {
    foot.append(ui.button('Get it', {
      kind: 'gold', id: 'sh-get-' + item.id, label: 'Get it: ' + item.name + ', ' + ui.coinsText(item.price),
      icon: ui.svg(ui.artMarkup('ticketSvg'), 'sh-btn-ticket'),
      onClick: (ev) => openSwap(app, item.id, ev),
    }));
  } else {
    foot.append(item.limitText && item.canAfford ? h('p.sh-limit', null, item.limitText) : toGoLine(item.toGo));
  }
  if (item.shelf === 'big') {
    if (item.isGoal) {
      foot.append(h('p.sh-goaltag', null, h('span.emoji', { 'aria-hidden': 'true' }, '📌'), h('span', null, 'My goal')));
    } else {
      foot.append(ui.button('Make this my goal', {
        kind: 'ghost', id: 'sh-goal-' + item.id,
        onClick: () => {
          const result = app.commit((state) => setGoal(state, { rewardId: item.id }));
          if (result.ok) {
            audio.done();
            app.toast('Your goal is set.');
          } else {
            app.toast(result.message);
          }
        },
      }));
    }
  }
  // The picture and name open the sheet too when he can afford it; the gold button is the real control.
  const top = h('div.sh-card__top', { onclick: item.canBuy ? (ev) => openSwap(app, item.id, ev) : null },
    h('span.sh-card__icon.emoji', { 'aria-hidden': 'true' }, item.icon || '🎁'),
    h('div.sh-card__main', null,
      h('h3.sh-card__name', null, item.name),
      ui.coins(item.price),
      item.perDay ? h('p.sh-card__limit', null, item.perDay === 1 ? 'Once a day' : 'Up to ' + item.perDay + ' a day') : null));
  return h('article', { class: ['sh-card', item.isGoal && 'sh-card--goal', item.canBuy && 'sh-card--can'], dataset: { reward: item.id } },
    top, foot);
}

function shelfSection(app, shelf) {
  if (!shelf.items.length) return null;
  return ui.section(shelf.label, h('div.sh-shelf.grid-2', { dataset: { shelf: shelf.id } }, shelf.items.map((item) => rewardCard(app, item))));
}

// ---------------------------------------------------------------------------
// The swap sheet (the words and sums are the engine's)
// ---------------------------------------------------------------------------

function openSwap(app, rewardId, tap) {
  const found = findItem(look(app), rewardId);
  if (!found || !found.canBuy || !found.after) {
    app.rerender();
    return;
  }
  const item = found;
  let got = null;
  const sheet = ui.sheet({
    title: 'Swap coins?',
    class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', { 'aria-hidden': 'true' }, h('span.emoji', null, item.icon || '🎁')),
      h('p.sh-sheet__ask', { id: 'sh-ask' }, 'Swap ' + ui.fmt(item.price) + ' coins for: ' + item.name + '?'),
      h('p.sh-sheet__after', { id: 'sh-after' }, item.after.text),
    ],
    actions: [
      {
        label: 'Yes, get my ticket', kind: 'gold', id: 'sh-yes',
        onClick: () => {
          if (got) return;                                   // a second tap on the same button buys nothing more
          const result = app.commit((state) => buy(state, { rewardId, now: app.now(), preview: app.parent.preview }));
          if (result.ok) got = result;
          else app.toast(result.message);
        },
      },
      { label: 'Keep my coins', kind: 'ghost', id: 'sh-keep' },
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
function petCard(app) {
  return h('a.card.card--tap.sh-pet', { href: '#/pet', id: 'sh-to-pet' },
    ui.monster(app, { size: 'sm', class: 'sh-pet__pic' }),
    h('span.sh-pet__words', null, h('b', null, 'Things for my pet'), h('span', null, 'Food, colours, hats, rooms and toys')),
    ui.icon('chevron'));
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

function pocketSection(app, v, mem, canHandBack) {
  const waiting = v.tickets.waiting;
  const enjoyed = v.tickets.enjoyed;
  const sec = ui.section('My ticket pocket');
  sec.id = 'sh-pocket';
  if (!waiting.length && !enjoyed.length) {
    sec.append(ui.card({ flat: true, class: 'sh-pocket-empty' },
      h('p', null, 'Tickets you get wait here. Show one to a grown-up to have your treat.')));
    return sec;
  }
  const list = h('div.sh-tickets');
  for (const ticket of waiting) {
    const face = ticketFace(ticket);
    face.append(h('div.sh-ticket__foot', null,
      ui.coins(ticket.price, { size: 'sm' }),
      canHandBack
        ? ui.button('Hand back for my coins', { kind: 'ghost', id: 'sh-back-' + ticket.id, onClick: () => askHandBack(app, ticket) })
        : null));
    list.append(face);
  }
  const shown = mem.allEnjoyed ? enjoyed : enjoyed.slice(0, ENJOYED_SHOWN);
  for (const ticket of shown) {
    const face = ticketFace(ticket);
    face.append(h('span.sh-stamp', { 'aria-hidden': 'true' }, 'Enjoyed'));
    list.append(face);
  }
  sec.append(list);
  if (enjoyed.length > shown.length) {
    sec.append(h('div', null, ui.button('Show all ' + enjoyed.length + ' enjoyed tickets', {
      kind: 'link', id: 'sh-all-enjoyed',
      onClick: () => {
        mem.allEnjoyed = true;
        app.rerender();
      },
    })));
  }
  return sec;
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
  const sec = ui.section('Wishes');
  sec.id = 'sh-wishes';
  const open = v.wishes.filter((w) => w.state === 'open');
  const answered = v.wishes.filter((w) => w.state !== 'open').reverse().slice(0, ANSWERED_SHOWN);

  const ask = h('div.sh-wishask', null,
    h('p', null, v.canWish
      ? 'Wish for a treat you would like to see here.'
      : ui.plural(v.openWishes, 'wish', 'wishes') + ' are waiting. A grown-up will look at them.'),
    ui.button('Make a wish', { icon: '🌠', id: 'sh-wish', disabled: !v.canWish, onClick: () => openWish(app) }));
  sec.append(ui.card({ tint: true, class: 'sh-wishcard' }, ask));

  if (open.length || answered.length) {
    sec.append(h('ul.sh-wishlist', null, open.map(wishRow), answered.map(wishRow)));
  }
  return sec;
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
  const mem = app.mem.shop || (app.mem.shop = { allEnjoyed: false });
  const v = look(app);
  const body = ui.page(app, root, { title: 'Shop', tab: 'shop', back: '#/today' });

  if (!v.open) {
    body.append(closedCard(v));
    if (v.tickets.waiting.length || v.tickets.enjoyed.length) body.append(pocketSection(app, v, mem, false));
    return undefined;
  }

  const goal = goalCard(v);
  if (goal) body.append(goal);
  body.append(petCard(app));
  let shown = 0;
  for (const shelf of v.shelves) {
    const sec = shelfSection(app, shelf);
    if (sec) {
      body.append(sec);
      shown += 1;
    }
  }
  if (!shown) {
    body.append(ui.empty({ icon: '🛍️', title: 'The shelves are empty', text: 'A grown-up can put rewards here.' }));
  }
  body.append(pocketSection(app, v, mem, true));
  body.append(wishSection(app, v));

  return undefined;
}
