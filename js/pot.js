// Louis Task: his savings pot. Coins he puts aside leave his wallet, and he can take them out again at any time.
// Every Monday some more grow: POT.grow for each POT.each coins that stayed in for the whole week before.
//
// It is all in the ledger, in entries of type 'pot': { amount: what the wallet gets, pot: what the pot gets, sub }.
//   sub 'in' and 'out' only move coins (pot is always -amount); 'grow' has a key for its Monday, so no week is paid twice.
// What grows is not earned: like a gift, it brings no eggs.

import { POT, addEntry, appDay, fail, done, fmtCoins } from './defaults.js';
import { balanceOf, potOf } from './levels.js';
import { addDays, mondayOf, toDate } from './time.js';

/** What grows in a week in which this many coins stayed in. */
export const growth = (coins) => Math.min(POT.most, Math.floor(Math.max(0, coins) / POT.each) * POT.grow);

function move(state, coins, by, now) {
  const at = toDate(now);
  return addEntry(state, {
    at: at.toISOString(), day: appDay(state, at), type: 'pot', sub: coins > 0 ? 'in' : 'out', amount: -coins, pot: coins, by,
  });
}

const whole = (coins) => Number.isInteger(coins) && coins >= 1;

export function putIn(state, { coins, now } = {}) {
  if (!whole(coins)) return fail('bad-amount', 'Pick how many coins.');
  if (coins > balanceOf(state)) return fail('not-enough', `You have ${fmtCoins(balanceOf(state))} coins in your wallet.`);
  move(state, coins, 'child', now);
  return done([], { coins });
}

export function takeOut(state, { coins, now } = {}) {
  if (!whole(coins)) return fail('bad-amount', 'Pick how many coins.');
  if (coins > potOf(state)) return fail('not-enough', `You have ${fmtCoins(potOf(state))} coins in your pot.`);
  move(state, -coins, 'child', now);
  return done([], { coins });
}

/** Coins that have to go back are not safe in the pot: what the wallet is short of comes out of it. */
export function coverFromPot(state, needed, by, now) {
  const short = Math.min(needed - balanceOf(state), potOf(state));
  if (short > 0) move(state, -short, by, now);
}

/** How many coins were in the pot each evening: day -> what changed that day, and what it held before the first of them. */
function changes(state) {
  const from = state.archive ? state.archive.before : null;           // a Monday
  const byDay = {};
  let held = (state.archive && state.archive.pot) || 0;
  let first = held ? from : null;
  for (const e of state.ledger) {
    if (!e.pot) continue;
    if (from && e.day < from) {
      held += e.pot;
      first = from;
    } else {
      byDay[e.day] = (byDay[e.day] || 0) + e.pot;
      if (!first || e.day < first) first = e.day;
    }
  }
  return { byDay, held, first };
}

/** The fewest coins in the pot on any evening of a week, up to a day: { low, held at the end }. */
function weekOf(byDay, held, monday, until) {
  let low = Infinity;
  let now = held;
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(monday, i);
    if (day > until) break;
    now += byDay[day] || 0;
    low = Math.min(low, now);
  }
  return { low, held: now };
}

/** Pays for each whole week that is over and not paid for yet, also when the app was not open. -> did anything grow? */
export function growPot(state, now) {
  const { byDay, held: start, first } = changes(state);
  if (!first) return false;
  const at = toDate(now);
  const thisMonday = mondayOf(appDay(state, at));
  const paid = new Map(state.ledger.filter((e) => e.type === 'pot' && e.key).map((e) => [e.key, e]));
  let held = start;
  let grew = false;
  for (let monday = mondayOf(first); monday < thisMonday; monday = addDays(monday, 7)) {
    const week = weekOf(byDay, held, monday, addDays(monday, 6));
    held = week.held;
    const next = addDays(monday, 7);
    const key = 'grow:' + next;
    const more = growth(week.low);
    const had = paid.get(key);
    if (had && more > had.pot) {              // paid before this device knew all that was in it (sync.js)
      byDay[next] = (byDay[next] || 0) + more - had.pot;
      had.pot = more;
      grew = true;
    }
    if (!more || had) continue;
    addEntry(state, { at: at.toISOString(), day: next, type: 'pot', sub: 'grow', amount: 0, pot: more, key, by: 'app', away: true });
    byDay[next] = (byDay[next] || 0) + more;
    grew = true;
  }
  return grew;
}

/** This week until today, as if `more` coins went in today: { today, monday, low, held now }. */
function thisWeek(state, now, more = 0) {
  const today = appDay(state, toDate(now));
  const monday = mondayOf(today);
  const { byDay, held } = changes(state);
  let before = held;
  for (const day of Object.keys(byDay)) if (day < monday) before += byDay[day];
  byDay[today] = (byDay[today] || 0) + more;
  return { today, monday, ...weekOf(byDay, before, monday, today) };
}

/**
 * { coins, next }   next: what grows if he leaves them in, { day: a Monday, coins }, or null with too few in the pot.
 * Coins put in during a week start with the next one.
 */
export function potView(state, now) {
  const coins = potOf(state);
  const { monday, low } = thisWeek(state, now);
  const soon = growth(low);
  const later = growth(coins);
  const next = soon ? { day: addDays(monday, 7), coins: soon } : later ? { day: addDays(monday, 14), coins: later } : null;
  return { coins, next };
}

const YEAR = 52;      // Mondays

/**
 * Once a week he is reminded of his pot, with an example: what it would hold if he put half of his coins in and left them
 * there. It is there from Monday on (coins put in on a Monday grow a week later), until he answers or puts coins in.
 * When more coins would not grow more, or half of them are too few to grow, the example is what is in the pot already.
 * -> null, or { wallet, put, pot, most, week, year }
 *   put: half of his coins, 0 when he need only leave in what is there; most: more than this cannot grow in a week
 *   week, year: { day, coins, more }, what the pot holds on that Monday, and how many of them have grown
 */
export function potTip(state, now) {
  const { today, monday } = thisWeek(state, now);
  if (state.meta.potTip && state.meta.potTip >= monday) return null;
  if (state.ledger.some((e) => e.type === 'pot' && e.sub === 'in' && e.day >= monday)) return null;
  const pot = potOf(state);
  const wallet = balanceOf(state);
  const half = Math.floor(wallet / 2);
  const put = half >= POT.each && growth(pot) < POT.most ? half : 0;
  if (!put && !growth(pot)) return null;

  let { low, held } = thisWeek(state, now, put);
  const start = held;
  const after = [];
  for (let i = 0; i < YEAR; i += 1) {
    held += growth(low);
    low = held;
    after.push({ day: addDays(monday, 7 * (i + 1)), coins: held, more: held - start });
  }
  // Coins put in later in the week only start with the next one.
  return { wallet, put, pot, most: growth(start) === POT.most, week: after[put && today > monday ? 1 : 0], year: after[YEAR - 1] };
}

/** He has seen this week's reminder: the next one comes on Monday. Each device keeps this for itself. */
export function tipSeen(state, now) {
  state.meta.potTip = mondayOf(appDay(state, toDate(now)));
  return done([]);
}
