import test from 'node:test';
import assert from 'node:assert/strict';

import { weekSummary } from '../js/insight.js';
import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as shop from '../js/shop.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, THU, FRI, at, plus, ok, bad, setup, brush, music, focusSession, checkInvariants,
} from './kit.test.mjs';

const bonuses = (state, sub) => state.ledger.filter((e) => e.type === 'bonus' && e.sub === sub);
const card = (state, day, id, now) => {
  const v = rules.dayView(state, day, now);
  return [...v.cards, ...v.fun].find((c) => c.taskId === id);
};

test('undo: "Oops, undo" inside 10 minutes rewinds the tap completely', () => {
  const state = setup();
  const now = at(MON, '15:00');
  const r = ok(rules.completeTask(state, { taskId: 'chess', now }));
  let c = card(state, MON, 'chess', plus(now, 60));
  assert.equal(c.status, 'done');
  assert.equal(c.undo.offered, true);
  assert.equal(c.undo.tickId, r.tickId);
  assert.equal(c.undo.until, plus(now, 600).toISOString());
  assert.equal(c.undo.amount, 10);

  const u = ok(rules.undoTick(state, { tickId: r.tickId, now: plus(now, 9 * 60 + 59) }));
  assert.deepEqual(u.events, []);
  assert.equal(u.undone.amount, 10);
  assert.deepEqual(rules.wallet(state), { balance: 0, pending: 0, lifetime: 0 }, 'lifetime coins go back too');
  assert.equal(state.days[MON].ticks.chess, undefined);
  c = card(state, MON, 'chess', plus(now, 601));
  assert.equal(c.status, 'todo');
  assert.equal(c.undo, null);

  // The pair is kept in the data but hidden from his history.
  assert.equal(state.ledger.length, 2);
  assert.deepEqual(state.ledger.map((e) => [e.type, e.amount, e.hidden]), [['earn', 10, true], ['undo', -10, true]]);
  assert.equal(state.ledger[1].ref, state.ledger[0].id);
  assert.deepEqual(rules.history(state, {}), []);

  // He can tick it again, and that one counts.
  ok(rules.completeTask(state, { taskId: 'chess', now: plus(now, 700) }));
  assert.equal(rules.wallet(state).balance, 10);
  assert.equal(rules.history(state, {}).length, 1);
  checkInvariants(state, plus(now, 700), []);
});

test('undo: outside 10 minutes the child cannot undo', () => {
  const state = setup();
  const now = at(MON, '15:00');
  const r = ok(rules.completeTask(state, { taskId: 'chess', now }));
  assert.equal(card(state, MON, 'chess', plus(now, 600)).undo.offered, true, 'still offered at exactly 10 minutes');
  assert.equal(card(state, MON, 'chess', plus(now, 601)).undo.offered, false);
  bad(rules.undoTick(state, { tickId: r.tickId, now: plus(now, 601) }), 'too-late');
  bad(rules.undoTick(state, { tickId: r.tickId, now: at(TUE, '15:00') }), 'too-late');
  bad(rules.undoTick(state, { tickId: r.tickId, now: at(MON, '09:00') }), 'too-late'); // the clock went back by hours
  bad(rules.undoTick(state, { tickId: 'K424242', now }), 'no-tick');
  assert.equal(rules.wallet(state).balance, 10);
  assert.equal(state.ledger.length, 1);
  assert.equal(state.days[MON].ticks.chess.length, 1);
});

test('undo: it takes back the Captain bonus and the sun that the tap caused', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  const third = ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  const done = plus(at(MON, '16:15'), 601);
  assert.ok(third.events.some((e) => e.type === 'sunny'));
  assert.ok(third.events.some((e) => e.sub === 'captain'));
  assert.equal(rules.wallet(state).balance, 10 + 15 + 15 + 10);
  assert.equal(card(state, MON, 'violin', done).undo.amount, 25, 'its own 15 and the Captain 10');
  assert.equal(levels.soloStars(state), 3);

  ok(rules.undoTick(state, { tickId: third.tickId, now: plus(done, 120) }));
  assert.equal(rules.wallet(state).balance, 25);
  assert.equal(rules.wallet(state).lifetime, 25);
  assert.equal(state.days[MON].sunny, false, 'the day no longer qualifies');
  assert.equal(levels.sunnyTotal(state), 0);
  assert.equal(levels.soloStars(state), 2);
  assert.equal(levels.bonusActive(state, `captain:${MON}`), false);
  let v = rules.dayView(state, MON, plus(done, 121));
  assert.equal(v.captain.paid, false);
  assert.equal(v.stars.filled, 2);
  assert.equal(v.sunny, false);
  assert.equal(rules.history(state, {}).length, 2, 'only the two ticks that stand');

  // Doing it again, properly this time, gives the sun and the Captain again: once.
  const again = ok(music(state, 'violin', 'solo', plus(done, 200)));
  assert.ok(again.events.some((e) => e.type === 'sunny'));
  assert.ok(again.events.some((e) => e.sub === 'captain'));
  assert.equal(rules.wallet(state).balance, 50);
  assert.equal(bonuses(state, 'captain').length, 2, 'two entries in the data');
  assert.equal(bonuses(state, 'captain').filter((e) => !e.hidden).length, 1, 'one that stands');
  v = rules.dayView(state, MON, plus(done, 900));
  assert.equal(v.captain.paid, true);
  assert.equal(levels.sunnyTotal(state), 1);
  checkInvariants(state, plus(done, 900), []);
});

test('undo: undoing an earlier tap leaves a bonus that another tap caused, and it is not paid twice', () => {
  const state = setup();
  // Three quick solo taps on cards without timers (all 16 on gives enough of them).
  const all = setup({ all: true });
  const t0 = at(MON, '18:00');
  const a = ok(rules.completeTask(all, { taskId: 'outside', how: 'solo', now: t0 }));
  ok(rules.completeTask(all, { taskId: 'help', how: 'solo', now: plus(t0, 60) }));
  const c = ok(rules.completeTask(all, { taskId: 'bag', how: 'solo', now: plus(t0, 120) }));
  assert.ok(c.events.some((e) => e.sub === 'captain'));
  assert.equal(all.days[MON].sunny, true);
  assert.equal(rules.wallet(all).balance, 15 + 10 + 10 + 10);

  // Undo the first one: only its own 15 coins go. The Captain bonus was caused by the third tap and stays.
  assert.equal(rules.dayView(all, MON, plus(t0, 180)).cards.find((x) => x.taskId === 'outside').undo.amount, 15);
  ok(rules.undoTick(all, { tickId: a.tickId, now: plus(t0, 180) }));
  assert.equal(rules.wallet(all).balance, 30);
  assert.equal(levels.bonusActive(all, `captain:${MON}`), true);
  assert.equal(all.days[MON].sunny, false, 'two stars are not enough, so the sun goes');

  // Ticking it again brings the sun back and pays no second Captain.
  const again = ok(rules.completeTask(all, { taskId: 'outside', how: 'solo', now: plus(t0, 240) }));
  assert.ok(again.events.some((e) => e.type === 'sunny'));
  assert.ok(!again.events.some((e) => e.type === 'bonus'));
  assert.equal(rules.wallet(all).balance, 45);
  assert.equal(bonuses(all, 'captain').length, 1);
  checkInvariants(all, plus(t0, 240), []);
  assert.equal(state.ledger.length, 0);
});

test('undo: it takes back a Sun chest it caused, and the chest is paid again when the day is sunny again', () => {
  const state = setup();
  for (const day of [MON, TUE, WED, THU]) {
    ok(rules.tick(state, at(day, '06:55')));
    ok(brush(state, 'brush-am', 'reminded', at(day, '07:10')));
    ok(music(state, 'piano', 'reminded', at(day, '16:00')));
    ok(music(state, 'violin', 'reminded', at(day, '16:15')));
  }
  ok(rules.tick(state, at(FRI, '06:55')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(FRI, '16:00') }));
  ok(rules.completeTask(state, { taskId: 'english', how: 'reminded', now: at(FRI, '16:01') }));
  ok(rules.startTimer(state, { taskId: 'piano', now: at(FRI, '16:02') }));
  const t = at(FRI, '16:13');
  const fifth = ok(rules.completeTask(state, { taskId: 'piano', how: 'reminded', now: t }));
  assert.ok(fifth.events.some((e) => e.sub === 'sunChest'));
  const before = rules.wallet(state).balance;
  assert.equal(levels.sunnyTotal(state), 5);

  ok(rules.undoTick(state, { tickId: fifth.tickId, now: plus(t, 30) }));
  assert.equal(rules.wallet(state).balance, before - 15 - 30);
  assert.equal(levels.sunnyTotal(state), 4);
  assert.equal(levels.bonusActive(state, 'sunChest:5'), false);

  const again = ok(music(state, 'violin', 'reminded', plus(t, 60)));
  assert.ok(again.events.some((e) => e.sub === 'sunChest'));
  assert.equal(levels.sunnyTotal(state), 5);
  assert.equal(bonuses(state, 'sunChest').filter((e) => !e.hidden).length, 1);
  assert.equal(rules.wallet(state).balance, before);
  checkInvariants(state, plus(t, 800), []);
});

test('undo: a waiting homework tick can be undone too (nothing was paid, so nothing is taken)', () => {
  const state = setup();
  const now = at(MON, '16:00');
  const r = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now }));
  assert.equal(card(state, MON, 'maths', plus(now, 5)).undo.amount, 0);
  ok(rules.undoTick(state, { tickId: r.tickId, now: plus(now, 30) }));
  assert.equal(state.ledger.length, 0);
  assert.deepEqual(rules.wallet(state), { balance: 0, pending: 0, lifetime: 0 });
  assert.equal(card(state, MON, 'maths', plus(now, 31)).status, 'todo');
});

test('undo: it is offered only while the wallet still holds the coins', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '15:01') }));
  const now = at(MON, '15:02');
  const r = ok(brush(state, 'brush-am', 'solo', now));
  const t = plus(now, 121);
  assert.equal(rules.wallet(state).balance, 30);
  ok(shop.buy(state, { rewardId: 'hat-crown', now: plus(t, 10) }));
  assert.equal(rules.wallet(state).balance, 0);
  assert.equal(card(state, MON, 'brush-am', plus(t, 20)).undo.offered, false);
  bad(rules.undoTick(state, { tickId: r.tickId, now: plus(t, 20) }), 'spent');
  assert.equal(rules.wallet(state).balance, 0, 'the balance never goes below zero');
  assert.equal(state.days[MON].ticks['brush-am'].length, 1);
  checkInvariants(state, plus(t, 20), []);
});

test('undo: the child cannot undo a tick a grown-up added', () => {
  const state = setup();
  const now = at(MON, '15:00');
  const r = ok(rules.completeTask(state, { taskId: 'chess', by: 'parent', now }));
  assert.equal(card(state, MON, 'chess', plus(now, 5)).undo, null);
  bad(rules.undoTick(state, { tickId: r.tickId, now: plus(now, 5) }), 'not-yours');
});

test('undo: a focus session can be undone in its first 10 minutes', () => {
  const state = setup();
  const s = focusSession(state, at(MON, '10:00'));
  const r = ok(s.result);
  assert.equal(rules.wallet(state).balance, 10);
  ok(rules.undoTick(state, { tickId: r.tickId, now: plus(s.end, 60) }));
  assert.equal(rules.wallet(state).balance, 0);
  assert.equal(rules.dayView(state, MON, plus(s.end, 61)).focus.paid, 0);
});

test('correction: a grown-up can undo an entry within 7 days, with a reason he can read', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  const third = ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  assert.equal(rules.wallet(state).balance, 50); // 10 + 15 + 15 + Captain 10
  const entry = state.ledger.find((e) => e.tickId === third.tickId && e.type === 'earn');
  ok(rules.tick(state, at(WED, '07:00')));
  const now = at(WED, '20:00');

  bad(rules.correctEntry(state, { ledgerId: entry.id, now }), 'need-reason');
  bad(rules.correctEntry(state, { ledgerId: entry.id, reason: '  ', now }), 'need-reason');
  const r = ok(rules.correctEntry(state, { ledgerId: entry.id, reason: 'not-finished', now }));
  assert.equal(r.amount, 15);
  const fix = state.ledger[state.ledger.length - 1];
  assert.equal(fix.type, 'correction');
  assert.equal(fix.amount, -15);
  assert.equal(fix.ref, entry.id);
  assert.equal(fix.reason, 'Not finished yet, have another go');
  assert.equal(fix.by, 'parent');
  assert.equal(fix.hidden, false);

  // That task's coins only: bonuses, the sun and the Tower are untouched.
  assert.equal(rules.wallet(state).balance, 35);
  assert.equal(rules.wallet(state).lifetime, 50, 'corrections do not touch lifetime coins');
  assert.equal(state.days[MON].sunny, true);
  assert.equal(levels.bonusActive(state, `captain:${MON}`), true);
  assert.equal(state.days[MON].ticks.violin, undefined, 'the tick is removed');
  assert.equal(rules.dayView(state, MON, now).cards.find((c) => c.taskId === 'violin').status, 'todo');

  // It always appears in his history, with the reason.
  const line = rules.history(state, {})[0];
  assert.equal(line.amount, -15);
  assert.match(line.text, /correction/i);
  assert.match(line.text, /Play violin/);
  assert.match(line.text, /Not finished yet, have another go/);
  assert.equal(rules.history(state, {}).length, 5, 'the corrected entry stays in the history too');

  bad(rules.correctEntry(state, { ledgerId: entry.id, reason: 'mistake', now }), 'already-corrected');
  bad(rules.correctEntry(state, { ledgerId: 'L999999', reason: 'mistake', now }), 'no-entry');
  const captain = state.ledger.find((e) => e.sub === 'captain');
  bad(rules.correctEntry(state, { ledgerId: captain.id, reason: 'mistake', now }), 'not-correctable');
  bad(rules.correctEntry(state, { ledgerId: fix.id, reason: 'mistake', now }), 'not-correctable');
  checkInvariants(state, now, []);
});

test('correction: typed reasons are kept (cut at 60 characters), and the three fixed reasons are offered', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '15:01') }));
  ok(rules.correctEntry(state, { ledgerId: state.ledger[0].id, reason: 'twice', now: at(MON, '20:00') }));
  assert.equal(state.ledger[2].reason, 'Counted twice');
  ok(rules.correctEntry(state, { ledgerId: state.ledger[1].id, reason: `It was the day before ${'z'.repeat(70)}`, now: at(MON, '20:00') }));
  assert.equal(Array.from(state.ledger[3].reason).length, 60);
  assert.equal(rules.wallet(state).balance, 0);
});

test('correction: it never takes more than the wallet holds', () => {
  const state = setup();
  const m = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.approve(state, { tickId: m.tickId, now: at(MON, '16:30') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:31') }));
  ok(shop.buy(state, { rewardId: 'hat-pirate', now: at(MON, '16:40') }));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '16:41') }));
  assert.equal(rules.wallet(state).balance, 10);
  const maths = state.ledger.find((e) => e.taskId === 'maths' && e.type === 'earn');
  const r = ok(rules.correctEntry(state, { ledgerId: maths.id, reason: 'mistake', now: at(MON, '20:00') }));
  assert.equal(r.amount, 10, 'the entry was 20, but only 10 are there');
  assert.equal(rules.wallet(state).balance, 0);
  assert.equal(state.ledger[state.ledger.length - 1].amount, -10);

  // With an empty wallet a correction still removes the tick and is still written down, for 0 coins.
  const chess = state.ledger.find((e) => e.taskId === 'chess' && e.type === 'earn');
  const zero = ok(rules.correctEntry(state, { ledgerId: chess.id, reason: 'mistake', now: at(MON, '20:01') }));
  assert.equal(zero.amount, 0);
  assert.equal(rules.wallet(state).balance, 0);
  assert.equal(state.days[MON].ticks.chess, undefined);
  assert.ok(Object.is(state.ledger[state.ledger.length - 1].amount, 0));
  assert.match(rules.history(state, {})[0].text, /Tapped by mistake/);
  checkInvariants(state, at(MON, '20:01'), []);
});

test('correction: after 7 days an entry can no longer be undone', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  const id = state.ledger[0].id;
  ok(rules.tick(state, at(addDays(MON, 8), '07:00')));
  bad(rules.correctEntry(state, { ledgerId: id, reason: 'mistake', now: at(addDays(MON, 8), '10:00') }), 'too-old');
  assert.deepEqual(rules.correctableList(state, at(addDays(MON, 8), '10:00')), []);
  const other = setup();
  ok(rules.completeTask(other, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.tick(other, at(addDays(MON, 7), '07:00')));
  assert.equal(rules.correctableList(other, at(addDays(MON, 7), '10:00')).length, 1);
  ok(rules.correctEntry(other, { ledgerId: other.ledger[0].id, reason: 'mistake', now: at(addDays(MON, 7), '10:00') }));
});

test('correction: the list of entries a grown-up can still correct', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  const chess = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.grownupBonus(state, { amount: 10, reason: 'truth', now: at(MON, '15:05') }));
  ok(rules.undoTick(state, { tickId: chess.tickId, now: at(MON, '15:06') }));
  const list = rules.correctableList(state, at(MON, '20:00'));
  assert.deepEqual(list.map((x) => [x.taskId, x.amount, x.how, x.canSetHow]), [['brush-am', 10, 'solo', true]]);
  assert.equal(list[0].name, 'Brush teeth (morning)');
  assert.equal(list[0].ledgerId, state.ledger[0].id);
});

test('star to tick: a grown-up can change "by myself" to "with a reminder" and back; coins never move', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  const third = ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  const before = rules.wallet(state);
  assert.equal(before.balance, 50);
  const now = at(MON, '20:00');

  const r = ok(rules.setHow(state, { tickId: third.tickId, how: 'reminded', now }));
  assert.equal(r.changed, true);
  assert.deepEqual(rules.wallet(state), before, 'coins never move');
  assert.equal(state.days[MON].ticks.violin[0].how, 'reminded');
  assert.equal(rules.dayView(state, MON, now).cards.find((c) => c.taskId === 'violin').status, 'reminded');
  assert.equal(levels.bonusActive(state, `captain:${MON}`), true, 'a Captain bonus already paid stays paid');
  assert.equal(rules.dayView(state, MON, now).captain.solo, 2);
  assert.equal(levels.soloStars(state), 2);
  const line = rules.history(state, {})[0];
  assert.equal(line.amount, 0);
  assert.match(line.text, /Changed to 'with a reminder' by a grown-up/);
  assert.match(line.text, /Play violin/);

  assert.equal(ok(rules.setHow(state, { tickId: third.tickId, how: 'reminded', now })).changed, false);
  ok(rules.setHow(state, { tickId: third.tickId, how: 'solo', now }));
  assert.equal(levels.soloStars(state), 3);
  assert.match(rules.history(state, {})[0].text, /Changed to 'by myself' by a grown-up/);
  assert.deepEqual(rules.wallet(state), before);
  assert.equal(state.ledger.filter((e) => e.sub === 'captain').length, 1);

  bad(rules.setHow(state, { tickId: third.tickId, how: 'maybe', now }), 'bad-how');
  bad(rules.setHow(state, { tickId: 'K000999', how: 'solo', now }), 'no-tick');
  const fun = ok(rules.completeTask(state, { taskId: 'chess', now }));
  bad(rules.setHow(state, { tickId: fun.tickId, how: 'solo', now }), 'not-allowed');
  ok(rules.tick(state, at(addDays(MON, 8), '07:00')));
  bad(rules.setHow(state, { tickId: third.tickId, how: 'reminded', now: at(addDays(MON, 8), '09:00') }), 'too-old');
  checkInvariants(state, at(addDays(MON, 8), '09:00'), []);
});

test('star to tick: changing a tick to a star never pays a bonus by itself', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  const third = ok(music(state, 'violin', 'reminded', at(MON, '16:15')));
  const before = rules.wallet(state).balance;
  ok(rules.setHow(state, { tickId: third.tickId, how: 'solo', now: at(MON, '20:00') }));
  assert.equal(rules.wallet(state).balance, before);
  assert.equal(state.ledger.filter((e) => e.sub === 'captain').length, 0);
});

test('rest days: a grown-up can mark any of the last 14 days, and unmark it', () => {
  const state = setup();
  ok(rules.tick(state, at(addDays(MON, 20), '07:00')));
  const today = addDays(MON, 20);
  const now = at(today, '20:00');
  const r = ok(rules.setRestDay(state, { day: addDays(today, -14), on: true, now }));
  assert.equal(r.restDay, true);
  assert.equal(state.days[addDays(today, -14)].restDay, true);
  ok(rules.setRestDay(state, { day: today, on: true, now }));
  assert.equal(rules.dayView(state, today, now).restDay, true);
  assert.equal(rules.dayView(state, today, now).week.days.find((d) => d.day === today).restDay, true);
  ok(rules.setRestDay(state, { day: today, on: false, now }));
  assert.equal(state.days[today].restDay, false);
  bad(rules.setRestDay(state, { day: addDays(today, -15), on: true, now }), 'too-old');
  bad(rules.setRestDay(state, { day: addDays(today, 1), on: true, now }), 'future-day');
  bad(rules.setRestDay(state, { day: 'someday', on: true, now }), 'bad-day');
  assert.equal(state.ledger.length, 0, 'a rest day moves no coins');
});

test('not today: folding a card away costs nothing, and it can be unfolded the same day', () => {
  const state = setup();
  const now = at(MON, '16:00');
  for (const reason of ['tired', 'tricky', 'no-time']) {
    const s = setup();
    const r = ok(rules.skipTask(s, { taskId: 'piano', reason, now }));
    assert.deepEqual(r.events, []);
    assert.equal(s.ledger.length, 0);
    const c = card(s, MON, 'piano', now);
    assert.equal(c.status, 'skipped');
    assert.equal(c.skip.reason, reason);
    assert.equal(c.canUnskip, true);
    assert.equal(c.canTick, false);
  }
  ok(rules.skipTask(state, { taskId: 'piano', reason: 'tired', now }));
  assert.equal(card(state, MON, 'piano', now).skip.label, 'Too tired');
  bad(rules.skipTask(state, { taskId: 'piano', reason: 'bored', now }), 'bad-reason');
  bad(rules.skipTask(state, { taskId: 'violin', now }), 'bad-reason');
  bad(rules.skipTask(state, { taskId: 'violin', reason: 'none-set', now }), 'bad-reason'); // only homework can be "nothing set"
  ok(rules.skipTask(state, { taskId: 'maths', reason: 'none-set', now }));
  bad(rules.skipTask(state, { taskId: 'focus', reason: 'tired', now }), 'not-allowed');
  bad(rules.skipTask(state, { taskId: 'puzzles', reason: 'tired', now }), 'not-scheduled');
  bad(rules.skipTask(state, { taskId: 'nope', reason: 'tired', now }), 'no-task');
  ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now }));
  bad(rules.skipTask(state, { taskId: 'english', reason: 'tired', now }), 'already-done');

  ok(rules.unskipTask(state, { taskId: 'piano', now: plus(now, 600) }));
  assert.equal(card(state, MON, 'piano', plus(now, 601)).status, 'todo');
  bad(rules.unskipTask(state, { taskId: 'piano', now: plus(now, 602) }), 'not-skipped');

  // Ticking a folded card simply unfolds it.
  ok(rules.skipTask(state, { taskId: 'chess', reason: 'no-time', now }));
  ok(rules.completeTask(state, { taskId: 'chess', now: plus(now, 700) }));
  assert.equal(state.days[MON].skips.chess, undefined);
  assert.equal(card(state, MON, 'chess', plus(now, 701)).status, 'done');

  // The next day the card is simply there again.
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(card(state, TUE, 'maths', at(TUE, '16:00')).status, 'todo');
  assert.equal(rules.wallet(state).balance, 30, 'chess 10 and the English homework that landed this morning: nothing was taken');
  assert.ok(state.ledger.every((e) => e.amount > 0));
});

test('undo: a bonus stays when the day has earned it without that tap, and nothing is lost by ticking again', () => {
  const state = setup();
  for (const day of [MON, TUE, WED, THU]) {
    ok(rules.tick(state, at(day, '06:55')));
    for (const id of ['piano', 'violin']) ok(music(state, id, 'reminded', at(day, id === 'piano' ? '16:00' : '16:15')));
    ok(brush(state, 'brush-am', 'reminded', at(day, '07:10')));
  }
  assert.equal(levels.sunnyTotal(state), 4);
  ok(rules.tick(state, at(FRI, '06:55')));
  ok(brush(state, 'brush-am', 'solo', at(FRI, '07:10')));
  ok(music(state, 'piano', 'solo', at(FRI, '16:00')));
  const third = ok(music(state, 'violin', 'solo', at(FRI, '16:15')));
  assert.deepEqual(third.events.filter((e) => e.type === 'bonus').map((e) => e.sub).sort(), ['captain', 'sunChest']);
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(FRI, '16:27') }));
  const before = rules.wallet(state).balance;

  // Four stars, three needed: undoing the third takes back its own 15 coins only.
  assert.equal(rules.dayView(state, FRI, at(FRI, '16:28')).cards.find((c) => c.taskId === 'violin').undo.amount, 15);
  ok(rules.undoTick(state, { tickId: third.tickId, now: at(FRI, '16:28') }));
  assert.equal(rules.wallet(state).balance, before - 15);
  assert.equal(levels.bonusActive(state, 'sunChest:5'), true);
  assert.equal(levels.bonusActive(state, `captain:${FRI}`), true);
  assert.equal(state.days[FRI].sunny, true);
  const again = ok(music(state, 'violin', 'solo', at(FRI, '16:29')));
  assert.ok(!again.events.some((e) => e.type === 'bonus'), 'no bonus is paid twice');
  assert.equal(rules.wallet(state).balance, before);
  checkInvariants(state, at(FRI, '16:45'), []);
});

test('undo: when every star is undone, in any order, the Captain bonus goes too', () => {
  const state = setup();
  const ids = ['brush-am', 'piano', 'violin', 'brush-pm'].map((taskId, i) => ok(rules.completeTask(state, { taskId, how: 'solo', already: true, now: at(MON, `16:0${i}`) })).tickId);
  for (const i of [2, 3, 1, 0]) ok(rules.undoTick(state, { tickId: ids[i], now: at(MON, '16:05') }));
  assert.equal(rules.wallet(state).balance, 0);
});

test('undo: a Sun chest taken back comes again, also when another day became sunny in the meantime', () => {
  const state = setup();
  const dayOf = (i) => `2027-01-0${4 + i}`;
  const tick = (day, taskId, time) => ok(rules.completeTask(state, { taskId, how: 'solo', already: true, now: at(day, time) }));
  for (let i = 0; i < 4; i += 1) for (const id of ['brush-am', 'piano', 'violin']) tick(dayOf(i), id, '16:00');
  for (const id of ['brush-am', 'piano']) tick(dayOf(4), id, '16:00');
  const today = dayOf(5);
  ok(rules.tick(state, at(today, '08:00')));
  for (const id of ['brush-am', 'piano']) tick(today, id, '08:01');
  const chest = () => state.ledger.filter((e) => e.sub === 'sunChest').reduce((s, e) => s + e.amount, 0);
  const third = tick(today, 'violin', '08:02');
  assert.equal(chest(), 30);
  ok(rules.completeTask(state, { taskId: 'brush-pm', day: dayOf(4), how: 'solo', now: at(today, '08:03') }));
  ok(rules.undoTick(state, { tickId: third.tickId, now: at(today, '08:04') }));
  assert.equal(chest(), 0);
  tick(today, 'violin', '08:05');
  assert.equal(chest(), 30);
});

test('correction: coins taken back for a task do not count as earned', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:00') }));
  const entry = state.ledger.find((e) => e.taskId === 'chess');
  ok(rules.addCoins(state, { amount: 50, now: at(MON, '16:01') }));
  ok(rules.correctEntry(state, { ledgerId: entry.id, reason: 'tapped', now: at(MON, '16:05') }));
  assert.equal(weekSummary(state, MON).earned, 0);
  ok(rules.takeBackAdded(state, { ledgerId: state.ledger.find((e) => e.type === 'gift').id, now: at(MON, '16:06') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:10') }));
  assert.equal(weekSummary(state, MON).earned, entry.amount);
});
