// His goals for the year: paths of small steps a grown-up ticks, what he did himself counted beside them, a goal of his
// own, and his plan for a hard day. Also what happens to them on two devices and in damaged data.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as backup from '../js/backup.js';
import {
  MAX_GOALS, MAX_STEPS, PLANS, goalsView, seedGoals, addGoal, addCountGoal, saveGoal, removeGoal, addStep, saveStep, removeStep, moveStepUp,
  tickStep, untickStep, setPlan, planText, planFor, timesOf, countLichess, countsChange, countedIn, adjustCount, stepOf, daysIn, pickPace, noteStep, claimStep, unclaimStep, monthView, monthNote, pickWeekly, talkView, talked, monthNumbers, setMonth, weekCheers, cheered, typePuzzles, recentGames, removeGame,
} from '../js/goals.js';
import { HISTORY_DAYS } from '../js/defaults.js';
import { addDays } from '../js/time.js';
import { sharedOf, mergeInto } from '../js/merge.js';
import { dayByDay } from '../js/insight.js';
import { MON, TUE, WED, THU, SUN, at, ok, bad, setup, doTask, checkInvariants } from './kit.test.mjs';
import { family, settle } from './devices.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
const goal = (state, id) => state.goals.list.find((g) => g.id === id);
const seen = (state, id, now = at(TUE)) => goalsView(state, now).goals.find((g) => g.id === id);
const news = (state) => rules.delivery(state).items.map((x) => x.text);
/** A state in use, with the three ready-made goals. */
/** The ready-made goals, with the card "Go swimming" on, as an app in use gets them. */
function started() {
  const state = setup();
  assert.equal(seedGoals(state), true);
  ok(rules.setTaskActive(state, { taskId: 'swim', active: true, now: at(MON, '06:50') }));
  return state;
}
/** A rating in steps of 50, as the chess goal was for a few days: a step stands for the ones before it. -> its id */
function rated(state) {
  const g = ok(addGoal(state, { name: 'Chess rating 1300', icon: '♟️', by: 'parent', now: at(MON) })).goal;
  g.ladder = true;
  for (let n = 850; n <= 1300; n += 50) ok(addStep(state, { goalId: g.id, text: `Reach ${n}` }));
  return g.id;
}
/** What the chess goal starts with: about 25 puzzles and 1 game a day, as round numbers for the year. */
const TENTHS = { puzzles: { to: 9000, told: 0, by: 0 }, games: { to: 350, told: 0, by: 0 } };
/** Smaller numbers for the year, so that the round numbers on the way come sooner: every 100 puzzles and every 20 games. */
const thousand = (state) => ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 1000, games: 200 } }, now: at(MON) }));

test('goals: an app in use gets the ready-made goals once, and a new family starts with none', () => {
  assert.deepEqual(setup().goals, { year: null, list: [], plan: null, lichess: null, month: null });
  const old = clone(setup());
  old.shop.set = 20;
  delete old.goals;
  old.tasks = old.tasks.filter((t) => t.id !== 'swim');           // that card came later, with the swimming goal
  const { state, notes } = rules.sanitize(old, at(MON, '09:00'));
  assert.deepEqual(notes, []);
  assert.equal(state.tasks.find((t) => t.id === 'swim').active, true, 'the card that swimming counts is on');
  assert.deepEqual([state.shop.set, state.goals.year], [30, 2027]);
  assert.deepEqual(state.goals.list.map((g) => [g.id, g.name, g.taskId, g.ladder, g.steps.length]), [
    ['g-piano', 'Piano Grade 4', 'piano', false, 10], ['g-violin', 'Violin Grade 1', 'violin', false, 10], ['g-chess', 'Chess: puzzles and games', 'chess', false, 0],
    ['g-swim', 'Swimming: twice a week', 'swim', false, 0],
  ]);
  const v = goalsView(state, at(MON, '09:00'));
  assert.equal(v.title, 'My 2027 goals');
  assert.deepEqual(v.goals.map((g) => [g.done, g.next.text]), [
    [0, 'Pick my three pieces with my teacher'], [1, 'Play five tunes from my book'], [0, '175 puzzles and 7 games this week'], [0, '2 times this week'],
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

test('goals: the numbers of the chess goal come from a pace a day, and are round', () => {
  const state = started();
  const chess = seen(state, 'g-chess');
  assert.deepEqual(chess.meters.map((m) => [m.id, m.to, m.pace, m.step, m.next]), [['puzzles', 9000, { n: 25, per: 'day' }, 500, 500], ['games', 350, { n: 1, per: 'day' }, 25, 25]]);
  assert.deepEqual(chess.meters.map((m) => m.picks), [[{ n: 25, per: 'day', to: 9000 }, { n: 30, per: 'day', to: 11000 }, { n: 35, per: 'day', to: 13000 }], [{ n: 1, per: 'day', to: 350 }]]);
  assert.deepEqual(chess.meters.map((m) => m.choice), [true, false], 'how many puzzles a day is his to pick');
  assert.deepEqual([daysIn(2027), daysIn(2028), daysIn(2100)], [365, 366, 365]);
  // The round numbers on the way are about a tenth apart, whatever the number for the year is.
  assert.deepEqual([10, 50, 100, 150, 200, 350, 500, 1000, 9000, 11000, 20000].map(stepOf), [1, 5, 10, 10, 20, 25, 50, 100, 500, 1000, 2000]);
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(state);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 2, solved: 480 } }, now: at(TUE) }));
  assert.deepEqual(news(state), []);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [TUE]: { games: 24, solved: 530 } }, now: at(WED) }));
  assert.deepEqual(news(state), ['Chess: puzzles and games: 1,000 puzzles solved!', 'Chess: puzzles and games: 25 games played!']);
  assert.deepEqual(seen(state, 'g-chess', at(WED)).next, { id: null, text: 'This week: done!', done: true }, '1,010 puzzles and 26 games in one week are more than 175 and 7');
  assert.deepEqual(seen(state, 'g-chess', at(WED)).meters.map((m) => m.next), [1500, 50], 'the round numbers of the year go on in the bars');
  // Another pace: 30 a day is 11,000, told every 1,000. A number that is not round is fine too, and ends on itself.
  ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 11000, games: 365 } }, now: at(WED) }));
  const more = seen(state, 'g-chess', at(WED)).meters;
  assert.deepEqual(more.map((m) => [m.to, m.pace.n, m.step, m.next]), [[11000, 30, 1000, 2000], [365, 1, 25, 50]]);
  ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 330, now: at(WED, '19:00') }));
  assert.deepEqual([seen(state, 'g-chess', at(WED)).meters[1].next, news(state).pop()], [365, 'Chess: puzzles and games: 350 games played!']);
  ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 9, now: at(WED, '19:01') }));
  assert.deepEqual([seen(state, 'g-chess', at(WED)).meters[1].done, news(state).pop()], [true, 'Chess: puzzles and games: 365 games played. That is your whole number!']);
  // A pace of less than one every other day is not put into words.
  ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 11000, games: 100 } }, now: at(WED) }));
  assert.equal(seen(state, 'g-chess', at(WED)).meters[1].pace, null);
  checkInvariants(state, at(WED, '19:02'));
});

test('goals: he picks his own puzzles a day: 25, 30 or 35', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(state);
  assert.equal(ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 35, now: at(MON) })).to, 13000);
  assert.deepEqual(seen(state, 'g-chess').meters.map((m) => [m.to, m.pace.n, m.step, m.next]), [[13000, 35, 1000, 1000], [350, 1, 25, 25]]);
  assert.equal(ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 30, now: at(MON) })).to, 11000);
  // Only what is offered, only where there is a choice: not the games, not swimming, not a goal with steps.
  for (const pace of [20, 40, '30', 0, null, 27.5]) bad(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace, now: at(MON) }), 'bad-number');
  bad(pickPace(state, { goalId: 'g-chess', what: 'games', pace: 1, now: at(MON) }), 'no-choice');
  bad(pickPace(state, { goalId: 'g-swim', what: 'times', pace: 2, now: at(MON) }), 'no-choice');
  bad(pickPace(state, { goalId: 'g-piano', what: 'puzzles', pace: 30, now: at(MON) }), 'no-choice');
  bad(pickPace(state, { goalId: 'nope', what: 'puzzles', pace: 30, now: at(MON) }), 'no-goal');
  assert.equal(goal(state, 'g-chess').count.puzzles.to, 11000);
  // What he solved stays, and so does what he was told: with a smaller number the next round number is nearer.
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 0, solved: 700 } }, now: at(TUE) }));
  assert.deepEqual(news(state), [], '700 of 11,000: the first round number is 1,000');
  ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 25, now: at(TUE, '17:00') }));
  assert.deepEqual([news(state), seen(state, 'g-chess', at(TUE)).meters[0].have, seen(state, 'g-chess', at(TUE)).meters[0].next], [['Chess: puzzles and games: 500 puzzles solved!'], 700, 1000]);
  ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 35, now: at(TUE, '17:01') }));
  assert.equal(news(state).length, 1, 'picking again tells nothing twice');
  // A number a grown-up typed shows no pick as taken, and he can still pick one.
  ok(saveGoal(state, { goalId: 'g-chess', patch: { count: { puzzles: 5000, games: 350 } }, now: at(TUE) }));
  assert.equal(seen(state, 'g-chess', at(TUE)).meters[0].picks.some((p) => p.to === 5000), false);
  ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 30, now: at(TUE, '17:05') }));
  // On two devices: his pick on the iPad reaches the phone, and a grown-up's games number on the phone stays.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(pickPace(ipad.state, { goalId: 'g-chess', what: 'puzzles', pace: 35, now: at(WED, '09:00') }));
  ok(saveGoal(phone.state, { goalId: 'g-chess', patch: { count: { puzzles: 11000, games: 200 } }, now: at(WED, '09:01') }));
  settle(cloud, [ipad, phone], at(WED, '09:05'));
  for (const d of [ipad, phone]) assert.deepEqual(seen(d.state, 'g-chess', at(WED)).meters.map((m) => m.to), [13000, 200]);
  checkInvariants(ipad.state, at(WED, '09:06'));
});

test('goals: the numbers the app first set are brought along once, and a grown-up\'s own number is kept', () => {
  const at22 = (count) => {
    const old = clone(started());
    old.shop.set = 22;
    old.goals.list.find((g) => g.id === 'g-chess').count = count;
    const { state, notes } = rules.sanitize(old, at(TUE));
    assert.deepEqual([notes, state.shop.set], [[], 30]);
    return goal(state, 'g-chess').count;
  };
  assert.deepEqual(at22({ puzzles: { to: 1000, told: 100, by: 0 }, games: { to: 200, told: 20, by: 3 } }), { puzzles: { to: 9000, told: 100, by: 0 }, games: { to: 350, told: 20, by: 3 } }, 'what he has done and been told stays');
  assert.deepEqual(at22({ puzzles: { to: 500, told: 0, by: 0 }, games: { to: 200, told: 0, by: 0 } }), { puzzles: { to: 500, told: 0, by: 0 }, games: { to: 350, told: 0, by: 0 } });
  assert.deepEqual(at22({ puzzles: { to: 1000, told: 0, by: 0 }, games: { to: 60, told: 0, by: 0 } }), { puzzles: { to: 9000, told: 0, by: 0 }, games: { to: 60, told: 0, by: 0 } });
  // Once that is done, a grown-up who wants 1,000 can have 1,000.
  const state = started();
  thousand(state);
  assert.deepEqual(goal(rules.sanitize(clone(state), at(TUE)).state, 'g-chess').count.puzzles.to, 1000);
});

test('goals: the chess goal counts by itself what he solved and played this year', () => {
  const state = started();
  thousand(state);
  rules.markDelivered(state);
  const chess = () => seen(state, 'g-chess', at(WED));
  assert.deepEqual(chess().meters.map((m) => [m.id, m.have, m.to, m.next, m.done]), [['puzzles', 0, 1000, 100, false], ['games', 0, 200, 20, false]]);
  assert.deepEqual([chess().named, chess().next.text, chess().finished, chess().total], [false, '21 puzzles and 7 games this week', false, 0]);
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
  assert.deepEqual([news(state), chess().next.text], [['Chess: puzzles and games: 200 puzzles solved!'], '2 more games this week']);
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
  for (const count of [{ puzzles: 40, games: 100 }, { puzzles: 100.5, games: 100 }, { puzzles: 100 }, { puzzles: 100, games: 5 }, { puzzles: 30000, games: 100 }, { puzzles: '100', games: 100 }, null]) {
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
  assert.deepEqual([g.finished, g.next.text, g.meters[0].next, news(state)], [false, 'This week: done!', 150, []]);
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
  thousand(state);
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

test('goals: the chess goal has a number for the week, from his pace a day', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(state);
  const chess = (day = TUE) => seen(state, 'g-chess', at(day, '18:00'));
  assert.deepEqual(chess().meters.map((m) => [m.week, m.lately]), [[{ have: 0, to: 175 }, 0], [{ have: 0, to: 7 }, 0]], '25 a day and 1 a day, times seven');
  assert.equal(chess().next.text, '175 puzzles and 7 games this week');
  // What Lichess tells for the days of this week counts, and last week does not.
  ok(countLichess(state, { names: ['knight_rider'], byDay: { '2027-01-03': { games: 4, solved: 90 }, [MON]: { games: 1, solved: 60 }, [TUE]: { games: 0, solved: 60 } }, now: at(TUE) }));
  assert.deepEqual(chess().meters.map((m) => [m.have, m.week, m.lately]), [[210, { have: 120, to: 175 }, 30], [5, { have: 1, to: 7 }, 1]]);
  assert.equal(chess().next.text, '55 more puzzles and 6 more games this week');
  // A game at the club, added by hand, counts for this week too.
  ok(adjustCount(state, { goalId: 'g-chess', what: 'games', by: 6, now: at(TUE, '19:00') }));
  assert.deepEqual([chess().meters[1].week, chess().next.text], [{ have: 7, to: 7 }, '55 more puzzles this week']);
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [WED]: { games: 0, solved: 55 } }, now: at(WED) }));
  assert.deepEqual([chess(WED).next, chess(WED).finished], [{ id: null, text: 'This week: done!', done: true }, false]);
  assert.deepEqual([chess(addDays(MON, 7)).next.text, chess(addDays(MON, 7)).meters[0].have], ['175 puzzles and 7 games this week', 265], 'a new week, and nothing about the last one');
  // His own pick changes the week with it: 35 a day is 245 a week.
  ok(pickPace(state, { goalId: 'g-chess', what: 'puzzles', pace: 35, now: at(WED) }));
  assert.deepEqual(chess(WED).meters[0].week, { have: 175, to: 245 });
  assert.equal(chess(WED).next.text, '70 more puzzles this week');
  checkInvariants(state, at(WED, '20:00'));
});

test('goals: a grown-up adds a few words to a step that is done, and he reads them with the news', () => {
  const state = started();
  rules.markDelivered(state);
  const first = goal(state, 'g-piano').steps[0];
  bad(noteStep(state, { goalId: 'g-piano', stepId: first.id, text: 'You worked hard.' }), 'not-done');
  ok(tickStep(state, { goalId: 'g-piano', stepId: first.id, now: at(TUE) }));
  assert.equal(ok(noteStep(state, { goalId: 'g-piano', stepId: first.id, text: '  You worked hard on the slow part.  ' })).note, 'You worked hard on the slow part.');
  assert.deepEqual(news(state), ['Piano Grade 4: a step is done. Pick my three pieces with my teacher. You worked hard on the slow part.']);
  assert.deepEqual(seen(state, 'g-piano').steps.slice(0, 2).map((x) => x.note), ['You worked hard on the slow part.', null]);
  // Words that are too long are cut, and empty words take them away. A tick that is taken off takes its words along.
  assert.equal(ok(noteStep(state, { goalId: 'g-piano', stepId: first.id, text: 'x'.repeat(200) })).note.length, 80);
  assert.equal(ok(noteStep(state, { goalId: 'g-piano', stepId: first.id, text: '   ' })).note, '');
  assert.equal('note' in goal(state, 'g-piano').steps[0], false);
  ok(noteStep(state, { goalId: 'g-piano', stepId: first.id, text: 'You kept going.' }));
  const again = rules.sanitize(clone(state), at(TUE));
  assert.deepEqual([again.notes, goal(again.state, 'g-piano').steps[0].note], [[], 'You kept going.']);
  ok(untickStep(state, { goalId: 'g-piano', stepId: first.id, now: at(TUE) }));
  assert.equal(goal(state, 'g-piano').steps[0].note, undefined);
  bad(noteStep(state, { goalId: 'g-piano', stepId: 'nope', text: 'x' }), 'no-step');
  // Written on the phone, read on his iPad.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(tickStep(phone.state, { goalId: 'g-violin', stepId: 's2', now: at(WED) }));
  ok(noteStep(phone.state, { goalId: 'g-violin', stepId: 's2', text: 'You practised a lot for this.' }));
  settle(cloud, [ipad, phone], at(WED, '09:00'));
  assert.equal(seen(ipad.state, 'g-violin', at(WED)).steps[1].note, 'You practised a lot for this.');
});

test('goals: he says that his next step is done, and a grown-up says yes or not yet', () => {
  const state = started();
  rules.markDelivered(state);
  const piano = () => seen(state, 'g-piano', at(TUE));
  assert.deepEqual([piano().asked, piano().steps[0].asked], [null, false]);
  bad(claimStep(state, { goalId: 'g-piano', stepId: 's2', now: at(TUE) }), 'not-next');
  bad(claimStep(state, { goalId: 'g-chess', stepId: 's1', now: at(TUE) }), 'counts');
  ok(claimStep(state, { goalId: 'g-piano', stepId: 's1', now: at(TUE) }));
  bad(claimStep(state, { goalId: 'g-piano', stepId: 's1', now: at(TUE) }), 'asked');
  assert.deepEqual([piano().asked, piano().steps[0].asked, piano().done, news(state)], [{ id: 's1', text: 'Pick my three pieces with my teacher' }, true, 0, []], 'nothing is ticked, and nothing is news');
  assert.deepEqual(rules.sanitize(clone(state), at(TUE)).notes, []);
  // Not yet: it is his next step again, and he can say so again later.
  ok(unclaimStep(state, { goalId: 'g-piano', stepId: 's1' }));
  bad(unclaimStep(state, { goalId: 'g-piano', stepId: 's1' }), 'not-asked');
  assert.deepEqual([piano().asked, news(state)], [null, []]);
  ok(claimStep(state, { goalId: 'g-piano', stepId: 's1', now: at(WED) }));
  // Yes: the step is ticked as always, and the question is gone.
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's1', now: at(WED) }));
  assert.deepEqual([piano().asked, piano().done, 'askedOn' in goal(state, 'g-piano').steps[0], news(state).length], [null, 1, false, 1]);
  // Said on the iPad, seen on the phone.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(claimStep(ipad.state, { goalId: 'g-piano', stepId: 's2', now: at(WED, '16:00') }));
  settle(cloud, [ipad, phone], at(WED, '16:05'));
  assert.deepEqual(seen(phone.state, 'g-piano', at(WED)).asked, { id: 's2', text: 'First piece: play all the notes' });
  ok(tickStep(phone.state, { goalId: 'g-piano', stepId: 's2', now: at(WED, '18:00') }));
  settle(cloud, [ipad, phone], at(WED, '18:05'));
  assert.deepEqual([seen(ipad.state, 'g-piano', at(WED)).asked, seen(ipad.state, 'g-piano', at(WED)).done], [null, 2]);
});

test('goals: once a month he is told what he did in the month before, and only what there was', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  ok(rules.tick(state, at(MON, '07:00')));
  rules.markDelivered(state);
  assert.deepEqual([state.goals.month, news(state), monthView(state, at(MON))], ['2026-12', [], null], 'the month his goals arrived in is not looked back at');
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 1, solved: 60 }, [TUE]: { games: 0, solved: 50 } }, now: at(TUE) }));
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at(TUE, '17:00') }));
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's1', now: at(TUE) }));
  rules.markDelivered(state);
  ok(rules.tick(state, at('2027-01-31', '07:00')));
  assert.deepEqual([news(state), monthView(state, at('2027-01-31'))], [[], null], 'January is not over yet');
  ok(rules.tick(state, at('2027-02-01', '07:00')));
  // Two steps: the piano one, and the first tune on the violin that the ready-made goal starts with.
  const text = 'In January: 110 puzzles solved, 1 game played, Go swimming once and 2 steps done.';
  assert.deepEqual([news(state), state.goals.month, monthView(state, at('2027-02-01'))], [[text], '2027-01', { key: '2027-01', name: 'January', text }]);
  ok(rules.tick(state, at('2027-02-02', '07:00')));
  assert.equal(news(state).length, 1, 'once');
  assert.equal(rules.history(state, {}).some((line) => /In January/.test(line.text)), false, 'it is no line in his coin history');
  assert.deepEqual(rules.sanitize(clone(state), at('2027-02-02')).notes, []);
  // A month with nothing for his goals is not spoken of.
  rules.markDelivered(state);
  ok(rules.tick(state, at('2027-03-01', '07:00')));
  assert.deepEqual([news(state), state.goals.month, monthView(state, at('2027-03-01'))], [[], '2027-02', null]);
  // Two devices that both open in the new month tell it once.
  ok(tickStep(state, { goalId: 'g-piano', stepId: 's2', now: at('2027-03-10') }));
  rules.markDelivered(state);
  const { cloud, devices: [ipad, phone] } = family(state);
  for (const d of [ipad, phone]) ok(rules.tick(d.state, at('2027-04-01', '07:00')));
  settle(cloud, [ipad, phone], at('2027-04-01', '07:05'));
  for (const d of [ipad, phone]) assert.deepEqual(news(d.state), ['In March: 1 step done.']);
  // A family without goals hears nothing.
  const none = setup();
  ok(rules.tick(none, at('2027-02-01', '07:00')));
  assert.deepEqual([none.goals.month, monthView(none, at('2027-02-01'))], [null, null]);
});

test('goals: another Lichess name in Settings loses nothing: each name keeps its own days', () => {
  const state = started();
  const set = (names) => ok(rules.saveSettings(state, { patch: { chess: names }, now: at(TUE) }));
  const have = () => seen(state, 'g-chess', at(TUE, '18:00')).meters.map((m) => m.have);
  set('sam');
  rules.markDelivered(state);
  ok(countLichess(state, { names: ['sam'], byName: { sam: { [MON]: { games: 2, solved: 40 }, [TUE]: { games: 1, solved: 30 } } }, now: at(TUE) }));
  assert.deepEqual([have(), state.goals.lichess.for, Object.keys(state.goals.lichess.by)], [[70, 3], 'sam', ['sam']]);
  // A second name joins: what the first one did stays, and the second adds to it.
  set('sam, Sam2');
  assert.deepEqual(have(), [70, 3], 'at once, before Lichess is asked again');
  assert.equal(countsChange(state, ['sam', 'Sam2'], null, { sam: { [TUE]: { games: 1, solved: 30 } }, sam2: { [TUE]: { games: 2, solved: 5 } } }), true);
  ok(countLichess(state, { names: ['sam', 'Sam2'], byName: { sam: { [TUE]: { games: 1, solved: 30 } }, sam2: { [TUE]: { games: 2, solved: 5 } } }, now: at(TUE, '12:00') }));
  assert.deepEqual([have(), state.goals.lichess.for, state.goals.lichess.days[TUE]], [[75, 5], 'sam,sam2', { g: 3, p: 35 }]);
  assert.equal(countsChange(state, ['sam', 'Sam2'], null, { sam: { [TUE]: { games: 1, solved: 30 } }, sam2: { [TUE]: { games: 2, solved: 5 } } }), false, 'asked again: nothing to save');
  // A name is taken out: its days do not count. It comes back: they count again, though Lichess tells only seven days.
  set('sam2');
  assert.deepEqual(have(), [5, 2]);
  set('sam');
  assert.deepEqual(have(), [70, 3]);
  set('sam, sam2');
  assert.deepEqual(have(), [75, 5]);
  checkInvariants(state, at(TUE, '19:00'));
  const again = rules.sanitize(clone(state), at(TUE, '19:00'));
  assert.deepEqual([again.notes, sharedOf(again.state).goals.lichess], [[], sharedOf(state).goals.lichess]);
  // An answer for names that were changed while Lichess was answering is kept for the names that were asked.
  set('other');
  ok(countLichess(state, { names: ['sam'], byName: { sam: { [WED]: { games: 0, solved: 500 } } }, now: at(WED) }));
  assert.deepEqual([seen(state, 'g-chess', at(WED)).meters.map((m) => m.have), state.goals.lichess.for, state.goals.lichess.by.sam[WED]], [[0, 0], 'other', { g: 0, p: 500 }]);
  // A number that cannot be right is cut down, and the same number is kept when the copy is read again.
  ok(countLichess(state, { names: ['other'], byName: { other: { [WED]: { games: 3, solved: 123456 } } }, now: at(WED, '10:00') }));
  assert.equal(state.goals.lichess.by.other[WED].p, 9999);
  assert.deepEqual(rules.sanitize(clone(state), at(WED, '10:01')).state.goals.lichess.by.other, state.goals.lichess.by.other);
  // A copy from before the names were kept apart: one name keeps everything; of two, the old days go to the first.
  const old = clone(started());
  ok(rules.saveSettings(old, { patch: { chess: 'sam' }, now: at(TUE) }));
  old.goals.lichess = { for: 'sam', days: { '2027-01-02': { g: 1, p: 20 }, [MON]: { g: 2, p: 40 } }, on: MON };
  assert.deepEqual([rules.sanitize(clone(old), at(TUE)).notes, seen(old, 'g-chess', at(TUE)).meters.map((m) => m.have)], [[], [60, 3]]);
  ok(countLichess(old, { names: ['sam'], byName: { sam: { [MON]: { games: 2, solved: 45 } } }, now: at(TUE) }));
  assert.deepEqual([old.goals.lichess.by, seen(old, 'g-chess', at(TUE)).meters.map((m) => m.have)], [{ sam: { '2027-01-02': { g: 1, p: 20 }, [MON]: { g: 2, p: 45 } } }, [65, 3]]);
  // On two devices: a name added on the phone, his puzzles counted on the iPad, and both end the same.
  const { cloud, devices: [ipad, phone] } = family(old);
  ok(rules.saveSettings(phone.state, { patch: { chess: 'sam, sam2' }, now: at(WED, '09:00') }));
  ok(countLichess(phone.state, { names: ['sam', 'sam2'], byName: { sam: {}, sam2: { [TUE]: { games: 1, solved: 10 } } }, now: at(WED, '09:01') }));
  ok(countLichess(ipad.state, { names: ['sam'], byName: { sam: { [TUE]: { games: 0, solved: 25 } } }, now: at(WED, '09:02') }));
  settle(cloud, [ipad, phone], at(WED, '09:05'));
  for (const d of [ipad, phone]) assert.deepEqual(seen(d.state, 'g-chess', at(WED, '09:06')).meters.map((m) => m.have), [100, 4], 'sam: 20 + 45 + 25, sam2: 10');
});

test('goals: a grown-up types what he did in the month that has just ended, and only its sentence changes', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  ok(rules.tick(state, at(MON, '07:00')));
  rules.markDelivered(state);
  // The app began on the last days of December: Lichess told only a few of that month's puzzles.
  ok(countLichess(state, { names: ['knight_rider'], byDay: { '2026-12-30': { games: 2, solved: 40 }, [MON]: { games: 1, solved: 30 } }, now: at(TUE) }));
  const now = at(TUE, '18:00');
  assert.deepEqual([monthNumbers(state, now), monthView(state, now).text], [{ key: '2026-12', name: 'December', puzzles: 40, games: 2, typed: false }, 'In December: 40 puzzles solved and 2 games played.']);
  assert.deepEqual(ok(setMonth(state, { month: '2026-12', puzzles: 920, games: null, now })).month, { key: '2026-12', name: 'December', puzzles: 920, games: 2, typed: true });
  assert.equal(monthView(state, now).text, 'In December: 920 puzzles solved and 2 games played.');
  assert.deepEqual([seen(state, 'g-chess', now).meters.map((m) => m.have), news(state)], [[30, 1], []], 'the count of this year is not touched, and it is no news');
  // Only the month that has just ended, and only whole numbers that make sense.
  bad(setMonth(state, { month: '2027-01', puzzles: 5, now }), 'bad-month');
  bad(setMonth(state, { month: '2026-11', puzzles: 5, now }), 'bad-month');
  for (const puzzles of [-1, 1.5, '920', 100000]) bad(setMonth(state, { month: '2026-12', puzzles, now }), 'bad-number');
  ok(setMonth(state, { month: '2026-12', puzzles: 920, games: 31, now }));
  const again = rules.sanitize(clone(state), now);
  assert.deepEqual([again.notes, again.state.goals.hand, monthView(again.state, now).text], [[], { '2026-12': { puzzles: 920, games: 31 } }, 'In December: 920 puzzles solved and 31 games played.']);
  // Typed on the phone, read on his iPad.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(setMonth(phone.state, { month: '2026-12', puzzles: 925, games: 31, now }));
  settle(cloud, [ipad, phone], at(TUE, '19:00'));
  assert.equal(monthView(ipad.state, at(TUE, '19:05')).text, 'In December: 925 puzzles solved and 31 games played.');
  // Taken off again: what was counted is back. And numbers that cannot be read are left out.
  ok(setMonth(state, { month: '2026-12', puzzles: null, games: null, now }));
  assert.deepEqual(['hand' in state.goals, monthNumbers(state, now).puzzles], [false, 40]);
  const odd = clone(state);
  odd.goals.hand = { '2026-12': { puzzles: 'many', games: 3 }, soon: { puzzles: 5 }, '2026-11': 7 };
  assert.deepEqual(rules.sanitize(odd, now).state.goals.hand, { '2026-12': { games: 3 } });
  const none = setup();
  assert.equal(monthNumbers(none, now), null);
  bad(setMonth(none, { month: '2026-12', puzzles: 5, now }), 'no-count');
});

test('goals: day by day, a grown-up sees what he really earned and did', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  ok(rules.tick(state, at(MON, '07:00')));
  doTask(state, 'piano', MON, '16:00');
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at(TUE, '17:00') }));
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 1, solved: 30 }, [TUE]: { games: 3, solved: 10 } }, now: at(TUE) }));
  const v = dayByDay(state, at(TUE, '18:00'));
  assert.deepEqual(v.days.map((d) => [d.day, d.puzzles, d.games, d.times]), [[MON, 30, 1, 0], [TUE, 10, 3, 1]], 'no days from before the app was set up');
  assert.deepEqual([v.days.map((d) => d.earned), v.perDay, v.chess, v.ticked],
    [[rules.history(state, {}).filter((l) => l.day === MON && l.amount > 0).reduce((n, l) => n + l.amount, 0), 15], { earned: Math.round((v.days[0].earned + 15) / 2), puzzles: 20, games: 2 }, true, 'Go swimming']);
  assert.ok(v.days[0].earned >= 10, 'the piano paid on Monday');
  assert.equal(dayByDay(state, at(addDays(MON, 30), '18:00')).days.length, 14, 'the last two weeks');
  const bare = dayByDay(setup(), at(MON, '18:00'));
  assert.deepEqual([bare.chess, bare.ticked, bare.days.length], [false, null, 1]);
});

test('goals: practising for a goal with steps has his own number for the week: 4, 5 or 6 times', () => {
  const state = started();
  const piano = (day = TUE) => seen(state, 'g-piano', at(day, '18:00'));
  assert.deepEqual([piano().weekly, piano().practice, piano().weeklyPicks, seen(state, 'g-violin').weekly], [5, { have: 0, to: 5 }, [4, 5, 6], 5], 'the ready-made piano and violin goals start with 5');
  assert.deepEqual([seen(state, 'g-chess').practice, seen(state, 'g-chess').weeklyPicks, seen(state, 'g-swim').weekly], [null, null, null], 'goals that count by themselves have numbers of their own');
  doTask(state, 'piano', MON, '16:00');
  ok(rules.tick(state, at(TUE, '07:00')));
  doTask(state, 'piano', TUE, '16:00');
  assert.deepEqual([piano().practice, piano().times, piano().next.text], [{ have: 2, to: 5 }, { year: 2, week: 2 }, 'Pick my three pieces with my teacher'], 'his next step stays what comes next');
  assert.deepEqual(piano(addDays(MON, 7)).practice, { have: 0, to: 5 }, 'a new week');
  // He picks his own number. Only what is offered, and only for a goal with steps whose card is there.
  assert.equal(ok(pickWeekly(state, { goalId: 'g-piano', times: 4 })).weekly, 4);
  assert.deepEqual([piano().practice, goal(state, 'g-piano').weekly], [{ have: 2, to: 4 }, 4]);
  for (const times of [3, 7, '5', null, 4.5]) bad(pickWeekly(state, { goalId: 'g-piano', times }), 'bad-number');
  bad(pickWeekly(state, { goalId: 'g-chess', times: 5 }), 'no-choice');
  bad(pickWeekly(state, { goalId: 'g-swim', times: 5 }), 'no-choice');
  bad(pickWeekly(state, { goalId: 'nope', times: 5 }), 'no-goal');
  // A goal of his own counts a card once a grown-up has chosen one, and then he can pick too.
  const own = ok(addGoal(state, { name: 'Read 20 books', icon: '📚', by: 'child', now: at(TUE) })).goal;
  bad(pickWeekly(state, { goalId: own.id, times: 5 }), 'no-choice');
  ok(saveGoal(state, { goalId: own.id, patch: { taskId: 'play' } }));
  assert.deepEqual([seen(state, own.id).weekly, seen(state, own.id).weeklyPicks, seen(state, own.id).practice], [null, [4, 5, 6], null]);
  ok(pickWeekly(state, { goalId: own.id, times: 6 }));
  assert.deepEqual(seen(state, own.id).practice, { have: 0, to: 6 });
  // A grown-up can set it, or take the number away. A goal that counts by itself has none.
  ok(saveGoal(state, { goalId: 'g-piano', patch: { weekly: 6 } }));
  ok(saveGoal(state, { goalId: own.id, patch: { weekly: null } }));
  assert.deepEqual([piano().practice, 'weekly' in goal(state, own.id), seen(state, own.id).practice], [{ have: 2, to: 6 }, false, null]);
  bad(saveGoal(state, { goalId: 'g-piano', patch: { weekly: 9 } }), 'bad-number');
  bad(saveGoal(state, { goalId: 'g-chess', patch: { weekly: 5 } }), 'bad-number');
  // With its card switched off nothing is asked of him.
  ok(rules.setTaskActive(state, { taskId: 'piano', active: false, now: at(TUE, '19:00') }));
  assert.deepEqual([piano().practice, piano().weeklyPicks, piano().weekly], [null, null, 6]);
  ok(rules.setTaskActive(state, { taskId: 'piano', active: true, now: at(TUE, '19:01') }));
  checkInvariants(state, at(TUE, '19:02'));
  const again = rules.sanitize(clone(state), at(TUE, '19:03'));
  assert.deepEqual([again.notes, goal(again.state, 'g-piano').weekly, goal(again.state, 'g-violin').weekly], [[], 6, 5]);
  // A number that cannot be read is left out; and the chess goal never gets one.
  const odd = clone(state);
  odd.goals.list.find((g) => g.id === 'g-piano').weekly = 40;
  odd.goals.list.find((g) => g.id === 'g-chess').weekly = 5;
  const fixed = rules.sanitize(odd, at(TUE, '19:04')).state;
  assert.deepEqual(['weekly' in goal(fixed, 'g-piano'), 'weekly' in goal(fixed, 'g-chess')], [false, false]);
  // An app that had the two ready-made goals without a number gets 5, once; a number taken away afterwards stays away.
  const old = clone(started());
  old.shop.set = 25;
  for (const g of old.goals.list) delete g.weekly;
  const up = rules.sanitize(old, at(TUE)).state;
  assert.deepEqual(up.goals.list.map((g) => g.weekly), [5, 5, undefined, undefined]);
  ok(saveGoal(up, { goalId: 'g-violin', patch: { weekly: null } }));
  assert.equal('weekly' in goal(rules.sanitize(clone(up), at(WED)).state, 'g-violin'), false);
  // On two devices: his pick on the iPad and a grown-up's pick for the violin on the phone both stay.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(pickWeekly(ipad.state, { goalId: 'g-piano', times: 4 }));
  ok(saveGoal(phone.state, { goalId: 'g-violin', patch: { weekly: null } }));
  settle(cloud, [ipad, phone], at(WED, '09:00'));
  for (const d of [ipad, phone]) assert.deepEqual([goal(d.state, 'g-piano').weekly, goal(d.state, 'g-violin').weekly], [4, undefined]);
});

test('goals: his week at a glance has every number for this week, and says when all of it is done', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  const week = (day = TUE) => goalsView(state, at(day, '18:00'));
  assert.deepEqual(week().week.map((w) => [w.goalId, w.id, w.label, w.have, w.to, w.done]), [
    ['g-piano', 'practice', 'Play piano', 0, 5, false], ['g-violin', 'practice', 'Play violin', 0, 5, false],
    ['g-chess', 'puzzles', 'Puzzles solved', 0, 175, false], ['g-chess', 'games', 'Games played', 0, 7, false], ['g-swim', 'times', 'Go swimming', 0, 2, false],
  ]);
  assert.equal(week().weekDone, false);
  // He does everything for the week: five times each instrument, the puzzles and games, two swims.
  for (let i = 0; i < 5; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    doTask(state, 'piano', day, '16:00');
    doTask(state, 'violin', day, '16:30');
    if (i < 2) ok(rules.completeTask(state, { taskId: 'swim', now: at(day, '17:00') }));
  }
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 4, solved: 100 }, [TUE]: { games: 3, solved: 80 } }, now: at(addDays(MON, 4)) }));
  const full = week(addDays(MON, 4));
  assert.deepEqual([full.week.map((w) => [w.have, w.done]), full.weekDone], [[[5, true], [5, true], [180, true], [7, true], [2, true]], true]);
  assert.deepEqual([week(addDays(MON, 7)).week.map((w) => w.have), week(addDays(MON, 7)).weekDone], [[0, 0, 0, 0, 0], false], 'a new week starts empty');
  // What asks nothing of him is not in it: a card that is switched off, a goal that is finished, a goal without a number.
  ok(rules.setTaskActive(state, { taskId: 'swim', active: false, now: at(addDays(MON, 7), '08:00') }));
  ok(saveGoal(state, { goalId: 'g-violin', patch: { weekly: null } }));
  for (const step of goal(state, 'g-piano').steps) ok(tickStep(state, { goalId: 'g-piano', stepId: step.id, now: at(addDays(MON, 7)) }));
  assert.deepEqual(week(addDays(MON, 7)).week.map((w) => w.id), ['puzzles', 'games']);
  assert.deepEqual([goalsView(setup(), at(MON)).week, goalsView(setup(), at(MON)).weekDone], [[], false]);
});

test('goals: a grown-up takes a game out, and it stays out when Lichess tells it again', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'Sam' }, now: at(MON) }));
  rules.markDelivered(state);
  const told = (tue) => ({ sam: { [MON]: { games: 1, solved: 10, kinds: { rw: 1 } }, [TUE]: tue } });
  const look = (tue, now) => ok(countLichess(state, { names: ['Sam'], byName: told(tue), now }));
  const now = at(TUE, '18:00');
  const have = (t = now) => seen(state, 'g-chess', t).meters[1];
  const list = (s = state, t = now) => recentGames(s, t).map((d) => [d.day, d.games.map((g) => (g.removed ? '-' : '') + g.key).join(' '), d.left]);
  look({ games: 3, solved: 5, kinds: { rw: 1, rl: 2 } }, now);
  assert.deepEqual([list(), have().have, have().week.have, have().day.have], [[[TUE, 'rw rl rl', 3], [MON, 'rw', 1]], 4, 4, 3]);
  // One of the two lost games goes. It counts nowhere any more: today, the week, the year, the look-back, day by day.
  assert.equal(ok(removeGame(state, { name: 'sam', day: TUE, key: 'rl', now })).left, 2);
  assert.deepEqual([list(), have().have, have().week.have, have().day.have], [[[TUE, 'rw -rl rl', 2], [MON, 'rw', 1]], 3, 3, 2]);
  assert.equal(monthView(state, at('2027-02-01')).text, 'In January: 15 puzzles solved, 3 games played and 1 step done.');
  assert.deepEqual(dayByDay(state, now).days.slice(-2).map((d) => d.games), [1, 2]);
  // Lichess is asked again and tells the same games: nothing changes, and nothing is saved.
  assert.equal(countsChange(state, ['Sam'], null, told({ games: 3, solved: 5, kinds: { rw: 1, rl: 2 } })), false);
  look({ games: 3, solved: 5, kinds: { rw: 1, rl: 2 } }, at(TUE, '18:15'));
  assert.equal(have().have, 3);
  // He plays one more: that one counts, the removed one stays out.
  look({ games: 4, solved: 5, kinds: { rw: 2, rl: 2 } }, at(TUE, '19:00'));
  assert.deepEqual([list(), have().have], [[[TUE, 'rw rw -rl rl', 3], [MON, 'rw', 1]], 4]);
  checkInvariants(state, at(TUE, '19:01'));
  const again = rules.sanitize(clone(state), at(TUE, '19:02'));
  assert.deepEqual([again.notes, again.state.goals.removed, list(again.state)], [[], { sam: { [TUE]: { rl: 1 } } }, list()]);
  // Only a game that is in the list, and only as often as it is there.
  bad(removeGame(state, { name: 'sam', day: TUE, key: 'cw', now }), 'no-game');
  bad(removeGame(state, { name: 'other', day: TUE, key: 'rl', now }), 'no-game');
  bad(removeGame(state, { name: 'sam', day: WED, key: 'rl', now }), 'no-game');
  bad(removeGame(state, { name: 'sam', day: TUE, key: 'rw', back: true, now }), 'no-game');
  ok(removeGame(state, { name: 'sam', day: TUE, key: 'rl', now }));
  bad(removeGame(state, { name: 'sam', day: TUE, key: 'rl', now }), 'no-game');
  // Put back, both: they count again and nothing is left behind.
  ok(removeGame(state, { name: 'sam', day: TUE, key: 'rl', back: true, now }));
  ok(removeGame(state, { name: 'sam', day: TUE, key: 'rl', back: true, now }));
  assert.deepEqual([have().have, 'removed' in state.goals], [5, false]);
  // Another name has games of its own: what was removed for one name is not taken from the other.
  ok(removeGame(state, { name: 'sam', day: MON, key: 'rw', now }));
  ok(rules.saveSettings(state, { patch: { chess: 'sam, sam2' }, now }));
  ok(countLichess(state, { names: ['sam', 'sam2'], byName: { sam2: { [MON]: { games: 1, solved: 0, kinds: { cd: 1 } } } }, now }));
  assert.deepEqual([recentGames(state, now).map((d) => [d.day, d.name, d.left]), have().have], [[[TUE, 'sam', 4], [MON, 'sam', 0], [MON, 'sam2', 1]], 5]);
  // After two weeks a day leaves the list, and the game still does not count.
  assert.deepEqual([recentGames(state, at(addDays(MON, 14))).some((d) => d.day === MON), have(at(addDays(MON, 14))).have], [false, 5]);
});

test('goals: a game of a day that was counted before its games were told apart can be taken out too', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'sam' }, now: at(MON) }));
  const now = at(TUE, '18:00');
  const games = () => recentGames(state, now).map((d) => d.games.map((g) => (g.removed ? '-' : '') + g.key).join(' '));
  // A copy from before the names were kept apart has no list until Lichess has been asked once.
  state.goals.lichess = { for: 'sam', days: { [TUE]: { g: 2, p: 3 } }, on: TUE };
  assert.deepEqual([recentGames(state, now), seen(state, 'g-chess', now).meters[1].have], [[], 2]);
  state.goals.lichess = { for: 'sam', days: { [TUE]: { g: 2, p: 3 } }, on: TUE, by: { sam: { [TUE]: { g: 2, p: 3 } } } };
  assert.deepEqual(games(), ['x x']);
  ok(removeGame(state, { name: 'sam', day: TUE, key: 'x', now }));
  assert.deepEqual([games(), seen(state, 'g-chess', now).meters[1].have], [['-x x'], 1]);
  // Now Lichess tells more about that day: still one of the two is out, and it can be put back.
  ok(countLichess(state, { names: ['sam'], byName: { sam: { [TUE]: { games: 2, solved: 3, kinds: { rw: 1, cl: 1 } } } }, now }));
  assert.deepEqual([games(), seen(state, 'g-chess', now).meters[1].have], [['rw -cl'], 1]);
  ok(removeGame(state, { name: 'sam', day: TUE, key: 'cl', back: true, now }));
  assert.deepEqual([games(), 'removed' in state.goals], [['rw cl'], false]);
  // What cannot be read is left out.
  const odd = clone(state);
  odd.goals.removed = { sam: { [TUE]: { rw: 1, zz: 4, cl: -2 }, soon: { rw: 1 }, [MON]: 'all' }, 'not a name!': { [TUE]: { rw: 1 } } };
  odd.goals.lichess.by.sam[TUE].k = { rw: 1, cl: 'one', zz: 9 };
  const fixed = rules.sanitize(odd, now).state.goals;
  assert.deepEqual([fixed.removed, fixed.lichess.by.sam[TUE]], [{ sam: { [TUE]: { rw: 1 } } }, { g: 2, p: 3, k: { rw: 1 } }]);
});

test('goals: a game taken out on the phone is out on his iPad as well, whatever the iPad hears from Lichess', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'sam' }, now: at(MON) }));
  const told = (games, kinds) => ({ sam: { [TUE]: { games, solved: 0, kinds } } });
  ok(countLichess(state, { names: ['sam'], byName: told(2, { rw: 1, rl: 1 }), now: at(TUE, '17:00') }));
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(removeGame(phone.state, { name: 'sam', day: TUE, key: 'rl', now: at(TUE, '18:00') }));
  ok(countLichess(ipad.state, { names: ['sam'], byName: told(3, { rw: 2, rl: 1 }), now: at(TUE, '18:01') }));
  settle(cloud, [ipad, phone], at(TUE, '18:05'));
  const view = (d, t) => [recentGames(d.state, t)[0].games.map((g) => (g.removed ? '-' : '') + g.key).join(' '), seen(d.state, 'g-chess', t).meters[1].have];
  for (const d of [ipad, phone]) assert.deepEqual(view(d, at(TUE, '18:06')), ['rw rw -rl', 2]);
  // Both take the same game out at once: it is out once. Different games: both are out.
  ok(removeGame(ipad.state, { name: 'sam', day: TUE, key: 'rw', now: at(TUE, '18:10') }));
  ok(removeGame(phone.state, { name: 'sam', day: TUE, key: 'rw', now: at(TUE, '18:10') }));
  settle(cloud, [ipad, phone], at(TUE, '18:15'));
  for (const d of [ipad, phone]) assert.deepEqual(view(d, at(TUE, '18:16')), ['-rw rw -rl', 1]);
  // Put back on the phone: it is back on the iPad.
  ok(removeGame(phone.state, { name: 'sam', day: TUE, key: 'rl', back: true, now: at(TUE, '18:20') }));
  settle(cloud, [ipad, phone], at(TUE, '18:25'));
  for (const d of [ipad, phone]) assert.deepEqual(view(d, at(TUE, '18:26')), ['-rw rw rl', 2]);
});

test('goals: he types how many puzzles he solved today, and nothing is counted twice', () => {
  const state = started();
  rules.markDelivered(state);
  const chess = (day = TUE) => seen(state, 'g-chess', at(day, '18:00'));
  assert.deepEqual([chess().typedToday, chess().typed], [0, false]);
  // Without a Lichess name his own number is what counts: for today, for the week and for the year.
  assert.equal(ok(typePuzzles(state, { n: 20, now: at(TUE, '17:00') })).today, 20);
  assert.deepEqual([chess().meters[0].have, chess().meters[0].week, chess().typedToday, chess().typed, chess().next.text], [20, { have: 20, to: 175 }, 20, true, '155 more puzzles and 7 games this week']);
  assert.deepEqual([chess().meters.map((m) => m.day), chess(WED).meters[0].day, seen(state, 'g-swim').meters[0].day], [[{ have: 20, to: 25 }, { have: 0, to: 1 }], { have: 0, to: 25 }, null], 'today towards his pace a day');
  // He solved more: he types the new whole number for the day. It is not added on top.
  ok(typePuzzles(state, { n: 32, now: at(TUE, '19:00') }));
  assert.deepEqual([chess().meters[0].have, state.goals.typed], [32, { [TUE]: 32 }]);
  ok(typePuzzles(state, { n: 15, now: at(WED, '17:00') }));
  assert.deepEqual([chess(WED).meters[0].have, chess(WED).typedToday, chess(WED).meters[0].week.have], [47, 15, 47], 'each day has its own number');
  for (const n of [-1, 2.5, '20', 501, null, NaN]) bad(typePuzzles(state, { n, now: at(WED) }), 'bad-number');
  // Lichess counts the same days: of the two numbers of a day the bigger one counts.
  ok(rules.saveSettings(state, { patch: { chess: 'sam' }, now: at(WED) }));
  ok(countLichess(state, { names: ['sam'], byName: { sam: { [TUE]: { games: 2, solved: 12 }, [WED]: { games: 1, solved: 40 } } }, now: at(WED, '18:00') }));
  assert.deepEqual(chess(WED).meters.map((m) => m.have), [72, 3], 'Tuesday 32 (typed), Wednesday 40 (Lichess)');
  assert.deepEqual(monthView(state, at('2027-02-01')).text, 'In January: 72 puzzles solved, 3 games played and 1 step done.');
  // A round number that his own typing reaches is told like any other.
  ok(typePuzzles(state, { n: 480, now: at(WED, '19:00') }));
  assert.deepEqual(news(state), ['Chess: puzzles and games: 500 puzzles solved!']);
  // 0 takes today away again, and the copy is sound.
  ok(typePuzzles(state, { n: 0, now: at(WED, '19:05') }));
  assert.deepEqual([state.goals.typed, chess(WED).meters[0].have], [{ [TUE]: 32 }, 72]);
  checkInvariants(state, at(WED, '19:06'));
  const odd = clone(state);
  odd.goals.typed = { [TUE]: 32, [WED]: 9999, soon: 5, [MON]: 'lots', '2027-01-03': 0 };
  assert.deepEqual(rules.sanitize(odd, at(WED, '19:07')).state.goals.typed, { [TUE]: 32 });
  // On two devices: typed on his iPad for today and on the phone for yesterday, and both stay.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(typePuzzles(ipad.state, { n: 50, now: at(WED, '20:00') }));
  phone.state.goals.typed = { ...phone.state.goals.typed, [MON]: 7 };
  settle(cloud, [ipad, phone], at(WED, '20:05'));
  for (const d of [ipad, phone]) assert.deepEqual(d.state.goals.typed, { [MON]: 7, [TUE]: 32, [WED]: 50 });
  // No goal that counts puzzles: nothing to type for.
  bad(typePuzzles(setup(), { n: 20, now: at(TUE) }), 'no-count');
});

test('goals: a number of the week that becomes full is cheered once on each device', () => {
  const state = started();
  assert.deepEqual(weekCheers(state, at(MON, '18:00')), []);
  ok(rules.tick(state, at(MON, '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at(MON, '17:00') }));
  assert.deepEqual(weekCheers(state, at(MON, '18:00')), [], 'one of two is not full');
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at(TUE, '17:00') }));
  assert.deepEqual(weekCheers(state, at(TUE, '18:00')), [{ key: 'g-swim:times', goalId: 'g-swim', id: 'times', label: 'Go swimming' }]);
  ok(cheered(state, { keys: ['g-swim:times'], now: at(TUE, '18:00') }));
  assert.deepEqual([weekCheers(state, at(TUE, '18:01')), state.meta.weekCheer], [[], { of: MON, keys: ['g-swim:times'] }]);
  assert.deepEqual(rules.sanitize(clone(state), at(TUE, '18:02')).state.meta.weekCheer, { of: MON, keys: ['g-swim:times'] });
  // It is kept with the device: the other device cheers for itself, and the shared copy knows nothing of it.
  assert.equal('weekCheer' in sharedOf(state).meta, false);
  const { cloud, devices: [ipad, phone] } = family(state);
  delete phone.state.meta.weekCheer;                     // the phone has not shown it yet
  settle(cloud, [ipad, phone], at(TUE, '18:05'));
  assert.deepEqual([weekCheers(ipad.state, at(TUE, '18:06')).length, weekCheers(phone.state, at(TUE, '18:06')).length], [0, 1]);
  // Next week it can be cheered again, and a note that cannot be read is dropped.
  for (const day of [addDays(MON, 7), addDays(MON, 8)]) {
    ok(rules.tick(state, at(day, '07:00')));
    ok(rules.completeTask(state, { taskId: 'swim', now: at(day, '17:00') }));
  }
  assert.equal(weekCheers(state, at(addDays(MON, 8), '18:00')).length, 1);
  const odd = clone(state);
  odd.meta.weekCheer = { of: 'soon', keys: 'all' };
  assert.equal('weekCheer' in rules.sanitize(odd, at(TUE, '18:02')).state.meta, false);
});

test('goals: two weeks after his goals arrived, and then every three months, a grown-up is reminded of a goal talk', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  assert.equal(talkView(state, at('2027-01-14', '18:00')), null, 'his ready-made goals are of 1 January: not before the 15th');
  doTask(state, 'piano', MON, '16:00');
  ok(rules.tick(state, at('2027-01-12', '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at('2027-01-12', '17:00') }));
  ok(countLichess(state, { names: ['knight_rider'], byDay: { '2027-01-14': { games: 7, solved: 70 } }, now: at('2027-01-15') }));
  const v = talkView(state, at('2027-01-15', '18:00'));
  assert.deepEqual(v.lines.map((l) => [l.id, l.text]), [
    ['g-piano', '0 of 10 steps done. "Play piano" 1 time in the last two weeks. His number is 5 a week.'],
    ['g-violin', '1 of 10 steps done. "Play violin" was not ticked in the last two weeks. His number is 5 a week.'],
    ['g-chess', 'About 10 puzzles a day lately. His number asks for 25. About 1 game a day lately. His number asks for 1.'],
    ['g-swim', '1 time in the last two weeks. The plan is 2 a week.'],
  ]);
  assert.equal(v.questions.length, 3);
  // Not now: it comes back in a week. We talked: the next one is in three months.
  assert.equal(ok(talked(state, { later: true, now: at('2027-01-15', '18:05') })).next, '2027-01-22');
  assert.deepEqual([talkView(state, at('2027-01-21', '18:00')), !!talkView(state, at('2027-01-22', '08:00'))], [null, true]);
  assert.equal(ok(talked(state, { now: at('2027-01-22', '18:00') })).next, '2027-04-23');
  assert.deepEqual([talkView(state, at('2027-04-22', '18:00')), !!talkView(state, at('2027-04-23', '08:00'))], [null, true]);
  assert.deepEqual(rules.sanitize(clone(state), at('2027-01-23')).notes, []);
  // A goal that is finished is not talked about, and with no goal there is no talk.
  for (const step of goal(state, 'g-violin').steps) if (!step.doneOn) ok(tickStep(state, { goalId: 'g-violin', stepId: step.id, now: at('2027-04-01') }));
  assert.deepEqual(talkView(state, at('2027-04-23', '08:00')).lines.map((l) => l.id), ['g-piano', 'g-chess', 'g-swim']);
  const none = setup();
  assert.equal(talkView(none, at('2027-06-01')), null);
  bad(talked(none, { now: at('2027-06-01') }), 'no-goal');
  // Done on the phone, it is done on the iPad too.
  const { cloud, devices: [ipad, phone] } = family(state);
  ok(talked(phone.state, { now: at('2027-04-23', '19:00') }));
  settle(cloud, [ipad, phone], at('2027-04-23', '19:05'));
  assert.equal(talkView(ipad.state, at('2027-04-24', '08:00')), null);
  // A day that cannot be read is left out: then the talk is due by the first goal again.
  const odd = clone(state);
  odd.goals.talk = 'soon';
  assert.equal('talk' in rules.sanitize(odd, at('2027-04-23')).state.goals, false);
});

test('goals: swimming twice a week counts the card he ticks, this week and this year', () => {
  const state = started();
  ok(rules.setTaskActive(state, { taskId: 'swim', active: true, now: at(MON, '07:00') }));
  rules.markDelivered(state);
  const swim = (day = TUE) => seen(state, 'g-swim', at(day, '18:00'));
  assert.deepEqual(swim().meters.map((m) => [m.id, m.label, m.to, m.pace, m.step, m.next, m.week]), [['times', 'Go swimming', 100, { n: 2, per: 'week' }, 10, 10, { have: 0, to: 2 }]]);
  assert.deepEqual([swim().next.text, swim().lichess, swim().total, swim().taskName, swim().finished], ['2 times this week', false, 0, 'Go swimming', false]);
  assert.deepEqual([swim().meters[0].picks, swim().meters[0].fixed, seen(state, 'g-chess').meters.map((m) => m.fixed)], [[{ n: 2, per: 'week', to: 100 }], true, [false, false]]);
  // The card is on the Fun shelf, pays like any card, and each tick counts.
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(ok(rules.completeTask(state, { taskId: 'swim', now: at(TUE, '17:00') })).events.find((e) => e.type === 'earn').amount, 15);
  assert.deepEqual([swim().meters[0].have, swim().meters[0].week, swim().next.text, swim().times], [1, { have: 1, to: 2 }, '1 more time this week', { year: 1, week: 1 }]);
  ok(rules.tick(state, at(THU, '07:00')));
  ok(rules.completeTask(state, { taskId: 'swim', now: at(THU, '17:00') }));
  assert.deepEqual([swim(THU).meters[0].week, swim(THU).next], [{ have: 2, to: 2 }, { id: null, text: '2 times this week: done!', done: true }], 'a full week says so');
  assert.deepEqual([swim(SUN).next.done, swim(SUN).finished], [true, false], 'all week');
  assert.deepEqual([swim(addDays(MON, 7)).meters[0].week, swim(addDays(MON, 7)).next.text, swim(addDays(MON, 7)).meters[0].have], [{ have: 0, to: 2 }, '2 times this week', 2], 'a new week');
  assert.deepEqual(news(state), [], 'what his own tick counts is not news: he sees it on the spot');
  // A swim that was not ticked is added by hand, and counts for the week it is added in. Taking away takes back only
  // what was added in this week: a tick made by mistake is undone where it was made.
  const next = addDays(MON, 7);
  assert.equal(ok(adjustCount(state, { goalId: 'g-swim', what: 'times', by: 1, now: at(next, '19:00') })).have, 3);
  assert.deepEqual([swim(next).meters[0].auto, swim(next).meters[0].by, swim(next).meters[0].week, swim(next).next.text, goal(state, 'g-swim').count.times.week],
    [2, 1, { have: 1, to: 2 }, '1 more time this week', { of: next, n: 1 }]);
  ok(adjustCount(state, { goalId: 'g-swim', what: 'times', by: 7, now: at(next, '19:01') }));
  assert.deepEqual([swim(next).meters[0].have, swim(next).meters[0].next, swim(next).meters[0].week, swim(next).next.done, news(state)], [10, 20, { have: 8, to: 2 }, true, []]);
  ok(adjustCount(state, { goalId: 'g-swim', what: 'times', by: -9, now: at(next, '19:02') }));
  assert.deepEqual([swim(next).meters[0].have, swim(next).meters[0].week, goal(state, 'g-swim').count.times], [1, { have: 0, to: 2 }, { to: 100, told: 0, by: -1 }]);
  ok(adjustCount(state, { goalId: 'g-swim', what: 'times', by: 2, now: at(next, '19:03') }));
  assert.deepEqual([swim(addDays(next, 7)).meters[0].week, swim(addDays(next, 7)).meters[0].have], [{ have: 0, to: 2 }, 3], 'in the week after, that is last week');
  bad(adjustCount(state, { goalId: 'g-swim', what: 'games', by: 1, now: at(THU) }), 'no-count');
  // Twice a week is not a choice: its number cannot be changed, and one that was changed for a few hours comes back.
  for (const count of [{ times: 5 }, { times: 160 }, { times: 100 }, { puzzles: 100, games: 10 }, null]) bad(saveGoal(state, { goalId: 'g-swim', patch: { count }, now: at(THU) }), 'bad-number');
  const three = clone(state);
  three.goals.list.find((g) => g.id === 'g-swim').count.times.to = 160;
  const two = rules.sanitize(three, at(THU));
  assert.deepEqual([two.notes, goal(two.state, 'g-swim').count.times.to, seen(two.state, 'g-swim', at(THU)).meters[0].pace], [[], 100, { n: 2, per: 'week' }]);
  // With the card switched off there is nothing he could tick: nothing is asked of him, and what is counted stays.
  ok(rules.setTaskActive(state, { taskId: 'swim', active: false, now: at(next, '19:04') }));
  const off = swim(addDays(next, 7));
  assert.deepEqual([off.taskOn, off.taskName, off.next, off.meters[0].have, off.meters[0].week], [false, 'Go swimming', null, 3, { have: 0, to: 2 }]);
  ok(rules.setTaskActive(state, { taskId: 'swim', active: true, now: at(next, '19:04') }));
  assert.deepEqual([swim(addDays(next, 7)).taskOn, swim(addDays(next, 7)).next.text], [true, '2 times this week']);
  // His plan for a hard day goes with the swimming card too.
  ok(setPlan(state, { id: 'best' }));
  assert.equal(planFor(state, 'swim'), PLANS[1].text);
  // Counting another card, or none at all (then by hand only).
  ok(saveGoal(state, { goalId: 'g-swim', patch: { taskId: 'play' } }));
  assert.deepEqual([swim(THU).meters[0].label, swim(THU).meters[0].auto], ['Play with Alex', 0]);
  ok(saveGoal(state, { goalId: 'g-swim', patch: { taskId: null } }));
  assert.deepEqual([swim(next).meters[0].have, swim(next).meters[0].auto, swim(next).meters[0].label, swim(next).meters[0].week, swim(next).taskName], [1, 0, 'Times', { have: 2, to: 2 }, null]);
  checkInvariants(state, at(next, '19:05'));
  const again = rules.sanitize(clone(state), at(next, '19:06'));
  assert.deepEqual([again.notes, goal(again.state, 'g-swim').count], [[], { times: { to: 100, told: 0, by: 1, week: { of: next, n: 2 } } }]);
  // A week that cannot be read is left out, and the rest of the goal stays.
  for (const week of [{ of: TUE, n: 1 }, { of: MON, n: 0 }, { of: MON, n: 1.5 }, { of: 'soon', n: 1 }, 'this one', { of: MON }]) {
    const odd = clone(state);
    odd.goals.list.find((g) => g.id === 'g-swim').count.times.week = week;
    assert.deepEqual(goal(rules.sanitize(odd, at(next, '19:06')).state, 'g-swim').count, { times: { to: 100, told: 0, by: 1 } }, JSON.stringify(week));
  }
  // Taken off and put back: there is only ever one, it is empty again, and his ticks are still counted.
  ok(removeGoal(state, { goalId: 'g-swim' }));
  const back = ok(addCountGoal(state, { what: 'swim', now: at(next, '19:10') })).goal;
  assert.deepEqual([back.id, back.name, back.taskId, back.count, swim(next).meters[0].have], ['g-swim', 'Swimming: twice a week', 'swim', { times: { to: 100, told: 0, by: 0 } }, 2]);
  bad(addCountGoal(state, { what: 'swim', now: at(next, '19:11') }), 'there');
  bad(addCountGoal(state, { now: at(next, '19:12') }), 'there');                // and the chess goal is not put there twice either
  checkInvariants(state, at(next, '19:13'));
});

test('goals: swimming joins an app that already has goals, with its card switched on, once', () => {
  const before = () => {
    const old = clone(started());
    old.goals.list = old.goals.list.filter((g) => g.id !== 'g-swim');
    old.tasks = old.tasks.filter((t) => t.id !== 'swim');
    old.shop.set = 22;
    return old;
  };
  const { state, notes } = rules.sanitize(before(), at(TUE));
  const card = state.tasks.find((t) => t.id === 'swim');
  assert.deepEqual([notes, card.active, card.activeFrom, card.kind, card.coins], [[], true, MON, 'fun', 15]);
  assert.deepEqual(state.goals.list.map((g) => g.id), ['g-piano', 'g-violin', 'g-chess', 'g-swim']);
  assert.deepEqual(goal(state, 'g-swim'), { id: 'g-swim', name: 'Swimming: twice a week', icon: '🏊', by: 'parent', taskId: 'swim', ladder: false, on: '2027-01-01', steps: [], count: { times: { to: 100, told: 0, by: 0 } } });
  assert.deepEqual(rules.dayView(state, TUE, at(TUE, '16:00')).fun.map((c) => c.taskId).includes('swim'), true);
  assert.deepEqual(sharedOf(rules.sanitize(before(), at(WED)).state).goals, sharedOf(state).goals, 'the same on every device');
  checkInvariants(state, at(TUE));
  // Taken off by a grown-up, it stays off, and so does a card that was switched off.
  ok(removeGoal(state, { goalId: 'g-swim' }));
  ok(rules.setTaskActive(state, { taskId: 'swim', active: false, now: at(TUE, '12:00') }));
  const again = rules.sanitize(clone(state), at(WED)).state;
  assert.deepEqual([again.goals.list.map((g) => g.id), again.tasks.find((t) => t.id === 'swim').active], [['g-piano', 'g-violin', 'g-chess'], false]);
  // With no goals at all, or no room for one more, nothing is added and the card stays off.
  const none = before();
  none.goals.list = [];
  const bare = rules.sanitize(none, at(TUE)).state;
  assert.deepEqual([bare.goals.list, bare.tasks.find((t) => t.id === 'swim').active], [[], false]);
  const full = before();
  for (const name of ['One', 'Two', 'Three']) full.goals.list.push({ id: `g-${name.toLowerCase()}`, name, icon: '🎯', by: 'parent', taskId: null, ladder: false, on: MON, steps: [] });
  const six = rules.sanitize(full, at(TUE)).state;
  assert.deepEqual([six.goals.list.length, six.goals.list.some((g) => g.id === 'g-swim'), six.tasks.find((t) => t.id === 'swim').active], [6, false, false]);
  // On two devices: his tick on the iPad and a swim added by hand on the phone are both counted.
  const { cloud, devices: [ipad, phone] } = family(rules.sanitize(before(), at(TUE)).state);
  ok(rules.completeTask(ipad.state, { taskId: 'swim', now: at(TUE, '17:00') }));
  ok(adjustCount(phone.state, { goalId: 'g-swim', what: 'times', by: 1, now: at(TUE, '18:00') }));
  settle(cloud, [ipad, phone], at(TUE, '18:05'));
  for (const d of [ipad, phone]) assert.deepEqual(seen(d.state, 'g-swim', at(TUE, '18:06')).meters.map((m) => [m.have, m.auto, m.by, m.week.have]), [[2, 1, 1, 2]]);
  // By hand on both at once: added up, for the year and for the week. One taken back on one device is taken back on both.
  ok(adjustCount(ipad.state, { goalId: 'g-swim', what: 'times', by: 2, now: at(WED, '09:00') }));
  ok(adjustCount(phone.state, { goalId: 'g-swim', what: 'times', by: 1, now: at(WED, '09:01') }));
  settle(cloud, [ipad, phone], at(WED, '09:05'));
  for (const d of [ipad, phone]) assert.deepEqual([goal(d.state, 'g-swim').count.times, seen(d.state, 'g-swim', at(WED, '09:06')).meters[0].week], [{ to: 100, told: 0, by: 4, week: { of: MON, n: 4 } }, { have: 5, to: 2 }]);
  ok(adjustCount(phone.state, { goalId: 'g-swim', what: 'times', by: -4, now: at(WED, '10:00') }));
  settle(cloud, [ipad, phone], at(WED, '10:05'));
  for (const d of [ipad, phone]) assert.deepEqual(goal(d.state, 'g-swim').count.times, { to: 100, told: 0, by: 0 });
  // A new week on one device, while the other still holds last week: the new week is the one that counts.
  const later = addDays(MON, 7);
  ok(adjustCount(ipad.state, { goalId: 'g-swim', what: 'times', by: 1, now: at(WED, '11:00') }));
  settle(cloud, [ipad, phone], at(WED, '11:05'));
  ok(adjustCount(phone.state, { goalId: 'g-swim', what: 'times', by: 1, now: at(later, '09:00') }));
  settle(cloud, [ipad, phone], at(later, '09:05'));
  for (const d of [ipad, phone]) assert.deepEqual(goal(d.state, 'g-swim').count.times, { to: 100, told: 0, by: 2, week: { of: later, n: 1 } });
});

test('goals: what a grown-up changed back after an update stays changed back when another device updates later', () => {
  const old = clone(started());
  old.goals.list = old.goals.list.filter((g) => g.id !== 'g-swim');
  old.tasks = old.tasks.filter((t) => t.id !== 'swim');
  old.shop.set = 22;
  old.settings.focus.paidPerDay = 3;
  old.goals.list.find((g) => g.id === 'g-chess').count = { puzzles: { to: 1000, told: 0, by: 0 }, games: { to: 200, told: 0, by: 0 } };
  // The iPad updates: five eye breaks, swimming and its card, 9,000 puzzles. A grown-up wants none of it.
  const a = rules.sanitize(clone(old), at(TUE, '08:00')).state;
  assert.deepEqual([a.settings.focus.paidPerDay, a.goals.list.length, a.tasks.find((t) => t.id === 'swim').active, goal(a, 'g-chess').count.puzzles.to], [5, 4, true, 9000]);
  ok(rules.saveSettings(a, { patch: { focus: { paidPerDay: 3 } }, now: at(TUE, '08:01') }));
  ok(removeGoal(a, { goalId: 'g-swim' }));
  ok(rules.setTaskActive(a, { taskId: 'swim', active: false, now: at(TUE, '08:02') }));
  ok(saveGoal(a, { goalId: 'g-chess', patch: { count: { puzzles: 1000, games: 200 } }, now: at(TUE, '08:03') }));
  // The phone updates in the evening and meets the shared copy: the update's own changes are not taken for a grown-up's.
  const b = rules.sanitize(clone(old), at(TUE, '18:00')).state;
  const both = mergeInto(b, sharedOf(old), sharedOf(a), at(TUE, '18:00'));
  assert.deepEqual([both.notes, both.state.settings.focus.paidPerDay, both.state.goals.list.map((g) => g.id), both.state.tasks.find((t) => t.id === 'swim').active,
    goal(both.state, 'g-chess').count.puzzles.to, goal(both.state, 'g-chess').count.games.to], [[], 3, ['g-piano', 'g-violin', 'g-chess'], false, 1000, 200]);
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
  assert.deepEqual([state.shop.set, g.name, g.ladder, g.steps, g.count, state.goals.lichess], [30, 'Chess: puzzles and games', false, [], TENTHS, null]);
  assert.deepEqual([news(state), state.goals.list.map((x) => x.id)], [[], ['g-piano', 'g-violin', 'g-chess', 'g-swim']], 'a rating he was going to be told about is not told');
  assert.deepEqual(sharedOf(rules.sanitize(clone(old), at(WED)).state).goals, sharedOf(state).goals, 'the same on every device');
  checkInvariants(state, at(TUE));
  // One that a grown-up gave other steps stays as it is, and one that was taken off does not come back.
  const edited = clone(old);
  edited.goals.list.find((x) => x.id === 'g-chess').steps[0].text = 'Win a game at the club';
  assert.deepEqual([goal(rules.sanitize(edited, at(TUE)).state, 'g-chess').ladder, goal(rules.sanitize(edited, at(TUE)).state, 'g-chess').count], [true, undefined]);
  const gone = clone(old);
  gone.goals.list = gone.goals.list.filter((x) => x.id !== 'g-chess');
  assert.deepEqual(rules.sanitize(gone, at(TUE)).state.goals.list.map((x) => x.id), ['g-piano', 'g-violin', 'g-swim']);
  // An app that never had the goals gets the chess goal that counts straight away.
  const older = clone(setup());
  older.shop.set = 20;
  delete older.goals;
  assert.deepEqual(goal(rules.sanitize(older, at(TUE)).state, 'g-chess').count, TENTHS);
});

test('goals: putting the swimming goal back does not swallow a chess number that was about to be told', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  rules.markDelivered(state);
  ok(removeGoal(state, { goalId: 'g-swim' }));
  // As after two devices joined what Lichess said: more is counted than he was told about.
  state.goals.lichess = { for: 'knight_rider', days: { [MON]: { g: 0, p: 600 } }, on: MON };
  ok(addCountGoal(state, { what: 'swim', now: at(TUE) }));
  assert.deepEqual([news(state), goal(state, 'g-chess').count.puzzles.told], [['Chess: puzzles and games: 500 puzzles solved!'], 500], 'it is told, not dropped');
  // A chess goal that is put back is quiet about what was solved before it was there.
  ok(removeGoal(state, { goalId: 'g-chess' }));
  ok(rules.markDelivered(state));
  ok(addCountGoal(state, { now: at(TUE, '11:00') }));
  assert.deepEqual([news(state), goal(state, 'g-chess').count.puzzles.told], [[], 500]);
});

test('goals: a rating goal does not become a second goal that counts puzzles', () => {
  const old = clone(started());
  old.shop.set = 21;
  const own = { ...clone(old.goals.list.find((g) => g.id === 'g-chess')), id: 'g-other', name: 'Chess: what I do' };
  Object.assign(old.goals.list.find((g) => g.id === 'g-chess'), { name: 'Chess rating 1300', ladder: true, count: undefined,
    steps: [850, 900].map((n, i) => ({ id: 's' + (i + 1), text: 'Reach ' + n, order: i + 1, doneOn: null })) });
  delete old.goals.list.find((g) => g.id === 'g-chess').count;
  old.goals.list.push(own);
  const once = rules.sanitize(clone(old), at(TUE)).state;
  const twice = rules.sanitize(clone(once), at(TUE));
  assert.deepEqual([twice.notes, sharedOf(twice.state).goals], [[], sharedOf(once).goals], 'put right once, it stays as it is');
  assert.deepEqual(once.goals.list.filter((g) => g.count && g.count.puzzles).map((g) => g.id), ['g-other']);
});

test('goals: the chess goal can be taken off and put back, and there is only ever one', () => {
  const state = started();
  ok(rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now: at(MON) }));
  bad(addCountGoal(state, { now: at(TUE) }), 'there');
  ok(countLichess(state, { names: ['knight_rider'], byDay: { [MON]: { games: 2, solved: 520 } }, now: at(TUE) }));
  ok(rules.markDelivered(state));
  ok(removeGoal(state, { goalId: 'g-chess' }));
  const back = ok(addCountGoal(state, { now: at(WED) })).goal;
  assert.deepEqual([back.id, back.name, back.taskId, back.count, back.steps], ['g-chess', 'Chess: puzzles and games', 'chess', { puzzles: { to: 9000, told: 500, by: 0 }, games: { to: 350, told: 0, by: 0 } }, []]);
  assert.deepEqual([news(state), seen(state, 'g-chess', at(WED)).meters.map((m) => m.have)], [[], [520, 2]], 'what he did before it came back counts, and is not news');
  // Damaged numbers are put right, and a second goal that counts becomes an ordinary one.
  const odd = clone(state);
  odd.goals.list[2].count = { puzzles: { to: 7, told: 50000, by: 'some' }, games: 'many' };
  odd.goals.list.push({ ...clone(odd.goals.list[2]), id: 'G0050', name: 'Twice' });
  odd.goals.lichess.days = { [MON]: { g: 2, p: 520 }, soon: { g: 1, p: 1 }, [TUE]: { g: -1, p: 'lots' }, [WED]: 7 };
  const put = rules.sanitize(odd, at(WED)).state;
  assert.deepEqual([put.goals.list[2].count, put.goals.list[3].count, put.goals.lichess.days], [TENTHS, undefined, { [MON]: { g: 2, p: 520 } }]);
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
  thousand(first);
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
    assert.deepEqual([d.state.goals.list.map((g) => g.id), seen(d.state, 'g-violin').done], [['g-piano', 'g-violin', 'g-chess', 'g-swim'], 2]);
    assert.deepEqual(goal(d.state, 'g-chess').count, { puzzles: { to: 500, told: 100, by: 0 }, games: { to: 100, told: 10, by: 9, week: { of: MON, n: 9 } } });
  }
  // Two devices that both had the update before they met agree from the start.
  const a = clone(setup());
  a.shop.set = 20;
  const pair = family(rules.sanitize(a, at(MON, '09:00')).state);
  settle(pair.cloud, pair.devices, at(MON, '09:05'));
  assert.equal(pair.devices[0].state.goals.list.length, 4);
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
  assert.deepEqual([put.goals.year, put.goals.list.map((g) => g.id), put.goals.plan, put.goals.lichess], [2027, ['g-piano', 'g-violin', 'g-chess', 'g-swim'], null, null]);
  assert.deepEqual(put.goals.list[0].steps.map((s) => [s.id, s.order, s.doneOn]).slice(9), [['s10', 10, null], ['S0099', 11, null]]);
  assert.deepEqual([put.goals.list[1].icon, put.goals.list[1].by, put.goals.list[1].taskId, put.goals.list[1].ladder, put.goals.list[1].on], ['🎯', 'parent', null, false, MON]);
  assert.ok(put.meta.seq >= 99, 'the counter is past every id in use');
  for (const goals of ['none', 7, []]) {
    const broken = rules.sanitize({ ...clone(state), goals }, at(TUE));
    assert.deepEqual([broken.state.goals, broken.notes], [{ year: null, list: [], plan: null, lichess: null, month: null }, ['The goals were not valid and were cleared.']]);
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
