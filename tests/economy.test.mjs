import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import { addDays } from '../js/time.js';
import { createState } from '../js/defaults.js';
import {
  MON, TUE, WED, THU, FRI, SAT, SUN, at, ok, setup, playFullDay, taskCoins, bonusCoins, checkInvariants,
} from './kit.test.mjs';

const WEEK = [MON, TUE, WED, THU, FRI, SAT, SUN];

test('economy 3.7: with the ten named cards, a day pays at most 140 (155 on puzzle day, 115 at the weekend): 945 a week', () => {
  const state = setup();
  const seen = [];
  const perDay = [];
  for (const day of WEEK) {
    perDay.push(playFullDay(state, day));
    checkInvariants(state, at(day, '18:50'), seen);
  }
  assert.deepEqual(perDay, [140, 140, 155, 140, 140, 115, 115]);
  assert.equal(perDay.reduce((s, n) => s + n, 0), 945);
  // Played like this, every day earns Captain and All done, and the fifth sunny day opens a Sun chest.
  assert.equal(bonusCoins(state, 'captain'), 70);
  assert.equal(bonusCoins(state, 'allDone'), 70);
  assert.equal(bonusCoins(state, 'sunChest'), 30);
  assert.equal(rules.wallet(state).balance, 945 + 70 + 70 + 30);
  assert.equal(rules.wallet(state).lifetime, 1115);
});

test('economy 3.7: scheduled bonuses are at most about 180 a week (Captain 70, All done 70, Sun chests about 42)', () => {
  const state = setup();
  // Five weeks of perfect days: 35 sunny days, so 7 chests.
  for (let i = 0; i < 35; i += 1) playFullDay(state, addDays(MON, i));
  assert.equal(bonusCoins(state, 'captain'), 35 * 10);
  assert.equal(bonusCoins(state, 'allDone'), 35 * 10);
  assert.equal(bonusCoins(state, 'sunChest'), 7 * 30);
  const perWeek = (bonusCoins(state, 'captain') + bonusCoins(state, 'allDone') + bonusCoins(state, 'sunChest')) / 5;
  assert.equal(perWeek, 182);
  // Tasks stay the main source: bonuses are about a sixth of what a perfect week earns.
  const tasks = WEEK.reduce((s, d) => s + taskCoins(state, d), 0);
  assert.equal(tasks, 945);
  assert.ok(perWeek / (tasks + perWeek) < 0.17);
});

test('economy 3.7: Gentle start pays at most 80 on a school day and 40 at the weekend', () => {
  const state = setup({ gentle: true });
  const perDay = WEEK.map((day) => playFullDay(state, day));
  assert.deepEqual(perDay, [80, 80, 80, 80, 80, 40, 40]);
  checkInvariants(state, at(SUN, '19:00'), []);
});

test('economy 3.7: all 16 tasks on pay at most 1,340 a week from tasks', () => {
  // A perfect week with everything on. "In bed on time" for a night is answered the next morning.
  const state = setup({ all: true });
  for (let i = 0; i < 8; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '06:40')));
    const strip = rules.lastNight(state, at(day, '06:42'));
    assert.ok(strip.cards.every((c) => c.taskId === 'bed'), 'only bedtime is left for the morning');
    for (const c of strip.cards) {
      ok(rules.completeTask(state, { taskId: c.taskId, day: c.day, how: 'solo', now: at(day, '06:43') }));
    }
    if (i < 7) playFullDay(state, day);
  }
  const perDay = WEEK.map((day) => taskCoins(state, day));
  // Mon, Tue, Thu: the named 140 + ready 10 + outside 15 + help 10 + bag 10 + read 10 + bed 10 = 205.
  // Wed: 155 + 65. Fri: no bag and no bedtime card (no school tomorrow). Sat: 115 + 35. Sun: 115 + 55.
  assert.deepEqual(perDay, [205, 205, 220, 205, 185, 150, 170]);
  assert.equal(perDay.reduce((s, n) => s + n, 0), 1340);
  checkInvariants(state, at(addDays(SUN, 1), '07:00'), []);
});

test('economy 3.9: the typical day is 100 for the named list and 60 for Gentle start', () => {
  const named = setup();
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((wd) => shop.dailyMax(named, wd)), [95, 120, 120, 135, 120, 120, 95]);
  // M = (4 x 120 + 135 + 2 x 95) / 7 = 115; T = 0.7 x 115 + 15 = 95.5, which rounds to 100.
  assert.equal(shop.typicalDay(named, at(MON, '09:00')), 100);
  const gentle = setup({ gentle: true });
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((wd) => shop.dailyMax(gentle, wd)), [40, 80, 80, 80, 80, 80, 40]);
  // M = 480 / 7 = 68.6; T = 0.7 x 68.6 + 15 = 63, which rounds to 60.
  assert.equal(shop.typicalDay(gentle, at(MON, '09:00')), 60);
  // What a new family starts with: eating without hands on top, and more for chess and playing. M = 175, T = 137.5.
  assert.equal(shop.typicalDay(createState(at(MON)), at(MON)), 140);
  assert.equal(shop.typicalDay(setup({ fresh: true }), at(MON, '09:00')), 140);
  assert.equal(shop.typicalDay(setup({ fresh: true, before: true }), at(MON, '09:00')), 110, 'before chess paid 50');
});

test('economy 3.9: the typical day follows the task list during the first 14 days', () => {
  const state = setup({ gentle: true });
  assert.equal(shop.typicalDay(state, at(MON, '09:00')), 60);
  ok(rules.setTaskActive(state, { taskId: 'piano', active: true, now: at(MON, '09:01') }));
  ok(rules.setTaskActive(state, { taskId: 'violin', active: true, now: at(MON, '09:01') }));
  // M = (5 x 110 + 2 x 70) / 7 = 98.6; T = 84, which rounds to 80.
  assert.equal(shop.typicalDay(state, at(MON, '09:02')), 80);
  assert.equal(shop.typicalDay(state, at(addDays(MON, 13), '09:00')), 80, 'still the formula on day 14');
  // One-off tasks are not part of a typical day.
  ok(rules.saveTask(state, { task: { name: 'School project', coins: 30, repeat: { type: 'once', date: WED } }, now: at(MON, '09:03') }));
  assert.equal(shop.typicalDay(state, at(MON, '09:04')), 80);
});

test('economy 3.9: after 14 days the typical day is his real 14-day daily average', () => {
  const state = setup();
  // Two weeks in which he earns 60 coins a day from six fun and morning ticks.
  for (let i = 0; i < 14; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    ok(rules.completeTask(state, { taskId: 'chess', now: at(day, '10:00') }));
    ok(rules.completeTask(state, { taskId: 'play', now: at(day, '10:05') }));
    ok(rules.grownupBonus(state, { amount: 20, reason: 'truth', now: at(day, '10:10') }));
    ok(rules.grownupBonus(state, { amount: 20, reason: 'started', now: at(day, '10:11') }));
  }
  const day15 = addDays(MON, 14);
  ok(rules.tick(state, at(day15, '07:00')));
  assert.equal(shop.typicalDay(state, at(day15, '08:00')), 60);
  // Spending does not change it, and today (still in progress) is not counted.
  ok(shop.buy(state, { rewardId: 'r-film', now: at(day15, '08:01') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(day15, '08:02') }));
  assert.equal(shop.typicalDay(state, at(day15, '08:03')), 60);
});

test('economy 3.9: days when the app was not used are left out, and a fortnight away keeps the formula', () => {
  // He uses the app on 8 of the 14 days and earns 60 on each of them: a typical day is 60, not 34.
  const state = setup();
  for (let i = 0; i < 14; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    if (i % 2 === 0 || i === 13) {
      ok(rules.completeTask(state, { taskId: 'chess', now: at(day, '10:00') }));
      ok(rules.completeTask(state, { taskId: 'play', now: at(day, '10:05') }));
      ok(rules.grownupBonus(state, { amount: 20, reason: 'truth', now: at(day, '10:10') }));
      ok(rules.grownupBonus(state, { amount: 20, reason: 'started', now: at(day, '10:11') }));
    }
  }
  const day15 = addDays(MON, 14);
  ok(rules.tick(state, at(day15, '07:00')));
  assert.equal(shop.typicalDay(state, at(day15, '08:00')), 60);

  // A used day with nothing earned (only a "not today") counts as a day, and pulls the average down.
  const low = setup();
  for (let i = 0; i < 14; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(low, at(day, '07:00')));
    if (i < 7) ok(rules.completeTask(low, { taskId: 'chess', now: at(day, '10:00') }));
    else ok(rules.skipTask(low, { taskId: 'piano', reason: 'tired', now: at(day, '16:00') }));
  }
  ok(rules.tick(low, at(day15, '07:00')));
  assert.equal(shop.typicalDay(low, at(day15, '08:00')), 10, '70 coins over 14 used days is 5 a day: never shown as less than 10');

  // Two weeks away: there are not enough used days to say what is typical, so the formula stays.
  const away = setup();
  ok(rules.tick(away, at(addDays(MON, 20), '07:00')));
  assert.equal(shop.typicalDay(away, at(addDays(MON, 20), '07:00')), 100);
  assert.deepEqual(shop.economyWarnings(away, at(addDays(MON, 20), '07:00')), [], 'and the shop raises no false alarm');
});

test('economy 3.9: the estimate beside every price', () => {
  const e = shop.estimate(1200, 100);
  assert.deepEqual([e.daysAll, e.daysThird, e.weeksThird], [12, 36, 5]);
  assert.equal(e.text, 'At about 100 coins a day: about 12 days if he saves everything, about 5 weeks if he saves a third.');
  assert.equal(e.short, 'about 12 days');
  assert.equal(shop.estimate(30, 100).text, 'At about 100 coins a day: about 1 day if he saves everything, about 1 day if he saves a third.');
  assert.equal(shop.estimate(150, 100).text, 'At about 100 coins a day: about 2 days if he saves everything, about 5 days if he saves a third.');
  assert.deepEqual([shop.estimate(800, 100).daysAll, shop.estimate(800, 100).weeksThird], [8, 3]);
  assert.deepEqual([shop.estimate(1600, 100).daysAll, shop.estimate(1600, 100).weeksThird], [16, 7]);
  assert.deepEqual([shop.estimate(720, 60).daysAll, shop.estimate(720, 60).weeksThird], [12, 5]);
  assert.equal(shop.estimate(500, 0).daysAll, 50, 'a typical day is never taken as less than 10');
  assert.equal(shop.estimate(0, 100).daysAll, 1);
});

test('economy 3.9: the default prices sit inside the suggested bands for a typical day of 100', () => {
  const state = setup();
  const t = shop.typicalDay(state, at(MON, '09:00'));
  const v = shop.shopView(state, at(MON, '09:00'));
  const prices = (id) => v.shelves.find((s) => s.id === id).items.map((i) => i.price);
  assert.ok(prices('today').every((p) => p >= 30 && p <= t), 'Today shelf: small treats within a day');
  assert.ok(prices('today').includes(30), 'a 30-coin reward is always on the shelf');
  assert.ok(prices('week').every((p) => p >= 1.5 * t && p <= 3 * t), 'This week: 1.5 to 3 typical days');
  assert.ok(prices('big').every((p) => p >= 8 * t && p <= 16 * t), 'Big goal: 8 to 16 typical days');
});

test('economy: finishing setup prices the starter shop for the list that was chosen', () => {
  const named = setup({ fresh: true });
  const gentle = setup({ fresh: true, gentle: true });
  const price = (state, id) => state.shop.rewards.find((r) => r.id === id).price;
  assert.deepEqual(['r-screen', 'r-film', 'r-outing', 'hat-crown'].map((id) => price(named, id)), [70, 560, 2520, 30]);
  assert.deepEqual(['r-screen', 'r-film', 'r-outing', 'hat-crown'].map((id) => price(gentle, id)), [50, 360, 1620, 30]);
  assert.deepEqual(shop.economyWarnings(named, at(MON, '09:00')), []);
  assert.deepEqual(shop.economyWarnings(gentle, at(MON, '09:00')), [], 'the scaled shop needs no warning');
  // A price the grown-up set during setup is left alone, and rewards can be left off.
  const now = at(MON, '08:00');
  const custom = createState(now);
  ok(shop.saveReward(custom, { reward: { id: 'r-film', price: 300 } }));
  ok(rules.finishSetup(custom, { childName: 'Sam', gentle: true, rewardsOff: ['r-screen', 'r-friend'], now }));
  assert.equal(price(custom, 'r-film'), 300);
  assert.equal(price(custom, 'r-outing'), 1620);
  assert.equal(custom.shop.rewards.find((r) => r.id === 'r-screen').active, false);
  assert.equal(custom.shop.rewards.find((r) => r.id === 'r-friend').active, false);
});

test('economy: the two warnings of the small economy check', () => {
  const state = setup();
  const now = at(MON, '09:00');
  assert.deepEqual(shop.economyWarnings(state, now), [], 'the defaults raise no warning');

  // 1. No real reward costs a typical day or less.
  for (const id of ['r-music', 'r-story', 'r-game', 'r-show']) ok(shop.setRewardActive(state, { rewardId: id, active: false }));
  let w = shop.economyWarnings(state, now);
  assert.deepEqual(w.map((x) => x.id), ['no-small-reward']);
  assert.match(w[0].text, /100 coins or less/);
  ok(shop.saveReward(state, { reward: { name: 'Pick the pudding', shelf: 'today', price: 100 } }));
  assert.deepEqual(shop.economyWarnings(state, now), [], 'exactly a typical day is small enough');
  // Hats do not count as real rewards.
  ok(shop.saveReward(state, { reward: { id: state.shop.rewards[state.shop.rewards.length - 1].id, price: 105 } }));
  assert.deepEqual(shop.economyWarnings(state, now).map((x) => x.id), ['no-small-reward']);
  ok(shop.setRewardActive(state, { rewardId: 'r-music', active: true }));

  // 2. A Big goal that would take more than 40 weeks when saving a third.
  //    At 100 a day a third is 33.3 a day, so 40 weeks is 9,333 coins.
  ok(shop.saveReward(state, { reward: { id: 'r-set', price: 9330 } }));
  assert.deepEqual(shop.economyWarnings(state, now), []);
  ok(shop.saveReward(state, { reward: { id: 'r-set', price: 9335 } }));
  w = shop.economyWarnings(state, now);
  assert.deepEqual(w.map((x) => [x.id, x.rewardId]), [['slow-goal', 'r-set']]);
  assert.match(w[0].text, /New chess set or building set/);
  assert.match(w[0].text, /40 weeks/);
  // Only Big goals are checked for this, and only rewards that are on the shelf.
  ok(shop.saveReward(state, { reward: { id: 'r-friend', price: 20000 } }));
  assert.equal(shop.economyWarnings(state, now).length, 1);
  ok(shop.setRewardActive(state, { rewardId: 'r-set', active: false }));
  assert.deepEqual(shop.economyWarnings(state, now), []);
});

test('economy: a typical named-list week lands near 100 coins a day', () => {
  // A good but not perfect week: about two thirds of the cards, mostly by himself.
  const state = setup();
  const plan = {
    [MON]: ['brush-am', 'maths', 'english', 'piano', 'chess', 'brush-pm'],
    [TUE]: ['brush-am', 'maths', 'violin', 'play', 'brush-pm'],
    [WED]: ['brush-am', 'english', 'piano', 'violin', 'puzzles', 'chess'],
    [THU]: ['brush-am', 'maths', 'english', 'piano', 'brush-pm'],
    [FRI]: ['maths', 'piano', 'violin', 'chess', 'play', 'brush-pm'],
    [SAT]: ['brush-am', 'piano', 'puzzles', 'chess', 'play', 'brush-pm'],
    [SUN]: ['brush-am', 'violin', 'puzzles', 'play', 'brush-pm'],
  };
  const times = { 'brush-am': '07:10', maths: '16:00', english: '16:10', piano: '16:20', violin: '16:35', puzzles: '16:50', chess: '15:00', play: '15:10', 'brush-pm': '18:30' };
  for (const day of WEEK) {
    ok(rules.tick(state, at(day, '06:50')));
    for (const id of plan[day]) {
      const task = state.tasks.find((t) => t.id === id);
      const how = task.kind === 'must' ? 'solo' : undefined;
      if (task.timer.type !== 'none') ok(rules.startTimer(state, { taskId: id, now: at(day, times[id]) }));
      const done = new Date(at(day, times[id]).getTime() + 10 * 60000 + 1000);
      ok(rules.completeTask(state, { taskId: id, how, now: task.timer.type === 'none' ? at(day, times[id]) : done }));
    }
    ok(rules.approveAll(state, { now: at(day, '18:45') }));
  }
  const total = rules.wallet(state).lifetime;
  assert.ok(total >= 550 && total <= 800, `a typical week earned ${total}`);
  assert.ok(Math.abs(total / 7 - 100) <= 25, 'about 100 coins on a typical day');
});

test('economy: the setup wizard can preview the starter shop for either list without changing anything', () => {
  const now = at(MON, '08:00');
  const state = createState(now);
  const before = JSON.stringify(state);
  const named = rules.setupPreview(state, { gentle: false, now });
  const gentle = rules.setupPreview(state, { gentle: true, now });
  assert.equal(JSON.stringify(state), before, 'a preview changes nothing');
  assert.equal(named.typical, 140);
  assert.equal(gentle.typical, 90);
  assert.equal(named.tasksOn.length, 11);
  assert.deepEqual([...gentle.tasksOn].sort(), ['brush-am', 'brush-pm', 'chess', 'english', 'maths', 'play']);
  const price = (p, id) => p.rewards.find((r) => r.id === id).price;
  assert.deepEqual(['r-screen', 'r-outing', 'hat-crown'].map((id) => price(named, id)), [70, 2520, 30]);
  assert.deepEqual(['r-screen', 'r-outing', 'hat-crown'].map((id) => price(gentle, id)), [50, 1620, 30]);
  assert.match(gentle.rewards.find((r) => r.id === 'r-outing').estimate.text, /^At about 90 coins a day: about 18 days/);
  // The preview is what finishSetup then does.
  ok(rules.finishSetup(state, { childName: 'Sam', gentle: true, now }));
  assert.deepEqual(state.shop.rewards.map((r) => r.price), gentle.rewards.map((r) => r.price));
  assert.equal(rules.setupPreview(createState(now), { tasksOn: ['brush-am'], now }).tasksOn.length, 1);
});
