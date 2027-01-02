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

test('puzzles he solved, by day: one he got wrong does not count', () => {
  const day = (d, puzzles, games) => ({ interval: { start: utc(d), end: utc(d) + 864e5 }, ...(puzzles ? { puzzles: { score: puzzles } } : {}), ...(games ? { games } : {}) });
  const list = [day(MON, { win: 12, loss: 5, draw: 0 }, { rapid: one }), day(TUE, { win: 0, loss: 3, draw: 0 }), day(WED, null, { blitz: one }), { interval: { start: utc(WED) }, puzzles: {} }, null];
  assert.deepEqual(chess.solvedByDay(list), { [MON]: 12 });
  assert.deepEqual(chess.solvedByDay('nonsense'), {});
});

test('what all his names did on each day, together', async () => {
  const day = (d, win, games) => ({ interval: { start: utc(d), end: utc(d) + 864e5 }, ...(win ? { puzzles: { score: { win, loss: 1, draw: 0 } } } : {}), ...(games ? { games } : {}) });
  const pages = { sam: [day(MON, 10, { rapid: one }), day(TUE, 4)], sam2: [day(MON, 2, { classical: { win: 0, loss: 2, draw: 0 } }), day(WED, 0, { rapid: one, bullet: one })] };
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    const name = /user\/([^/]+)\//.exec(url)[1];
    return pages[name] ? { ok: true, status: 200, json: async () => pages[name] } : { ok: false, status: 404 };
  };
  assert.deepEqual(await chess.fetchDays(['sam', 'sam2', 'nobody'], fetch), { [MON]: { games: 3, solved: 12 }, [TUE]: { games: 0, solved: 4 }, [WED]: { games: 1, solved: 0 } });
  assert.deepEqual(await chess.fetchGames(['sam', 'sam2'], fetch), { [MON]: 3, [WED]: 1 }, 'a day with puzzles only has no game');
  assert.ok(asked.every((u) => /^https:\/\/lichess\.org\/api\/user\/[a-z0-9]+\/activity$/.test(u)), 'one page for each name, and nothing but the name is sent');
  await assert.rejects(chess.fetchDays(['sam'], async () => ({ ok: false, status: 503 })));
});

test('the watch: while a goal counts, every look is passed on, and it keeps looking now and then', async () => {
  const real = Date.now;
  let clock = 1e12;
  Date.now = () => clock;
  try {
    const counted = [];
    const got = [];
    let count = true;
    let asked = 0;
    const activity = [{ interval: { start: utc(TUE), end: utc(TUE) + 864e5 }, puzzles: { score: { win: 7, loss: 2, draw: 0 } } }];
    const watch = chess.watchChess({
      get: () => ({ names: ['sam'], from: MON, need: () => false, count }), played: (days) => got.push(days), counted: (days) => counted.push(days),
      now: () => at(WED, '16:00'), fetch: async () => { asked += 1; return { ok: true, status: 200, json: async () => activity }; },
    });
    assert.deepEqual(await watch.look(), {}, 'no game, but a look');
    assert.deepEqual([counted, got, asked], [[{ [TUE]: { games: 0, solved: 7 } }], [], 1], 'puzzles tick no card');
    clock += 14 * 60 * 1000;
    assert.equal(await watch.look(), null, 'not every minute');
    clock += 2 * 60 * 1000;
    await watch.look();
    assert.equal(asked, 2, 'again after a quarter of an hour');
    // With no goal that counts, and no card to tick, it asks nothing at all.
    count = false;
    clock += 5 * 60 * 60 * 1000;
    assert.deepEqual([await watch.look(), asked, counted.length], [null, 2, 2]);
  } finally { Date.now = real; }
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

test('chess: each name is told apart, odd moments are skipped, and names changed meanwhile tick nothing', async () => {
  const day = (d, win, rapid) => ({ interval: { start: Date.parse(d + 'T00:00:00Z'), end: Date.parse(d + 'T00:00:00Z') + 864e5 }, puzzles: { score: { win, loss: 1, draw: 0 } }, games: { rapid: { win: rapid, loss: 0, draw: 0 } } });
  const pages = { sam: [day(MON, 12, 1), { interval: { start: 9e15 }, puzzles: { score: { win: 5 } } }, { interval: { start: -5 }, games: { rapid: { win: 3 } } }], Sam2: [day(MON, 3, 2)] };
  const fetch = async (url) => ({ ok: true, status: 200, json: async () => pages[decodeURIComponent(url.split('/').slice(-2)[0])] || [] });
  assert.deepEqual(await chess.fetchByName(['sam', 'Sam2'], fetch), { sam: { [MON]: { games: 1, solved: 12, kinds: { rw: 1 } } }, sam2: { [MON]: { games: 2, solved: 3, kinds: { rw: 2 } } } });
  assert.deepEqual(await chess.fetchDays(['sam', 'Sam2'], fetch), { [MON]: { games: 3, solved: 15 } });
  // A look that is answered after the names were changed: nothing is ticked, the answer goes with the names that were
  // asked, and the next look asks the new names without waiting.
  let names = ['sam'];
  const seen = [];
  const asked = [];
  const slow = async (url) => {
    asked.push(decodeURIComponent(url.split('/').slice(-2)[0]));
    names = ['Sam2'];                                            // a grown-up saves another name while Lichess answers
    return fetch(url);
  };
  const watcher = chess.watchChess({
    get: () => ({ names, from: MON, need: () => true, count: true }), now: () => at(MON, '16:00'), fetch: slow,
    played: (days) => seen.push(['played', days]), counted: (all, byName, who) => seen.push(['counted', Object.keys(byName), who]),
  });
  await watcher.look(true);
  assert.deepEqual([seen, asked], [[['counted', ['sam'], ['sam']]], ['sam']]);
  await watcher.look();
  assert.deepEqual([asked, seen.slice(1)], [['sam', 'Sam2'], [['played', [MON]], ['counted', ['sam2'], ['Sam2']]]]);
});

test('chess: the games of a day one by one, and a game that was removed ticks no card', async () => {
  const day = (d, games) => ({ interval: { start: Date.parse(d + 'T00:00:00Z') }, games });
  const activity = [day(TUE, { rapid: { win: 1, loss: 2, draw: 0 }, classical: { win: 0, loss: 0, draw: 1 }, blitz: { win: 9, loss: 0, draw: 0 } }), day(MON, { rapid: { win: 1, loss: 0, draw: 0 } }), { interval: {}, games: { rapid: { win: 1 } } }];
  assert.deepEqual(chess.kindsByDay(activity), { [TUE]: { rw: 1, rl: 2, cd: 1 }, [MON]: { rw: 1 } });
  assert.deepEqual([chess.kindsByDay(null), chess.kindsByDay([day(MON, { blitz: { win: 3 } })])], [{}, {}]);
  let removed = { sam: { [MON]: { rw: 1 }, [TUE]: { rl: 1 } } };
  const played = [];
  const counted = [];
  const watcher = chess.watchChess({
    get: () => ({ names: ['Sam'], from: MON, need: () => true, count: true, removed }), now: () => at(TUE, '16:00'),
    fetch: async () => ({ ok: true, status: 200, json: async () => activity }),
    played: (days) => played.push(days), counted: (all) => counted.push(all[MON].games),
  });
  assert.deepEqual(await watcher.look(true), { [TUE]: 3 }, 'the one game of Monday is out, and one of the four of Tuesday');
  assert.deepEqual([played, counted], [[[TUE]], [1]], 'Monday is not ticked; what Lichess told is passed on as it is');
  removed = undefined;
  await watcher.look(true);
  assert.deepEqual(played[1], [MON, TUE], 'put back: it ticks again');
});

test('chess: the coins that a game brought can be found, to take them back', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { chess: 'sam' }, now: at(MON, '09:00') }));
  assert.equal(rules.lichessPaid(state, MON, at(MON, '17:00')), null);
  ok(rules.chessPlayed(state, { day: MON, now: at(MON, '17:00') }));
  const paid = rules.lichessPaid(state, MON, at(MON, '17:05'));
  assert.ok(paid.amount > 0);
  assert.equal(rules.lichessPaid(state, TUE, at(TUE, '09:00')), null);
  ok(rules.correctEntry(state, { ledgerId: paid.ledgerId, reason: 'That game does not count', now: at(MON, '17:06') }));
  assert.deepEqual([balanceOf(state), rules.lichessPaid(state, MON, at(MON, '17:07')), rules.wantsChess(state, MON)], [0, null, false], 'taken back once, and not ticked again by itself');
});
