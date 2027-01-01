// Louis Task: grown-ups' Rewards.
// The shelf editor (name, picture, shelf, price in tens from 10) with the time-to-earn line beside every price,
// the typical day and the two economy warnings, the pinned goal with its frozen price, tickets and wishes.
// Also exports the sheets Home shares: openPriceWish, openDeclineWish, openHandBack, giveTicket.

import * as ui from '../ui.js';
import { SHELVES, LIMITS, EMOJI, shelfRoom, FOODS, PET_ITEMS } from '../defaults.js';
import {
  shopView, typicalDay, estimate, economyWarnings, saveReward, setRewardActive,
  priceWish, declineWish, handBack, markGiven,
} from '../shop.js';
import { today } from '../rules.js';
import { levelView } from '../levels.js';
import { dayKey } from '../time.js';
import { formError, reasonPicker, priceControl, item, switchEl } from './pinpad.js';

const { h } = ui;

const REWARD_EMOJI = ['📺', '🎵', '📚', '🎲', '🎬', '♟️', '🛠️', '🏠', '📘', '🎟️', '🎁', '🍿', '🏕️', '🎳', '🧗', '🏊', '🎨', '🍗', '☕', '🦖', '🚌', '🧁', '🚲', '🎈'];

function round10(n) {
  return Math.max(10, Math.round(n / 10) * 10);
}

/** The suggested price range for a shelf at a typical day of T coins: [low, high]. */
export function priceRange(shelf, typical) {
  const t = Math.max(10, Number(typical) || 100);
  if (shelf === 'week') return [round10(2 * t), round10(5 * t)];
  if (shelf === 'big') return [round10(6 * t), round10(75 * t)];      // from a week of saving to about three months
  return [30, Math.max(30, round10((2 * t) / 3))];
}

function rangeWords(shelf, typical) {
  const [low, high] = priceRange(shelf, typical);
  return low === high ? ui.fmt(low) + ' coins' : ui.fmt(low) + ' to ' + ui.fmt(high) + ' coins';
}

function shelfLabel(id) {
  const s = SHELVES.find((x) => x.id === id);
  return s ? s.label : 'Shelf';
}

/** "today", "yesterday" or "on Mon 4 Jan", for a time stamp. */
function whenWords(app, at) {
  let day = null;
  try { day = dayKey(at); } catch (err) { day = null; }
  if (!day) return 'earlier';
  const words = ui.relDay(day, today(app.state, app.now()));
  if (words === 'Today' || words === 'Yesterday' || words === 'Tomorrow') return words.toLowerCase();
  return 'on ' + words;
}

// ---------------------------------------------------------------------------
// Sheets shared with Home
// ---------------------------------------------------------------------------

/** Price a wish onto a shelf. */
export function openPriceWish(app, wish) {
  const typical = typicalDay(app.state, app.now());
  const err = formError('wish-error');
  const onShelf = (id) => app.state.shop.rewards.filter((r) => r.active && r.shelf === id).length;
  const isFull = (id) => onShelf(id) >= shelfRoom(id);
  const room = SHELVES.find((s) => !isFull(s.id));
  let shelf = room ? room.id : 'today';
  let touched = false;
  const price = priceControl({ id: 'wish-price', value: priceRange(shelf, typical)[0], onChange: () => { touched = true; refresh(); } });
  const est = h('p.small', { id: 'wish-estimate' });
  const range = h('p.muted.small', { id: 'wish-range' });
  const full = ui.note('That shelf already has all the rewards it holds. Pick another shelf, or switch one off in Rewards first.', { icon: '📚', line: true });
  full.id = 'wish-full';
  function refresh() {
    est.textContent = estimate(price.get(), typical).text;
    range.textContent = 'Suggested for this shelf: ' + rangeWords(shelf, typical) + '.';
    full.hidden = !isFull(shelf);
  }
  refresh();
  ui.sheet({
    title: 'Price this wish', parent: true,
    body: [
      h('div.pa-wishline', null, h('span.emoji', { 'aria-hidden': 'true' }, wish.icon || '⭐'), h('span.bold', null, wish.text)),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'Shelf'),
        ui.segmented({
          label: 'Shelf', value: shelf,
          options: SHELVES.map((s) => ({ value: s.id, label: s.short + (isFull(s.id) ? ' (full)' : '') })),
          onChange: (v) => {
            shelf = v;
            if (!touched) price.set(priceRange(v, typical)[0]);
            refresh();
          },
        }),
        full),
      h('div.stack.stack--tight', null, h('span.field__label', null, 'Price in coins'), price.el, est, range),
      err.el,
    ],
    actions: [
      {
        label: 'Put it on the shelf', id: 'wish-save',
        onClick: () => {
          err.clear();
          const result = app.commit((state) => priceWish(state, { wishId: wish.id, shelf, price: price.get(), now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast('On the shelf. He will see it in the shop.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

/** "Not this one", with a short reason he can read. */
export function openDeclineWish(app, wish) {
  const err = formError('decline-error');
  const reason = reasonPicker({
    idPrefix: 'decline', max: LIMITS.reason, placeholder: 'Or type a short reason',
    chips: [
      { id: 'big', text: 'Too big for now' },
      { id: 'have', text: 'We already have something like it' },
      { id: 'talk', text: 'Let us talk about it first' },
    ],
  });
  const words = { big: 'Too big for now', have: 'We already have something like it', talk: 'Let us talk about it first' };
  ui.sheet({
    title: 'Not this one', parent: true,
    body: [
      h('div.pa-wishline', null, h('span.emoji', { 'aria-hidden': 'true' }, wish.icon || '⭐'), h('span.bold', null, wish.text)),
      h('p.muted', null, 'He can read your reason beside his wish, so keep it kind and short.'),
      reason.el, err.el,
    ],
    actions: [
      {
        label: 'Send the answer', id: 'decline-save',
        onClick: () => {
          const picked = reason.get();
          const reply = words[picked] || picked;
          if (!reply) {
            err.show('Say why first.');
            return false;
          }
          const result = app.commit((state) => declineWish(state, { wishId: wish.id, reply, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast('Answered. He sees your reason beside the wish.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

/** Hand a waiting ticket back for a full refund, with a reason. */
export function openHandBack(app, ticket) {
  const err = formError('handback-error');
  const reason = reasonPicker({
    idPrefix: 'handback', max: LIMITS.reason, placeholder: 'Or type a short reason',
    chips: [
      { id: 'cancelled', text: 'It was cancelled' },
      { id: 'week', text: 'We could not do it this week' },
      { id: 'mind', text: 'He changed his mind' },
    ],
  });
  const words = { cancelled: 'It was cancelled', week: 'We could not do it this week', mind: 'He changed his mind' };
  ui.sheet({
    title: 'Hand this ticket back?', parent: true,
    body: [
      h('div.pa-wishline', null, h('span.emoji', { 'aria-hidden': 'true' }, ticket.icon || '🎟️'), h('span.bold', null, ticket.name)),
      h('p', null, 'All ' + ui.coinsText(ticket.price) + ' go back into his wallet. He sees the reason in his coin history.'),
      reason.el, err.el,
    ],
    actions: [
      {
        label: 'Hand it back', id: 'handback-save',
        onClick: () => {
          const picked = reason.get();
          const text = words[picked] || picked;
          if (!text) {
            err.show('Say why first.');
            return false;
          }
          const result = app.commit((state) => handBack(state, { ticketId: ticket.id, by: 'parent', reason: text, now: app.now() }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast('Handed back. ' + ui.coinsText(result.amount) + ' are in his wallet again.');
          return true;
        },
      },
      { label: 'Keep the ticket', kind: 'ghost' },
    ],
  });
}

/** "Given": asks, because it cannot be taken back, then stamps the ticket "Enjoyed" and keeps it. */
export async function giveTicket(app, ticket) {
  const yes = await ui.confirmBox({
    title: 'Has he had it?', parent: true,
    text: '"' + ticket.name + '" will be stamped "Enjoyed". After that it can no longer be handed back for coins.',
    yes: 'Yes, given', no: 'Not yet',
  });
  if (!yes) return null;
  const result = app.commit((state) => markGiven(state, { ticketId: ticket.id, now: app.now() }));
  if (result && result.ok) app.toast('Stamped "Enjoyed".');
  else app.toast((result && result.message) || 'That did not work.');
  return result;
}

/** One waiting ticket as a list entry with "Given" and "Hand back" (used by Home and Rewards). */
export function ticketItem(app, ticket) {
  const late = ticket.waitingDays > 3;
  return item({
    icon: ticket.icon || '🎟️', title: ticket.name, sub: 'Bought ' + whenWords(app, ticket.boughtAt),
    end: ui.coins(ticket.price, { size: 'sm' }),
    dataset: { ticket: ticket.id }, class: late ? 'pa-item--late' : null,
    under: [late ? h('span.tag.tag--warn', null, 'Waiting ' + ui.plural(ticket.waitingDays, 'day')) : null],
    actions: [
      ui.button('Hand back', { kind: 'ghost', small: true, id: 'ticket-back-' + ticket.id, onClick: () => openHandBack(app, ticket) }),
      ui.button('Given', { small: true, icon: ui.icon('check'), id: 'ticket-given-' + ticket.id, onClick: () => giveTicket(app, ticket) }),
    ],
  });
}

/** One open wish as a list entry with "Price it" and "Not this one" (used by Home and Rewards). */
export function wishItem(app, wish) {
  return item({
    icon: wish.icon || '⭐', title: wish.text, sub: 'Wished ' + whenWords(app, wish.at),
    dataset: { wish: wish.id },
    actions: [
      ui.button('Not this one', { kind: 'ghost', small: true, id: 'wish-no-' + wish.id, onClick: () => openDeclineWish(app, wish) }),
      ui.button('Price it', { small: true, id: 'wish-price-' + wish.id, onClick: () => openPriceWish(app, wish) }),
    ],
  });
}

// ---------------------------------------------------------------------------
// The reward form
// ---------------------------------------------------------------------------

function openRewardForm(app, reward, shelfId) {
  const state = app.state;
  const typical = typicalDay(state, app.now());
  const isNew = !reward;
  const isGoal = !!reward && state.shop.goalRewardId === reward.id;
  const draft = {
    name: reward ? reward.name : '', icon: reward ? reward.icon : '🎁', shelf: reward ? reward.shelf : (shelfId || 'today'),
    perDay: (reward && reward.perDay) || 0,
  };
  const err = formError('reward-error');
  let touched = !isNew;
  const price = priceControl({
    id: 'reward-price', value: reward ? reward.price : priceRange(draft.shelf, typical)[0],
    onChange: () => { touched = true; refresh(); },
  });
  if (isGoal) price.setDisabled(true);
  const est = h('p.small', { id: 'reward-estimate' });
  const range = h('p.muted.small', { id: 'reward-range' });
  function refresh() {
    est.textContent = estimate(price.get(), typical).text;
    range.textContent = 'Suggested for this shelf: ' + rangeWords(draft.shelf, typical) + '.';
  }
  refresh();

  const icons = [...new Set([draft.icon, ...REWARD_EMOJI, ...EMOJI])];
  const shown = h('span.pa-picture__now.emoji', { 'aria-hidden': 'true' }, draft.icon);
  const grid = ui.pickGrid({
    label: 'Picture', value: draft.icon, options: icons, class: 'pa-emoji',
    onChange: (v) => { draft.icon = v; shown.textContent = v; showGrid(false); },
  });
  const gridBtn = ui.button('Choose a picture', { kind: 'ghost', small: true, id: 'reward-picture', onClick: () => showGrid(grid.hidden) });
  function showGrid(open) {
    grid.hidden = !open;
    gridBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  showGrid(false);

  ui.sheet({
    title: isNew ? 'Add a reward' : 'Change a reward', parent: true, class: 'pa-form-sheet',
    body: [
      ui.field('Name', ui.textInput({
        id: 'reward-name', value: draft.name, maxLength: LIMITS.rewardName, placeholder: 'For example: Choose the pudding',
        onInput: (v) => { draft.name = v; },
      })),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'Picture'),
        h('div.pa-picture', null, shown, gridBtn),
        grid),
      ui.field('Shelf', ui.segmented({
        label: 'Shelf', value: draft.shelf, options: SHELVES.map((s) => ({ value: s.id, label: s.short })),
        onChange: (v) => {
          draft.shelf = v;
          if (!touched && !isGoal) price.set(priceRange(v, typical)[0]);
          refresh();
        },
      })),
      h('div.stack.stack--tight', null,
        h('span.field__label', null, 'Price in coins (tens, from 10)'),
        price.el, est, range,
        isGoal ? ui.note('This is his goal, so its price is frozen until he buys it or picks another.', { icon: '📌' }) : null),
      h('div.pa-setting', { id: 'reward-limit' },
        h('div.pa-setting__text', null,
          h('span.bold', null, 'The most in one day'),
          h('span.muted.small', null, '0 means no limit. Unused tickets cannot be piled up beyond this either.')),
        ui.stepper({ value: draft.perDay, min: 0, max: 9, label: 'The most in one day', onChange: (n) => { draft.perDay = n; } })),
      err.el,
    ],
    actions: [
      {
        label: isNew ? 'Add to the shelf' : 'Save', id: 'reward-save',
        onClick: () => {
          err.clear();
          if (!draft.name.trim()) {
            err.show('Give the reward a name.');
            return false;
          }
          const patch = { name: draft.name, icon: draft.icon, shelf: draft.shelf, perDay: draft.perDay };
          if (!isGoal) patch.price = price.get();
          if (!isNew) patch.id = reward.id;
          const result = app.commit((s) => saveReward(s, { reward: patch }));
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast(isNew ? 'Added to ' + shelfLabel(draft.shelf) + '.' : 'Saved. The shop shows it at once.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

// ---------------------------------------------------------------------------
// The Rewards screen
// ---------------------------------------------------------------------------

function economyCard(app, typical) {
  const warnings = economyWarnings(app.state, app.now());
  const card = ui.card({ title: 'What he can earn', id: 'rw-economy' },
    h('p', { id: 'rw-typical' }, 'A typical day is about ', h('strong', null, ui.fmt(typical) + ' coins'), '.'),
    h('p.muted.small', null, 'Worked out from the tasks that are on. After two weeks it follows what he really earns.'),
    h('ul.pa-bullets.small', null,
      h('li', null, 'His pet: food from ' + Math.min(...FOODS.map((f) => f.price)) + ' coins, about 30 a day. These small swaps need no grown-up.'),
      h('li', null, 'Screen time and small treats: ' + rangeWords('today', typical) + '.'),
      h('li', null, 'Save up: ' + rangeWords('week', typical) + '.'),
      h('li', null, 'Big goal: ' + rangeWords('big', typical) + '.')));
  if (warnings.length) {
    for (const w of warnings) card.append(ui.note(w.text, { warn: true, icon: '⚖️', class: 'pa-economy-warning' }));
  } else {
    card.append(ui.note('Prices are in step with what he can earn.', { icon: '✅' }));
  }
  return card;
}

function rewardItem(app, reward, typical) {
  const state = app.state;
  const isGoal = state.shop.goalRewardId === reward.id;
  const est = estimate(reward.price, typical);
  // "about 12 days" sits beside the price; the slower "saves a third" line goes under the name for the dearer shelves.
  const cut = String(est.text || '').indexOf(', about');
  const third = reward.shelf !== 'today' && cut >= 0 ? 'About' + est.text.slice(cut + 7) : '';
  return item({
    icon: reward.icon, title: reward.name, off: !reward.active, dataset: { reward: reward.id },
    sub: third,
    end: switchEl({
      id: 'reward-on-' + reward.id, checked: !!reward.active, label: reward.name + ': on the shelf',
      onChange: async (on, input) => {
        if (!on && isGoal) {
          const yes = await ui.confirmBox({
            title: 'This is his goal', parent: true,
            text: 'Taking it off the shelf clears his goal bar. He can pin another goal in the shop.',
            yes: 'Take it off', no: 'Leave it on',
          });
          if (!yes) {
            input.checked = true;
            return;
          }
        }
        const result = app.commit((s) => setRewardActive(s, { rewardId: reward.id, active: on }));
        if (!result || !result.ok) app.toast((result && result.message) || 'That did not work.');
      },
    }),
    under: [
      reward.active && reward.weekend ? h('span.tag.tag--line', null, 'Saturday and Sunday') : null,
      reward.active && reward.perDay ? h('span.tag.tag--line', null, 'At most ' + reward.perDay + ' a day') : null,
      isGoal ? h('span.tag.pa-goal-tag', null, '📌 His goal: price frozen at ' + ui.fmt(reward.price)) : null,
      !reward.active ? h('span.tag.tag--line', null, 'Off the shelf') : null,
    ],
    tags: [ui.coins(reward.price, { size: 'sm' }), h('span.pa-est', null, est.short)],
    actions: [ui.button('Change', {
      kind: 'ghost', small: true, id: 'reward-edit-' + reward.id, label: 'Change ' + reward.name,
      onClick: () => openRewardForm(app, reward),
    })],
  });
}

function shelfSection(app, shelf, typical) {
  const rewards = app.state.shop.rewards.filter((r) => r.shelf === shelf.id);
  const on = rewards.filter((r) => r.active).sort((a, b) => a.price - b.price);
  const off = rewards.filter((r) => !r.active);
  const full = on.length >= shelfRoom(shelf.id);
  const list = h('div.list', null, [...on, ...off].map((r) => rewardItem(app, r, typical)));
  return ui.section(shelf.label,
    rewards.length ? list : h('p.muted', null, 'Nothing on this shelf yet.'),
    h('div.pa-shelf-foot', null,
      ui.button('Add a reward', {
        kind: 'ghost', small: true, icon: ui.icon('plus'), id: 'reward-add-' + shelf.id, disabled: full,
        onClick: () => openRewardForm(app, null, shelf.id),
      }),
      h('span.muted.small', null, full
        ? 'This shelf has ' + shelfRoom(shelf.id) + ' rewards, the most it holds. Switch one off to add another.'
        : on.length + ' of ' + shelfRoom(shelf.id) + ' on the shelf.')));
}

function petSection(app) {
  const name = (levelView(app.state, app.now()).companion || {}).name || 'His pet';
  const low = Math.min(...PET_ITEMS.map((x) => x.price));
  const high = Math.max(...PET_ITEMS.map((x) => x.price));
  return ui.section('His pet, in the app',
    h('div.list', null,
      ui.row({ icon: '🍎', title: 'Food for ' + name, sub: 'It gets a little hungry at breakfast time, at lunchtime and at teatime. Settings has a switch for this.', end: ui.coins(FOODS[0].price, { size: 'sm' }) }),
      ui.row({ icon: '🎨', title: 'Colours, hats, clothes, rooms and toys', sub: low + ' to ' + high + ' coins each. His for good, with a 10-minute undo. New monsters are never for sale: they hatch from eggs, and coins he earns bring those. The first comes on day one, and each egg takes longer than the one before.' })));
}

function ticketsSection(app, view) {
  const waiting = view.tickets.waiting;
  const enjoyed = view.tickets.enjoyed.slice(0, 10);
  const returned = view.tickets.returned.slice(0, 5);
  const section = ui.section('Tickets');
  if (!waiting.length && !enjoyed.length && !returned.length) {
    section.append(h('p.muted', null, 'No tickets yet. When he swaps coins for a reward, his ticket waits here until you mark it "Given".'));
    return section;
  }
  if (waiting.length) {
    section.append(h('div.list', { id: 'rw-tickets-waiting' }, waiting.map((t) => ticketItem(app, t))));
  } else {
    section.append(h('p.muted', null, 'No ticket is waiting.'));
  }
  const closed = [
    ...enjoyed.map((t) => ui.row({
      icon: t.icon || '🎟️', title: t.name, sub: 'Enjoyed ' + whenWords(app, t.closedAt || t.boughtAt),
      end: h('span.tag', null, 'Enjoyed'),
    })),
    ...returned.map((t) => ui.row({
      icon: t.icon || '🎟️', title: t.name,
      sub: 'Handed back ' + whenWords(app, t.closedAt || t.boughtAt) + (t.note ? ': ' + t.note : ''),
      end: h('span.tag.tag--line', null, 'Handed back'),
    })),
  ];
  if (closed.length) {
    section.append(h('details.pa-fold', { id: 'rw-tickets-closed' },
      h('summary', null, 'Earlier tickets (' + closed.length + ')'), ui.list({ plain: true }, closed)));
  }
  return section;
}

function wishesSection(app, view) {
  const open = view.wishes.filter((w) => w.state === 'open');
  const answered = view.wishes.filter((w) => w.state !== 'open').reverse().slice(0, 10);
  const section = ui.section('Wishes');
  if (!open.length && !answered.length) {
    section.append(h('p.muted', null, 'No wishes yet. He can wish for a reward in the shop, and you decide here.'));
    return section;
  }
  if (open.length) section.append(h('div.list', { id: 'rw-wishes-open' }, open.map((w) => wishItem(app, w))));
  else section.append(h('p.muted', null, 'No wish is waiting.'));
  if (answered.length) {
    section.append(h('details.pa-fold', { id: 'rw-wishes-closed' },
      h('summary', null, 'Answered wishes (' + answered.length + ')'),
      ui.list({ plain: true }, answered.map((w) => ui.row({
        icon: w.icon || '⭐', title: w.text,
        sub: w.state === 'granted' ? 'On the shelf' : 'Not this one' + (w.reply ? ': ' + w.reply : ''),
        end: h('span', { class: ['tag', w.state !== 'granted' && 'tag--line'] }, w.state === 'granted' ? 'Priced' : 'Declined'),
      })))));
  }
  return section;
}

export function render(app, root) {
  const now = app.now();
  const typical = typicalDay(app.state, now);
  const view = shopView(app.state, now, { preview: true });
  const body = ui.page(app, root, { kind: 'parent', title: 'Rewards', tab: 'rewards' });

  const shelves = h('div.stack.stack--loose.pa-rewards__shelves');
  for (const shelf of SHELVES) shelves.append(shelfSection(app, shelf, typical));
  shelves.prepend(petSection(app));

  // Phones: what he can earn, then the shelves, then tickets and wishes. From 720 px the shelves sit on the left.
  body.append(h('div.pa-rewards', null,
    h('div.pa-rewards__economy', null, economyCard(app, typical)),
    shelves,
    h('div.stack.stack--loose.pa-rewards__side', null, ticketsSection(app, view), wishesSection(app, view))));
}
