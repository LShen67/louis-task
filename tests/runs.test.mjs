import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import { addDays, mondayOf } from '../js/time.js';
import {
  MON, at, ok, setup, brush, music, checkInvariants,
} from './kit.test.mjs';

/** Marks days as sunny from a pattern, one character a day from Monday: 'S' sunny, '.' not, 'R' rest day (not sunny). */
function paint(state, pattern, start = MON) {
  Array.from(pattern.replace(/\s/g, '')).forEach((ch, i) => {
    const day = addDays(start, i);
    if (ch === 'S' || ch === 'R') {
      state.days[day] = { ticks: {}, skips: {}, steps: {}, sunny: ch === 'S', restDay: ch === 'R' };
    }
  });
}
const dayAt = (n) => addDays(MON, n);
const run = (state, n) => levels.currentRun(state, dayAt(n));

test('runs: sunny days in a row count, starting from today when today is sunny', () => {
  const state = setup();
  assert.equal(run(state, 0), 0);
  paint(state, 'SSS');
  assert.equal(run(state, 2), 3, 'today (Wednesday) is sunny and counts');
  assert.equal(run(state, 3), 3, 'Thursday is not sunny yet: it does not break the run');
});

test('runs: the first non-sunny day in a Monday-to-Sunday week is passed over silently', () => {
  const state = setup();
  paint(state, 'SSS.SSS'); // Thursday missed
  assert.equal(run(state, 7), 6, 'six sunny days, one forgiven');
  assert.equal(run(state, 6), 6);
});

test('runs: the second non-sunny day in the same week ends the run', () => {
  const state = setup();
  paint(state, 'S.S.SSS'); // Tuesday and Thursday missed
  assert.equal(run(state, 7), 4, 'Fri, Sat, Sun, then Thursday forgiven, Wednesday, and Tuesday ends it');
  paint(state, 'S.S.SSS SSSSSSS');
  assert.equal(run(state, 14), 11, 'seven more on top');
});

test('runs: one forgiven day in each week, so a Sunday and the Monday after are both passed over', () => {
  const state = setup();
  paint(state, 'SSSSSS. .SS'); // Sunday of week one and Monday of week two missed
  assert.equal(mondayOf(dayAt(6)), MON);
  assert.equal(mondayOf(dayAt(7)), dayAt(7));
  assert.equal(run(state, 10), 8, 'Wed, Tue, (Mon forgiven), (Sun forgiven), then six');
  // A second miss in week two ends it there.
  const other = setup();
  paint(other, 'SSSSSS. ..S');
  assert.equal(run(other, 10), 1);
});

test('runs: a rest day is passed over and does not use up the forgiven day', () => {
  const withRest = setup();
  paint(withRest, 'SR.S');
  assert.equal(run(withRest, 4), 2, 'Thursday, Wednesday forgiven, Tuesday is a rest day, Monday');
  const without = setup();
  paint(without, 'S..S');
  assert.equal(run(without, 4), 1, 'two misses in one week');
  const many = setup();
  paint(many, 'SSRRRRR RRSS'); // a week of illness
  assert.equal(run(many, 11), 4);
});

test('runs: today does not break a run until it is over, and does not use the forgiven day early', () => {
  const state = setup();
  paint(state, 'SS.');
  assert.equal(run(state, 3), 2, 'Thursday, still in progress: Wednesday is the forgiven day');
  // Thursday ends without a sun: on Friday the week has two misses.
  assert.equal(run(state, 4), 0);
  // Had Thursday been sunny, the run would have carried on.
  paint(state, 'SS.S');
  assert.equal(run(state, 4), 3);
});

test('runs: the walk stops at the first day the app has', () => {
  const state = setup({ day: addDays(MON, 3) }); // set up on Thursday
  paint(state, 'SSS', addDays(MON, 3)); // Thu, Fri, Sat
  assert.equal(levels.currentRun(state, addDays(MON, 6)), 3, 'the days before setup are not misses');
});

test('runs: the best run is a mark that never falls, and a run is only shown from 2', () => {
  const state = setup();
  const seen = [];
  const sunny = (n) => {
    const day = dayAt(n);
    ok(rules.tick(state, at(day, '06:55')));
    ok(brush(state, 'brush-am', 'solo', at(day, '07:10')));
    ok(music(state, 'piano', 'solo', at(day, '16:00')));
    const r = ok(music(state, 'violin', 'solo', at(day, '16:15')));
    checkInvariants(state, at(day, '16:30'), seen);
    return r;
  };
  const first = sunny(0);
  assert.ok(!first.events.some((e) => e.type === 'bestRun'), 'a run of 1 is not announced');
  let v = levels.levelView(state, at(dayAt(0), '17:00'));
  assert.deepEqual([v.currentRun, v.showRun, v.bestRun], [1, false, 1]);
  const second = sunny(1);
  assert.deepEqual(second.events.find((e) => e.type === 'bestRun'), { type: 'bestRun', n: 2 });
  sunny(2);
  v = levels.levelView(state, at(dayAt(2), '17:00'));
  assert.deepEqual([v.currentRun, v.showRun, v.bestRun, v.sunnyDays], [3, true, 3, 3]);

  // Thursday missed (forgiven), Friday sunny: the run carries on.
  const fri = sunny(4);
  assert.deepEqual(fri.events.find((e) => e.type === 'bestRun'), { type: 'bestRun', n: 4 });
  // Saturday and Sunday missed: the run is over. Nothing is said and the best run stays.
  const mondayNext = at(dayAt(7), '08:00');
  const r = ok(rules.tick(state, mondayNext));
  assert.deepEqual(r.events, []);
  v = levels.levelView(state, mondayNext);
  assert.deepEqual([v.currentRun, v.showRun, v.bestRun, v.sunnyDays], [0, false, 4, 4]);
  assert.equal(state.records.bestRun, 4);
  assert.equal(rules.delivery(state).count, 0, 'no "streak broken" message');
  const again = sunny(7);
  assert.ok(!again.events.some((e) => e.type === 'bestRun'));
  assert.equal(state.records.bestRun, 4);
  assert.equal(rules.wallet(state).balance > 0, true, 'no coins depend on a run');
});

test('runs: a rest day marked by a grown-up mends a run', () => {
  const state = setup();
  paint(state, 'SS..S'); // Wednesday and Thursday missed (he was ill), Friday sunny
  ok(rules.tick(state, at(dayAt(4), '18:00')));
  assert.equal(levels.currentRun(state, dayAt(4)), 1);
  ok(rules.setRestDay(state, { day: dayAt(2), on: true, now: at(dayAt(4), '20:00') }));
  assert.equal(levels.currentRun(state, dayAt(4)), 3, 'Friday, Thursday forgiven, Wednesday rest, Tuesday, Monday');
  assert.equal(state.records.bestRun, 3, 'and the best run notices');
  ok(rules.setRestDay(state, { day: dayAt(2), on: false, now: at(dayAt(4), '20:01') }));
  assert.equal(levels.currentRun(state, dayAt(4)), 1);
  assert.equal(state.records.bestRun, 3, 'which never falls');
});
