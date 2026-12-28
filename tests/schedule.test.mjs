import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import { addDays } from '../js/time.js';
import { createState, isScheduled, coinsOn, NAMED_TASKS, GENTLE_TASKS } from '../js/defaults.js';
import {
  MON, TUE, WED, THU, FRI, SAT, SUN, at, ok, bad, setup, music, checkInvariants,
} from './kit.test.mjs';

const WEEK = [MON, TUE, WED, THU, FRI, SAT, SUN];
const task = (state, id) => state.tasks.find((t) => t.id === id);
const cardIds = (state, day, time = '10:00') => {
  const v = rules.dayView(state, day, at(day, time));
  return [...v.cards, ...v.fun, ...(v.focus ? [v.focus] : [])].map((c) => c.taskId);
};
const onDays = (state, id) => WEEK.filter((d) => isScheduled(state, task(state, id), d));

test('schedule: setup switches on the twelve named cards, or the six Gentle start cards', () => {
  const named = setup({ fresh: true });
  assert.deepEqual(named.tasks.filter((t) => t.active).map((t) => t.id), NAMED_TASKS);
  const gentle = setup({ fresh: true, gentle: true });
  assert.deepEqual(gentle.tasks.filter((t) => t.active).map((t) => t.id).sort(), [...GENTLE_TASKS].sort());
  const all = setup({ all: true });
  assert.equal(all.tasks.filter((t) => t.active).length, 16);
  for (const state of [named, gentle, all]) {
    assert.ok(state.tasks.every((t) => t.createdOn === MON));
    assert.equal(state.meta.setupDone, true);
    assert.equal(state.meta.setupOn, MON);
  }
});

test('schedule: finishSetup keeps the names, times and school days, and runs once', () => {
  const now = at(MON, '20:30'); // setup works during Goodnight too
  const state = createState(now);
  ok(rules.finishSetup(state, {
    childName: '  Sam  ', friendName: 'Alex', wake: '06:45', lightsOut: '19:30', schoolDays: [1, 2, 3, 4], gentle: true, now,
  }));
  assert.equal(state.settings.childName, 'Sam');
  assert.equal(state.settings.friendName, 'Alex');
  assert.equal(state.settings.wake, '06:45');
  assert.equal(state.settings.lightsOut, '19:30');
  assert.deepEqual(state.settings.schoolDays, [1, 2, 3, 4]);
  assert.equal(state.meta.welcomeDone, false, 'the child welcome waits for him');
  bad(rules.finishSetup(state, { gentle: false, now }), 'already-setup');
  assert.deepEqual(state.tasks.filter((t) => t.active).map((t) => t.id).sort(), [...GENTLE_TASKS].sort());

  const wrong = createState(now);
  bad(rules.finishSetup(wrong, { wake: '25:00', gentle: false, now }), 'bad-setting');
  assert.equal(wrong.meta.setupDone, false, 'nothing changes when a value is not valid');
  const kept = createState(now);
  ok(rules.setTaskActive(kept, { taskId: 'outside', active: true, now }));
  ok(rules.setTaskActive(kept, { taskId: 'violin', active: false, now }));
  ok(rules.finishSetup(kept, { childName: 'Sam', now }));
  assert.equal(task(kept, 'outside').active, true, 'without "gentle" the switches the grown-up set are kept');
  assert.equal(task(kept, 'violin').active, false);
});

test('schedule: every-day, weekday and school-only tasks land on the right days', () => {
  const state = setup({ all: true });
  assert.deepEqual(onDays(state, 'brush-am'), WEEK);
  assert.deepEqual(onDays(state, 'piano'), WEEK);
  assert.deepEqual(onDays(state, 'maths'), [MON, TUE, WED, THU, FRI]);
  assert.deepEqual(onDays(state, 'english'), [MON, TUE, WED, THU, FRI]);
  assert.deepEqual(onDays(state, 'puzzles'), [WED, SAT, SUN]);
  assert.deepEqual(onDays(state, 'ready'), [MON, TUE, WED, THU, FRI]);
  assert.deepEqual(onDays(state, 'bed'), WEEK, 'every night');
  assert.deepEqual(onDays(state, 'bag'), [MON, TUE, WED, THU, SUN], 'the evenings before school');
  assert.deepEqual(cardIds(state, SAT), ['brush-am', 'piano', 'violin', 'puzzles', 'brush-pm', 'help', 'chess', 'play', 'read', 'bed', 'focus']);
  assert.deepEqual(cardIds(state, MON), ['brush-am', 'maths', 'english', 'piano', 'violin', 'brush-pm', 'ready', 'help', 'bag', 'chess', 'play', 'read', 'bed', 'focus']);
});

test('schedule: school-only tasks follow the school days the grown-up picks', () => {
  const state = setup({ all: true, schoolDays: [1, 2, 3, 4] }); // no school on Friday
  assert.deepEqual(onDays(state, 'maths'), [MON, TUE, WED, THU]);
  assert.deepEqual(onDays(state, 'ready'), [MON, TUE, WED, THU]);
  assert.deepEqual(onDays(state, 'bag'), [MON, TUE, WED, SUN], 'no bag to pack on Thursday night');
  assert.deepEqual(onDays(state, 'bed'), WEEK, 'bedtime is not a school-only card');
  bad(rules.completeTask(state, { taskId: 'maths', how: 'solo', day: FRI, by: 'parent', now: at(SAT, '10:00') }), 'not-scheduled');
});

test('schedule: the school holiday switch hides school-only tasks until it is switched off', () => {
  const state = setup({ all: true });
  ok(rules.saveSettings(state, { patch: { schoolHoliday: true }, now: at(MON, '08:00') }));
  assert.deepEqual(onDays(state, 'maths'), []);
  assert.deepEqual(onDays(state, 'english'), []);
  assert.deepEqual(onDays(state, 'ready'), []);
  assert.deepEqual(onDays(state, 'bag'), []);
  assert.deepEqual(onDays(state, 'piano'), WEEK, 'other tasks carry on');
  assert.deepEqual(onDays(state, 'bed'), WEEK);
  const v = rules.dayView(state, MON, at(MON, '16:00'));
  assert.ok(!v.cards.some((c) => c.taskId === 'maths'));
  assert.equal(v.schoolDay, false);
  assert.equal(v.tabs[1].label, 'Daytime');
  bad(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }), 'not-scheduled');
  // What is left on a holiday Monday: two brushes, piano, violin, outside, help, and the focus timer.
  assert.equal(v.stars.possible, 7);
  ok(rules.saveSettings(state, { patch: { schoolHoliday: false }, now: at(MON, '16:05') }));
  assert.deepEqual(onDays(state, 'maths'), [MON, TUE, WED, THU, FRI]);
  assert.equal(rules.dayView(state, MON, at(MON, '16:06')).tabs[1].label, 'After school');
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:06') }));
});

test('schedule: a tick made before a task was hidden or switched off stays, and stays visible', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(music(state, 'piano', 'solo', at(MON, '16:10')));
  ok(rules.saveSettings(state, { patch: { schoolHoliday: true }, now: at(MON, '17:00') }));
  ok(rules.setTaskActive(state, { taskId: 'piano', active: false, now: at(MON, '17:00') }));
  const v = rules.dayView(state, MON, at(MON, '17:01'));
  assert.equal(v.cards.find((c) => c.taskId === 'maths').status, 'pending');
  assert.equal(v.cards.find((c) => c.taskId === 'piano').status, 'solo');
  assert.ok(!v.cards.some((c) => c.taskId === 'english'), 'the unticked school card is hidden');
  assert.equal(rules.wallet(state).balance, 15);
  assert.equal(rules.wallet(state).pending, 20);
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.wallet(state).balance, 35, 'the homework coins still land');
  assert.ok(!cardIds(state, TUE).includes('piano'));
  checkInvariants(state, at(TUE, '07:00'), []);
});

test('schedule: a one-off task shows on its date only, and at once when it is for today', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  const now = at(TUE, '09:00');
  const r = ok(rules.saveTask(state, {
    task: { name: 'School project', icon: '🔬', coins: 30, block: 'afternoon', repeat: { type: 'once', date: THU } }, now,
  }));
  const id = r.task.id;
  assert.equal(r.created, true);
  assert.equal(r.task.custom, true);
  assert.equal(r.task.createdOn, TUE);
  assert.equal(r.task.kind, 'must');
  assert.ok(!NAMED_TASKS.includes(id));
  assert.deepEqual(WEEK.filter((d) => isScheduled(state, r.task, d)), [THU]);
  assert.ok(!cardIds(state, TUE).includes(id));
  bad(rules.completeTask(state, { taskId: id, how: 'solo', now: at(TUE, '16:00') }), 'not-scheduled');
  ok(rules.tick(state, at(THU, '07:00')));
  assert.ok(cardIds(state, THU).includes(id));
  const done = ok(rules.completeTask(state, { taskId: id, how: 'solo', now: at(THU, '16:00') }));
  assert.equal(done.events[0].amount, 30);
  ok(rules.tick(state, at(FRI, '07:00')));
  assert.ok(!cardIds(state, FRI).includes(id));

  const today = ok(rules.saveTask(state, { task: { name: 'Tidy the desk', coins: 10, repeat: { type: 'once', date: FRI } }, now: at(FRI, '09:00') }));
  assert.ok(cardIds(state, FRI).includes(today.task.id), 'a task added today shows at once');
  ok(rules.completeTask(state, { taskId: today.task.id, how: 'reminded', now: at(FRI, '09:05') }));
});

test('schedule: a new everyday task starts today and is not owed for the days before it existed', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '07:00')));
  const r = ok(rules.saveTask(state, { task: { name: 'Feed the cat', icon: '🐈', coins: 10, block: 'morning', repeat: { type: 'daily' } }, now: at(WED, '08:00') }));
  assert.deepEqual(WEEK.filter((d) => isScheduled(state, r.task, d)), [WED, THU, FRI, SAT, SUN]);
  assert.ok(rules.dayView(state, WED, at(WED, '08:01')).tabs[0].cards.some((c) => c.taskId === r.task.id));
  bad(rules.completeTask(state, { taskId: r.task.id, how: 'solo', day: TUE, by: 'parent', now: at(WED, '08:02') }), 'not-scheduled');
  // The same for a library task that is switched on later.
  ok(rules.setTaskActive(state, { taskId: 'outside', active: true, now: at(WED, '08:03') }));
  assert.deepEqual(onDays(state, 'outside'), [WED, THU, FRI, SAT, SUN]);
  assert.equal(rules.dayView(state, MON, at(WED, '08:04')).cards.some((c) => c.taskId === 'outside'), false);
});

test('schedule: a task with chosen weekdays', () => {
  const state = setup();
  const r = ok(rules.saveTask(state, { task: { name: 'Swimming kit', coins: 10, repeat: { type: 'weekdays', days: [2, 4, 4, 9, -1] } }, now: at(MON, '08:00') }));
  assert.deepEqual(r.task.repeat, { type: 'weekdays', days: [2, 4] });
  assert.deepEqual(WEEK.filter((d) => isScheduled(state, r.task, d)), [TUE, THU]);
  bad(rules.saveTask(state, { task: { name: 'Nothing', coins: 10, repeat: { type: 'weekdays', days: [] } }, now: at(MON, '08:00') }), 'bad-repeat');
  bad(rules.saveTask(state, { task: { name: 'Nothing', coins: 10, repeat: { type: 'once', date: 'soon' } }, now: at(MON, '08:00') }), 'bad-repeat');
  bad(rules.saveTask(state, { task: { name: 'Nothing', coins: 10, repeat: { type: 'fortnightly' } }, now: at(MON, '08:00') }), 'bad-repeat');
});

test('schedule: the 10-coin floor on save: no task can be saved with fewer than 10 coins', () => {
  const state = setup();
  const now = at(MON, '08:00');
  for (const coins of [0, 1, 5, 9, -20, 'free', null, undefined, NaN]) {
    const r = ok(rules.saveTask(state, { task: { name: `Tiny ${String(coins)}`, coins }, now }));
    assert.equal(r.task.coins, 10, `asked for ${String(coins)}`);
  }
  const twelve = ok(rules.saveTask(state, { task: { name: 'Twelve', coins: 12 }, now }));
  assert.equal(twelve.task.coins, 15, 'rounded up to a multiple of 5');
  assert.equal(twelve.notes.length, 1);
  assert.match(twelve.notes[0], /10 or more/);
  assert.deepEqual(ok(rules.saveTask(state, { task: { name: 'Twenty', coins: 20 }, now })).notes, []);
  // Editing an existing task down to nothing: still 10 (it changes tomorrow, and tomorrow it is 10, not 3).
  ok(rules.tick(state, at(TUE, '07:00')));
  const edit = ok(rules.saveTask(state, { task: { id: 'piano', coins: 3 }, now: at(TUE, '08:00') }));
  assert.equal(edit.task.coins, 15);
  assert.equal(edit.task.coinsNext, 10);
  // The mini session of an instrument can never be under 10 either, nor more than the full session.
  const mini = ok(rules.saveTask(state, { task: { id: 'violin', timer: { type: 'music', fullMinutes: 15, miniMinutes: 5, miniCoins: 2 } }, now: at(TUE, '08:00') }));
  assert.equal(mini.task.timer.miniCoins, 10);
  assert.equal(mini.task.timer.fullMinutes, 15);
  const big = ok(rules.saveTask(state, { task: { id: 'violin', timer: { type: 'music', fullMinutes: 10, miniMinutes: 5, miniCoins: 30 } }, now: at(TUE, '08:00') }));
  assert.equal(big.task.timer.miniCoins, 15);
  for (const t of state.tasks) assert.ok(t.coins >= 10 && t.coins % 5 === 0);
  checkInvariants(state, at(TUE, '08:00'), []);
});

test('schedule: a coin change to an existing task starts tomorrow', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  const r = ok(rules.saveTask(state, { task: { id: 'piano', coins: 20 }, now: at(TUE, '09:00') }));
  assert.equal(r.coinsFrom, WED);
  assert.equal(task(state, 'piano').coins, 15);
  assert.equal(task(state, 'piano').coinsNext, 20);
  assert.equal(task(state, 'piano').coinsNextFrom, WED);
  assert.equal(coinsOn(task(state, 'piano'), TUE), 15);
  assert.equal(coinsOn(task(state, 'piano'), WED), 20);
  assert.equal(rules.dayView(state, TUE, at(TUE, '09:01')).cards.find((c) => c.taskId === 'piano').coins, 15);
  const today = ok(music(state, 'piano', 'solo', at(TUE, '16:00')));
  assert.equal(today.events[0].amount, 15, 'the price cannot be raised on the day');

  ok(rules.tick(state, at(WED, '07:00')));
  assert.equal(task(state, 'piano').coins, 20, 'tick() folds the change in once the day arrives');
  assert.equal(task(state, 'piano').coinsNext, null);
  assert.equal(task(state, 'piano').coinsNextFrom, null);
  assert.equal(rules.dayView(state, WED, at(WED, '07:01')).cards.find((c) => c.taskId === 'piano').coins, 20);
  const next = ok(music(state, 'piano', 'solo', at(WED, '16:00')));
  assert.equal(next.events[0].amount, 20);
  assert.deepEqual(state.ledger.filter((e) => e.taskId === 'piano').map((e) => e.amount), [15, 20], 'history keeps what was paid');
});

test('schedule: the coins in a patch are the price going forward', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  const now = at(TUE, '09:00');
  ok(rules.saveTask(state, { task: { id: 'piano', coins: 20 }, now }));
  // Saving the form again with the same price going forward (and another change) keeps the waiting change.
  ok(rules.saveTask(state, { task: { id: 'piano', coins: 20, note: 'Scales first' }, now }));
  assert.equal(task(state, 'piano').coinsNext, 20);
  assert.equal(task(state, 'piano').note, 'Scales first');
  // A patch without coins leaves them alone.
  ok(rules.saveTask(state, { task: { id: 'piano', note: 'Left hand only' }, now }));
  assert.equal(task(state, 'piano').coinsNext, 20);
  // Another price replaces the waiting one.
  ok(rules.saveTask(state, { task: { id: 'piano', coins: 30 }, now }));
  assert.equal(task(state, 'piano').coinsNext, 30);
  assert.equal(task(state, 'piano').coins, 15);
  // Going back to today's price cancels the change.
  const back = ok(rules.saveTask(state, { task: { id: 'piano', coins: 15 }, now }));
  assert.equal(back.coinsFrom, null);
  assert.equal(task(state, 'piano').coinsNext, null);
  assert.equal(task(state, 'piano').coins, 15);
});

test('schedule: a waiting homework tick keeps the coins of its own day', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.saveSettings(state, { patch: { autoApprove: false }, now: at(TUE, '07:00') }));
  ok(rules.saveTask(state, { task: { id: 'maths', coins: 30 }, now: at(TUE, '08:00') }));
  const r = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(TUE, '16:00') }));
  assert.equal(r.events[0].amount, 20);
  ok(rules.tick(state, at(WED, '07:00')));
  assert.equal(task(state, 'maths').coins, 30);
  ok(rules.approve(state, { tickId: r.tickId, now: at(WED, '08:00') }));
  assert.equal(rules.wallet(state).balance, 20);
});

test('schedule: before setup is finished, and for a task made today, coin changes are immediate', () => {
  const now = at(MON, '10:00');
  const fresh = createState(now);
  ok(rules.saveTask(fresh, { task: { id: 'piano', coins: 30 }, now }));
  assert.equal(task(fresh, 'piano').coins, 30);
  assert.equal(task(fresh, 'piano').coinsNext, null);

  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  const made = ok(rules.saveTask(state, { task: { name: 'Feed the cat', coins: 10 }, now: at(TUE, '08:00') }));
  const edited = ok(rules.saveTask(state, { task: { id: made.task.id, coins: 20 }, now: at(TUE, '08:05') }));
  assert.equal(edited.task.coins, 20);
  assert.equal(edited.task.coinsNext, null);
  assert.equal(edited.coinsFrom, null);
});

test('schedule: other edits show at once, and typed text is trimmed and limited', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  const now = at(TUE, '09:00');
  const r = ok(rules.saveTask(state, {
    task: {
      id: 'violin', name: `  Play the fiddle ${'x'.repeat(60)}`, icon: '🎸', block: 'evening', note: `Bow hold ${'y'.repeat(100)}`,
      doneMeans: 'Ten minutes with the bow.', why: 'Because it sounds lovely.', steps: 9, stepLabels: ['a', 'b'], jobs: ['one', '', 'two'],
    },
    now,
  }));
  assert.equal(Array.from(r.task.name).length, 40);
  assert.ok(r.task.name.startsWith('Play the fiddle'));
  assert.equal(Array.from(r.task.note).length, 80);
  assert.equal(r.task.icon, '🎸');
  assert.equal(r.task.steps, 6);
  assert.deepEqual(r.task.jobs, ['one', 'two']);
  const v = rules.dayView(state, TUE, at(TUE, '09:01'));
  const card = v.cards.find((c) => c.taskId === 'violin');
  assert.equal(card.name, r.task.name);
  assert.equal(card.block, 'evening');
  assert.equal(card.doneMeans, 'Ten minutes with the bow.');
  assert.ok(v.tabs[2].cards.some((c) => c.taskId === 'violin'));
  assert.equal(task(state, 'violin').id, 'violin');
  assert.equal(task(state, 'violin').createdOn, MON, 'the id, start day and stage cannot be changed through the form');

  bad(rules.saveTask(state, { task: { id: 'violin', name: '   ' }, now }), 'need-name');
  bad(rules.saveTask(state, { task: { name: '' , coins: 10 }, now }), 'need-name');
  bad(rules.saveTask(state, { task: { coins: 10 }, now }), 'need-name');
  bad(rules.saveTask(state, { task: { id: 'violin', block: 'midnight' }, now }), 'bad-task');
  bad(rules.saveTask(state, { task: { id: 'violin', mode: 'maybe' }, now }), 'bad-task');
  bad(rules.saveTask(state, { task: { id: 'violin', kind: 'focus' }, now }), 'bad-task');
  bad(rules.saveTask(state, { task: { name: 'Second focus', kind: 'focus' }, now }), 'bad-task');
  bad(rules.saveTask(state, { task: { id: 'focus', kind: 'must' }, now }), 'bad-task');
  bad(rules.saveTask(state, { task: null, now }), 'bad-task');
  assert.equal(task(state, 'violin').block, 'evening', 'a refused save changes nothing');
});

test('schedule: "Does he already enjoy this?" moves a task to the Fun shelf, with quiet coins and no star', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { id: 'puzzles', kind: 'fun', mode: 'check' }, now: at(MON, '08:00') }));
  assert.equal(task(state, 'puzzles').kind, 'fun');
  assert.equal(task(state, 'puzzles').mode, 'trust', 'fun tasks are always trusted');
  ok(rules.tick(state, at(WED, '07:00')));
  const v = rules.dayView(state, WED, at(WED, '10:00'));
  assert.ok(v.fun.some((c) => c.taskId === 'puzzles'));
  assert.ok(!v.cards.some((c) => c.taskId === 'puzzles'));
  const r = ok(rules.completeTask(state, { taskId: 'puzzles', now: at(WED, '10:00') }));
  assert.equal(r.events[0].quiet, true);
  assert.equal(r.events[0].amount, 15, 'it still pays, and never under 10');
  assert.equal(rules.dayView(state, WED, at(WED, '10:01')).stars.filled, 0);
});

test('schedule: tasks are switched off, never deleted, and can be moved up and down', () => {
  const state = setup();
  const before = state.tasks.length;
  ok(rules.setTaskActive(state, { taskId: 'violin', active: false, now: at(MON, '08:00') }));
  assert.equal(state.tasks.length, before);
  assert.equal(task(state, 'violin').active, false);
  assert.ok(!cardIds(state, MON).includes('violin'));
  ok(rules.setTaskActive(state, { taskId: 'violin', active: true, now: at(MON, '08:01') }));
  assert.ok(cardIds(state, MON).includes('violin'));
  bad(rules.setTaskActive(state, { taskId: 'nope', active: true, now: at(MON, '08:01') }), 'no-task');

  const order = () => [...state.tasks].sort((a, b) => a.order - b.order).map((t) => t.id);
  assert.deepEqual(order().slice(0, 3), ['brush-am', 'maths', 'english']);
  ok(rules.moveTask(state, { taskId: 'english', dir: 'up' }));
  assert.deepEqual(order().slice(0, 3), ['brush-am', 'english', 'maths']);
  ok(rules.moveTask(state, { taskId: 'english', dir: 'up' }));
  assert.deepEqual(order().slice(0, 3), ['english', 'brush-am', 'maths']);
  ok(rules.moveTask(state, { taskId: 'english', dir: 'up' }));
  assert.deepEqual(order().slice(0, 3), ['english', 'brush-am', 'maths'], 'the top stays the top');
  ok(rules.moveTask(state, { taskId: 'english', dir: 'down' }));
  assert.deepEqual(order().slice(0, 3), ['brush-am', 'english', 'maths']);
  ok(rules.moveTask(state, { taskId: 'bed', dir: 1 }));
  assert.equal(order()[order().length - 1], 'bed');
  assert.deepEqual(state.tasks.map((t) => t.order).sort((a, b) => a - b), state.tasks.map((_, i) => i + 1));
  assert.deepEqual(rules.dayView(state, MON, at(MON, '09:00')).tabs[1].cards.map((c) => c.taskId).slice(0, 2), ['english', 'maths']);
  bad(rules.moveTask(state, { taskId: 'nope', dir: 'up' }), 'no-task');
});

test('schedule: cards are grouped by part of the day, and "any time" must-dos show in every part', () => {
  const state = setup({ all: true });
  const any = ok(rules.saveTask(state, { task: { name: 'Drink water', coins: 10, block: 'any' }, now: at(MON, '06:50') }));
  const v = rules.dayView(state, MON, at(MON, '16:00'));
  assert.deepEqual(v.tabs.map((t) => t.id), ['morning', 'afternoon', 'evening']);
  assert.deepEqual(v.tabs.map((t) => t.label), ['Morning', 'After school', 'Evening']);
  assert.deepEqual(v.tabs.map((t) => t.current), [false, true, false]);
  assert.equal(v.tab, 'afternoon');
  assert.equal(v.part, 'afternoon');
  assert.deepEqual(v.tabs[0].cards.map((c) => c.taskId), ['brush-am', 'ready', any.task.id]);
  assert.deepEqual(v.tabs[1].cards.map((c) => c.taskId), ['maths', 'english', 'piano', 'violin', any.task.id], 'outside time comes later');
  assert.deepEqual(rules.dayView(state, MON, at(MON, '16:00'), { all: true }).tabs[1].cards.map((c) => c.taskId), ['maths', 'english', 'piano', 'violin', 'outside', any.task.id]);
  assert.deepEqual(v.tabs[2].cards.map((c) => c.taskId), ['brush-pm', 'help', 'bag', any.task.id]);
  assert.deepEqual(v.fun.map((c) => c.taskId), ['chess', 'play', 'read', 'bed']);
  assert.equal(v.focus.taskId, 'focus');
  assert.equal(v.cards.length, 10, 'each must-do once in the flat list');
  assert.equal(v.fun.find((c) => c.taskId === 'play').name, 'Play with Alex');
  assert.equal(rules.dayView(state, SAT, at(SAT, '09:00')).tabs[1].label, 'Daytime');
  assert.equal(rules.dayView(state, MON, at(MON, '08:00')).tab, 'morning');
  assert.equal(rules.dayView(state, MON, at(MON, '18:00')).tab, 'evening');
  assert.equal(rules.dayView(state, MON, at(MON, '19:30')).tab, 'evening');
  assert.equal(rules.dayView(state, MON, at(MON, '19:30')).goodnight, true);
  assert.equal(rules.dayView(state, MON, at(MON, '19:30')).part, 'goodnight');
});

test('schedule: what is left counts the must-dos that can still be ticked today', () => {
  const state = setup({ all: true });
  let v = rules.dayView(state, MON, at(MON, '07:00'));
  assert.equal(v.left.count, 9, 'nine must-dos: outside time comes later');
  assert.equal(v.left.inTab, 2);
  assert.equal(v.fun.find((c) => c.taskId === 'bed').status, 'nextDay');
  ok(rules.skipTask(state, { taskId: 'ready', reason: 'no-time', now: at(MON, '07:05') }));
  v = rules.dayView(state, MON, at(MON, '07:06'));
  assert.equal(v.left.count, 8);
  assert.equal(v.left.inTab, 1);
  assert.equal(v.tabs[0].left, 1);
});

test('schedule: graduation retires a task, pays the 100-coin gift once, and it leaves the paid list', () => {
  const state = setup();
  ok(rules.tick(state, at(addDays(MON, 70), '07:00')));
  const day = addDays(MON, 70);
  const now = at(day, '10:00');
  const r = ok(rules.graduateTask(state, { taskId: 'brush-am', now }));
  assert.deepEqual(r.events.slice(0, 2).map((e) => e.type), ['graduated', 'bonus']);
  assert.equal(r.events[1].sub, 'graduation');
  assert.equal(r.events[1].amount, 100);
  const t = task(state, 'brush-am');
  assert.equal(t.stage, 'graduated');
  assert.equal(t.graduatedOn, day);
  const gift = state.ledger.find((e) => e.sub === 'graduation');
  assert.equal(gift.key, 'graduation:brush-am');
  assert.equal(gift.amount, 100);
  assert.deepEqual(rules.wallet(state), { balance: 100, pending: 0, lifetime: 100 });
  assert.ok(!cardIds(state, day).includes('brush-am'), 'it is no longer a paid card');
  bad(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', by: 'parent', now }), 'not-scheduled');
  bad(rules.graduateTask(state, { taskId: 'brush-am', now }), 'graduated');
  bad(rules.setTaskActive(state, { taskId: 'brush-am', active: true, now }), 'graduated');
  bad(rules.graduateTask(state, { taskId: 'focus', now }), 'not-allowed');
  bad(rules.graduateTask(state, { taskId: 'nope', now }), 'no-task');
  assert.equal(state.ledger.filter((e) => e.sub === 'graduation').length, 1);
  assert.match(rules.history(state, {})[0].text, /Graduation gift/);
  // Any task still on the list pays at least 10.
  for (const c of [...rules.dayView(state, day, now).cards, ...rules.dayView(state, day, now).fun]) assert.ok(c.coins >= 10);
  checkInvariants(state, now, []);
});

test('schedule: yesterday\'s evening card, answered this morning, pays what it said yesterday', () => {
  for (const [was, becomes] of [[30, 10], [10, 30]]) {
    const state = setup({ all: true });
    ok(rules.saveTask(state, { task: { id: 'help', coins: was }, now: at(MON, '08:00') }));
    ok(rules.tick(state, at(TUE, '07:00')));
    ok(rules.saveTask(state, { task: { id: 'help', coins: becomes }, now: at(TUE, '17:00') }));
    ok(rules.tick(state, at(WED, '07:30')));
    assert.equal(rules.lastNight(state, at(WED, '07:30')).cards.find((c) => c.taskId === 'help').coins, was);
    const r = ok(rules.completeTask(state, { taskId: 'help', day: TUE, now: at(WED, '07:31'), how: 'solo' }));
    assert.equal(r.events[0].amount, was);
    assert.equal(rules.dayView(state, WED, at(WED, '07:32')).cards.find((c) => c.taskId === 'help').coins, becomes);
    checkInvariants(state, at(WED, '07:32'), []);
    ok(rules.tick(state, at('2027-01-20', '08:00')));
    assert.equal(task(state, 'help').coinsPrev, null, 'the old price is dropped after a week');
  }
});

test('schedule: switching the last open cards off makes the day count at once', () => {
  const state = setup({ tasksOn: ['brush-am', 'piano', 'violin'] });
  ok(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', already: true, now: at(MON, '16:00') }));
  assert.equal(state.days[MON].sunny, false);
  ok(rules.setTaskActive(state, { taskId: 'piano', active: false, now: at(MON, '16:01') }));
  ok(rules.saveTask(state, { task: { id: 'violin', active: false }, now: at(MON, '16:02') }));
  assert.equal(state.days[MON].sunny, true);
  assert.deepEqual(state.ledger.filter((e) => e.type === 'bonus').map((e) => e.sub).sort(), ['allDone']);
});

test('schedule: moving the last open card to the things he just does makes the day count too', () => {
  const state = setup({ tasksOn: ['brush-am', 'piano', 'violin'] });
  for (const taskId of ['brush-am', 'piano']) ok(rules.completeTask(state, { taskId, how: 'solo', already: true, now: at(MON, '16:00') }));
  ok(rules.graduateTask(state, { taskId: 'violin', now: at(MON, '16:01') }));
  assert.deepEqual(state.ledger.filter((e) => e.type === 'bonus').map((e) => e.sub).sort(), ['allDone', 'graduation']);
});

test('schedule: a task switched off and on again the same day keeps its past', () => {
  const state = setup({ tasksOn: ['brush-am', 'bed'] });
  ok(rules.tick(state, at(WED, '07:40')));
  for (const set of [(active) => rules.setTaskActive(state, { taskId: 'bed', active, now: at(WED, '07:41') }), (active) => rules.saveTask(state, { task: { id: 'bed', active }, now: at(WED, '07:42') })]) {
    ok(set(false));
    ok(set(true));
    assert.ok(rules.lastNight(state, at(WED, '07:45')).cards.some((c) => c.taskId === 'bed'));
  }
  assert.equal(state.tasks.find((t) => t.id === 'bed').offOn, undefined);
  // On again on another day, it starts afresh.
  ok(rules.setTaskActive(state, { taskId: 'bed', active: false, now: at(WED, '08:00') }));
  assert.deepEqual(rules.sanitize(JSON.parse(JSON.stringify(state)), at(WED, '08:00')).notes, []);
  ok(rules.tick(state, at(FRI, '07:00')));
  ok(rules.setTaskActive(state, { taskId: 'bed', active: true, now: at(FRI, '07:01') }));
  assert.equal(state.tasks.find((t) => t.id === 'bed').activeFrom, FRI);
});

test('schedule: the school holiday switch leaves the days before and after it alone', () => {
  const state = setup();
  const has = (day) => isScheduled(state, state.tasks.find((t) => t.id === 'maths'), day);
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.saveSettings(state, { patch: { schoolHoliday: true }, now: at(TUE, '07:01') }));
  assert.deepEqual([MON, TUE, WED].map(has), [true, false, false]);
  ok(rules.tick(state, at(THU, '07:00')));
  ok(rules.saveSettings(state, { patch: { schoolHoliday: false }, now: at(THU, '07:01') }));
  assert.deepEqual([MON, TUE, WED, THU, FRI].map(has), [true, false, false, true, true]);
  const copy = rules.sanitize(JSON.parse(JSON.stringify(state)), at(THU, '08:00'));
  assert.deepEqual([copy.notes, copy.state.settings], [[], state.settings]);
});

test('schedule: a holiday that was on before its first day was written down keeps its days too', () => {
  const state = setup();
  state.settings.schoolHoliday = true;
  ok(rules.tick(state, at(FRI, '07:00')));
  ok(rules.saveSettings(state, { patch: { schoolHoliday: false }, now: at(FRI, '07:01') }));
  assert.deepEqual([MON, THU, FRI].map((day) => isScheduled(state, state.tasks.find((t) => t.id === 'maths'), day)), [false, false, true]);
});
