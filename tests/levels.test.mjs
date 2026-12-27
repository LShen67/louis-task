import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import * as shop from '../js/shop.js';
import { addDays } from '../js/time.js';
import { FLOORS, FLOORS_BEFORE, SOLO_STEPS, SUN_MEDALS, MONSTERS, createState } from '../js/defaults.js';
import {
  MON, at, ok, bad, setup, brush, music, checkInvariants,
} from './kit.test.mjs';

/** Gives lifetime coins quickly: surprise bonuses of 30 (each on its own minute). */
function give(state, coins, day = MON) {
  const events = [];
  let left = coins;
  let i = 0;
  while (left > 0) {
    const amount = left >= 30 ? 30 : left >= 20 ? 20 : 10;
    const r = ok(rules.grownupBonus(state, { amount, reason: 'kept-going', now: new Date(at(day, '10:00').getTime() + i * 1000) }));
    events.push(...r.events);
    left -= amount;
    i += 1;
  }
  return events;
}

test('levels: floorOf follows the thresholds', () => {
  assert.deepEqual(levels.floorOf(0), { floor: 0, flags: 0 });
  assert.deepEqual(levels.floorOf(49), { floor: 0, flags: 0 });
  assert.deepEqual(levels.floorOf(50), { floor: 1, flags: 0 });
  assert.deepEqual(levels.floorOf(499), { floor: 1, flags: 0 });
  assert.deepEqual(levels.floorOf(500), { floor: 2, flags: 0 });
  FLOORS.forEach((at_, i) => {
    assert.equal(levels.floorOf(at_).floor, i + 1);
    assert.equal(levels.floorOf(at_ - 5).floor, i);
  });
  assert.deepEqual(levels.floorOf(27500), { floor: 11, flags: 0 });
  assert.deepEqual(levels.floorOf(28499), { floor: 11, flags: 0 });
  assert.deepEqual(levels.floorOf(28500), { floor: 11, flags: 1 }, 'a gold flag for every further 1,000');
  assert.deepEqual(levels.floorOf(32000), { floor: 11, flags: 4 });
  // Each egg takes 500 coins more than the one before.
  assert.deepEqual(FLOORS.slice(2).map((n, i) => n - FLOORS[i + 1]), [1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000]);
});

test('levels: the first floor arrives on day one, with an egg', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(MON, '15:00') }));
  ok(rules.completeTask(state, { taskId: 'play', now: at(MON, '15:10') }));
  const piano = ok(music(state, 'piano', 'solo', at(MON, '16:00'))); // 45
  assert.ok(!piano.events.some((e) => e.type === 'floor'));
  let v = levels.levelView(state, at(MON, '16:11'));
  assert.deepEqual([v.lifetime, v.floor, v.eggs], [45, 0, 0]);
  assert.deepEqual(v.nextFloor, { n: 1, at: 50, toGo: 5, flag: false, egg: true });
  assert.deepEqual(v.progress, { from: 0, to: 50, have: 45, percent: 90 });
  assert.deepEqual(v.offer, [], 'no egg to open yet');

  const violin = ok(music(state, 'violin', 'solo', at(MON, '16:15'))); // 60
  assert.deepEqual(violin.events.filter((e) => e.type === 'floor'), [{ type: 'floor', floor: 1, lifetime: 60 }]);
  assert.deepEqual(violin.events.filter((e) => e.type === 'egg'), [{ type: 'egg', n: 1, floor: 1 }]);
  v = levels.levelView(state, at(MON, '16:30'));
  assert.deepEqual([v.lifetime, v.floor, v.eggs], [60, 1, 1]);
  assert.deepEqual(v.nextFloor, { n: 2, at: 500, toGo: 440, flag: false, egg: true });
  assert.deepEqual(v.progress, { from: 50, to: 500, have: 10, percent: 2 });
  assert.deepEqual(v.floors.map((f) => f.reached), [true, false, false, false, false, false, false, false, false, false, false]);
  assert.equal(state.monsters.floorReached, 1);
  checkInvariants(state, at(MON, '16:30'), []);
});

test('levels: each new floor up to the 11th adds one egg; then gold flags', () => {
  const state = setup();
  const events = give(state, 27500);
  assert.deepEqual(events.filter((e) => e.type === 'floor').map((e) => e.floor), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(events.filter((e) => e.type === 'egg').map((e) => e.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(state.monsters.floorReached, 11);
  assert.equal(state.monsters.eggs, 11);
  let v = levels.levelView(state, at(MON, '12:00'));
  assert.equal(v.floor, 11);
  assert.deepEqual(v.nextFloor, { n: 12, at: 28500, toGo: 1000, flag: true, egg: false });
  assert.ok(v.floors.every((f) => f.reached));

  const more = give(state, 2010);
  assert.deepEqual(more.filter((e) => e.type === 'floor').map((e) => [e.floor, e.flag, e.n]), [[12, true, 1], [13, true, 2]]);
  assert.ok(!more.some((e) => e.type === 'egg'), 'flags bring no eggs');
  v = levels.levelView(state, at(MON, '12:00'));
  assert.deepEqual([v.floor, v.flags, v.eggs], [11, 2, 11]);
  assert.deepEqual(v.nextFloor, { n: 14, at: 30500, toGo: 990, flag: true, egg: false });
  assert.deepEqual(v.progress, { from: 29500, to: 30500, have: 10, percent: 1 });
  checkInvariants(state, at(MON, '12:00'), []);
});

test('levels: several floors crossed in one go are all counted', () => {
  const state = setup();
  give(state, 40);
  const r = ok(rules.graduateTask(state, { taskId: 'chess', now: at(MON, '11:00') })); // +100 -> 140
  assert.deepEqual(r.events.filter((e) => e.type === 'floor').map((e) => e.floor), [1]);
  give(state, 360); // 500
  assert.equal(state.monsters.floorReached, 2);
  const big = ok(rules.graduateTask(state, { taskId: 'play', now: at(MON, '11:05') })); // 600
  assert.ok(!big.events.some((e) => e.type === 'floor'));
  const state2 = setup();
  give(state2, 1480);
  state2.monsters.floorReached = 1;                 // as if the app had not looked for a while
  state2.monsters.eggs = 1;
  const jump = ok(rules.graduateTask(state2, { taskId: 'chess', now: at(MON, '11:00') })); // 1580: floors 2 and 3
  assert.deepEqual(jump.events.filter((e) => e.type === 'floor').map((e) => e.floor), [2, 3]);
  assert.equal(state2.monsters.eggs, 3);
});

test('levels: the two eggs on offer are the first two not yet owned; the other comes back next time', () => {
  const state = setup(); // starter: pawnkin
  assert.deepEqual(levels.eggOffer(state).map((m) => m.id), ['rookle', 'hoppit']);
  bad(levels.pickEgg(state, { monsterId: 'rookle', now: at(MON) }), 'no-egg');
  give(state, 500); // two floors, two eggs
  let v = levels.levelView(state, at(MON, '12:00'));
  assert.equal(v.eggs, 2);
  assert.deepEqual(v.offer.map((m) => m.id), ['rookle', 'hoppit']);
  bad(levels.pickEgg(state, { monsterId: 'kingle', now: at(MON) }), 'not-on-offer');
  bad(levels.pickEgg(state, { monsterId: 'pawnkin', now: at(MON) }), 'not-on-offer');
  bad(levels.pickEgg(state, { monsterId: 'dragon', now: at(MON) }), 'not-on-offer');

  const first = ok(levels.pickEgg(state, { monsterId: 'hoppit', name: 'Bounce', now: at(MON) }));
  assert.deepEqual(first.monster, { id: 'hoppit', name: 'Bounce', floor: 1, paint: 'own' });
  v = levels.levelView(state, at(MON, '12:00'));
  assert.equal(v.eggs, 1);
  assert.deepEqual(v.offer.map((m) => m.id), ['rookle', 'slantle'], 'Rookle comes back, with the next one along');
  const second = ok(levels.pickEgg(state, { monsterId: 'rookle', now: at(MON) }));
  assert.deepEqual(second.monster, { id: 'rookle', name: 'Rookle', floor: 2, paint: 'own' });
  assert.equal(state.monsters.eggs, 0);
  assert.deepEqual(levels.levelView(state, at(MON, '12:00')).offer, []);
  assert.deepEqual(levels.levelView(state, at(MON, '12:00')).nextOffer.map((m) => m.id), ['slantle', 'zoomra']);
  assert.deepEqual(state.monsters.owned.map((m) => m.id), ['pawnkin', 'hoppit', 'rookle']);
  assert.equal(state.monsters.companionId, 'pawnkin', 'a new monster does not replace his companion');
  bad(levels.pickEgg(state, { monsterId: 'slantle', now: at(MON) }), 'no-egg');
});

test('levels: twelve monsters in all: the starter and eleven eggs', () => {
  const state = setup({ starter: false });
  ok(levels.pickStarter(state, { monsterId: 'blinkle', name: '' }));
  assert.deepEqual(state.monsters.owned, [{ id: 'blinkle', name: 'Blinkle', floor: 0, paint: 'own' }]);
  give(state, 27500);
  for (let i = 0; i < 11; i += 1) {
    const offer = levels.levelView(state, at(MON, '12:00')).offer;
    assert.ok(offer.length >= 1);
    ok(levels.pickEgg(state, { monsterId: offer[offer.length - 1].id, now: at(MON) }));
  }
  assert.equal(state.monsters.owned.length, 12);
  assert.deepEqual(state.monsters.owned.map((m) => m.id).sort(), MONSTERS.map((m) => m.id).sort());
  assert.deepEqual(state.monsters.owned.map((m) => m.floor), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(state.monsters.eggs, 0);
  assert.deepEqual(levels.eggOffer(state), []);
  give(state, 3000);
  assert.equal(state.monsters.eggs, 0, 'monsters come only from the Tower, and there are twelve');
  checkInvariants(state, at(MON, '12:00'), []);
});

test('levels: spending never lowers the Tower', () => {
  const state = setup();
  give(state, 500);
  ok(shop.buy(state, { rewardId: 'r-film', now: at(MON, '12:00') }));
  assert.equal(rules.wallet(state).balance, 350);
  assert.equal(rules.wallet(state).lifetime, 500);
  assert.equal(levels.levelView(state, at(MON, '12:01')).floor, 2);
});

test('levels: a floor already reached is never removed by an undo', () => {
  const state = setup();
  give(state, 40);
  const now = at(MON, '15:00');
  const r = ok(rules.completeTask(state, { taskId: 'chess', now })); // 50
  assert.ok(r.events.some((e) => e.type === 'floor' && e.floor === 1));
  ok(rules.undoTick(state, { tickId: r.tickId, now: new Date(now.getTime() + 5000) }));
  assert.equal(rules.wallet(state).lifetime, 40);
  assert.equal(state.monsters.floorReached, 1);
  assert.equal(state.monsters.eggs, 1);
  let v = levels.levelView(state, now);
  assert.equal(v.floor, 1, 'the floor stays');
  assert.deepEqual(v.nextFloor, { n: 2, at: 500, toGo: 460, flag: false, egg: true });
  assert.equal(v.progress.have, 0);
  // Earning the coins again does not give the floor, or its egg, a second time.
  const again = ok(rules.completeTask(state, { taskId: 'chess', now: new Date(now.getTime() + 9000) }));
  assert.ok(!again.events.some((e) => e.type === 'floor' || e.type === 'egg'));
  assert.equal(state.monsters.eggs, 1);
  v = levels.levelView(state, now);
  assert.equal(v.floor, 1);
});

test('levels: the welcome: one of three starters, named, becomes the companion', () => {
  const state = createState(at(MON, '08:00'));
  bad(levels.pickStarter(state, { monsterId: 'rookle', name: 'Rooky' }), 'no-monster');
  bad(levels.pickStarter(state, { monsterId: 'dragon' }), 'no-monster');
  const r = ok(levels.pickStarter(state, { monsterId: 'mossle', name: '  Captain Mossbeard the Third  ' }));
  assert.equal(r.monster.name, 'Captain Moss', 'names are trimmed to 12 characters');
  assert.equal(state.monsters.companionId, 'mossle');
  bad(levels.pickStarter(state, { monsterId: 'pawnkin', name: 'Second' }), 'already-picked');
  assert.equal(state.monsters.owned.length, 1);
  assert.equal(state.meta.welcomeDone, false);
  ok(rules.finishWelcome(state));
  assert.equal(state.meta.welcomeDone, true);
});

test('levels: monsters can be renamed and any of his monsters can be the companion', () => {
  const state = setup();
  give(state, 50);
  ok(levels.pickEgg(state, { monsterId: 'rookle', now: at(MON) }));
  ok(levels.renameMonster(state, { monsterId: 'rookle', name: 'Sir Rooksalot' }));
  assert.equal(state.monsters.owned[1].name, 'Sir Rooksalo');
  ok(levels.renameMonster(state, { monsterId: 'rookle', name: '<b>Rook</b>' }));
  assert.equal(state.monsters.owned[1].name, '<b>Rook</b>', 'kept as typed: the screens escape it');
  bad(levels.renameMonster(state, { monsterId: 'rookle', name: '   ' }), 'need-name');
  bad(levels.renameMonster(state, { monsterId: 'zoomra', name: 'Zed' }), 'no-monster');
  ok(levels.setCompanion(state, { monsterId: 'rookle' }));
  assert.equal(state.monsters.companionId, 'rookle');
  const v = levels.levelView(state, at(MON, '12:00'));
  assert.equal(v.companion.id, 'rookle');
  assert.equal(v.companion.name, '<b>Rook</b>');
  assert.deepEqual(v.monsters.map((m) => [m.id, m.isCompanion]), [['pawnkin', false], ['rookle', true]]);
  bad(levels.setCompanion(state, { monsterId: 'zoomra' }), 'no-monster');
});

test('levels: the pet grows on stars by himself (10, 30, 70, 130, 210) and never shrinks', () => {
  assert.deepEqual([0, 9, 10, 29, 30, 69, 70, 129, 130, 209, 210, 999].map(levels.stageOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  const state = setup();
  let v = levels.levelView(state, at(MON, '07:00'));
  assert.equal(v.companion.stage, 0);
  assert.deepEqual(v.nextGrow, { stage: 1, at: 10, toGo: 10, have: 0, span: 10, text: '10 more and Rooky grows' });

  // Three solo stars a day for three days, then the tenth on the morning of day four.
  const grown = [];
  for (let i = 0; i < 3; i += 1) {
    const day = addDays(MON, i);
    ok(rules.tick(state, at(day, '06:55')));
    for (const r of [
      ok(brush(state, 'brush-am', 'solo', at(day, '07:10'))),
      ok(music(state, 'piano', 'solo', at(day, '16:00'))),
      ok(music(state, 'violin', 'solo', at(day, '16:15'))),
    ]) grown.push(...r.events.filter((e) => e.type === 'grow'));
  }
  assert.equal(levels.soloStars(state), 9);
  assert.deepEqual(grown, []);
  assert.equal(levels.levelView(state, at(addDays(MON, 2), '17:00')).nextGrow.text, '1 more and Rooky grows');
  const day4 = addDays(MON, 3);
  ok(rules.tick(state, at(day4, '06:55')));
  const tenth = ok(brush(state, 'brush-am', 'solo', at(day4, '07:10')));
  const lastTick = tenth.tickId;
  assert.equal(levels.soloStars(state), 10);
  assert.deepEqual(tenth.events.filter((e) => e.type === 'grow'), [{ type: 'grow', stage: 1 }]);
  assert.equal(state.monsters.stage, 1);
  v = levels.levelView(state, at(day4, '08:00'));
  assert.equal(v.soloStars, 10);
  assert.equal(v.companion.stage, 1);
  assert.deepEqual(v.nextGrow, { stage: 2, at: 30, toGo: 20, have: 0, span: 20, text: '20 more and Rooky grows' });

  // A star changed to a tick lowers the count, but the monster never shrinks.
  ok(rules.setHow(state, { tickId: lastTick, how: 'reminded', now: at(day4, '20:00') }));
  assert.equal(levels.soloStars(state), 9);
  v = levels.levelView(state, at(day4, '20:01'));
  assert.equal(v.companion.stage, 1);
  assert.equal(state.monsters.stage, 1);
  assert.equal(v.nextGrow.toGo, 21);
  // Reminded ticks, fun tasks and focus sessions never count as solo stars.
  ok(rules.completeTask(state, { taskId: 'chess', now: at(day4, '20:02') }));
  assert.equal(levels.soloStars(state), 9);
  checkInvariants(state, at(day4, '20:02'), []);
});

test('levels: all five growth steps', () => {
  const state = setup();
  const days = {};
  let n = 0;
  const addStars = (count) => {
    for (let i = 0; i < count; i += 1) {
      const day = addDays(MON, Math.floor(n / 2));
      if (!days[day]) days[day] = { ticks: {}, skips: {}, steps: {}, sunny: false, restDay: false };
      const id = n % 2 === 0 ? 'brush-am' : 'brush-pm';
      n += 1;
      days[day].ticks[id] = [{ id: `K9${String(n).padStart(5, '0')}`, state: 'done', how: 'solo', variant: null, coins: 10, at: at(day, '08:00').toISOString(), by: 'parent', ledgerId: null, job: null }];
    }
    state.days = days;
    return levels.refreshLevels(state, at(MON, '09:00')).filter((e) => e.type === 'grow');
  };
  assert.deepEqual(addStars(9), []);
  assert.deepEqual(addStars(1), [{ type: 'grow', stage: 1 }]);
  assert.deepEqual(addStars(60), [{ type: 'grow', stage: 2 }, { type: 'grow', stage: 3 }]);
  assert.deepEqual(addStars(60), [{ type: 'grow', stage: 4 }]);
  assert.deepEqual(addStars(80), [{ type: 'grow', stage: 5 }]);
  assert.deepEqual(addStars(100), []);
  assert.equal(state.monsters.stage, SOLO_STEPS.length);
  assert.equal(levels.levelView(state, at(MON, '09:00')).nextGrow, null);
});

test('levels: sunny-day medals at 10, 25, 50, 75, 100, 150 and 200', () => {
  const state = setup();
  const sunnyDays = (count) => {
    const have = levels.sunnyTotal(state);
    for (let i = have; i < count; i += 1) {
      state.days[addDays(MON, i)] = { ticks: {}, skips: {}, steps: {}, sunny: true, restDay: false };
    }
    return levels.refreshLevels(state, at(addDays(MON, count), '09:00')).filter((e) => e.type === 'medal').map((e) => e.n);
  };
  assert.deepEqual(sunnyDays(9), []);
  let v = levels.levelView(state, at(addDays(MON, 9), '09:00'));
  assert.deepEqual(v.nextMedal, { n: 10, toGo: 1 });
  assert.ok(v.medals.every((m) => !m.earned));
  assert.deepEqual(sunnyDays(10), [10]);
  assert.deepEqual(sunnyDays(24), []);
  assert.deepEqual(sunnyDays(60), [25, 50]);
  assert.deepEqual(sunnyDays(200), [75, 100, 150, 200]);
  assert.deepEqual(state.records.medals, SUN_MEDALS);
  v = levels.levelView(state, at(addDays(MON, 200), '09:00'));
  assert.equal(v.nextMedal, null);
  assert.equal(v.sunnyDays, 200);
  assert.ok(v.medals.every((m) => m.earned));
  // Medals never fall, even if a sun is taken back.
  state.days[addDays(MON, 0)].sunny = false;
  levels.refreshLevels(state, at(addDays(MON, 200), '09:00'));
  assert.deepEqual(state.records.medals, SUN_MEDALS);
});

test('levels: hats he owns can be worn or taken off', () => {
  const state = setup();
  give(state, 60);
  bad(levels.wearHat(state, { hatId: 'crown' }), 'no-hat');
  ok(shop.buy(state, { rewardId: 'hat-crown', now: at(MON, '12:00') }));
  ok(shop.buy(state, { rewardId: 'hat-scarf', now: at(MON, '12:01') }));
  let v = levels.levelView(state, at(MON, '12:02'));
  assert.equal(v.wearing, 'scarf', 'a new hat goes straight on');
  assert.deepEqual(v.hats.filter((h) => h.owned).map((h) => h.id), ['crown', 'scarf']);
  ok(levels.wearHat(state, { hatId: 'crown' }));
  assert.equal(levels.levelView(state, at(MON, '12:03')).companion.hat, 'crown');
  ok(levels.wearHat(state, { hatId: null }));
  assert.equal(levels.levelView(state, at(MON, '12:04')).companion.hat, null);
  bad(levels.wearHat(state, { hatId: 'captain' }), 'no-hat');
  ok(levels.wearHat(state, { hatId: 'crown' }));

  v = levels.levelView(state, at(MON, '16:30'));
  assert.deepEqual([v.companion.hat, v.companion.wearing], ['crown', 'crown']);
});

test('levels: graduated tasks are listed as "Things I just do"', () => {
  const state = setup();
  assert.deepEqual(levels.levelView(state, at(MON, '09:00')).graduated, []);
  ok(rules.graduateTask(state, { taskId: 'play', now: at(MON, '10:00') }));
  assert.deepEqual(levels.levelView(state, at(MON, '10:01')).graduated, [
    { taskId: 'play', name: 'Play with Alex', icon: '🤝', graduatedOn: MON },
  ]);
});

test('levels: levelView works before a monster is picked', () => {
  const state = createState(at(MON, '08:00'));
  const v = levels.levelView(state, at(MON, '08:00'));
  assert.equal(v.companion, null);
  assert.deepEqual(v.monsters, []);
  assert.equal(v.nextGrow.text, '10 more to grow');
  assert.equal(rules.dayView(state, MON, at(MON, '08:00')).companion, null);
});

test('levels: food counts towards growing too, and coins earned bring the next egg', () => {
  const state = setup();
  state.pet.bites = 7;
  let v = levels.levelView(state, at(MON, '07:00'));
  assert.deepEqual([v.soloStars, v.growth, v.nextGrow.toGo], [0, 7, 3]);
  assert.deepEqual(v.nextEgg, { toGo: 50, have: 0, span: 50 });
  for (let i = 0; i < 4; i += 1) ok(rules.grownupBonus(state, { amount: 30, reason: 'started', now: at(MON, '07:00') }));
  v = levels.levelView(state, at(MON, '07:01'));
  assert.equal(v.eggs, 1);
  assert.deepEqual(v.nextEgg, { toGo: 380, have: 70, span: 450 });
  // When every monster is his, or on its way, no more eggs are promised.
  state.monsters.eggs = 11;
  assert.equal(levels.levelView(state, at(MON, '07:01')).nextEgg, null);
});

test('levels: all twelve monsters take about half a year, not two months', () => {
  const days = (list) => list.map((n) => Math.ceil(n / 140));          // a typical day brings about 140 coins
  assert.deepEqual(days(FLOORS_BEFORE), [1, 2, 4, 7, 10, 15, 20, 28, 36, 47, 58]);
  assert.deepEqual(days(FLOORS), [1, 4, 11, 22, 36, 54, 75, 100, 129, 161, 197]);
});

test('older data: eggs come more slowly, but he keeps what he has and how far he was to the next one', () => {
  const older = (coinsEarned, change) => {
    const state = setup();
    give(state, coinsEarned);
    const doc = JSON.parse(JSON.stringify(state));
    doc.shop.set = 10;
    // What the earlier version would have saved: floors and eggs by the thresholds of then.
    doc.monsters.floorReached = FLOORS_BEFORE.filter((n) => coinsEarned >= n).length;
    doc.monsters.eggs = doc.monsters.floorReached;
    delete doc.monsters.eggShift;
    if (change) change(doc);
    const out = rules.sanitize(doc, at(MON, '18:00'));
    assert.deepEqual(out.notes, []);
    checkInvariants(out.state, at(MON, '18:00'));
    return out.state;
  };
  // 600 coins earned: three eggs, and a quarter of the way from the third (500) to the fourth (900).
  const state = older(600);
  let v = levels.levelView(state, at(MON, '18:00'));
  assert.deepEqual([v.eggs, v.floor, v.lifetime], [3, 3, 600]);
  assert.deepEqual(v.nextEgg, { toGo: 1125, have: 375, span: 1500 }, 'a quarter of the way to the fourth, as before');
  assert.equal(give(state, 1110).filter((e) => e.type === 'egg').length, 0);
  assert.equal(give(state, 30).filter((e) => e.type === 'egg').length, 1);
  // Loading it again changes nothing more.
  const again = rules.sanitize(JSON.parse(JSON.stringify(state)), at(MON, '18:05')).state;
  assert.equal(again.monsters.eggShift, state.monsters.eggShift);

  assert.equal(older(30).monsters.eggShift, undefined, 'nothing to keep before the first egg');
  assert.equal(levels.levelView(older(30), at(MON, '18:00')).nextEgg.toGo, 20);
  // Every monster already his: nothing more comes, and nothing goes.
  const all = older(9000);
  v = levels.levelView(all, at(MON, '18:00'));
  assert.deepEqual([v.floor, v.flags, v.eggs, v.nextEgg], [11, 1, 11, null]);
  // An egg whose coins were undone afterwards: it stays, and the next one is a whole step away.
  const undone = older(400, (doc) => { doc.monsters.floorReached = 3; doc.monsters.eggs = 3; });
  assert.deepEqual(levels.levelView(undone, at(MON, '18:00')).nextEgg, { toGo: 1500, have: 0, span: 1500 });
  // A new family has no head start.
  assert.equal(setup().monsters.eggShift, undefined);
});
