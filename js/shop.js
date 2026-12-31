// Louis Task: the rewards shop. Tickets, hats, the pinned goal, wishes, and the small economy check.
// Pure: no clock, no storage, no page. Every function is given "now" when it needs the time.

import { toDate, addDays, shopIsOpen, parts, fmtHm, diffDays, dayKey, minutesOf, weekdayOf } from './time.js';
import {
  MIN_COINS, HATS, SHELVES, LIMITS, MAX_OPEN_WISHES, shelfRoom, UNDO_MINUTES,
  appDay, nextId, addEntry, cleanText, fmtCoins, fail, done, coinsOn, countsAsEarned, oneScarf,
} from './defaults.js';
import { balanceOf, potOf } from './levels.js';

const REAL_SHELVES = ['today', 'week', 'big'];
const MAX_PRICE = 100000;
const SLOW_WEEKS = 40;            // a far-off dream may take months, but not for ever

/** A shop price: whole coins, at least 10, a multiple of 5. */
export function fixPrice(value) {
  let n = Number(value);
  if (!Number.isFinite(n)) n = MIN_COINS;
  n = Math.ceil(Math.round(n) / 5) * 5;
  if (n < MIN_COINS) n = MIN_COINS;
  if (n > MAX_PRICE) n = MAX_PRICE;
  return n;
}

function findReward(state, rewardId) {
  return (state.shop.rewards || []).find((r) => r.id === rewardId) || null;
}

function isReal(reward) {
  return REAL_SHELVES.includes(reward.shelf);
}

/** The most he can get in a day: 1 to 9, or null for no limit. */
function fixPerDay(value) {
  const n = Math.round(Number(value));
  return n >= 1 ? Math.min(9, n) : null;
}

function shelfFull(shelf) {
  return fail('shelf-full', `That shelf already has ${shelfRoom(shelf)} rewards. Switch one off first.`);
}

function activeOnShelf(state, shelf, exceptId) {
  return state.shop.rewards.filter((r) => r.active && r.shelf === shelf && r.id !== exceptId).length;
}

// ---------------------------------------------------------------------------------------------------------------
// The economy check
// ---------------------------------------------------------------------------------------------------------------

/**
 * The most the active tasks can pay on one weekday (0 = Sunday), counting one focus session and a full music session.
 * One-off tasks are left out. The school holiday switch is ignored so the number stays steady.
 */
export function dailyMax(state, weekday) {
  const school = (wd) => Array.isArray(state.settings.schoolDays) && state.settings.schoolDays.includes(wd);
  let sum = 0;
  for (const t of state.tasks) {
    if (!t.active || t.stage !== 'earning') continue;
    const r = t.repeat || { type: 'daily' };
    if (r.type === 'once') continue;
    if (r.type === 'weekdays' && !(r.days || []).includes(weekday)) continue;
    if (t.schoolOnly && !school(weekday)) continue;
    if (t.schoolNext && !school((weekday + 1) % 7)) continue;
    sum += coinsOn(t, '9999-12-31');
  }
  return sum;
}

function startDay(state) {
  if (state.meta.setupOn) return state.meta.setupOn;
  try { return dayKey(state.meta.createdAt); } catch { return null; }
}

/**
 * The typical day T, in coins. For the first 14 days: 0.7 x M + 15 rounded to the nearest 10, where M is the average
 * daily maximum from the active tasks (one focus session). After that: his real daily average over the last 14
 * days, rounded to the nearest 10. Days on which the app was not used at all (nothing ticked, folded away or paid)
 * are left out of that average, and with fewer than 7 used days the formula is kept, so a fortnight away does not
 * make every price look out of reach. Never less than 10.
 */
export function typicalDay(state, now) {
  const today = appDay(state, now);
  const start = startDay(state);
  const age = start ? diffDays(today, start) : 0;
  if (age >= 14) {
    const from = addDays(today, -14);
    const used = new Set();
    let sum = 0;
    for (const e of state.ledger) {
      if (e.day >= from && e.day < today && countsAsEarned(e)) {
        sum += e.amount;
        used.add(e.day);
      }
    }
    for (let i = 1; i <= 14; i += 1) {
      const day = addDays(today, -i);
      const d = state.days[day];
      if (d && (Object.keys(d.ticks || {}).length > 0 || Object.keys(d.skips || {}).length > 0)) used.add(day);
    }
    if (used.size >= 7) return Math.max(10, Math.round(sum / used.size / 10) * 10);
  }
  let week = 0;
  for (let wd = 0; wd < 7; wd += 1) week += dailyMax(state, wd);
  const m = week / 7;
  return Math.max(10, Math.round((0.7 * m + 15) / 10) * 10);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * How long a price takes at a typical day of `typical` coins.
 * estimate(1200, 100) -> { daysAll: 12, daysThird: 36, weeksThird: 5,
 *   text: 'At about 100 coins a day: about 12 days if he saves everything, about 5 weeks if he saves a third.' }
 */
export function estimate(price, typical) {
  const t = Math.max(10, Number(typical) || 0);
  const p = Math.max(0, Number(price) || 0);
  const daysAll = Math.max(1, Math.ceil(p / t));
  const daysThird = Math.max(1, Math.ceil((p * 3) / t));
  const weeksThird = Math.max(1, Math.round(daysThird / 7));
  const all = `about ${plural(daysAll, 'day')}`;
  const third = daysThird < 14 ? `about ${plural(daysThird, 'day')}` : `about ${plural(weeksThird, 'week')}`;
  return {
    daysAll, daysThird, weeksThird,
    short: all,
    text: `At about ${fmtCoins(t)} coins a day: ${all} if he saves everything, ${third} if he saves a third.`,
  };
}

/**
 * The two warnings of the small economy check:
 *   'no-small-reward': no real reward costs T or less;
 *   'slow-goal': a Big goal would take more than 8 weeks when saving a third (one for each such reward).
 */
export function economyWarnings(state, now) {
  const t = typicalDay(state, now);
  const real = state.shop.rewards.filter((r) => r.active && isReal(r));
  const out = [];
  if (!real.some((r) => r.price <= t)) {
    out.push({
      id: 'no-small-reward',
      text: `No reward costs ${fmtCoins(t)} coins or less. Add one small treat he can earn in a day.`,
    });
  }
  for (const r of real) {
    if (r.shelf !== 'big') continue;
    const weeks = (r.price * 3) / t / 7;
    if (weeks > SLOW_WEEKS) {
      out.push({
        id: 'slow-goal', rewardId: r.id,
        text: `"${r.name}" would take about ${Math.round(weeks)} weeks if he saves a third. Think about a lower price.`,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// What the Shop screen shows
// ---------------------------------------------------------------------------------------------------------------

/** The goal bar: wallet against the price of the pinned goal. null when nothing is pinned. */
export function goalView(state) {
  const reward = state.shop.goalRewardId ? findReward(state, state.shop.goalRewardId) : null;
  if (!reward) return null;
  const balance = balanceOf(state);
  // What he puts aside counts too: saving never sets his goal back.
  const all = balance + potOf(state);
  const have = Math.min(all, reward.price);
  const toGo = Math.max(0, reward.price - all);
  return {
    rewardId: reward.id, name: reward.name, icon: reward.icon, price: reward.price,
    have, toGo, ready: balance >= reward.price,
    percent: Math.round((have / Math.max(1, reward.price)) * 100),
    text: toGo === 0
      ? `${fmtCoins(reward.price)} of ${fmtCoins(reward.price)}. ${balance >= reward.price ? 'You can get it now.' : 'Take coins out of your pot to get it.'}`
      : `${fmtCoins(all)} of ${fmtCoins(reward.price)}. ${fmtCoins(toGo)} to go.`,
  };
}

function hatUndoOffer(state, now) {
  const limit = UNDO_MINUTES * 60000;
  const t = toDate(now).getTime();
  const refunded = new Set(state.ledger.filter((e) => e.type === 'refund' && e.ref).map((e) => e.ref));
  for (let i = state.ledger.length - 1; i >= 0; i -= 1) {
    const e = state.ledger[i];
    if (e.type !== 'spend' || !e.hatId || refunded.has(e.id)) continue;
    const age = t - new Date(e.at).getTime();
    if (age > limit) break;
    if (age < -60000) continue;
    if (!(state.monsters.hats || []).includes(e.hatId)) continue;
    return { ledgerId: e.id, hatId: e.hatId, until: new Date(new Date(e.at).getTime() + limit).toISOString() };
  }
  return null;
}

/**
 * Everything the Shop screen needs: whether it is open, the three shelves, hats, tickets, wishes and the goal bar.
 * Pass { preview: true } as the third argument while "Grown-up is here" is on: the shop then counts as open.
 */
export function shopView(state, now, opts) {
  const preview = opts === true || !!(opts && opts.preview);
  const p = parts(state.settings);
  const balance = balanceOf(state);
  const open = preview || shopIsOpen(state.settings, now);
  const typical = typicalDay(state, now);
  const goalId = state.shop.goalRewardId;
  const goalReward = goalId ? findReward(state, goalId) : null;

  // What the "swap" sheet says: "You will have 190 left. Your goal bar will show 190 of 1,200."
  // The goal bar never reads more than its price, so the sentence does not either.
  const afterBuying = (r) => {
    const left = balance - r.price;
    const goal = goalReward && goalReward.id !== r.id ? { have: Math.min(left, goalReward.price), price: goalReward.price } : null;
    return {
      left,
      goal,
      text: `You will have ${fmtCoins(left)} left.${goal
        ? ` Your goal bar will show ${fmtCoins(goal.have)} of ${fmtCoins(goal.price)}.` : ''}`,
    };
  };

  const goal = goalView(state);
  const item = (r) => {
    const canAfford = balance >= r.price;
    const limit = dayLimit(state, r, appDay(state, now));
    return {
      id: r.id, name: r.name, icon: r.icon, shelf: r.shelf, price: r.price,
      canAfford, toGo: Math.max(0, r.price - balance),
      // What the screens say is still to go. For his goal the savings pot counts, as on its bar.
      still: r.id === goalId && goal ? goal.toGo : Math.max(0, r.price - balance),
      perDay: r.perDay || null, weekend: !!r.weekend, leftToday: limit.left, limitText: limit.message,
      canBuy: open && canAfford && !limit.reason,
      isGoal: r.id === goalId,
      estimate: estimate(r.price, typical),
      after: canAfford ? afterBuying(r) : null,
    };
  };

  const shelves = SHELVES.map((s) => ({
    id: s.id, label: s.label,
    items: state.shop.rewards.filter((r) => r.active && r.shelf === s.id).sort((a, b) => a.price - b.price).map(item),      // cheapest first
  }));

  const owned = new Set(state.monsters.hats || []);
  const hats = state.shop.rewards.filter((r) => r.active && r.shelf === 'hat' && r.hatId).map((r) => ({
    id: r.id, hatId: r.hatId, name: r.name, icon: r.icon, price: r.price,
    owned: owned.has(r.hatId), wearing: state.monsters.wearing === r.hatId,
    canAfford: balance >= r.price, toGo: Math.max(0, r.price - balance),
    canBuy: open && !owned.has(r.hatId) && balance >= r.price,
    // The same words as for a ticket, for the hat's swap sheet. null when it is his already or costs too much.
    after: !owned.has(r.hatId) && balance >= r.price ? afterBuying(r) : null,
  }));

  const t = toDate(now).getTime();
  const tickets = { waiting: [], enjoyed: [], returned: [] };
  for (const tk of state.shop.tickets) {
    const row = { ...tk, waitingDays: tk.state === 'waiting' ? Math.max(0, Math.floor((t - new Date(tk.boughtAt).getTime()) / 86400000)) : 0 };
    (tickets[tk.state] || tickets.waiting).push(row);
  }
  tickets.enjoyed.reverse();
  tickets.returned.reverse();

  const wishes = state.shop.wishes.map((w) => ({ ...w }));
  const openWishes = wishes.filter((w) => w.state === 'open').length;

  return {
    open, preview,
    opensAt: fmtHm(p.shopOpen), closesAt: fmtHm(p.shopClose),
    // After midnight the next opening is this same morning, so "tomorrow" would be wrong then.
    closedText: open ? '' : (minutesOf(now) < p.shopOpen ? 'Open in the morning' : 'Open tomorrow'),
    balance, typical,
    shelves, hats, tickets,
    wishes, openWishes, canWish: openWishes < MAX_OPEN_WISHES,
    goal,
    hatUndo: hatUndoOffer(state, now),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Buying, handing back, giving
// ---------------------------------------------------------------------------------------------------------------

/**
 * Some rewards (screen time) can only be had so many times a day, and unused tickets cannot be piled up beyond that.
 * -> { left, reason, message }   (left: how many more today, null without a limit; reason: null when he can get one)
 */
function dayLimit(state, reward, day) {
  if (reward.weekend && ![0, 6].includes(weekdayOf(day))) return { left: 0, reason: 'weekend', message: 'Only on Saturday and Sunday.' };
  if (!reward.perDay) return { left: null, reason: null, message: '' };
  const mine = state.shop.tickets.filter((t) => t.rewardId === reward.id && t.state !== 'returned');
  const today = mine.filter((t) => dayKey(new Date(t.boughtAt)) === day).length;
  const left = Math.max(0, reward.perDay - today);
  if (left === 0) return { left, reason: 'day-limit', message: 'That is all for today. More tomorrow.' };
  // Sunday's does not wait until Saturday's has been marked as given.
  if (!reward.weekend && mine.filter((t) => t.state === 'waiting').length >= reward.perDay) {
    return { left, reason: 'use-first', message: 'Use the ones in your ticket pocket first.' };
  }
  return { left, reason: null, message: '' };
}

/**
 * Swaps coins for a reward. The shop must be open (unless preview is true) and the wallet must hold the price.
 * A real reward becomes a golden ticket ('waiting'); a hat is his at once and goes straight on.
 * -> { ok, events: [], ticket } or { ok, events: [], hatId, ledgerId, undoUntil }
 */
export function buy(state, { rewardId, now, preview } = {}) {
  const at = toDate(now);
  const reward = findReward(state, rewardId);
  if (!reward || !reward.active) return fail('no-reward', 'That reward is not on the shelf.');
  if (!preview && !shopIsOpen(state.settings, at)) return fail('shop-closed', 'The shop is closed. It opens in the morning.');
  const isHat = reward.shelf === 'hat';
  if (isHat) {
    if (!reward.hatId || !HATS.some((h) => h.id === reward.hatId)) return fail('no-reward', 'That reward is not on the shelf.');
    if ((state.monsters.hats || []).includes(reward.hatId)) return fail('owned', 'That hat is already yours.');
  }
  const price = fixPrice(reward.price);
  const balance = balanceOf(state);
  if (balance < price) return fail('not-enough', `${fmtCoins(price - balance)} to go.`, { toGo: price - balance });
  const day = appDay(state, at);
  const limit = dayLimit(state, reward, day);
  if (limit.reason) return fail(limit.reason, limit.message);

  if (isHat) {
    const entry = addEntry(state, {
      at: at.toISOString(), day, type: 'spend', amount: -price, by: 'child', name: reward.name,
      hatId: reward.hatId, rewardId: reward.id,
    });
    state.monsters.hats.push(reward.hatId);
    state.monsters.wearing = reward.hatId;
    if (reward.hatId === 'scarf') oneScarf(state, 'hat');
    return done([], {
      hatId: reward.hatId, ledgerId: entry.id, price,
      undoUntil: new Date(at.getTime() + UNDO_MINUTES * 60000).toISOString(),
    });
  }

  const ticket = {
    id: nextId(state, 'T', 4), rewardId: reward.id, name: reward.name, icon: reward.icon, price,
    boughtAt: at.toISOString(), state: 'waiting', closedAt: null, note: '',
  };
  state.shop.tickets.push(ticket);
  const entry = addEntry(state, {
    at: at.toISOString(), day, type: 'spend', amount: -price, by: 'child', name: reward.name,
    ticketId: ticket.id, rewardId: reward.id,
  });
  if (state.shop.goalRewardId === reward.id) state.shop.goalRewardId = null;
  return done([], { ticket, ledgerId: entry.id, price });
}

/** "Oops, undo" for a hat, for 10 minutes: the coins come back and the hat goes back. */
export function undoHat(state, { ledgerId, now } = {}) {
  const at = toDate(now);
  const entry = state.ledger.find((e) => e.id === ledgerId);
  if (!entry || entry.type !== 'spend' || !entry.hatId) return fail('no-entry', 'That hat cannot be found.');
  if (state.ledger.some((e) => e.type === 'refund' && e.ref === entry.id)) return fail('already-undone', 'That hat has already gone back.');
  const age = at.getTime() - new Date(entry.at).getTime();
  if (age > UNDO_MINUTES * 60000 || age < -60000) return fail('too-late', 'Undo is only for the first 10 minutes.');
  entry.hidden = true;
  addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'refund', amount: -entry.amount, by: 'child',
    ref: entry.id, hatId: entry.hatId, name: entry.name, hidden: true,
  });
  state.monsters.hats = (state.monsters.hats || []).filter((h) => h !== entry.hatId);
  if (state.monsters.wearing === entry.hatId) state.monsters.wearing = null;
  return done([], { hatId: entry.hatId, amount: -entry.amount });
}

/** Hands a waiting ticket back for a full refund. `by` is 'child' or 'parent'; a grown-up can add a short reason. */
export function handBack(state, { ticketId, by, reason, now } = {}) {
  const at = toDate(now);
  const ticket = state.shop.tickets.find((t) => t.id === ticketId);
  if (!ticket) return fail('no-ticket', 'That ticket cannot be found.');
  if (ticket.state !== 'waiting') return fail('ticket-closed', 'That ticket has already been used or handed back.');
  const who = by === 'parent' ? 'parent' : 'child';
  const why = cleanText(reason, LIMITS.reason);
  ticket.state = 'returned';
  ticket.closedAt = at.toISOString();
  ticket.note = why;
  addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'refund', amount: ticket.price, by: who,
    ticketId: ticket.id, rewardId: ticket.rewardId, name: ticket.name, reason: why || null, away: who === 'parent',
  });
  return done([], { ticket, amount: ticket.price });
}

/** A grown-up gave the reward: the ticket is stamped "Enjoyed" and kept. */
export function markGiven(state, { ticketId, now } = {}) {
  const at = toDate(now);
  const ticket = state.shop.tickets.find((t) => t.id === ticketId);
  if (!ticket) return fail('no-ticket', 'That ticket cannot be found.');
  if (ticket.state !== 'waiting') return fail('ticket-closed', 'That ticket has already been used or handed back.');
  ticket.state = 'enjoyed';
  ticket.closedAt = at.toISOString();
  return done([], { ticket });
}

/** Pins one real reward as the goal (its price is then frozen), or clears the goal when rewardId is empty. */
export function setGoal(state, { rewardId } = {}) {
  if (!rewardId) {
    state.shop.goalRewardId = null;
    return done([]);
  }
  const reward = findReward(state, rewardId);
  if (!reward || !reward.active || !isReal(reward)) return fail('no-reward', 'Pick a reward from the shelves.');
  state.shop.goalRewardId = reward.id;
  return done([], { goal: goalView(state) });
}

// ---------------------------------------------------------------------------------------------------------------
// Wishes
// ---------------------------------------------------------------------------------------------------------------

/** He proposes a reward: one picture and up to 30 characters. At most 5 open wishes. */
export function addWish(state, { icon, text, now } = {}) {
  const at = toDate(now);
  const words = cleanText(text, LIMITS.wish);
  if (!words) return fail('need-text', 'Type your wish first.');
  if (state.shop.wishes.filter((w) => w.state === 'open').length >= MAX_OPEN_WISHES) {
    return fail('too-many-wishes', 'You have 5 wishes waiting. A grown-up will look at them.');
  }
  const wish = {
    id: nextId(state, 'W', 4), icon: cleanText(icon, LIMITS.icon) || '⭐', text: words,
    at: at.toISOString(), state: 'open', reply: '', rewardId: null,
  };
  state.shop.wishes.push(wish);
  return done([], { wish });
}

/** A grown-up says yes: the wish becomes a reward on a shelf at a price. */
export function priceWish(state, { wishId, shelf, price } = {}) {
  const wish = state.shop.wishes.find((w) => w.id === wishId);
  if (!wish) return fail('no-wish', 'That wish cannot be found.');
  if (wish.state !== 'open') return fail('wish-closed', 'That wish has already been answered.');
  if (!REAL_SHELVES.includes(shelf)) return fail('bad-shelf', 'Pick one of the three shelves.');
  if (activeOnShelf(state, shelf, null) >= shelfRoom(shelf)) return shelfFull(shelf);
  const reward = {
    id: nextId(state, 'R', 4), name: cleanText(wish.text, LIMITS.rewardName), icon: wish.icon, shelf,
    price: fixPrice(price), active: true, hatId: null, custom: true, perDay: null,
  };
  state.shop.rewards.push(reward);
  wish.state = 'granted';
  wish.rewardId = reward.id;
  return done([], { reward, wish });
}

/** A grown-up says "Not this one", with a short reason he can read. */
export function declineWish(state, { wishId, reply } = {}) {
  const wish = state.shop.wishes.find((w) => w.id === wishId);
  if (!wish) return fail('no-wish', 'That wish cannot be found.');
  if (wish.state !== 'open') return fail('wish-closed', 'That wish has already been answered.');
  wish.state = 'declined';
  wish.reply = cleanText(reply, LIMITS.reason);
  return done([], { wish });
}

// ---------------------------------------------------------------------------------------------------------------
// The shelf editor
// ---------------------------------------------------------------------------------------------------------------

/**
 * Adds a reward (no id) or changes one. Prices change at once, except the pinned goal, whose price is frozen.
 * At most 4 real rewards are on a shelf at a time.
 */
export function saveReward(state, { reward } = {}) {
  if (!reward || typeof reward !== 'object') return fail('bad-reward', 'There is nothing to save.');
  const existing = reward.id ? findReward(state, reward.id) : null;
  const notes = [];

  if (existing && existing.shelf === 'hat') {
    if (reward.active !== undefined) existing.active = !!reward.active;
    return done([], { reward: existing, notes: ['Hats keep their name and price.'] });
  }

  const name = reward.name !== undefined ? cleanText(reward.name, LIMITS.rewardName) : (existing ? existing.name : '');
  if (!name) return fail('need-name', 'Give the reward a name.');
  const shelf = reward.shelf !== undefined ? reward.shelf : (existing ? existing.shelf : 'today');
  if (!REAL_SHELVES.includes(shelf)) return fail('bad-shelf', 'Pick one of the three shelves.');
  let price = existing ? existing.price : MIN_COINS;
  if (reward.price !== undefined) {
    price = fixPrice(reward.price);
    if (price !== Number(reward.price)) notes.push(`Price set to ${fmtCoins(price)} coins: prices are 10 or more, in steps of 5.`);
  }
  const active = reward.active !== undefined ? !!reward.active : (existing ? existing.active : true);
  const perDay = reward.perDay !== undefined ? fixPerDay(reward.perDay) : (existing ? existing.perDay || null : null);
  const icon = reward.icon !== undefined ? (cleanText(reward.icon, LIMITS.icon) || '🎁') : (existing ? existing.icon : '🎁');

  if (existing && state.shop.goalRewardId === existing.id && price !== existing.price) {
    return fail('goal-frozen', 'This is his goal, so its price is frozen until he buys it or picks another.');
  }
  const joining = active && (!existing || !existing.active || existing.shelf !== shelf);
  if (joining && activeOnShelf(state, shelf, existing ? existing.id : null) >= shelfRoom(shelf)) {
    return shelfFull(shelf);
  }

  if (existing) {
    existing.name = name;
    existing.icon = icon;
    existing.shelf = shelf;
    existing.price = price;
    existing.active = active;
    existing.perDay = perDay;
    if (!active && state.shop.goalRewardId === existing.id) state.shop.goalRewardId = null;
    return done([], { reward: existing, notes });
  }
  const made = { id: nextId(state, 'R', 4), name, icon, shelf, price, active, hatId: null, custom: true, perDay };
  state.shop.rewards.push(made);
  return done([], { reward: made, notes });
}

/** Puts a reward on or off the shelf. Rewards are never deleted, so tickets and history keep their names. */
export function setRewardActive(state, { rewardId, active } = {}) {
  const reward = findReward(state, rewardId);
  if (!reward) return fail('no-reward', 'That reward cannot be found.');
  const on = !!active;
  if (on && !reward.active && isReal(reward) && activeOnShelf(state, reward.shelf, reward.id) >= shelfRoom(reward.shelf)) {
    return shelfFull(reward.shelf);
  }
  reward.active = on;
  if (!on && state.shop.goalRewardId === reward.id) state.shop.goalRewardId = null;
  return done([], { reward });
}
