// His savings pot: coins he puts aside, what grows, and what happens to it when coins have to go back or two devices meet.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as levels from '../js/levels.js';
import { growth, growPot, potTip, potView, putIn, takeOut, tipSeen } from '../js/pot.js';
import { sharedOf } from '../js/merge.js';
import { addDays } from '../js/time.js';
import { weekSummary, digest } from '../js/insight.js';
import { MON, TUE, WED, SUN, at, ok, bad, setup, checkInvariants, rng } from './kit.test.mjs';
import { balance, family, settle } from './devices.mjs';

const week = (n, day = MON) => addDays(day, 7 * n);
const pot = (state) => levels.potOf(state);
function rich(coins = 1000) {
  const state = setup();
  ok(rules.addCoins(state, { amount: coins, now: at(MON, '08:00') }));
  return state;
}

test('pot: coins go in and out, and only move', () => {
  const state = rich(300);
  bad(putIn(state, { coins: 301, now: at(MON) }), 'not-enough');
  for (const coins of [0, -5, 2.5, '50', undefined]) bad(putIn(state, { coins, now: at(MON) }), 'bad-amount');
  ok(putIn(state, { coins: 120, now: at(MON) }));
  assert.deepEqual([balance(state), pot(state)], [180, 120]);
  bad(takeOut(state, { coins: 121, now: at(MON) }), 'not-enough');
  ok(takeOut(state, { coins: 20, now: at(MON) }));
  assert.deepEqual([balance(state), pot(state)], [200, 100]);
  assert.deepEqual(rules.history(state).slice(0, 2).map((x) => [x.text, x.amount]), [['Out of my savings pot', 20], ['Into my savings pot', -120]]);
  // It is not spending, and not earning.
  const w = weekSummary(state, MON);
  assert.deepEqual([w.earned, w.spent, digest(state, MON).coins, rules.wallet(state).lifetime], [0, 0, 0, 0]);
  checkInvariants(state, at(MON));
});

test('pot: 5 grow for every 50, and never more than 50 a week', () => {
  assert.deepEqual([0, 49, 50, 99, 100, 499, 500, 5000].map(growth), [0, 0, 5, 5, 10, 45, 50, 50]);
});

test('pot: it grows on Monday, for what stayed in the whole week', () => {
  const state = rich();
  ok(putIn(state, { coins: 100, now: at(MON, '17:00') }));
  assert.deepEqual(potView(state, at(MON, '17:01')), { coins: 100, next: { day: week(1), coins: 10 } });
  ok(putIn(state, { coins: 200, now: at(WED) }));               // too late for this week
  assert.deepEqual(potView(state, at(WED)).next, { day: week(1), coins: 10 });
  ok(rules.tick(state, at(SUN, '18:00')));
  assert.equal(pot(state), 300);
  const wallet = balance(state);
  rules.markDelivered(state);
  ok(rules.tick(state, at(week(1), '07:00')));
  assert.deepEqual([pot(state), balance(state)], [310, wallet]);
  assert.deepEqual(rules.delivery(state).items.map((x) => [x.text, x.amount]), [['My savings pot grew by 10 coins', 0]], 'he is told when he opens the app');
  ok(rules.tick(state, at(week(1), '09:00')));
  assert.equal(pot(state), 310, 'once');
  ok(rules.tick(state, at(week(2), '07:00')));
  assert.equal(pot(state), 340, 'all of it stayed in this time');
  assert.equal(rules.wallet(state).lifetime, 0, 'what grows is not earned, so it brings no eggs');
  checkInvariants(state, at(week(2), '07:00'));
});

test('pot: coins that were taken out, or came late, do not grow that week', () => {
  const state = rich();
  ok(putIn(state, { coins: 200, now: at(TUE) }));
  assert.deepEqual(potView(state, at(TUE)).next, { day: week(2), coins: 20 }, 'put in on a Tuesday: the Monday after next');
  ok(rules.tick(state, at(week(1), '07:00')));
  assert.equal(pot(state), 200);
  ok(takeOut(state, { coins: 150, now: at(week(1, WED), '10:00') }));
  assert.deepEqual(potView(state, at(week(1, WED), '10:01')).next, { day: week(2), coins: 5 });
  ok(putIn(state, { coins: 150, now: at(week(1, WED), '12:00') }));
  assert.deepEqual(potView(state, at(week(1, WED), '12:01')).next, { day: week(2), coins: 20 }, 'a slip put right the same day costs nothing');
  ok(takeOut(state, { coins: 150, now: at(week(1, SUN), '17:00') }));
  ok(rules.tick(state, at(week(2), '07:00')));
  assert.equal(pot(state), 55);
  ok(takeOut(state, { coins: 15, now: at(week(2), '08:00') }));
  assert.equal(potView(state, at(week(2), '08:01')).next, null, 'too few to grow');
});

test('pot: weeks in which the app was not opened count too, each once', () => {
  const state = rich();
  ok(putIn(state, { coins: 100, now: at(MON) }));
  ok(rules.tick(state, at(week(3, WED), '16:00')));
  assert.equal(pot(state), 130);
  assert.deepEqual(state.ledger.filter((e) => e.sub === 'grow').map((e) => [e.day, e.pot]), [[week(1), 10], [week(2), 10], [week(3), 10]]);
  assert.equal(growPot(state, at(week(3, WED), '16:01')), false);
  checkInvariants(state, at(week(3, WED), '16:01'));
});

test('pot: what he saves counts for his goal, and saving never sets it back', () => {
  const state = rich(1000);
  ok(shop.setGoal(state, { rewardId: 'r-outing' }));             // 1,200
  assert.equal(shop.goalView(state).text, '1,000 of 1,200. 200 to go.');
  ok(putIn(state, { coins: 900, now: at(MON) }));
  assert.equal(shop.goalView(state).text, '1,000 of 1,200. 200 to go.');
  ok(rules.addCoins(state, { amount: 200, now: at(MON, '13:00') }));
  assert.deepEqual([shop.goalView(state).ready, shop.goalView(state).text], [false, '1,200 of 1,200. Take coins out of your pot to get it.']);
  bad(shop.buy(state, { rewardId: 'r-outing', now: at(MON, '13:01') }), 'not-enough');
  ok(takeOut(state, { coins: 900, now: at(MON, '13:02') }));
  assert.deepEqual([shop.goalView(state).ready, shop.goalView(state).text], [true, '1,200 of 1,200. You can get it now.']);
  ok(shop.buy(state, { rewardId: 'r-outing', now: at(MON, '13:03') }));
});

test('pot: the shelf says the same number for his goal as the goal bar; other rewards count the wallet only', () => {
  const state = rich(1000);
  ok(shop.setGoal(state, { rewardId: 'r-set' }));                // 1,600
  ok(putIn(state, { coins: 150, now: at(MON) }));
  const view = shop.shopView(state, at(MON, '12:00'));
  const item = (id) => view.shelves.flatMap((s) => s.items).find((x) => x.id === id);
  assert.equal(view.goal.text, '1,000 of 1,600. 600 to go.');
  assert.deepEqual([item('r-set').still, item('r-set').toGo], [600, 750]);
  assert.deepEqual([item('r-outing').still, item('r-outing').toGo], [350, 350]);                 // 1,200
  assert.equal(item('r-story').still, 0);
});

test('pot: once a week, what half of his coins would grow to in a week and in a year', () => {
  assert.deepEqual(potTip(rich(1400), at(MON)), {
    wallet: 1400, put: 700, pot: 0, most: true,
    week: { day: week(1), coins: 750, more: 50 }, year: { day: week(52), coins: 3300, more: 2600 },
  });
  assert.equal(potTip(rich(1425), at(MON)).put, 712, 'half a coin is left in his wallet');
  // Half of too few would not grow, and there is nothing to say about nothing.
  for (const coins of [10, 60, 95]) assert.equal(potTip(rich(coins), at(MON)), null);
  const few = potTip(rich(100), at(MON));
  assert.deepEqual([few.put, few.week.more, few.most, few.year.coins], [50, 5, false, 1665], 'what has grown grows too');
  // Put in on a Tuesday, the first whole week is the next one.
  assert.deepEqual(potTip(rich(1400), at(TUE)).week, { day: week(2), coins: 750, more: 50 });
});

test('pot: more coins are only asked for when more would grow', () => {
  const saved = (coins, left) => {
    const state = rich(coins + left);
    ok(putIn(state, { coins, now: at(MON) }));
    ok(rules.tick(state, at(week(1), '07:00')));
    return potTip(state, at(week(1)));
  };
  assert.deepEqual([saved(300, 800).put, saved(300, 800).pot], [400, 330]);
  assert.deepEqual([saved(500, 3000).put, saved(500, 3000).week.more], [0, 50], 'it grows as fast as it can already');
  assert.deepEqual([saved(100, 60).put, saved(100, 60).week.coins], [0, 120], 'too little in his wallet: what is in the pot');
});

test('pot: the reminder promises exactly what he gets', () => {
  const r = rng(7);
  let kinds = 0;
  for (let i = 0; i < 24; i += 1) {
    const state = rich(r.pick([100, 130, 425, 995, 1400, 6005]));
    const before = r.pick([0, 0, 40, 95, 260, 700]);
    if (before) {
      ok(rules.addCoins(state, { amount: before, now: at(MON, '08:01') }));
      ok(putIn(state, { coins: before, now: at(MON, '08:02') }));
    }
    const day = addDays(week(1), i % 7);
    ok(rules.tick(state, at(day, '07:00')));
    const tip = potTip(state, at(day));
    assert.ok(tip && tip.week.more > 0 && tip.year.more > tip.week.more);
    if (tip.put) ok(putIn(state, { coins: tip.put, now: at(day, '12:01') }));
    kinds += tip.put ? 1 : 0;
    for (let monday = week(2); monday <= tip.year.day; monday = addDays(monday, 7)) {
      ok(rules.tick(state, at(monday, '07:00')));
      if (monday === tip.week.day) assert.equal(pot(state), tip.week.coins, `after a week, from ${day}`);
    }
    assert.equal(pot(state), tip.year.coins, `after a year, from ${day}`);
    assert.ok(tip.year.day <= addDays(day, 365), 'no later than it says');
  }
  assert.ok(kinds > 8 && kinds < 24, 'both kinds were tried');
});

test('pot: the reminder stays until he answers, and comes back on Monday', () => {
  const state = rich(1400);
  assert.ok(potTip(state, at(MON)) && potTip(state, at(SUN)));
  ok(tipSeen(state, at(WED)));
  for (const day of [WED, SUN]) assert.equal(potTip(state, at(day)), null);
  assert.equal(potTip(state, at(week(1))).put, 700);
  // Coins he put in by himself are an answer too, also when he takes them out again.
  ok(putIn(state, { coins: 20, now: at(week(1)) }));
  assert.equal(potTip(state, at(week(1))), null);
  ok(takeOut(state, { coins: 20, now: at(week(1), '13:00') }));
  assert.equal(potTip(state, at(week(1, SUN))), null);
  assert.ok(potTip(state, at(week(2))));
  // Nothing is lost by it, and nothing broken in the saved data can stop it.
  const saved = rules.sanitize(JSON.parse(JSON.stringify(state)), at(week(2)));
  assert.deepEqual([saved.notes, saved.state.meta.potTip], [[], MON]);
  state.meta.potTip = 'soon';
  assert.equal('potTip' in rules.sanitize(state, at(week(2))).state.meta, false);
});

test('pot: "Not this week" belongs to one device; coins put in answer for all of them', () => {
  const { cloud, devices: [ipad, phone] } = family(rich(1400));
  ok(tipSeen(ipad.state, at(MON)));
  settle(cloud, [ipad, phone], at(MON, '12:05'));
  assert.equal('potTip' in sharedOf(ipad.state).meta, false);
  assert.deepEqual([potTip(ipad.state, at(TUE)), potTip(phone.state, at(TUE)).put], [null, 700]);
  ok(putIn(ipad.state, { coins: 700, now: at(TUE) }));
  settle(cloud, [ipad, phone], at(TUE, '12:05'));
  assert.deepEqual([ipad, phone].map((d) => potTip(d.state, at(TUE, '12:06'))), [null, null]);
});

test('pot: coins that have to go back are not out of reach in it', () => {
  // His own "Oops, undo".
  const a = setup();
  const chess = ok(rules.completeTask(a, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(putIn(a, { coins: 10, now: at(MON, '15:01') }));
  assert.equal(rules.dayView(a, MON, at(MON, '15:02')).fun.find((c) => c.taskId === 'chess').undo.offered, true);
  ok(rules.undoTick(a, { tickId: chess.tickId, now: at(MON, '15:02') }));
  assert.deepEqual([balance(a), pot(a)], [0, 0]);
  checkInvariants(a, at(MON, '15:02'));
  // A grown-up's gift that was a mistake.
  const b = setup();
  ok(rules.addCoins(b, { amount: 500, now: at(MON, '08:00') }));
  ok(putIn(b, { coins: 450, now: at(MON, '09:00') }));
  assert.equal(ok(rules.takeBackAdded(b, { ledgerId: rules.lastAdded(b, at(MON, '10:00')).ledgerId, now: at(MON, '10:00') })).amount, 500);
  assert.deepEqual([balance(b), pot(b)], [0, 0]);
  checkInvariants(b, at(MON, '10:00'));
  // A tick that was a mistake.
  const c = setup();
  const play = ok(rules.completeTask(c, { taskId: 'play', now: at(MON, '15:00') }));
  ok(putIn(c, { coins: 10, now: at(MON, '15:01') }));
  const { ledgerId } = c.days[MON].ticks.play.find((t) => t.id === play.tickId);
  assert.equal(ok(rules.correctEntry(c, { ledgerId, reason: 'mistake', now: at(TUE, '08:00') })).amount, 10);
  assert.deepEqual([balance(c), pot(c)], [0, 0]);
});

test('pot: a year of days: older ones are folded away and nothing in it is lost or paid twice', () => {
  const state = rich(5000);
  ok(putIn(state, { coins: 100, now: at(MON) }));
  let day = MON;
  for (let i = 1; i <= 400; i += 1) {
    day = addDays(MON, i);
    ok(rules.completeTask(state, { taskId: 'chess', now: at(day, '15:00') }));
    ok(rules.tick(state, at(day, '16:00')));
    if (i % 40 === 0) rules.markDelivered(state);
  }
  assert.ok(state.archive.pot >= 100, 'the older part is one number');
  // By hand: each Monday 5 for each 50 that was in it.
  let hand = 100;
  for (let i = 0; i < Math.floor(400 / 7); i += 1) hand += growth(hand);
  assert.equal(pot(state), hand);
  const again = rules.sanitize(JSON.parse(JSON.stringify(state)), at(day, '16:01'));
  assert.deepEqual([again.notes, pot(again.state)], [[], hand]);
  assert.equal(growPot(again.state, at(day, '16:01')), false);
});

test('pot: damaged entries are put right', () => {
  const state = rich(500);
  ok(putIn(state, { coins: 200, now: at(MON) }));
  ok(rules.tick(state, at(week(1), '07:00')));
  const load = (change) => {
    const doc = JSON.parse(JSON.stringify(state));
    change(doc.ledger.find((e) => e.sub === 'in'), doc.ledger.find((e) => e.sub === 'grow'), doc);
    const out = rules.sanitize(doc, at(week(1), '08:00'));
    checkInvariants(out.state, at(week(1), '08:00'));
    return [balance(out.state), pot(out.state), out.notes.length];
  };
  assert.deepEqual(load(() => {}), [300, 220, 0]);
  assert.deepEqual(load((into) => { into.pot = 9000; }), [300, 220, 1], 'a move is worth what left the wallet');
  assert.deepEqual(load((into, grow) => { grow.pot = 9000; }), [300, 250, 1]);
  assert.deepEqual(load((into, grow) => { grow.pot = 'x'; }), [300, 200, 1]);
  assert.deepEqual(load((into, grow) => { grow.amount = 400; }), [300, 220, 1]);
  assert.deepEqual(load((into) => { into.amount = 250; }), [750, 0, 2], 'more out than in');
  assert.deepEqual(load((into, grow, doc) => { doc.ledger[0].pot = 70; }), [300, 220, 0], 'only the pot has a pot');
});

test('pot: two devices: a week grows once, and the same coins cannot come out twice', () => {
  const start = rich(500);
  ok(putIn(start, { coins: 200, now: at(MON) }));
  const { cloud, devices: [a, b] } = family(start);
  ok(rules.tick(a.state, at(week(1), '07:00')));
  ok(rules.tick(b.state, at(week(1), '07:05')));
  settle(cloud, [a, b], at(week(1), '07:10'));
  assert.deepEqual([pot(a.state), pot(b.state), balance(a.state)], [220, 220, 300]);

  ok(takeOut(a.state, { coins: 220, now: at(week(1), '08:00') }));
  ok(takeOut(b.state, { coins: 200, now: at(week(1), '08:01') }));
  settle(cloud, [a, b], at(week(1), '08:10'));
  assert.deepEqual([pot(a.state), pot(b.state), balance(a.state), balance(b.state)], [0, 0, 520, 520], 'no coin is made and none is lost');

  // All of it put aside here, and spent there: he keeps what he bought.
  ok(putIn(a.state, { coins: 520, now: at(week(1), '09:00') }));
  ok(shop.buy(b.state, { rewardId: 'r-friend', now: at(week(1), '09:01') }));      // 250
  settle(cloud, [a, b], at(week(1), '09:10'));
  for (const { state } of [a, b]) {
    assert.deepEqual([balance(state), pot(state), state.shop.tickets.length], [0, 270, 1]);
    checkInvariants(state, at(week(1), '09:11'), null, { shared: true });
  }
});
