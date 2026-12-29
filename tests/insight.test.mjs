import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as insight from '../js/insight.js';
import * as backup from '../js/backup.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, THU, FRI, SAT, SUN, at, plus, ok, setup, brush, music, focusSession, checkInvariants,
} from './kit.test.mjs';

test('history: plain lines, newest first, one picture each', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(music(state, 'piano', 'solo', at(MON, '16:00'), 5));
  const third = ok(music(state, 'violin', 'solo', at(MON, '16:15')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:30') }));
  ok(rules.grownupBonus(state, { amount: 20, reason: 'Carried the shopping in', now: at(MON, '17:00') }));
  const ticket = ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '17:10') })).ticket;
  ok(shop.buy(state, { rewardId: 'hat-crown', now: at(MON, '17:11') }));
  ok(shop.handBack(state, { ticketId: ticket.id, by: 'child', now: at(MON, '17:30') }));
  const maths = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '17:40') }));
  ok(rules.approve(state, { tickId: maths.tickId, now: at(MON, '17:50') }));
  ok(rules.setHow(state, { tickId: third.tickId, how: 'reminded', now: at(MON, '19:30') }));
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'play', day: MON, by: 'parent', now: at(TUE, '08:00') }));
  const chess = state.ledger.find((e) => e.taskId === 'chess');
  ok(rules.correctEntry(state, { ledgerId: chess.id, reason: 'twice', now: at(TUE, '08:05') }));
  const eng = ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(TUE, '16:00') }));
  ok(rules.notYet(state, { tickId: eng.tickId, note: 'Finish the last line', now: at(TUE, '18:00') }));

  const lines = rules.history(state, {});
  assert.deepEqual(lines.map((l) => [l.icon, l.text, l.amount]), [
    ['⏳', 'English homework: not yet. No coins this time. "Finish the last line"', 0],
    ['✏️', 'Grown-up correction: Play a game of chess. Counted twice', -10],
    ['🤝', 'Play with Alex: Added by a grown-up', 10],
    ['✏️', "Play violin: Changed to 'with a reminder' by a grown-up", 0],
    ['🔢', 'Maths homework: checked by a grown-up', 20],
    ['↩️', 'Handed back: Choose the music in the car', 30],
    ['🎩', 'Hat: Crown', -30],
    ['🎟️', 'Ticket: Choose the music in the car', -30],
    ['🎁', 'Surprise from a grown-up: Carried the shopping in', 20],
    ['♟️', 'Play a game of chess', 10],
    ['🎻', 'Play violin', 15],
    ['🎹', 'Play piano (mini)', 10],
    ['🪥', 'Brush teeth (morning)', 10],
  ]);
  for (const l of lines) {
    assert.deepEqual(Object.keys(l), ['id', 'at', 'day', 'icon', 'text', 'amount', 'type', 'sub']);
    assert.match(l.id, /^L\d{6}$/);
    assert.ok(!Number.isNaN(new Date(l.at).getTime()));
  }
  assert.equal(lines.reduce((s, l) => s + l.amount, 0), rules.wallet(state).balance, 'the visible lines add up to the wallet');
  assert.equal(lines[2].day, MON, 'the day a line is for can differ from the day it was logged');
  assert.deepEqual(rules.history(state, { limit: 3 }).map((l) => l.id), lines.slice(0, 3).map((l) => l.id));
  assert.equal(rules.history(state).length, 13, 'the options are optional');
  checkInvariants(state, at(TUE, '18:00'), []);
});

test('history: the other bonus lines, and nothing of an undone tap', () => {
  const state = setup({ gentle: true, day: SAT });
  ok(brush(state, 'brush-am', 'solo', at(SAT, '08:00')));
  ok(brush(state, 'brush-pm', 'solo', at(SAT, '18:00'))); // sunny, All done
  const oops = ok(rules.completeTask(state, { taskId: 'chess', now: at(SAT, '18:10') }));
  ok(rules.undoTick(state, { tickId: oops.tickId, now: at(SAT, '18:12') }));
  ok(rules.graduateTask(state, { taskId: 'play', now: at(SAT, '18:20') }));
  const texts = rules.history(state, {}).map((l) => l.text);
  assert.deepEqual(texts, [
    'Graduation gift: Play with Alex is now something you just do',
    'All done bonus: every must-do ticked',
    'Brush teeth (bedtime)',
    'Brush teeth (morning)',
  ]);
  for (let i = 1; i <= 4; i += 1) {
    const day = addDays(SAT, i);
    ok(rules.tick(state, at(day, '06:50')));
    ok(brush(state, 'brush-am', 'reminded', at(day, '07:10')));
    ok(brush(state, 'brush-pm', 'reminded', at(day, '18:00')));
    if (i >= 2) { // Monday to Wednesday: school days, with no homework set
      ok(rules.skipTask(state, { taskId: 'maths', reason: 'none-set', now: at(day, '18:05') }));
      ok(rules.skipTask(state, { taskId: 'english', reason: 'none-set', now: at(day, '18:06') }));
    }
  }
  const chest = rules.history(state, {}).find((l) => l.sub === 'sunChest');
  assert.deepEqual([chest.icon, chest.text, chest.amount], ['🌞', 'Sun chest: 5 sunny days', 30]);
});

test('history: a renamed task keeps its old name in the lines already written', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.saveTask(state, { task: { id: 'chess', name: 'Chess with Grandad' }, now: at(MON, '15:05') }));
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(TUE, '15:00') }));
  assert.deepEqual(rules.history(state, {}).map((l) => l.text), ['Chess with Grandad', 'Play a game of chess']);
  assert.equal(state.ledger[0].amount, 10, 'and the amount paid never changes');
});

test('delivery: what arrived while he was away comes once, oldest first, with plain labels', () => {
  const state = setup();
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  const eng = ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(MON, '16:10') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:20') }));
  assert.equal(rules.delivery(state).count, 0, 'his own taps are not news to him');

  // That evening, behind the PIN.
  ok(rules.notYet(state, { tickId: eng.tickId, now: at(MON, '20:00') }));
  ok(rules.grownupBonus(state, { amount: 20, reason: 'started', now: at(MON, '20:01') }));
  ok(rules.completeTask(state, { taskId: 'brush-am', day: MON, how: 'solo', by: 'parent', now: at(MON, '20:02') }));
  const chess = state.ledger.find((e) => e.taskId === 'chess');
  ok(rules.correctEntry(state, { ledgerId: chess.id, reason: 'mistake', now: at(MON, '20:03') }));
  // Overnight the maths coins land by themselves.
  ok(rules.tick(state, at(TUE, '07:00')));

  const d = rules.delivery(state);
  assert.equal(d.count, 5);
  assert.deepEqual(d.items.map((i) => [i.kind, i.text, i.amount]), [
    ['notYet', 'English homework from yesterday: not yet. No coins this time.', 0],
    ['bonus', 'Surprise from a grown-up: Started without being asked', 20],
    ['added', 'Brush teeth (morning): Added by a grown-up', 10],
    ['correction', 'Grown-up correction: Play a game of chess. Tapped by mistake', -10],
    ['auto', 'Maths homework: your coins have landed', 20],
  ]);
  assert.equal(d.coins, 40);
  assert.deepEqual(d.events.filter((e) => e.type === 'earn' || e.type === 'bonus').map((e) => [e.type, e.amount]), [['bonus', 20], ['earn', 10], ['earn', 20]]);
  assert.deepEqual([...new Set(d.events.map((e) => e.type))].sort(), ['bonus', 'earn', 'egg'], 'an egg that came while he was away is there when he is back; floors are not mentioned');
  assert.ok(d.items.every((i) => typeof i.icon === 'string' && i.icon.length > 0));
  assert.deepEqual(rules.delivery(state), d, 'asking does not use it up');

  const before = JSON.stringify(state.ledger);
  ok(rules.markDelivered(state));
  assert.deepEqual(rules.delivery(state), { count: 0, coins: 0, items: [], events: [] });
  assert.equal(JSON.stringify(state.ledger), before, 'marking it delivered moves no coins');
  ok(rules.tick(state, at(TUE, '07:05')));
  assert.equal(rules.delivery(state).count, 0, 'and it is not delivered twice');
  // Later news is delivered on its own.
  ok(rules.grownupBonus(state, { amount: 10, reason: 'truth', now: at(TUE, '12:00') }));
  assert.deepEqual(rules.delivery(state).items.map((i) => i.text), ['Surprise from a grown-up: Told the truth']);
  checkInvariants(state, at(TUE, '12:00'), []);
});

test('delivery: "not yet" on the same day says to have another go', () => {
  const state = setup();
  const r = ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.notYet(state, { tickId: r.tickId, note: 'Check question 4', now: at(MON, '16:30') }));
  assert.deepEqual(rules.delivery(state).items.map((i) => i.text), ['Maths homework: not yet. Have another go. "Check question 4"']);
  assert.equal(rules.delivery(state).coins, 0);
});

test('delivery: an approval can bring a bonus with it, and both are delivered', () => {
  const state = setup({ gentle: true });
  ok(rules.saveSettings(state, { patch: { autoApprove: false, sunnyThreshold: 2 }, now: at(MON, '07:00') }));
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(brush(state, 'brush-pm', 'solo', at(MON, '18:00')));
  ok(rules.skipTask(state, { taskId: 'maths', reason: 'tired', now: at(MON, '18:05') }));
  ok(rules.skipTask(state, { taskId: 'english', reason: 'tired', now: at(MON, '18:06') }));
  ok(rules.markDelivered(state));
  // On Tuesday a grown-up adds the two homeworks he had in fact done: Monday's All done completes.
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.completeTask(state, { taskId: 'maths', day: MON, how: 'solo', by: 'parent', now: at(TUE, '20:00') }));
  ok(rules.completeTask(state, { taskId: 'english', day: MON, how: 'reminded', by: 'parent', now: at(TUE, '20:01') }));
  const d = rules.delivery(state);
  assert.deepEqual(d.items.map((i) => [i.kind, i.amount]), [['added', 20], ['added', 20], ['bonus', 10]]);
  assert.match(d.items[2].text, /All done bonus/);
  assert.equal(d.coins, 50);
});

test('week: the My Week grid, one row a task and one cell a day', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '16:00') }));
  ok(rules.skipTask(state, { taskId: 'english', reason: 'none-set', now: at(MON, '16:05') }));
  ok(music(state, 'piano', 'reminded', at(MON, '16:10')));
  ok(rules.skipTask(state, { taskId: 'violin', reason: 'tired', now: at(MON, '16:30') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '17:00') }));
  ok(focusSession(state, at(MON, '12:00')).result);
  ok(focusSession(state, at(MON, '12:30')).result);
  ok(rules.tick(state, at(TUE, '07:00'))); // maths lands
  ok(brush(state, 'brush-am', 'reminded', at(TUE, '07:10')));
  ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(TUE, '16:00') }));
  const now = at(TUE, '17:00');

  const w = insight.weekView(state, MON, now);
  assert.equal(w.monday, MON);
  assert.equal(w.sunday, SUN);
  assert.equal(w.label, '4 Jan to 10 Jan');
  assert.equal(w.isThisWeek, true);
  assert.deepEqual(w.days.map((d) => d.label), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.deepEqual(w.days.map((d) => d.isToday), [false, true, false, false, false, false, false]);
  assert.deepEqual(w.days.map((d) => d.isFuture), [false, false, true, true, true, true, true]);
  assert.deepEqual(w.days.map((d) => d.sunny), [true, false, false, false, false, false, false]);
  assert.deepEqual(w.days.map((d) => d.recorded), [true, true, false, false, false, false, false]);
  assert.deepEqual(w.rows.map((r) => r.taskId), ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'brush-pm']);
  const row = (id) => w.rows.find((r) => r.taskId === id).cells.map((c) => c.status);
  assert.deepEqual(row('brush-am'), ['solo', 'reminded', 'blank', 'blank', 'blank', 'blank', 'blank']);
  assert.deepEqual(row('maths'), ['reminded', 'blank', 'blank', 'blank', 'blank', 'off', 'off']);
  assert.deepEqual(row('english'), ['skipped', 'pending', 'blank', 'blank', 'blank', 'off', 'off']);
  assert.deepEqual(row('piano'), ['reminded', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank']);
  assert.deepEqual(row('violin'), ['skipped', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank']);
  assert.deepEqual(row('puzzles'), ['off', 'off', 'blank', 'off', 'off', 'blank', 'blank']);
  assert.deepEqual(row('focus'), ['dot', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank']);
  assert.deepEqual(row('chess'), ['dot', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank']);
  const cell = (id, i) => w.rows.find((r) => r.taskId === id).cells[i];
  assert.deepEqual([cell('focus', 0).count, cell('focus', 0).paid], [2, 2]);
  assert.deepEqual([cell('violin', 0).reason, cell('violin', 0).label], ['tired', 'Too tired']);
  assert.equal(cell('english', 0).label, 'Nothing set today');
  assert.equal(cell('brush-am', 4).future, true);
  assert.equal(w.rows.find((r) => r.taskId === 'play').name, 'Play with Alex');
  for (const r of w.rows) {
    assert.equal(r.cells.length, 7);
    for (const c of r.cells) assert.ok(['solo', 'reminded', 'dot', 'pending', 'skipped', 'blank', 'off'].includes(c.status), 'no crosses, no red');
  }

  // The summary: sunny days, solo stars, coins earned and spent, beside his own last week.
  assert.deepEqual(w.summary, { sunnyDays: 1, soloStars: 2, earned: 85, spent: 0, ticks: 6, focusSessions: 2, opens: null, looks: null, recorded: 2 });
  assert.deepEqual(w.last, { sunnyDays: 0, soloStars: 0, earned: 0, spent: 0, ticks: 0, focusSessions: 0, opens: null, looks: null, recorded: 0 });
  assert.equal(w.hasLast, false);
  assert.equal(w.caption, '1 sunny day this week');
  assert.deepEqual([w.hasPrev, w.hasNext, w.prevMonday, w.nextMonday], [false, false, addDays(MON, -7), addDays(MON, 7)]);
  assert.deepEqual([w.totals.sunnyDays, w.totals.bestRun, w.totals.currentRun, w.totals.showRun], [1, 1, 1, false]);
  assert.deepEqual(w.totals.nextMedal, { n: 10, toGo: 9 });
  // Any day of the week, or no day at all, gives the same week.
  assert.equal(insight.weekView(state, THU, now).monday, MON);
  assert.equal(insight.weekView(state, null, now).monday, MON);
  assert.equal(insight.weekView(state, 'whenever', now).monday, MON);
});

test('week: paging back through earlier weeks, with coins earned and spent beside last week', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.grownupBonus(state, { amount: 30, reason: 'truth', now: at(WED, '10:00') }));
  const next = addDays(MON, 7);
  ok(rules.tick(state, at(next, '07:00')));
  ok(shop.buy(state, { rewardId: 'r-music', now: at(next, '10:00') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(next, '10:05') }));
  const now = at(next, '11:00');
  const cur = insight.weekView(state, next, now);
  assert.deepEqual([cur.summary.earned, cur.summary.spent], [10, 30]);
  assert.deepEqual([cur.last.earned, cur.last.spent, cur.last.soloStars], [40, 0, 1]);
  assert.deepEqual([cur.hasPrev, cur.hasNext, cur.hasLast, cur.isThisWeek], [true, false, true, true]);
  const prev = insight.weekView(state, cur.prevMonday, now);
  assert.equal(prev.monday, MON);
  assert.deepEqual([prev.hasPrev, prev.hasNext, prev.isThisWeek], [false, true, false]);
  assert.equal(prev.rows.find((r) => r.taskId === 'brush-am').cells[0].status, 'solo');
  assert.ok(prev.days.every((d) => !d.isFuture && !d.isToday));
  // A hand-back takes the spending off again.
  const ticket = state.shop.tickets[0];
  ok(shop.handBack(state, { ticketId: ticket.id, by: 'child', now: at(next, '11:05') }));
  assert.equal(insight.weekView(state, next, now).summary.spent, 0);
});

test('week: a task that was switched off still shows its row in the weeks it was ticked', () => {
  const state = setup();
  ok(music(state, 'piano', 'solo', at(MON, '16:00')));
  ok(rules.setTaskActive(state, { taskId: 'piano', active: false, now: at(MON, '17:00') }));
  ok(rules.setTaskActive(state, { taskId: 'violin', active: false, now: at(MON, '17:00') }));
  const w = insight.weekView(state, MON, at(MON, '18:00'));
  assert.ok(w.rows.some((r) => r.taskId === 'piano'));
  assert.ok(!w.rows.some((r) => r.taskId === 'violin'));
  assert.ok(!insight.weekView(state, addDays(MON, 7), at(addDays(MON, 8), '09:00')).rows.some((r) => r.taskId === 'piano'));
});

test('digest: what he did, what he did by himself, the "not today" reasons, and one sentence to say out loud', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'reminded', at(MON, '07:10')));
  ok(music(state, 'violin', 'solo', at(MON, '16:00')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'reminded', now: at(MON, '16:20') }));
  ok(rules.skipTask(state, { taskId: 'english', reason: 'tricky', now: at(MON, '16:30') }));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '17:00') }));
  ok(focusSession(state, at(MON, '12:00')).result);
  const d = insight.digest(state, MON);
  assert.equal(d.day, MON);
  assert.equal(d.dayName, 'Monday');
  assert.deepEqual(d.did.map((x) => [x.taskId, x.status]), [['brush-am', 'reminded'], ['maths', 'pending'], ['violin', 'solo'], ['focus', 'dot'], ['chess', 'dot']]);
  assert.deepEqual(d.solo.map((x) => x.name), ['Play violin']);
  assert.deepEqual(d.reminded.map((x) => x.taskId), ['brush-am', 'maths']);
  assert.deepEqual(d.waiting.map((x) => x.taskId), ['maths']);
  assert.deepEqual(d.skipped, [{ taskId: 'english', name: 'English homework', icon: '✏️', reason: 'tricky', label: 'Too tricky' }]);
  assert.equal(d.focusSessions, 1);
  assert.equal(d.coins, 45);
  assert.equal(d.sunny, true);
  assert.match(d.sentence, /^You played the violin (without anyone asking\. I noticed\.|by yourself\. That took remembering\.)$/);

  // Only reminded ticks: the sentence thanks him for saying so.
  const honest = setup();
  ok(brush(honest, 'brush-am', 'reminded', at(MON, '07:10')));
  assert.equal(insight.digest(honest, MON).sentence, 'You brushed your teeth this morning today, and you said straight out that you had a reminder. Thank you for that.');
  // Only a fun tile, with the playmate's name.
  const fun = setup();
  ok(rules.completeTask(fun, { taskId: 'play', now: at(MON, '15:00') }));
  assert.equal(insight.digest(fun, MON).sentence, 'You played with Alex today. I liked seeing that.');
  // A custom task has no ready-made words.
  const custom = setup();
  const made = ok(rules.saveTask(custom, { task: { name: 'Feed the cat', coins: 10 }, now: at(MON, '08:00') }));
  ok(rules.completeTask(custom, { taskId: made.task.id, how: 'solo', now: at(MON, '08:05') }));
  assert.match(insight.digest(custom, MON).sentence, /^You did "Feed the cat" /);
  // Nothing at all: nothing to say, and no blame.
  const quiet = insight.digest(setup(), MON);
  assert.deepEqual([quiet.did, quiet.solo, quiet.skipped, quiet.coins, quiet.sunny], [[], [], [], 0, false]);
  assert.match(quiet.sentence, /No need to mention it/);
  for (const text of [d.sentence, quiet.sentence]) assert.ok(!/genius|best ever|\u2014/.test(text));
});

test('flags: a fresh, healthy setup raises none', () => {
  const state = setup();
  assert.deepEqual(insight.flags(state, at(MON, '09:00')), []);
  const before = setup({ starter: false });
  before.meta.setupDone = false;
  assert.deepEqual(insight.flags(before, at(MON, '09:00')), [], 'nothing before setup is finished');
});

test('flags: after a fortnight away nothing is called hard and the shop raises no alarm', () => {
  const state = setup();
  for (let i = 0; i < 3; i += 1) {
    ok(rules.tick(state, at(addDays(MON, i), '07:00')));
    ok(brush(state, 'brush-am', 'solo', at(addDays(MON, i), '07:10')));
  }
  const back = addDays(MON, 21);
  ok(rules.tick(state, at(back, '09:00')));
  const kinds = insight.flags(state, at(back, '09:00')).map((f) => f.kind);
  assert.deepEqual(kinds, ['backup'], 'only the backup reminder: no "finding it hard", no economy warning');
  // A rest day is not held against a task either.
  const ill = setup();
  for (let i = 0; i < 15; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(ill, at(day, '07:00')));
    ok(rules.completeTask(ill, { taskId: 'chess', now: at(day, '10:00') }));
    if (i >= 8) ok(brush(ill, 'brush-am', 'solo', at(day, '07:10')));
    else ok(rules.setRestDay(ill, { day, on: true, now: at(day, '20:00') }));
  }
  const now = at(addDays(MON, 14), '20:30');
  const row = insight.taskStats(ill, now).find((r) => r.taskId === 'brush-am');
  assert.deepEqual([row.done14, row.of14], [7, 7]);
  assert.ok(!insight.flags(ill, now).some((f) => f.kind === 'hard' && f.taskId === 'brush-am'));
});

test('flags: the backup reminder appears 14 days after the last export', () => {
  const state = setup();
  assert.ok(!insight.flags(state, at(addDays(MON, 13), '09:00')).some((f) => f.kind === 'backup'));
  ok(rules.tick(state, at(addDays(MON, 14), '09:00')));
  let f = insight.flags(state, at(addDays(MON, 14), '09:00')).find((x) => x.kind === 'backup');
  assert.match(f.text, /no backup yet/);
  backup.exportData(state, at(addDays(MON, 14), '10:00'));
  assert.ok(!insight.flags(state, at(addDays(MON, 14), '10:01')).some((x) => x.kind === 'backup'));
  assert.ok(!insight.flags(state, at(addDays(MON, 28), '10:01')).some((x) => x.kind === 'backup'), 'exactly 14 days is not "older than 14"');
  f = insight.flags(state, at(addDays(MON, 29), '10:01')).find((x) => x.kind === 'backup');
  assert.match(f.text, /15 days ago/);
});

test('flags: "finding it hard" after three "Too tricky" in 14 days, or under half done over 14 days', () => {
  const state = setup();
  for (let i = 0; i < 3; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    assert.ok(!insight.flags(state, at(day, '09:00')).some((f) => f.kind === 'hard'));
    ok(rules.skipTask(state, { taskId: 'violin', reason: 'tricky', now: at(day, '16:00') }));
  }
  let hard = insight.flags(state, at(WED, '17:00')).filter((f) => f.kind === 'hard');
  assert.deepEqual(hard.map((f) => f.taskId), ['violin']);
  assert.match(hard[0].text, /"Play violin" was marked "Too tricky" 3 times/);
  assert.match(hard[0].text, /lowering the bar/);
  // "Too tired" does not count as tricky.
  const tired = setup();
  for (let i = 0; i < 5; i += 1) {
    ok(rules.tick(tired, at(addDays(MON, i), '07:00')));
    ok(rules.skipTask(tired, { taskId: 'violin', reason: 'tired', now: at(addDays(MON, i), '16:00') }));
  }
  assert.ok(!insight.flags(tired, at(FRI, '17:00')).some((f) => f.kind === 'hard'));

  // Under half done over 14 days (only once the task has been on for two weeks).
  const low = setup();
  for (let i = 0; i < 15; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(low, at(day, '07:00')));
    ok(brush(low, 'brush-am', 'solo', at(day, '07:10')));
    if (i % 3 === 0) ok(music(low, 'piano', 'solo', at(day, '16:00')));
    if (i < 13) assert.ok(!insight.flags(low, at(day, '20:00')).some((f) => f.kind === 'hard'), `day ${i}`);
  }
  hard = insight.flags(low, at(addDays(MON, 14), '20:00')).filter((f) => f.kind === 'hard');
  assert.ok(hard.some((f) => f.taskId === 'piano'));
  assert.ok(!hard.some((f) => f.taskId === 'brush-am'));
  assert.match(hard.find((f) => f.taskId === 'piano').text, /"Play piano" was done on \d+ of its last \d+ days/);
  assert.ok(!hard.some((f) => f.taskId === 'focus'), 'the focus timer is never flagged as hard');
});

test('flags: "ready to graduate" after 10 weeks on, done on 80% of its days, 16 of the last 20 by himself', () => {
  const state = setup();
  const play = (from, to, how) => {
    for (let i = from; i < to; i += 1) {
      const day = addDays(MON, i);
      ok(rules.tick(state, at(day, '07:00')));
      if (i % 10 !== 9) ok(brush(state, 'brush-am', how(i), at(day, '07:10'))); // nine days in ten
    }
  };
  play(0, 69, () => 'solo');
  assert.ok(!insight.flags(state, at(addDays(MON, 68), '20:00')).some((f) => f.kind === 'graduate'), 'not before 10 weeks');
  play(69, 71, () => 'solo');
  const now = at(addDays(MON, 70), '20:00');
  const grad = insight.flags(state, now).filter((f) => f.kind === 'graduate');
  assert.deepEqual(grad.map((f) => f.taskId), ['brush-am']);
  assert.match(grad[0].text, /"Brush teeth \(morning\)" looks ready to graduate/);
  assert.match(grad[0].text, /20 of the last 20 by himself/);
  const stats = insight.taskStats(state, now).find((r) => r.taskId === 'brush-am');
  assert.ok(stats.pct10 >= 80);
  assert.deepEqual(stats.lastTwenty, { count: 20, solo: 20 });
  // Graduation is never automatic: the flag is only a suggestion.
  assert.equal(state.tasks.find((t) => t.id === 'brush-am').stage, 'earning');

  // If five of the last twenty needed a reminder, it is not ready yet.
  play(71, 77, () => 'reminded');
  assert.ok(!insight.flags(state, at(addDays(MON, 76), '20:00')).some((f) => f.kind === 'graduate'));
  // Once graduated the flag is gone.
  play(77, 100, () => 'solo');
  assert.ok(insight.flags(state, at(addDays(MON, 99), '20:00')).some((f) => f.kind === 'graduate'));
  ok(rules.graduateTask(state, { taskId: 'brush-am', now: at(addDays(MON, 99), '20:01') }));
  assert.ok(!insight.flags(state, at(addDays(MON, 99), '20:02')).some((f) => f.kind === 'graduate'));
});

test('flags: the economy warnings, a note above 60 surprise coins in a week, and a note for very long lists', () => {
  const state = setup();
  for (const id of ['r-music', 'r-story', 'r-game', 'r-show']) ok(shop.setRewardActive(state, { rewardId: id, active: false }));
  let f = insight.flags(state, at(MON, '09:00'));
  assert.deepEqual(f.map((x) => x.kind), ['economy']);
  assert.match(f[0].text, /100 coins or less/);
  ok(shop.setRewardActive(state, { rewardId: 'r-music', active: true }));

  ok(rules.grownupBonus(state, { amount: 30, reason: 'truth', now: at(MON, '10:00') }));
  ok(rules.grownupBonus(state, { amount: 30, reason: 'started', now: at(TUE, '10:00') }));
  assert.ok(!insight.flags(state, at(TUE, '10:01')).some((x) => x.kind === 'bonus'), '60 is not above 60');
  ok(rules.grownupBonus(state, { amount: 10, reason: 'helped', now: at(WED, '10:00') }));
  f = insight.flags(state, at(WED, '10:01')).filter((x) => x.kind === 'bonus');
  assert.equal(f.length, 1);
  assert.match(f[0].text, /70 coins this week/);
  assert.ok(!insight.flags(state, at(addDays(MON, 7), '10:00')).some((x) => x.kind === 'bonus'), 'a new week starts the count again');

  const all = setup({ all: true });
  assert.ok(insight.flags(all, at(MON, '09:00')).some((x) => x.kind === 'busy'), 'eleven must-dos on a school day is a long list');
  assert.ok(!insight.flags(setup(), at(MON, '09:00')).some((x) => x.kind === 'busy'));
  for (const x of insight.flags(all, at(MON, '09:00'))) {
    assert.deepEqual(Object.keys(x).slice(0, 3), ['id', 'kind', 'text']);
    assert.ok(x.text.length > 10);
  }
});

test('stats: per-task numbers for the grown-ups\' Week screen', () => {
  const state = setup();
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    if (i !== 2 && i !== 5) ok(brush(state, 'brush-am', i < 3 ? 'solo' : 'reminded', at(day, '07:10')));
    if (i === 1) ok(rules.skipTask(state, { taskId: 'maths', reason: 'none-set', now: at(day, '16:00') }));
    if (i === 3) ok(rules.skipTask(state, { taskId: 'maths', reason: 'tricky', now: at(day, '16:00') }));
    if (i === 0) ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(day, '16:00') }));
  }
  const now = at(SUN, '20:00');
  const stats = insight.taskStats(state, now);
  assert.deepEqual(stats.map((r) => r.taskId), ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'brush-pm']);
  const b = stats.find((r) => r.taskId === 'brush-am');
  assert.deepEqual([b.done4, b.of4, b.pct4, b.done10, b.of10, b.pct10], [5, 7, 71, 5, 7, 71]);
  assert.deepEqual([b.solo, b.reminded, b.soloShare], [2, 3, 40]);
  assert.equal(b.last7.text, '5 of the last 7 days');
  const m = stats.find((r) => r.taskId === 'maths');
  assert.deepEqual([m.done4, m.of4, m.pct4], [1, 4, 25], 'five school days, less the one with nothing set');
  assert.deepEqual(m.skips, { tired: 0, tricky: 1, 'no-time': 0, 'none-set': 1, 'not-last-night': 0 });
  assert.equal(m.last7.text, '1 of the last 4 scheduled days');
  const p = stats.find((r) => r.taskId === 'puzzles');
  assert.deepEqual([p.of4, p.pct4, p.soloShare], [2, 0, null], 'Wednesday and Saturday; today (Sunday) is not over yet');
  // Today counts only once it is ticked.
  ok(rules.tick(state, at(addDays(MON, 7), '07:00')));
  const early = insight.taskStats(state, at(addDays(MON, 7), '07:05')).find((r) => r.taskId === 'brush-am');
  assert.deepEqual([early.done4, early.of4], [5, 7]);
  // The grid carries the same numbers on each row.
  const w = insight.weekView(state, MON, now);
  assert.equal(w.rows.find((r) => r.taskId === 'brush-am').stats.pct4, 71);
  assert.equal(plus(now, 1) > now, true);
});

test('week line: says what is worth a look, at most two tasks, and nothing before there are three days to go by', () => {
  const state = setup();
  assert.match(insight.weekLine(state, at(MON, '18:00')).text, /too early/);
  // Brushing every morning, piano once in five days, violin never.
  for (const day of [MON, TUE, WED, THU, FRI]) {
    ok(rules.tick(state, at(day, '06:50')));
    ok(brush(state, 'brush-am', 'solo', at(day, '07:10')));
    ok(brush(state, 'brush-pm', 'solo', at(day, '18:10')));
    for (const taskId of ['maths', 'english']) ok(rules.completeTask(state, { taskId, how: 'solo', now: at(day, '16:00') }));
  }
  ok(music(state, 'piano', 'solo', at(FRI, '16:30')));
  const line = insight.weekLine(state, at(FRI, '18:30'));
  assert.equal(line.ok, false);
  assert.ok(line.taskIds.length <= 2 && line.taskIds.includes('piano'), JSON.stringify(line));
  assert.match(line.text, /^Worth a look: .*Play piano \(1 of the last/);
  assert.ok(!/brush|homework/i.test(line.text));
});

test('week: a card for one date is in the week of that date only', () => {
  const state = setup();
  const card = ok(rules.saveTask(state, { task: { name: 'Thank you card', repeat: { type: 'once', date: MON } }, now: at(MON, '08:00') })).task;
  const shown = (day) => insight.weekView(state, day, at(addDays(MON, 21), '09:00')).rows.some((r) => r.taskId === card.id);
  assert.deepEqual([shown(MON), shown(addDays(MON, 21))], [true, false]);
});

test('insight: days on which "Outside time" never showed up are not held against him', () => {
  const state = setup({ tasksOn: ['brush-am', 'brush-pm', 'chess', 'play', 'piano', 'outside'] });
  for (let i = 0; i < 16; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    ok(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', already: true, now: at(day, '07:10') }));
    ok(rules.completeTask(state, { taskId: 'chess', now: at(day, '16:00') }));
    if (i % 4 === 0) {                                     // it shows up on these days only
      ok(rules.completeTask(state, { taskId: 'play', now: at(day, '16:10') }));
      if (i) ok(rules.completeTask(state, { taskId: 'outside', how: 'solo', now: at(day, '17:00') }));
    }
  }
  const now = at(addDays(MON, 15), '19:00');
  const row = insight.taskStats(state, now).find((r) => r.taskId === 'outside');
  assert.deepEqual([row.done10, row.of10], [3, 4]);
  assert.ok(!insight.flags(state, now).some((f) => f.taskId === 'outside'));
  const cells = insight.weekView(state, MON, now).rows.find((r) => r.taskId === 'outside').cells.map((c) => c.status);
  assert.deepEqual(cells, ['blank', 'off', 'off', 'off', 'solo', 'off', 'off']);
});

test('insight: Week and Home agree about a card that is on for a few days of the week', () => {
  const state = setup({ tasksOn: ['brush-am', 'puzzles', 'chess', 'bed'] });
  for (let i = 0; i < 16; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    ok(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', already: true, now: at(day, '07:10') }));
  }
  const now = at(addDays(MON, 15), '19:00');               // a Tuesday: only Saturday and Sunday in the last 7 days
  const line = insight.weekLine(state, now);
  assert.deepEqual([line.ok, line.taskIds], [false, ['puzzles']]);
  assert.match(line.text, /\(0 of the last \d scheduled days\)/);
  const hard = insight.flags(state, now).filter((f) => f.kind === 'hard').map((f) => f.taskId);
  assert.deepEqual(hard, ['puzzles'], 'the Fun shelf is his to use or not');
});
