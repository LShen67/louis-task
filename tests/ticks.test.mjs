import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, SAT, at, plus, ok, bad, setup, brush, music, checkInvariants,
} from './kit.test.mjs';

const sum = (state) => state.ledger.reduce((s, e) => s + e.amount, 0);

test('ticks: a trust task pays at once, with one earn entry', () => {
  const state = setup();
  const now = at(MON, '15:00');
  const r = ok(rules.completeTask(state, { taskId: 'chess', now }));
  assert.deepEqual(r.events.map((e) => e.type), ['earn']);
  assert.equal(r.events[0].amount, 10);
  assert.equal(r.events[0].taskId, 'chess');
  assert.equal(r.events[0].quiet, true, 'a fun task gets the small quiet +10');
  assert.equal(r.events[0].how, null, 'fun tiles do not ask how');
  assert.equal(state.ledger.length, 1);
  const e = state.ledger[0];
  assert.equal(e.type, 'earn');
  assert.equal(e.amount, 10);
  assert.equal(e.day, MON);
  assert.equal(e.at, now.toISOString());
  assert.equal(e.by, 'child');
  assert.equal(e.taskId, 'chess');
  assert.equal(e.hidden, false);
  const tick = state.days[MON].ticks.chess[0];
  assert.equal(tick.id, r.tickId);
  assert.equal(tick.state, 'done');
  assert.equal(tick.ledgerId, e.id);
  assert.equal(tick.by, 'child');
  assert.equal(tick.coins, 10);
  assert.deepEqual(rules.wallet(state), { balance: 10, pending: 0, lifetime: 10 });
  checkInvariants(state, now, []);
});

test('ticks: ids come from the one counter (ledger L, ticks K)', () => {
  const state = setup();
  const r = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  assert.match(r.tickId, /^K\d{6}$/);
  assert.match(state.ledger[0].id, /^L\d{6}$/);
  assert.notEqual(r.tickId.slice(1), state.ledger[0].id.slice(1));
});

test('ticks: a must-do needs "by myself" or "someone reminded me", and both pay the same', () => {
  const a = setup();
  const b = setup();
  bad(rules.completeTask(a, { taskId: 'maths', now: at(MON, '16:00') }), 'need-how');
  bad(rules.completeTask(a, { taskId: 'maths', how: 'quickly', now: at(MON, '16:00') }), 'need-how');
  const solo = ok(brush(a, 'brush-am', 'solo', at(MON, '07:10')));
  const reminded = ok(brush(b, 'brush-am', 'reminded', at(MON, '07:10')));
  assert.equal(solo.events[0].amount, 10);
  assert.equal(reminded.events[0].amount, 10);
  assert.equal(a.days[MON].ticks['brush-am'][0].how, 'solo');
  assert.equal(b.days[MON].ticks['brush-am'][0].how, 'reminded');
  assert.equal(rules.wallet(a).balance, rules.wallet(b).balance);
});

test('ticks: one tick per task per day, and a new day brings a new one', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  bad(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:01') }), 'already-done');
  bad(rules.completeTask(state, { taskId: 'chess', now: at(MON, '18:00') }), 'already-done');
  assert.equal(rules.wallet(state).balance, 10);
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(TUE, '15:00') }));
  assert.equal(rules.wallet(state).balance, 20);
  assert.equal(state.days[MON].ticks.chess.length, 1);
  assert.equal(state.days[TUE].ticks.chess.length, 1);
});

test('ticks: a check task is "on its way": no coins until a grown-up approves', () => {
  const state = setup();
  const now = at(MON, '16:00');
  const r = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now }));
  assert.deepEqual(r.events.map((e) => e.type), ['pending']);
  assert.equal(r.events[0].amount, 20);
  assert.equal(state.ledger.length, 0, 'coins on their way are not in the ledger');
  const tick = state.days[MON].ticks.maths[0];
  assert.equal(tick.state, 'pending');
  assert.equal(tick.coins, 20);
  assert.equal(tick.ledgerId, null);
  assert.deepEqual(rules.wallet(state), { balance: 0, pending: 20, lifetime: 0 });
  assert.equal(rules.dayView(state, MON, now).cards.find((c) => c.taskId === 'maths').status, 'pending');
  bad(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: plus(now, 60) }), 'already-done');

  const approved = ok(rules.approve(state, { tickId: tick.id, now: at(MON, '18:30') }));
  assert.equal(approved.events[0].type, 'earn');
  assert.equal(approved.events[0].amount, 20);
  assert.deepEqual(rules.wallet(state), { balance: 20, pending: 0, lifetime: 20 });
  assert.equal(tick.state, 'done');
  assert.equal(state.ledger[0].by, 'parent');
  assert.equal(state.ledger[0].day, MON);
  assert.equal(tick.ledgerId, state.ledger[0].id);
  assert.equal(rules.dayView(state, MON, at(MON, '18:31')).cards.find((c) => c.taskId === 'maths').status, 'solo');
  bad(rules.approve(state, { tickId: tick.id, now: at(MON, '18:32') }), 'not-pending');
  bad(rules.approve(state, { tickId: 'K999999', now: at(MON, '18:32') }), 'no-tick');
  checkInvariants(state, at(MON, '18:32'), []);
});

test('ticks: "Approve all" pays every waiting tick, across days', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { autoApprove: false }, now: at(MON, '08:00') }));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.completeTask(state, { taskId: 'english', how: 'reminded', now: at(MON, '16:20') }));
  ok(rules.tick(state, at(TUE, '07:30')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(TUE, '16:00') }));
  assert.equal(rules.wallet(state).pending, 60);
  assert.deepEqual(rules.waitingList(state).map((w) => [w.day, w.taskId, w.coins]), [[MON, 'maths', 20], [MON, 'english', 20], [TUE, 'maths', 20]]);
  const r = ok(rules.approveAll(state, { now: at(TUE, '18:00') }));
  assert.equal(r.count, 3);
  assert.deepEqual(rules.wallet(state), { balance: 60, pending: 0, lifetime: 60 });
  assert.deepEqual(state.ledger.filter((e) => e.type === 'earn').map((e) => e.day), [MON, MON, TUE]);
  assert.deepEqual(rules.waitingList(state), []);
  assert.equal(ok(rules.approveAll(state, { now: at(TUE, '18:01') })).count, 0);
});

test('ticks: automatic approval lands at wake-up time the next morning, not before', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.tick(state, at(MON, '18:00')));
  ok(rules.tick(state, at(MON, '23:30')));
  assert.equal(rules.wallet(state).balance, 0, 'nothing the same evening');
  ok(rules.tick(state, at(TUE, '00:05')));
  ok(rules.tick(state, at(TUE, '06:59')));
  assert.equal(rules.wallet(state).balance, 0, 'nothing before wake-up time (07:00)');
  const r = ok(rules.tick(state, at(TUE, '07:00')));
  assert.deepEqual(r.events, [], 'coins that land by themselves are for the delivery, not a fanfare');
  assert.equal(r.changed, true);
  assert.deepEqual(rules.wallet(state), { balance: 20, pending: 0, lifetime: 20 });
  const e = state.ledger[0];
  assert.equal(e.by, 'app');
  assert.equal(e.day, MON, 'the coins count for the day the homework was done');
  assert.equal(state.days[MON].ticks.maths[0].state, 'done');
  // Once only.
  ok(rules.tick(state, at(TUE, '07:01')));
  ok(rules.tick(state, at(TUE, '09:00')));
  assert.equal(rules.wallet(state).balance, 20);
  checkInvariants(state, at(TUE, '09:00'), []);
});

test('ticks: automatic approval follows the wake-up time that is set', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { wake: '08:15' }, now: at(MON, '09:00') }));
  ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.tick(state, at(TUE, '08:14')));
  assert.equal(rules.wallet(state).balance, 0);
  ok(rules.tick(state, at(TUE, '08:15')));
  assert.equal(rules.wallet(state).balance, 20);
});

test('ticks: with automatic approval off, homework waits for a grown-up however long it takes', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { autoApprove: false }, now: at(MON, '08:00') }));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  for (let i = 1; i <= 5; i += 1) ok(rules.tick(state, at(addDays(MON, i), '07:30')));
  assert.deepEqual(rules.wallet(state), { balance: 0, pending: 20, lifetime: 0 });
  // Switching it back on pays at the next tick.
  ok(rules.saveSettings(state, { patch: { autoApprove: true }, now: at(SAT, '08:00') }));
  ok(rules.tick(state, at(SAT, '08:01')));
  assert.deepEqual(rules.wallet(state), { balance: 20, pending: 0, lifetime: 20 });
});

test('ticks: a missed morning still pays when the app is next opened', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.tick(state, at(SAT, '10:00')));
  assert.equal(rules.wallet(state).balance, 20);
  assert.equal(state.ledger[0].day, MON);
});

test('ticks: "not yet" returns the card to to-do with no fine', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  const r = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  const res = ok(rules.notYet(state, { tickId: r.tickId, note: 'Two sums left on page 3', now: at(MON, '17:00') }));
  assert.deepEqual(res.events, []);
  assert.equal(state.days[MON].ticks.maths, undefined);
  assert.deepEqual(rules.wallet(state), { balance: 10, pending: 0, lifetime: 10 }, 'no fine');
  assert.equal(rules.dayView(state, MON, at(MON, '17:01')).cards.find((c) => c.taskId === 'maths').status, 'todo');
  const note = state.ledger[state.ledger.length - 1];
  assert.equal(note.type, 'note');
  assert.equal(note.amount, 0);
  assert.equal(note.reason, 'Two sums left on page 3');
  // He has another go, and this time it is approved.
  const again = ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '17:30') }));
  ok(rules.approve(state, { tickId: again.tickId, now: at(MON, '18:00') }));
  assert.equal(rules.wallet(state).balance, 30);
  bad(rules.notYet(state, { tickId: again.tickId, now: at(MON, '18:01') }), 'not-pending');
  bad(rules.notYet(state, { tickId: 'K000000', now: at(MON, '18:01') }), 'no-tick');
  checkInvariants(state, at(MON, '18:01'), []);
});

test('ticks: "not yet" keeps a sun that was already given', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  const m = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:30') }));
  assert.ok(m.events.some((e) => e.type === 'sunny'), 'a waiting homework tick counts for the sun');
  const before = rules.wallet(state).balance;
  ok(rules.notYet(state, { tickId: m.tickId, now: at(MON, '18:00') }));
  assert.equal(state.days[MON].sunny, true);
  assert.equal(rules.wallet(state).balance, before);
});

test('ticks: the child can tick only today (or last night); a grown-up can add the last 7 days', () => {
  const state = setup();
  ok(rules.tick(state, at(addDays(MON, 9), '10:00')));
  const today = addDays(MON, 9);
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, 1), now: at(today, '10:00') }), 'future-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, -1), now: at(today, '10:00') }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, -3), now: at(today, '10:00') }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: 'yesterday', now: at(today, '10:00') }), 'bad-day');
  bad(rules.completeTask(state, { taskId: 'nothing', now: at(today, '10:00') }), 'no-task');
  bad(rules.completeTask(state, { taskId: 'focus', now: at(today, '10:00') }), 'use-timer');

  const added = ok(rules.completeTask(state, { taskId: 'chess', day: addDays(today, -7), by: 'parent', now: at(today, '10:00') }));
  assert.equal(added.events[0].amount, 10, 'full coins');
  assert.equal(state.ledger[0].by, 'parent');
  assert.equal(state.ledger[0].day, addDays(today, -7));
  assert.equal(state.days[addDays(today, -7)].ticks.chess[0].by, 'parent');
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, -8), by: 'parent', now: at(today, '10:00') }), 'too-old');
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, 1), by: 'parent', now: at(today, '10:00') }), 'future-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: addDays(today, -7), by: 'parent', now: at(today, '10:01') }), 'already-done');
  assert.match(rules.history(state, {})[0].text, /Added by a grown-up/);
});

test('ticks: a grown-up adding a tick needs no timer, pays homework at once, and it can earn the day its sun', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '10:00')));
  const now = at(WED, '10:00');
  const a = ok(rules.completeTask(state, { taskId: 'brush-am', day: MON, by: 'parent', now }));
  assert.equal(state.days[MON].ticks['brush-am'][0].how, 'reminded', 'a tick, unless the grown-up says it was by himself');
  const b = ok(rules.completeTask(state, { taskId: 'maths', day: MON, how: 'solo', by: 'parent', now }));
  assert.equal(b.events[0].type, 'earn', 'the grown-up is the check');
  assert.equal(state.days[MON].ticks.maths[0].state, 'done');
  const c = ok(rules.completeTask(state, { taskId: 'piano', day: MON, how: 'solo', by: 'parent', now }));
  assert.equal(c.events[0].amount, 15, 'a full session unless said otherwise');
  assert.ok(c.events.some((e) => e.type === 'sunny' && e.day === MON));
  assert.equal(state.days[MON].sunny, true);
  assert.equal(a.events[0].amount + b.events[0].amount + c.events[0].amount, 45);
  assert.equal(rules.wallet(state).balance, 45);
  const mini = ok(rules.completeTask(state, { taskId: 'violin', day: MON, how: 'solo', variant: 'mini', by: 'parent', now }));
  assert.equal(mini.events[0].amount, 10);
});

test('ticks: a task that is not on the list for that day cannot be ticked', () => {
  const state = setup();
  bad(rules.completeTask(state, { taskId: 'puzzles', how: 'solo', now: at(MON, '16:00') }), 'not-scheduled'); // Wed, Sat, Sun
  bad(rules.completeTask(state, { taskId: 'outside', how: 'solo', now: at(MON, '16:00') }), 'not-scheduled'); // switched off
  ok(rules.tick(state, at(SAT, '09:00')));
  bad(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(SAT, '16:00') }), 'not-scheduled'); // school-only
  ok(rules.completeTask(state, { taskId: 'puzzles', how: 'solo', now: at(SAT, '16:00') }));
});

test('ticks: the balance always equals the ledger sum through a busy day', () => {
  const state = setup();
  const seen = [];
  const step = (now) => {
    assert.equal(rules.wallet(state).balance, sum(state));
    checkInvariants(state, now, seen);
  };
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  step(at(MON, '07:13'));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  step(at(MON, '15:00'));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '15:20') }));
  step(at(MON, '15:20'));
  const maths = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  step(at(MON, '16:00'));
  ok(music(state, 'piano', 'solo', at(MON, '16:10')));
  step(at(MON, '16:21'));
  ok(music(state, 'violin', 'reminded', at(MON, '16:30'), 5));
  step(at(MON, '16:36'));
  ok(rules.approve(state, { tickId: maths.tickId, now: at(MON, '17:00') }));
  step(at(MON, '17:00'));
  ok(rules.grownupBonus(state, { amount: 20, reason: 'started', now: at(MON, '17:05') }));
  step(at(MON, '17:05'));
  // brush 10 + chess 10 + play 10 + maths 20 + piano 15 + violin mini 10 + surprise 20
  assert.equal(rules.wallet(state).balance, 95);
});

test('ticks: the job he picked is kept with the tick', () => {
  const state = setup({ all: true });
  const r = ok(rules.completeTask(state, { taskId: 'help', how: 'solo', job: '  Water the plants  ', now: at(MON, '18:00') }));
  assert.equal(r.tick.job, 'Water the plants');
  assert.equal(rules.dayView(state, MON, at(MON, '18:01')).cards.find((c) => c.taskId === 'help').job, 'Water the plants');
});

test('ticks: step ticks are counted per day and stay inside the task\'s number of steps', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '07:00')));
  const now = at(WED, '16:00');
  assert.deepEqual(rules.dayView(state, WED, now).cards.find((c) => c.taskId === 'puzzles').steps, { total: 3, done: 0, labels: [] });
  assert.equal(ok(rules.setSteps(state, { taskId: 'puzzles', day: WED, n: 2 })).n, 2);
  assert.equal(rules.dayView(state, WED, now).cards.find((c) => c.taskId === 'puzzles').steps.done, 2);
  assert.equal(ok(rules.setSteps(state, { taskId: 'puzzles', day: WED, n: 9 })).n, 3);
  assert.equal(ok(rules.setSteps(state, { taskId: 'puzzles', day: WED, n: -1 })).n, 0);
  assert.equal(ok(rules.setSteps(state, { taskId: 'puzzles', n: 1 })).day, WED, 'no day means the app day');
  bad(rules.setSteps(state, { taskId: 'maths', day: WED, n: 1 }), 'no-steps');
  bad(rules.setSteps(state, { taskId: 'nope', day: WED, n: 1 }), 'no-task');
  assert.equal(state.days[TUE], undefined, 'steps touch only their own day');
});

test('ticks: every engine function insists on being told the time', () => {
  const state = setup();
  assert.throws(() => rules.completeTask(state, { taskId: 'chess' }), TypeError);
  assert.throws(() => rules.tick(state), TypeError);
  assert.throws(() => rules.dayView(state, MON), TypeError);
});

test('ticks: a "check" card answered the next morning waits for a grown-up until the morning after that', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { id: 'brush-pm', mode: 'check' }, now: at(MON, '08:00') }));
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '07:30') }));
  ok(rules.tick(state, at(TUE, '07:31')));
  ok(rules.tick(state, at(TUE, '20:00')));
  assert.equal(rules.waitingList(state).length, 1, 'there is time to check it');
  assert.equal(rules.wallet(state).balance, 0);
  ok(rules.tick(state, at(WED, '07:00')));
  assert.deepEqual(rules.wallet(state), { balance: 10, pending: 0, lifetime: 10 });
});

test('ticks: "Outside time" shows up once he has done three other tasks that day', () => {
  const state = setup({ all: true });
  const there = (now, day = MON) => rules.dayView(state, day, now).cards.some((c) => c.taskId === 'outside');
  const go = (now) => rules.completeTask(state, { taskId: 'outside', how: 'solo', now });
  const left = rules.dayView(state, MON, at(MON, '07:00')).left.count;
  assert.equal(there(at(MON, '07:00')), false);
  bad(go(at(MON, '07:00')), 'others-first');
  bad(rules.skipTask(state, { taskId: 'outside', reason: 'tired', now: at(MON, '07:01') }), 'others-first');

  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));                                             // 1
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));             // 2, still to be checked
  ok(rules.skipTask(state, { taskId: 'english', reason: 'tired', now: at(MON, '16:01') }));           // not done
  assert.equal(there(at(MON, '16:02')), false, '"Not today" is not doing one');
  const chess = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:03') }));            // 3: from the Fun shelf counts too
  assert.equal(there(at(MON, '16:04')), true);
  assert.equal(rules.dayView(state, MON, at(MON, '16:04')).left.count, left - 3 + 1);

  // Without the third it goes again; once he has done it, it stays.
  ok(rules.undoTick(state, { tickId: chess.tickId, now: at(MON, '16:05') }));
  assert.equal(there(at(MON, '16:05')), false);
  const again = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:06') }));
  ok(go(at(MON, '16:10')));
  ok(rules.undoTick(state, { tickId: again.tickId, now: at(MON, '16:12') }));
  assert.equal(there(at(MON, '16:13')), true);

  // The next day it starts again.
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(there(at(TUE, '07:00'), TUE), false);
  checkInvariants(state, at(TUE, '07:00'));
});

test('ticks: with fewer than three other tasks on the list, all of them are enough', () => {
  const state = setup({ tasksOn: ['brush-am', 'chess', 'outside', 'bed'] });
  const there = (now) => rules.dayView(state, null, now).cards.some((c) => c.taskId === 'outside');
  ok(rules.skipTask(state, { taskId: 'chess', reason: 'tired', now: at(MON, '07:00') }));
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  assert.equal(there(at(MON, '07:11')), false, 'folding a card away is no way round it');
  ok(rules.unskipTask(state, { taskId: 'chess', now: at(MON, '07:12') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '07:13') }));
  assert.equal(there(at(MON, '07:14')), true, 'the bedtime card cannot be done today, so it is not waited for');
  const alone = setup({ tasksOn: ['outside'] });
  assert.equal(rules.dayView(alone, null, at(MON, '07:00')).cards.length, 1);
  // Homework that was not set is not waited for either.
  const none = setup({ tasksOn: ['maths', 'outside'] });
  ok(rules.skipTask(none, { taskId: 'maths', reason: 'none-set', now: at(MON, '16:00') }));
  assert.equal(rules.dayView(none, null, at(MON, '16:01')).cards.some((c) => c.taskId === 'outside'), true);
});

test('ticks: a grown-up sees "Outside time" at any time and can add it, and "All done" can still be reached', () => {
  const state = setup({ tasksOn: ['brush-am', 'maths', 'chess', 'play', 'outside'] });
  const now = at(MON, '16:00');
  assert.equal(rules.dayView(state, MON, now, { all: true }).cards.find((c) => c.taskId === 'outside').canAdd, true);
  for (const id of ['chess', 'play']) ok(rules.completeTask(state, { taskId: id, now }));
  ok(brush(state, 'brush-am', 'solo', at(MON, '16:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:12') }));
  const r = ok(rules.completeTask(state, { taskId: 'outside', how: 'solo', now: at(MON, '16:50') }));
  assert.ok(r.events.some((e) => e.sub === 'allDone'));
  const other = setup({ all: true });
  ok(rules.completeTask(other, { taskId: 'outside', by: 'parent', now }));
  checkInvariants(other, now);
});

test('older data: "Outside time" waits for three others from now on', () => {
  const doc = JSON.parse(JSON.stringify(setup({ all: true })));
  for (const t of doc.tasks) delete t.after;
  doc.shop.set = 12;
  const { state, notes } = rules.sanitize(doc, at(MON, '09:00'));
  assert.deepEqual(notes, []);
  assert.deepEqual(state.tasks.filter((t) => t.after).map((t) => [t.id, t.after]), [['outside', 3]]);
});

test('ticks: "That is everything" is not said while "Outside time" can still show up', () => {
  const state = setup({ tasksOn: ['brush-am', 'brush-pm', 'chess', 'play', 'outside'] });
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(brush(state, 'brush-pm', 'solo', at(MON, '18:00')));
  const all = (now) => rules.dayView(state, null, now).allDone.nothingLeft;
  assert.equal(all(at(MON, '18:05')), false, 'one more, and it is there');
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '18:10') }));
  assert.equal(all(at(MON, '18:11')), false);
  ok(rules.completeTask(state, { taskId: 'outside', how: 'solo', now: at(MON, '18:20') }));
  assert.equal(all(at(MON, '18:21')), true);
  // With nothing he could still do to reach it, the day is over.
  const other = setup({ tasksOn: ['brush-am', 'piano', 'violin', 'outside'] });
  ok(brush(other, 'brush-am', 'solo', at(MON, '07:10')));
  for (const id of ['piano', 'violin']) ok(rules.skipTask(other, { taskId: id, reason: 'tired', now: at(MON, '16:00') }));
  assert.equal(rules.dayView(other, null, at(MON, '16:01')).allDone.nothingLeft, true);
});
