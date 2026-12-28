// The week in words (insight.js).

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import { weekReport, reportDue } from '../js/insight.js';
import { addDays } from '../js/time.js';
import { MON, TUE, WED, THU, at, ok, setup, doTask } from './kit.test.mjs';

const TASKS = ['maths', 'english', 'brush-pm', 'chess'];
function play(state, day, how) {
  ok(rules.tick(state, at(day, '07:00')));
  for (const id of ['maths', 'english', 'brush-pm']) if (how[id]) doTask(state, id, day, '16:00', how[id]);
  if (how.chess) doTask(state, 'chess', day, '16:30');
}

test('what went by himself, with a reminder and not at all', () => {
  const state = setup({ tasksOn: TASKS });
  play(state, MON, { maths: 'solo', english: 'reminded', 'brush-pm': 'solo', chess: true });
  play(state, TUE, { maths: 'solo', english: 'reminded', 'brush-pm': 'solo' });
  play(state, WED, { maths: 'solo', 'brush-pm': 'reminded' });
  const r = weekReport(state, null, at(THU, '08:00'));
  assert.deepEqual([r.done, r.of, r.solo, r.reminded, r.share], [8, 9, 5, 3, 63]);
  assert.deepEqual(r.own, ['Maths homework']);
  assert.deepEqual(r.reminders.map((x) => [x.name, x.n, x.of]), [['English homework', 2, 2], ['Brush teeth (bedtime)', 1, 3]]);
  assert.deepEqual(r.left, [{ name: 'English homework', n: 1, of: 3 }]);
  assert.equal(r.before, null);
  assert.equal(r.text[0], 'Sam did 8 of 9 tasks, 5 of them by himself (63%).');
  assert.match(r.text.join(' '), /English homework \(twice\).*Left out: English homework \(once\)/);
});

test('it is compared with the last week that has something in it, and rest days do not count', () => {
  const state = setup({ tasksOn: TASKS });
  play(state, MON, { maths: 'reminded', english: 'reminded', 'brush-pm': 'solo' });
  const next = addDays(MON, 14);
  play(state, next, { maths: 'solo', english: 'solo', 'brush-pm': 'solo' });
  ok(rules.tick(state, at(addDays(next, 1), '09:00')));
  ok(rules.setRestDay(state, { day: addDays(next, 1), on: true, now: at(addDays(next, 1), '20:00') }));
  const r = weekReport(state, next, at(addDays(next, 2), '08:00'));
  assert.deepEqual([r.done, r.of, r.share, r.before.share, r.weeks.length], [3, 3, 100, 33, 3]);
  assert.match(r.text[1], /more than in the week of/);
  assert.match(weekReport(state, addDays(MON, 7), at(next)).text[0], /has not ticked any must-do cards/);
});

test('on Home from Monday to Wednesday, when last week had enough in it', () => {
  const state = setup({ tasksOn: TASKS });
  for (const day of [MON, TUE, WED]) play(state, day, { maths: 'solo' });
  const next = addDays(MON, 7);
  assert.equal(reportDue(state, at(THU)), null);
  assert.equal(reportDue(state, at(next, '08:00')), MON);
  assert.equal(reportDue(state, at(addDays(next, 3))), null);
  assert.equal(reportDue(state, at(addDays(next, 7))), null, 'the week before that was empty');
});
