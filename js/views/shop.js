// Louis Task: the Shop (child-more).
// The goal bar, three shelves of real rewards, monster hats, the ticket pocket and wishes.
// Everything shown (what he can afford, "N to go", the words of the swap sheet, opening hours)
// comes from shop.shopView(). There are no sales, offers or countdowns.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { shopView, buy, undoHat, handBack, setGoal, addWish } from '../shop.js';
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
    if (item) return { item, hat: false };
  }
  const hat = v.hats.find((x) => x.id === id);
  return hat ? { item: hat, hat: true } : null;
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
    foot.append(toGoLine(item.toGo));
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
      ui.coins(item.price)));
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
  if (!found || !found.item.canBuy || !found.item.after) {
    app.rerender();
    return;
  }
  const { item, hat } = found;
  let got = null;
  const sheet = ui.sheet({
    title: 'Swap coins?',
    class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', { 'aria-hidden': 'true' },
        hat ? ui.svg(ui.artMarkup('hatSvg', item.hatId), 'sh-sheet__hat') : h('span.emoji', null, item.icon || '🎁')),
      h('p.sh-sheet__ask', { id: 'sh-ask' }, 'Swap ' + ui.fmt(item.price) + ' coins for ' + (hat ? 'the ' : '') + item.name + '?'),
      h('p.sh-sheet__after', { id: 'sh-after' }, item.after.text),
    ],
    actions: [
      {
        label: hat ? 'Yes, get my hat' : 'Yes, get my ticket', kind: 'gold', id: 'sh-yes',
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
    if (got.ticket) showTicket(got.ticket);
    else showHat(app, item, got);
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

function showHat(app, item, got) {
  let undone = false;
  ui.sheet({
    title: 'The ' + item.name + ' is yours',
    class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', null, ui.monster(app, { mood: 'cheer', size: 'lg', hat: got.hatId })),
      h('p.center', null, 'Your monster is wearing it. You can change hats in the Tower.'),
    ],
    actions: [
      { label: 'OK', id: 'sh-hat-ok' },
      {
        label: 'Oops, undo', kind: 'ghost', id: 'sh-hat-oops',
        onClick: () => {
          if (!undone) undoTheHat(app, got.ledgerId);
          undone = true;
        },
      },
    ],
  });
}

function undoTheHat(app, ledgerId) {
  const result = app.commit((state) => undoHat(state, { ledgerId, now: app.now() }));
  app.toast(result.ok ? ui.coinsText(result.amount) + ' are back in your wallet.' : result.message);
}

// ---------------------------------------------------------------------------
// Hats
// ---------------------------------------------------------------------------

function hatTile(app, hat) {
  const pic = ui.svg(ui.artMarkup('hatSvg', hat.hatId), 'sh-hat__pic');
  const name = h('span.sh-hat__name', null, hat.name);
  if (hat.owned) {
    return h('div.sh-hat.sh-hat--owned', { dataset: { hat: hat.hatId }, role: 'group', 'aria-label': hat.name + ': yours' + (hat.wearing ? ', on now' : '') },
      pic, name, h('span.sh-hat__yours', null, ui.icon('check'), h('span', null, hat.wearing ? 'On now' : 'Yours')));
  }
  if (hat.canBuy) {
    return h('button.sh-hat.sh-hat--can', {
      type: 'button', id: 'sh-hat-' + hat.hatId, dataset: { hat: hat.hatId },
      'aria-label': 'Get the ' + hat.name + ', ' + ui.coinsText(hat.price),
      onclick: (ev) => openSwap(app, hat.id, ev),
    }, pic, name, ui.coins(hat.price, { size: 'sm' }), h('span.sh-hat__get', null, 'Get it'));
  }
  return h('div.sh-hat.sh-hat--far', { dataset: { hat: hat.hatId }, role: 'group', 'aria-label': hat.name + ': ' + ui.fmt(hat.toGo) + ' to go' },
    pic, name, ui.coins(hat.price, { size: 'sm' }), h('span.sh-hat__togo', null, ui.fmt(hat.toGo) + ' to go'));
}

function hatsSection(app, v) {
  if (!v.hats.length) return null;
  const sec = ui.section('Monster hats', h('p.sh-hint', null, 'A hat is yours straight away. Your monster puts it on.'));
  if (v.hatUndo) {
    const hat = v.hats.find((x) => x.hatId === v.hatUndo.hatId);
    sec.append(h('div.sh-undo', { id: 'sh-undo' },
      h('p', null, 'You got the ' + (hat ? hat.name : 'hat') + '. Changed your mind?'),
      ui.button('Oops, undo', { kind: 'ghost', id: 'sh-hat-undo', onClick: () => undoTheHat(app, v.hatUndo.ledgerId) })));
  }
  sec.append(h('div.sh-hats', null, v.hats.map((hat) => hatTile(app, hat))));
  return sec;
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
  const now = app.now();
  const v = look(app);
  const body = ui.page(app, root, { title: 'Shop', tab: 'shop', back: '#/today' });

  if (!v.open) {
    body.append(closedCard(v));
    if (v.tickets.waiting.length || v.tickets.enjoyed.length) body.append(pocketSection(app, v, mem, false));
    return undefined;
  }

  const goal = goalCard(v);
  if (goal) body.append(goal);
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
  const hats = hatsSection(app, v);
  if (hats) body.append(hats);
  body.append(pocketSection(app, v, mem, true));
  body.append(wishSection(app, v));

  // "Oops, undo" for a hat goes away by itself when its 10 minutes are over. No countdown is shown.
  let timer = null;
  if (v.hatUndo) {
    const wait = new Date(v.hatUndo.until).getTime() - now.getTime() + 1500;
    timer = setTimeout(() => app.rerender(), Math.max(1500, Math.min(wait, 11 * 60000)));
  }
  return () => {
    if (timer) clearTimeout(timer);
  };
}
