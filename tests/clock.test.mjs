import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as insight from '../js/insight.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, THU, at, ok, bad, setup, brush, checkInvariants,
} from './kit.test.mjs';

test('clock: a new day is noticed by tick(), and today() itself changes nothing', () => {
  const state = setup();
  assert.equal(rules.today(state, at(MON, '23:59')), MON);
  const before = JSON.stringify(state);
  assert.equal(rules.today(state, at(TUE, '00:01')), TUE);
  assert.equal(JSON.stringify(state), before, 'today() is a pure question');
  const same = ok(rules.tick(state, at(MON, '12:00')));
  assert.deepEqual([same.newDay, same.changed, same.day], [false, false, MON]);
  assert.equal(JSON.stringify(state), before, 'a tick with nothing to do changes nothing');
  const r = ok(rules.tick(state, at(TUE, '00:01')));
  assert.deepEqual([r.newDay, r.changed, r.day], [true, true, TUE]);
  assert.equal(state.meta.lastSeenDay, TUE);
  assert.equal(state.meta.clockOdd, false);
  const again = ok(rules.tick(state, at(TUE, '00:02')));
  assert.deepEqual([again.newDay, again.changed], [false, false]);
});

test('clock: a missed day says nothing, costs nothing and removes nothing', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  const ledger = JSON.stringify(state.ledger);
  const days = JSON.stringify(state.days);
  const r = ok(rules.tick(state, at(addDays(MON, 12), '09:00'))); // nearly two weeks away
  assert.deepEqual(r.events, []);
  assert.equal(JSON.stringify(state.ledger), ledger);
  assert.equal(JSON.stringify(state.days), days);
  assert.equal(rules.delivery(state).count, 0, 'no "we missed you"');
  assert.equal(rules.wallet(state).balance, 10);
  const v = rules.dayView(state, addDays(MON, 12), at(addDays(MON, 12), '09:00'));
  assert.equal(v.isToday, true);
  assert.equal(v.week.caption, '', 'no zero is ever shown');
  assert.ok(v.cards.every((c) => c.status === 'todo'));
  checkInvariants(state, at(addDays(MON, 12), '09:00'), []);
});

test('clock: when the device date goes backwards the app day stays put and the clock is marked odd', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '10:00')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(WED, '10:05') }));
  // Someone sets the tablet back to Monday.
  const back = at(MON, '10:10');
  const r = ok(rules.tick(state, back));
  assert.deepEqual([r.newDay, r.day], [false, WED]);
  assert.equal(state.meta.clockOdd, true);
  assert.equal(state.meta.lastSeenDay, WED);
  assert.equal(rules.today(state, back), WED);
  const v = rules.dayView(state, null, back);
  assert.equal(v.day, WED);
  assert.equal(v.clockOdd, true);
  assert.ok(insight.flags(state, back).some((f) => f.kind === 'clock'));

  // A past day cannot be reopened, and nothing extra can be earned for the day already played.
  bad(rules.completeTask(state, { taskId: 'chess', day: MON, now: back }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: TUE, now: back }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'chess', now: back }), 'already-done');
  // Ticks still work, and land on the app day. No coins are lost.
  ok(rules.completeTask(state, { taskId: 'play', now: back }));
  assert.equal(state.days[WED].ticks.play.length, 1);
  assert.equal(state.days[MON], undefined);
  assert.equal(rules.wallet(state).balance, 20);

  // Real time catches up: Tuesday is still "odd", Wednesday is right again, and Wednesday was already played.
  ok(rules.tick(state, at(TUE, '09:00')));
  assert.equal(state.meta.clockOdd, true);
  assert.equal(rules.today(state, at(TUE, '09:00')), WED);
  ok(rules.tick(state, at(WED, '09:00')));
  assert.equal(state.meta.clockOdd, false);
  bad(rules.completeTask(state, { taskId: 'chess', now: at(WED, '09:01') }), 'already-done');
  bad(rules.completeTask(state, { taskId: 'play', now: at(WED, '09:01') }), 'already-done');
  ok(rules.tick(state, at(THU, '09:00')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(THU, '09:01') }));
  assert.equal(rules.wallet(state).balance, 30);
  checkInvariants(state, at(THU, '09:01'), []);
});

test('clock: when the clock jumps forwards the app follows; putting it back earns nothing extra', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '10:00') }));
  // The clock is pushed a week ahead to get another go.
  const ahead = addDays(MON, 7);
  ok(rules.tick(state, at(ahead, '10:00')));
  assert.equal(rules.today(state, at(ahead, '10:00')), ahead);
  ok(rules.completeTask(state, { taskId: 'chess', now: at(ahead, '10:01') }));
  // And put back. The app stays on the later day until real time catches up.
  ok(rules.tick(state, at(MON, '10:05')));
  assert.equal(state.meta.clockOdd, true);
  for (let i = 0; i < 7; i += 1) {
    const now = at(addDays(MON, i), '15:00');
    ok(rules.tick(state, now));
    assert.equal(rules.today(state, now), ahead);
    bad(rules.completeTask(state, { taskId: 'chess', now }), 'already-done');
  }
  assert.equal(rules.wallet(state).balance, 20, 'two days recorded, two payments, however often the clock moved');
  // The jump is visible to the grown-up: the Week view shows which days were recorded.
  const week = insight.weekView(state, ahead, at(MON, '15:00'));
  assert.equal(week.days[0].recorded, true);
  assert.equal(insight.weekView(state, MON, at(MON, '15:00')).days.filter((d) => d.recorded).length, 1);
  ok(rules.tick(state, at(ahead, '09:00')));
  assert.equal(state.meta.clockOdd, false);
});

test('clock: behind the PIN a grown-up can say "Use the device date"', () => {
  const state = setup();
  const ahead = addDays(MON, 30);
  ok(rules.tick(state, at(ahead, '10:00'))); // the clock was wrong for a moment
  ok(rules.tick(state, at(TUE, '10:00')));
  assert.equal(state.meta.clockOdd, true);
  assert.equal(rules.today(state, at(TUE, '10:00')), ahead);
  const r = ok(rules.saveSettings(state, { patch: { useDeviceDate: true }, now: at(TUE, '10:01') }));
  assert.deepEqual(r.events, []);
  assert.equal(state.meta.lastSeenDay, TUE);
  assert.equal(state.meta.clockOdd, false);
  assert.equal(rules.today(state, at(TUE, '10:02')), TUE);
  assert.equal(rules.dayView(state, null, at(TUE, '10:02')).clockOdd, false);
  ok(rules.completeTask(state, { taskId: 'chess', now: at(TUE, '10:03') }));
  assert.equal(state.days[TUE].ticks.chess.length, 1);
  assert.equal('useDeviceDate' in state.settings, false, 'it is an action, not a stored setting');
});

test('clock: homework waiting while the clock is odd still lands, the morning after its own day', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '10:00')));
  ok(rules.tick(state, at(MON, '16:00'))); // set back two days
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:01') }));
  assert.ok(state.days[WED].ticks.maths, 'it is recorded on the app day');
  ok(rules.tick(state, at(TUE, '07:30')));
  ok(rules.tick(state, at(WED, '07:30')));
  assert.equal(rules.wallet(state).balance, 0);
  ok(rules.tick(state, at(THU, '07:00')));
  assert.equal(rules.wallet(state).balance, 20);
});

test('clock: midnight is the day boundary, and Goodnight spans it', () => {
  const state = setup();
  assert.equal(rules.today(state, at(MON, '23:59')), MON);
  ok(rules.tick(state, at(TUE, '00:00')));
  assert.equal(rules.today(state, at(TUE, '00:00')), TUE);
  const v = rules.dayView(state, null, at(TUE, '00:30'));
  assert.equal(v.day, TUE);
  assert.equal(v.goodnight, true);
  assert.equal(v.tab, 'morning');
});
