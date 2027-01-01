// Two or more devices, one child: what each did is kept, and what was done twice counts once.

import test from 'node:test';
import assert from 'node:assert/strict';

import { addDays } from '../js/time.js';
import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as shop from '../js/shop.js';
import * as pet from '../js/pet.js';
import { exportData, readImport } from '../js/backup.js';
import { mergeInto, sharedOf, isNewer, FORMAT } from '../js/merge.js';
import { MON, TUE, at, ok, setup, doTask, playFullDay } from './kit.test.mjs';
import { balance, coins, family, settle, sync } from './devices.mjs';

test('merge: work on two devices adds up', () => {
  const { cloud, devices: [a, b] } = family(setup());
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  ok(doTask(b.state, 'maths', MON, '16:00'));
  ok(rules.approveAll(b.state, { now: at(MON, '16:10') }));
  ok(rules.grownupBonus(b.state, { amount: 20, reason: 'started', now: at(MON, '16:11') }));
  settle(cloud, [a, b], at(MON, '17:00'));
  assert.equal(balance(a.state), 10 + 20 + 20);
  assert.deepEqual(Object.keys(a.state.days[MON].ticks).sort(), ['brush-am', 'maths']);
  // The homework and the surprise came from elsewhere, so they are shown on this device. His own tick is not news.
  assert.deepEqual(rules.delivery(a.state).items.map((x) => x.kind).sort(), ['approved', 'bonus'].sort());
  rules.markDelivered(a.state);
  assert.equal(rules.delivery(a.state).count, 0);
});

test('merge: the same task on both devices pays once', () => {
  const { cloud, devices: [a, b] } = family(setup());
  for (const d of [a, b]) ok(doTask(d.state, 'brush-am', MON, '07:10'));
  settle(cloud, [a, b], at(MON, '08:00'));
  assert.equal(balance(b.state), 10);
  assert.equal(b.state.days[MON].ticks['brush-am'].length, 1);
});

test('merge: homework that both devices approve by themselves overnight pays once', () => {
  const start = setup();
  ok(doTask(start, 'maths', MON, '16:00'));
  const { cloud, devices: [a, b] } = family(start);
  for (const d of [a, b]) {
    ok(rules.tick(d.state, at(TUE, '07:30')));
    assert.equal(balance(d.state), 20);
  }
  settle(cloud, [a, b], at(TUE, '07:31'));
  assert.equal(balance(a.state), 20);
  assert.equal(balance(b.state), 20);
  // One device approved, the other said "not yet": the coins he has seen stay.
  const c = family(start);
  ok(rules.approveAll(c.devices[0].state, { now: at(MON, '17:00') }));
  const tick = c.devices[1].state.days[MON].ticks.maths[0];
  ok(rules.notYet(c.devices[1].state, { tickId: tick.id, now: at(MON, '17:01') }));
  settle(c.cloud, c.devices, at(MON, '18:00'));
  assert.equal(balance(c.devices[1].state), 20);
  assert.equal(c.devices[1].state.days[MON].ticks.maths[0].state, 'done');
});

test('merge: an undo or a correction reaches the other device, and counts once', () => {
  const start = setup();
  const done = ok(doTask(start, 'brush-am', MON, '07:10'));
  const { cloud, devices: [a, b] } = family(start);
  ok(rules.undoTick(a.state, { tickId: done.tickId, now: at(MON, '07:14') }));
  settle(cloud, [a, b], at(MON, '07:15'));
  assert.equal(balance(b.state), 0);
  assert.equal(b.state.days[MON].ticks['brush-am'], undefined);
  // Undone on one, corrected on the other: the coins go back once.
  const c = family(start);
  const [x, y] = c.devices;
  ok(rules.undoTick(x.state, { tickId: done.tickId, now: at(MON, '07:14') }));
  ok(rules.correctEntry(y.state, { ledgerId: done.tick.ledgerId, reason: 'mistake', now: at(MON, '07:14') }));
  settle(c.cloud, c.devices, at(MON, '07:15'));
  assert.equal(balance(x.state), 0);
});

test('merge: stars earned on two devices together make the sun, and the bonus once', () => {
  const { cloud, devices: [a, b] } = family(setup({ tasksOn: ['brush-am', 'piano', 'violin'] }));
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  ok(doTask(a.state, 'piano', MON, '16:30'));
  ok(doTask(b.state, 'violin', MON, '16:30'));
  settle(cloud, [a, b], at(MON, '17:30'));
  assert.equal(cloud.doc.ledger.filter((e) => e.type === 'bonus' && e.sub === 'allDone').length, 1);
  assert.equal(cloud.doc.days[MON].sunny, true);
});

test('merge: the same coins cannot be spent on two devices', () => {
  const start = coins(setup({ fresh: true, before: true }), 60);
  const { cloud, devices: [a, b] } = family(start);
  ok(shop.buy(a.state, { rewardId: 'r-screen', now: at(MON, '16:00') }));
  ok(pet.buyItem(b.state, { itemId: 'grape', now: at(MON, '16:01') }));               // free
  ok(pet.buyItem(b.state, { itemId: 'ball', now: at(MON, '16:02') }));
  ok(pet.feed(b.state, { foodId: 'apple', now: at(MON, '16:03') }));
  settle(cloud, [a, b], at(MON, '16:10'));
  assert.equal(balance(a.state), 0);
  assert.equal(a.state.shop.tickets.length, 1, 'the ticket that was shared first stays');
  assert.deepEqual(a.state.pet.items, ['grape'], 'the ball went back');
  assert.equal(a.state.pet.bites, 0, 'and so did the apple');
  assert.equal(a.state.monsters.owned[0].paint, 'grape');
});

test('merge: a daily limit holds for all his devices together', () => {
  const { cloud, devices: [a, b] } = family(coins(setup({ fresh: true, before: true }), 600));
  for (const d of [a, b]) for (let i = 0; i < 2; i += 1) ok(shop.buy(d.state, { rewardId: 'r-screen', now: at(MON, `16:0${i}`) }));
  settle(cloud, [a, b], at(MON, '16:10'));
  assert.equal(b.state.shop.tickets.length, 2);
  assert.equal(balance(b.state), 600 - 120);
});

test('merge: the same hat, a ticket given and handed back, two feeds', () => {
  const start = coins(setup({ fresh: true, before: true }), 300);
  const bought = ok(shop.buy(start, { rewardId: 'r-screen', now: at(MON, '15:00') }));
  const { cloud, devices: [a, b] } = family(start);
  for (const d of [a, b]) ok(shop.buy(d.state, { rewardId: 'hat-crown', now: at(MON, '16:00') }));
  ok(shop.markGiven(a.state, { ticketId: bought.ticket.id, now: at(MON, '16:01') }));
  ok(shop.handBack(b.state, { ticketId: bought.ticket.id, now: at(MON, '16:01') }));
  ok(pet.feed(a.state, { foodId: 'apple', now: at(MON, '16:02') }));
  ok(pet.feed(b.state, { foodId: 'apple', now: at(MON, '16:03') }));
  settle(cloud, [a, b], at(MON, '16:10'));
  assert.deepEqual(b.state.monsters.hats, ['crown']);
  assert.equal(b.state.shop.tickets[0].state, 'enjoyed', 'the ticket was used, so its coins stay spent');
  assert.equal(balance(b.state), 300 - 60 - 30 - 20);
  assert.equal(b.state.pet.bites, 2);
});

test('merge: a grown-up changes the lists while he is playing', () => {
  const { cloud, devices: [a, b] } = family(setup());
  ok(rules.saveTask(b.state, { task: { id: 'maths', name: 'Maths sheet' }, now: at(MON, '09:00') }));
  const made = ok(rules.saveTask(b.state, { task: { name: 'Feed the cat', kind: 'must', block: 'evening', coins: 15, repeat: { type: 'daily' }, active: true }, now: at(MON, '09:01') }));
  ok(rules.setTaskActive(b.state, { taskId: 'chess', active: false, now: at(MON, '09:02') }));
  ok(rules.saveSettings(b.state, { patch: { lightsOut: '20:30', sound: false }, now: at(MON, '09:03') }));
  ok(rules.saveSettings(a.state, { patch: { theme: 'deepsea' }, now: at(MON, '09:04') }));
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  settle(cloud, [a, b], at(MON, '10:00'));
  const task = (id) => a.state.tasks.find((x) => x.id === id);
  assert.equal(task('maths').name, 'Maths sheet');
  assert.equal(task('chess').active, false);
  assert.ok(a.state.tasks.some((x) => x.name === 'Feed the cat' && x.active), JSON.stringify(made.error));
  assert.deepEqual([a.state.settings.lightsOut, a.state.settings.theme, b.state.settings.theme], ['20:30', 'deepsea', 'deepsea']);
  assert.deepEqual([a.state.settings.sound, b.state.settings.sound], [true, false], 'sound belongs to each device');
});

test('merge: eggs and monsters', () => {
  const start = coins(setup(), 510);
  assert.equal(start.monsters.eggs, 2);
  const { cloud, devices: [a, b] } = family(start);
  const offer = levels.levelView(a.state, at(MON, '16:00')).offer.map((x) => x.id);
  ok(levels.pickEgg(a.state, { monsterId: offer[0], name: 'One' }));
  ok(levels.pickEgg(b.state, { monsterId: offer[1], name: 'Two' }));
  coins(b.state, 990);
  settle(cloud, [a, b], at(MON, '16:10'));
  assert.deepEqual(a.state.monsters.owned.map((x) => x.name).sort(), ['One', 'Rooky', 'Two']);
  const { floor } = levels.floorOf(levels.lifetimeOf(a.state));
  assert.equal(a.state.monsters.eggs, floor - 2, 'one egg for each floor, less the two that hatched');
});

test('merge: what stays on the device', () => {
  const state = setup();
  state.pin = { salt: 'c2FsdA==', hash: 'aGFzaA==', recoverySalt: null, recoveryHash: null, failCount: 0, lockedUntil: null };
  ok(rules.startTimer(state, { taskId: 'brush-am', now: at(MON, '07:10') }));
  const doc = sharedOf(state);
  assert.equal('pin' in doc || 'timer' in doc, false, 'the PIN and a running timer are never shared');
  assert.ok(!/hash|salt/i.test(JSON.stringify(doc)));
  const other = setup();
  ok(doTask(other, 'maths', MON, '16:00'));
  const merged = mergeInto(state, doc, sharedOf(other), at(MON, '16:01')).state;
  assert.deepEqual(merged.pin, state.pin);
  assert.deepEqual(merged.timer, state.timer);
  assert.ok(merged.days[MON].ticks.maths);
  // Nothing that ties a device to its sync goes into a backup file.
  state.meta.tag = 'abc1';
  state.meta.synced = 'x';
  state.meta.late = [];
  const text = exportData(state, at(MON, '17:00')).text;
  assert.ok(!/"(tag|synced|late)"/.test(text));
  assert.equal(readImport(text, at(MON, '17:00')).ok, true);
});

test('merge: without the last shared copy nothing is lost and nothing pays twice', () => {
  const { cloud, devices: [a, b] } = family(coins(setup(), 120));
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  ok(shop.buy(a.state, { rewardId: 'r-music', now: at(MON, '08:00') }));
  sync(cloud, a, at(MON, '08:01'));
  ok(doTask(b.state, 'piano', MON, '16:30'));
  b.base = null;
  settle(cloud, [b, a], at(MON, '17:00'));
  assert.equal(balance(a.state), 120 + 10 + 15 - 30);
});

test('merge: a newer app is noticed', () => {
  assert.equal(isNewer(FORMAT), false);
  assert.equal(isNewer(FORMAT.map((n, i) => (i === 1 ? n + 1 : n))), true);
  assert.equal(isNewer(FORMAT.map((n) => n - 1)), false);
  assert.equal(isNewer(undefined), true);
});

test('merge: old days are folded once, whoever does it', () => {
  const state = setup();
  let day = MON;
  for (let i = 0; i < 185; i += 1) {
    day = addDays(MON, i);
    playFullDay(state, day);
    rules.markDelivered(state);
    if (i === 178) break;
  }
  const { cloud, devices: [a, b] } = family(state);
  for (let i = 0; i < 12; i += 1) {
    day = addDays(day, 1);
    for (const d of [a, b]) ok(rules.tick(d.state, at(day, '07:00')));
    ok(doTask(a.state, 'brush-am', day, '07:10'));
    ok(doTask(b.state, 'piano', day, '16:30'));
    rules.markDelivered(a.state);
    rules.markDelivered(b.state);
    if (i % 5 === 4) settle(cloud, [a, b], at(day, '17:00'));
  }
  settle(cloud, [a, b], at(day, '18:00'));
  assert.ok(a.state.archive && a.state.archive.days > 0, 'something was folded');
  assert.equal(levels.lifetimeOf(a.state), levels.lifetimeOf(b.state));
  const plain = levels.sunnyTotal(a.state);
  assert.ok(plain >= 179, `the sunny days are all still counted (${plain})`);
});

test('coins a grown-up adds on one device reach the other once, and are taken back once', () => {
  const { cloud, devices } = family(setup());
  const [a, b] = devices;
  const now = at(MON, '17:00');
  const gift = ok(rules.addCoins(a.state, { amount: 300, reason: 'Birthday', now }));
  settle(cloud, devices, now);
  assert.deepEqual(devices.map((d) => rules.wallet(d.state).balance), [300, 300]);
  assert.match(rules.delivery(b.state).items[0].text, /Coins from a grown-up: Birthday/);
  ok(rules.takeBackAdded(a.state, { ledgerId: gift.ledgerId, now }));
  ok(rules.takeBackAdded(b.state, { ledgerId: gift.ledgerId, now }));
  settle(cloud, devices, now);
  assert.deepEqual(devices.map((d) => rules.wallet(d.state).balance), [0, 0]);
});

test('merge: one eye break ticked on two devices pays once, and the most for a day holds for both together', () => {
  let { cloud, devices: [a, b] } = family(setup());
  ok(rules.focusAlready(a.state, { taskId: 'focus', now: at(MON, '12:00') }));
  ok(rules.focusAlready(b.state, { taskId: 'focus', now: at(MON, '12:02') }));
  settle(cloud, [a, b], at(MON, '13:00'));
  assert.equal(balance(a.state), 10);
  ({ cloud, devices: [a, b] } = family(setup()));
  for (const time of ['10:00', '11:00', '12:00', '13:00', '14:00']) {
    ok(rules.focusAlready(a.state, { taskId: 'focus', now: at(MON, time) }));
    ok(rules.focusAlready(b.state, { taskId: 'focus', now: at(MON, time.replace(':00', ':30')) }));
  }
  settle(cloud, [a, b], at(MON, '15:00'));
  assert.equal(balance(b.state), 50);                   // five each, and five are paid
});

test('merge: a card that came on with an update and was switched off stays off when another device updates later', () => {
  const old = setup();
  Object.assign(old.tasks.find((t) => t.id === 'bed'), { name: 'In bed on time', kind: 'must', active: false });
  old.shop.set = 8;
  const copy = () => JSON.parse(JSON.stringify(old));
  const a = rules.sanitize(copy(), at(TUE, '08:00')).state;
  assert.equal(a.tasks.find((t) => t.id === 'bed').active, true);
  ok(rules.setTaskActive(a, { taskId: 'bed', active: false, now: at(TUE, '08:01') }));
  const b = rules.sanitize(copy(), at(TUE, '18:00')).state;
  const both = mergeInto(b, sharedOf(old), sharedOf(a), at(TUE, '18:00')).state;
  assert.equal(both.tasks.find((t) => t.id === 'bed').active, false);
});

test('merge: a visit to the nursery on each of two devices teaches two tricks', () => {
  const { cloud, devices: [a, b] } = family(coins(setup(), 90));
  ok(pet.goTrip(a.state, { tripId: 'school', now: at(MON, '10:00') }));
  ok(pet.goTrip(b.state, { tripId: 'school', now: at(MON, '10:05') }));
  settle(cloud, [a, b], at(MON, '12:00'));
  assert.deepEqual([a.state.pet.lessons, balance(a.state)], [2, 30]);
});

test('merge: a visit to the nursery from before it taught tricks is one lesson, though two devices update apart', () => {
  const old = coins(setup(), 60);
  ok(pet.goTrip(old, { tripId: 'school', now: at(MON, '08:00') }));
  delete old.pet.lessons;
  const base = sharedOf(old);
  const load = () => rules.sanitize(JSON.parse(JSON.stringify(old)), at(MON, '09:00')).state;
  const [a, b] = [load(), load()];
  assert.equal(mergeInto(b, base, sharedOf(a), at(MON, '10:00')).state.pet.lessons, 1);
  assert.equal(mergeInto(a, base, base, at(MON, '10:00')).state.pet.lessons, 1);
});

test('merge: a trip and clothes swapped on both devices, with coins for one: what stays is there', () => {
  let { cloud, devices: [a, b] } = family(coins(setup(), 30));
  ok(pet.goTrip(a.state, { tripId: 'playground', now: at(MON, '10:00') }));
  ok(pet.goTrip(b.state, { tripId: 'playground', now: at(MON, '10:05') }));
  settle(cloud, [a, b], at(MON, '10:10'));
  for (const d of [a, b]) {
    assert.equal(balance(d.state), 10);
    assert.equal(pet.tripNow(d.state, at(MON, '10:30')).at, at(MON, '10:00').toISOString());
  }
  ({ cloud, devices: [a, b] } = family(coins(setup(), 60)));
  ok(pet.buyItem(a.state, { itemId: 'stripes', now: at(MON, '10:00') }));
  ok(pet.buyItem(b.state, { itemId: 'raincoat', now: at(MON, '10:05') }));
  settle(cloud, [a, b], at(MON, '10:10'));
  assert.deepEqual([b.state.pet.items, b.state.pet.wear, balance(b.state)], [['stripes'], ['stripes'], 20]);
});
