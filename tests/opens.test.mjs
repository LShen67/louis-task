// How often he opens the app: whose opening it is, ten free ones a day, and the coin after that.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import { FREE_OPENS } from '../js/defaults.js';
import { createOpens } from '../js/opens.js';
import { mergeInto, sharedOf } from '../js/merge.js';
import { addDays } from '../js/time.js';
import { weekSummary, digest } from '../js/insight.js';
import * as shop from '../js/shop.js';
import { feed } from '../js/pet.js';
import { coins, family, settle } from './devices.mjs';
import { MON, TUE, at, plus, ok, setup, checkInvariants } from './kit.test.mjs';

const balance = (s) => rules.wallet(s).balance;

test('opens: ten a day are free, then each costs a coin, and a new day starts again', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 10, now: at(MON, '08:00') }));
  assert.equal(FREE_OPENS, 10);
  for (let i = 1; i <= 10; i += 1) assert.deepEqual([ok(rules.countOpen(state, { now: at(MON, '09:00') })).n, balance(state)], [i, 10]);
  const more = ok(rules.countOpen(state, { now: at(MON, '10:00') }));
  assert.deepEqual([more.n, more.charged, balance(state)], [11, 1, 9]);
  assert.equal(rules.history(state)[0].text, 'Opened the app (number 11 that day)');
  assert.equal(weekSummary(state, MON).opens, 11);
  assert.equal(digest(state, MON).opens, 11);
  checkInvariants(state, at(MON, '10:01'));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(ok(rules.countOpen(state, { now: at(TUE, '07:01') })).charged, 0);
  assert.equal(rules.opensOn(state, TUE).n, 1);
});

test('opens: an empty wallet never goes below zero, and he can still come in', () => {
  const state = setup();
  for (let i = 0; i < 15; i += 1) ok(rules.countOpen(state, { now: at(MON, '09:00') }));
  assert.deepEqual([rules.opensOn(state, MON).n, balance(state), state.ledger.length], [15, 0, 0]);
});

test('opens: when it was a grown-up after all, it is not counted and the coin goes back', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 10, now: at(MON, '08:00') }));
  let last;
  for (let i = 0; i < 11; i += 1) last = ok(rules.countOpen(state, { now: at(MON, '09:00') }));
  assert.equal(balance(state), 9);
  ok(rules.uncountOpen(state, { day: last.day, ledgerId: last.ledgerId, now: at(MON, '09:01') }));
  assert.deepEqual([rules.opensOn(state, MON).n, balance(state)], [10, 10]);
  assert.equal(rules.history(state).length, 1, 'nothing of it is in his history');
  checkInvariants(state, at(MON, '09:02'));
});

test('opens: two devices add up', () => {
  const base = setup();
  const copy = () => JSON.parse(JSON.stringify(base));
  const [a, b] = [copy(), copy()];
  for (let i = 0; i < 3; i += 1) ok(rules.countOpen(a, { now: at(MON, '09:00') }));
  for (let i = 0; i < 4; i += 1) ok(rules.countOpen(b, { now: at(MON, '09:00') }));
  assert.equal(mergeInto(b, sharedOf(base), sharedOf(a), at(MON, '10:00')).state.opens[MON], 7);
});

test('opens: numbers from long ago are let go, and odd ones are put right', () => {
  const state = setup();
  state.opens = { '2025-11-01': 4 };
  ok(rules.countOpen(state, { now: at(MON, '09:00') }));
  assert.deepEqual(state.opens, { [MON]: 1 });
  const doc = JSON.parse(JSON.stringify(state));
  doc.opens = { [MON]: 'cat', rubbish: 3, [TUE]: 2 };
  assert.deepEqual(rules.sanitize(doc, at(TUE, '09:00')).state.opens, { [TUE]: 2 });
});

/** opens.js with a clock and a screen of its own. */
function device() {
  const kept = new Map();
  globalThis.sessionStorage = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, v) };
  const d = { n: 0, useful: 0, ipad: true, t: at(MON, '09:00'), his: true, here: false, timer: false, kid: 'main', opens: null, kept };
  d.load = () => {
    d.opens = createOpens({
      counts: d.ipad,
      kid: () => d.kid, now: () => d.t.getTime(), his: () => d.his, busy: () => d.timer, here: () => d.here,
      count: (useful) => { if (useful) d.useful += 1; else d.n += 1; return { ok: true, day: MON, ledgerId: null }; },
      back: (counted) => { if (counted.useful) d.useful -= 1; else d.n -= 1; },
    });
    d.opens.start();
  };
  d.wait = (seconds) => { for (let i = 0; i < seconds; i += 1) { d.t = plus(d.t, 1); d.opens.beat(); } };
  d.away = (seconds) => { d.opens.hidden(); d.t = plus(d.t, seconds); d.opens.visible(); };
  d.load();
  return d;
}

test('opens: his after 15 seconds, once for each opening', () => {
  const d = device();
  d.wait(14);
  assert.equal(d.n, 0);
  d.wait(60);
  assert.equal(d.n, 1);
  d.away(60);
  d.wait(60);
  assert.equal(d.n, 1, 'a minute away is the same opening');
  d.away(121);
  d.wait(20);
  assert.equal(d.n, 2);
  d.opens.hidden();
  d.load();
  d.wait(20);
  assert.equal(d.n, 2, 'loading the page again is not a new opening');
  d.kept.clear();
  d.load();
  d.wait(20);
  assert.equal(d.n, 3, 'closed and opened again: it is');
  d.away(200);
  d.wait(5);
  d.opens.hidden();
  assert.equal(d.n, 4, 'a short look counts when he leaves');
});

test('opens: not his when a grown-up types the PIN, before or after it was counted', () => {
  const d = device();
  d.his = false;                                        // the PIN pad
  d.wait(40);
  d.opens.grownup();
  d.his = true;
  d.wait(60);
  assert.equal(d.n, 0);
  d.away(300);
  d.wait(20);
  assert.equal(d.n, 1, 'the next time is his');
  d.his = false;
  d.wait(5);
  d.opens.grownup();
  assert.equal(d.n, 0, 'and is taken back when a grown-up comes in');
});

test('opens: coming back to his own timer is the same visit; another child has openings of their own', () => {
  const d = device();
  d.wait(20);
  d.timer = true;
  d.away(900);
  d.wait(60);
  assert.equal(d.n, 1);
  d.timer = false;
  d.kid = 'k2';
  d.load();
  d.wait(20);
  assert.equal(d.n, 2);
});

test('opens: a grown-up who is still at it after a while away; brothers and sisters taking turns', () => {
  const d = device();
  d.here = true;                                        // unlocked, making a key on another page
  d.away(200);
  d.here = false;
  d.wait(30);
  assert.equal(d.n, 0);
  d.away(300);
  d.wait(20);
  assert.equal(d.n, 1);
  const turn = (kid, seconds) => { d.opens.hidden(); d.kid = kid; d.load(); d.wait(seconds); };
  turn('k2', 20);
  assert.equal(d.n, 2);
  turn('main', 20);
  assert.equal(d.n, 2, 'back after a short turn of the other one: the same opening');
  d.opens.grownup();
  assert.equal(d.n, 0, 'the PIN makes the whole opening theirs');
  turn('k2', 30);
  assert.equal(d.n, 0, 'also on the other page');
});

test('opens: "Oops, undo" works although the opening took a coin after the tap', () => {
  const state = setup();
  for (let i = 0; i < 10; i += 1) ok(rules.countOpen(state, { now: at(MON, '09:00') }));
  const tick = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '10:00') }));
  ok(rules.countOpen(state, { now: at(MON, '10:01') }));
  assert.equal(balance(state), 9);
  assert.equal(rules.dayView(state, MON, at(MON, '10:02')).fun.find((c) => c.taskId === 'chess').undo.offered, true);
  ok(rules.undoTick(state, { tickId: tick.tickId, now: at(MON, '10:02') }));
  assert.equal(balance(state), 0);
  checkInvariants(state, at(MON, '10:03'));
});

test('opens: with sync, a coin for opening never takes back a thing he bought', () => {
  const start = coins(setup(), 30);
  for (let i = 0; i < 10; i += 1) ok(rules.countOpen(start, { now: at(MON, '09:00') }));
  for (const order of [[0, 1], [1, 0]]) {
    const { cloud, devices } = family(start);
    ok(shop.buy(devices[1].state, { rewardId: 'r-music', now: at(MON, '15:00') }));
    ok(rules.countOpen(devices[0].state, { now: at(MON, '16:00') }));
    settle(cloud, order.map((i) => devices[i]), at(MON, '17:00'));
    for (const d of devices) assert.deepEqual([d.state.shop.tickets.length, balance(d.state)], [1, 0]);
  }
});

test('opens: Week knows the number of every week it can show, and says nothing of the time before it counted', () => {
  const state = setup();
  for (let i = 7; i < 190; i += 1) ok(rules.countOpen(state, { now: at(addDays(MON, i), '09:00') }));
  assert.equal(weekSummary(state, MON).opens, null);
  assert.equal(digest(state, MON).opens, null);
  assert.equal(weekSummary(state, addDays(MON, 7)).opens, 7, 'half a year back');
  assert.equal(weekSummary(state, addDays(MON, 182)).opens, 7);
  delete state.opens[addDays(MON, 20)];
  assert.equal(digest(state, addDays(MON, 20)).opens, 0, 'a day he stayed away');
});

test('opens: when he does something it is a useful one, whenever that was, and is counted apart', () => {
  const d = device();
  d.wait(5);
  d.opens.did(1);
  d.wait(60);
  assert.deepEqual([d.n, d.useful], [0, 1]);
  d.away(300);
  d.wait(20);
  assert.deepEqual([d.n, d.useful], [1, 1], 'just a look');
  d.opens.did(3);
  assert.deepEqual([d.n, d.useful], [0, 2], 'and then he fed his pet');
  d.opens.did(1);
  d.opens.did(-1);
  assert.deepEqual([d.n, d.useful], [0, 2]);
  d.opens.grownup();
  assert.deepEqual([d.n, d.useful], [0, 1], 'a PIN makes it theirs all the same');
  // Ticking and taking it back is no way to look for nothing.
  d.away(300);
  d.opens.did(1);
  d.opens.did(-1);
  d.wait(20);
  assert.deepEqual([d.n, d.useful], [1, 1]);
  // Taking back something from an earlier opening does not weigh on this one.
  d.away(300);
  d.opens.did(-1);
  d.opens.did(1);
  d.wait(20);
  assert.deepEqual([d.n, d.useful], [1, 2]);
});

test('opens: useful ones never cost anything, and Week and Home know both numbers', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 10, now: at(MON, '08:00') }));
  const now = at(MON, '09:00');
  for (let i = 0; i < 20; i += 1) assert.equal(ok(rules.countOpen(state, { useful: true, now })).charged, 0);
  for (let i = 0; i < 11; i += 1) ok(rules.countOpen(state, { now }));
  assert.equal(balance(state), 9);
  const { opens, looks } = weekSummary(state, MON);
  assert.deepEqual([opens, looks, digest(state, MON).opens, digest(state, MON).looks], [31, 11, 31, 11]);
  ok(rules.uncountOpen(state, { day: MON, useful: true, ledgerId: null, now }));
  assert.equal(rules.opensOn(state, MON).useful, 19);
  checkInvariants(state, at(MON, '09:01'));
});

test('opens: ticks, a running timer and food are things he did; what a grown-up adds is not', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 100, now: at(MON, '08:00') }));
  let was = rules.deeds(state, at(MON, '09:00'));
  const more = (now) => { const n = rules.deeds(state, now); const by = n - was; was = n; return by; };
  ok(rules.startTimer(state, { taskId: 'violin', now: at(MON, '09:00') }));
  assert.equal(more(at(MON, '09:00')), 1);
  ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', now: at(MON, '09:11') }));
  assert.equal(more(at(MON, '09:11')), 0, 'the timer became a tick');
  const chess = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '09:12') }));
  assert.equal(more(at(MON, '09:12')), 1);
  ok(rules.undoTick(state, { tickId: chess.tickId, now: at(MON, '09:13') }));
  assert.equal(more(at(MON, '09:13')), -1);
  ok(feed(state, { foodId: 'apple', now: at(MON, '09:14') }));
  assert.equal(more(at(MON, '09:14')), 1);
  ok(rules.completeTask(state, { taskId: 'play', by: 'parent', now: at(MON, '09:15') }));
  ok(rules.skipTask(state, { taskId: 'piano', reason: 'tired', now: at(MON, '09:16') }));
  assert.equal(more(at(MON, '09:16')), 0);
});

test('opens: only the iPad counts; on a phone or a laptop nothing does', () => {
  const d = device();
  d.ipad = false;
  d.load();
  for (let i = 0; i < 15; i += 1) {
    d.wait(30);
    d.away(300);
  }
  d.opens.did(1);
  d.opens.grownup();
  assert.deepEqual([d.n, d.useful], [0, 0]);
});

test('opens: which device is an iPad', async () => {
  const { isIpad } = await import('../js/install.js');
  const real = { navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), window: Object.getOwnPropertyDescriptor(globalThis, 'window') };
  const is = (userAgent, platform, maxTouchPoints, width, height) => {
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent, platform, maxTouchPoints }, configurable: true });
    Object.defineProperty(globalThis, 'window', { value: { screen: { width, height } }, configurable: true });
    return isIpad();
  };
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  try {
    assert.equal(is('Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X)', 'iPad', 5, 768, 1024), true, 'an older iPad');
    assert.equal(is(mac, 'MacIntel', 5, 820, 1180), true, 'an iPad that says it is a Mac');
    assert.equal(is(mac, 'MacIntel', 5, 744, 1133), true, 'an iPad mini');
    assert.equal(is(mac, 'MacIntel', 0, 1440, 900), false, 'a Mac');
    assert.equal(is('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone', 5, 390, 844), false, 'an iPhone');
    assert.equal(is(mac, 'MacIntel', 5, 440, 956), false, 'an iPhone that asks for the desktop page');
    assert.equal(is('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 'Linux armv8l', 5, 412, 915), false, 'an Android phone');
    assert.equal(is('Mozilla/5.0 (Linux; Android 14; SM-X200)', 'Linux armv8l', 5, 800, 1280), false, 'an Android tablet');
    assert.equal(is('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 10, 1920, 1080), false, 'a laptop with a touch screen');
  } finally {
    for (const [k, v] of Object.entries(real)) if (v) Object.defineProperty(globalThis, k, v); else delete globalThis[k];
  }
});
