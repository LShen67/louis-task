// A game on Lichess ticks the chess card (chess.js, rules.js). Lichess is made up here.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as chess from '../js/chess.js';
import { mergeInto, sharedOf } from '../js/merge.js';
import { balanceOf } from '../js/levels.js';
import { MON, TUE, WED, at, ok, bad, setup } from './kit.test.mjs';

const utc = (day) => Date.parse(`${day}T00:00:00Z`);
const played = (day, games) => ({ interval: { start: utc(day), end: utc(day) + 864e5 }, games });
const one = { win: 1, loss: 0, draw: 0 };
const copy = (x) => JSON.parse(JSON.stringify(x));
const on = (state, day = MON) => ok(rules.saveSettings(state, { patch: { chess: 'sam_plays, Sam2' }, now: at(day, '07:00') }));

test('names: up to four, each once, nothing that is not a name', () => {
  assert.deepEqual(chess.namesOf(' Sam_plays, sam2;SAM2 x-1 '), ['Sam_plays', 'sam2', 'x-1']);
  assert.deepEqual(chess.namesOf(''), []);
  for (const text of ['a', '../admin', 'sam?x=1', 'https://lichess.org/@/sam', 'a1 b1 c1 d1 e1', 'x'.repeat(31)]) assert.equal(chess.namesOf(text), null, text);
});

test('the totals of his page: rapid and classical games, and puzzles, of all his names together', async () => {
  assert.deepEqual(chess.totalsOf({ perfs: { rapid: { games: 40 }, classical: { games: 2 }, bullet: { games: 900 }, puzzle: { games: 310, rating: 1500 }, storm: { runs: 4 } } }), { games: 42, puzzles: 310 });
  for (const odd of [null, {}, { perfs: 'none' }, { perfs: { rapid: { games: -3 }, puzzle: { games: 'many' } } }]) assert.deepEqual(chess.totalsOf(odd), { games: 0, puzzles: 0 });
  const pages = { sam: { perfs: { rapid: { games: 5 }, puzzle: { games: 20 } } }, sam2: { perfs: { classical: { games: 1 }, puzzle: { games: 7 } } } };
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    const name = url.split('/').pop();
    return pages[name] ? { ok: true, status: 200, json: async () => pages[name] } : { ok: false, status: 404 };
  };
  assert.deepEqual(await chess.fetchTotals(['sam', 'sam2', 'nobody'], fetch), { games: 6, puzzles: 27 });
  assert.deepEqual(asked, ['https://lichess.org/api/user/sam', 'https://lichess.org/api/user/sam2', 'https://lichess.org/api/user/nobody'], 'one at a time, and nothing but the name is sent');
  await assert.rejects(chess.fetchTotals(['sam'], async () => ({ ok: false, status: 503 })));
});

test('only rapid and classical games count, by day', () => {
  const list = [played(MON, { rapid: { win: 1, loss: 2, draw: 0 }, classical: one, bullet: { win: 9 } }), played(TUE, { blitz: one, puzzle: one }), { interval: { start: utc(WED) }, puzzles: {} }, null, {}];
  assert.deepEqual(chess.gamesByDay(list), { [MON]: 4 });
  assert.deepEqual(chess.gamesByDay('nonsense'), {});
});

test('a game ticks the card once, pays it once and is told to him', () => {
  const state = setup();
  on(state);
  assert.deepEqual(state.settings.chess, { names: ['sam_plays', 'Sam2'], from: MON });
  rules.markDelivered(state);
  const before = balanceOf(state);
  ok(rules.chessPlayed(state, { day: MON, now: at(MON, '17:00') }));
  assert.equal(balanceOf(state) - before, 10);
  bad(rules.chessPlayed(state, { day: MON, now: at(MON, '17:05') }), 'already-done');
  assert.match(rules.delivery(state).items[0].text, /I saw your game on Lichess/);
  assert.equal(state.days[MON].ticks.chess[0].by, 'child');
  assert.equal(rules.sanitize(copy(state), at(MON, '18:00')).notes.length, 0);
});

test('ticked by hand first: nothing more. Undone by a grown-up: it stays undone', () => {
  const byHand = setup();
  ok(rules.completeTask(byHand, { taskId: 'chess', now: at(MON, '16:00') }));
  assert.equal(rules.wantsChess(byHand, MON), false);
  const state = setup();
  const { tick } = ok(rules.chessPlayed(state, { day: MON, now: at(MON, '17:00') }));
  ok(rules.correctEntry(state, { ledgerId: tick.ledgerId, reason: 'Not this one', now: at(MON, '18:00') }));
  assert.equal(rules.wantsChess(state, MON), false);
});

test('not when the card is off, and yesterday still counts', () => {
  const off = setup({ tasksOn: ['maths', 'english', 'brush-pm'] });
  bad(rules.chessPlayed(off, { day: MON, now: at(MON, '17:00') }), 'already-done');
  const state = setup();
  ok(rules.tick(state, at(TUE, '07:00')));
  ok(rules.chessPlayed(state, { day: MON, now: at(TUE, '07:01') }));
  assert.ok(state.days[MON].ticks.chess);
});

test('settings: a bad name changes nothing, empty switches it off, and the first day stays', () => {
  const state = setup();
  bad(rules.saveSettings(state, { patch: { chess: 'https://x' }, now: at(MON) }), 'bad-setting');
  on(state);
  ok(rules.saveSettings(state, { patch: { chess: 'other_name' }, now: at(TUE) }));
  assert.deepEqual(state.settings.chess, { names: ['other_name'], from: MON });
  ok(rules.saveSettings(state, { patch: { chess: '' }, now: at(TUE) }));
  assert.equal('chess' in state.settings, false);
  const broken = copy(state);
  broken.settings.chess = { names: ['<b>'], from: 5 };
  assert.equal('chess' in rules.sanitize(broken, at(TUE)).state.settings, false);
});

test('two devices that both saw the game pay for it once', () => {
  const a = setup();
  on(a);
  const base = sharedOf(copy(a));
  const b = copy(a);
  ok(rules.chessPlayed(a, { day: MON, now: at(MON, '17:00') }));
  ok(rules.chessPlayed(b, { day: MON, now: at(MON, '17:01') }));
  const before = balanceOf(a);
  mergeInto(a, base, sharedOf(b), at(MON, '17:02'));
  assert.equal(balanceOf(a), before);
  assert.equal(a.days[MON].ticks.chess.length, 1);
  assert.equal(rules.wantsChess(a, MON), false);
});

test('the watch: asks no more than needed, one name at a time, and only for days from the start', async () => {
  const asked = [];
  const answer = { sam: [played(TUE, { rapid: one }), played(MON, { rapid: one })], other: [played(WED, { classical: one })] };
  let need = () => true;
  const got = [];
  const watch = chess.watchChess({
    get: () => ({ names: ['sam', 'other'], from: TUE, need: (d) => need(d) }), played: (days) => got.push(days), now: () => at(WED, '16:00'),
    fetch: async (url) => { asked.push(url); const name = /user\/([^/]+)\//.exec(url)[1]; return { ok: true, status: 200, json: async () => answer[name] }; },
  });
  assert.deepEqual(await watch.look(), { [TUE]: 1, [MON]: 1, [WED]: 1 });
  assert.deepEqual(got, [[TUE, WED]]);
  assert.equal(await watch.look(), null, 'not again within five minutes');
  need = () => false;
  await watch.look(true);
  assert.equal(got.length, 1);
  assert.equal(asked.length, 4);
  assert.ok(asked.every((u) => u.startsWith('https://lichess.org/api/user/')));
  await assert.rejects(chess.fetchGames(['sam'], async () => ({ ok: false, status: 503 })));
});

test('ticked by hand and undone by a grown-up: Lichess does not tick it again', () => {
  const state = setup();
  const { tick } = ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '16:00') }));
  ok(rules.correctEntry(state, { ledgerId: tick.ledgerId, reason: 'Not this one', now: at(MON, '16:30') }));
  assert.equal(rules.wantsChess(state, MON), false);
});

test('a chess card that a grown-up checks waits for the check, and "not yet" holds', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { id: 'chess', kind: 'must', mode: 'check' }, now: at(MON, '09:00') }));
  const { tick } = ok(rules.chessPlayed(state, { day: MON, now: at(MON, '17:00') }));
  assert.deepEqual([tick.state, tick.how, balanceOf(state)], ['pending', null, 0]);
  assert.equal(rules.sanitize(copy(state), at(MON, '18:00')).notes.length, 0);
  ok(rules.notYet(state, { tickId: tick.id, now: at(MON, '18:00') }));
  assert.equal(rules.wantsChess(state, MON), false);
});

test('the watch: a day before today is still looked for when today has no card, but only now and then', async () => {
  let asked = 0;
  const got = [];
  const watch = chess.watchChess({
    get: () => ({ names: ['sam'], from: MON, need: (d) => d === TUE }), played: (days) => got.push(days), now: () => at(WED, '16:00'),
    fetch: async () => { asked += 1; return { ok: true, status: 200, json: async () => [played(TUE, { rapid: one })] }; },
  });
  await watch.look();
  assert.deepEqual(got, [[TUE]]);
  assert.equal(await watch.look(), null);
  assert.equal(asked, 1);
});
