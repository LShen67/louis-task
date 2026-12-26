import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as insight from '../js/insight.js';
import * as shop from '../js/shop.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, THU, FRI, SAT, SUN, at, plus, ok, bad, setup, brush, music, focusSession, doTask, bonusCoins,
  checkInvariants,
} from './kit.test.mjs';

const bonuses = (state, sub) => state.ledger.filter((e) => e.type === 'bonus' && e.sub === sub);
// The coin and sun events of a result, in order. Level events (floor, egg, grow, medal, bestRun) have their own tests.
const LEVEL = new Set(['floor', 'egg', 'grow', 'medal', 'bestRun']);
const types = (r) => r.events.filter((e) => !LEVEL.has(e.type)).map((e) => (e.type === 'bonus' ? `bonus:${e.sub}` : e.type));

test('bonuses: star slots fill one for each must-do, and the third makes the day sunny', () => {
  const state = setup();
  let v = rules.dayView(state, MON, at(MON, '07:00'));
  assert.equal(v.stars.threshold, 3);
  assert.equal(v.stars.possible, 7, 'six must-dos and the focus timer');
  assert.equal(v.stars.filled, 0);
  assert.equal(v.sunny, false);
  assert.deepEqual(v.stars.slots.map((s) => s.filled), [false, false, false]);

  const one = ok(brush(state, 'brush-am', 'reminded', at(MON, '07:10')));
  assert.deepEqual(types(one), ['earn']);
  const two = ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  assert.deepEqual(types(two), ['earn']);
  v = rules.dayView(state, MON, at(MON, '16:20'));
  assert.deepEqual(v.stars.slots.map((s) => s.how), ['reminded', 'solo', null]);
  assert.equal(v.stars.toGo, 1);
  assert.equal(v.sunny, false);

  const three = ok(music(state, 'violin', 'solo', at(MON, '16:30')));
  assert.deepEqual(types(three), ['earn', 'sunny']);
  assert.deepEqual(three.events[1], { type: 'sunny', day: MON, total: 1 });
  v = rules.dayView(state, MON, at(MON, '16:45'));
  assert.equal(v.sunny, true);
  assert.equal(state.days[MON].sunny, true);
  assert.deepEqual(v.stars.slots.map((s) => s.how), ['reminded', 'solo', 'solo']);
  assert.equal(v.week.days[0].sunny, true);
  assert.equal(v.week.caption, '1 sunny day this week');

  // A fourth must-do does not make a second sun.
  const four = ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '17:00') }));
  assert.deepEqual(types(four), ['pending']);
  assert.equal(rules.dayView(state, MON, at(MON, '17:01')).stars.more, 1);
  assert.equal(levels.sunnyTotal(state), 1);
});

test('bonuses: fun tasks give no star; the first focus session gives one, later ones do not', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '10:00') }));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '10:10') }));
  assert.equal(rules.dayView(state, MON, at(MON, '10:11')).stars.filled, 0);
  const a = focusSession(state, at(MON, '12:30'));
  ok(a.result);
  assert.equal(rules.dayView(state, MON, a.end).stars.filled, 1);
  assert.equal(rules.dayView(state, MON, a.end).stars.slots[0].how, 'focus');
  const b = focusSession(state, plus(a.end, 60));
  ok(b.result);
  assert.equal(rules.dayView(state, MON, b.end).stars.filled, 1, 'sessions after the first add no star');
  ok(brush(state, 'brush-am', 'solo', plus(b.end, 60)));
  const third = ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  assert.ok(third.events.some((e) => e.type === 'sunny'));
});

test('bonuses: Captain pays +10 on the third "by myself" star, once a day, with its key and cause', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'reminded', at(MON, '16:00')));
  const second = ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  assert.deepEqual(types(second), ['earn', 'sunny'], 'two solo stars and a tick: sunny, but no Captain yet');
  let v = rules.dayView(state, MON, at(MON, '16:30'));
  assert.deepEqual(v.captain, { paid: false, solo: 2, need: 3, toGo: 1, hat: false });

  const third = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:40') }));
  assert.deepEqual(types(third), ['pending', 'bonus:captain']);
  const cap = bonuses(state, 'captain');
  assert.equal(cap.length, 1);
  assert.equal(cap[0].amount, 10);
  assert.equal(cap[0].key, `captain:${MON}`);
  assert.equal(cap[0].cause, third.tickId);
  assert.equal(cap[0].day, MON);
  assert.equal(cap[0].by, 'app');
  v = rules.dayView(state, MON, at(MON, '16:41'));
  assert.equal(v.captain.paid, true);
  assert.equal(v.captain.hat, true);
  assert.equal(v.companion.hat, 'captain', 'his monster wears the captain hat for the rest of the day');

  // More solo stars the same day pay nothing more.
  const fourth = ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(MON, '16:50') }));
  assert.deepEqual(types(fourth), ['pending']);
  const fifth = ok(brush(state, 'brush-pm', 'solo', at(MON, '18:30')));
  assert.ok(!fifth.events.some((e) => e.sub === 'captain'));
  assert.equal(bonuses(state, 'captain').length, 1);

  // A new day, a new Captain; yesterday's hat is gone.
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.dayView(state, TUE, at(TUE, '07:00')).companion.hat, null);
  ok(brush(state, 'brush-am', 'solo', at(TUE, '07:10')));
  ok(music(state, 'piano', 'solo', at(TUE, '16:00')));
  ok(music(state, 'violin', 'solo', at(TUE, '16:15')));
  assert.deepEqual(bonuses(state, 'captain').map((e) => e.key), [`captain:${MON}`, `captain:${TUE}`]);
  checkInvariants(state, at(TUE, '16:30'), []);
});

test('bonuses: All done pays +10 once when the day is sunny and every must-do is ticked', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '16:00') }));
  ok(rules.completeTask(state, { taskId: 'english', how: 'reminded', now: at(MON, '16:10') }));
  ok(music(state, 'piano', 'reminded', at(MON, '16:20')));
  ok(music(state, 'violin', 'reminded', at(MON, '16:35'), 5));
  let v = rules.dayView(state, MON, at(MON, '18:00'));
  assert.deepEqual([v.allDone.paid, v.allDone.complete, v.allDone.nothingLeft], [false, false, false]);
  assert.deepEqual(v.left.cards.map((c) => c.taskId), ['brush-pm']);
  assert.equal(bonuses(state, 'allDone').length, 0);

  const last = ok(brush(state, 'brush-pm', 'reminded', at(MON, '18:30')));
  assert.deepEqual(types(last), ['earn', 'bonus:allDone']);
  const all = bonuses(state, 'allDone');
  assert.equal(all.length, 1);
  assert.equal(all[0].amount, 10);
  assert.equal(all[0].key, `allDone:${MON}`);
  assert.equal(all[0].cause, last.tickId);
  v = rules.dayView(state, MON, at(MON, '18:33'));
  assert.deepEqual([v.allDone.paid, v.allDone.complete, v.allDone.nothingLeft], [true, true, true]);
  assert.equal(v.left.count, 0);
  assert.equal(bonuses(state, 'captain').length, 0, 'no solo stars, no Captain');

  // Fun tasks and focus sessions are never required, and doing them afterwards pays no second bonus.
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '18:40') }));
  assert.equal(bonuses(state, 'allDone').length, 1);
  checkInvariants(state, at(MON, '18:41'), []);
});

test('bonuses: a folded-away "too tired" card blocks All done until it is unfolded and done', () => {
  const state = setup({ gentle: true });
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.skipTask(state, { taskId: 'english', reason: 'tired', now: at(MON, '16:10') }));
  const pm = ok(brush(state, 'brush-pm', 'solo', at(MON, '18:30')));
  assert.ok(pm.events.some((e) => e.type === 'sunny'));
  assert.equal(bonuses(state, 'allDone').length, 0);
  const v = rules.dayView(state, MON, at(MON, '18:33'));
  assert.equal(v.allDone.nothingLeft, true, 'nothing is left to tick, so the hammock shows');
  assert.equal(v.allDone.complete, false);
  ok(rules.unskipTask(state, { taskId: 'english', now: at(MON, '18:35') }));
  const eng = ok(rules.completeTask(state, { taskId: 'english', how: 'reminded', now: at(MON, '18:36') }));
  assert.ok(eng.events.some((e) => e.sub === 'allDone'));
  assert.equal(bonusCoins(state, 'allDone', MON), 10);
});

test('bonuses: homework marked "Nothing set today" does not block All done and does not count towards the stars', () => {
  const state = setup({ gentle: true });
  // Gentle start on a school day: two brushes and two homeworks.
  assert.equal(rules.dayView(state, MON, at(MON, '07:00')).stars.threshold, 3);
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.skipTask(state, { taskId: 'maths', reason: 'none-set', now: at(MON, '16:00') }));
  let v = rules.dayView(state, MON, at(MON, '16:01'));
  assert.equal(v.stars.filled, 1, 'a folded card fills no star');
  assert.equal(v.stars.threshold, 3);
  const skip = ok(rules.skipTask(state, { taskId: 'english', reason: 'none-set', now: at(MON, '16:02') }));
  assert.deepEqual(skip.events, []);
  v = rules.dayView(state, MON, at(MON, '16:03'));
  assert.equal(v.stars.possible, 2, 'only the two brushes can be done today');
  assert.equal(v.stars.threshold, 2);
  const pm = ok(brush(state, 'brush-pm', 'solo', at(MON, '18:30')));
  assert.deepEqual(types(pm), ['earn', 'sunny', 'bonus:captain', 'bonus:allDone']);
  assert.equal(state.days[MON].sunny, true);
});

test('bonuses: marking the last homework "Nothing set today" can itself complete the day', () => {
  const state = setup({ gentle: true });
  ok(brush(state, 'brush-am', 'reminded', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '16:00') }));
  ok(brush(state, 'brush-pm', 'reminded', at(MON, '18:00')));
  assert.equal(state.days[MON].sunny, true);
  assert.equal(bonuses(state, 'allDone').length, 0, 'English is still open');
  const r = ok(rules.skipTask(state, { taskId: 'english', reason: 'none-set', now: at(MON, '18:10') }));
  assert.deepEqual(types(r), ['bonus:allDone']);
  assert.equal(bonuses(state, 'allDone')[0].cause, null);
  // Unfolding it again takes nothing back, and folding it once more pays nothing more.
  ok(rules.unskipTask(state, { taskId: 'english', now: at(MON, '18:11') }));
  ok(rules.skipTask(state, { taskId: 'english', reason: 'none-set', now: at(MON, '18:12') }));
  assert.equal(bonuses(state, 'allDone').length, 1);
  assert.equal(state.days[MON].sunny, true);
});

test('bonuses: the sunny threshold drops when fewer star tasks are scheduled', () => {
  // Gentle start at the weekend: only the two brushes.
  const gentle = setup({ gentle: true, day: SAT });
  let v = rules.dayView(gentle, SAT, at(SAT, '08:00'));
  assert.equal(v.stars.possible, 2);
  assert.equal(v.stars.threshold, 2);
  assert.equal(v.stars.slots.length, 2);
  assert.equal(v.captain.need, 2);
  ok(brush(gentle, 'brush-am', 'solo', at(SAT, '08:10')));
  assert.equal(gentle.days[SAT].sunny, false);
  const pm = ok(brush(gentle, 'brush-pm', 'solo', at(SAT, '18:00')));
  assert.deepEqual(types(pm), ['earn', 'sunny', 'bonus:captain', 'bonus:allDone']);

  // One must-do only: one tick makes the day.
  const one = setup({ tasksOn: ['brush-am', 'chess'] });
  v = rules.dayView(one, MON, at(MON, '07:00'));
  assert.deepEqual([v.stars.possible, v.stars.threshold, v.captain.need], [1, 1, 1]);
  const r = ok(brush(one, 'brush-am', 'solo', at(MON, '07:10')));
  assert.deepEqual(types(r), ['earn', 'sunny', 'bonus:captain', 'bonus:allDone']);

  // One must-do, ticked with a reminder: sunny and all done, but no Captain.
  const reminded = setup({ tasksOn: ['brush-am'] });
  assert.deepEqual(types(ok(brush(reminded, 'brush-am', 'reminded', at(MON, '07:10')))), ['earn', 'sunny', 'bonus:allDone']);

  // No star task at all: the day is never sunny and nothing breaks.
  const none = setup({ tasksOn: ['chess', 'play'] });
  v = rules.dayView(none, MON, at(MON, '07:00'));
  assert.deepEqual([v.stars.possible, v.stars.threshold, v.stars.slots.length], [0, 0, 0]);
  assert.deepEqual(types(ok(rules.completeTask(none, { taskId: 'chess', now: at(MON, '10:00') }))), ['earn']);
  assert.equal(rules.dayView(none, MON, at(MON, '10:01')).sunny, false);
  assert.equal(rules.dayView(none, MON, at(MON, '10:01')).allDone.nothingLeft, false);

  // Only the focus timer: its first session is the one star.
  const focusOnly = setup({ tasksOn: ['focus'] });
  assert.equal(rules.dayView(focusOnly, MON, at(MON, '07:00')).stars.threshold, 1);
  const f = focusSession(focusOnly, at(MON, '10:00'));
  assert.deepEqual(types(ok(f.result)), ['earn', 'sunny']);
});

test('bonuses: the grown-up can set the sunny threshold from 2 to 5', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { sunnyThreshold: 2 }, now: at(MON, '06:50') }));
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  const two = ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  assert.ok(two.events.some((e) => e.type === 'sunny'));

  const hard = setup();
  ok(rules.saveSettings(hard, { patch: { sunnyThreshold: 5 }, now: at(MON, '06:50') }));
  assert.equal(rules.dayView(hard, MON, at(MON, '07:00')).stars.slots.length, 5);
  ok(brush(hard, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(hard, 'piano', 'solo', at(MON, '16:00')));
  ok(music(hard, 'violin', 'solo', at(MON, '16:15')));
  ok(rules.completeTask(hard, { taskId: 'maths', how: 'solo', now: at(MON, '16:30') }));
  assert.equal(hard.days[MON].sunny, false);
  const five = ok(rules.completeTask(hard, { taskId: 'english', how: 'solo', now: at(MON, '16:40') }));
  assert.ok(five.events.some((e) => e.type === 'sunny'));
  bad(rules.saveSettings(hard, { patch: { sunnyThreshold: 1 }, now: at(MON, '17:00') }), 'bad-setting');
  bad(rules.saveSettings(hard, { patch: { sunnyThreshold: 6 }, now: at(MON, '17:00') }), 'bad-setting');
});

function sunnyDay(state, day) {
  ok(rules.tick(state, at(day, '06:55')));
  ok(brush(state, 'brush-am', 'reminded', at(day, '07:10')));
  ok(music(state, 'piano', 'reminded', at(day, '16:00')));
  return ok(music(state, 'violin', 'reminded', at(day, '16:15')));
}

test('bonuses: the Sun chest pays +30 on every 5th sunny day, with key sunChest:<total>, once per total', () => {
  const state = setup();
  const days = [MON, TUE, WED, THU];
  for (const day of days) {
    const r = sunnyDay(state, day);
    assert.ok(r.events.some((e) => e.type === 'sunny'));
    assert.ok(!r.events.some((e) => e.sub === 'sunChest'));
  }
  assert.equal(bonuses(state, 'sunChest').length, 0);
  const fifth = sunnyDay(state, FRI);
  assert.deepEqual(types(fifth), ['earn', 'sunny', 'bonus:sunChest']);
  const chest = bonuses(state, 'sunChest');
  assert.equal(chest.length, 1);
  assert.equal(chest[0].amount, 30);
  assert.equal(chest[0].key, 'sunChest:5');
  assert.equal(chest[0].cause, fifth.tickId);
  assert.equal(chest[0].day, FRI);

  // More ticks on the fifth day pay no second chest.
  ok(brush(state, 'brush-pm', 'reminded', at(FRI, '18:30')));
  assert.equal(bonuses(state, 'sunChest').length, 1);

  // Days 6 to 9: nothing. Day 10: the next chest.
  for (let i = 5; i < 9; i += 1) sunnyDay(state, addDays(MON, i));
  assert.equal(bonuses(state, 'sunChest').length, 1);
  const tenth = sunnyDay(state, addDays(MON, 9));
  assert.ok(tenth.events.some((e) => e.sub === 'sunChest'));
  assert.deepEqual(bonuses(state, 'sunChest').map((e) => e.key), ['sunChest:5', 'sunChest:10']);
  assert.ok(tenth.events.some((e) => e.type === 'medal' && e.n === 10), 'and the first medal');
  assert.equal(levels.sunnyTotal(state), 10);
  checkInvariants(state, at(addDays(MON, 9), '17:00'), []);
});

test('bonuses: sunny days are a running total: gaps and weekends neither reset nor block the chest', () => {
  const state = setup();
  // Sunny on Mon, Wed, Sat of week one; then nothing for ten days; then two more.
  sunnyDay(state, MON);
  sunnyDay(state, WED);
  sunnyDay(state, SAT);
  ok(rules.tick(state, at(addDays(MON, 16), '07:00')));
  sunnyDay(state, addDays(MON, 17));
  assert.equal(bonuses(state, 'sunChest').length, 0);
  const fifth = sunnyDay(state, addDays(MON, 19));
  assert.ok(fifth.events.some((e) => e.sub === 'sunChest'));
  assert.equal(bonuses(state, 'sunChest')[0].key, 'sunChest:5');
});

test('bonuses: a bonus for yesterday that completes this morning is paid this morning, for yesterday', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.completeTask(state, { taskId: 'english', how: 'reminded', now: at(MON, '16:10') }));
  ok(music(state, 'piano', 'reminded', at(MON, '16:20')));
  ok(music(state, 'violin', 'reminded', at(MON, '16:35')));
  assert.equal(bonuses(state, 'captain').length, 0);
  assert.equal(bonuses(state, 'allDone').length, 0);
  // Tuesday morning, the Last night strip: bedtime brushing, by himself. That is Monday's third solo star and last card.
  ok(rules.tick(state, at(TUE, '07:00')));
  const now = at(TUE, '07:05');
  const r = ok(rules.completeTask(state, { taskId: 'brush-pm', day: MON, how: 'solo', now }));
  assert.deepEqual(types(r), ['earn', 'bonus:captain', 'bonus:allDone']);
  const cap = bonuses(state, 'captain')[0];
  assert.equal(cap.key, `captain:${MON}`);
  assert.equal(cap.day, MON);
  assert.equal(cap.at, now.toISOString());
  assert.equal(bonuses(state, 'allDone')[0].key, `allDone:${MON}`);
  assert.equal(rules.dayView(state, TUE, now).captain.paid, false, "yesterday's Captain is not today's");
});

test('bonuses: a surprise from a grown-up is 10, 20 or 30 with a reason', () => {
  const state = setup();
  const now = at(MON, '17:00');
  bad(rules.grownupBonus(state, { amount: 5, reason: 'started', now }), 'bad-amount');
  bad(rules.grownupBonus(state, { amount: 40, reason: 'started', now }), 'bad-amount');
  bad(rules.grownupBonus(state, { amount: 15, reason: 'started', now }), 'bad-amount');
  bad(rules.grownupBonus(state, { amount: 20, reason: '', now }), 'need-reason');
  bad(rules.grownupBonus(state, { amount: 20, reason: '   ', now }), 'need-reason');
  bad(rules.grownupBonus(state, { amount: 20, now }), 'need-reason');
  assert.equal(state.ledger.length, 0);

  const r = ok(rules.grownupBonus(state, { amount: 20, reason: 'started', now }));
  assert.deepEqual(r.events[0], { type: 'bonus', sub: 'grownup', amount: 20, reason: 'Started without being asked', day: MON, ledgerId: state.ledger[0].id, key: null });
  assert.equal(state.ledger[0].by, 'parent');
  ok(rules.grownupBonus(state, { amount: 10, reason: 'helped', now }));
  assert.equal(state.ledger[1].reason, 'Helped Alex', "the playmate's name comes from the settings");
  ok(rules.grownupBonus(state, { amount: 30, reason: `  Carried the shopping in ${'x'.repeat(80)}`, now }));
  assert.equal(Array.from(state.ledger[2].reason).length, 60, 'typed reasons are cut at 60 characters');
  assert.deepEqual(rules.wallet(state), { balance: 60, pending: 0, lifetime: 60 });
  assert.equal(rules.grownupBonusWeek(state, now), 60);
  assert.match(rules.history(state, {})[2].text, /Surprise from a grown-up: Started without being asked/);
});

test('coins a grown-up adds: any amount, straight into the wallet, and not counted as earned', () => {
  const state = setup();
  const now = at(MON, '17:00');
  for (const amount of [0, -50, 5, 12, 10005, 1e9, 20.5, NaN, undefined, 'lots']) bad(rules.addCoins(state, { amount, now }), 'bad-gift');
  assert.equal(state.ledger.length, 0);

  const r = ok(rules.addCoins(state, { amount: 2000, reason: '  Coins from the old jar  ', now }));
  assert.equal(r.amount, 2000);
  ok(rules.addCoins(state, { amount: 10, now }));
  assert.deepEqual(rules.wallet(state), { balance: 2010, pending: 0, lifetime: 0 });
  assert.equal(state.monsters.eggs, 0, 'they bring no eggs');
  assert.equal(rules.grownupBonusWeek(state, now), 0, 'and they are not a surprise bonus');
  assert.equal(insight.weekSummary(state, MON, now).earned, 0);
  assert.deepEqual(rules.history(state, {}).map((x) => x.text), ['Coins from a grown-up', 'Coins from a grown-up: Coins from the old jar']);

  const d = rules.delivery(state);
  assert.deepEqual([d.count, d.coins], [2, 2010], 'he is shown them the next time he opens the app');
  rules.markDelivered(state);
  assert.equal(rules.delivery(state).count, 0);
  checkInvariants(state, now);
});

test('coins a grown-up adds can be taken back, never more than he has left', () => {
  const now = at(MON, '17:00');
  const state = setup();
  assert.equal(rules.lastAdded(state, now), null);
  // He has not seen them: nothing is left in his history.
  const first = ok(rules.addCoins(state, { amount: 500, now }));
  assert.equal(rules.lastAdded(state, now).amount, 500);
  assert.equal(ok(rules.takeBackAdded(state, { ledgerId: first.ledgerId, now })).amount, 500);
  assert.equal(rules.wallet(state).balance, 0);
  assert.equal(rules.history(state, {}).length, 0);
  assert.equal(rules.delivery(state).count, 0);
  bad(rules.takeBackAdded(state, { ledgerId: first.ledgerId, now }), 'already-corrected');
  assert.equal(rules.lastAdded(state, now), null);

  // He has seen them and spent some: only what is left comes back, and he is told.
  const next = ok(rules.addCoins(state, { amount: 100, now }));
  rules.markDelivered(state);
  const reward = state.shop.rewards.find((x) => x.active && x.price <= 60);
  ok(shop.buy(state, { rewardId: reward.id, now }));
  const left = rules.wallet(state).balance;
  assert.ok(left > 0 && left < 100);
  assert.equal(ok(rules.takeBackAdded(state, { ledgerId: next.ledgerId, now })).amount, left);
  assert.equal(rules.wallet(state).balance, 0);
  assert.match(rules.delivery(state).items[0].text, /Added by mistake/);
  checkInvariants(state, now);

  // After a week it is too late, and only added coins can be taken back this way.
  const old = ok(rules.addCoins(state, { amount: 50, now }));
  const later = at(addDays(MON, 8), '17:00');
  assert.equal(rules.lastAdded(state, later), null);
  bad(rules.takeBackAdded(state, { ledgerId: old.ledgerId, now: later }), 'too-old');
  bad(rules.takeBackAdded(state, { ledgerId: 'L999', now }), 'no-entry');
  ok(rules.grownupBonus(state, { amount: 10, reason: 'started', now }));
  bad(rules.takeBackAdded(state, { ledgerId: state.ledger[state.ledger.length - 1].id, now }), 'no-entry');
});

test('bonuses: the "Brushing looked good" chip is offered once a week', () => {
  const state = setup();
  let chips = rules.bonusReasons(state, at(MON, '17:00'));
  assert.deepEqual(chips.map((c) => c.id), ['started', 'kept-going', 'helped', 'truth', 'brushing']);
  assert.equal(chips.find((c) => c.id === 'helped').text, 'Helped Alex');
  assert.ok(chips.every((c) => c.offered));
  ok(rules.grownupBonus(state, { amount: 10, reason: 'brushing', now: at(WED, '19:30') }));
  chips = rules.bonusReasons(state, at(SUN, '10:00'));
  assert.equal(chips.find((c) => c.id === 'brushing').offered, false);
  assert.equal(chips.find((c) => c.id === 'started').offered, true);
  chips = rules.bonusReasons(state, at(addDays(MON, 7), '10:00'));
  assert.equal(chips.find((c) => c.id === 'brushing').offered, true, 'back on Monday');
});

test('bonuses: nothing but tasks and the listed bonuses ever adds coins on an ordinary day', () => {
  const state = setup();
  let total = 0;
  for (const [id, time] of [['brush-am', '07:10'], ['piano', '16:00'], ['violin', '16:20'], ['brush-pm', '18:30']]) {
    total += ok(doTask(state, id, MON, time, 'solo')).events.filter((e) => e.type === 'earn').reduce((s, e) => s + e.amount, 0);
  }
  assert.equal(total, 50);
  assert.equal(bonusCoins(state, 'captain', MON), 10);
  assert.equal(bonusCoins(state, 'allDone', MON), 0, 'homework was not done');
  assert.equal(rules.wallet(state).balance, 60);
});
