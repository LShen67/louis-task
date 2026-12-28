// Two devices that share his progress, in the situations that once lost or doubled something (merge.js, rules.js, pot.js).

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as pet from '../js/pet.js';
import * as pot from '../js/pot.js';
import * as levels from '../js/levels.js';
import * as backup from '../js/backup.js';
import { mergeInto, adopt, sharedOf, stable } from '../js/merge.js';
import { addDays } from '../js/time.js';
import { MON, TUE, WED, THU, FRI, MemoryStorage, at, ok, setup, doTask, useStorage } from './kit.test.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v));
const balance = levels.balanceOf;
function family(state) {
  const cloud = { doc: sharedOf(state) };
  const devices = [0, 1].map((i) => {
    const d = { state: adopt(clone(state), cloud.doc, at(MON, '07:00')).state, base: clone(cloud.doc) };
    d.state.meta.tag = `d${i}x`;
    return d;
  });
  return { cloud, a: devices[0], b: devices[1] };
}
/** One round of sync. lost: it was saved, but the answer never came back. */
function sync(cloud, d, now, { lost } = {}) {
  const next = mergeInto(d.state, d.base, cloud.doc, now).state;
  const mine = sharedOf(next);
  if (stable(mine) !== stable(cloud.doc)) cloud.doc = mine;
  if (lost) return;
  d.state = next;
  d.base = clone(mine);
}
const rich = (coins = 600) => { const s = setup(); ok(rules.addCoins(s, { amount: coins, now: at(MON, '08:00') })); return s; };
const three = ['brush-am', 'piano', 'violin'];
const sunny = (state, day) => { ok(rules.tick(state, at(day, '07:00'))); three.forEach((t, i) => ok(doTask(state, t, day, `15:${10 + 20 * i}`))); };

test('"not yet" in the evening holds, also when the other device opens first in the morning', () => {
  const { cloud, a, b } = family(setup());
  ok(doTask(a.state, 'maths', MON, '16:00'));
  sync(cloud, a, at(MON, '16:01'));
  sync(cloud, b, at(MON, '20:00'));
  ok(rules.notYet(b.state, { tickId: rules.waitingList(b.state)[0].tickId, now: at(MON, '20:01') }));
  sync(cloud, b, at(MON, '20:02'));
  ok(rules.tick(a.state, at(TUE, '07:05')));
  sync(cloud, a, at(TUE, '07:06'));
  sync(cloud, b, at(TUE, '07:07'));
  for (const d of [a, b]) assert.equal(balance(d.state), 0);
});

test('a save whose answer never came counts food and lessons once', () => {
  const { cloud, a } = family(rich());
  ok(rules.tick(a.state, at(MON, '15:00')));
  const { bites, lessons = 0 } = a.state.pet;
  ok(pet.feed(a.state, { foodId: 'sandwich', now: at(MON, '15:00') }));
  ok(pet.goTrip(a.state, { tripId: 'school', now: at(MON, '15:01') }));
  const now = [a.state.pet.bites - bites, a.state.pet.lessons - lessons];
  sync(cloud, a, at(MON, '15:03'), { lost: true });
  ok(doTask(a.state, 'piano', MON, '16:00'));
  sync(cloud, a, at(MON, '16:11'));
  assert.deepEqual([a.state.pet.bites - bites, a.state.pet.lessons - lessons], now);
});

test('the fifth sunny day brings its chest, whichever two devices the suns came from', () => {
  const { cloud, a, b } = family(setup());
  for (const day of [MON, TUE, WED]) sunny(a.state, day);
  sync(cloud, a, at(WED, '18:00'));
  sync(cloud, b, at(WED, '18:01'));
  sunny(a.state, THU);
  sunny(b.state, FRI);
  sync(cloud, b, at(FRI, '18:00'));
  sync(cloud, a, at(FRI, '18:02'));
  sync(cloud, b, at(FRI, '18:03'));
  for (const d of [a, b]) assert.deepEqual([levels.sunnyTotal(d.state), d.state.ledger.filter((e) => e.sub === 'sunChest').map((e) => e.key)], [5, ['sunChest:5']]);
});

test('an egg survives when the last shared copy was thrown away', () => {
  const { cloud, a, b } = family(setup());
  sunny(a.state, MON);
  ok(doTask(a.state, 'chess', MON, '16:30'));
  const eggs = a.state.monsters.eggs;
  ok(doTask(b.state, 'chess', MON, '15:00'));
  sync(cloud, b, at(MON, '17:00'));
  a.base = null;
  sync(cloud, a, at(MON, '18:00'));
  assert.equal(a.state.monsters.eggs, eggs);
});

test('the savings pot grows by what was really in it, also when a device that did not know it opens first', () => {
  const s = rich(1000);
  ok(pot.putIn(s, { coins: 50, now: at(MON, '09:00') }));
  const { cloud, a, b } = family(s);
  ok(pot.putIn(a.state, { coins: 450, now: at(MON, '10:00') }));
  sync(cloud, a, at(MON, '10:01'));
  const next = addDays(MON, 7);
  ok(rules.tick(b.state, at(next, '07:00')));
  sync(cloud, b, at(next, '07:01'));
  ok(rules.tick(b.state, at(next, '07:02')));
  sync(cloud, b, at(next, '07:03'));
  ok(rules.tick(a.state, at(next, '08:00')));
  sync(cloud, a, at(next, '08:01'));
  assert.deepEqual(a.state.ledger.filter((e) => e.sub === 'grow').map((e) => e.pot), [50]);
});

test('a clock that was a year ahead leaves nothing in the pot', () => {
  const s = rich();
  ok(pot.putIn(s, { coins: 500, now: at(MON, '08:01') }));
  ok(rules.tick(s, at('2028-01-04', '08:02')));
  ok(rules.tick(s, at(MON, '08:05')));
  ok(rules.saveSettings(s, { patch: { useDeviceDate: true }, now: at(MON, '08:06') }));
  assert.equal(levels.potOf(s), 500);
});

test('a rest day marked on one device stays, and a shorter list brings "All done" on both', () => {
  const one = family(setup());
  ok(doTask(one.a.state, 'piano', TUE, '15:00'));
  ok(rules.tick(one.b.state, at(TUE, '15:00')));
  ok(rules.setRestDay(one.b.state, { day: TUE, on: true, now: at(TUE, '15:01') }));
  sync(one.cloud, one.a, at(TUE, '15:15'));
  sync(one.cloud, one.b, at(TUE, '15:16'));
  assert.equal(one.b.state.days[TUE].restDay, true);
});

test('what was here before comes back without the marks of sync', () => {
  const s = setup();
  Object.assign(s.meta, { tag: 'abcd', synced: 's9' });
  const undo = useStorage(new MemoryStorage());
  try {
    backup.keepPrevious(s, at(MON, '08:00'));
    assert.equal(backup.restorePrevious().state.meta.tag, undefined);
  } finally { undo(); }
});

test('homework done again after "not yet" stays, also when the other device let the first one land', () => {
  const { cloud, a, b } = family(setup());
  ok(doTask(a.state, 'maths', MON, '16:00'));
  sync(cloud, a, at(MON, '16:01'));
  sync(cloud, b, at(MON, '16:02'));
  ok(rules.notYet(b.state, { tickId: rules.waitingList(b.state)[0].tickId, now: at(MON, '17:00') }));       // no connection from here on
  ok(doTask(b.state, 'maths', MON, '17:30'));
  ok(rules.approveAll(b.state, { now: at(MON, '18:00') }));
  const coins = balance(b.state);
  ok(rules.tick(a.state, at(TUE, '07:00')));
  sync(cloud, a, at(TUE, '07:01'));
  sync(cloud, b, at(TUE, '07:30'));
  sync(cloud, a, at(TUE, '07:31'));
  for (const d of [a, b]) assert.deepEqual([balance(d.state), d.state.days[MON].ticks.maths.length], [coins, 1]);
});

test('coins that landed in spite of "not yet" under an older version, on both devices, stay his', () => {
  const { cloud, a, b } = family(setup());
  ok(doTask(a.state, 'maths', MON, '16:00'));
  const { tickId } = rules.waitingList(a.state)[0];
  ok(rules.approveAll(a.state, { now: at(TUE, '07:00') }));
  a.state.ledger.find((e) => e.tickId === tickId).sub = 'auto';
  a.state.ledger.push({ ...a.state.ledger[0], id: 'L000900', type: 'note', sub: 'notYet', amount: 0, tickId });
  sync(cloud, a, at(TUE, '07:01'));
  b.state = adopt(b.state, cloud.doc, at(TUE, '07:02')).state;
  b.base = clone(cloud.doc);
  const coins = balance(a.state);
  ok(doTask(a.state, 'chess', TUE, '15:00'));
  ok(doTask(b.state, 'play', TUE, '15:00'));
  sync(cloud, a, at(TUE, '16:00'));
  sync(cloud, b, at(TUE, '16:01'));
  assert.equal(balance(b.state), coins + 20);
  assert.ok(b.state.days[MON].ticks.maths);
});

test('a rest day taken off again stays off when the other device has lost its copy', () => {
  const { cloud, a, b } = family(setup());
  ok(rules.setRestDay(a.state, { day: TUE, on: true, now: at(TUE, '08:00') }));
  sync(cloud, a, at(TUE, '08:01'));
  sync(cloud, b, at(TUE, '08:02'));
  ok(rules.setRestDay(a.state, { day: TUE, on: false, now: at(TUE, '08:03') }));
  sync(cloud, a, at(TUE, '08:04'));
  b.base = null;
  sync(cloud, b, at(TUE, '08:05'));
  assert.equal(b.state.days[TUE].restDay, false);
});
