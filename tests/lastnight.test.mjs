import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, THU, FRI, SAT, at, ok, bad, setup, brush, music, doTask, checkInvariants,
} from './kit.test.mjs';

test('last night: an evening card not answered yesterday is asked about the next morning', () => {
  const state = setup();
  assert.deepEqual(rules.lastNight(state, at(MON, '08:00')).cards, [], 'nothing on the first day');
  ok(rules.tick(state, at(TUE, '06:45')));
  const now = at(TUE, '07:05');
  const strip = rules.lastNight(state, now);
  assert.equal(strip.day, MON);
  assert.equal(strip.open, true);
  assert.equal(strip.count, 1);
  const c = strip.cards[0];
  assert.equal(c.taskId, 'brush-pm');
  assert.equal(c.question, 'Brushed teeth at bedtime?');
  assert.equal(c.coins, 10);
  assert.equal(c.day, MON);
  assert.deepEqual(c.answers.map((a) => [a.how, a.label]), [['solo', 'Yes, by myself'], ['reminded', 'Yes, someone reminded me']]);
  assert.deepEqual(c.no, { reason: 'not-last-night', label: 'Not last night' });

  // "Yes" needs no timer, pays full coins, and counts for yesterday.
  const r = ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'reminded', now }));
  assert.equal(r.events[0].amount, 10);
  assert.equal(r.events[0].day, MON);
  assert.equal(state.ledger[0].day, MON);
  assert.equal(state.ledger[0].at, now.toISOString());
  assert.equal(state.days[MON].ticks['brush-pm'][0].how, 'reminded');
  assert.equal(state.days[TUE], undefined, "today's bedtime card is untouched");
  assert.equal(rules.dayView(state, TUE, now).cards.find((x) => x.taskId === 'brush-pm').status, 'todo');
  assert.equal(rules.dayView(state, MON, now).cards.find((x) => x.taskId === 'brush-pm').status, 'reminded');
  assert.equal(rules.lastNight(state, now).count, 0, 'the strip goes once answered');
  bad(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now }), 'already-done');
  checkInvariants(state, now, []);
});

test('last night: both yes answers pay the same, and "Not last night" pays nothing and marks nothing against him', () => {
  const yes = setup();
  ok(rules.tick(yes, at(TUE, '07:00')));
  ok(rules.completeTask(yes, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '07:05') }));
  assert.equal(rules.wallet(yes).balance, 10);
  assert.equal(yes.days[MON].ticks['brush-pm'][0].how, 'solo');

  const no = setup();
  ok(rules.tick(no, at(TUE, '07:00')));
  const r = ok(rules.skipTask(no, { taskId: 'brush-pm', day: MON, reason: 'not-last-night', now: at(TUE, '07:05') }));
  assert.deepEqual(r.events, []);
  assert.equal(no.ledger.length, 0);
  assert.equal(no.days[MON].skips['brush-pm'].reason, 'not-last-night');
  assert.equal(rules.lastNight(no, at(TUE, '07:06')).count, 0);
  // Without a reason, a fold for yesterday is "not last night".
  const plain = setup();
  ok(rules.tick(plain, at(TUE, '07:00')));
  ok(rules.skipTask(plain, { taskId: 'brush-pm', day: MON, now: at(TUE, '07:05') }));
  assert.equal(plain.days[MON].skips['brush-pm'].reason, 'not-last-night');
  // He can change his mind until tonight.
  ok(rules.unskipTask(plain, { taskId: 'brush-pm', day: MON, now: at(TUE, '12:00') }));
  assert.equal(rules.lastNight(plain, at(TUE, '12:01')).count, 1);
  ok(rules.completeTask(plain, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '12:02') }));
});

test('last night: the strip stays all day and closes when tonight\'s Goodnight starts', () => {
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.lastNight(state, at(TUE, '12:00')).count, 1, 'no 11:00 cut-off');
  assert.equal(rules.lastNight(state, at(TUE, '18:59')).count, 1);
  const closed = rules.lastNight(state, at(TUE, '19:00'));
  assert.equal(closed.open, false);
  assert.equal(closed.count, 0);
  bad(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '19:00') }), 'too-late');
  bad(rules.skipTask(state, { taskId: 'brush-pm', day: MON, reason: 'not-last-night', now: at(TUE, '19:00') }), 'too-late');
  ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '18:59') }));
  // The cut-off follows lights-out.
  const late = setup();
  ok(rules.saveSettings(late, { patch: { lightsOut: '21:00' }, now: at(MON, '08:00') }));
  ok(rules.tick(late, at(TUE, '07:00')));
  ok(rules.completeTask(late, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '19:30') }));
});

test('last night: only evening cards can be answered for yesterday, and only yesterday', () => {
  const state = setup();
  ok(rules.tick(state, at(WED, '07:00')));
  const now = at(WED, '07:10');
  bad(rules.completeTask(state, { taskId: 'brush-am', day: TUE, how: 'solo', now }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'piano', day: TUE, how: 'solo', now }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'maths', day: TUE, how: 'solo', now }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'chess', day: TUE, now }), 'wrong-day');
  bad(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now }), 'wrong-day'); // two nights ago
  bad(rules.skipTask(state, { taskId: 'piano', day: TUE, reason: 'tired', now }), 'wrong-day');
  ok(rules.completeTask(state, { taskId: 'brush-pm', day: TUE, how: 'solo', now }));
  assert.equal(rules.wallet(state).balance, 10);
});

test('last night: a card already ticked in the evening, with its timer, is not asked about again', () => {
  const state = setup();
  ok(brush(state, 'brush-pm', 'solo', at(MON, '18:30')));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.lastNight(state, at(TUE, '07:05')).count, 0);
  bad(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '07:05') }), 'already-done');
});

test('last night: the bedtime card is answered only the next morning, never at night', () => {
  const state = setup({ all: true });
  const evening = at(MON, '18:45');
  const c = rules.dayView(state, MON, evening).fun.find((x) => x.taskId === 'bed');
  assert.equal(c.status, 'nextDay');
  assert.equal(c.nextDay, true);
  assert.equal(c.canTick, false);
  assert.equal(c.canSkip, false);
  assert.equal(c.blocked, 'next-day-only');
  bad(rules.completeTask(state, { taskId: 'bed', how: 'solo', now: evening }), 'next-day-only');
  bad(rules.skipTask(state, { taskId: 'bed', reason: 'tired', now: evening }), 'next-day-only');
  bad(rules.completeTask(state, { taskId: 'bed', how: 'solo', now: at(MON, '22:00') }), 'next-day-only');
  assert.equal(state.days[MON], undefined);

  ok(rules.tick(state, at(TUE, '07:00')));
  const now = at(TUE, '07:05');
  const strip = rules.lastNight(state, now);
  assert.deepEqual(strip.cards.map((x) => x.taskId), ['brush-pm', 'help', 'bag', 'read', 'bed']);
  assert.equal(strip.cards.find((x) => x.taskId === 'bed').question, 'In bed by 8:30 last night?');
  assert.deepEqual(strip.cards.find((x) => x.taskId === 'read').answers.map((a) => a.how), [null], 'a fun card has one yes');
  const r = ok(rules.completeTask(state, { taskId: 'bed', day: MON, now }));
  assert.equal(r.events[0].amount, 10);
  assert.equal(state.ledger[0].day, MON);
  ok(rules.completeTask(state, { taskId: 'read', day: MON, now }));
  ok(rules.skipTask(state, { taskId: 'bag', day: MON, reason: 'not-last-night', now }));
  assert.deepEqual(rules.lastNight(state, now).cards.map((x) => x.taskId), ['brush-pm', 'help']);
  assert.equal(rules.dayView(state, TUE, now).fun.find((x) => x.taskId === 'bed').status, 'nextDay', "tonight's is for tomorrow");
  checkInvariants(state, now, []);
});

test('last night: "Pack my bag" is asked after Sunday to Thursday, the bedtime card after every night', () => {
  const state = setup({ all: true });
  ok(rules.tick(state, at(SAT, '07:00')));
  // Friday night is not a school night: no bag to ask about on Saturday morning.
  assert.ok(rules.lastNight(state, at(SAT, '07:05')).cards.some((c) => c.taskId === 'bed'));
  assert.ok(!rules.lastNight(state, at(SAT, '07:05')).cards.some((c) => c.taskId === 'bag'));
  bad(rules.completeTask(state, { taskId: 'bag', day: FRI, how: 'solo', now: at(SAT, '07:05') }), 'not-scheduled');
  // Thursday night is: asked on Friday morning.
  const other = setup({ all: true });
  ok(rules.tick(other, at(FRI, '07:00')));
  assert.ok(rules.lastNight(other, at(FRI, '07:05')).cards.some((c) => c.taskId === 'bag'));
  assert.equal(THU, addDays(FRI, -1));
});

test('last night: everything from a Goodnight evening is claimable the next day for full coins', () => {
  const state = setup({ all: true });
  // A full Monday, but he was in the bath at 18:30 and the tablet was asleep: no evening card ticked.
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  const before = rules.wallet(state).balance;
  ok(rules.tick(state, at(TUE, '06:40')));
  const now = at(TUE, '06:45');
  let earned = 0;
  for (const c of rules.lastNight(state, now).cards) {
    const r = ok(rules.completeTask(state, { taskId: c.taskId, day: c.day, how: c.answers[0].how || undefined, now }));
    earned += r.events.find((e) => e.type === 'earn').amount;
  }
  assert.equal(earned, 10 + 10 + 10 + 10 + 10); // brush, help, bag, read, bed
  assert.equal(rules.wallet(state).balance, before + 50);
  assert.equal(rules.lastNight(state, now).count, 0);
});

test('last night: a parent can also add an evening tick for an earlier day', () => {
  const state = setup();
  ok(rules.tick(state, at(THU, '07:00')));
  ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', by: 'parent', now: at(THU, '20:30') }));
  assert.equal(state.ledger[0].day, MON);
});

test('last night: what he has just answered can be put right for 10 minutes', () => {
  const state = setup();
  ok(rules.tick(state, at(MON, '18:00')));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.deepEqual(rules.lastNight(state, at(TUE, '07:00')).answered, []);
  ok(rules.skipTask(state, { taskId: 'brush-pm', day: MON, reason: 'not-last-night', now: at(TUE, '07:01') }));
  let strip = rules.lastNight(state, at(TUE, '07:02'));
  assert.equal(strip.count, 0);
  assert.deepEqual(strip.answered.map((a) => [a.taskId, a.tickId, a.how]), [['brush-pm', null, null]]);
  ok(rules.unskipTask(state, { taskId: 'brush-pm', day: MON, now: at(TUE, '07:03') }));
  const r = ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now: at(TUE, '07:04') }));
  strip = rules.lastNight(state, at(TUE, '07:05'));
  assert.deepEqual(strip.answered.map((a) => [a.taskId, a.tickId, a.how]), [['brush-pm', r.tickId, 'solo']]);
  assert.deepEqual(rules.lastNight(state, at(TUE, '07:15')).answered, [], 'gone after 10 minutes');
  ok(rules.undoTick(state, { tickId: r.tickId, now: at(TUE, '07:06') }));
  assert.equal(rules.lastNight(state, at(TUE, '07:06')).count, 1);
});

test('last night: a card ticked yesterday evening, or added by a grown-up, is not offered for undo in the strip', () => {
  const state = setup();
  ok(doTask(state, 'brush-pm', MON, '18:30', 'solo'));
  assert.deepEqual(rules.lastNight(state, at(TUE, '07:00')).answered, []);
  const other = setup();
  ok(rules.tick(other, at(TUE, '07:00')));
  ok(rules.completeTask(other, { taskId: 'brush-pm', day: MON, how: 'solo', by: 'parent', now: at(TUE, '07:01') }));
  assert.deepEqual(rules.lastNight(other, at(TUE, '07:02')).answered, []);
});

test('"not yet": whether he can tick the card again himself', () => {
  const state = setup();
  const can = (taskId, day, now) => rules.canTickAgain(state, { taskId, day, now });
  assert.equal(can('maths', MON, at(MON, '17:00')), true);
  assert.equal(can('maths', MON, at(MON, '19:30')), false, 'Goodnight has begun');
  assert.equal(can('maths', MON, at(TUE, '08:00')), false, 'the day is over');
  assert.equal(can('brush-pm', MON, at(MON, '19:30')), true, 'an evening card is asked about in the morning');
  assert.equal(can('brush-pm', MON, at(TUE, '08:00')), true);
  assert.equal(can('brush-pm', MON, at(TUE, '19:30')), false);
  assert.equal(can('no-such-task', MON, at(MON, '17:00')), false);
  state.settings.goodnight = false;
  assert.equal(can('maths', MON, at(MON, '21:00')), true, 'with Goodnight off he has until midnight');
});

test('last night: the bedtime coins can be collected all the next day, and a late night costs nothing', () => {
  const day = (late) => {
    const state = setup({ tasksOn: ['brush-am', 'bed'] });
    const r = ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
    assert.ok(r.events.some((e) => e.sub === 'allDone'), 'the bedtime card does not hold up "All done"');
    ok(rules.tick(state, at(TUE, '07:00')));
    const before = rules.wallet(state).balance;
    if (late) ok(rules.skipTask(state, { taskId: 'bed', day: MON, reason: 'not-last-night', now: at(TUE, '18:55') }));
    else ok(rules.completeTask(state, { taskId: 'bed', day: MON, now: at(TUE, '18:55') }));
    checkInvariants(state, at(TUE, '18:56'), []);
    return rules.wallet(state).balance - before;
  };
  assert.equal(day(false), 10);
  assert.equal(day(true), 0);
});

test('last night: a card with a new name is asked about by that name', () => {
  const state = setup({ tasksOn: ['brush-am', 'bed'] });
  ok(rules.saveTask(state, { task: { id: 'bed', note: 'x' }, now: at(MON, '08:00') }));
  assert.equal(state.tasks.find((t) => t.id === 'bed').ask, 'In bed by 8:30 last night?', 'another change leaves the question');
  ok(rules.saveTask(state, { task: { id: 'bed', name: 'In bed by 9:00' }, now: at(MON, '08:00') }));
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.lastNight(state, at(TUE, '07:05')).cards.find((c) => c.taskId === 'bed').question, 'In bed by 9:00 last night?');
});

test('last night: the bedtime card says 8:30, whatever lights-out is', () => {
  const state = setup({ tasksOn: ['brush-am', 'bed'] });
  for (const lightsOut of ['19:30', '20:00', '21:00']) {
    ok(rules.saveSettings(state, { patch: { lightsOut }, now: at(MON, '09:00') }));
    assert.equal(rules.dayView(state, MON, at(MON, '09:00')).fun.find((c) => c.taskId === 'bed').name, 'In bed by 8:30');
  }
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.lastNight(state, at(TUE, '07:05')).cards.find((c) => c.taskId === 'bed').question, 'In bed by 8:30 last night?');
  ok(rules.completeTask(state, { taskId: 'bed', day: MON, now: at(TUE, '07:06') }));
  assert.deepEqual([rules.history(state)[0].text, rules.wallet(state).balance], ['In bed by 8:30', 10]);
});
