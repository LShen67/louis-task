// His pet: hunger, food, tricks, looks and the room. Also screen time's daily limit, and older saved data.
import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as levels from '../js/levels.js';
import * as backup from '../js/backup.js';
import * as petRules from '../js/pet.js';
import { FOODS, LESSONS, PET_ITEMS, TRICKS, TRIPS, TUMMY, SOLO_STEPS } from '../js/defaults.js';
import { monsterSvg, MONSTER_IDS, MOODS, WEAR_IDS } from '../js/art.js';
import { PLACE_IDS } from '../js/petart.js';
import { addDays } from '../js/time.js';
import { MON, TUE, WED, at, plus, ok, bad, setup, checkInvariants } from './kit.test.mjs';

/** A state with about `coins` coins, all seen. */
function rich(coins, opts) {
  const state = setup(opts);
  for (let i = 0; i < coins; i += 30) ok(rules.grownupBonus(state, { amount: 30, reason: 'started', now: at(MON, '06:50') }));
  rules.markDelivered(state);
  return state;
}
const n = (state, now) => petRules.tummy(state, now).n;

test('pet: it gets one bite hungrier at breakfast time, at lunchtime and at teatime, and stops at empty', () => {
  const state = setup();                                                 // set up at 06:45 with 3 bites
  assert.equal(n(state, at(MON, '06:50')), 3);
  assert.equal(n(state, at(MON, '07:00')), 2, 'breakfast is at wake-up time');
  assert.equal(n(state, at(MON, '11:59')), 2);
  assert.equal(n(state, at(MON, '12:00')), 1, 'lunch is when the afternoon begins');
  assert.deepEqual(petRules.tummy(state, at(MON, '13:00')), { n: 1, of: 5, level: 'peckish', words: 'Getting hungry' });
  assert.equal(n(state, at(MON, '17:29')), 1);
  assert.equal(n(state, at(MON, '17:30')), 0, 'tea is when the evening begins');
  assert.deepEqual(petRules.tummy(state, at(MON, '18:00')), { n: 0, of: 5, level: 'hungry', words: 'Very hungry' });
  // A full tummy lasts until lunchtime of the day after next: five mealtimes.
  const full = rich(50);
  while (petRules.feed(full, { foodId: 'apple', now: at(MON, '18:00') }).ok) { /* until it is full */ }
  assert.deepEqual([[TUE, '07:00'], [TUE, '12:00'], [TUE, '17:30'], [WED, '07:00'], [WED, '11:59'], [WED, '12:00']].map(([d, t]) => n(full, at(d, t))), [4, 3, 2, 1, 1, 0]);
  assert.equal(petRules.tummy(state, at(TUE, '07:00')).level, 'hungry');
  assert.equal(n(state, at(addDays(MON, 40), '12:00')), 0, 'a long time away is no worse than a day');
  // The times follow the settings.
  ok(rules.saveSettings(state, { patch: { wake: '08:30' }, now: at(MON, '06:50') }));
  assert.equal(n(state, at(MON, '08:00')), 3);
  assert.equal(n(state, at(MON, '08:30')), 2);
});

test('pet: hunger never costs him anything but the food', () => {
  const state = rich(120);
  const before = JSON.stringify({ w: rules.wallet(state), l: levels.levelView(state, at(MON, '08:00')).stage, m: state.monsters });
  ok(rules.tick(state, at(addDays(MON, 60), '12:00')));
  assert.equal(petRules.petView(state, at(addDays(MON, 60), '12:00')).tummy.level, 'hungry');
  assert.equal(JSON.stringify({ w: rules.wallet(state), l: levels.levelView(state, at(addDays(MON, 60), '12:00')).stage, m: state.monsters }), before);
  // The smallest task pays for a snack.
  assert.ok(Math.min(...FOODS.map((f) => f.price)) <= 10);
});

test('pet: food fills the tummy, costs its price, and what does not fit is refused', () => {
  const state = rich(120);
  const now = at(MON, '08:00');                                          // 2 of 5
  const r = ok(petRules.feed(state, { foodId: 'sandwich', now }));
  assert.equal(r.tummy.n, 4);
  assert.equal(rules.wallet(state).balance, 100);
  bad(petRules.feed(state, { foodId: 'sandwich', now: plus(now, 10) }), 'too-big');
  ok(petRules.feed(state, { foodId: 'apple', now: plus(now, 20) }));
  bad(petRules.feed(state, { foodId: 'apple', now: plus(now, 30) }), 'full');
  assert.equal(rules.wallet(state).balance, 90, 'a refusal costs nothing');
  assert.equal(n(state, at(MON, '17:30')), 3, 'lunch and tea');
  assert.equal(n(state, at(TUE, '18:00')), 0);
  const line = rules.history(state, {})[0];
  assert.deepEqual([line.icon, line.text, line.amount], ['🍎', 'Food: Crunchy apple', -10]);
  assert.equal(rules.wallet(state).lifetime, 120, 'the Tower does not mind');
  bad(petRules.feed(state, { foodId: 'gravel', now }), 'no-food');
  const poor = setup();
  assert.equal(bad(petRules.feed(poor, { foodId: 'apple', now }), 'not-enough').toGo, 10);
  bad(petRules.feed(setup({ starter: false }), { foodId: 'apple', now }), 'no-pet');
  checkInvariants(state, plus(now, 40), []);
});

test('pet: three bites a day keep it happy, which is about 30 coins', () => {
  const state = rich(600);
  let spent = 0;
  for (let i = 0; i < 14; i += 1) {
    const now = at(addDays(MON, i), '18:00');
    ok(rules.tick(state, now));
    const before = rules.wallet(state).balance;
    while (petRules.feed(state, { foodId: 'apple', now }).ok) { /* until it is full */ }
    spent += before - rules.wallet(state).balance;
    assert.equal(n(state, now), TUMMY);
  }
  assert.equal(spent, 50 + 13 * 30, 'the first day fills it up, then 30 coins a day');
});

test('pet: with "gets hungry" switched off it never does', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { petHunger: false }, now: at(MON, '07:00') }));
  const t = petRules.tummy(state, at(addDays(MON, 30), '12:00'));
  assert.equal(t.n, 2);
  assert.equal(t.level, 'fine');
  // Also when the switch goes off while it is hungry or empty: it is never hungry then, whatever it last ate.
  for (const food of [1, 0]) {
    const low = setup();
    low.pet.food = food;
    low.pet.at = at(MON, '18:00').toISOString();
    assert.equal(petRules.tummy(low, at(MON, '18:05')).n, food);
    ok(rules.saveSettings(low, { patch: { petHunger: false }, now: at(MON, '18:06') }));
    assert.deepEqual([petRules.tummy(low, at(MON, '18:07')).n, petRules.tummy(low, at(addDays(MON, 9), '12:00')).level], [2, 'fine']);
    ok(rules.saveSettings(low, { patch: { petHunger: true }, now: at(MON, '18:08') }));
    assert.equal(petRules.tummy(low, at(MON, '18:09')).n, food, 'switched on again, it is as hungry as it was');
  }
});

test('pet: food makes it grow, and every new size brings a trick, told once', () => {
  const state = rich(3000);
  assert.deepEqual(petRules.petView(state, at(MON, '07:00')).tricks.map((t) => t.known), TRICKS.concat(LESSONS).map((t, i) => i === 0), 'it can wave from the start');
  const learned = [];
  for (let i = 0; i < 110; i += 1) {
    const now = at(addDays(MON, i), '18:00');
    ok(rules.tick(state, now));
    for (;;) {
      const r = petRules.feed(state, { foodId: 'apple', now });
      if (!r.ok) break;
      assert.equal(r.grew, r.events.some((e) => e.type === 'grow'));
      if (r.trick) learned.push([r.trick.id, state.pet.bites]);
    }
  }
  assert.deepEqual(learned, TRICKS.slice(1).map((t, i) => [t.id, SOLO_STEPS[i]]));
  const v = petRules.petView(state, at(addDays(MON, 110), '12:00'));
  assert.ok(v.tricks.slice(0, TRICKS.length).every((t) => t.known));
  assert.equal(v.nextTrick, null);
});

test('pet: tricks it learned by the earlier rule are kept', () => {
  const doc = JSON.parse(JSON.stringify(setup()));
  doc.pet.bites = 21;
  delete doc.pet.tricks;
  doc.monsters.stage = 1;
  const { state, notes } = rules.sanitize(doc, at(MON, '08:00'));
  assert.deepEqual(notes, []);
  assert.equal(state.pet.tricks, 3);
  assert.deepEqual(petRules.petView(state, at(MON, '08:00')).tricks.filter((t) => t.known).map((t) => t.id), ['wave', 'jump', 'spin']);
  checkInvariants(state, at(MON, '08:00'));
});

test('pet: the first colour is free, then things cost coins and are his for good', () => {
  const state = rich(300);
  const now = at(MON, '08:00');
  let v = petRules.petView(state, now);
  assert.equal(v.paints[0].id, 'own');
  assert.ok(v.paints.slice(1).every((p) => p.free && p.canBuy));
  const free = ok(petRules.buyItem(state, { itemId: 'grape', now }));
  assert.deepEqual([free.price, free.ledgerId], [0, null]);
  assert.equal(rules.wallet(state).balance, 300);
  assert.equal(levels.levelView(state, now).companion.paint, 'grape');
  v = petRules.petView(state, now);
  assert.ok(v.paints.slice(1).filter((p) => !p.owned).every((p) => p.price === 30 && !p.free));
  bad(petRules.buyItem(state, { itemId: 'grape', now }), 'owned');

  ok(petRules.buyItem(state, { itemId: 'cape', now }));
  ok(petRules.buyItem(state, { itemId: 'beach', now }));
  ok(petRules.buyItem(state, { itemId: 'ball', now }));
  assert.equal(rules.wallet(state).balance, 300 - 60 - 80 - 40);
  assert.deepEqual([state.pet.extra, state.pet.room, state.pet.out], ['cape', 'beach', ['ball']]);
  // On, off and back again costs nothing.
  ok(petRules.useItem(state, { itemId: 'cape' }));
  ok(petRules.useItem(state, { itemId: 'ball' }));
  ok(petRules.useItem(state, { itemId: 'meadow' }));
  ok(petRules.useItem(state, { itemId: 'own' }));
  assert.deepEqual([state.pet.extra, state.pet.room, state.pet.out, state.monsters.owned[0].paint], [null, 'meadow', [], 'own']);
  ok(petRules.useItem(state, { itemId: 'grape' }));
  bad(petRules.useItem(state, { itemId: 'space' }), 'not-owned');
  bad(petRules.buyItem(state, { itemId: 'dragon', now }), 'no-item');
  bad(petRules.buyItem(state, { itemId: 'space', now }), 'not-enough');
  assert.equal(rules.history(state, {})[0].text, 'For my pet: Bouncy ball');
  checkInvariants(state, now, []);
});

test('pet: "Oops, undo" gives the coins back for 10 minutes and takes the thing off', () => {
  const state = rich(200);
  const now = at(MON, '08:00');
  ok(petRules.buyItem(state, { itemId: 'grape', now }));                 // the free one
  const r = ok(petRules.buyItem(state, { itemId: 'sky', now: plus(now, 60) }));
  assert.equal(petRules.petView(state, plus(now, 120)).undo.itemId, 'sky');
  bad(petRules.undoItem(state, { ledgerId: r.ledgerId, now: plus(now, 60 + 601) }), 'too-late');
  assert.equal(petRules.petView(state, plus(now, 60 + 601)).undo, null);
  ok(petRules.undoItem(state, { ledgerId: r.ledgerId, now: plus(now, 120) }));
  assert.equal(rules.wallet(state).balance, 210);
  assert.equal(state.monsters.owned[0].paint, 'own');
  assert.deepEqual(state.pet.items, ['grape']);
  bad(petRules.undoItem(state, { ledgerId: r.ledgerId, now: plus(now, 130) }), 'already-undone');
  assert.equal(rules.history(state, {}).length, 7, 'only the surprises: the pair is hidden');
  checkInvariants(state, plus(now, 130), []);
});

test('pet: a device date that was wrong does not leave it fed for years, or starving', () => {
  const state = rich(60);
  ok(petRules.feed(state, { foodId: 'apple', now: at('2031-01-01', '12:00') }));
  ok(rules.tick(state, at(MON, '18:00')));
  assert.equal(state.pet.at, at(MON, '18:00').toISOString());
  assert.equal(n(state, at(TUE, '07:00')), petRules.tummy(state, at(MON, '18:00')).n - 1);
});

test('pet: every item has a kind, a fair price and a short name', () => {
  assert.equal(new Set([...PET_ITEMS.map((x) => x.id), 'own', 'meadow']).size, PET_ITEMS.length + 2);
  for (const x of PET_ITEMS) {
    assert.ok(['paint', 'extra', 'wear', 'room', 'toy'].includes(x.kind));
    assert.ok(x.price >= 30 && x.price <= 150 && x.price % 10 === 0);
    assert.ok(x.name.length <= 16);
  }
});

test('screen time: 10 minutes at a time, twice a day at most, and tickets cannot be piled up', () => {
  const state = rich(600, { fresh: true });
  const buy = (day, time) => shop.buy(state, { rewardId: 'r-screen', now: at(day, time) });
  const card = (day, time) => shop.shopView(state, at(day, time)).shelves[0].items.find((x) => x.id === 'r-screen');
  assert.equal(card(MON, '08:00').name, '10 minutes of screen time');
  assert.equal(card(MON, '08:00').leftToday, 2);
  const first = ok(buy(MON, '08:00'));
  ok(buy(MON, '08:01'));
  bad(buy(MON, '08:02'), 'day-limit');
  assert.deepEqual([card(MON, '08:02').canBuy, card(MON, '08:02').limitText], [false, 'That is all for today. More tomorrow.']);
  ok(rules.tick(state, at(TUE, '07:00')));
  bad(buy(TUE, '08:00'), 'use-first');
  ok(shop.markGiven(state, { ticketId: first.ticket.id, now: at(TUE, '08:01') }));
  ok(buy(TUE, '08:02'));
  bad(buy(TUE, '08:03'), 'use-first');
  // A ticket handed back does not count.
  const t = state.shop.tickets.filter((x) => x.state === 'waiting');
  ok(shop.handBack(state, { ticketId: t[t.length - 1].id, by: 'child', now: at(TUE, '08:04') }));
  ok(buy(TUE, '08:05'));
  // A grown-up can change or drop the limit.
  ok(shop.saveReward(state, { reward: { id: 'r-screen', perDay: 1 } }));
  assert.equal(card(TUE, '08:06').canBuy, false);
  ok(shop.saveReward(state, { reward: { id: 'r-screen', perDay: 0 } }));
  assert.equal(card(TUE, '08:06').canBuy, true);
  checkInvariants(state, at(TUE, '08:06'), []);
});

/** Saved data as the app wrote it before the pet and the present rewards. */
function olderData(change) {
  const state = setup();
  if (change) change(state);
  const doc = JSON.parse(JSON.stringify(state));
  delete doc.pet;
  delete doc.shop.set;
  delete doc.settings.petHunger;
  for (const r of doc.shop.rewards) delete r.perDay;
  for (const o of doc.monsters.owned) delete o.paint;
  doc.tasks = doc.tasks.filter((t) => t.id !== 'cutlery').map((t, i) => ({ ...t, order: i + 1 }));
  return doc;
}

test('older data: the pet, the eating card and the present rewards are brought in, once', () => {
  let ticket;
  const doc = olderData((state) => {
    for (let i = 0; i < 4; i += 1) ok(rules.grownupBonus(state, { amount: 30, reason: 'started', now: at(MON, '08:00') }));
    ticket = ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '09:00') })).ticket;
    ok(shop.setRewardActive(state, { rewardId: 'r-make', active: false }));
    ok(shop.saveReward(state, { reward: { name: 'Choose the pudding', shelf: 'week', price: 100 } }));
    ok(rules.tick(state, at(TUE, '07:00')));
  });
  const { state, notes } = rules.sanitize(doc, at(TUE, '08:00'));
  assert.deepEqual(notes, [], 'nothing was wrong, so nothing is reported as repaired');
  const by = Object.fromEntries(state.shop.rewards.map((r) => [r.id, r]));
  assert.deepEqual(state.shop.rewards.filter((r) => r.active && r.shelf !== 'hat').map((r) => [r.id.replace(/^R\d+$/, 'theirs'), r.shelf, r.price]), [
    ['r-screen', 'today', 50], ['r-film', 'week', 400], ['r-chess-night', 'week', 400], ['r-outing', 'big', 1800], ['theirs', 'week', 100],
    ['r-walk', 'week', 200], ['r-swim', 'big', 800], ['r-food', 'big', 600], ['r-parkrun', 'big', 1000], ['r-museum', 'big', 1800], ['r-day', 'big', 4000], ['r-seaside', 'big', 7500],
    ['r-logo', 'big', 2500], ['r-watch', 'today', 100],
  ]);
  assert.equal(by['r-run'].active, false, 'the shelf already holds four, one of them theirs: this one waits, switched off');
  for (const id of ['r-friend', 'r-music', 'r-story', 'r-game', 'r-show', 'r-make', 'r-book', 'r-set']) assert.equal(by[id].active, false, id);
  assert.equal(by['r-screen'].perDay, 2);
  assert.equal(state.shop.tickets.find((t) => t.id === ticket.id).state, 'waiting', 'a ticket he has stays good');
  assert.equal(rules.wallet(state).balance, 90);

  const card = state.tasks.find((t) => t.id === 'cutlery');
  assert.deepEqual([card.active, card.activeFrom, card.coins], [true, TUE, 15]);
  assert.equal(state.tasks[state.tasks.indexOf(card) + 1].id, 'brush-pm', 'just before bedtime teeth');
  assert.ok(rules.dayView(state, null, at(TUE, '18:00')).cards.some((c) => c.taskId === 'cutlery'));
  assert.equal(state.pet.food, 3);
  assert.equal(state.pet.freePaint, true);
  checkInvariants(state, at(TUE, '08:00'));

  // Switching something back on, or the card off, lasts: it does not happen a second time.
  ok(shop.setRewardActive(state, { rewardId: 'r-music', active: true }));
  ok(rules.setTaskActive(state, { taskId: 'cutlery', active: false, now: at(TUE, '08:10') }));
  const again = rules.sanitize(JSON.parse(JSON.stringify(state)), at(WED, '08:00'));
  assert.deepEqual(again.notes, []);
  assert.equal(again.state.shop.rewards.find((r) => r.id === 'r-music').active, true);
  assert.equal(again.state.tasks.find((t) => t.id === 'cutlery').active, false);
});

test('older data: a goal he is saving for keeps its price, and one that has gone is cleared', () => {
  const saving = rules.sanitize(olderData((s) => ok(shop.setGoal(s, { rewardId: 'r-outing' }))), at(MON, '08:00'));
  assert.deepEqual(saving.notes, []);
  assert.equal(saving.state.shop.goalRewardId, 'r-outing');
  assert.equal(saving.state.shop.rewards.find((r) => r.id === 'r-outing').price, 1200);
  const gone = rules.sanitize(olderData((s) => ok(shop.setGoal(s, { rewardId: 'r-book' }))), at(MON, '08:00'));
  assert.deepEqual(gone.notes, []);
  assert.equal(gone.state.shop.goalRewardId, null);
  // A price the family chose for itself, far from the usual one, is left alone.
  const own = rules.sanitize(olderData((s) => ok(shop.saveReward(s, { reward: { id: 'r-film', price: 900 } }))), at(MON, '08:00'));
  assert.equal(own.state.shop.rewards.find((r) => r.id === 'r-film').price, 900);
});

test('older data: a backup from before still comes in, and damaged pets are put right', () => {
  const file = JSON.stringify({ ...olderData(), app: 'louis-task', exportedAt: at(MON, '09:00').toISOString() });
  const read = backup.readImport(file, at(TUE, '08:00'));
  assert.equal(read.ok, true);
  assert.deepEqual(read.notes, []);
  assert.equal(read.state.shop.set, 29);
  for (const broken of ['cat', 7, [], { food: 99, at: 'soon', bites: -4, room: 'volcano', extra: 'cape', items: ['cape', 'cape', '__proto__'], out: 'ball' }]) {
    const doc = JSON.parse(JSON.stringify(setup()));
    doc.pet = broken;
    doc.monsters.owned[0].paint = 'invisible';
    const out = rules.sanitize(doc, at(MON, '08:00'));
    assert.ok(out.notes.length >= 1);
    assert.equal(out.state.monsters.owned[0].paint, 'own');
    assert.ok(petRules.petView(out.state, at(MON, '08:00')).tummy.n <= 5);
    checkInvariants(out.state, at(MON, '08:00'));
  }
});

const DREAMS = ['r-food', 'r-parkrun', 'r-museum', 'r-day', 'r-seaside', 'r-logo'];
/** Puts the prices back that the lists before the fifth had, for a typical day of 110. */
const earlierPrices = (state) => {
  for (const [id, price] of [['r-parkrun', 1380], ['r-day', 5500], ['r-outing', 1650]]) {
    const r = state.shop.rewards.find((x) => x.id === id);
    if (r) r.price = price;
  }
};

test('older data: from the second list, only the friend goes and the newer ones come', () => {
  const second = (change) => {
    const state = setup({ fresh: true, before: true });
    state.shop.rewards = state.shop.rewards.filter((r) => !['r-walk', 'r-run', 'r-swim', ...DREAMS].includes(r.id));
    ok(shop.setRewardActive(state, { rewardId: 'r-friend', active: true }));
    earlierPrices(state);
    if (change) change(state);
    const doc = JSON.parse(JSON.stringify(state));
    doc.shop.set = 2;
    return rules.sanitize(doc, at(MON, '08:00'));
  };
  const plain = second();
  assert.deepEqual(plain.notes, []);
  const on = plain.state.shop.rewards.filter((r) => r.active && r.shelf !== 'hat').map((r) => [r.id, r.price]);
  assert.deepEqual(on, [['r-screen', 60], ['r-watch', 100], ['r-film', 440], ['r-chess-night', 440], ['r-outing', 1980], ['r-walk', 220], ['r-run', 220], ['r-swim', 880],
    ['r-food', 660], ['r-parkrun', 1100], ['r-museum', 1980], ['r-day', 4400], ['r-seaside', 8250], ['r-logo', 2750]]);
  checkInvariants(plain.state, at(MON, '08:00'));
  // What he is saving for stays, at its price. What a grown-up switched off or repriced stays as it is.
  const saving = second((s) => ok(shop.setGoal(s, { rewardId: 'r-friend' })));
  const friend = saving.state.shop.rewards.find((r) => r.id === 'r-friend');
  assert.deepEqual([friend.active, friend.price, saving.state.shop.goalRewardId], [true, 880, 'r-friend']);
  const own = second((s) => {
    ok(shop.saveReward(s, { reward: { id: 'r-screen', price: 100, perDay: 1 } }));
    ok(shop.setRewardActive(s, { rewardId: 'r-film', active: false }));
  });
  const by = Object.fromEntries(own.state.shop.rewards.map((r) => [r.id, r]));
  assert.deepEqual([by['r-screen'].price, by['r-screen'].perDay, by['r-film'].active], [100, 1, false]);
  // Once only: a grown-up can switch the friend back on.
  ok(shop.setRewardActive(plain.state, { rewardId: 'r-friend', active: true }));
  assert.equal(rules.sanitize(JSON.parse(JSON.stringify(plain.state)), at(TUE, '08:00')).state.shop.rewards.find((r) => r.id === 'r-friend').active, true);
});

test('older data: from the third list, the food, the parkrun, the museum, the day and the seaside come, and nothing else changes while he saves for the outing', () => {
  const state = setup({ fresh: true, before: true });
  state.shop.rewards = state.shop.rewards.filter((r) => !DREAMS.includes(r.id));
  ok(shop.setRewardActive(state, { rewardId: 'r-friend', active: true }));          // a grown-up wanted this one back
  ok(shop.setRewardActive(state, { rewardId: 'r-walk', active: false }));
  earlierPrices(state);
  ok(shop.setGoal(state, { rewardId: 'r-outing' }));
  const before = JSON.parse(JSON.stringify(state));
  before.shop.set = 3;
  const { state: now, notes } = rules.sanitize(JSON.parse(JSON.stringify(before)), at(MON, '08:00'));
  assert.deepEqual(notes, []);
  assert.deepEqual(now.shop.rewards.slice(0, before.shop.rewards.length), before.shop.rewards, 'the others stay exactly as they were');
  assert.deepEqual(now.shop.rewards.slice(before.shop.rewards.length).map((r) => [r.id, r.price, r.active]), [
    ['r-food', 660, true], ['r-parkrun', 1100, true], ['r-museum', 1980, true], ['r-day', 4400, true], ['r-seaside', 8250, true],
    ['r-logo', 2750, true],
  ]);
  assert.equal(now.shop.goalRewardId, 'r-outing');
  assert.deepEqual(shop.economyWarnings(now, at(MON, '09:00')), [], 'a far-off dream is not called too dear');
});

test('older data: from the fourth list, three prices change and the logo comes', () => {
  const fourth = (change, typical) => {
    const state = setup({ fresh: true, before: true });
    state.shop.rewards = state.shop.rewards.filter((r) => r.id !== 'r-logo');
    earlierPrices(state);
    if (typical) for (const r of state.shop.rewards) if (r.shelf !== 'hat') r.price = Math.round((r.price * typical) / 110 / 10) * 10;
    if (change) change(state);
    const doc = JSON.parse(JSON.stringify(state));
    doc.shop.set = 4;
    const out = rules.sanitize(doc, at(MON, '08:00'));
    assert.deepEqual(out.notes, []);
    checkInvariants(out.state, at(MON, '08:00'));
    return Object.fromEntries(out.state.shop.rewards.map((r) => [r.id, r]));
  };
  const prices = (by) => ['r-parkrun', 'r-outing', 'r-day', 'r-logo', 'r-museum', 'r-film'].map((id) => by[id].price);
  assert.deepEqual(prices(fourth()), [1100, 1980, 4400, 2750, 1980, 440]);
  assert.deepEqual(prices(fourth(null, 100)), [1000, 1800, 4000, 2500, 1800, 400], 'a shop at the usual prices');
  assert.equal(fourth()['r-logo'].active, true);
  // A price a grown-up chose stays. A goal he is saving for gets cheaper, never dearer.
  const own = fourth((s) => ok(shop.saveReward(s, { reward: { id: 'r-parkrun', price: 400 } })));
  assert.equal(own['r-parkrun'].price, 400);
  assert.equal(fourth((s) => ok(shop.setGoal(s, { rewardId: 'r-outing' })))['r-outing'].price, 1650);
  assert.equal(fourth((s) => ok(shop.setGoal(s, { rewardId: 'r-day' })))['r-day'].price, 4400);
});

test('older data: the knife-and-fork card becomes "Eat without using hands", unless a grown-up renamed it', () => {
  const doc = (name) => {
    const d = JSON.parse(JSON.stringify(setup({ fresh: true, before: true })));
    d.shop.set = 5;
    Object.assign(d.tasks.find((t) => t.id === 'cutlery'), { name, ask: 'Used your knife and fork at dinner?', coins: 20 });
    const { state, notes } = rules.sanitize(d, at(MON, '08:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(MON, '08:00'));
    return state.tasks.find((t) => t.id === 'cutlery');
  };
  const now = doc('Use knife and fork');
  assert.deepEqual([now.name, now.ask, now.coins, now.active], ['Eat without using hands', 'Ate dinner without using your hands?', 20, true], 'the coins a grown-up set stay');
  assert.equal(doc('Neat eating').name, 'Neat eating');
});

test('older data: piano and violin get 5 minutes more, unless a grown-up chose the times', () => {
  const state = setup({ fresh: true, before: true });
  const card = (s, id) => s.tasks.find((t) => t.id === id);
  for (const id of ['piano', 'violin']) Object.assign(card(state, id), { timer: { type: 'music', fullMinutes: 10, miniMinutes: 5, miniCoins: 10 }, doneMeans: '10 minutes of playing (5 on a busy day).' });
  card(state, 'violin').timer.fullMinutes = 20;
  const doc = JSON.parse(JSON.stringify(state));
  doc.shop.set = 6;
  const { state: now, notes } = rules.sanitize(doc, at(MON, '08:00'));
  assert.deepEqual(notes, []);
  assert.deepEqual([card(now, 'piano').timer, card(now, 'piano').doneMeans], [{ type: 'music', fullMinutes: 15, miniMinutes: 10, miniCoins: 10 }, '15 minutes of playing (10 on a busy day).']);
  assert.deepEqual([card(now, 'violin').timer.fullMinutes, card(now, 'violin').timer.miniMinutes], [20, 5]);
  assert.equal(card(now, 'piano').coins, 15);
  // The clock follows: 14 minutes is not yet a full session, 15 is.
  ok(rules.startTimer(now, { taskId: 'piano', now: at(MON, '16:00') }));
  assert.equal(rules.completeTask(now, { taskId: 'piano', how: 'solo', variant: 'full', now: at(MON, '16:14') }).error, 'timer-short');
  assert.equal(ok(rules.completeTask(now, { taskId: 'piano', how: 'solo', variant: 'full', now: at(MON, '16:15') })).tick.coins, 15);
});

test('older data: chess pays 25 and playing together 15, unless a grown-up chose the coins', () => {
  const after = (change) => {
    const state = setup({ fresh: true, before: true });
    if (change) change(state);
    const doc = JSON.parse(JSON.stringify(state));
    doc.shop.set = 7;
    const out = rules.sanitize(doc, at(MON, '08:00'));
    assert.deepEqual(out.notes, []);
    checkInvariants(out.state, at(MON, '08:00'));
    return ['chess', 'play', 'maths'].map((id) => { const t = out.state.tasks.find((x) => x.id === id); return t.coinsNext || t.coins; });
  };
  assert.deepEqual(after(), [25, 15, 20]);
  assert.deepEqual(after((s) => { s.tasks.find((t) => t.id === 'chess').coins = 30; }), [30, 15, 20]);
  assert.deepEqual(after((s) => ok(rules.saveTask(s, { task: { id: 'chess', coins: 20 }, now: at(MON, '08:00') }))), [20, 15, 20], 'a change that starts tomorrow stands');
});

test('older data: the bedtime card is switched on, once, unless a grown-up renamed it', () => {
  const old = (more) => {
    const d = JSON.parse(JSON.stringify(setup()));
    d.shop.set = 8;
    Object.assign(d.tasks.find((t) => t.id === 'bed'), {
      name: 'In bed on time', kind: 'must', repeat: { type: 'weekdays', days: [0, 1, 2, 3, 4] }, ask: 'In bed on time last night?', active: false, activeFrom: null,
    }, more);
    return d;
  };
  const load = (d, now) => {
    const { state, notes } = rules.sanitize(d, now);
    assert.deepEqual(notes, []);
    checkInvariants(state, now);
    return state;
  };
  const bedOf = (s) => s.tasks.find((t) => t.id === 'bed');
  const state = load(old(), at(MON, '20:00'));
  const b = bedOf(state);
  assert.deepEqual([b.name, b.kind, b.coins, b.active, b.repeat.type, b.ask], ['In bed by 8:30', 'fun', 10, true, 'daily', 'In bed by 8:30 last night?']);
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(ok(rules.completeTask(state, { taskId: 'bed', day: MON, now: at(TUE, '07:05') })).events[0].amount, 10);
  // Switched off by a grown-up afterwards, it stays off.
  b.active = false;
  assert.equal(bedOf(load(JSON.parse(JSON.stringify(state)), at(TUE, '08:00'))).active, false);
  const own = bedOf(load(old({ name: 'Lights out', coins: 25 }), at(MON, '20:00')));
  assert.deepEqual([own.name, own.kind, own.active], ['Lights out', 'must', false]);
  assert.equal(bedOf(load(old({ coins: 25 }), at(MON, '20:00'))).coins, 25, 'the coins a grown-up set stay');
});

test('older data: an update brings each change in once, never over what a grown-up chose after it', () => {
  const d = JSON.parse(JSON.stringify(setup()));
  d.shop.set = 8;
  for (const id of ['chess', 'play']) d.tasks.find((t) => t.id === id).coins = 10;
  const { state } = rules.sanitize(d, at(MON, '08:00'));
  assert.deepEqual(['chess', 'play'].map((id) => state.tasks.find((t) => t.id === id).coins), [10, 10]);
});

test('clothes: one for each part of the pet, all at once, and they go on, off and back', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 500, now: at(MON, '09:00') }));
  const now = at(MON, '10:00');
  for (const itemId of ['stripes', 'gloves', 'socks', 'trainers', 'redscarf', 'glasses']) ok(petRules.buyItem(state, { itemId, now }));
  assert.deepEqual(state.pet.wear, ['stripes', 'gloves', 'socks', 'trainers', 'redscarf']);
  const coat = ok(petRules.buyItem(state, { itemId: 'raincoat', now }));
  assert.ok(state.pet.wear.includes('raincoat') && !state.pet.wear.includes('stripes'), 'a coat takes the place of the T-shirt');
  assert.ok(state.pet.items.includes('stripes'), 'which is still his');
  ok(petRules.useItem(state, { itemId: 'gloves' }));
  assert.ok(!state.pet.wear.includes('gloves'));
  ok(petRules.undoItem(state, { ledgerId: coat.ledgerId, now }));
  assert.ok(!state.pet.wear.includes('raincoat'));
  assert.equal(rules.wallet(state).balance, 500 - 40 - 30 - 30 - 40 - 30 - 40);
  const { notes } = rules.sanitize(JSON.parse(JSON.stringify(state)), now);
  assert.deepEqual(notes, []);
  checkInvariants(state, now);
  // Saved by a version without clothes or trips: nothing to report.
  const old = JSON.parse(JSON.stringify(setup()));
  delete old.pet.wear;
  delete old.pet.trip;
  assert.deepEqual(rules.sanitize(old, now).notes, []);
});

test('clothes: every one is drawn, on every monster, in every mood', () => {
  assert.deepEqual(PET_ITEMS.filter((x) => x.kind === 'wear').map((x) => x.id), WEAR_IDS);
  for (const id of MONSTER_IDS) {
    for (const mood of MOODS) {
      const bare = monsterSvg(id, { stage: 5, mood });
      for (const w of WEAR_IDS) {
        const dressed = monsterSvg(id, { stage: 5, mood, wear: [w] });
        assert.ok(dressed.length > bare.length, `${w} on ${id}`);
        assert.ok(!/NaN|undefined|Infinity/.test(dressed), `${w} on ${id}`);
      }
    }
  }
});

test('trips: an hour at the playground or at the nursery, one at a time', () => {
  assert.deepEqual(TRIPS.map((x) => x.id), PLACE_IDS);
  const state = setup();
  const go = (tripId, time) => petRules.goTrip(state, { tripId, now: at(MON, time) });
  assert.equal(go('school', '10:00').error, 'not-enough');
  ok(rules.addCoins(state, { amount: 60, now: at(MON, '09:00') }));
  ok(go('playground', '10:00'));
  assert.equal(rules.wallet(state).balance, 40);
  assert.equal(petRules.petView(state, at(MON, '10:59')).trip.id, 'playground');
  assert.equal(go('school', '10:30').error, 'out');
  assert.equal(petRules.petView(state, at(MON, '11:00')).trip, null, 'home by itself');
  ok(go('school', '11:05'));
  ok(petRules.comeHome(state));
  assert.equal(petRules.petView(state, at(MON, '11:06')).trip, null);
  assert.equal(rules.wallet(state).balance, 10);
  checkInvariants(state, at(MON, '11:10'));
});

test('nursery: every visit teaches the next trick, on top of the ones that come with growing', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 500, now: at(MON, '07:00') }));
  const known = () => petRules.petView(state, at(MON, '18:00')).tricks.filter((t) => t.known).map((t) => t.id);
  assert.deepEqual(known(), ['wave']);
  ok(petRules.goTrip(state, { tripId: 'playground', now: at(MON, '08:00') }));
  assert.deepEqual(known(), ['wave'], 'the playground is only for fun');
  LESSONS.forEach((lesson, i) => {
    assert.equal(ok(petRules.goTrip(state, { tripId: 'school', now: at(MON, `${String(10 + i)}:00`) })).trick.id, lesson.id);
  });
  assert.deepEqual(known(), ['wave', ...LESSONS.map((t) => t.id)]);
  assert.equal(petRules.petView(state, at(MON, '18:00')).lesson, null);
  assert.equal(ok(petRules.goTrip(state, { tripId: 'school', now: at(MON, '17:00') })).trick, null, 'later visits are still fine');
  assert.equal(new Set([...TRICKS, ...LESSONS].map((t) => t.id)).size, TRICKS.length + LESSONS.length);
  // A visit from before the nursery taught tricks counts.
  const old = JSON.parse(JSON.stringify(state));
  delete old.pet.lessons;
  const first = old.ledger.find((e) => e.tripId === 'school');
  delete first.tripId;
  first.name = 'School';
  const { state: now, notes } = rules.sanitize(old, at(MON, '18:00'));
  assert.deepEqual(notes, []);
  assert.equal(now.pet.lessons, LESSONS.length + 1);
  const lines = rules.history(now, { now: at(MON, '18:00') });
  assert.match(JSON.stringify(lines), /A trip for my pet: Nursery/);
  assert.doesNotMatch(JSON.stringify(lines), /: School/);
});

test('clothes: one scarf at a time', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 100, now: at(MON, '09:00') }));
  const now = at(MON, '10:00');
  ok(petRules.buyItem(state, { itemId: 'redscarf', now }));
  ok(shop.buy(state, { rewardId: 'hat-scarf', now }));
  assert.deepEqual([state.monsters.wearing, state.pet.wear], ['scarf', []]);
  ok(petRules.useItem(state, { itemId: 'redscarf' }));
  assert.deepEqual([state.monsters.wearing, state.pet.wear], [null, ['redscarf']]);
});

test('trips: only the monster that was sent is out', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 100, now: at(MON, '09:00') }));
  state.monsters.owned.push({ ...state.monsters.owned[0], id: 'rookle', name: 'Bricky' });
  ok(petRules.goTrip(state, { tripId: 'playground', now: at(MON, '10:00') }));
  state.monsters.companionId = 'rookle';
  assert.equal(petRules.tripNow(state, at(MON, '10:10')), null);
  state.monsters.companionId = 'pawnkin';
  assert.deepEqual(rules.sanitize(JSON.parse(JSON.stringify(state)), at(MON, '10:15')).notes, []);
  assert.equal(petRules.tripNow(state, at(MON, '10:20')).id, 'playground');
});

test('clothes: the stars stay on the T-shirt', () => {
  for (const id of MONSTER_IDS) {
    const bare = monsterSvg(id, { stage: 0 });
    const stars = monsterSvg(id, { stage: 0, wear: ['startee'] }).replace(bare, '').match(/<path d="M-?[\d.]+ [^"]*" fill="#FFCF5C"\/>/g) || [];
    for (const s of stars) for (const m of s.matchAll(/M(-?[\d.]+) /g)) assert.ok(Number(m[1]) > 14 && Number(m[1]) < 106, `${id}: a star at ${m[1]}`);
  }
});

test('older data: a bedtime card that followed lights-out says 8:30 again, and lights-out stays as it is', () => {
  const load = (lightsOut, name, set = 14, active = true) => {
    const d = JSON.parse(JSON.stringify(setup()));
    d.shop.set = set;
    d.settings.lightsOut = lightsOut;
    Object.assign(d.tasks.find((t) => t.id === 'bed'), { name, ask: 'In bed by {bedtime} last night?', active });
    const { state, notes } = rules.sanitize(d, at(MON, '09:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(MON, '09:00'));
    const bed = state.tasks.find((t) => t.id === 'bed');
    return [state.settings.lightsOut, bed.name, bed.ask, bed.active];
  };
  const now = 'In bed by 8:30';
  assert.deepEqual(load('21:00', 'In bed by {bedtime}'), ['21:00', now, now + ' last night?', true]);
  assert.deepEqual(load('20:30', 'In bed by {bedtime}'), ['20:30', now, now + ' last night?', true]);
  assert.deepEqual(load('21:00', 'In bed by 9:00'), ['21:00', now, now + ' last night?', true]);
  assert.deepEqual(load('20:00', 'In bed by 8:30', 9), ['20:00', now, now + ' last night?', true]);
  assert.deepEqual(load('21:00', 'In bed by {bedtime}', 14, false)[3], false, 'a card that is off stays off');
  assert.equal(load('21:00', 'Lights out')[1], 'Lights out', 'a name a grown-up chose stays');
});

test('older data: outside time and reading come on, once, and what is on, off or graduated otherwise stays', () => {
  const load = (set, change) => {
    const d = JSON.parse(JSON.stringify(setup()));
    d.shop.set = set;
    if (change) change((id) => d.tasks.find((t) => t.id === id));
    const { state, notes } = rules.sanitize(d, at(MON, '09:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(MON, '09:00'));
    return Object.fromEntries(state.tasks.map((t) => [t.id, t]));
  };
  const by = load(11);
  assert.deepEqual([by.outside.active, by.outside.activeFrom, by.read.active, by.help.active, by.bag.active], [true, MON, true, false, false]);
  assert.deepEqual([load(12).outside.active, load(12).read.active], [false, false], 'after that a grown-up decides');
  const done = load(11, (t) => { Object.assign(t('read'), { stage: 'graduated', graduatedOn: MON }); t('outside').coins = 25; });
  assert.deepEqual([done.read.active, done.outside.active, done.outside.coins], [false, true, 25]);
});

test('older data: homework comes off his list, once; what he did and what waits for a check stay', () => {
  const state = setup();
  ok(rules.saveTask(state, { task: { name: 'Science homework', coins: 10, block: 'afternoon' }, now: at(MON, '07:00') }));
  ok(rules.saveTask(state, { task: { name: 'Water the homeworker plant', coins: 10, block: 'afternoon' }, now: at(MON, '07:00') }));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  const tickId = rules.waitingList(state)[0].tickId;
  const load = (set, doc = state) => {
    const d = JSON.parse(JSON.stringify(doc));
    d.shop.set = set;
    const out = rules.sanitize(d, at(MON, '17:00'));
    assert.deepEqual(out.notes, []);
    checkInvariants(out.state, at(MON, '17:00'));
    return out.state;
  };
  const now = load(13);
  const on = (s) => s.tasks.filter((t) => t.active).map((t) => t.name);
  assert.deepEqual(on(state).filter((n) => !on(now).includes(n)).sort(), ['English homework', 'Maths homework', 'Science homework']);
  // The one he had ticked still waits, and pays.
  assert.equal(rules.wallet(now).pending, 20);
  ok(rules.approve(now, { tickId, now: at(MON, '18:00') }));
  assert.equal(rules.wallet(now).balance, 20);
  assert.equal(rules.history(now)[0].text, 'Maths homework: checked by a grown-up');
  // Tomorrow none of it is there. A grown-up can bring it back, and then it stays.
  ok(rules.tick(now, at(TUE, '07:00')));
  assert.ok(!rules.dayView(now, null, at(TUE, '16:00')).cards.some((c) => /homework\b/i.test(c.name)));
  ok(rules.setTaskActive(now, { taskId: 'maths', active: true, now: at(TUE, '08:00') }));
  assert.equal(load(14, now).tasks.find((t) => t.id === 'maths').active, true);
});

// ---------------------------------------------------------------------------------------------------------------
// Happiness
// ---------------------------------------------------------------------------------------------------------------

/** A pet of Size 2 since Monday 08:00, and plenty of coins. */
function sizeTwo() {
  const state = setup();
  ok(rules.addCoins(state, { amount: 2000, now: at(MON, '07:30') }));
  state.pet.bites = SOLO_STEPS[0];
  ok(rules.tick(state, at(MON, '08:00')));
  rules.markDelivered(state);
  return state;
}
const hearts = (state, now) => (petRules.happiness(state, now) || {}).n;

test('happiness: it is not there at Size 1, and shows when the pet reaches Size 2', () => {
  const state = setup();
  ok(rules.addCoins(state, { amount: 500, now: at(MON, '07:30') }));
  state.pet.bites = SOLO_STEPS[0] - 1;
  ok(rules.tick(state, at(MON, '08:00')));
  let v = petRules.petView(state, at(MON, '08:00'));
  assert.deepEqual([v.stage, v.happiness, v.trips.map((t) => t.joy)], [0, null, [0, 0]]);
  ok(petRules.goTrip(state, { tripId: 'playground', now: at(MON, '08:01') }));             // he can go out all the same
  ok(petRules.feed(state, { foodId: 'apple', now: at(MON, '09:30') }));
  v = petRules.petView(state, at(MON, '09:31'));
  assert.deepEqual([v.stage, v.happiness], [1, { n: 3, of: 5, level: 'fine', words: 'Happy' }], 'Size 2, and it begins well');
  assert.deepEqual(v.trips.map((t) => t.joy), [2, 2], 'only the hearts that fit');
  checkInvariants(state, at(MON, '09:31'));
});

test('happiness: one heart goes each morning and never below none; the playground brings 2 and the nursery 3', () => {
  const state = sizeTwo();
  assert.equal(hearts(state, at(MON, '23:00')), 3);
  assert.equal(hearts(state, at(TUE, '06:59')), 3);
  assert.equal(hearts(state, at(TUE, '07:00')), 2, 'at wake-up time');
  assert.deepEqual([WED, addDays(MON, 3), addDays(MON, 4), addDays(MON, 400)].map((d) => hearts(state, at(d, '12:00'))), [1, 0, 0, 0]);
  assert.equal(petRules.happiness(state, at(addDays(MON, 3), '12:00')).words, 'Wants to play');

  const day = addDays(MON, 3);
  ok(rules.tick(state, at(day, '15:00')));
  ok(petRules.goTrip(state, { tripId: 'playground', now: at(day, '15:00') }));
  assert.equal(hearts(state, at(day, '15:00')), 2, 'at once');
  ok(petRules.goTrip(state, { tripId: 'school', now: at(day, '16:30') }));
  assert.equal(hearts(state, at(day, '16:30')), 5);
  ok(petRules.goTrip(state, { tripId: 'school', now: at(day, '17:45') }));
  assert.equal(hearts(state, at(day, '17:45')), 5, 'and never more than five');
  assert.equal(hearts(state, at(addDays(day, 1), '08:00')), 4);
  assert.equal(state.pet.lessons, 2);
  checkInvariants(state, at(day, '17:46'));
});

test('happiness: with hunger switched off it does not fall below two either', () => {
  const state = sizeTwo();
  ok(rules.saveSettings(state, { patch: { petHunger: false }, now: at(MON, '08:00') }));
  assert.deepEqual([TUE, WED, addDays(MON, 9)].map((d) => hearts(state, at(d, '12:00'))), [2, 2, 2]);
});

test('happiness: it stays right when old days are folded away, and after saving and loading', () => {
  const state = sizeTwo();
  let hand = 3;
  for (let i = 1; i <= 300; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '07:00')));
    hand = Math.max(0, hand - 1);
    ok(rules.completeTask(state, { taskId: 'chess', now: at(day, '15:00') }));
    if (i % 3 === 0) {
      const tripId = i % 2 ? 'playground' : 'school';
      ok(petRules.goTrip(state, { tripId, now: at(day, '16:00') }));
      hand = Math.min(5, hand + (i % 2 ? 2 : 3));
    }
    if (i % 40 === 0) rules.markDelivered(state);
    assert.equal(hearts(state, at(day, '18:00')), hand, `day ${i}`);
  }
  assert.ok(state.archive, 'older days are folded away');
  const now = at(addDays(MON, 300), '18:00');
  const again = rules.sanitize(JSON.parse(JSON.stringify(state)), now);
  assert.deepEqual([again.notes, hearts(again.state, now)], [[], hand]);
});

test('happiness: a pet that was bigger already begins with three hearts on the day of the update, and that is saved', () => {
  const state = sizeTwo();
  delete state.pet.joyFrom;
  const now = at(WED, '16:00');
  assert.equal(petRules.happiness(state, now), null);
  assert.equal(ok(rules.tick(state, now)).changed, true);
  assert.equal(hearts(state, now), 3);
  assert.equal(hearts(state, at(addDays(WED, 1), '08:00')), 2);
  // The date was a year ahead and is put right: it begins again from then.
  state.pet.joyFrom = at(addDays(MON, 365), '08:00').toISOString();
  ok(rules.tick(state, at(WED, '16:01')));
  assert.equal(hearts(state, at(addDays(WED, 1), '08:00')), 2);
});

test('older data: chess goes from 50 to 25, once, and a game from before still pays what it said', () => {
  const load = (set, change) => {
    const d = JSON.parse(JSON.stringify(setup({ day: MON })));
    ok(rules.tick(d, at(WED, '07:00')));
    d.shop.set = set;
    Object.assign(d.tasks.find((t) => t.id === 'chess'), { coins: 50 }, change);
    const { state, notes } = rules.sanitize(d, at(WED, '09:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(WED, '09:00'));
    return state;
  };
  const state = load(15);
  assert.equal(ok(rules.completeTask(state, { taskId: 'chess', now: at(WED, '15:00') })).tick.coins, 25);
  assert.equal(ok(rules.completeTask(state, { taskId: 'chess', day: TUE, by: 'parent', now: at(WED, '15:01') })).tick.coins, 50, 'yesterday it said 50');
  const again = rules.sanitize(JSON.parse(JSON.stringify(state)), at(WED, '16:00'));
  assert.deepEqual([again.notes, again.state.tasks.find((t) => t.id === 'chess').coins], [[], 25]);
  const chess = (s) => s.tasks.find((t) => t.id === 'chess');
  assert.equal(chess(load(16)).coins, 50, 'after that a grown-up decides');
  assert.equal(chess(load(15, { coins: 30 })).coins, 30, 'and other coins that a grown-up chose stay');
  assert.equal(chess(load(15, { coinsNext: 40, coinsNextFrom: addDays(WED, 1) })).coins, 50);
});
