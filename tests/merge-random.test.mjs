// Random days on three devices that sync now and then, and lose their last shared copy now and then.
// More of them: SEEDS=500 FROM=1000 node --test tests/merge-random.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { addDays } from '../js/time.js';
import { FOODS, PET_ITEMS, tasksInOrder, isScheduled, MONSTERS } from '../js/defaults.js';
import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as shop from '../js/shop.js';
import * as pet from '../js/pet.js';
import { MON, TUE, WED, at, plus, ok, setup, doTask, rng } from './kit.test.mjs';
import { coins, family, settle, sync } from './devices.mjs';

const SEEDS = Number(process.env.SEEDS) || 12;
const FROM = Number(process.env.FROM) || 1;

// ---------------------------------------------------------------------------------------------------------------
// Random days on several devices
// ---------------------------------------------------------------------------------------------------------------

/** One random thing a child or a grown-up could do. Refusals are fine. */
function anything(s, r, now, day) {
  const ticks = Object.values(s.days).flatMap((d) => Object.values(d.ticks).flat());
  const tasks = tasksInOrder(s).filter((t) => t.kind !== 'focus' && isScheduled(s, t, day));
  const real = s.shop.rewards.filter((x) => x.active);
  const some = (list) => (list.length ? r.pick(list) : {});
  switch (r.int(30)) {
    case 0: case 1: case 2: case 3: case 4: case 5: case 6: {
      const t = some(tasks);
      if (!t.id) return;
      const how = t.kind === 'must' ? (r.chance(0.7) ? 'solo' : 'reminded') : undefined;
      if (['brush', 'music'].includes(t.timer.type)) rules.startTimer(s, { taskId: t.id, now: plus(now, -900) });
      rules.completeTask(s, { taskId: t.id, how, now });
      s.timer = null;
      return;
    }
    case 7: rules.undoTick(s, { tickId: some(ticks).id, now }); return;
    case 8: rules.skipTask(s, { taskId: some(tasks).id, reason: 'tired', now }); return;
    case 9: rules.approveAll(s, { now }); return;
    case 10: rules.notYet(s, { tickId: some(ticks.filter((t) => t.state === 'pending')).id, now }); return;
    case 11: rules.correctEntry(s, { ledgerId: some(rules.correctableList(s, now)).ledgerId, reason: 'mistake', now }); return;
    case 12: rules.setHow(s, { tickId: some(ticks).id, how: r.pick(['solo', 'reminded']), now }); return;
    case 13:
      if (r.chance(0.5)) rules.grownupBonus(s, { amount: r.pick([10, 20, 30]), reason: 'started', now });
      else if (r.chance(0.6)) rules.addCoins(s, { amount: r.pick([10, 50, 200]), now });
      else rules.takeBackAdded(s, { ledgerId: (rules.lastAdded(s, now) || {}).ledgerId, now });
      return;
    case 14: rules.setRestDay(s, { day: addDays(day, -r.int(3)), on: r.chance(0.5), now }); return;
    case 15: case 16: shop.buy(s, { rewardId: some(real).id, now, preview: true }); return;
    case 17: shop.handBack(s, { ticketId: some(s.shop.tickets).id, by: r.pick(['child', 'parent']), now }); return;
    case 18: shop.markGiven(s, { ticketId: some(s.shop.tickets).id, now }); return;
    case 19: case 20: pet.feed(s, { foodId: r.pick(FOODS).id, now }); return;
    case 21: pet.buyItem(s, { itemId: r.pick(PET_ITEMS).id, now }); return;
    case 22:
      if (r.chance(0.5)) for (let i = 0; i < 6; i += 1) rules.countOpen(s, { now });
      if (r.chance(0.2)) pet.goTrip(s, { tripId: r.pick(['playground', 'school']), now });
      else if (r.chance(0.1)) pet.comeHome(s);
      pet.useItem(s, { itemId: r.pick(['own', 'meadow', ...PET_ITEMS.map((x) => x.id)]) }); return;
    case 23: {
      const e = [...s.ledger].reverse().find((x) => x.type === 'spend' && (x.itemId || x.hatId));
      if (e) (e.itemId ? pet.undoItem : shop.undoHat)(s, { ledgerId: e.id, now });
      return;
    }
    case 24: levels.pickEgg(s, { monsterId: r.pick(MONSTERS).id }); return;
    case 25: levels.setCompanion(s, { monsterId: some(s.monsters.owned).id }); return;
    case 26: levels.wearHat(s, { hatId: r.pick([null, ...s.monsters.hats]) }); return;
    case 27:
      if (r.chance(0.5)) shop.addWish(s, { icon: '⭐', text: `Wish ${r.int(100)}`, now });
      else shop.priceWish(s, { wishId: some(s.shop.wishes.filter((w) => w.state === 'open')).id, shelf: r.pick(['today', 'week', 'big']), price: 100 });
      return;
    case 28:
      if (r.chance(0.4)) rules.saveTask(s, { task: { id: some(tasks).id, coins: r.pick([10, 15, 25]) }, now });
      else if (r.chance(0.5)) rules.setTaskActive(s, { taskId: r.pick(s.tasks).id, active: r.chance(0.7), now });
      else rules.moveTask(s, { taskId: r.pick(s.tasks).id, dir: r.pick(['up', 'down']) });
      return;
    default:
      if (r.chance(0.5)) shop.setGoal(s, { rewardId: some(real).id });
      else shop.setRewardActive(s, { rewardId: r.pick(s.shop.rewards).id, active: r.chance(0.6) });
  }
}

test('merge: random days on three devices always end up the same, and nothing is paid twice', () => {
  for (let seed = FROM; seed < FROM + SEEDS; seed += 1) {
    const r = rng(seed);
    const { cloud, devices } = family(coins(setup({ fresh: r.chance(0.5) }), r.pick([0, 60, 300])), 3);
    let day = MON;
    try {
      for (let d = 0; d < 6; d += 1) {
        let now = at(day, '07:05');
        for (let step = 0; step < 36; step += 1) {
          const dev = r.pick(devices);
          ok(rules.tick(dev.state, now));
          anything(dev.state, r, now, day);
          if (r.chance(0.1)) rules.markDelivered(dev.state);
          if (r.chance(0.02)) dev.base = null;                                          // the last shared copy was lost
          if (r.chance(0.18)) sync(cloud, r.pick(devices), now);
          now = plus(now, 60 * (3 + r.int(24)));
          if (now >= at(day, '19:00')) break;
        }
        day = addDays(day, 1);
      }
      const end = at(day, '09:00');
      for (const dev of devices) ok(rules.tick(dev.state, end));
      settle(cloud, devices, end);
      const earns = new Map();
      for (const e of cloud.doc.ledger) if (e.type === 'earn' && e.tickId) earns.set(e.tickId, (earns.get(e.tickId) || 0) + 1);
      assert.ok([...earns.values()].every((n) => n === 1), 'a tick is paid once');
    } catch (err) {
      err.message = `seed ${seed}, ${day}: ${err.message}`;
      throw err;
    }
  }
});

test('merge: a tick made on one device is never lost', () => {
  for (let seed = FROM; seed < FROM + SEEDS; seed += 1) {
    const r = rng(1000 + seed);
    const { cloud, devices } = family(setup(), 3);
    const made = new Set();
    let day = MON;
    for (const d of [MON, TUE, WED]) {
      day = d;
      for (const task of ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles']) {
        const dev = r.pick(devices);
        ok(rules.tick(dev.state, at(day, '06:50')));
        if (!isScheduled(dev.state, dev.state.tasks.find((t) => t.id === task), day)) continue;
        if (dev.state.days[day] && dev.state.days[day].ticks[task]) continue;
        ok(doTask(dev.state, task, day, `1${5 + r.int(3)}:${10 + r.int(40)}`));
        made.add(`${day} ${task}`);
        if (r.chance(0.3)) sync(cloud, r.pick(devices), at(day, '18:30'));
      }
    }
    settle(cloud, devices, at(day, '18:40'));
    for (const x of made) {
      const [d, task] = x.split(' ');
      assert.ok(cloud.doc.days[d].ticks[task], `seed ${seed}: ${x} is there`);
    }
    assert.equal(Object.values(cloud.doc.days).reduce((n, d) => n + Object.keys(d.ticks).length, 0), made.size);
  }
});
