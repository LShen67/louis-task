// A long simulated run: several weeks of varied days driven by a small seeded generator.
// After every single step the invariants are checked (see checkInvariants in kit.test.mjs):
// the balance equals the ledger sum and never dips below zero, the ledger is append-only, every task pays at least
// 10, one tick per task per day, bonuses are unique by key, the marks that never fall do not fall, and the document
// is always one that sanitize() would leave alone.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as levels from '../js/levels.js';
import * as insight from '../js/insight.js';
import * as backup from '../js/backup.js';
import { addDays, isGoodnight, shopIsOpen } from '../js/time.js';
import { SKIP_REASONS } from '../js/defaults.js';
import {
  MON, at, plus, ok, setup, rng, checkInvariants,
} from './kit.test.mjs';

const MIN = 60;

/** Asserts a result is ok or was refused with one of the codes that are fine in this situation. Returns ok. */
function allow(result, codes, what) {
  if (result.ok) return true;
  assert.ok(codes.includes(result.error), `${what}: unexpected refusal "${result.error}" (${result.message})`);
  assert.ok(typeof result.message === 'string' && result.message.length > 3);
  return false;
}

function simulate(seed, days, opts = {}) {
  const r = rng(seed);
  let state = setup(opts);
  const seen = [];
  const outcome = { steps: 0, refused: {}, did: {} };
  const marks = { today: null, floor: 0, flags: 0, stage: 0, bestRun: 0, medals: 0, lifetimeFloor: 0 };
  let clock = at(MON, '06:45');

  const note = (name, result) => {
    if (result && result.ok === false) outcome.refused[result.error] = (outcome.refused[result.error] || 0) + 1;
    else outcome.did[name] = (outcome.did[name] || 0) + 1;
  };
  const step = (name, result) => {
    note(name, result);
    outcome.steps += 1;
    checkInvariants(state, clock, seen);
    // Marks that never fall, and an app day that never goes backwards.
    const today = rules.today(state, clock);
    if (marks.today) assert.ok(today >= marks.today, 'the app day never goes backwards');
    marks.today = today;
    const m = state.monsters;
    assert.ok(m.floorReached >= marks.floor && (m.flagsReached || 0) >= marks.flags && m.stage >= marks.stage, 'floors and sizes never fall');
    assert.ok(state.records.bestRun >= marks.bestRun && state.records.medals.length >= marks.medals, 'records never fall');
    Object.assign(marks, { floor: m.floorReached, flags: m.flagsReached || 0, stage: m.stage, bestRun: state.records.bestRun, medals: state.records.medals.length });
    return result;
  };
  const wait = (seconds) => { clock = plus(clock, seconds); };
  const reload = () => {
    // The app is closed and opened again: the saved document is read back and made safe.
    const back = rules.sanitize(JSON.parse(JSON.stringify(state)), clock);
    assert.deepEqual(back.notes, []);
    state = back.state;
  };

  const tickTask = (card, day) => {
    const how = card.kind === 'must' ? r.pick(['solo', 'solo', 'reminded']) : undefined;
    const type = card.timer ? card.timer.type : 'none';
    if (type === 'brush' || type === 'music') {
      if (r.chance(0.1)) {
        // He forgets the timer.
        const res = step('tick without timer', rules.completeTask(state, { taskId: card.taskId, how, now: clock }));
        allow(res, ['need-timer', 'timer-short', 'already-done', 'not-scheduled'], 'tick without timer');
        if (res.ok) return res;
      }
      const started = step('startTimer', rules.startTimer(state, { taskId: card.taskId, now: clock }));
      if (!allow(started, ['goodnight', 'timer-running', 'already-done', 'not-scheduled'], 'startTimer')) return null;
      const need = type === 'brush' ? card.timer.seconds : card.timer.fullMinutes * MIN;
      const mini = type === 'music' ? card.timer.miniMinutes * MIN : need;
      const mood = r();
      if (mood < 0.12) {
        // Leaves early.
        wait(r.int(mini - 5) + 1);
        const early = step('tick too early', rules.completeTask(state, { taskId: card.taskId, how, now: clock }));
        allow(early, ['timer-short'], 'tick too early');
        assert.equal(early.ok, false);
        step('stopTimer', ok(rules.stopTimer(state, { now: clock })));
        return null;
      }
      const variant = type === 'music' && mood < 0.4 ? 'mini' : undefined;
      wait(variant === 'mini' ? mini + r.int(120) : need + r.int(90));
      const res = step('tick with timer', rules.completeTask(state, { taskId: card.taskId, how, variant, now: clock }));
      allow(res, ['already-done', 'not-scheduled'], 'tick with timer');
      return res.ok ? res : null;
    }
    const res = step('tick', rules.completeTask(state, { taskId: card.taskId, day, how, job: card.jobs && card.jobs.length ? r.pick(card.jobs) : undefined, now: clock }));
    allow(res, ['already-done', 'not-scheduled', 'next-day-only'], 'tick');
    return res.ok ? res : null;
  };

  const focus = () => {
    const started = step('focus start', rules.startTimer(state, { taskId: 'focus', activity: r.pick(['homework', 'reading', 'screen', undefined]), now: clock }));
    if (!allow(started, ['goodnight', 'timer-running', 'not-scheduled'], 'focus start')) return;
    const minutes = state.settings.focus.minutes;
    const mood = r();
    if (mood < 0.15) {
      wait(r.int(minutes * MIN - 10) + 5);
      step('focus stop', ok(rules.stopTimer(state, { now: clock })));
      return;
    }
    wait(minutes * MIN);
    const late = mood > 0.85;
    wait(late ? 10 * MIN + 1 + r.int(300) : r.int(9 * MIN));
    step('focus look', ok(rules.focusLook(state, { mode: r.pick(['look', 'break']), now: clock })));
    if (r.chance(0.2)) {
      const early = step('focus finish early', rules.focusFinish(state, { now: plus(clock, 3) }));
      assert.equal(early.error, 'too-early');
    }
    wait(state.settings.focus.lookSeconds + r.int(30));
    const before = rules.wallet(state).balance;
    const paidBefore = rules.dayView(state, null, clock).focus.paid;
    const res = step('focus finish', ok(rules.focusFinish(state, { now: clock })));
    assert.equal(res.session.late, late);
    assert.equal(res.session.paid, !late && paidBefore < state.settings.focus.paidPerDay);
    if (!res.session.paid) assert.ok(!res.events.some((e) => e.type === 'earn'));
    assert.ok(rules.wallet(state).balance >= before);
  };

  const shopping = () => {
    const view = shop.shopView(state, clock);
    assert.equal(view.open, shopIsOpen(state.settings, clock));
    const items = [...view.shelves.flatMap((s) => s.items), ...view.hats];
    if (items.length === 0) return;
    const pick = r.pick(items);
    const before = rules.wallet(state).balance;
    const res = step('buy', shop.buy(state, { rewardId: pick.id, now: clock }));
    if (allow(res, ['shop-closed', 'not-enough', 'owned', 'no-reward'], 'buy')) {
      assert.equal(rules.wallet(state).balance, before - pick.price);
      if (res.hatId && r.chance(0.4)) {
        wait(r.int(500));
        step('undo hat', ok(shop.undoHat(state, { ledgerId: res.ledgerId, now: clock })));
        assert.equal(rules.wallet(state).balance, before);
      }
    } else {
      assert.equal(rules.wallet(state).balance, before, 'a refused buy moves no coins');
    }
    for (const t of state.shop.tickets.filter((x) => x.state === 'waiting')) {
      if (r.chance(0.1)) step('hand back', ok(shop.handBack(state, { ticketId: t.id, by: 'child', now: clock })));
    }
    if (r.chance(0.15)) {
      const w = step('wish', shop.addWish(state, { icon: '⭐', text: `Wish number ${r.int(1000)}`, now: clock }));
      allow(w, ['too-many-wishes'], 'wish');
    }
    if (r.chance(0.2)) {
      const big = view.shelves[2].items;
      if (big.length) step('goal', ok(shop.setGoal(state, { rewardId: r.chance(0.2) ? null : r.pick(big).id })));
    }
  };

  const grownUp = (day) => {
    // Behind the PIN, in the evening.
    for (const w of rules.waitingList(state)) {
      const roll = r();
      if (roll < 0.7) step('approve', ok(rules.approve(state, { tickId: w.tickId, now: clock })));
      else if (roll < 0.8) step('not yet', ok(rules.notYet(state, { tickId: w.tickId, note: r.chance(0.5) ? 'Have another look' : '', now: clock })));
    }
    if (r.chance(0.2)) step('approve all', ok(rules.approveAll(state, { now: clock })));
    for (const t of state.shop.tickets.filter((x) => x.state === 'waiting')) {
      const roll = r();
      if (roll < 0.4) step('given', ok(shop.markGiven(state, { ticketId: t.id, now: clock })));
      else if (roll < 0.5) step('hand back (grown-up)', ok(shop.handBack(state, { ticketId: t.id, by: 'parent', reason: 'Cancelled', now: clock })));
    }
    if (r.chance(0.2)) {
      const reason = r.pick(['started', 'kept-going', 'helped', 'truth', 'brushing', 'Tidied without being asked']);
      step('surprise', ok(rules.grownupBonus(state, { amount: r.pick([10, 20, 30]), reason, now: clock })));
    }
    const fixable = rules.correctableList(state, clock);
    if (fixable.length && r.chance(0.12)) {
      const e = r.pick(fixable);
      const before = rules.wallet(state);
      const res = step('correction', ok(rules.correctEntry(state, { ledgerId: e.ledgerId, reason: r.pick(['mistake', 'not-finished', 'twice']), now: clock })));
      assert.equal(rules.wallet(state).balance, before.balance - res.amount);
      assert.ok(res.amount <= e.amount && res.amount <= before.balance);
      assert.equal(rules.wallet(state).lifetime, before.lifetime, 'a correction never touches lifetime coins');
    }
    const stars = rules.correctableList(state, clock).filter((e) => e.canSetHow);
    if (stars.length && r.chance(0.12)) {
      const e = r.pick(stars);
      const before = rules.wallet(state).balance;
      step('star to tick', ok(rules.setHow(state, { tickId: e.tickId, how: e.how === 'solo' ? 'reminded' : 'solo', now: clock })));
      assert.equal(rules.wallet(state).balance, before, 'coins never move');
    }
    if (r.chance(0.12)) {
      const back = addDays(day, -r.int(9));
      const task = r.pick(state.tasks.filter((t) => t.kind !== 'focus'));
      const res = step('add missed tick', rules.completeTask(state, { taskId: task.id, day: back, how: r.pick(['solo', 'reminded', undefined]), by: 'parent', now: clock }));
      allow(res, ['not-scheduled', 'already-done', 'too-old'], 'add missed tick');
    }
    if (r.chance(0.05)) {
      const res = step('rest day', rules.setRestDay(state, { day: addDays(day, -r.int(16)), on: r.chance(0.8), now: clock }));
      allow(res, ['too-old'], 'rest day');
    }
    for (const w of state.shop.wishes.filter((x) => x.state === 'open')) {
      const roll = r();
      if (roll < 0.3) {
        const res = step('price wish', shop.priceWish(state, { wishId: w.id, shelf: r.pick(['today', 'week', 'big']), price: r.pick([20, 45, 150, 3, 900]), now: clock }));
        allow(res, ['shelf-full'], 'price wish');
      } else if (roll < 0.6) step('decline wish', ok(shop.declineWish(state, { wishId: w.id, reply: 'Not this one' })));
    }
    if (r.chance(0.06)) {
      const task = r.pick(state.tasks);
      step('change coins', ok(rules.saveTask(state, { task: { id: task.id, coins: r.pick([10, 15, 20, 30, 0, 7]) }, now: clock })));
    }
    if (r.chance(0.05)) {
      const task = r.pick(state.tasks.filter((t) => t.id !== 'focus'));
      const res = step('switch task', rules.setTaskActive(state, { taskId: task.id, active: !task.active, now: clock }));
      allow(res, ['graduated'], 'switch task');
    }
    if (r.chance(0.04)) {
      step('new task', ok(rules.saveTask(state, {
        task: { name: `Extra job ${r.int(100)}`, coins: r.pick([10, 15, 30, 4]), kind: r.pick(['must', 'fun']), block: r.pick(['morning', 'afternoon', 'evening', 'any']), repeat: r.pick([{ type: 'daily' }, { type: 'weekdays', days: [r.int(7)] }, { type: 'once', date: addDays(day, r.int(4)) }]) },
        now: clock,
      })));
    }
    if (r.chance(0.04)) step('holiday switch', ok(rules.saveSettings(state, { patch: { schoolHoliday: !state.settings.schoolHoliday }, now: clock })));
    if (r.chance(0.03)) step('auto-approve switch', ok(rules.saveSettings(state, { patch: { autoApprove: !state.settings.autoApprove }, now: clock })));
    if (r.chance(0.03)) step('threshold', ok(rules.saveSettings(state, { patch: { sunnyThreshold: 2 + r.int(4) }, now: clock })));
    if (r.chance(0.015)) {
      const earning = state.tasks.filter((t) => t.stage === 'earning' && t.kind !== 'focus' && t.active);
      if (earning.length > 4) step('graduate', ok(rules.graduateTask(state, { taskId: r.pick(earning).id, now: clock })));
    }
    if (r.chance(0.1)) {
      const reward = r.pick(state.shop.rewards.filter((x) => x.shelf !== 'hat'));
      const res = step('reprice', shop.saveReward(state, { reward: { id: reward.id, price: r.pick([10, 30, 55, 200, 1, 999]) } }));
      allow(res, ['goal-frozen', 'shelf-full'], 'reprice');
    }
  };

  for (let d = 0; d < days; d += 1) {
    const day = addDays(MON, d);
    clock = at(day, r.pick(['06:35', '06:50', '07:20', '08:05']));

    // Now and then the clock is wrong: forward two days, then back again.
    if (d > 3 && r.chance(0.04)) {
      const wrong = at(addDays(day, 2), '10:00');
      const saved = clock;
      clock = wrong;
      step('clock forwards', ok(rules.tick(state, clock)));
      if (r.chance(0.5)) step('tick on the wrong day', allow(rules.completeTask(state, { taskId: 'chess', now: clock }), ['not-scheduled', 'already-done'], 'tick') ? { ok: true } : { ok: true });
      clock = saved;
      step('clock back', ok(rules.tick(state, clock)));
      assert.equal(state.meta.clockOdd, true);
      if (r.chance(0.5)) {
        marks.today = null; // a grown-up chooses to go back: the one way the app day may move backwards
        step('use the device date', ok(rules.saveSettings(state, { patch: { useDeviceDate: true }, now: clock })));
        assert.equal(state.meta.clockOdd, false);
      }
    }

    const opened = step('open', ok(rules.tick(state, clock)));
    assert.deepEqual(opened.events, []);
    if (r.chance(0.08)) continue; // a day when nobody opens the app again
    if (r.chance(0.15)) reload();

    // The morning delivery.
    const del = rules.delivery(state);
    assert.equal(del.coins, del.items.reduce((s, i) => s + i.amount, 0));
    if (r.chance(0.85)) step('delivered', ok(rules.markDelivered(state)));

    const appDay = rules.today(state, clock);
    const odd = state.meta.clockOdd;

    // The Last night strip.
    const strip = rules.lastNight(state, clock);
    for (const c of strip.cards) {
      const roll = r();
      wait(5);
      if (roll < 0.55) {
        const how = c.kind === 'must' ? r.pick(['solo', 'reminded']) : undefined;
        step('last night: yes', ok(rules.completeTask(state, { taskId: c.taskId, day: c.day, how, now: clock })));
      } else if (roll < 0.8) step('last night: no', ok(rules.skipTask(state, { taskId: c.taskId, day: c.day, reason: 'not-last-night', now: clock })));
    }

    // Today's cards, in a random order, with gaps between them.
    const view = rules.dayView(state, null, clock);
    assert.equal(view.day, appDay);
    const cards = [...view.cards, ...view.fun].filter((c) => c.status === 'todo');
    for (let i = cards.length - 1; i > 0; i -= 1) {
      const j = r.int(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    let sessions = r.pick([0, 0, 1, 1, 2, 3, 4]);
    for (const card of cards) {
      wait(60 + r.int(40 * MIN));
      if (isGoodnight(state.settings, clock)) break;
      if (sessions > 0 && r.chance(0.4)) {
        focus();
        sessions -= 1;
        wait(30 + r.int(5 * MIN));
      }
      const roll = r();
      if (roll < 0.12) {
        const reasons = SKIP_REASONS.map((x) => x.id).filter((x) => x !== 'not-last-night' && (x !== 'none-set' || card.allowNoneSet));
        const res = step('not today', rules.skipTask(state, { taskId: card.taskId, reason: r.pick(reasons), now: clock }));
        allow(res, ['next-day-only', 'not-scheduled', 'already-done'], 'not today');
        if (res.ok && r.chance(0.3)) {
          wait(r.int(600));
          step('unfold', ok(rules.unskipTask(state, { taskId: card.taskId, now: clock })));
        }
        continue;
      }
      if (roll > 0.82) continue; // not done today, and nothing is said about it
      if (card.steps && r.chance(0.7)) step('steps', ok(rules.setSteps(state, { taskId: card.taskId, day: appDay, n: r.int(card.steps.total + 2) })));
      const res = tickTask(card, appDay);
      if (!res) continue;
      const undoRoll = r();
      if (undoRoll < 0.1) {
        wait(r.int(590));
        const before = rules.wallet(state).balance;
        const cost = [...rules.dayView(state, null, clock).cards, ...rules.dayView(state, null, clock).fun].find((c) => c.taskId === card.taskId).undo;
        const undone = step('oops, undo', rules.undoTick(state, { tickId: res.tickId, now: clock }));
        if (allow(undone, ['spent'], 'oops, undo')) {
          assert.equal(cost.offered, true);
          assert.equal(rules.wallet(state).balance, before - cost.amount);
          if (r.chance(0.5)) tickTask(card, appDay);
        } else {
          assert.equal(cost.offered, false);
        }
      } else if (undoRoll < 0.16) {
        const late = step('undo too late', rules.undoTick(state, { tickId: res.tickId, now: plus(clock, 601 + r.int(3000)) }));
        assert.equal(late.error, 'too-late');
      }
      if (r.chance(0.12)) shopping();
    }
    while (sessions > 0 && !isGoodnight(state.settings, clock)) {
      focus();
      sessions -= 1;
      wait(60);
    }

    // A timer may still be running when Goodnight starts.
    if (r.chance(0.15) && !isGoodnight(state.settings, clock) && !state.timer) {
      const evening = at(dayOf(clock), '18:5' + r.int(10));
      if (evening > clock) {
        clock = evening;
        const task = r.pick(['piano', 'violin', 'focus', 'brush-pm']);
        allow(step('late timer', rules.startTimer(state, { taskId: task, now: clock })), ['already-done', 'not-scheduled', 'goodnight', 'timer-running'], 'late timer');
      }
    }
    const night = at(dayOf(clock), '19:0' + r.int(10));
    if (night > clock) clock = night;
    step('goodnight tick', ok(rules.tick(state, clock)));
    if (state.timer) assert.equal(state.timer.type, 'brush', 'only a brush timer may outlive the start of Goodnight');
    allow(step('timer at night', rules.startTimer(state, { taskId: 'focus', now: clock })), ['goodnight', 'not-scheduled'], 'timer at night');
    assert.equal(shop.buy(state, { rewardId: 'r-music', now: clock }).ok, false, 'the shop is closed at night');

    clock = at(dayOf(clock), '20:1' + r.int(10));
    if (r.chance(0.75)) grownUp(odd ? appDay : day);
    if (state.monsters.eggs > 0 && r.chance(0.6)) {
      const offer = levels.levelView(state, clock).offer;
      step('egg', ok(levels.pickEgg(state, { monsterId: r.pick(offer).id, name: r.chance(0.5) ? 'Bob' : '', now: clock })));
      if (r.chance(0.3)) step('companion', ok(levels.setCompanion(state, { monsterId: r.pick(state.monsters.owned).id })));
    }
    if (r.chance(0.1)) reload();
  }

  return { state, outcome, clock };
}

function dayOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function finalChecks(state, clock, outcome) {
  // Every screen's view can be built for the whole run.
  const today = rules.today(state, clock);
  for (let back = 0; back < 70; back += 7) {
    const w = insight.weekView(state, addDays(today, -back), clock);
    assert.equal(w.days.length, 7);
    for (const row of w.rows) assert.equal(row.cells.length, 7);
    for (const d of w.days) {
      const v = rules.dayView(state, d.day, clock);
      assert.equal(v.sunny, d.sunny);
      assert.ok(v.stars.slots.length === v.stars.threshold);
      insight.digest(state, d.day);
    }
  }
  const level = levels.levelView(state, clock);
  assert.equal(level.lifetime, rules.wallet(state).lifetime);
  assert.ok(level.sunnyDays >= 0 && level.bestRun >= level.currentRun);
  shop.shopView(state, clock);
  insight.flags(state, clock);
  insight.taskStats(state, clock);
  rules.lastNight(state, clock);
  rules.timerView(state, clock);

  // His history adds up to his wallet: nothing hidden changes the total.
  const lines = rules.history(state, { limit: 100000 });
  assert.equal(lines.reduce((s, l) => s + l.amount, 0), rules.wallet(state).balance);
  assert.ok(lines.every((l) => typeof l.text === 'string' && l.text.length > 0 && typeof l.icon === 'string' && l.icon.length > 0));
  assert.ok(!lines.some((l) => /undefined|null|NaN|\[object/.test(l.text)), 'no line shows a programming word');
  for (let i = 1; i < lines.length; i += 1) assert.ok(lines[i - 1].id > lines[i].id, 'newest first');

  // A backup round trip gives the same document (less the PIN and timer).
  const copy = JSON.parse(JSON.stringify(state));
  const file = backup.exportData(copy, clock);
  const read = backup.readImport(file.text, clock);
  assert.equal(read.ok, true);
  assert.deepEqual(read.notes, []);
  copy.pin = null;
  copy.timer = null;
  assert.deepEqual(JSON.parse(JSON.stringify(read.state)), copy);

  // No refusal outside the known, plain-worded ones.
  for (const code of Object.keys(outcome.refused)) assert.ok(rules.MESSAGES[code] || ['shop-closed', 'not-enough', 'owned', 'no-reward', 'too-many-wishes', 'shelf-full', 'goal-frozen', 'too-late', 'too-old'].includes(code), code);
}

test('simulation: six weeks with the ten named cards, checked after every step', () => {
  const { state, outcome, clock } = simulate(20270104, 42);
  assert.ok(outcome.steps > 700, `only ${outcome.steps} steps`);
  assert.ok(rules.wallet(state).lifetime > 800, 'he earned through the weeks');
  assert.ok(levels.sunnyTotal(state) >= 8);
  for (const key of ['tick', 'tick with timer', 'focus finish', 'approve', 'buy', 'oops, undo', 'last night: yes', 'not today']) {
    assert.ok(outcome.did[key] > 0, `the run exercised "${key}"`);
  }
  finalChecks(state, clock, outcome);
});

test('simulation: eight weeks with all 16 tasks on', () => {
  const { state, outcome, clock } = simulate(8675309, 56, { all: true });
  assert.ok(outcome.steps > 1200, `only ${outcome.steps} steps`);
  assert.ok(state.ledger.some((e) => e.type === 'correction'));
  assert.ok(state.ledger.some((e) => e.type === 'undo'));
  assert.ok(state.ledger.some((e) => e.type === 'refund'));
  assert.ok(state.ledger.some((e) => e.type === 'bonus' && e.sub === 'sunChest'));
  assert.ok(state.monsters.floorReached >= 3);
  finalChecks(state, clock, outcome);
});

test('simulation: five weeks from a Gentle start', () => {
  const { state, outcome, clock } = simulate(31337, 35, { gentle: true });
  assert.ok(outcome.steps > 400, `only ${outcome.steps} steps`);
  finalChecks(state, clock, outcome);
});

test('simulation: the same seed gives the same run, and another seed a different one', () => {
  const a = simulate(4242, 14);
  const b = simulate(4242, 14);
  const c = simulate(4243, 14);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
  assert.deepEqual(a.outcome, b.outcome);
  assert.notEqual(JSON.stringify(a.state.ledger), JSON.stringify(c.state.ledger));
});

test('simulation: many short runs with different seeds', () => {
  let steps = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const run = simulate(seed * 7919, 10, { gentle: seed % 3 === 0, all: seed % 3 === 1 });
    steps += run.outcome.steps;
    finalChecks(run.state, run.clock, run.outcome);
  }
  assert.ok(steps > 1500);
});
