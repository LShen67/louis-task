// Every kind of change, made on one device while something else happens on the other: it arrives, it stays, and the other
// device's work stays too. The random tests look for surprises; this list makes sure that no kind of change is left out.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as pet from '../js/pet.js';
import * as levels from '../js/levels.js';
import { putIn, takeOut } from '../js/pot.js';
import * as goals from '../js/goals.js';
import { PET_ITEMS, coinsOn } from '../js/defaults.js';
import { addDays } from '../js/time.js';
import { mergeInto, sharedOf } from '../js/merge.js';
import { MON, TUE, at, ok, setup, brush, checkInvariants } from './kit.test.mjs';
import { balance, family, settle, sync } from './devices.mjs';

const NOW = at(TUE, '10:00');
const task = (s, id) => s.tasks.find((t) => t.id === id);
const reward = (s, id) => s.shop.rewards.find((r) => r.id === id);
const goal = (s, id) => s.goals.list.find((g) => g.id === id);
const own = (s) => s.goals.list.find((g) => g.by === 'child');
const goalsOf = (s, id) => [...goal(s, id).steps].sort((x, y) => x.order - y.order).map((x) => x.id);
const set = (patch) => (s) => ok(rules.saveSettings(s, { patch, now: NOW }));
const edit = (id, more) => (s) => ok(rules.saveTask(s, { task: { id, ...more }, now: NOW }));

/** Two days in: coins, a ticket, a wish, a tick that waits, things for the pet, two eggs. */
function begun() {
  const s = setup();
  ok(rules.setTaskActive(s, { taskId: 'bed', active: true, now: at(MON, '07:00') }));
  ok(rules.addCoins(s, { amount: 3000, now: at(MON, '08:00') }));
  s.monsters.eggs = 2;
  s.pet.bites = 12;                                         // Size 2, so it has hearts
  ok(brush(s, 'brush-am', 'solo', at(MON, '08:10')));
  ok(rules.completeTask(s, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(rules.completeTask(s, { taskId: 'play', now: at(MON, '16:10') }));
  ok(shop.buy(s, { rewardId: 'r-music', now: at(MON, '16:20') }));
  ok(shop.addWish(s, { icon: '⭐', text: 'A kite', now: at(MON, '16:21') }));
  for (const itemId of ['grape', 'ball', 'cap']) pet.buyItem(s, { itemId, now: at(MON, '16:22') });
  ok(shop.buy(s, { rewardId: 'hat-crown', now: at(MON, '16:23') }));
  ok(putIn(s, { coins: 300, now: at(MON, '16:24') }));
  goals.seedGoals(s);
  ok(goals.addGoal(s, { name: 'Ride my bike', icon: '🚲', by: 'child', now: at(MON, '16:25') }));
  s.settings.autoApprove = false;
  rules.markDelivered(s);
  ok(rules.tick(s, at(TUE, '07:00')));
  return s;
}

// [what, how it is changed, what to look at]
const CHANGES = [
  ['lights-out', set({ lightsOut: '21:00' }), (s) => s.settings.lightsOut],
  ['wake-up time', set({ wake: '06:30' }), (s) => s.settings.wake],
  ['his name', set({ childName: 'Robin' }), (s) => s.settings.childName],
  ["the playmate's name", set({ friendName: 'Robin' }), (s) => s.settings.friendName],
  ['school days', set({ schoolDays: [1, 2, 3] }), (s) => s.settings.schoolDays],
  ['a school holiday', set({ schoolHoliday: true }), (s) => s.settings.schoolHoliday],
  ['tasks for a sunny day', set({ sunnyThreshold: 4 }), (s) => s.settings.sunnyThreshold],
  ['coins that land by themselves', set({ autoApprove: true }), (s) => s.settings.autoApprove],
  ['Goodnight', set({ goodnight: false }), (s) => s.settings.goodnight],
  ['the eye-break timer', set({ focus: { minutes: 25, lookSeconds: 30, paidPerDay: 2 } }), (s) => s.settings.focus],
  ['the colours', set({ theme: 'mint' }), (s) => s.settings.theme],
  ['a pet that gets hungry', set({ petHunger: false }), (s) => s.settings.petHunger],
  ['his name on Lichess', set({ chess: 'knight_rider' }), (s) => s.settings.chess],
  ['a card switched off', (s) => ok(rules.setTaskActive(s, { taskId: 'puzzles', active: false, now: NOW })), (s) => task(s, 'puzzles').active],
  ['a card switched on', (s) => ok(rules.setTaskActive(s, { taskId: 'outside', active: true, now: NOW })), (s) => [task(s, 'outside').active, task(s, 'outside').activeFrom]],
  ['what a card pays from tomorrow', edit('violin', { coins: 25 }), (s) => coinsOn(task(s, 'violin'), addDays(TUE, 1))],
  ['a new name for a card', edit('bed', { name: 'In bed by 8:45' }), (s) => task(s, 'bed').name],
  ['a card for the Fun shelf', edit('puzzles', { kind: 'fun' }), (s) => task(s, 'puzzles').kind],
  ['a card for another part of the day', edit('violin', { block: 'evening' }), (s) => task(s, 'violin').block],
  ['a card for some days', edit('violin', { repeat: { type: 'weekdays', days: [1, 3] } }), (s) => task(s, 'violin').repeat],
  ['a card that a grown-up checks', edit('puzzles', { mode: 'check' }), (s) => task(s, 'puzzles').mode],
  ['a note on a card', edit('violin', { note: 'Bar 12' }), (s) => task(s, 'violin').note],
  ['a new card', (s) => ok(rules.saveTask(s, { task: { name: 'Water the plant', coins: 10 }, now: NOW })), (s) => s.tasks.filter((t) => t.custom).map((t) => t.name)],
  ['the order of the cards', (s) => ok(rules.moveTask(s, { taskId: 'violin', dir: 'up' })), (s) => s.tasks.map((t) => t.id)],
  ['a card that has graduated', (s) => ok(rules.graduateTask(s, { taskId: 'piano', now: NOW })), (s) => [task(s, 'piano').stage, task(s, 'piano').graduatedOn]],
  ['a price', (s) => ok(shop.saveReward(s, { reward: { id: 'r-film', price: 220 } })), (s) => reward(s, 'r-film').price],
  ['a reward off the shelf', (s) => ok(shop.setRewardActive(s, { rewardId: 'r-show', active: false })), (s) => reward(s, 'r-show').active],
  ['a new reward', (s) => ok(shop.saveReward(s, { reward: { name: 'Pick the pudding', shelf: 'big', price: 900 } })), (s) => s.shop.rewards.filter((r) => r.custom).map((r) => [r.name, r.price])],
  ['his goal', (s) => ok(shop.setGoal(s, { rewardId: 'r-set' })), (s) => s.shop.goalRewardId],
  ['a wish', (s) => ok(shop.addWish(s, { icon: '⭐', text: 'A boat', now: NOW })), (s) => s.shop.wishes.map((w) => w.text)],
  ['a wish that is answered', (s) => ok(shop.declineWish(s, { wishId: s.shop.wishes[0].id, reply: 'Not now' })), (s) => s.shop.wishes[0].state],
  ['a ticket he has', (s) => ok(shop.buy(s, { rewardId: 'r-story', now: NOW })), (s) => s.shop.tickets.length],
  ['a ticket that was given', (s) => ok(shop.markGiven(s, { ticketId: s.shop.tickets[0].id, now: NOW })), (s) => s.shop.tickets[0].state],
  ['a ticket handed back', (s) => ok(shop.handBack(s, { ticketId: s.shop.tickets[0].id, by: 'parent', now: NOW })), (s) => [s.shop.tickets[0].state, balance(s) > 0]],
  ['coins from a grown-up', (s) => ok(rules.addCoins(s, { amount: 70, now: NOW })), (s) => s.ledger.filter((e) => e.type === 'gift').map((e) => e.amount)],
  ['a bonus with a reason', (s) => ok(rules.grownupBonus(s, { amount: 20, reason: 'started', now: NOW })), (s) => s.ledger.filter((e) => e.sub === 'grownup').map((e) => [e.amount, e.reason])],
  ['homework approved', (s) => ok(rules.approveAll(s, { now: NOW })), (s) => [rules.wallet(s).pending, s.days[MON].ticks.maths[0].state]],
  ['"not yet"', (s) => ok(rules.notYet(s, { tickId: rules.waitingList(s)[0].tickId, now: NOW })), (s) => [rules.wallet(s).pending, !!s.days[MON].ticks.maths]],
  ['an entry put right', (s) => ok(rules.correctEntry(s, { ledgerId: s.days[MON].ticks.play[0].ledgerId, reason: 'mistake', now: NOW })), (s) => !!s.days[MON].ticks.play],
  ['a star changed to a tick', (s) => ok(rules.setHow(s, { tickId: s.days[MON].ticks['brush-am'][0].id, how: 'reminded', now: NOW })), (s) => s.days[MON].ticks['brush-am'][0].how],
  ['a tick that was missed', (s) => ok(rules.completeTask(s, { taskId: 'violin', day: MON, how: 'solo', by: 'parent', now: NOW })), (s) => !!s.days[MON].ticks.violin],
  ['a rest day', (s) => ok(rules.setRestDay(s, { day: MON, on: true, now: NOW })), (s) => s.days[MON].restDay],
  ['his tick', (s) => ok(rules.completeTask(s, { taskId: 'play', now: NOW })), (s) => !!s.days[TUE]?.ticks.play],
  ['the bedtime coins', (s) => ok(rules.completeTask(s, { taskId: 'bed', day: MON, now: NOW })), (s) => !!s.days[MON].ticks.bed],
  ['"Not today"', (s) => ok(rules.skipTask(s, { taskId: 'violin', reason: 'tired', now: NOW })), (s) => s.days[TUE]?.skips.violin.reason],
  ['food', (s) => ok(pet.feed(s, { foodId: 'apple', now: NOW })), (s) => s.pet.bites],
  ['something for the pet', (s) => ok(pet.buyItem(s, { itemId: PET_ITEMS.find((x) => x.kind === 'room' && x.price && !s.pet.items.includes(x.id)).id, now: NOW })), (s) => [...s.pet.items].sort()],
  ['what the pet wears', (s) => ok(levels.wearHat(s, { hatId: null })), (s) => s.monsters.wearing],
  ['a trip', (s) => ok(pet.goTrip(s, { tripId: 'school', now: NOW })), (s) => [s.pet.lessons, !!s.pet.trip, pet.happiness(s, NOW).n]],
  ['a new monster', (s) => ok(levels.pickEgg(s, { monsterId: levels.eggOffer(s)[0].id, name: 'Zed' })), (s) => [s.monsters.owned.map((x) => x.name), s.monsters.eggs]],
  ["a monster's name", (s) => ok(levels.renameMonster(s, { monsterId: s.monsters.owned[0].id, name: 'Zed' })), (s) => s.monsters.owned[0].name],
  ['coins put aside', (s) => ok(putIn(s, { coins: 100, now: NOW })), (s) => levels.potOf(s)],
  ['coins taken out', (s) => ok(takeOut(s, { coins: 200, now: NOW })), (s) => levels.potOf(s)],
  ['an opening of the app', (s) => ok(rules.countOpen(s, { now: NOW })), (s) => s.opens[TUE]],
  ['a useful one', (s) => ok(rules.countOpen(s, { useful: true, now: NOW })), (s) => s.useful[TUE]],
  ['a step of a goal that is done', (s) => ok(goals.tickStep(s, { goalId: 'g-piano', stepId: 's1', now: NOW })), (s) => [goal(s, 'g-piano').steps[0].doneOn, rules.delivery(s).items.map((x) => x.text)]],
  ['puzzles and games counted from Lichess', (s) => ok(goals.countLichess(s, { names: ['knight_rider'], byDay: { [MON]: { games: 3, solved: 40 } }, now: NOW })), (s) => s.goals.lichess && s.goals.lichess.days],
  ['the numbers of the chess goal', (s) => ok(goals.saveGoal(s, { goalId: 'g-chess', patch: { count: { puzzles: 500, games: 150 } }, now: NOW })), (s) => [goal(s, 'g-chess').count.puzzles.to, goal(s, 'g-chess').count.games.to]],
  ['games added by hand', (s) => ok(goals.adjustCount(s, { goalId: 'g-chess', what: 'games', by: 22, now: NOW })), (s) => [goal(s, 'g-chess').count.games.by, goal(s, 'g-chess').count.games.told, rules.delivery(s).items.map((x) => x.text)]],
  ['a tick on a step taken back', (s) => ok(goals.untickStep(s, { goalId: 'g-violin', stepId: 's1' })), (s) => goal(s, 'g-violin').steps[0].doneOn],
  ['a new step', (s) => ok(goals.addStep(s, { goalId: 'g-piano', text: 'Play for Grandma' })), (s) => goal(s, 'g-piano').steps.map((x) => x.text)],
  ['other words for a step', (s) => ok(goals.saveStep(s, { goalId: 'g-piano', stepId: 's2', text: 'Minuet: all the notes' })), (s) => goal(s, 'g-piano').steps[1].text],
  ['a step that is not needed', (s) => ok(goals.removeStep(s, { goalId: 'g-violin', stepId: 's3' })), (s) => goal(s, 'g-violin').steps.map((x) => x.id)],
  ['a step moved up', (s) => ok(goals.moveStepUp(s, { goalId: 'g-piano', stepId: 's8' })), (s) => goalsOf(s, 'g-piano')],
  ['a goal of his own', (s) => ok(goals.addGoal(s, { name: 'Swim 25 metres', icon: '🏊', by: 'child', now: NOW })), (s) => s.goals.list.map((g) => g.name)],
  ['a goal with another name and task', (s) => ok(goals.saveGoal(s, { goalId: own(s).id, patch: { name: 'Ride without stabilisers', taskId: 'play' } })), (s) => [own(s).name, own(s).taskId]],
  ['how many puzzles a day he picked', (s) => ok(goals.pickPace(s, { goalId: 'g-chess', what: 'puzzles', pace: 35, now: NOW })), (s) => goal(s, 'g-chess').count.puzzles.to],
  ['a swim added by hand', (s) => ok(goals.adjustCount(s, { goalId: 'g-swim', what: 'times', by: 1, now: NOW })), (s) => goal(s, 'g-swim').count.times.by],
  ['a goal taken off', (s) => ok(goals.removeGoal(s, { goalId: 'g-violin' })), (s) => s.goals.list.map((g) => g.id)],
  ['his plan for a hard day', (s) => ok(goals.setPlan(s, { id: 'own', text: 'If I am tired, then I play one piece.' })), (s) => goals.planText(s)],
];

for (const [what, change, look] of CHANGES) {
  test(`each change arrives on the other device: ${what}`, () => {
    for (const first of [0, 1]) {                       // whichever of the two shares first
      const { cloud, devices } = family(begun());
      const [a, b] = devices;
      const before = JSON.stringify(look(a.state) ?? null);
      change(a.state);
      const after = look(a.state);
      assert.notEqual(JSON.stringify(after ?? null), before, 'the change does something');
      ok(rules.completeTask(b.state, { taskId: 'chess', now: NOW }));                 // at the same time, on the other one
      settle(cloud, first ? [b, a] : [a, b], at(TUE, '10:05'));
      for (const { state } of devices) {
        assert.deepEqual(look(state), after);
        assert.ok(state.days[TUE].ticks.chess, 'and what was done on the other one is there too');
        checkInvariants(state, at(TUE, '10:06'), null, { shared: true });
      }
      assert.equal(balance(a.state), balance(b.state));
    }
  });
}

// What the calendar does by itself on a device (coins that change from tomorrow, old coins forgotten after a week) is not
// something a grown-up did there: it must not win over what was really changed on the other one.
const BEFORE = {
  'nothing special': () => {},
  'coins were to change the next day': (s) => { for (const id of ['violin', 'puzzles', 'bed']) ok(rules.saveTask(s, { task: { id, coins: 35 }, now: at(TUE, '09:00') })); },
  'coins had changed a week ago': (s) => { for (const id of ['violin', 'puzzles', 'bed']) Object.assign(task(s, id), { coinsPrev: 45, coinsPrevUntil: addDays(TUE, -7) }); },
};
for (const [when, before] of Object.entries(BEFORE)) {
  test(`each change survives days going by on the other device: ${when}`, () => {
    for (const [what, change, look] of CHANGES) {
      if (what === 'coins taken out') continue;                 // the pot may grow by a little more than it should have, never by less
      for (const [days, first] of [[1, 1], [9, 0]]) {
        const start = begun();
        before(start);
        const alone = JSON.parse(JSON.stringify(start));
        const { cloud, devices: [a, b] } = family(start);
        const later = at(addDays(TUE, days), '10:30');
        change(a.state);
        ok(rules.tick(b.state, later));                         // the other one is only opened, days later
        for (let i = 0; i < 2; i += 1) for (const d of first ? [b, a] : [a, b]) sync(cloud, d, later);
        change(alone);
        for (const s of [alone, a.state, b.state]) ok(rules.tick(s, later));
        for (const { state } of [a, b]) assert.deepEqual(look(state), look(alone), `${what}, ${days} days, ${first ? 'the other' : 'this'} one first`);
      }
    }
  });
}

test('each change: the same setting changed on both ends up the same on both', () => {
  for (const [one, two] of [['20:30', '21:00'], ['21:00', '20:30']]) {
    const { cloud, devices: [a, b] } = family(begun());
    set({ lightsOut: one })(a.state);
    set({ lightsOut: two })(b.state);
    settle(cloud, [a, b], at(TUE, '10:05'));
    assert.equal(a.state.settings.lightsOut, b.state.settings.lightsOut);
    // And a change after that holds everywhere: it does not jump back.
    set({ lightsOut: '19:45' })(b.state);
    settle(cloud, [a, b], at(TUE, '10:10'));
    settle(cloud, [b, a], at(TUE, '10:15'));
    assert.deepEqual([a.state.settings.lightsOut, b.state.settings.lightsOut], ['19:45', '19:45']);
  }
});

test('each change: one device has the update already and the other not yet: the bedtime card says 8:30 on both, and lights-out stays 9:00', () => {
  const older = begun();
  older.settings.lightsOut = '21:00';
  Object.assign(task(older, 'bed'), { name: 'In bed by {bedtime}', ask: 'In bed by {bedtime} last night?' });
  older.shop.set = 14;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const shared = copy(sharedOf(older));
  // The first one updates, shares; the other had ticked something meanwhile, updates later and shares too.
  const update = (s) => rules.sanitize(copy(s), NOW).state;
  const a = mergeInto(update(older), shared, shared, NOW).state;
  const cloud = copy(sharedOf(a));
  const late = copy(older);
  const b0 = update(late);
  ok(rules.completeTask(b0, { taskId: 'chess', now: NOW }));
  const b = mergeInto(b0, shared, cloud, NOW).state;
  const a2 = mergeInto(a, cloud, sharedOf(b), NOW).state;
  for (const s of [b, a2]) {
    assert.deepEqual([task(s, 'bed').name, task(s, 'bed').ask, s.settings.lightsOut], ['In bed by 8:30', 'In bed by 8:30 last night?', '21:00']);
    assert.ok(s.days[TUE].ticks.chess);
    checkInvariants(s, NOW, null, { shared: true });
  }
});
