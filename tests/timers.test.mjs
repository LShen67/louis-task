import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import {
  MON, TUE, at, plus, ok, bad, setup, focusSession, checkInvariants,
} from './kit.test.mjs';

const card = (state, day, id, now) => rules.dayView(state, day, now).cards.find((c) => c.taskId === id);

test('timers: brushing needs the 2-minute timer to have finished', () => {
  const state = setup();
  const start = at(MON, '07:10');
  bad(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: start }), 'need-timer');
  let c = card(state, MON, 'brush-am', start);
  assert.equal(c.needsTimer, true);
  assert.equal(c.canTick, false);
  assert.deepEqual(c.timer, { type: 'brush', seconds: 120, running: false, elapsed: 0, finished: false });

  const s = ok(rules.startTimer(state, { taskId: 'brush-am', now: start }));
  assert.equal(s.resumed, false);
  assert.equal(state.timer.type, 'brush');
  assert.equal(state.timer.taskId, 'brush-am');
  assert.equal(state.timer.startedAt, start.toISOString());
  let v = rules.timerView(state, plus(start, 45));
  assert.equal(v.type, 'brush');
  assert.equal(v.name, 'Brush teeth (morning)');
  assert.equal(v.total, 120);
  assert.equal(v.elapsed, 45);
  assert.equal(v.remaining, 75);
  assert.equal(v.quarter, 1, 'the lit corner moves every 30 seconds');
  assert.equal(v.done, false);
  assert.equal(v.canFinish, false);
  assert.equal(rules.timerView(state, plus(start, 5)).quarter, 0);
  assert.equal(rules.timerView(state, plus(start, 95)).quarter, 3);

  bad(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: plus(start, 119) }), 'timer-short');
  assert.equal(rules.wallet(state).balance, 0, 'leaving early loses nothing and pays nothing');
  c = card(state, MON, 'brush-am', plus(start, 119));
  assert.equal(c.timer.running, true);
  assert.equal(c.needsTimer, true);

  v = rules.timerView(state, plus(start, 120));
  assert.equal(v.done, true);
  assert.equal(v.remaining, 0);
  assert.equal(v.canFinish, true);
  assert.equal(card(state, MON, 'brush-am', plus(start, 120)).canTick, true);
  const r = ok(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: plus(start, 120) }));
  assert.equal(r.events[0].amount, 10);
  assert.equal(state.timer, null, 'the timer is put away once it has been used');
  assert.equal(rules.timerView(state, plus(start, 121)), null);
  checkInvariants(state, plus(start, 121), []);
});

test('timers: the timer of another task does not count', () => {
  const state = setup();
  const start = at(MON, '18:00');
  ok(rules.startTimer(state, { taskId: 'brush-pm', now: start }));
  bad(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: plus(start, 130) }), 'need-timer');
  ok(rules.completeTask(state, { taskId: 'brush-pm', how: 'solo', now: plus(start, 130) }));
});

test('timers: a timer keeps running when the app is closed, and cannot be skipped by reopening it', () => {
  let state = setup();
  const start = at(MON, '07:10');
  ok(rules.startTimer(state, { taskId: 'brush-am', now: start }));
  state = JSON.parse(JSON.stringify(state)); // saved, closed, opened again
  bad(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: plus(start, 20) }), 'timer-short');
  // Starting it "again" does not restart it and does not shorten it.
  const again = ok(rules.startTimer(state, { taskId: 'brush-am', now: plus(start, 60) }));
  assert.equal(again.resumed, true);
  assert.equal(state.timer.startedAt, start.toISOString());
  assert.equal(again.timer.elapsed, 60);
  state = JSON.parse(JSON.stringify(state));
  ok(rules.completeTask(state, { taskId: 'brush-am', how: 'reminded', now: plus(start, 125) }));
});

test('timers: an instrument pays the mini (10) from 5 minutes and the full session (15) from 10', () => {
  const state = setup();
  const start = at(MON, '16:00');
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', now: start }), 'need-timer');
  ok(rules.startTimer(state, { taskId: 'piano', now: start }));
  let v = rules.timerView(state, plus(start, 200));
  assert.equal(v.type, 'music');
  assert.deepEqual([v.miniAt, v.fullAt, v.miniCoins, v.fullCoins], [300, 600, 10, 15]);
  assert.deepEqual([v.miniReached, v.fullReached, v.canFinish], [false, false, false]);

  // Stopping before 5 minutes saves nothing.
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', now: plus(start, 299) }), 'timer-short');
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'mini', now: plus(start, 299) }), 'timer-short');

  v = rules.timerView(state, plus(start, 300));
  assert.deepEqual([v.miniReached, v.fullReached, v.canFinish], [true, false, true]);
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'full', now: plus(start, 300) }), 'timer-short');
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'full', now: plus(start, 599) }), 'timer-short');
  assert.equal(rules.wallet(state).balance, 0);
  const c = card(state, MON, 'piano', plus(start, 300));
  assert.equal(c.timer.miniReached, true);
  assert.equal(c.timer.fullReached, false);
  assert.equal(c.canTick, true);

  const mini = ok(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'mini', now: plus(start, 300) }));
  assert.equal(mini.events[0].amount, 10);
  assert.equal(mini.events[0].variant, 'mini');
  assert.equal(state.days[MON].ticks.piano[0].variant, 'mini');
  assert.equal(state.timer, null);
  // Mini or full, not both.
  bad(rules.startTimer(state, { taskId: 'piano', now: plus(start, 400) }), 'already-done');
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'full', now: plus(start, 1200) }), 'already-done');
  assert.match(rules.history(state, {})[0].text, /Play piano \(mini\)/);

  // Violin: the full session, as one entry of 15.
  const v0 = at(MON, '16:30');
  ok(rules.startTimer(state, { taskId: 'violin', now: v0 }));
  v = rules.timerView(state, plus(v0, 600));
  assert.deepEqual([v.miniReached, v.fullReached], [true, true]);
  const full = ok(rules.completeTask(state, { taskId: 'violin', how: 'reminded', variant: 'full', now: plus(v0, 600) }));
  assert.equal(full.events[0].amount, 15);
  assert.equal(full.events[0].variant, 'full');
  assert.equal(state.ledger.filter((e) => e.taskId === 'violin').length, 1);
  assert.equal(rules.wallet(state).balance, 25);
  checkInvariants(state, plus(v0, 601), []);
});

test('timers: without a variant the tick takes what the clock has earned', () => {
  const a = setup();
  ok(rules.startTimer(a, { taskId: 'piano', now: at(MON, '16:00') }));
  const mini = ok(rules.completeTask(a, { taskId: 'piano', how: 'solo', now: at(MON, '16:07') }));
  assert.deepEqual([mini.events[0].variant, mini.events[0].amount], ['mini', 10]);
  const b = setup();
  ok(rules.startTimer(b, { taskId: 'piano', now: at(MON, '16:00') }));
  const full = ok(rules.completeTask(b, { taskId: 'piano', how: 'solo', now: at(MON, '16:10') }));
  assert.deepEqual([full.events[0].variant, full.events[0].amount], ['full', 15]);
});

test('timers: the grown-up can set the full length (5 to 20 minutes)', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { id: 'piano', timer: { type: 'music', fullMinutes: 20, miniMinutes: 5, miniCoins: 10 } }, now: at(MON, '08:00') }));
  const start = at(MON, '16:00');
  ok(rules.startTimer(state, { taskId: 'piano', now: start }));
  assert.equal(rules.timerView(state, plus(start, 1)).fullAt, 1200);
  bad(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'full', now: plus(start, 1199) }), 'timer-short');
  ok(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'full', now: plus(start, 1200) }));
  const clamped = ok(rules.saveTask(state, { task: { id: 'violin', timer: { type: 'music', fullMinutes: 90, miniMinutes: 40, miniCoins: 10 } }, now: at(MON, '08:00') }));
  assert.equal(clamped.task.timer.fullMinutes, 20);
  assert.ok(clamped.task.timer.miniMinutes <= 20);
});

test('timers: "Stop" ends any timer early with no coins', () => {
  const state = setup();
  const start = at(MON, '16:00');
  ok(rules.startTimer(state, { taskId: 'piano', now: start }));
  const r = ok(rules.stopTimer(state, { now: plus(start, 240) }));
  assert.deepEqual(r.stopped, { type: 'music', taskId: 'piano', elapsed: 240 });
  assert.equal(state.timer, null);
  assert.equal(state.ledger.length, 0);
  assert.equal(card(state, MON, 'piano', plus(start, 241)).status, 'todo');
  assert.equal(ok(rules.stopTimer(state, { now: plus(start, 250) })).stopped, null, 'stopping nothing is fine');
  // He can carry on later with a fresh timer.
  ok(rules.startTimer(state, { taskId: 'piano', now: plus(start, 600) }));
  ok(rules.completeTask(state, { taskId: 'piano', how: 'solo', now: plus(start, 1200) }));
});

test('timers: only one timer at a time, and a running one is never lost by accident', () => {
  const state = setup();
  const start = at(MON, '16:00');
  ok(rules.startTimer(state, { taskId: 'piano', now: start }));
  const r = bad(rules.startTimer(state, { taskId: 'violin', now: plus(start, 400) }), 'timer-running');
  assert.deepEqual(r.running, { taskId: 'piano', type: 'music' });
  assert.equal(state.timer.taskId, 'piano');
  bad(rules.startTimer(state, { taskId: 'focus', now: plus(start, 400) }), 'timer-running');
  assert.deepEqual(rules.dayView(state, MON, plus(start, 400)).timerRunning, { taskId: 'piano', type: 'music' });
  // With replace, the old one is dropped (nothing saved) and the new one starts.
  ok(rules.startTimer(state, { taskId: 'violin', replace: true, now: plus(start, 410) }));
  assert.equal(state.timer.taskId, 'violin');
  assert.equal(state.ledger.length, 0);

  // A brush timer that has finished but was never answered does not block another task.
  const other = setup();
  ok(rules.startTimer(other, { taskId: 'brush-am', now: at(MON, '07:10') }));
  bad(rules.startTimer(other, { taskId: 'piano', now: at(MON, '07:11') }), 'timer-running');
  ok(rules.startTimer(other, { taskId: 'piano', now: at(MON, '07:15') }));
  assert.equal(other.timer.taskId, 'piano');
});

test('timers: tasks without a timer, unknown tasks, and tasks not on today cannot start one', () => {
  const state = setup();
  bad(rules.startTimer(state, { taskId: 'maths', now: at(MON, '16:00') }), 'no-timer');
  bad(rules.startTimer(state, { taskId: 'nope', now: at(MON, '16:00') }), 'no-task');
  ok(rules.setTaskActive(state, { taskId: 'violin', active: false, now: at(MON, '08:00') }));
  bad(rules.startTimer(state, { taskId: 'violin', now: at(MON, '16:00') }), 'not-scheduled');
  bad(rules.focusLook(state, { mode: 'look', now: at(MON, '16:00') }), 'no-running-timer');
  bad(rules.focusFinish(state, { now: at(MON, '16:00') }), 'no-running-timer');
});

test('focus: 20 minutes, then a 20-second far-look, pays 10 and fills an eye dot', () => {
  const state = setup();
  const start = at(MON, '10:00');
  let f = rules.dayView(state, MON, start).focus;
  assert.deepEqual([f.paid, f.extra, f.cap, f.coins, f.canStart, f.running], [0, 0, 5, 10, true, false]);
  assert.deepEqual(f.dots, [false, false, false, false, false]);

  const s = ok(rules.startTimer(state, { taskId: 'focus', activity: 'reading', now: start }));
  assert.equal(s.timer.phase, 'focus');
  assert.equal(state.timer.activity, 'reading');
  assert.equal(state.timer.chimeAt, plus(start, 1200).toISOString());
  let v = rules.timerView(state, plus(start, 300));
  assert.deepEqual([v.phase, v.total, v.remaining, v.elapsed, v.canFinish], ['focus', 1200, 900, 300, false]);
  assert.equal(v.willPay, true);
  assert.equal(v.sessionNumber, 1);
  assert.equal(rules.dayView(state, MON, plus(start, 300)).focus.running, true);

  bad(rules.focusLook(state, { mode: 'look', now: plus(start, 1199) }), 'too-early');
  bad(rules.focusFinish(state, { now: plus(start, 1199) }), 'too-early');

  v = rules.timerView(state, plus(start, 1230));
  assert.deepEqual([v.phase, v.remaining, v.sinceChime, v.windowLeft], ['chime', 0, 30, 570]);
  ok(rules.focusLook(state, { mode: 'look', now: plus(start, 1230) }));
  v = rules.timerView(state, plus(start, 1240));
  assert.equal(v.phase, 'look');
  assert.deepEqual(v.look, { mode: 'look', startedAt: plus(start, 1230).toISOString(), total: 20, remaining: 10, done: false });
  bad(rules.focusFinish(state, { now: plus(start, 1249) }), 'too-early');
  assert.equal(rules.wallet(state).balance, 0, 'never paid per glance');

  v = rules.timerView(state, plus(start, 1250));
  assert.deepEqual([v.phase, v.canFinish, v.look.done], ['lookDone', true, true]);
  const r = ok(rules.focusFinish(state, { now: plus(start, 1250) }));
  assert.deepEqual(r.session, { n: 1, paid: true, late: false, overCap: false, coins: 10, paidToday: 1, cap: 5 });
  assert.equal(r.events[0].type, 'earn');
  assert.equal(r.events[0].amount, 10);
  assert.equal(r.events[0].n, 1);
  assert.equal(state.timer, null);
  assert.deepEqual(rules.wallet(state), { balance: 10, pending: 0, lifetime: 10 });
  f = rules.dayView(state, MON, plus(start, 1251)).focus;
  assert.deepEqual([f.paid, f.extra, f.total], [1, 0, 1]);
  assert.deepEqual(f.dots, [true, false, false, false, false]);
  assert.equal(f.sessions[0].activity, 'reading');
  const tick = state.days[MON].ticks.focus[0];
  assert.equal(tick.paid, true);
  assert.equal(tick.how, null, 'sessions never give solo stars');
  checkInvariants(state, plus(start, 1251), []);
});

test('focus: a "proper break" counts the same when he comes back at least 20 seconds later', () => {
  const state = setup();
  const start = at(MON, '10:00');
  ok(rules.startTimer(state, { taskId: 'focus', now: start }));
  ok(rules.focusLook(state, { mode: 'break', now: plus(start, 1200) }));
  assert.equal(rules.timerView(state, plus(start, 1205)).look.mode, 'break');
  bad(rules.focusFinish(state, { now: plus(start, 1219) }), 'too-early');
  const r = ok(rules.focusFinish(state, { now: plus(start, 1500) })); // a five-minute break is fine
  assert.equal(r.session.paid, true);
  assert.equal(rules.wallet(state).balance, 10);
});

test('focus: the far-look must start within 10 minutes of the chime to earn coins', () => {
  const inTime = setup();
  const start = at(MON, '10:00');
  ok(rules.startTimer(inTime, { taskId: 'focus', now: start }));
  assert.equal(rules.timerView(inTime, plus(start, 1200 + 600)).phase, 'chime');
  ok(rules.focusLook(inTime, { mode: 'look', now: plus(start, 1200 + 600) })); // exactly 10 minutes
  assert.equal(ok(rules.focusFinish(inTime, { now: plus(start, 1200 + 620) })).session.paid, true);

  const late = setup();
  ok(rules.startTimer(late, { taskId: 'focus', now: start }));
  const v = rules.timerView(late, plus(start, 1200 + 601));
  assert.deepEqual([v.phase, v.willPay, v.windowLeft], ['late', false, 0]);
  // He is still offered the far-look: a dot, no coins.
  ok(rules.focusLook(late, { mode: 'look', now: plus(start, 1200 + 601) }));
  const r = ok(rules.focusFinish(late, { now: plus(start, 1200 + 621) }));
  assert.deepEqual(r.session, { n: 1, paid: false, late: true, overCap: false, coins: 0, paidToday: 0, cap: 5 });
  assert.ok(!r.events.some((e) => e.type === 'earn'));
  assert.equal(late.ledger.length, 0);
  const f = rules.dayView(late, MON, plus(start, 1900)).focus;
  assert.deepEqual([f.paid, f.extra, f.coinsLeft], [0, 1, true]);
  // The late one does not use up a paid session: a fresh timer still pays.
  const next = focusSession(late, plus(start, 2000));
  assert.equal(ok(next.result).session.paid, true);
  assert.equal(ok(next.result).session.n, 2);
  checkInvariants(late, next.end, []);
});

test('focus: coming back after the window, a fresh timer can be started straight away', () => {
  const state = setup();
  const start = at(MON, '10:00');
  ok(rules.startTimer(state, { taskId: 'focus', now: start }));
  // Still inside the window: "start" just shows the one that is waiting for its far-look.
  const same = ok(rules.startTimer(state, { taskId: 'focus', now: plus(start, 1300) }));
  assert.equal(same.resumed, true);
  assert.equal(state.timer.startedAt, start.toISOString());
  // After the window: a fresh one.
  const fresh = ok(rules.startTimer(state, { taskId: 'focus', now: plus(start, 1200 + 700) }));
  assert.equal(fresh.resumed, false);
  assert.equal(state.timer.startedAt, plus(start, 1900).toISOString());
  assert.equal(state.days[MON], undefined, 'nothing was logged for the one he walked away from');
});

test('focus: 5 paid sessions a day; later ones still run and are logged without coins', () => {
  const state = setup();
  let start = at(MON, '08:00');
  const results = [];
  for (let i = 0; i < 7; i += 1) {
    const s = focusSession(state, start);
    results.push(ok(s.result).session);
    start = plus(s.end, 120);
  }
  assert.deepEqual(results.map((s) => s.paid), [true, true, true, true, true, false, false]);
  assert.deepEqual(results.map((s) => s.overCap), [false, false, false, false, false, true, true]);
  assert.deepEqual(results.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(rules.wallet(state).balance, 50);
  assert.equal(state.ledger.filter((e) => e.taskId === 'focus').length, 5);
  const f = rules.dayView(state, MON, start).focus;
  assert.deepEqual([f.paid, f.extra, f.total, f.coinsLeft], [5, 2, 7, false]);
  assert.deepEqual(f.dots, [true, true, true, true, true]);
  // Before a sixth paid one, the timer already knows coins are done for today.
  ok(rules.startTimer(state, { taskId: 'focus', now: start }));
  const v = rules.timerView(state, plus(start, 10));
  assert.deepEqual([v.paidToday, v.cap, v.coinsLeft, v.willPay, v.sessionNumber], [5, 5, false, false, 8]);
  ok(rules.stopTimer(state, { now: plus(start, 20) }));
  // A new day, five more.
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(ok(focusSession(state, at(TUE, '08:00')).result).session.paid, true);
  checkInvariants(state, at(TUE, '09:00'), []);
});

test('focus: five eye breaks a day pay where there were the usual three, once; a number a grown-up chose stays', () => {
  const from23 = (paidPerDay) => {
    const old = JSON.parse(JSON.stringify(setup()));
    old.shop.set = 23;
    old.settings.focus.paidPerDay = paidPerDay;
    const { state, notes } = rules.sanitize(old, at(MON, '09:00'));
    assert.deepEqual(notes, []);
    return state;
  };
  assert.deepEqual([3, 2, 4, 1].map((n) => from23(n).settings.focus.paidPerDay), [5, 2, 4, 1]);
  // Afterwards three is a choice like any other, and six is the most.
  const state = from23(3);
  ok(rules.saveSettings(state, { patch: { focus: { paidPerDay: 3 } }, now: at(MON, '09:05') }));
  assert.equal(rules.sanitize(JSON.parse(JSON.stringify(state)), at(MON, '09:06')).state.settings.focus.paidPerDay, 3);
  ok(rules.saveSettings(state, { patch: { focus: { paidPerDay: 6 } }, now: at(MON, '09:07') }));
  assert.equal(rules.dayView(state, MON, at(MON, '09:08')).focus.dots.length, 6);
});

test('focus: the grown-up settings (length, far-look, paid sessions) are followed', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { focus: { minutes: 30, lookSeconds: 60, paidPerDay: 1 } }, now: at(MON, '07:00') }));
  const start = at(MON, '10:00');
  ok(rules.startTimer(state, { taskId: 'focus', now: start }));
  assert.equal(rules.timerView(state, plus(start, 1)).total, 1800);
  bad(rules.focusLook(state, { mode: 'look', now: plus(start, 1799) }), 'too-early');
  ok(rules.focusLook(state, { mode: 'look', now: plus(start, 1800) }));
  bad(rules.focusFinish(state, { now: plus(start, 1859) }), 'too-early');
  assert.equal(ok(rules.focusFinish(state, { now: plus(start, 1860) })).session.paid, true);
  const second = focusSession(state, plus(start, 2000));
  assert.equal(ok(second.result).session.paid, false);
  assert.equal(rules.dayView(state, MON, second.end).focus.cap, 1);
  assert.deepEqual(rules.dayView(state, MON, second.end).focus.dots, [true]);
  for (const patch of [{ minutes: 10 }, { minutes: 45 }, { lookSeconds: 5 }, { paidPerDay: 0 }, { paidPerDay: 7 }]) {
    bad(rules.saveSettings(state, { patch: { focus: patch }, now: at(MON, '12:00') }), 'bad-setting');
  }
  assert.deepEqual(state.settings.focus, { minutes: 30, lookSeconds: 60, paidPerDay: 1 });
  // A change made while a session runs does not move its chime.
  ok(rules.startTimer(state, { taskId: 'focus', now: at(MON, '13:00') }));
  ok(rules.saveSettings(state, { patch: { focus: { minutes: 15, lookSeconds: 20 } }, now: at(MON, '13:05') }));
  assert.equal(state.timer.chimeAt, at(MON, '13:30').toISOString());
  assert.equal(rules.timerView(state, at(MON, '13:10')).lookSeconds, 60);
});

test('focus: "Stop" ends a session early with no coins and no log', () => {
  const state = setup();
  const start = at(MON, '10:00');
  ok(rules.startTimer(state, { taskId: 'focus', now: start }));
  const r = ok(rules.stopTimer(state, { now: plus(start, 900) }));
  assert.equal(r.stopped.type, 'focus');
  assert.equal(state.ledger.length, 0);
  assert.equal(state.days[MON], undefined);
  assert.equal(rules.dayView(state, MON, plus(start, 901)).stars.filled, 0);
});

test('Goodnight: while a grown-up has the app open, timers start, finish and pay', () => {
  const night = at(MON, '20:10');
  let state = setup();
  assert.equal(rules.dayView(state, MON, night, { open: true }).focus.canStart, true);
  ok(rules.startTimer(state, { taskId: 'violin', now: night, open: true }));
  assert.equal(rules.startedAtNight(state), true);
  ok(rules.tick(state, plus(night, 660)));
  assert.equal(state.timer.taskId, 'violin', 'the once-a-minute tick leaves it running');
  const r = ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', now: plus(night, 660) }));
  assert.equal(r.events[0].amount, 15);
  ok(rules.focusAlready(state, { taskId: 'focus', now: plus(night, 700), open: true }));
  checkInvariants(state, plus(night, 700), []);

  // Left alone, it ends after an hour, and what he played is saved.
  state = setup();
  ok(rules.startTimer(state, { taskId: 'violin', now: night, open: true }));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(state.timer, null);
  assert.equal(state.days[MON].ticks.violin[0].variant, 'full');
  state = setup();
  ok(rules.startTimer(state, { taskId: 'focus', now: night, open: true }));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(state.timer, null);
  assert.equal(rules.wallet(state).balance, 0);
});

test('Goodnight: no timer can be started, and the focus timer is not available', () => {
  const state = setup();
  for (const time of ['19:00', '21:30', '02:00', '06:29']) {
    bad(rules.startTimer(state, { taskId: 'brush-pm', now: at(MON, time) }), 'goodnight');
    bad(rules.startTimer(state, { taskId: 'piano', now: at(MON, time) }), 'goodnight');
    bad(rules.startTimer(state, { taskId: 'focus', now: at(MON, time) }), 'goodnight');
  }
  assert.equal(rules.dayView(state, MON, at(MON, '19:30')).focus.canStart, false);
  assert.equal(rules.dayView(state, MON, at(MON, '18:30')).focus.canStart, true);
  // With Goodnight mode switched off there is no such limit.
  ok(rules.saveSettings(state, { patch: { goodnight: false }, now: at(MON, '19:00') }));
  ok(rules.startTimer(state, { taskId: 'brush-pm', now: at(MON, '19:30') }));
  ok(rules.completeTask(state, { taskId: 'brush-pm', how: 'solo', now: at(MON, '19:33') }));
});

test('Goodnight: a music session past 5 minutes is saved as a mini, quietly, and shown in the morning', () => {
  const state = setup();
  ok(rules.startTimer(state, { taskId: 'piano', now: at(MON, '18:52') }));
  ok(rules.tick(state, at(MON, '18:59')));
  assert.equal(state.timer.taskId, 'piano', 'still running just before Goodnight');
  const r = ok(rules.tick(state, at(MON, '19:00')));
  assert.deepEqual(r.events, [], 'without fanfare');
  assert.equal(r.changed, true);
  assert.equal(state.timer, null);
  const tick = state.days[MON].ticks.piano[0];
  assert.equal(tick.variant, 'mini');
  assert.equal(tick.how, null);
  assert.equal(tick.coins, 10);
  assert.equal(tick.at, at(MON, '19:00').toISOString());
  assert.deepEqual(rules.wallet(state), { balance: 10, pending: 0, lifetime: 10 });
  const e = state.ledger[0];
  assert.equal(e.by, 'app');
  assert.equal(e.day, MON);
  assert.equal(e.amount, 10);
  const c = card(state, MON, 'piano', at(MON, '19:01'));
  assert.equal(c.status, 'done');
  assert.equal(c.undo, null);
  // The morning delivery names it.
  ok(rules.tick(state, at(TUE, '07:00')));
  const d = rules.delivery(state);
  assert.equal(d.count, 1);
  assert.equal(d.coins, 10);
  assert.match(d.items[0].text, /Play piano \(mini\): saved at Goodnight/);
  bad(rules.undoTick(state, { tickId: tick.id, now: at(MON, '19:02') }), 'not-yours');
  checkInvariants(state, at(TUE, '07:00'), []);
});

test('Goodnight: a music session under 5 minutes saves nothing; one past its full length is saved in full', () => {
  const short = setup();
  ok(rules.startTimer(short, { taskId: 'piano', now: at(MON, '18:57') }));
  ok(rules.tick(short, at(MON, '19:05')));
  assert.equal(short.timer, null);
  assert.equal(short.ledger.length, 0);
  assert.equal(short.days[MON], undefined);

  const long = setup();
  ok(rules.startTimer(long, { taskId: 'violin', now: at(MON, '18:40') }));
  ok(rules.tick(long, at(MON, '19:00')));
  assert.equal(long.days[MON].ticks.violin[0].variant, 'full');
  assert.equal(rules.wallet(long).balance, 15);
});

test('Goodnight: the app may be closed all night; the session is settled when it is next opened', () => {
  const state = setup();
  ok(brushDay(state));
  ok(rules.startTimer(state, { taskId: 'violin', now: at(MON, '18:50') }));
  // Nothing runs until the next morning.
  ok(rules.tick(state, at(TUE, '07:10')));
  assert.equal(state.timer, null);
  assert.equal(state.days[MON].ticks.violin[0].variant, 'full', '10 minutes had passed when Goodnight began');
  assert.equal(state.days[MON].ticks.violin[0].at, at(MON, '19:00').toISOString());
  assert.equal(state.days[TUE], undefined, 'it belongs to Monday, not to the day it was noticed');
  assert.equal(state.ledger[state.ledger.length - 1].day, MON);
});

function brushDay(state) {
  ok(rules.startTimer(state, { taskId: 'brush-am', now: at(MON, '07:10') }));
  return rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now: at(MON, '07:13') });
}

test('Goodnight: a focus session still running ends quietly, with no coins', () => {
  const state = setup();
  ok(rules.startTimer(state, { taskId: 'focus', now: at(MON, '18:45') }));
  ok(rules.tick(state, at(MON, '19:00')));
  assert.equal(state.timer, null);
  assert.equal(state.ledger.length, 0);
  assert.equal(state.days[MON], undefined);
});

test('Goodnight: a brush timer is allowed to finish', () => {
  const state = setup();
  ok(rules.startTimer(state, { taskId: 'brush-pm', now: at(MON, '18:59') }));
  ok(rules.tick(state, at(MON, '19:00')));
  assert.equal(state.timer.taskId, 'brush-pm', 'it is not cut short');
  ok(rules.tick(state, at(MON, '19:01')));
  const r = ok(rules.completeTask(state, { taskId: 'brush-pm', how: 'solo', now: at(MON, '19:01') }));
  assert.equal(r.events[0].amount, 10);
  // One that was never answered is cleared away later, with nothing saved.
  const left = setup();
  ok(rules.startTimer(left, { taskId: 'brush-pm', now: at(MON, '18:59') }));
  ok(rules.tick(left, at(MON, '19:40')));
  assert.equal(left.timer, null);
  assert.equal(left.ledger.length, 0);
});

test('timers: with Goodnight mode off, a forgotten timer is settled when the day ends', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { goodnight: false }, now: at(MON, '08:00') }));
  ok(rules.startTimer(state, { taskId: 'piano', now: at(MON, '21:00') }));
  ok(rules.tick(state, at(MON, '23:59')));
  assert.equal(state.timer.taskId, 'piano');
  ok(rules.tick(state, at(TUE, '08:00')));
  assert.equal(state.timer, null);
  assert.equal(state.days[MON].ticks.piano[0].variant, 'full');
  assert.equal(rules.wallet(state).balance, 15);
});

test('timers: "I have already done it" pays at once, without the timer', () => {
  const state = setup();
  const now = at(MON, '16:00');
  bad(rules.completeTask(state, { taskId: 'violin', already: true, now }), 'need-how');
  let r = ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', already: true, now }));
  assert.equal(r.tick.variant, 'full');
  assert.equal(r.events[0].amount, 15);
  bad(rules.completeTask(state, { taskId: 'violin', how: 'solo', already: true, now }), 'already-done');

  // Another task's timer is left alone; its own is put away.
  ok(rules.startTimer(state, { taskId: 'piano', now }));
  ok(rules.completeTask(state, { taskId: 'brush-am', how: 'reminded', already: true, now: plus(now, 10) }));
  assert.equal(state.timer.taskId, 'piano');
  r = ok(rules.completeTask(state, { taskId: 'piano', how: 'solo', variant: 'mini', already: true, now: plus(now, 20) }));
  assert.equal(r.events[0].amount, 10);
  assert.equal(state.timer, null);
  checkInvariants(state, plus(now, 30), []);
});

test('timers: an eye break he has already had pays up to the daily cap, and not twice in one go', () => {
  const state = setup();
  let now = at(MON, '10:00');
  ok(rules.startTimer(state, { taskId: 'piano', now }));
  const cap = state.settings.focus.paidPerDay;
  for (let i = 0; i < cap; i += 1) {
    const r = ok(rules.focusAlready(state, { taskId: 'focus', now }));
    assert.equal(r.session.paid, true);
    if (i < cap - 1) bad(rules.focusAlready(state, { taskId: 'focus', now: plus(now, 60) }), 'eyes-soon');
    now = plus(now, state.settings.focus.minutes * 60);
  }
  assert.equal(state.timer.taskId, 'piano', 'the timer of another task goes on');
  bad(rules.focusAlready(state, { taskId: 'focus', now }), 'eyes-done');
  bad(rules.focusAlready(state, { taskId: 'violin', now }), 'no-task');
  bad(rules.focusAlready(state, { taskId: 'focus', now: at(MON, '19:30') }), 'goodnight');
  checkInvariants(state, now, []);
});

test('Goodnight: a timer started with the app opened just before it goes on, and one past midnight counts for its own day', () => {
  let state = setup();
  ok(rules.startTimer(state, { taskId: 'violin', now: at(MON, '18:58'), open: true }));
  ok(rules.tick(state, at(MON, '19:05')));
  assert.ok(state.timer);
  ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', now: at(MON, '19:09') }));
  state = setup();
  ok(rules.startTimer(state, { taskId: 'violin', now: at(MON, '23:55'), open: true }));
  ok(rules.tick(state, at(TUE, '00:01')));
  ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', now: at(TUE, '00:06') }));
  assert.ok(state.days[MON].ticks.violin);
  ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', already: true, now: at(TUE, '16:00') }));
});

test('timers: a grown-up who ticks the task, or changes its timer, puts a running timer away', () => {
  const state = setup();
  const now = at(MON, '16:00');
  ok(rules.startTimer(state, { taskId: 'violin', now }));
  ok(rules.completeTask(state, { taskId: 'violin', how: 'solo', by: 'parent', now: plus(now, 60) }));
  assert.equal(state.timer, null);
  ok(rules.startTimer(state, { taskId: 'piano', now }));
  ok(rules.saveTask(state, { task: { id: 'piano', note: 'Scales' }, now: plus(now, 60) }));
  assert.equal(state.timer.taskId, 'piano');
  ok(rules.saveTask(state, { task: { id: 'piano', timer: { type: 'none' } }, now: plus(now, 70) }));
  assert.equal(state.timer, null);
});

test('timers: a session no longer than its mini has one length and pays in full', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { id: 'piano', timer: { type: 'music', fullMinutes: 5, miniMinutes: 5, miniCoins: 10 } }, now: at(MON, '15:00') }));
  const t = card(state, MON, 'piano', at(MON, '16:00')).timer;
  assert.equal(t.miniCoins, t.fullCoins);
});
