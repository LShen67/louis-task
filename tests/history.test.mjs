// Folding old days into totals: the saved data stops growing, and no number he can see changes.
import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as insight from '../js/insight.js';
import * as shop from '../js/shop.js';
import * as backup from '../js/backup.js';
import { HISTORY_DAYS, isScheduled } from '../js/defaults.js';
import { addDays, mondayOf } from '../js/time.js';
import { MON, at, ok, setup, doTask, playFullDay, checkInvariants, rng } from './kit.test.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));

/** Remembers every day and every coin entry there ever was, so the folded state can be held against the whole history. */
function shadow() {
  const days = {};
  const ledger = new Map();
  return {
    see(state) {
      for (const day of Object.keys(state.days)) days[day] = clone(state.days[day]);
      for (const e of state.ledger) ledger.set(e.id, clone(e));
    },
    whole(state) {
      const s = clone(state);
      s.archive = null;
      s.days = clone(days);
      s.ledger = [...ledger.values()].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
      return s;
    },
  };
}

function sameNumbers(state, full, now, where) {
  assert.deepEqual(rules.wallet(state), rules.wallet(full), `${where}: wallet, lifetime coins and coins on their way`);
  assert.equal(levels.sunnyTotal(state), levels.sunnyTotal(full), `${where}: sunny days`);
  assert.equal(levels.soloStars(state), levels.soloStars(full), `${where}: stars by himself`);
  assert.equal(levels.currentRun(state, rules.today(state, now)), levels.currentRun(full, rules.today(full, now)), `${where}: the run`);
  assert.deepEqual(levels.levelView(state, now), levels.levelView(full, now), `${where}: the whole Tower screen`);
  assert.deepEqual(rules.dayView(state, null, now), rules.dayView(full, null, now), `${where}: the whole Today screen`);
  assert.deepEqual(shop.shopView(state, now), shop.shopView(full, now), `${where}: the whole Shop screen`);
  assert.deepEqual(insight.flags(state, now), insight.flags(full, now), `${where}: the grown-ups' flags`);
  assert.deepEqual(rules.delivery(state), rules.delivery(full), `${where}: the delivery`);
  assert.equal(backup.summarise(state).days, backup.summarise(full).days, `${where}: recorded days`);
  // Left out: how far back the arrows go, and "the last 20 completions", which can only look at the kept days.
  const drop = ({ hasPrev, hasLast, rows, ...rest }) => ({
    ...rest, rows: rows.map((r) => ({ ...r, stats: r.stats && { ...r.stats, lastTwenty: null } })),
  });
  for (const back of [0, 7, 70]) {
    const monday = addDays(mondayOf(rules.today(state, now)), -back);
    assert.deepEqual(drop(insight.weekView(state, monday, now)), drop(insight.weekView(full, monday, now)), `${where}: My Week, ${back} days back`);
  }
}

/** An ordinary, untidy day: some cards missed, some reminders, now and then an undo, a treat, a surprise or a rest day. */
function looseDay(state, day, r) {
  ok(rules.tick(state, at(day, '06:50')));
  if (r.chance(0.5)) rules.markDelivered(state);
  for (const c of rules.lastNight(state, at(day, '07:00')).cards) {
    if (r.chance(0.6)) ok(rules.completeTask(state, { taskId: c.taskId, day: c.day, how: c.answers[0].how || undefined, now: at(day, '07:00') }));
  }
  let last = null;
  for (const id of ['brush-am', 'maths', 'english', 'piano', 'puzzles', 'chess', 'play']) {
    const task = state.tasks.find((t) => t.id === id);
    if (!isScheduled(state, task, day) || r.chance(0.25)) continue;
    if (r.chance(0.1)) {
      ok(rules.skipTask(state, { taskId: id, reason: 'tired', now: at(day, '15:00') }));
      continue;
    }
    last = ok(doTask(state, id, day, '16:00', r.chance(0.6) ? 'solo' : 'reminded'));
  }
  if (last && r.chance(0.1)) rules.undoTick(state, { tickId: last.tickId, now: at(day, '16:12') });
  if (r.chance(0.5)) ok(rules.approveAll(state, { now: at(day, '17:00') }));
  if (r.chance(0.1)) ok(rules.grownupBonus(state, { amount: 20, reason: 'Helped at home', now: at(day, '17:10') }));
  const buyable = shop.shopView(state, at(day, '17:20')).balance >= 150;
  if (buyable && r.chance(0.4)) shop.buy(state, { rewardId: state.shop.rewards.find((x) => x.price <= 150).id, now: at(day, '17:20') });
  const fixable = rules.correctableList(state, at(day, '17:30'));
  if (fixable.length && r.chance(0.05)) ok(rules.correctEntry(state, { ledgerId: fixable[0].ledgerId, reason: 'mistake', now: at(day, '17:30') }));
}

test('history: 14 months of untidy days fold away and every number stays the same', () => {
  const state = setup();
  const seen = shadow();
  const r = rng(77);
  let folds = 0;
  let before = null;
  let longestText = 0;
  for (let i = 0; i < 430; i += 1) {
    const day = addDays(MON, i);
    if (i > 60 && r.chance(0.12)) continue;                    // a day the app was not opened
    if (i >= 300 && i < 330) continue;                         // a month away
    if (i >= 130 && i < 300) {
      ok(rules.tick(state, at(day, '06:50')));                 // a long good stretch, so a run reaches across the fold
      for (const id of ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles']) {
        if (isScheduled(state, state.tasks.find((t) => t.id === id), day)) ok(doTask(state, id, day, '16:00', 'solo'));
      }
    } else looseDay(state, day, r);
    seen.see(state);
    const now = at(day, '18:00');
    if (state.archive && state.archive.before !== before) {
      folds += 1;
      before = state.archive.before;
      if (folds % 6 === 1) sameNumbers(state, seen.whole(state), now, `day ${i}`);
    }
    longestText = Math.max(longestText, JSON.stringify(state).length);
  }
  const now = at(addDays(MON, 430), '08:00');
  ok(rules.tick(state, now));
  seen.see(state);
  sameNumbers(state, seen.whole(state), now, 'at the end');
  assert.ok(folds > 15, `it folded ${folds} times`);
  assert.ok(Object.keys(state.days).length <= HISTORY_DAYS + 7, `${Object.keys(state.days).length} days are kept`);
  assert.ok(longestText < 1300000, `the saved text never passed ${longestText} characters`);
  checkInvariants(state, now);
});

test('history: a run of sunny days longer than the kept days is counted in full', () => {
  const state = setup();
  const days = HISTORY_DAYS + 45;
  for (let i = 0; i < days; i += 1) playFullDay(state, addDays(MON, i), { focus: 0 });
  assert.ok(state.archive, 'older days were folded');
  assert.equal(levels.currentRun(state, addDays(MON, days - 1)), days);
  assert.equal(state.records.bestRun, days);
  assert.equal(levels.sunnyTotal(state), days);
  const chests = state.ledger.filter((e) => e.sub === 'sunChest').map((e) => Number(e.key.split(':')[1]));
  assert.deepEqual(chests, chests.map((_, i) => chests[0] + i * 5), 'a Sun chest on every 5th sunny day, none twice, none missed');
  assert.equal(chests[chests.length - 1], days);
  assert.equal(levels.foldHistory(state), false, 'folding again changes nothing');
  checkInvariants(state, at(addDays(MON, days - 1), '19:00'));
});

/** A state with `n` light days on it, quick to make. */
function lightDays(n, opts = {}) {
  const state = setup();
  for (let i = 0; i < n; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '06:50')));
    ok(doTask(state, 'brush-am', day, '07:10', 'solo'));
    if (opts.each) opts.each(state, day, i);
  }
  return state;
}

test('history: nothing folds up to the limit, and a long break or a wrong date folds nothing recent', () => {
  const state = lightDays(HISTORY_DAYS);
  assert.equal(state.archive, null);
  assert.equal(Object.keys(state.days).length, HISTORY_DAYS);
  const next = addDays(MON, HISTORY_DAYS + 800);               // the device date is years ahead
  ok(rules.tick(state, at(next, '08:00')));
  assert.equal(state.archive, null, 'days are counted, not dates');
  ok(doTask(state, 'brush-am', next, '08:10', 'solo'));
  ok(rules.tick(state, at(next, '08:20')));
  assert.ok(Object.keys(state.days).length >= HISTORY_DAYS - 6, 'only the oldest week can go');
});

test('history: homework still waiting and coins he has not seen are kept until they are dealt with', () => {
  const state = lightDays(3);
  ok(rules.saveSettings(state, { patch: { autoApprove: false }, now: at(addDays(MON, 2), '08:00') }));
  const day = addDays(MON, 3);
  ok(rules.tick(state, at(day, '06:50')));
  const waiting = ok(doTask(state, 'maths', day, '16:00', 'solo'));
  ok(rules.grownupBonus(state, { amount: 30, reason: 'Told the truth', now: at(day, '17:00') }));
  for (let i = 4; i < HISTORY_DAYS + 40; i += 1) {
    const d = addDays(MON, i);
    ok(rules.tick(state, at(d, '06:50')));
    ok(doTask(state, 'brush-am', d, '07:10', 'solo'));
  }
  const now = at(addDays(MON, HISTORY_DAYS + 40), '08:00');
  assert.ok(state.archive && state.archive.before > day);
  assert.equal(rules.waitingList(state).length, 1);
  assert.equal(rules.delivery(state).coins, 30);
  const w = rules.wallet(state);
  ok(rules.approve(state, { tickId: waiting.tickId, now }));
  assert.equal(rules.wallet(state).balance, w.balance + 20);
  assert.equal(rules.delivery(state).coins, 50);
  rules.markDelivered(state);
  ok(rules.tick(state, now));
  assert.equal(state.days[day], undefined, 'once it is checked the old day folds too');
  assert.equal(rules.wallet(state).lifetime, w.lifetime + 20);
  checkInvariants(state, now);
});

test('history: My Week stops at the folded weeks and My coins says what came before', () => {
  const state = lightDays(HISTORY_DAYS + 30);
  const now = at(addDays(MON, HISTORY_DAYS + 29), '12:00');
  const first = state.archive.before;
  assert.equal(insight.weekView(state, first, now).hasPrev, false);
  assert.equal(insight.weekView(state, addDays(first, 7), now).hasPrev, true);
  const line = rules.earlierCoins(state);
  const listed = rules.history(state, { limit: 100000 }).reduce((s, x) => s + x.amount, 0);
  assert.equal(line.earned + listed, rules.wallet(state).lifetime);
  assert.match(line.text, /^Before \d+ [A-Z][a-z]{2} 2027: [\d,]+ coins earned$/);
  assert.equal(rules.earlierCoins(setup()), null);
});

test('history: a backup keeps the totals, an old backup without them still loads, and damaged totals are put right', () => {
  const state = lightDays(HISTORY_DAYS + 30);
  const now = at(addDays(MON, HISTORY_DAYS + 29), '12:00');
  const back = backup.readImport(backup.exportData(state, now).text, now);
  assert.equal(back.ok, true);
  assert.deepEqual(back.notes, []);
  assert.deepEqual(back.state.archive, state.archive);
  assert.equal(back.summary.days, HISTORY_DAYS + 30);
  assert.equal(back.summary.earned, rules.wallet(state).lifetime);

  const older = clone(setup());
  delete older.archive;
  const loaded = rules.sanitize(older, now);
  assert.deepEqual(loaded.notes, []);
  assert.equal(loaded.state.archive, null);

  for (const broken of ['lots', [], 7]) {
    const out = rules.sanitize({ ...clone(state), archive: broken }, now);
    assert.equal(out.state.archive, null);
    assert.equal(out.notes.length, 1);
  }
  const odd = clone(state);
  Object.assign(odd.archive, { before: 'soon', balance: 1e300, sunny: -4, solo: '12', run: null });
  const fixed = rules.sanitize(odd, now);
  assert.equal(fixed.state.archive.balance, 0);
  assert.equal(fixed.state.archive.sunny, 0);
  assert.equal(fixed.state.archive.lifetime, state.archive.lifetime, 'what was good is kept');
  assert.equal(mondayOf(fixed.state.archive.before), fixed.state.archive.before);
  assert.ok(fixed.notes.length >= 1);
  rules.dayView(fixed.state, null, now);
  insight.weekView(fixed.state, null, now);
});
