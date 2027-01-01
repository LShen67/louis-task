// Shared helpers for the engine tests, plus a few tests of the helpers themselves.
// Made-up names only: the child is "Sam", the playmate is "Alex".

import test from 'node:test';
import assert from 'node:assert/strict';

import { atTime, hm, addDays, weekdayOf, dayKey } from '../js/time.js';
import {
  createState, defaultRewards, FLOORS, MONSTERS, SUN_MEDALS, MIN_COINS, NAMED_TASKS, isScheduled, seqOf,
} from '../js/defaults.js';
import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';

/** Monday 4 January 2027. The week runs MON .. SUN = '2027-01-10'. */
/** The ten cards and the eleven rewards most tests play with, whatever the app starts a new family with. */
export const TEN = ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'brush-pm'];
/** A short list with homework on it. */
export const SIX = ['brush-am', 'maths', 'english', 'brush-pm', 'chess', 'play'];
const EXAMPLE_REWARDS = [
  ['r-music', 'Choose the music in the car', '🎵', 'today', 30],
  ['r-story', "Choose tonight's story", '📚', 'today', 40],
  ['r-game', 'Board or card game with a grown-up', '🎲', 'today', 50],
  ['r-show', '20 minutes of a show or game you pick (daytime)', '📺', 'today', 70],
  ['r-film', 'Choose the family film', '🎬', 'week', 150],
  ['r-chess-night', 'Chess night where you set the rules', '♟️', 'week', 150],
  ['r-make', 'Build or make something together', '🛠️', 'week', 200],
  ['r-friend', 'Friend over to play', '🏠', 'week', 250],
  ['r-book', 'New chess or puzzle book', '📘', 'big', 800],
  ['r-outing', 'Outing you choose (swimming, bowling, climbing)', '🎟️', 'big', 1200],
  ['r-set', 'New chess set or building set', '🎁', 'big', 1600],
];
export function exampleRewards() {
  return EXAMPLE_REWARDS.map(([id, name, icon, shelf, price]) => ({ id, name, icon, shelf, perDay: null, price, active: true, hatId: null, custom: false }))
    .concat(defaultRewards(100).filter((x) => x.shelf === 'hat'));
}

export const MON = '2027-01-04';
export const TUE = '2027-01-05';
export const WED = '2027-01-06';
export const THU = '2027-01-07';
export const FRI = '2027-01-08';
export const SAT = '2027-01-09';
export const SUN = '2027-01-10';

/** A local moment: at('2027-01-04', '16:30'). */
export function at(day, time = '12:00') {
  return atTime(day, hm(time));
}

/** A moment some seconds after another. */
export function plus(date, seconds) {
  return new Date(date.getTime() + seconds * 1000);
}

/** Asserts a result is ok and returns it. */
export function ok(result) {
  assert.ok(result, 'no result');
  assert.equal(result.ok, true, `expected ok, got ${result.error}: ${result.message}`);
  assert.ok(Array.isArray(result.events), 'a result that is ok carries an events list');
  return result;
}

/** Asserts a result failed with this code (and has plain words) and returns it. */
export function bad(result, code) {
  assert.ok(result, 'no result');
  assert.equal(result.ok, false, 'expected a refusal');
  assert.equal(result.error, code);
  assert.equal(typeof result.message, 'string');
  assert.ok(result.message.length > 3, 'a refusal has plain words');
  return result;
}

/**
 * A state with setup and the welcome finished, on `day` at `time`.
 * It plays with the TEN cards, music of 10 and 5 minutes, 10 coins for chess and for playing, and the example rewards
 * above. before: true, with fresh, is a family that started when chess and playing paid 10, with homework and without outside time and reading (a typical day of 110). gentle: true for the SIX cards; tasksOn: [ids]
 * for an exact list; all: true for the 16 older ones; fresh: true for exactly what the app gives a new family.
 */
export function setup(opts = {}) {
  const now = at(opts.day || MON, opts.time || '06:45');
  const state = createState(now);
  const args = { childName: 'Sam', friendName: 'Alex', now };
  if (!opts.fresh) {
    state.shop.rewards = exampleRewards();
    for (const t of state.tasks) if (t.timer.type === 'music') Object.assign(t.timer, { fullMinutes: 10, miniMinutes: 5 });
  }
  if (!opts.fresh || opts.before) for (const t of state.tasks) if (['chess', 'play'].includes(t.id)) t.coins = 10;
  // "All": the sixteen cards these tests were written with. Eating with cutlery and swimming came later, and have tests of their own.
  if (opts.all) args.tasksOn = state.tasks.map((t) => t.id).filter((id) => !['cutlery', 'swim'].includes(id));
  else if (opts.tasksOn) args.tasksOn = opts.tasksOn;
  else if (opts.before) args.tasksOn = ['maths', 'english', ...NAMED_TASKS.filter((id) => !['outside', 'read'].includes(id))];
  else if (opts.gentle && !opts.fresh) args.tasksOn = SIX;
  else if (opts.fresh) args.gentle = !!opts.gentle;
  else args.tasksOn = TEN;
  if (opts.schoolDays) args.schoolDays = opts.schoolDays;
  ok(rules.finishSetup(state, args));
  if (opts.starter !== false) ok(levels.pickStarter(state, { monsterId: 'pawnkin', name: 'Rooky' }));
  ok(rules.finishWelcome(state));
  return state;
}

/** Runs the 2-minute brush timer from `start` and ticks. Returns the tick result. */
export function brush(state, taskId, how, start) {
  ok(rules.startTimer(state, { taskId, now: start }));
  return rules.completeTask(state, { taskId, how, now: plus(start, 121) });
}

/** Runs the music timer for `minutes` from `start` and ticks. Returns the tick result. */
export function music(state, taskId, how, start, minutes = 10, variant) {
  ok(rules.startTimer(state, { taskId, now: start }));
  return rules.completeTask(state, { taskId, how, variant, now: plus(start, minutes * 60 + 1) });
}

/**
 * Runs one whole focus session from `start`: the focus time, a far-look that starts `lookDelay` seconds after the
 * chime, and the finish. Returns { result, end }.
 */
export function focusSession(state, start, lookDelay = 5) {
  ok(rules.startTimer(state, { taskId: 'focus', activity: 'homework', now: start }));
  const minutes = state.settings.focus.minutes;
  const chime = plus(start, minutes * 60);
  ok(rules.focusLook(state, { mode: 'look', now: plus(chime, lookDelay) }));
  const end = plus(chime, lookDelay + state.settings.focus.lookSeconds);
  return { result: rules.focusFinish(state, { now: end }), end };
}

/** Does one task for a day at a time, running its timer if it has one. Returns the tick result. */
export function doTask(state, taskId, day, time, how = 'solo', variant) {
  const task = state.tasks.find((t) => t.id === taskId);
  const start = at(day, time);
  const answer = task.kind === 'must' ? how : undefined;
  if (task.timer.type === 'brush') return brush(state, taskId, answer, start);
  if (task.timer.type === 'music') return music(state, taskId, answer, start, variant === 'mini' ? task.timer.miniMinutes : task.timer.fullMinutes, variant);
  return rules.completeTask(state, { taskId, how: answer, now: start });
}

const TIMES = {
  'brush-am': '07:10', ready: '07:20', outside: '17:00', maths: '16:00', english: '16:15', piano: '16:30',
  violin: '16:45', puzzles: '17:00', chess: '15:00', play: '15:10', help: '18:00', bag: '18:10', read: '18:20',
  'brush-pm': '18:30',
};

/**
 * Plays a whole day as well as it can be played: every scheduled card ticked "by myself", homework approved,
 * three focus sessions. The bedtime card belongs to the next morning and is left alone.
 * Returns the coins earned from tasks for that day (bonuses are not counted).
 */
export function playFullDay(state, day, opts = {}) {
  ok(rules.tick(state, at(day, '06:50')));
  if (state.tasks.some((t) => t.id === 'focus' && isScheduled(state, t, day))) {
    let start = at(day, '12:30');
    for (let i = 0; i < (opts.focus === undefined ? 3 : opts.focus); i += 1) {
      const { result, end } = focusSession(state, start);
      ok(result);
      start = plus(end, 60);
    }
  }
  for (const task of state.tasks) {
    if (task.kind === 'focus' || task.nextDayOnly) continue;
    if (!isScheduled(state, task, day)) continue;
    ok(doTask(state, task.id, day, TIMES[task.id] || '15:45', 'solo'));
  }
  ok(rules.approveAll(state, { now: at(day, '18:45') }));
  return taskCoins(state, day);
}

/** Coins earned from tasks (earn entries, less the child's own undos) for one day. */
export function taskCoins(state, day) {
  return state.ledger.filter((e) => e.day === day && (e.type === 'earn' || (e.type === 'undo' && !e.sub))).reduce((s, e) => s + e.amount, 0);
}

/** Bonus coins for one day, by sub ('allDone', 'sunChest', 'grownup', 'graduation'). */
export function bonusCoins(state, sub, day) {
  return state.ledger
    .filter((e) => e.type === 'bonus' && e.sub === sub && (!day || e.day === day))
    .reduce((s, e) => s + e.amount, 0);
}

/** A small seeded generator (mulberry32): the same seed always gives the same run. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

/** A stand-in for localStorage. `quota` (characters) makes setItem throw like a full device. */
export class MemoryStorage {
  constructor(quota) {
    this.map = new Map();
    this.quota = quota || Infinity;
    this.broken = false;
  }

  getItem(key) {
    if (this.broken) throw new Error('storage is switched off');
    return this.map.has(key) ? this.map.get(key) : null;
  }

  setItem(key, value) {
    if (this.broken) throw new Error('storage is switched off');
    const text = String(value);
    if (text.length > this.quota) {
      const err = new Error('The quota has been exceeded.');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, text);
  }

  removeItem(key) {
    this.map.delete(key);
  }
}

/** Puts a fake localStorage in place and returns a function that takes it away again. */
export function useStorage(storage) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  return () => {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  };
}

/**
 * The invariants that must hold after every single step, whatever happened.
 * `seen` (optional) is a list kept by the caller between calls: it proves the ledger is append-only.
 * shared: true for a state put together from several devices, whose entries are in the order they happened.
 */
export function checkInvariants(state, now, seen, { shared } = {}) {
  // 1. The balance is the sum of the ledger (on top of the folded days) and was never below zero at any point.
  const folded = state.archive || { balance: 0, lifetime: 0 };
  let running = folded.balance;
  const ids = new Set();
  let lastSeq = 0;
  for (const e of state.ledger) {
    assert.ok(Number.isInteger(e.amount), `entry ${e.id} is whole coins`);
    // Opening the app costs single coins, so a correction that stops at an empty wallet can be any number.
    if (e.sub !== 'open' && e.type !== 'correction' && e.type !== 'pot') assert.equal(Math.abs(e.amount) % 5, 0, `entry ${e.id} is a multiple of 5`);
    running += e.amount;
    if (!shared) assert.ok(running >= 0, `the balance went below zero at ${e.id}`);
    assert.ok(!ids.has(e.id), `ledger id ${e.id} is used twice`);
    ids.add(e.id);
    const seq = seqOf(e.id);
    if (!shared) assert.ok(seq > lastSeq, 'ledger ids rise');
    lastSeq = seq;
    if (e.type === 'earn' || e.type === 'bonus') {
      assert.ok(e.amount >= MIN_COINS, `${e.type} ${e.id} is at least 10`);
    }
    if (e.amount < 0) {
      assert.ok(['spend', 'undo', 'correction', 'pot'].includes(e.type), `only a spend, an undo, a correction or the savings pot lowers the balance (${e.id} ${e.type})`);
    }
    if (e.type === 'correction') assert.ok(e.reason && e.reason.length > 0, 'a correction always has a reason');
    if (e.type === 'note') assert.equal(e.amount, 0);
    if (e.type === 'pot') assert.ok(e.pot > 0 && e.amount === 0 && ['grow', 'fix'].includes(e.sub) || (e.pot && e.pot === -e.amount), 'the pot gets what the wallet gives');
    else assert.equal(e.pot, undefined);
    if (e.type === 'refund') assert.ok(e.amount > 0);
    if (e.type === 'undo') assert.ok(e.ref && e.hidden, 'an undo points at its entry and is hidden');
  }
  const w = rules.wallet(state);
  assert.equal(w.balance, running, 'wallet().balance equals the ledger sum');
  assert.ok(w.balance >= 0);
  assert.ok(w.lifetime >= 0);
  const earned = state.ledger.filter((e) => ['earn', 'bonus', 'undo'].includes(e.type)).reduce((s, e) => s + e.amount, folded.lifetime);
  assert.equal(w.lifetime, earned, 'lifetime = earn + bonus less own undos');

  // 2. The ledger is append-only.
  if (seen) {
    assert.ok(state.ledger.length >= seen.length, 'the ledger never gets shorter');
    seen.forEach((sig, i) => {
      const e = state.ledger[i];
      assert.equal(`${e.id}|${e.type}|${e.amount}|${e.day}`, sig, 'an old ledger entry was changed');
    });
    seen.length = 0;
    for (const e of state.ledger) seen.push(`${e.id}|${e.type}|${e.amount}|${e.day}`);
  }

  // 3. Every task pays at least 10, in steps of 5.
  for (const t of state.tasks) {
    assert.ok(t.coins >= MIN_COINS && t.coins % 5 === 0, `${t.id} pays ${t.coins}`);
    if (t.coinsNext !== null) assert.ok(t.coinsNext >= MIN_COINS && t.coinsNext % 5 === 0, `${t.id} will pay ${t.coinsNext}`);
    if (t.timer.type === 'music') assert.ok(t.timer.miniCoins >= MIN_COINS);
  }

  // 4. At most one tick per task per day (focus: at most paidPerDay paid), and ticks match their entries.
  const tickIds = new Set();
  let pending = 0;
  for (const day of Object.keys(state.days)) {
    const d = state.days[day];
    for (const taskId of Object.keys(d.ticks)) {
      const list = d.ticks[taskId];
      const task = state.tasks.find((t) => t.id === taskId);
      assert.ok(list.length > 0, 'no empty tick lists are kept');
      if (task && task.kind === 'focus') {
        assert.ok(list.filter((t) => t.paid).length <= 6, 'paid focus sessions stay under the cap');           // six is the most a grown-up can set
      } else {
        assert.equal(list.length, 1, `${taskId} has one tick on ${day}`);
      }
      for (const tick of list) {
        assert.ok(!tickIds.has(tick.id), `tick id ${tick.id} is used twice`);
        tickIds.add(tick.id);
        if (tick.state === 'pending') {
          pending += tick.coins;
          assert.equal(tick.ledgerId, null, 'coins on their way are not in the ledger');
          assert.ok(tick.coins >= MIN_COINS);
        } else if (tick.ledgerId) {
          const entry = state.ledger.find((e) => e.id === tick.ledgerId);
          assert.ok(entry, 'a paid tick points at its ledger entry');
          assert.equal(entry.amount, tick.coins);
          assert.equal(entry.day, day);
        }
      }
    }
  }
  assert.equal(w.pending, pending);

  // 5. Bonuses are unique by key while they stand.
  const undone = new Set(state.ledger.filter((e) => e.type === 'undo').map((e) => e.ref));
  const keys = new Set();
  for (const e of state.ledger) {
    if (e.type !== 'bonus' || !e.key || undone.has(e.id)) continue;
    assert.ok(!keys.has(e.key), `bonus ${e.key} is paid twice`);
    keys.add(e.key);
  }

  // The savings pot is never below nothing, and a week grows once.
  assert.ok(levels.potOf(state) >= 0, 'the savings pot');
  const grown = state.ledger.filter((e) => e.type === 'pot' && e.key).map((e) => e.key);
  assert.equal(new Set(grown).size, grown.length, 'a week grew twice');

  // 6. Marks that never fall are at least what the totals say.
  const life = w.lifetime;
  const { floor } = levels.floorOf(levels.eggCoins(state));
  assert.ok(state.monsters.floorReached >= floor, 'floorReached keeps up with lifetime coins');
  assert.ok(state.monsters.floorReached <= FLOORS.length);
  assert.ok(state.monsters.stage >= levels.stageOf(levels.growthOf(state)));
  assert.ok(state.monsters.owned.length + state.monsters.eggs <= MONSTERS.length);
  const suns = levels.sunnyTotal(state);
  for (const n of SUN_MEDALS) if (suns >= n) assert.ok(state.records.medals.includes(n), `medal ${n}`);
  if (now) assert.ok(state.records.bestRun >= levels.currentRun(state, rules.today(state, now)));

  // 7. The pet's tummy and things make sense.
  const { pet } = state;
  assert.ok(pet.food >= 0 && pet.food <= 5 && pet.bites >= 0);
  assert.ok([pet.extra, ...pet.wear, ...pet.out].filter(Boolean).every((id) => pet.items.includes(id)), 'nothing is on that is not his');

  // 8. The document is always one that sanitize would leave alone.
  const copy = JSON.parse(JSON.stringify(state));
  const cleaned = rules.sanitize(copy, now || new Date(state.meta.createdAt));
  assert.deepEqual(cleaned.notes, [], 'sanitize finds nothing to repair');
  assert.deepEqual(JSON.parse(JSON.stringify(cleaned.state)), JSON.parse(JSON.stringify(state)), 'sanitize leaves a good document unchanged');
}

// ---------------------------------------------------------------------------------------------------------------
// Tests of the helpers
// ---------------------------------------------------------------------------------------------------------------

test('kit: the test week starts on a Monday', () => {
  assert.equal(weekdayOf(MON), 1);
  assert.equal(weekdayOf(SUN), 0);
  assert.equal(addDays(MON, 6), SUN);
  assert.equal(dayKey(at(WED, '16:30')), WED);
  assert.equal(at(WED, '16:30').getHours(), 16);
  assert.equal(at(WED, '16:30').getMinutes(), 30);
});

test('kit: the seeded generator repeats itself', () => {
  const a = rng(42);
  const b = rng(42);
  const c = rng(43);
  const one = [a(), a(), a(), a.int(100), a.pick(['x', 'y', 'z'])];
  const two = [b(), b(), b(), b.int(100), b.pick(['x', 'y', 'z'])];
  assert.deepEqual(one, two);
  assert.notDeepEqual(one.slice(0, 3), [c(), c(), c()]);
  for (let i = 0; i < 100; i += 1) {
    const v = a();
    assert.ok(v >= 0 && v < 1);
  }
});

test('kit: a set-up state is finished, named and passes every invariant', () => {
  const state = setup();
  assert.equal(state.meta.setupDone, true);
  assert.equal(state.meta.welcomeDone, true);
  assert.equal(state.settings.childName, 'Sam');
  assert.equal(state.settings.friendName, 'Alex');
  assert.equal(state.monsters.companionId, 'pawnkin');
  checkInvariants(state, at(MON, '07:00'), []);
});

test('kit: the stand-in storage can be full or switched off', () => {
  const small = new MemoryStorage(10);
  small.setItem('a', '12345');
  assert.equal(small.getItem('a'), '12345');
  assert.throws(() => small.setItem('b', 'x'.repeat(11)), { name: 'QuotaExceededError' });
  small.broken = true;
  assert.throws(() => small.getItem('a'));
  const restore = useStorage(new MemoryStorage());
  globalThis.localStorage.setItem('k', 'v');
  assert.equal(globalThis.localStorage.getItem('k'), 'v');
  restore();
  assert.equal(typeof globalThis.localStorage === 'undefined' || globalThis.localStorage.getItem('k') !== 'v', true);
});
