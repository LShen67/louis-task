// Everything at once: random things a child and a grown-up could do, with every feature, on one device and on two,
// while time goes on and the clock is now and then put back. After each step the document must still be sound.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as pet from '../js/pet.js';
import { putIn, takeOut, potView } from '../js/pot.js';
import * as levels from '../js/levels.js';
import * as insight from '../js/insight.js';
import { FOODS, PET_ITEMS } from '../js/defaults.js';
import { addDays } from '../js/time.js';
import { MON, at, plus, rng, setup, checkInvariants } from './kit.test.mjs';
import { balance, family, sync } from './devices.mjs';

/** What could happen now. A refusal is as good an answer as any. */
function something(s, r, now) {
  const day = rules.today(s, now);
  const any = (list) => (list.length ? r.pick(list) : {});
  const ticks = Object.values(s.days).flatMap((d) => Object.values(d.ticks).flat());
  const before = addDays(day, -r.int(4));
  const taskId = any(s.tasks).id;
  const how = r.pick(['solo', 'reminded']);
  const reason = 'mistake';
  const deeds = [
    () => rules.completeTask(s, { taskId, how, already: r.chance(0.7), now }),
    () => rules.completeTask(s, { taskId, how: 'solo', already: true, now }),
    () => rules.completeTask(s, { taskId, day: before, how, now }),
    () => rules.completeTask(s, { taskId, day: before, how, by: 'parent', now }),
    () => rules.completeTask(s, { taskId: s.timer && s.timer.taskId, how, now }),
    () => rules.undoTick(s, { tickId: any(ticks.slice(-3)).id, now }),
    () => rules.skipTask(s, { taskId, reason: r.pick(['tired', 'none-set', 'no-time']), now }),
    () => rules.unskipTask(s, { taskId, now }),
    () => rules.focusAlready(s, { taskId: 'focus', now }),
    () => rules.startTimer(s, { taskId, now, open: r.chance(0.5), replace: r.chance(0.5) }),
    () => rules.stopTimer(s, { now }),
    () => { for (let i = 0; i < r.pick([1, 11]); i += 1) rules.countOpen(s, { useful: r.chance(0.3), now }); },
    () => {
      const e = any(s.ledger.filter((x) => x.sub === 'open' && x.type === 'spend').slice(-3));
      if (e.id) rules.uncountOpen(s, { day: e.day, ledgerId: e.id, now });
    },
    () => pet.buyItem(s, { itemId: r.pick(PET_ITEMS).id, now }),
    () => pet.useItem(s, { itemId: s.pet.items.length ? r.pick(s.pet.items) : null }),
    () => pet.goTrip(s, { tripId: r.pick(['playground', 'school']), now }),
    () => pet.comeHome(s),
    () => pet.feed(s, { foodId: r.pick(FOODS).id, now }),
    () => shop.buy(s, { rewardId: any(s.shop.rewards).id, now, preview: r.chance(0.8) }),
    () => shop.handBack(s, { ticketId: any(s.shop.tickets).id, by: 'child', now }),
    () => shop.markGiven(s, { ticketId: any(s.shop.tickets).id, now }),
    () => putIn(s, { coins: r.chance(0.3) ? balance(s) : r.pick([50, 100]), now }),
    () => putIn(s, { coins: r.pick([50, 200]), now }),
    () => takeOut(s, { coins: r.chance(0.3) ? levels.potOf(s) : r.pick([50, 100]), now }),
    () => rules.addCoins(s, { amount: r.pick([10, 50, 200]), now }),
    () => rules.takeBackAdded(s, { ledgerId: (rules.lastAdded(s, now) || {}).ledgerId, now }),
    () => rules.approveAll(s, { now }),
    () => rules.notYet(s, { tickId: any(ticks.filter((x) => x.state === 'pending')).id, now }),
    () => rules.correctEntry(s, { ledgerId: any(s.ledger.slice(-8)).id, reason, now }),
    () => rules.setHow(s, { tickId: any(ticks.slice(-6)).id, how, now }),
    () => rules.setTaskActive(s, { taskId, active: r.chance(0.7), now }),
    () => rules.saveSettings(s, { patch: { schoolHoliday: r.chance(0.5) }, now }),
    () => rules.saveTask(s, { task: { id: taskId, coins: r.pick([10, 15, 20]) }, now }),
    () => levels.pickEgg(s, { monsterId: any(levels.levelView(s, now).offer).id, now }),
    () => levels.setCompanion(s, { monsterId: any(s.monsters.owned).id }),
    () => levels.wearHat(s, { hatId: s.monsters.hats.length ? r.pick(s.monsters.hats) : null }),
  ];
  r.pick(deeds)();
}

function look(s, now) {
  const seen = [
    rules.dayView(s, null, now), rules.history(s), rules.delivery(s), pet.petView(s, now), shop.shopView(s, now),
    insight.weekView(s, null, now), insight.digest(s, rules.today(s, now)), insight.flags(s, now), potView(s, now),
  ];
  assert.doesNotMatch(JSON.stringify(seen), /NaN|undefined/);
}

function play(seed, count) {
  const r = rng(seed);
  const base = setup({ all: r.chance(0.5), fresh: r.chance(0.5) });
  let now = at(MON, '07:00');
  rules.addCoins(base, { amount: r.pick([10, 100, 1000]), now });
  const { cloud, devices } = count > 1 ? family(base, count) : { cloud: null, devices: [{ state: base }] };
  const shared = count > 1 ? { shared: true } : undefined;
  for (let i = 0; i < 70; i += 1) {
    const kind = r.int(12);
    if (kind === 0) now = plus(now, r.int(4) * 86400);
    else if (kind === 1 && count === 1) now = plus(now, -r.int(26) * 3600);
    else now = plus(now, kind < 6 ? r.int(90) * 60 : r.int(300));
    const { state } = r.pick(devices);
    rules.tick(state, now);
    something(state, r, now);
    checkInvariants(state, now, null, shared);
    look(state, now);
    if (count > 1 && r.chance(0.2)) for (const d of devices) sync(cloud, d, now);
  }
  if (count === 1) return;
  for (let i = 0; i < 4; i += 1) for (const d of devices) sync(cloud, d, now);
  const [a, b] = devices;
  assert.deepEqual([balance(a.state), a.state.pet, a.state.opens, a.state.useful, levels.potOf(a.state)],
    [balance(b.state), b.state.pet, b.state.opens, b.state.useful, levels.potOf(b.state)]);
}

test('everything: random days on one device keep the document sound', () => {
  for (let seed = 1; seed <= 30; seed += 1) play(seed, 1);
});

test('everything: random days on two devices end up the same', () => {
  for (let seed = 101; seed <= 115; seed += 1) play(seed, 2);
});
