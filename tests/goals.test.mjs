// His goals for the year: paths of small steps a grown-up ticks, what he did himself counted beside them, a goal of his
// own, and his plan for a hard day. Also what happens to them on two devices and in damaged data.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as backup from '../js/backup.js';
import {
  MAX_GOALS, MAX_STEPS, PLANS, goalsView, seedGoals, addGoal, addCountGoal, saveGoal, removeGoal, addStep, saveStep, removeStep, moveStepUp,
  tickStep, untickStep, setPlan, planText, planFor, timesOf, countLichess, countsChange, countedIn, adjustCount,
} from '../js/goals.js';
import { HISTORY_DAYS } from '../js/defaults.js';
import { addDays } from '../js/time.js';
import { sharedOf } from '../js/merge.js';
import { MON, TUE, WED, SUN, at, ok, bad, setup, doTask, checkInvariants } from './kit.test.mjs';
import { family, settle } from './devices.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
const goal = (state, id) => state.goals.list.find((g) => g.id === id);
const seen = (state, id, now = at(TUE)) => goalsView(state, now).goals.find((g) => g.id === id);
const news = (state) => rules.delivery(state).items.map((x) => x.text);
/** A state in use, with the three ready-made goals. */
function started() {
  const state = setup();
  assert.equal(seedGoals(state), true);
  return state;
}
/** A rating in steps of 50, as the chess goal was for a few days: a step stands for the ones before it. -> its id */
function rated(state) {
  const g = ok(addGoal(state, { name: 'Chess rating 1300', icon: '♟️', by: 'parent', now: at(MON) })).goal;
  g.ladder = true;
  for (let n = 850; n <= 1300; n += 50) ok(addStep(state, { goalId: g.id, text: `Reach ${n}` }));
  return g.id;
}
const TENTHS = { puzzles: { to: 1000, told: 0, by: 0 }, games: { to: 200, told: 0, by: 0 } };

test('goals: an app in use gets the three ready-made goals once, and a new family starts with none', () => {
  assert.deepEqual(setup().goals, { year: null, list: [], plan: null, lichess: null });
  const old = clone(setup());
  old.shop.set = 20;
  delete old.goals;
  const { state, notes } = rules.sanitize(old, at(MON, '09:00'));
  assert.deepEqual(notes, []);
  assert.deepEqual([state.shop.set, state.goals.year], [22, 2027]);
  assert.deepEqual(state.goals.list.map((g) => [g.id, g.name, g.taskId, g.ladder, g.steps.length]), [
    ['g-piano', 'Piano Grade 4', 'piano', false, 10], ['g-violin', 'Violin Grade 1', 'violin', false, 10], ['g-chess', 'Chess: puzzles and games', 'chess', false, 0],
  ]);
  const v = goalsView(state, at(MON, '09:00'));
  assert.equal(v.title, 'My 2027 goals');
  assert.deepEqual(v.goals.map((g) => [g.done, g.next.text]), [
    [0, 'Pick my three pieces with my teacher'], [1, 'Play five tunes from my book'], [0, '100 puzzles and 20 games'],
  ]);
  assert.equal(goal(state, 'g-piano').steps[9].text, 'Pass my Grade 4 exam');
  assert.deepEqual(goal(state, 'g-chess').count, TENTHS);
  assert.deepEqual(news(state), [], 'what he could do already is not news');
  checkInvariants(state, at(MON, '09:00'));
  // Every device makes exactly the same, so two of them never disagree about it.
  const other = clone(setup());
  other.shop.set = 20;
  assert.deepEqual(sharedOf(rules.sanitize(other, at(WED, '20:00')).state).goals, sharedOf(state).goals);
  // Taken off by a grown-up, they stay off.
  for (const g of [...state.goals.list]) ok(removeGoal(state, { goalId: g.id }));
  assert.deepEqual(rules.sanitize(clone(state), at(TUE)).state.goals.list, []);
});

test('goals: a grown-up ticks a step, he is told once, and the next step is next', () => {
  const state = started();
  rules.markDelivered(state);
  const first = goal(state, 'g-piano').steps[0];
  const res = ok(tickStep(state, { goalId: 'g-piano', stepId: first.id, now: at(TUE, '18:00') }));
  assert.deepEqual([res.finished, res.ticked, res.next.text], [false, 1, 'First piece: play all the notes']);
  assert.deepEqual([first.doneOn, seen(state, 'g-piano').done, seen(state, 'g-piano').next.text], [TUE, 1, 'First piece: play all the notes']);
  bad(tickStep(state, { goalId: 'g-piano', stepId: first.id, now: at(TUE, '18:01') }), 'already-done');
  const d = rules.delivery(state);
  assert.deepEqual(d.items.map((x) => [x.icon, x.text, x.amount]), [['🎹', 'Piano Grade 4: a step is done. Pick my three pieces with my teacher', 0]]);
  assert.equal(d.coins, 0, 'a step pays no coins');
  ok(rules.markDelivered(state));
  assert.deepEqual(news(state), []);
  assert.deepEqual(rules.history(state).filter((x) => /step/.test(x.text)), [], 'his coin history is about coins');
  assert.deepEqual(rules.wallet(state), rules.wallet(started()));
  bad(tickStep(state, { goalId: 'g-nowhere', stepId: 's1', now: at(TUE) }), 'no-goal');
  bad(tickStep(state, { goalId: 'g-piano', stepId: 's99', now: at(TUE) }), 'no-step');
  checkInvariants(state, at(TUE, '18:05'));
});

test('goals: on a rating ladder one tick stands for the steps before it', () => {
  const state = started();
  const id = rated(state);
  rules.markDelivered(state);
  const steps = goal(state, id).steps;
  const at1000 = steps.find((s) => s.text === 'Reach 1000');
  assert.equal(ok(tickStep(state, { goalId: id, stepId: at1000.id, now: at(TUE) })).ticked, 4);
  assert.deepEqual([seen(state, id).done, seen(state, id).next.text], [4, 'Reach 1050']);
  assert.deepEqual(news(state), ['Chess rating 1300: a step is done. Reach 1000'], 'one piece of news, not four');
  // Ticked too high by a slip of the finger: that step and the ones after it go back, and he is told the one that is true.
  assert.equal(ok(untickStep(state, { goalId: id, stepId: steps.find((s) => s.text === 'Reach 950').id, now: at(TUE, '12:01') })).unticked, 2);
  assert.deepEqual([seen(state, id).done, seen(state, id).next.text], [2, 'Reach 950']);
  assert.deepEqual(news(state), ['Chess rating 1300: a step is done. Reach 900']);
  // Once he has seen it, taking ticks off tells him nothing new.
  ok(rules.markDelivered(state));
  ok(untickStep(state, { goalId: id, stepId: steps.find((s) => s.text === 'Reach 900').id, now: at(TUE, '12:05') }));
  assert.deepEqual([seen(state, id).done, news(state)], [1, []]);
  ok(untickStep(state, { goalId: id, stepId: steps[0].id, now: at(TUE, '12:06') }));
  assert.deepEqual([seen(state, id).done, news(state)], [0, []]);
  // On an ordinary path each step stands for itself.
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's5', now: at(TUE) }));
  assert.deepEqual([seen(state, 'g-piano').done, seen(state, 'g-piano').next.text], [1, 'Pick my three pieces with my teacher']);
});

test('goals: a tick taken back before he saw it is never told', () => {
  const state = started();
  rules.markDelivered(state);
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's1', now: at(TUE, '18:00') }));
  ok(untickStep(state, { goalId: 'g-piano', stepId: 's1' }));
  bad(untickStep(state, { goalId: 'g-piano', stepId: 's1' }), 'not-done');
  assert.deepEqual([news(state), seen(state, 'g-piano').done], [[], 0]);
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's1', now: at(TUE, '18:02') }));
  assert.equal(news(state).length, 1, 'ticked again, it is told once');
  ok(removeStep(state, { goalId: 'g-piano', stepId: 's1' }));
  assert.deepEqual(news(state), [], 'nor a step that is not there any more');
  checkInvariants(state, at(TUE, '18:05'));
});

test('goals: the last step finishes the goal', () => {
  const state = started();
  const id = rated(state);
  rules.markDelivered(state);
  const steps = goal(state, id).steps;
  const res = ok(tickStep(state, { goalId: id, stepId: steps[9].id, now: at(TUE) }));
  assert.deepEqual([res.finished, res.ticked, res.next], [true, 10, null]);
  const g = seen(state, id);
  assert.deepEqual([g.finished, g.done, g.total, g.next], [true, 10, 10, null]);
  assert.deepEqual(news(state), ['Chess rating 1300: every step is done! Reach 1300']);
  // One more step, and there is something to do again.
  ok(addStep(state, { goalId: id, text: 'Reach 1350' }));
  assert.deepEqual([seen(state, id).finished, seen(state, id).next.text, news(state)], [false, 'Reach 1350', []]);
});

test('goals: a grown-up adds, renames, moves and removes steps', () => {
  const state = started();
  const texts = () => seen(state, 'g-piano').steps.map((s) => s.text);
  const added = ok(addStep(state, { goalId: 'g-piano', text: '  B flat major, hands together  ' })).step;
  assert.equal(texts()[10], 'B flat major, hands together');
  for (let i = 0; i < 9; i += 1) ok(moveStepUp(state, { goalId: 'g-piano', stepId: added.id }));
  assert.deepEqual(texts().slice(0, 3), ['Pick my three pieces with my teacher', 'B flat major, hands together', 'First piece: play all the notes']);
  ok(moveStepUp(state, { goalId: 'g-piano', stepId: added.id }));
  bad(moveStepUp(state, { goalId: 'g-piano', stepId: added.id }), 'first');
  assert.deepEqual(goal(state, 'g-piano').steps.map((s) => s.order).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  ok(saveStep(state, { goalId: 'g-piano', stepId: added.id, text: 'B flat major' }));
  assert.equal(texts()[0], 'B flat major');
  for (const text of ['', ' ', 'x', null]) {
    bad(saveStep(state, { goalId: 'g-piano', stepId: added.id, text }), 'bad-step');
    bad(addStep(state, { goalId: 'g-piano', text }), 'bad-step');
  }
  assert.equal(ok(addStep(state, { goalId: 'g-piano', text: 'x'.repeat(200) })).step.text.length, 60);
  ok(removeStep(state, { goalId: 'g-piano', stepId: added.id }));
  assert.equal(texts()[0], 'Pick my three pieces with my teacher');
  while (goal(state, 'g-piano').steps.length < MAX_STEPS) ok(addStep(state, { goalId: 'g-piano', text: 'One more piece' }));
  bad(addStep(state, { goalId: 'g-piano', text: 'One too many' }), 'too-many');
  checkInvariants(state, at(TUE));
  assert.deepEqual(rules.sanitize(clone(state), at(TUE)).notes, []);
});

test('goals: he adds a goal of his own, and a grown-up gives it steps and a task', () => {
  const state = started();
  for (const name of ['', 'x', '   ']) bad(addGoal(state, { name, icon: '🏊', by: 'child', now: at(TUE) }), 'bad-name');
  const mine = ok(addGoal(state, { name: ' Swim 25 metres ', icon: '🏊', by: 'child', taskId: 'piano', now: at(TUE) })).goal;
  assert.deepEqual([mine.name, mine.icon, mine.by, mine.taskId, mine.steps, mine.on], ['Swim 25 metres', '🏊', 'child', null, [], TUE]);
  bad(addGoal(state, { name: 'swim 25 METRES', by: 'child', now: at(TUE) }), 'same-name');
  const v = seen(state, mine.id);
  assert.deepEqual([v.total, v.next, v.finished, v.times], [0, null, false, null], 'no steps yet is not "finished"');
  // A slip of the finger he can take back himself, but only his own, and only while it is empty.
  bad(removeGoal(state, { goalId: 'g-piano', by: 'child' }), 'not-yours');
  const slip = ok(addGoal(state, { name: 'Sxim', by: 'child', now: at(TUE) })).goal;
  assert.equal(slip.icon, '🎯');
  ok(removeGoal(state, { goalId: slip.id, by: 'child' }));
  ok(addStep(state, { goalId: mine.id, text: 'Swim one width' }));
  bad(removeGoal(state, { goalId: mine.id, by: 'child' }), 'not-yours');
  ok(saveGoal(state, { goalId: mine.id, patch: { name: 'Swim 50 metres', icon: '🌊', taskId: 'play' } }));
  bad(saveGoal(state, { goalId: mine.id, patch: { name: 'Piano Grade 4' } }), 'same-name');
  ok(saveGoal(state, { goalId: mine.id, patch: { taskId: 'no-such-task' } }));
  assert.deepEqual([goal(state, mine.id).name, goal(state, mine.id).icon, goal(state, mine.id).taskId], ['Swim 50 metres', '🌊', null]);
  while (state.goals.list.length < MAX_GOALS) ok(addGoal(state, { name: `Goal ${state.goals.list.length}`, by: 'child', now: at(TUE) }));
  bad(addGoal(state, { name: 'One too many', by: 'child', now: at(TUE) }), 'too-many');
  assert.equal(goalsView(state, at(TUE)).canAdd, false);
  checkInvariants(state, at(TUE));
  assert.deepEqual(rules.sanitize(clone(state), at(TUE)).notes, []);
  // The first goal of all sets the year.
  const fresh = setup();
  ok(addGoal(fresh, { name: 'Ride my bike', by: 'parent', taskId: 'play', now: at('2028-03-01') }));
  assert.deepEqual([fresh.goals.year, goalsView(fresh, at('2028-03-01')).title, fresh.goals.list[0].taskId], [2028, 'My 2028 goals', 'play']);
});

test('goals: what he did himself is counted by year and by week', () => {
  const state = setup({ day: '2026-12-28' });
  seedGoals(state);
  assert.deepEqual(seen(state, 'g-piano', at('2026-12-28')).times, { year: 0, week: 0 });
  for (const day of ['2026-12-29', '2026-12-31', '2027-01-01', MON, TUE]) ok(doTask(state, 'piano', day, '16:00'));
  ok(doTask(state, 'violin', TUE, '16:30'));
  assert.deepEqual(timesOf(state, 'piano', 2027, TUE), { year: 3, week: 2 }, 'days of last year are not in this year');
  assert.deepEqual(timesOf(state, 'piano', 2026, TUE), { year: 2, week: 2 });
  assert.deepEqual([seen(state, 'g-piano').times, seen(state, 'g-violin').times, seen(state, 'g-chess').times], [{ year: 3, week: 2 }, { year: 1, week: 1 }, { year: 0, week: 0 }]);
  assert.deepEqual(seen(state, 'g-piano', at(addDays(MON, 7))).times, { year: 3, week: 0 }, 'a new week starts on Monday');
  assert.equal(seen(state, 'g-piano').taskName, 'Play piano');
  // A task that is not there any more is not counted, and nothing breaks.
  goal(state, 'g-violin').taskId = 'gone';
  assert.deepEqual([seen(state, 'g-violin').times, seen(state, 'g-violin').taskName], [null, null]);
});

test('goals: the count is the same after old days are folded away', () => {
  const state = setup({ day: '2026-12-01' });
  seedGoals(state);
  let [n, v] = [0, 0];
  for (let i = 0; i < HISTORY_DAYS + 60; i += 1) {
    const day = addDays('2026-12-01', i);
    ok(rules.tick(state, at(day, '07:00')));
    ok(doTask(state, 'piano', day, '16:00'));
    if (i % 3 === 0) ok(doTask(state, 'violin', day, '16:30'));
    if (day >= '2027-01-01') n += 1;
    if (day >= '2027-01-01' && i % 3 === 0) v += 1;
    rules.markDelivered(state);
  }
  const last = addDays('2026-12-01', HISTORY_DAYS + 59);
  const before = timesOf(state, 'piano', 2027, last);
  const violin = timesOf(state, 'violin', 2027, last);
  // The app folds as it goes (rules.tick): by now the first weeks are totals, and every session is still counted.
  assert.deepEqual([before.year, before.week, violin.year], [n, 3, v]);
  assert.deepEqual(Object.keys(state.archive.ticks), ['2026', '2027']);
  assert.ok(state.archive.ticks[2027].piano > 0 && state.archive.ticks[2026].piano === 31 && Object.keys(state.days).length <= HISTORY_DAYS + 7);
  assert.equal(levels.foldHistory(state), false, 'nothing is left to fold');
  assert.equal(state.archive.ticks[2027].piano + Object.keys(state.days).length, n);
  // The totals survive a save, a backup, and being damaged.
  const saved = rules.sanitize(clone(state), at(last));
  assert.deepEqual([saved.notes, timesOf(saved.state, 'piano', 2027, last)], [[], before]);
  const read = backup.readImport(JSON.stringify({ ...clone(state), app: 'louis-task', exportedAt: at(last).toISOString() }), at(last));
  assert.deepEqual(timesOf(read.state, 'piano', 2027, last), before);
  const odd = clone(state);
  odd.archive.ticks = { 2027: { piano: -4, violin: 'many', chess: 2 }, soon: { piano: 1 }, 2026: 7 };
  const put = rules.sanitize(odd, at(last));
  assert.deepEqual([put.state.archive.ticks, put.notes.length], [{ 2027: { chess: 2 } }, 1]);
  checkInvariants(state, at(last));
});

test('goals: his plan for a hard day is one sentence, his to pick or to write', () => {
  const state = started();
  assert.deepEqual([planText(state), goalsView(state, at(TUE)).plan, planFor(state, 'piano')], [null, null, null]);
  assert.equal(PLANS[0].text, "If I don't feel like it, then I do the mini session.");
  ok(setPlan(state, { id: 'mini' }));
  assert.deepEqual([planText(state), goalsView(state, at(TUE)).planId], [PLANS[0].text, 'mini']);
  for (const args of [{ id: 'nothing' }, {}, { id: 'own', text: 'If' }, { id: 'own' }]) bad(setPlan(state, args), 'bad-plan');
  assert.equal(planText(state), PLANS[0].text, 'a plan that could not be saved leaves the old one');
  ok(setPlan(state, { id: 'own', text: '  If my fingers hurt, then I play the slow piece.  ' }));
  assert.equal(planText(state), 'If my fingers hurt, then I play the slow piece.');
  assert.equal(ok(setPlan(state, { id: 'own', text: 'x'.repeat(300) })) && planText(state).length, 80);
  // It is shown with the tasks that belong to a goal he is still working on, and with no others.
  ok(setPlan(state, { id: 'help' }));
  assert.deepEqual([planFor(state, 'piano'), planFor(state, 'brush-am'), planFor(state, 'nothing')], [PLANS[2].text, null, null]);
  for (const s of goal(state, 'g-piano').steps) s.doneOn = TUE;
  assert.equal(planFor(state, 'piano'), null);
  assert.deepEqual(rules.sanitize(clone(state), at(TUE)).state.goals.plan, { id: 'help' });
});

test('goals: the chess goal counts by itself what he solved and played this year', () => {
  const state = started();
  rules.markDelivered(state);
  const chess = () => seen(state, 'g-chess', at(WED));
  assert.deepEqual(chess().meters.map((m) => [m.id, m.have, m.to, m.next, m.done]), [['puzzles', 0, 1000, 100, false], ['games', 0, 200, 20, false]]);
  assert.deepEqual([chess().named, chess().next.text, chess().finished, chess().total], [false, '100 puzzles and 20 games', false, 0]);
  assert.deepEqual([seen(state, 'g-piano').meters, countedIn(state, 2027)], [null, null]);
  ok(rules.saveSettings(state, { patch: { chess: 'Knight_Rider' }, now: at(MON) }));
  // Lichess tells about the last seven days: those of last year are not in this year's count.
  const days = { '2026-12-30': { games: 3, solved: 50 }, '2027-01-02': { games: 2, solved: 40 }, [MON]: { games: 1, solved: 25 } };
  assert.equal(countsChange(state, ['knight_rider'], days), true);
  assert.deepEqual([ok(countLichess(state, { names: ['knight_rider'], byDay: days, now: at(TUE) })).changed, chess().named], [true, true]);
  assert.deepEqual(chess().meters.map((m) => [m.have, m.next]), [[65, 100], [3, 20]]);
  assert.deepEqual(news(state), [], 'no tenth is passed yet');
  // Asked again: nothing is counted twice, and nothing is saved.
  assert.equal(countsChange(state, ['KNIGHT_RIDER'], days), false);
  const again = ok(countLichess(state, { names: ['knight_rider'], byDay: days, now: at(TUE, '13:00') }));
  assert.deepEqual([again.changed, again.told], [false, 0]);
  // A day's numbers only grow; and of two tenths passed at once he is told the higher one.
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 1, solved: 20 }, [TUE]: { games: 4, solved: 180 } }, now: at(TUE, '18:00') }));
  assert.deepEqual(chess().meters.map((m) => [m.have, m.next]), [[245, 300], [7, 20]]);
  assert.deepEqual([news(state), chess().next.text], [['Chess: puzzles and games: 200 puzzles solved!'], '300 puzzles and 20 games']);
  ok(rules.markDelivered(state));
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [WED]: { games: 13, solved: 0 } }, now: at(WED, '18:00') }));
  assert.deepEqual(news(state), ['Chess: puzzles and games: 20 games played!']);
  assert.deepEqual(rules.history(state).filter((x) => /puzzles|games played/.test(x.text)), [], 'his coin history is about coins');
  assert.deepEqual(rules.wallet(state), rules.wallet(started()), 'counting pays no coins');
  for (const args of [{ names: [], byDay: days }, { names: ['a_b'] }, { names: ['a_b'], byDay: 7 }]) bad(countLichess(state, { ...args, now: at(WED) }), 'bad-count');
  // Another name in Settings: those numbers were somebody else's, so it starts again, and nothing old is told twice.
  ok(rules.saveSettings(state, { patch: { chess: 'other_name' }, now: at(WED) }));
  assert.deepEqual(chess().meters.map((m) => m.have), [0, 0]);
  ok(rules.markDelivered(state));
  ok(countLichess(state, { names: ['other_name'], byDay: { [WED]: { games: 1, solved: 120 } }, now: at(WED, '19:00') }));
  assert.deepEqual([chess().meters.map((m) => m.have), news(state)], [[120, 1], []]);
  checkInvariants(state, at(WED, '19:01'));
  assert.deepEqual(rules.sanitize(clone(state), at(WED)).notes, []);
});

test('goals: both numbers reached finishes the chess goal, and a grown-up can change the numbers', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(state);
  for (const count of [{ puzzles: 40, games: 100 }, { puzzles: 105, games: 100 }, { puzzles: 100 }, { puzzles: 100, games: 5 }, { puzzles: 30000, games: 100 }, { puzzles: '100', games: 100 }, null]) {
    bad(saveGoal(state, { goalId: 'g-chess', patch: { count }, now: at(TUE) }), 'bad-number');
  }
  bad(saveGoal(state, { goalId: 'g-piano', patch: { count: { puzzles: 100, games: 10 } }, now: at(TUE) }), 'no-count');
  ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 100, games: 10 } }, now: at(TUE) }));
  assert.deepEqual([seen(state, 'g-chess').meters.map((m) => [m.to, m.next]), seen(state, 'g-chess').next.text], [[[100, 10], [10, 1]], '10 puzzles and 1 game']);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 10, solved: 99 } }, now: at(TUE) }));
  let g = seen(state, 'g-chess');
  assert.deepEqual([g.meters.map((m) => [m.have, m.next, m.done]), g.next.text, g.finished], [[[99, 100, false], [10, null, true]], '100 puzzles', false]);
  assert.deepEqual(news(state), ['Chess: puzzles and games: 90 puzzles solved!', 'Chess: puzzles and games: 10 games played. That is your whole number!']);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [TUE]: { games: 0, solved: 5 } }, now: at(TUE, '19:00') }));
  g = seen(state, 'g-chess');
  assert.deepEqual([g.finished, g.next, g.meters.map((m) => m.done)], [true, null, [true, true]]);
  assert.equal(news(state).pop(), 'Chess: puzzles and games: 100 puzzles solved. That is your whole number!');
  // A higher number for the year: there is something to do again, and what he was told is not told twice.
  ok(rules.markDelivered(state));
  ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 500, games: 10 } }, now: at(WED) }));
  g = seen(state, 'g-chess');
  assert.deepEqual([g.finished, g.next.text, news(state)], [false, '150 puzzles', []]);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [WED]: { games: 0, solved: 50 } }, now: at(WED, '19:00') }));
  assert.deepEqual(news(state), ['Chess: puzzles and games: 150 puzzles solved!']);
  // It has no steps, so nothing about steps works on it.
  for (const act of [addStep, saveStep, removeStep, moveStepUp, tickStep, untickStep]) bad(act(state, { goalId: 'g-chess', stepId: 's1', text: 'A step', now: at(WED) }), 'counts');
  // His plan for a hard day goes with it too.
  assert.equal(planFor(state, 'chess'), null);
  ok(setPlan(state, { id: 'mini' }));
  assert.equal(planFor(state, 'chess'), PLANS[0].text);
  checkInvariants(state, at(WED, '19:01'));
});

test('goals: a grown-up adds by hand what Lichess cannot know, or takes some away', () => {
  const state = started();
  rules.markDelivered(state);
  const chess = () => seen(state, 'g-chess', at(TUE));
  // With no Lichess name at all, the goal counts what is added by hand.
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 3, now: at(TUE) })).have, 3);
  assert.deepEqual(chess().meters.map((m) => [m.have, m.auto, m.by]), [[0, 0, 0], [3, 0, 3]]);
  for (const by of [0, 1.5, '2', null, undefined, 10000, -10000]) bad(adjustCount(state, { goalId: 'g-chess', what: 'games', by, now: at(TUE) }), 'bad-number');
  bad(adjustCount(state, { goalId: 'g-chess', what: 'coins', by: 1, now: at(TUE) }), 'no-count');
  bad(adjustCount(state, { goalId: 'g-piano', what: 'games', by: 1, now: at(TUE) }), 'no-count');
  bad(adjustCount(state, { goalId: 'g-chess', what: 'games', by: -4, now: at(TUE) }), 'too-few');
  bad(adjustCount(state, { goalId: 'g-chess', what: 'puzzles', by: -1, now: at(TUE) }), 'too-few');
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: -3, now: at(TUE) })).have, 0);
  // With Lichess: both together, and a tenth passed by hand is news like any other.
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 15, solved: 80 } }, now: at(TUE) }));
  assert.deepEqual(news(state), []);
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 6, now: at(TUE, '19:00') })).have, 21);
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'puzzles', by: 25, now: at(TUE, '19:01') })).have, 105);
  assert.deepEqual(chess().meters.map((m) => [m.have, m.auto, m.by, m.next]), [[105, 80, 25, 200], [21, 15, 6, 40]]);
  assert.deepEqual(news(state), ['Chess: puzzles and games: 20 games played!', 'Chess: puzzles and games: 100 puzzles solved!']);
  // Too many were counted: taking some away tells him nothing, and what he was told is not told again later.
  ok(rules.markDelivered(state));
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: -19, now: at(WED) })).have, 2);
  assert.equal(ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 19, now: at(WED) })).have, 21);
  assert.deepEqual([news(state), chess().meters[1].by], [[], 6]);
  assert.deepEqual(rules.wallet(state), rules.wallet(started()), 'no coins in it');
  checkInvariants(state, at(WED));
  assert.deepEqual([rules.sanitize(clone(state), at(WED)).notes, goal(rules.sanitize(clone(state), at(WED)).state, 'g-chess').count.games.by], [[], 6]);
});

test('goals: the chess goal that was a rating becomes the one that counts, once', () => {
  // As the app made it on 1 January 2027: a rating in steps of 50. Two are ticked, and he has not been shown that yet.
  const old = clone(started());
  const chess = old.goals.list.find((g) => g.id === 'g-chess');
  Object.assign(chess, { name: 'Chess rating 1300', ladder: true, steps: [850, 900, 950, 1000, 1050, 1100, 1150, 1200, 1250, 1300].map((n, i) => ({ id: `s${i + 1}`, text: `Reach ${n}`, order: i + 1, doneOn: null })) });
  delete chess.count;
  old.goals.lichess = { for: 'knight_rider', games: 40, puzzles: 310, on: MON };
  old.shop.set = 21;
  ok(tickStep(old, { goalId: 'g-chess', stepId: 's2', now: at(MON, '18:00') }));
  assert.equal(news(old).length, 1);
  const { state, notes } = rules.sanitize(clone(old), at(TUE));
  assert.deepEqual(notes, []);
  const g = goal(state, 'g-chess');
  assert.deepEqual([state.shop.set, g.name, g.ladder, g.steps, g.count, state.goals.lichess], [22, 'Chess: puzzles and games', false, [], TENTHS, null]);
  assert.deepEqual([news(state), state.goals.list.map((x) => x.id)], [[], ['g-piano', 'g-violin', 'g-chess']], 'a rating he was going to be told about is not told');
  assert.deepEqual(sharedOf(rules.sanitize(clone(old), at(WED)).state).goals, sharedOf(state).goals, 'the same on every device');
  checkInvariants(state, at(TUE));
  // One that a grown-up gave other steps stays as it is, and one that was taken off does not come back.
  const edited = clone(old);
  edited.goals.list.find((x) => x.id === 'g-chess').steps[0].text = 'Win a game at the club';
  assert.deepEqual([goal(rules.sanitize(edited, at(TUE)).state, 'g-chess').ladder, goal(rules.sanitize(edited, at(TUE)).state, 'g-chess').count], [true, undefined]);
  const gone = clone(old);
  gone.goals.list = gone.goals.list.filter((x) => x.id !== 'g-chess');
  assert.deepEqual(rules.sanitize(gone, at(TUE)).state.goals.list.map((x) => x.id), ['g-piano', 'g-violin']);
  // An app that never had the goals gets the chess goal that counts straight away.
  const older = clone(setup());
  older.shop.set = 20;
  delete older.goals;
  assert.deepEqual(goal(rules.sanitize(older, at(TUE)).state, 'g-chess').count, TENTHS);
});

test('goals: the chess goal can be taken off and put back, and there is only ever one', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  bad(addCountGoal(state, { now: at(TUE) }), 'there');
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 2, solved: 250 } }, now: at(TUE) }));
  ok(rules.markDelivered(state));
  ok(removeGoal(state, { goalId: 'g-chess' }));
  const back = ok(addCountGoal(state, { now: at(WED) })).goal;
  assert.deepEqual([back.id, back.name, back.taskId, back.count, back.steps], ['g-chess', 'Chess: puzzles and games', 'chess', { puzzles: { to: 1000, told: 200, by: 0 }, games: { to: 200, told: 0, by: 0 } }, []]);
  assert.deepEqual([news(state), seen(state, 'g-chess', at(WED)).meters.map((m) => m.have)], [[], [250, 2]], 'what he did before it came back counts, and is not news');
  // Damaged numbers are put right, and a second goal that counts becomes an ordinary one.
  const odd = clone(state);
  odd.goals.list[2].count = { puzzles: { to: 7, told: 5000, by: 'some' }, games: 'many' };
  odd.goals.list.push({ ...clone(odd.goals.list[2]), id: 'G0050', name: 'Twice' });
  odd.goals.lichess.days = { [MON]: { g: 2, p: 250 }, soon: { g: 1, p: 1 }, [TUE]: { g: -1, p: 'lots' }, [WED]: 7 };
  const put = rules.sanitize(odd, at(WED)).state;
  assert.deepEqual([put.goals.list[2].count, put.goals.list[3].count, put.goals.lichess.days], [TENTHS, undefined, { [MON]: { g: 2, p: 250 } }]);
});

test('goals: a step ticked on the phone is news on the iPad, once', () => {
  const { cloud, devices: [ipad, phone] } = family(started());
  for (const d of [ipad, phone]) rules.markDelivered(d.state);
  ok(tickStep(phone.state, { goalId: 'g-violin', stepId: 's2', now: at(TUE, '19:00') }));
  settle(cloud, [phone, ipad], at(TUE, '19:05'));
  assert.deepEqual([seen(ipad.state, 'g-violin').done, news(ipad.state)], [2, ['Violin Grade 1: a step is done. Play five tunes from my book']]);
  ok(rules.markDelivered(ipad.state));
  settle(cloud, [ipad, phone], at(TUE, '19:10'));
  assert.deepEqual(news(ipad.state), []);
  // Taken back on the phone before the iPad had shown it: the iPad says nothing.
  ok(tickStep(phone.state, { goalId: 'g-violin', stepId: 's3', now: at(WED, '19:00') }));
  ok(untickStep(phone.state, { goalId: 'g-violin', stepId: 's3' }));
  settle(cloud, [phone, ipad], at(WED, '19:05'));
  assert.deepEqual([news(ipad.state), seen(ipad.state, 'g-violin', at(WED)).done], [[], 2]);
  for (const d of [ipad, phone]) checkInvariants(d.state, at(WED, '19:06'), null, { shared: true });
});

test('goals: what is changed on two devices at once all stays', () => {
  const first = started();
  ok(rules.saveSettings(first, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(first);
  const { cloud, devices: [ipad, phone] } = family(first);
  // The phone: a tick, a new step and a new name for a step. The iPad: his own goal, his plan, a new name for the goal.
  // Both ask Lichess at different moments of the same days.
  ok(tickStep(phone.state, { goalId: 'g-piano', stepId: 's1', now: at(TUE, '19:00') }));
  const extra = ok(addStep(phone.state, { goalId: 'g-piano', text: 'Play for Grandma' })).step;
  ok(saveStep(phone.state, { goalId: 'g-violin', stepId: 's4', text: 'Pick my pieces' }));
  ok(countLichess(phone.state, { names: ['knight_rider'], byDay: { [MON]: { games: 2, solved: 30 }, [TUE]: { games: 1, solved: 80 } }, now: at(TUE, '19:00') }));
  const mine = ok(addGoal(ipad.state, { name: 'Learn to juggle', icon: '🤹', by: 'child', now: at(TUE, '17:00') })).goal;
  ok(setPlan(ipad.state, { id: 'best' }));
  ok(saveGoal(ipad.state, { goalId: 'g-piano', patch: { name: 'Piano: Grade 4' } }));
  ok(tickStep(ipad.state, { goalId: 'g-piano', stepId: 's2', now: at(TUE, '17:30') }));
  ok(countLichess(ipad.state, { names: ['knight_rider'], byDay: { [MON]: { games: 3, solved: 20 }, [TUE]: { games: 0, solved: 90 } }, now: at(TUE, '17:00') }));
  settle(cloud, [ipad, phone], at(TUE, '19:30'));
  assert.deepEqual(sharedOf(ipad.state).goals, sharedOf(phone.state).goals);
  for (const d of [ipad, phone]) {
    const piano = seen(d.state, 'g-piano');
    assert.deepEqual([piano.name, piano.done, piano.total, piano.steps[10].id], ['Piano: Grade 4', 2, 11, extra.id]);
    assert.deepEqual([seen(d.state, 'g-violin').steps[3].text, planText(d.state), seen(d.state, mine.id).name], ['Pick my pieces', PLANS[1].text, 'Learn to juggle']);
    assert.deepEqual(d.state.goals.lichess.days, { [MON]: { g: 3, p: 30 }, [TUE]: { g: 1, p: 90 } }, 'for each day the larger number');
    assert.deepEqual([seen(d.state, 'g-chess').meters.map((m) => m.have), goal(d.state, 'g-chess').count.puzzles.told], [[120, 4], 100]);
    assert.deepEqual(news(d.state).filter((x) => /puzzles/.test(x)), ['Chess: puzzles and games: 100 puzzles solved!'], 'both noticed it, and it is told once');
    assert.deepEqual(goal(d.state, 'g-piano').steps.map((s) => s.order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    checkInvariants(d.state, at(TUE, '19:31'), null, { shared: true });
  }
  // A goal taken off on one, while a step of another is ticked on the other.
  ok(removeGoal(phone.state, { goalId: mine.id }));
  ok(tickStep(ipad.state, { goalId: 'g-violin', stepId: 's2', now: at(WED, '10:00') }));
  ok(saveGoal(phone.state, { goalId: 'g-chess', patch: { count: { puzzles: 500, games: 100 } }, now: at(WED, '10:00') }));
  // Games at the club, added by hand on both: they add up, like coins.
  ok(adjustCount(phone.state, { goalId: 'g-chess', what: 'games', by: 6, now: at(WED, '10:01') }));
  ok(adjustCount(ipad.state, { goalId: 'g-chess', what: 'games', by: 4, now: at(WED, '10:02') }));
  ok(adjustCount(ipad.state, { goalId: 'g-chess', what: 'games', by: -1, now: at(WED, '10:03') }));
  settle(cloud, [phone, ipad], at(WED, '10:05'));
  for (const d of [ipad, phone]) {
    assert.deepEqual([d.state.goals.list.map((g) => g.id), seen(d.state, 'g-violin').done], [['g-piano', 'g-violin', 'g-chess'], 2]);
    assert.deepEqual(goal(d.state, 'g-chess').count, { puzzles: { to: 500, told: 100, by: 0 }, games: { to: 100, told: 10, by: 9 } });
  }
  // Two devices that both had the update before they met agree from the start.
  const a = clone(setup());
  a.shop.set = 20;
  const pair = family(rules.sanitize(a, at(MON, '09:00')).state);
  settle(pair.cloud, pair.devices, at(MON, '09:05'));
  assert.equal(pair.devices[0].state.goals.list.length, 3);
});

test('goals: damaged goals are put right, and nothing else is lost', () => {
  const state = started();
  ok(setPlan(state, { id: 'mini' }));
  const odd = clone(state);
  odd.goals.year = 'soon';
  odd.goals.list.push({ id: 'g-piano', name: 'Twice', steps: [] }, { id: 'evil<script>', name: 'No' }, 'a goal', { id: 'G0001', name: '', steps: [] });
  odd.goals.list[0].steps.push({ id: 's1', text: 'Twice' }, { id: 's77', text: '' }, 7, { id: 'S0099', text: 'Kept', order: 'last', doneOn: 'yesterday' });
  Object.assign(odd.goals.list[1], { icon: 7, by: 'the cat', taskId: 'nowhere', ladder: 'yes', on: 'soon' });
  odd.goals.plan = { id: 'fly' };
  odd.goals.lichess = { for: 'x', games: 40, puzzles: 310, on: MON };                    // as it was kept for one day in January 2027
  const { state: put, notes } = rules.sanitize(odd, at(TUE));
  assert.deepEqual(notes, ['A goal or a step that could not be read was left out.', 'The id counter was behind and was moved on.']);
  assert.deepEqual([put.goals.year, put.goals.list.map((g) => g.id), put.goals.plan, put.goals.lichess], [2027, ['g-piano', 'g-violin', 'g-chess'], null, null]);
  assert.deepEqual(put.goals.list[0].steps.map((s) => [s.id, s.order, s.doneOn]).slice(9), [['s10', 10, null], ['S0099', 11, null]]);
  assert.deepEqual([put.goals.list[1].icon, put.goals.list[1].by, put.goals.list[1].taskId, put.goals.list[1].ladder, put.goals.list[1].on], ['🎯', 'parent', null, false, MON]);
  assert.ok(put.meta.seq >= 99, 'the counter is past every id in use');
  for (const goals of ['none', 7, []]) {
    const broken = rules.sanitize({ ...clone(state), goals }, at(TUE));
    assert.deepEqual([broken.state.goals, broken.notes], [{ year: null, list: [], plan: null, lichess: null }, ['The goals were not valid and were cleared.']]);
  }
  // A backup carries them.
  const read = backup.readImport(JSON.stringify({ ...clone(state), app: 'louis-task', exportedAt: at(TUE).toISOString() }), at(TUE));
  assert.deepEqual([read.ok, read.notes, read.state.goals], [true, [], state.goals]);
});

test('goals: a week with them changes no coins and breaks no rule of the app', () => {
  const state = started();
  ok(rules.addCoins(state, { amount: 500, now: at(MON, '08:00') }));
  rules.markDelivered(state);
  const wallet = rules.wallet(state);
  for (const [i, day] of [MON, TUE, WED, SUN].entries()) {
    ok(rules.tick(state, at(day, '07:00')));
    ok(tickStep(state, { goalId: 'g-piano', stepId: `s${i + 1}`, now: at(day, '18:00') }));
    checkInvariants(state, at(day, '18:01'));
  }
  assert.deepEqual(rules.wallet(state), wallet);
  assert.equal(news(state).length, 4);
});
