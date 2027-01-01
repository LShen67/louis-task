// Louis Task: his pet. The companion monster gets hungry, he feeds it with coins, and he chooses how it looks and lives.
// Pure: no clock, no storage, no page.
//
// Hunger is gentle on purpose. The tummy gets one bite emptier at breakfast time, at lunchtime and at teatime, and stops at
// empty however long he is away. A hungry pet says so and will not do tricks until it has eaten. It never gets ill,
// shrinks or runs away, nothing he has is lost, and the smallest task always pays for a snack.
// From Size 2 on it also has hearts. One goes each morning, and a trip to the playground or the nursery brings some back.

import { toDate, addDays, dayKey, diffDays, atTime, parts } from './time.js';
import {
  TUMMY, TUMMY_FLOOR, FOODS, PET_ITEMS, OWN_PAINT, FIRST_ROOM, TRICKS, UNDO_MINUTES, TRIPS, TRIP_MINUTES, LESSONS,
  JOY, oneEach, oneScarf, appDay, addEntry, fmtCoins, fail, done,
} from './defaults.js';
import { balanceOf, levelView, refreshLevels, heartsAt } from './levels.js';

const itemById = (id) => PET_ITEMS.find((x) => x.id === id) || null;

function companionOf(state) {
  const m = state.monsters;
  return (m.owned || []).find((o) => o.id === m.companionId) || null;
}

/** How many mealtimes (breakfast at wake-up, lunch when the afternoon begins, tea when the evening begins) lie between two moments. */
function mealsBetween(settings, from, to) {
  const p = parts(settings);
  const first = dayKey(from);
  const days = diffDays(dayKey(to), first);
  if (days < 0) return 0;
  if (days > TUMMY) return TUMMY;                          // long enough to be empty whatever it had
  let n = 0;
  for (let i = 0; i <= days; i += 1) {
    for (const minutes of [p.wake, p.afternoon, p.evening]) {
      const t = atTime(addDays(first, i), minutes).getTime();
      if (t > from.getTime() && t <= to.getTime()) n += 1;
    }
  }
  return n;
}

const LEVELS = [
  { id: 'hungry', words: 'Very hungry' },
  { id: 'peckish', words: 'Getting hungry' },
  { id: 'fine', words: 'Could eat a snack' },
  { id: 'fine', words: 'Happy tummy' },
  { id: 'fine', words: 'Happy tummy' },
  { id: 'full', words: 'Full up' },
];

/** The tummy now: { n, of, level: 'hungry' | 'peckish' | 'fine' | 'full', words }. */
export function tummy(state, now) {
  const at = toDate(now);
  const pet = state.pet;
  // With "gets hungry" switched off it is never hungry, whatever it last ate.
  const floor = state.settings.petHunger === false ? TUMMY_FLOOR : 0;
  const n = Math.max(floor, Math.min(TUMMY, pet.food - mealsBetween(state.settings, new Date(pet.at), at)));
  return { n, of: TUMMY, level: LEVELS[n].id, words: LEVELS[n].words };
}

const MOODS = [
  { id: 'low', words: 'Wants to play' },
  { id: 'low', words: 'Would like to play' },
  { id: 'fine', words: 'All right' },
  { id: 'fine', words: 'Happy' },
  { id: 'fine', words: 'Very happy' },
  { id: 'full', words: 'Super happy' },
];

/** How happy it is now: { n, of, level: 'low' | 'fine' | 'full', words }, or null while it is Size 1. */
export function happiness(state, now) {
  const n = heartsAt(state, now);
  return n === null ? null : { n, of: JOY, level: MOODS[n].id, words: MOODS[n].words };
}

/** How many of the tricks it knows: one for each size, and never fewer than it had learned before. */
function tricksKnown(state, stage) {
  return Math.min(TRICKS.length, Math.max(stage + 1, Number(state.pet.tricks) || 0));
}

/**
 * Feeds the pet: the coins go and the tummy fills. Food that does not fit is refused, so nothing is wasted.
 * Food makes it grow, together with the stars he earns by himself.
 * -> { ok, events, food, tummy, grew, trick }   (grew: it has just reached a new size; trick: the one that came with it, or null)
 */
export function feed(state, { foodId, now } = {}) {
  const at = toDate(now);
  const food = FOODS.find((f) => f.id === foodId);
  if (!food) return fail('no-food', 'That food is not in the kitchen.');
  const mine = companionOf(state);
  if (!mine) return fail('no-pet', 'Pick your monster first.');
  const before = tummy(state, at);
  if (before.n >= TUMMY) return fail('full', `${mine.name} is full up. Try again later.`);
  if (before.n + food.bites > TUMMY) return fail('too-big', `That is too big for ${mine.name} right now. Try something smaller.`);
  const balance = balanceOf(state);
  if (balance < food.price) return fail('not-enough', `${fmtCoins(food.price - balance)} more coins to go.`, { toGo: food.price - balance });
  const entry = addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'spend', amount: -food.price, by: 'child', name: food.name, foodId: food.id,
  });
  const size = levelView(state, at).stage;
  const known = tricksKnown(state, size);
  state.pet.food = before.n + food.bites;
  state.pet.at = at.toISOString();
  state.pet.bites += food.bites;
  const events = refreshLevels(state, at);
  const grown = levelView(state, at).stage;
  return done(events, {
    food, ledgerId: entry.id, tummy: tummy(state, at), grew: grown > size,
    trick: tricksKnown(state, grown) > known ? TRICKS[tricksKnown(state, grown) - 1] : null,
  });
}

function inUse(state, item) {
  const mine = companionOf(state);
  if (item.kind === 'paint') return !!mine && (mine.paint || OWN_PAINT) === item.id;
  if (item.kind === 'extra') return state.pet.extra === item.id;
  if (item.kind === 'wear') return state.pet.wear.includes(item.id);
  if (item.kind === 'room') return state.pet.room === item.id;
  return state.pet.out.includes(item.id);
}

function putOn(state, item) {
  if (item.kind === 'paint') {
    const mine = companionOf(state);
    if (mine) mine.paint = item.id;
  } else if (item.kind === 'extra') state.pet.extra = item.id;
  else if (item.kind === 'wear') {
    state.pet.wear = oneEach([...state.pet.wear, item.id]);
    if (item.slot === 'neck') oneScarf(state, 'wear');
  }
  else if (item.kind === 'room') state.pet.room = item.id;
  else if (!state.pet.out.includes(item.id)) state.pet.out.push(item.id);
}

/** What an item costs him now: his first colour is free. */
function priceOf(state, item) {
  return item.kind === 'paint' && state.pet.freePaint ? 0 : item.price;
}

/**
 * Gets something for the pet. It is his for good, and it goes on, or into the room, at once.
 * -> { ok, events: [], item, price, ledgerId }   (ledgerId is null for the free colour)
 */
export function buyItem(state, { itemId, now } = {}) {
  const at = toDate(now);
  const item = itemById(itemId);
  if (!item) return fail('no-item', 'That cannot be found.');
  if (!companionOf(state)) return fail('no-pet', 'Pick your monster first.');
  if (state.pet.items.includes(item.id)) return fail('owned', 'That is already yours.');
  const price = priceOf(state, item);
  const balance = balanceOf(state);
  if (balance < price) return fail('not-enough', `${fmtCoins(price - balance)} more coins to go.`, { toGo: price - balance });
  let ledgerId = null;
  if (price > 0) {
    ledgerId = addEntry(state, {
      at: at.toISOString(), day: appDay(state, at), type: 'spend', amount: -price, by: 'child', name: item.name, itemId: item.id,
    }).id;
  } else state.pet.freePaint = false;
  state.pet.items.push(item.id);
  putOn(state, item);
  return done([], { item, price, ledgerId });
}

/** Puts on, or puts away, something he has. A colour or a room is chosen; something to wear and a toy go on and off. */
export function useItem(state, { itemId } = {}) {
  const mine = companionOf(state);
  if (!mine) return fail('no-pet', 'Pick your monster first.');
  if (itemId === OWN_PAINT) {
    mine.paint = OWN_PAINT;
    return done([]);
  }
  if (itemId === FIRST_ROOM) {
    state.pet.room = FIRST_ROOM;
    return done([]);
  }
  const item = itemById(itemId);
  if (!item || !state.pet.items.includes(item.id)) return fail('not-owned', 'That is not yours yet.');
  if (item.kind === 'extra' && inUse(state, item)) state.pet.extra = null;
  else if (item.kind === 'wear' && inUse(state, item)) state.pet.wear = state.pet.wear.filter((id) => id !== item.id);
  else if (item.kind === 'toy' && inUse(state, item)) state.pet.out = state.pet.out.filter((id) => id !== item.id);
  else putOn(state, item);
  return done([], { item });
}

/** Where the pet is out: { id, name, icon, at, until }, or null when it is at home. Only the monster that was sent is out. */
export function tripNow(state, now) {
  const out = state.pet.trip;
  const trip = out && TRIPS.find((x) => x.id === out.id);
  if (!trip || (out.who && out.who !== state.monsters.companionId)) return null;
  const from = new Date(out.at).getTime();
  const until = from + TRIP_MINUTES * 60000;
  const t = toDate(now).getTime();
  return t >= from - 60000 && t < until ? { id: trip.id, name: trip.name, icon: trip.icon, at: out.at, until: new Date(until).toISOString() } : null;
}

/** Sends the pet out for an hour. It is happier at once, and at the nursery it learns the next trick. -> { ok, events: [], trip, trick, ledgerId } */
export function goTrip(state, { tripId, now } = {}) {
  const at = toDate(now);
  const trip = TRIPS.find((x) => x.id === tripId);
  if (!trip) return fail('no-trip', 'That place cannot be found.');
  const mine = companionOf(state);
  if (!mine) return fail('no-pet', 'Pick your monster first.');
  if (tripNow(state, at)) return fail('out', `${mine.name} is out already.`);
  const balance = balanceOf(state);
  if (balance < trip.price) return fail('not-enough', `${fmtCoins(trip.price - balance)} more coins to go.`, { toGo: trip.price - balance });
  const entry = addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'spend', amount: -trip.price, by: 'child', name: trip.name, tripId: trip.id,
  });
  state.pet.trip = { id: trip.id, at: at.toISOString(), who: mine.id };
  const trick = trip.id === 'school' ? LESSONS[state.pet.lessons] || null : null;
  if (trip.id === 'school') state.pet.lessons += 1;
  return done([], { trip, trick, ledgerId: entry.id });
}

/** Home before the hour is over. */
export function comeHome(state) {
  state.pet.trip = null;
  return done([]);
}

function lastBought(state, now) {
  const t = toDate(now).getTime();
  const back = new Set(state.ledger.filter((e) => e.type === 'refund' && e.ref).map((e) => e.ref));
  for (let i = state.ledger.length - 1; i >= 0; i -= 1) {
    const e = state.ledger[i];
    const age = t - new Date(e.at).getTime();
    if (age > UNDO_MINUTES * 60000) return null;
    if (e.type === 'spend' && e.itemId && !back.has(e.id) && age >= -60000 && state.pet.items.includes(e.itemId)) return e;
  }
  return null;
}

/** "Oops, undo" for something he has just got for the pet, for 10 minutes: the coins come back and the thing goes back. */
export function undoItem(state, { ledgerId, now } = {}) {
  const at = toDate(now);
  const entry = state.ledger.find((e) => e.id === ledgerId);
  if (!entry || entry.type !== 'spend' || !entry.itemId) return fail('no-entry', 'That cannot be found.');
  if (!state.pet.items.includes(entry.itemId)) return fail('already-undone', 'That has already gone back.');
  const age = at.getTime() - new Date(entry.at).getTime();
  if (age > UNDO_MINUTES * 60000 || age < -60000) return fail('too-late', 'Undo is only for the first 10 minutes.');
  entry.hidden = true;
  addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'refund', amount: -entry.amount, by: 'child',
    ref: entry.id, itemId: entry.itemId, name: entry.name, hidden: true,
  });
  const pet = state.pet;
  pet.items = pet.items.filter((id) => id !== entry.itemId);
  pet.out = pet.out.filter((id) => id !== entry.itemId);
  pet.wear = pet.wear.filter((id) => id !== entry.itemId);
  if (pet.extra === entry.itemId) pet.extra = null;
  if (pet.room === entry.itemId) pet.room = FIRST_ROOM;
  for (const o of state.monsters.owned) if (o.paint === entry.itemId) o.paint = OWN_PAINT;
  return done([], { itemId: entry.itemId, amount: -entry.amount });
}

/** Everything the My Pet screen needs. null when he has no monster yet. */
export function petView(state, now) {
  const mine = companionOf(state);
  if (!mine) return null;
  const at = toDate(now);
  const balance = balanceOf(state);
  const full = tummy(state, at);
  const level = levelView(state, at);
  const pet = state.pet;

  const show = (item) => {
    const owned = pet.items.includes(item.id);
    const price = priceOf(state, item);
    return {
      id: item.id, kind: item.kind, slot: item.slot || item.kind, name: item.name, price, free: !owned && price === 0,
      owned, on: owned && inUse(state, item),
      canBuy: !owned && balance >= price, toGo: owned ? 0 : Math.max(0, price - balance),
    };
  };
  const own = { id: OWN_PAINT, kind: 'paint', name: 'Its own colour', price: 0, free: false, owned: true, on: (mine.paint || OWN_PAINT) === OWN_PAINT, canBuy: false, toGo: 0 };
  const first = { id: FIRST_ROOM, kind: 'room', name: 'Meadow', price: 0, free: false, owned: true, on: pet.room === FIRST_ROOM, canBuy: false, toGo: 0 };
  const of = (kind) => PET_ITEMS.filter((x) => x.kind === kind).map(show);

  const knows = tricksKnown(state, level.stage);
  const tricks = TRICKS.map((t, i) => ({ id: t.id, name: t.name, icon: t.icon, known: i < knows }));
  const bought = lastBought(state, at);
  const joy = happiness(state, at);
  return {
    companion: level.companion, name: mine.name, stage: level.stage, nextGrow: level.nextGrow,
    tummy: full, happiness: joy,
    foods: FOODS.map((f) => ({
      ...f, fits: full.n + f.bites <= TUMMY, toGo: Math.max(0, f.price - balance),
      canBuy: full.n + f.bites <= TUMMY && balance >= f.price,
    })),
    bites: pet.bites,
    tricks: tricks.concat(LESSONS.map((t, i) => ({ ...t, known: i < pet.lessons }))),
    lesson: LESSONS[pet.lessons] || null,                    // what it learns at its next visit to the nursery
    nextTrick: level.nextGrow ? tricks[level.stage + 1] || null : null,       // the one that comes with the next size
    room: pet.room, out: [...pet.out],
    paints: [own, ...of('paint')], extras: of('extra'), clothes: of('wear'), rooms: [first, ...of('room')], toys: of('toy'),
    freePaint: pet.freePaint,
    trip: tripNow(state, at),
    trips: TRIPS.map((x) => ({ ...x, joy: joy ? Math.min(x.joy, JOY - joy.n) : 0, canBuy: balance >= x.price, toGo: Math.max(0, x.price - balance) })),
    undo: bought ? { ledgerId: bought.id, itemId: bought.itemId, name: bought.name, until: new Date(new Date(bought.at).getTime() + UNDO_MINUTES * 60000).toISOString() } : null,
  };
}
