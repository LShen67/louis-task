import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import { createState, taskLibrary } from '../js/defaults.js';
import {
  MON, TUE, at, ok, setup, brush, music, focusSession, checkInvariants,
} from './kit.test.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
const now = at(TUE, '09:00');

/** A played state: ticks of every kind, a waiting homework, a ticket, a wish, a hat, a running timer. */
function played() {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(music(state, 'piano', 'solo', at(MON, '16:10')));
  ok(focusSession(state, at(MON, '12:00')).result);
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.skipTask(state, { taskId: 'violin', reason: 'tired', now: at(MON, '17:00') }));
  ok(rules.grownupBonus(state, { amount: 30, reason: 'truth', now: at(MON, '17:30') }));
  ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '17:40') }));
  ok(shop.buy(state, { rewardId: 'hat-party', now: at(MON, '17:41') }));
  ok(shop.addWish(state, { icon: '🛹', text: 'Skate park', now: at(MON, '17:45') }));
  ok(shop.setGoal(state, { rewardId: 'r-book' }));
  ok(rules.tick(state, at(TUE, '06:45')));
  ok(rules.completeTask(state, { taskId: 'english', how: 'solo', now: at(TUE, '08:00') }));
  ok(rules.startTimer(state, { taskId: 'violin', now: at(TUE, '08:30') }));
  return state;
}

test('sanitize: a good document is left exactly as it is, with no notes', () => {
  for (const state of [createState(at(MON)), setup(), setup({ gentle: true }), played()]) {
    const before = clone(state);
    const r = rules.sanitize(state, now);
    assert.equal(r.state, state, 'repaired in place');
    assert.deepEqual(r.notes, []);
    assert.deepEqual(clone(r.state), before);
    assert.equal(JSON.stringify(r.state), JSON.stringify(before), 'even the order of the fields is kept');
  }
});

test('sanitize: the 10-coin floor: every task is raised to at least 10 and to a multiple of 5, with a note each', () => {
  const state = played();
  const by = (id) => state.tasks.find((t) => t.id === id);
  by('maths').coins = 5;
  by('english').coins = 0;
  by('piano').coins = -15;
  by('violin').coins = 12;
  by('chess').coins = 'ten';
  by('play').coins = null;
  delete by('puzzles').coins;
  by('brush-am').coins = 7.5;
  by('brush-pm').coinsNext = 2;
  by('brush-pm').coinsNextFrom = '2027-01-08';
  by('piano').timer.miniCoins = 1;
  const r = rules.sanitize(state, now);
  assert.equal(by('maths').coins, 10);
  assert.equal(by('english').coins, 10);
  assert.equal(by('piano').coins, 10);
  assert.equal(by('violin').coins, 15);
  assert.equal(by('chess').coins, 10);
  assert.equal(by('play').coins, 10);
  assert.equal(by('puzzles').coins, 10);
  assert.equal(by('brush-am').coins, 10);
  assert.equal(by('brush-pm').coinsNext, 10);
  assert.equal(by('piano').timer.miniCoins, 10);
  for (const t of r.state.tasks) {
    assert.ok(t.coins >= 10 && t.coins % 5 === 0, t.id);
    if (t.coinsNext !== null) assert.ok(t.coinsNext >= 10 && t.coinsNext % 5 === 0);
  }
  const text = r.notes.join('\n');
  assert.match(text, /Task "Maths homework": coins changed from 5 to 10/);
  assert.match(text, /Task "English homework": coins changed from 0 to 10/);
  assert.match(text, /Task "Play piano": coins changed from -15 to 10/);
  assert.match(text, /Task "Play violin": coins changed from 12 to 15/);
  assert.match(text, /Task "Play a game of chess": coins changed from ten to 10/);
  assert.match(text, /Task "Chess paper puzzles": coins changed from nothing to 10/);
  assert.match(text, /Task "Brush teeth \(bedtime\)": the coins for later changed from 2 to 10/);
  assert.match(text, /the mini session changed from 1 to 10 coins/);
  assert.equal(r.notes.length, 10, 'one plain note for each thing changed');
  assert.ok(r.notes.every((n) => typeof n === 'string' && n.length > 10 && !n.includes('undefined')));
  checkInvariants(r.state, now, []);
});

test('sanitize: a waiting homework tick and shop prices get the floor too', () => {
  const state = played();
  state.days[TUE].ticks.english[0].coins = 3;
  state.shop.rewards.find((x) => x.id === 'r-music').price = 4;
  state.shop.rewards.find((x) => x.id === 'r-film').price = 151;
  const r = rules.sanitize(state, now);
  assert.equal(state.days[TUE].ticks.english[0].coins, 10);
  assert.equal(state.shop.rewards.find((x) => x.id === 'r-music').price, 10);
  assert.equal(state.shop.rewards.find((x) => x.id === 'r-film').price, 155);
  assert.equal(r.notes.length, 3);
  assert.match(r.notes.join('\n'), /A waiting tick for "English homework" on 2027-01-05: coins changed from 3 to 10/);
  assert.match(r.notes.join('\n'), /Reward "Choose the music in the car": price changed from 4 to 10/);
  // When a grown-up approves it, it pays 10, not 3.
  ok(rules.approveAll(r.state, { now }));
  assert.equal(r.state.ledger[r.state.ledger.length - 1].amount, 10);
});

test('sanitize: unknown tasks are kept, and missing library tasks come back switched off', () => {
  const state = played();
  state.tasks.push({ id: 'trumpet', name: 'Play trumpet', icon: '🎺', kind: 'must', block: 'afternoon', coins: 15, repeat: { type: 'daily' }, active: true, mode: 'trust', stage: 'earning' });
  state.tasks.push({ id: 'mystery', coins: 2, futureField: { keep: 'me' } });
  state.tasks = state.tasks.filter((t) => t.id !== 'read' && t.id !== 'bed');
  state.days[MON].ticks['long-gone-task'] = [{ id: 'K000900', state: 'done', coins: 10, at: at(MON, '10:00').toISOString(), by: 'child', ledgerId: null }];
  const r = rules.sanitize(state, now);
  const trumpet = r.state.tasks.find((t) => t.id === 'trumpet');
  assert.ok(trumpet, 'an unknown task is kept');
  assert.equal(trumpet.active, true);
  assert.equal(trumpet.custom, true);
  assert.deepEqual(trumpet.timer, { type: 'none' });
  assert.equal(trumpet.createdOn, MON);
  const mystery = r.state.tasks.find((t) => t.id === 'mystery');
  assert.ok(mystery);
  assert.equal(mystery.coins, 10);
  assert.equal(mystery.name, 'Task');
  assert.equal(mystery.active, false, 'a task with no switch stays off');
  assert.deepEqual(mystery.futureField, { keep: 'me' }, 'fields the app does not know are kept');
  assert.equal(r.state.tasks.length, 20);
  for (const id of ['read', 'bed']) {
    const t = r.state.tasks.find((x) => x.id === id);
    assert.equal(t.active, false);
    assert.equal(t.name, taskLibrary().find((x) => x.id === id).name);
  }
  assert.deepEqual(r.state.tasks.map((t) => t.order), r.state.tasks.map((_, i) => i + 1));
  assert.ok(r.state.days[MON].ticks['long-gone-task'], 'a tick for a task that is gone is kept as history');
  // The kept unknown task works.
  ok(rules.completeTask(r.state, { taskId: 'trumpet', how: 'solo', now: at(TUE, '16:00') }));
  assert.doesNotThrow(() => rules.dayView(r.state, MON, now));
  checkInvariants(r.state, at(TUE, '16:00'), []);
});

test('sanitize: wrong types everywhere are repaired, and the result always works', () => {
  const state = played();
  state.schema = '1';
  state.meta.seq = 'many';
  state.meta.setupDone = 'yes';
  state.meta.lastSeenDay = 20270105;
  state.meta.lastExportAt = 'last week';
  state.settings.wake = '25:99';
  state.settings.lightsOut = null;
  state.settings.schoolDays = 'weekdays';
  state.settings.sunnyThreshold = 99;
  state.settings.autoApprove = 'on';
  state.settings.focus = { minutes: 'long', lookSeconds: -3, paidPerDay: 40 };
  state.settings.theme = 'neon';
  state.settings.childName = `  ${'S'.repeat(50)}  `;
  state.settings.friendName = 7;
  state.tasks[0].kind = 'chore';
  state.tasks[1].block = 'afterSchool'; // another spelling, read as 'afternoon'
  state.tasks[2].repeat = { type: 'weekdays', days: 'mon' };
  state.tasks[3].timer = { type: 'laser' };
  state.tasks[4].mode = 5;
  state.tasks[5].steps = 'three';
  state.tasks[7].active = 'true';
  state.tasks[8].stage = 'retired';
  state.tasks.push('not a task', null, { name: 'No id' }, { ...clone(state.tasks[0]) });
  state.days['not-a-day'] = { ticks: {} };
  state.days[MON].ticks.chess = 'ticked';
  state.days[MON].skips.violin = { reason: 'bored' };
  state.days[MON].steps = [1, 2];
  state.days[MON].sunny = 'very';
  state.ledger.push({ type: 'treasure', amount: 500 }, { type: 'gift', amount: 12 }, 'entry', { type: 'earn', amount: 'lots', at: 'then', day: 'someday', by: 'me' });
  state.shop.rewards.push({ id: 'hat-top', name: 'Top hat', shelf: 'hat', hatId: 'tophat', price: 30, active: true }, 12);
  state.shop.tickets.push({ name: 'Mystery', price: 'free', state: 'lost' });
  state.shop.wishes.push({ text: '' }, { text: `A pony ${'y'.repeat(50)}`, state: 'maybe' });
  state.shop.goalRewardId = 'r-gone';
  state.monsters.owned.push({ id: 'dragon', name: 'Smaug' }, { id: 'pawnkin', name: 'Twin' });
  state.monsters.companionId = 'dragon';
  state.monsters.eggs = -4;
  state.monsters.floorReached = 400;
  state.monsters.stage = 'big';
  state.monsters.hats = ['party', 'fedora', 'party'];
  state.monsters.wearing = 'fedora';
  state.records = { bestRun: -2, medals: [10, 11, 'gold'] };
  state.timer = { type: 'egg', taskId: 'nothing' };
  state.pin = 'secret';

  const r = rules.sanitize(state, now);
  const s = r.state;
  assert.equal(s.schema, 1);
  assert.equal(s.meta.setupDone, true);
  assert.equal(s.meta.lastSeenDay, TUE);
  assert.equal(s.meta.lastExportAt, null);
  assert.equal(s.settings.wake, '07:00');
  assert.equal(s.settings.lightsOut, '20:00');
  assert.deepEqual(s.settings.schoolDays, [1, 2, 3, 4, 5]);
  assert.equal(s.settings.sunnyThreshold, 5);
  assert.equal(s.settings.autoApprove, true);
  assert.deepEqual(s.settings.focus, { minutes: 20, lookSeconds: 20, paidPerDay: 5 });
  assert.equal(s.settings.theme, 'lagoon');
  assert.equal(s.settings.childName.length, 20);
  assert.equal(s.settings.friendName, '');
  assert.equal(s.tasks.find((t) => t.id === 'brush-am').kind, 'must');
  assert.equal(s.tasks.find((t) => t.id === 'maths').block, 'afternoon');
  assert.deepEqual(s.tasks.find((t) => t.id === 'english').repeat, { type: 'weekdays', days: [1, 2, 3, 4, 5] });
  assert.deepEqual(s.tasks.find((t) => t.id === 'piano').timer, { type: 'music', fullMinutes: 15, miniMinutes: 10, miniCoins: 10 });
  assert.equal(s.tasks.find((t) => t.id === 'violin').mode, 'trust');
  assert.equal(s.tasks.find((t) => t.id === 'puzzles').steps, 0);
  assert.equal(s.tasks.find((t) => t.id === 'chess').active, false);
  assert.equal(s.tasks.find((t) => t.id === 'play').stage, 'earning');
  assert.equal(s.tasks.length, 18, 'the four broken extras are dropped, including the second copy');
  assert.equal(s.days['not-a-day'], undefined);
  assert.equal(s.days[MON].ticks.chess, undefined);
  assert.equal(s.days[MON].skips.violin, undefined);
  assert.equal(s.days[MON].sunny, false);
  assert.ok(s.ledger.every((e) => ['earn', 'bonus', 'gift', 'spend', 'refund', 'undo', 'correction', 'note'].includes(e.type)));
  const odd = s.ledger[s.ledger.length - 1];
  assert.deepEqual([odd.type, odd.amount, odd.by, odd.day], ['earn', 10, 'app', MON]);
  assert.match(odd.id, /^L\d{6}$/);
  assert.ok(!s.shop.rewards.some((x) => x.hatId === 'tophat'));
  const ticket = s.shop.tickets[s.shop.tickets.length - 1];
  assert.deepEqual([ticket.name, ticket.price, ticket.state], ['Mystery', 0, 'waiting']);
  assert.match(ticket.id, /^T\d{4}$/);
  const wish = s.shop.wishes[s.shop.wishes.length - 1];
  assert.equal(wish.state, 'open');
  assert.equal(Array.from(wish.text).length, 30);
  assert.equal(s.shop.wishes.length, 2);
  assert.equal(s.shop.goalRewardId, null);
  assert.deepEqual(s.monsters.owned.map((m) => m.id), ['pawnkin']);
  assert.equal(s.monsters.companionId, 'pawnkin');
  assert.equal(s.monsters.eggs, 0);
  assert.equal(s.monsters.floorReached, 11);
  assert.equal(s.monsters.stage, 0);
  assert.deepEqual(s.monsters.hats, ['party']);
  assert.equal(s.monsters.wearing, null);
  assert.deepEqual(s.records, { bestRun: 0, medals: [10] });
  assert.equal(s.timer, null);
  assert.equal(s.pin, null);
  assert.ok(r.notes.length >= 30, `each repair is reported (${r.notes.length} notes)`);
  assert.ok(r.notes.every((n) => typeof n === 'string' && /[.!]$/.test(n)), 'plain sentences');
  assert.match(r.notes.join('\n'), /The PIN could not be read/);

  // Whatever went in, the document that comes out is one the app can run on.
  const again = rules.sanitize(clone(s), now);
  assert.deepEqual(again.notes, [], 'a second pass finds nothing more');
  assert.doesNotThrow(() => {
    rules.tick(s, at(TUE, '10:00'));
    rules.dayView(s, null, at(TUE, '10:00'));
    rules.lastNight(s, at(TUE, '10:00'));
    rules.history(s, {});
    rules.delivery(s);
    shop.shopView(s, at(TUE, '10:00'));
  });
  ok(rules.completeTask(s, { taskId: 'play', now: at(TUE, '10:01') }));
  checkInvariants(s, at(TUE, '10:01'), []);
});

test('sanitize: things that are not a document at all give a fresh start', () => {
  for (const junk of [null, undefined, 42, 'text', [], true]) {
    const r = rules.sanitize(junk, now);
    assert.equal(r.notes.length, 1);
    assert.match(r.notes[0], /starts fresh/);
    assert.equal(r.state.meta.setupDone, false);
    assert.equal(r.state.tasks.length, 18);
    assert.equal(r.state.meta.lastSeenDay, TUE);
    checkInvariants(r.state, now, []);
  }
  const empty = rules.sanitize({}, now);
  assert.equal(empty.state.tasks.length, 18);
  assert.equal(empty.state.schema, 1);
  assert.ok(empty.notes.length >= 5);
  assert.deepEqual(rules.sanitize(clone(empty.state), now).notes, []);
  checkInvariants(empty.state, now, []);
  // It also works without being told the time.
  assert.doesNotThrow(() => rules.sanitize({}));
  assert.doesNotThrow(() => rules.sanitize(null));
  assert.deepEqual(rules.sanitize(played()).notes, []);
});

test('sanitize: ids are made unique and the counter is moved past every id in use', () => {
  const state = played();
  const top = state.meta.seq;
  const waitingForHim = rules.delivery(state).count; // the surprise bonus he has not seen yet
  assert.equal(waitingForHim, 1);
  state.meta.seq = 2; // a counter that fell behind would hand out ids that are already used
  state.ledger[1].id = state.ledger[0].id; // a repeated id
  state.ledger[1].away = true;
  delete state.days[MON].ticks.chess[0].id;
  const r = rules.sanitize(state, now);
  assert.ok(r.state.meta.seq >= top);
  const ids = r.state.ledger.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(r.state.days[MON].ticks.chess[0].id, /^K\d{6}$/);
  assert.match(r.notes.join('\n'), /id counter was behind/);
  assert.match(r.notes.join('\n'), /2 items had a missing or repeated id/);
  const fresh = ok(rules.completeTask(r.state, { taskId: 'play', now: at(TUE, '11:00') }));
  assert.ok(!ids.includes(r.state.ledger[r.state.ledger.length - 1].id));
  assert.ok(Number(fresh.tickId.slice(1)) > top);
  assert.equal(rules.wallet(r.state).balance, r.state.ledger.reduce((sum, e) => sum + e.amount, 0));
  assert.equal(rules.delivery(r.state).count, waitingForHim, 'an entry that got a new id is not delivered as if it were new');
  assert.deepEqual(rules.sanitize(clone(r.state), now).notes, []);
});

test('sanitize: more than one tick for a task on a day is cut back to one (focus sessions are kept)', () => {
  const state = played();
  ok(rules.stopTimer(state, { now: at(TUE, '08:31') }));
  ok(focusSession(state, at(TUE, '08:35')).result);
  ok(focusSession(state, at(TUE, '09:05')).result);
  const extra = clone(state.days[MON].ticks.chess[0]);
  extra.id = 'K000777';
  state.days[MON].ticks.chess.push(extra);
  const r = rules.sanitize(state, now);
  assert.equal(r.state.days[MON].ticks.chess.length, 1);
  assert.equal(r.state.days[TUE].ticks.focus.length, 2);
  assert.match(r.notes.join('\n'), /"Play a game of chess" was ticked more than once on 2027-01-04/);
});

test('sanitize: coin entries are whole, earn entries are at least 10, and the wallet cannot start below zero', () => {
  const state = setup();
  state.ledger.push(
    { id: 'L000050', at: at(MON, '10:00').toISOString(), day: MON, type: 'earn', amount: 3, taskId: 'chess', by: 'child' },
    { id: 'L000051', at: at(MON, '10:01').toISOString(), day: MON, type: 'bonus', amount: 12, sub: 'grownup', by: 'parent' },
    { id: 'L000052', at: at(MON, '10:02').toISOString(), day: MON, type: 'spend', amount: 400, by: 'child' },
    { id: 'L000053', at: at(MON, '10:03').toISOString(), day: MON, type: 'refund', amount: -20, by: 'child' },
    { id: 'L000054', at: at(MON, '10:04').toISOString(), day: MON, type: 'note', amount: 99, by: 'parent' },
  );
  const r = rules.sanitize(state, now);
  const amounts = r.state.ledger.map((e) => [e.type, e.amount]);
  assert.deepEqual(amounts.slice(0, 5), [['earn', 10], ['bonus', 15], ['spend', -400], ['refund', 20], ['note', 0]]);
  const fix = r.state.ledger[5];
  assert.deepEqual([fix.type, fix.amount, fix.by, fix.hidden], ['correction', 355, 'app', true]);
  assert.equal(rules.wallet(r.state).balance, 0);
  assert.match(r.notes.join('\n'), /A coin entry of 3 was changed to 10/);
  assert.match(r.notes.join('\n'), /added up to less than zero\. 355 coins were added so the wallet starts at 0/);
  assert.deepEqual(rules.sanitize(clone(r.state), now).notes, []);
});

test('sanitize: a state saved by the app and read back is unchanged, whatever was played', () => {
  const state = played();
  const text = JSON.stringify(state);
  const back = rules.sanitize(JSON.parse(text), now);
  assert.deepEqual(back.notes, []);
  assert.equal(JSON.stringify(back.state), text);
  assert.ok(back.state.timer, 'a running timer survives a reload');
  assert.equal(back.state.timer.taskId, 'violin');
});
