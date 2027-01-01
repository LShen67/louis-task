import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SCHEMA, STORAGE_KEY, MIN_COINS, COIN_CHOICES, FLOORS, SOLO_STEPS, SUN_MEDALS, MONSTERS, STARTERS, HATS, THEMES,
  SKIP_REASONS, BONUS_REASONS, CORRECTION_REASONS, EMOJI, NAMED_TASKS, GENTLE_TASKS, GENTLE_NEXT, EXTRAS_ORDER, LIMITS,
  taskLibrary, defaultRewards, createState, taskName, fillNames, cleanText, fixCoins, fmtCoins, coinWord,
  isScheduled, coinsOn, miniCoinsOn, nextId, seqOf, blankTask, coinsForward, shelfRoom,
} from '../js/defaults.js';
import { at, MON, SUN, SAT, WED } from './kit.test.mjs';

test('defaults: the fixed numbers', () => {
  assert.equal(SCHEMA, 1);
  assert.equal(STORAGE_KEY, 'louis-task:v1');
  assert.equal(MIN_COINS, 10);
  assert.deepEqual(COIN_CHOICES, [10, 15, 20, 30]);
  assert.deepEqual(FLOORS, [50, 500, 1500, 3000, 5000, 7500, 10500, 14000, 18000, 22500, 27500]);
  assert.deepEqual(SOLO_STEPS, [10, 30, 70, 130, 210]);
  assert.deepEqual(SUN_MEDALS, [10, 25, 50, 75, 100, 150, 200]);
});

test('defaults: the fixed ids that the drawings rely on', () => {
  assert.deepEqual(MONSTERS.map((m) => m.id), [
    'pawnkin', 'rookle', 'hoppit', 'slantle', 'zoomra', 'kingle', 'blinkle', 'fuzzbrush', 'tootle', 'mossle', 'pagewig', 'snoozle',
  ]);
  assert.deepEqual(MONSTERS.map((m) => m.name), [
    'Pawnkin', 'Rookle', 'Hoppit', 'Slantle', 'Zoomra', 'Kingle', 'Blinkle', 'Fuzzbrush', 'Tootle', 'Mossle', 'Pagewig', 'Snoozle',
  ]);
  assert.deepEqual(STARTERS, ['pawnkin', 'blinkle', 'mossle']);
  assert.deepEqual(HATS.map((h) => h.id), ['crown', 'wizard', 'knight', 'pirate', 'party', 'scarf']);
  assert.ok(HATS.every((h) => h.price === 30));
  assert.deepEqual(THEMES.map((t) => t.id), ['lagoon', 'mint', 'deepsea']);
  assert.deepEqual(SKIP_REASONS.map((r) => r.id), ['tired', 'tricky', 'no-time', 'none-set', 'not-last-night']);
  assert.deepEqual(CORRECTION_REASONS.map((r) => r.text), ['Tapped by mistake', 'Not finished yet, have another go', 'Counted twice']);
  assert.equal(BONUS_REASONS[0].text, 'Started without being asked');
  assert.ok(BONUS_REASONS.find((r) => r.id === 'brushing').weekly);
  assert.ok(EMOJI.length >= 55 && EMOJI.length <= 65);
  assert.equal(new Set(EMOJI).size, EMOJI.length, 'no picture twice');
});

test('defaults: the library has the 18 tasks, in order, with their ids', () => {
  const lib = taskLibrary();
  assert.deepEqual(lib.map((t) => t.id), [
    'brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'cutlery', 'brush-pm',
    'ready', 'outside', 'help', 'bag', 'swim', 'read', 'bed',
  ]);
  assert.deepEqual(lib.map((t) => t.order), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  assert.deepEqual(lib.filter((t) => t.active).map((t) => t.id), NAMED_TASKS);
  assert.deepEqual(lib.filter((t) => !t.active).map((t) => t.id).sort(), [...EXTRAS_ORDER, 'maths', 'english', 'swim'].sort());
  assert.deepEqual(GENTLE_TASKS, ['brush-am', 'piano', 'chess', 'play', 'cutlery', 'brush-pm']);
  // Homework is there for a family that wants it, but it is never on by itself and never suggested.
  for (const id of ['maths', 'english']) assert.ok(![...NAMED_TASKS, ...GENTLE_TASKS, ...GENTLE_NEXT, ...EXTRAS_ORDER].includes(id));
  // A fresh copy every time.
  lib[0].coins = 999;
  assert.equal(taskLibrary()[0].coins, 10);
});

test('defaults: every library task is as it is meant to be', () => {
  const by = Object.fromEntries(taskLibrary().map((t) => [t.id, t]));
  const row = (id) => {
    const t = by[id];
    return [t.icon, t.coins, t.block, t.kind, t.mode, t.repeat.type, t.timer.type];
  };
  assert.deepEqual(row('brush-am'), ['🪥', 10, 'morning', 'must', 'trust', 'daily', 'brush']);
  assert.deepEqual(row('maths'), ['🔢', 20, 'afternoon', 'must', 'check', 'weekdays', 'none']);
  assert.deepEqual(row('english'), ['✏️', 20, 'afternoon', 'must', 'check', 'weekdays', 'none']);
  assert.deepEqual(row('piano'), ['🎹', 15, 'afternoon', 'must', 'trust', 'daily', 'music']);
  assert.deepEqual(row('violin'), ['🎻', 15, 'afternoon', 'must', 'trust', 'daily', 'music']);
  assert.deepEqual(row('puzzles'), ['🧩', 15, 'afternoon', 'must', 'trust', 'weekdays', 'none']);
  assert.deepEqual(row('focus'), ['👀', 10, 'any', 'focus', 'trust', 'daily', 'focus']);
  assert.deepEqual(row('chess'), ['♟️', 25, 'any', 'fun', 'trust', 'daily', 'none']);
  assert.deepEqual(row('play'), ['🤝', 15, 'any', 'fun', 'trust', 'daily', 'none']);
  assert.deepEqual(row('brush-pm'), ['🦷', 10, 'evening', 'must', 'trust', 'daily', 'brush']);
  assert.deepEqual(row('ready'), ['👕', 10, 'morning', 'must', 'trust', 'weekdays', 'none']);
  assert.deepEqual(row('outside'), ['🌳', 15, 'afternoon', 'must', 'trust', 'daily', 'none']);
  assert.deepEqual(row('help'), ['🧹', 10, 'evening', 'must', 'trust', 'daily', 'none']);
  assert.deepEqual(row('bag'), ['🎒', 10, 'evening', 'must', 'trust', 'weekdays', 'none']);
  assert.deepEqual(row('read'), ['📖', 10, 'evening', 'fun', 'trust', 'daily', 'none']);
  assert.deepEqual(row('bed'), ['🌙', 10, 'evening', 'fun', 'trust', 'daily', 'none']);

  assert.deepEqual(by.maths.repeat.days, [1, 2, 3, 4, 5]);
  assert.equal(by.maths.schoolOnly, true);
  assert.equal(by.maths.allowNoneSet, true);
  assert.equal(by.english.schoolOnly, true);
  assert.deepEqual([...by.puzzles.repeat.days].sort(), [0, 3, 6]); // Wed, Sat, Sun
  assert.equal(by.puzzles.steps, 3);
  assert.deepEqual(by['brush-am'].timer, { type: 'brush', seconds: 120 });
  assert.deepEqual(by.piano.timer, { type: 'music', fullMinutes: 15, miniMinutes: 10, miniCoins: 10 });
  assert.equal(by.ready.schoolOnly, true);
  assert.deepEqual(by.ready.stepLabels, ['Dressed', 'Shoes on', 'Bag by the door']);
  assert.equal(by.ready.steps, 3);
  assert.ok(by.help.jobs.length >= 3 && by.help.jobs.length <= 5);
  assert.deepEqual(by.bag.repeat.days, [0, 1, 2, 3, 4]); // Sun to Thu
  assert.equal(by.bed.nextDayOnly, true);
  assert.equal(by.bed.schoolOnly, false);
});

test('defaults: every task has its "Done means" and "why" lines, pays at least 10, and names nobody', () => {
  const lines = {
    'brush-am': ["The 2-minute timer finished. Spit, don't rinse.", 'Clean teeth stay strong and feel smooth.'],
    maths: ['Every question set is finished and it is back in your bag.', "A little maths today makes tomorrow's lesson easier."],
    english: ['Everything set is finished and back in your bag.', 'Reading and writing help you say exactly what you mean.'],
    piano: ['15 minutes of playing (10 on a busy day).', 'A little playing most days is how fingers remember.'],
    violin: ['15 minutes of playing (10 on a busy day).', 'Short and often beats long and rare.'],
    puzzles: ['3 puzzles solved and the answers checked.', 'Puzzles teach you to spot tricks before they happen in a game.'],
    focus: ['20 minutes of work, then 20 seconds looking far away.', 'Your eyes need a rest from close-up work.'],
    chess: ['One whole game, win, lose or draw.', 'You chose a game. Every game teaches you something.'],
    play: ['About 20 minutes of a game you both chose.', 'Playing together is one of the best bits of the day.'],
    cutlery: ['Knife, fork or spoon for the whole meal. Hands only for things like bread.', 'Eating neatly makes the table nicer for everyone.'],
    'brush-pm': ["2 minutes, last thing before bed. Spit, don't rinse.", 'Night-time brushing looks after your teeth while you sleep.'],
    ready: ['Dressed, shoes on, bag by the door.', 'When you get yourself ready, the morning is yours.'],
    outside: ['30 minutes outdoors.', 'Daylight and far-away views are good for growing eyes.'],
    help: ['One job you picked, finished.', 'A home works because everyone does a bit.'],
    bag: ['Books, homework, kit and water bottle in the bag.', 'Packing tonight makes tomorrow morning easy.'],
    swim: ['A swim in the pool: a lesson, or a swim for fun.', 'Swimming makes you strong, and it is good to be safe in the water.'],
    read: ['Any reading you picked: chess books, comics, magazines.', 'Things you pick yourself are the best things to read.'],
    bed: ['In bed on time. Collect the coins the next day.', "Sleep is when you grow and today's learning sticks."],
  };
  for (const t of taskLibrary()) {
    assert.deepEqual([t.doneMeans, t.why], lines[t.id], t.id);
    assert.ok(t.coins >= MIN_COINS && t.coins % 5 === 0);
    assert.ok(t.name.length > 0 && t.name.length <= LIMITS.taskName);
    assert.ok(t.name.split(/\s+/).length <= 5);
    assert.ok(t.past.length > 0, `${t.id} has words for the grown-up's sentence`);
    for (const text of [t.name, t.doneMeans, t.why, t.ask, t.past]) assert.ok(!text.includes('\u2014'), 'no em dashes');
  }
});

test('defaults: task 9 takes the playmate name from the settings', () => {
  const play = taskLibrary().find((t) => t.id === 'play');
  assert.equal(play.name, 'Play with {friend}');
  assert.equal(taskName(play, { friendName: 'Alex' }), 'Play with Alex');
  assert.equal(taskName(play, { friendName: '' }), 'Play together');
  assert.equal(taskName(play, {}), 'Play together');
  assert.equal(taskName(play, undefined), 'Play together');
  assert.equal(taskName({ name: 'Maths homework' }, { friendName: 'Alex' }), 'Maths homework');
  assert.equal(taskName({ name: 'Read to {friend}' }, {}), 'Read to a friend');
  assert.equal(taskName(null, {}), '');
  assert.equal(fillNames('Helped {friend}', { friendName: 'Alex' }), 'Helped Alex');
  assert.equal(fillNames('Helped {friend}', {}), 'Helped a friend');
});

test('defaults: the starter shop follows the table, and scales for a Gentle start', () => {
  const r = defaultRewards(100);
  const price = (list, id) => list.find((x) => x.id === id).price;
  const real = r.filter((x) => x.shelf !== 'hat');
  assert.deepEqual(real.map((x) => [x.shelf, x.price]), [
    ['today', 50], ['today', 100], ['week', 200], ['week', 200], ['week', 400], ['week', 400],
    ['big', 600], ['big', 800], ['big', 1000], ['big', 1800], ['big', 1800], ['big', 2500], ['big', 4000], ['big', 7500], ['big', 800],
  ]);
  assert.deepEqual(real.map((x) => x.name), [
    '10 minutes of screen time', 'Wear my watch for the day', 'Outdoor walk together', 'Go for a run together', 'Choose the family film', 'Chess night where you set the rules',
    'Food you choose (KFC, hot chocolate or your own idea)', 'Go swimming together', 'Junior parkrun together', 'Family outing you choose',
    'Museum you choose (Natural History, Science, Transport)', 'Design your own logo for this app', 'A whole day for just us two, planned by you', 'A trip to the seaside', 'Friend over to play',
  ]);
  assert.deepEqual(real.map((x) => x.perDay), [2, 1, ...Array(13).fill(null)], 'screen time at most twice a day, the watch once');
  assert.deepEqual(real.filter((x) => x.weekend).map((x) => x.id), ['r-watch']);
  assert.equal(price(defaultRewards(60), 'r-watch'), 100, 'the same for every family');
  assert.deepEqual(real.filter((x) => !x.active).map((x) => x.id), ['r-friend'], 'only a friend coming over starts switched off');
  assert.ok(real.every((x) => !/new |buy|book|toy/i.test(x.name)), 'nothing here is a thing to buy');
  for (const shelf of ['today', 'week', 'big']) assert.ok(real.filter((x) => x.shelf === shelf).length <= shelfRoom(shelf));
  const hats = r.filter((x) => x.shelf === 'hat');
  assert.deepEqual(hats.map((x) => x.hatId), ['crown', 'wizard', 'knight', 'pirate', 'party', 'scarf']);
  assert.ok(hats.every((x) => x.price === 30));
  assert.ok(real.every((x) => !/sweet|bedtime|later/i.test(x.name)), 'no sweets and no later bedtimes');
  assert.deepEqual(defaultRewards(), r, 'no argument means a typical day of 100');

  // Gentle start: real rewards priced for a typical day of 60, rounded to the nearest 10; hats stay at 30.
  const g = defaultRewards(60);
  assert.deepEqual(['r-screen', 'r-film', 'r-friend', 'r-outing'].map((id) => price(g, id)), [30, 240, 480, 1080]);
  assert.ok(g.filter((x) => x.shelf === 'hat').every((x) => x.price === 30));
  for (const x of [...r, ...g, ...defaultRewards(5)]) assert.ok(x.price >= 10 && x.price % 5 === 0);
});

test('defaults: a new state has every part, and nothing else', () => {
  const now = at(MON, '08:00');
  const s = createState(now);
  assert.deepEqual(Object.keys(s), ['schema', 'meta', 'settings', 'pin', 'tasks', 'days', 'ledger', 'archive', 'shop', 'monsters', 'pet', 'records', 'goals', 'opens', 'useful', 'timer']);
  assert.equal(s.schema, 1);
  assert.equal(s.meta.createdAt, now.toISOString());
  assert.equal(s.meta.seq, 0);
  assert.equal(s.meta.setupDone, false);
  assert.equal(s.meta.welcomeDone, false);
  assert.equal(s.meta.lastSeenDay, MON);
  assert.equal(s.meta.clockOdd, false);
  assert.equal(s.meta.deliveredSeq, 0);
  assert.equal(s.meta.lastExportAt, null);
  const { reduceMotion, ...usualSettings } = s.settings;
  assert.equal(reduceMotion, false);
  assert.deepEqual(usualSettings, {
    childName: '', friendName: '', wake: '07:00', lightsOut: '20:00', schoolDays: [1, 2, 3, 4, 5], schoolHoliday: false,
    sunnyThreshold: 3, autoApprove: true, goodnight: true,
    focus: { minutes: 20, lookSeconds: 20, paidPerDay: 5 }, sound: true, theme: 'lagoon', petHunger: true,
  });
  assert.equal(s.pin, null);
  assert.equal(s.tasks.length, 18);
  for (const t of s.tasks) {
    for (const k of ['id', 'name', 'icon', 'kind', 'block', 'coins', 'coinsNext', 'coinsNextFrom', 'repeat', 'schoolOnly', 'mode',
      'allowNoneSet', 'nextDayOnly', 'timer', 'steps', 'stepLabels', 'jobs', 'doneMeans', 'why', 'note', 'active', 'stage',
      'graduatedOn', 'order', 'custom', 'createdOn']) {
      assert.ok(k in t, `${t.id} has ${k}`);
    }
    assert.equal(t.createdOn, MON);
    assert.equal(t.stage, 'earning');
    assert.equal(t.custom, false);
  }
  assert.deepEqual(s.days, {});
  assert.deepEqual(s.ledger, []);
  assert.deepEqual(s.shop.tickets, []);
  assert.deepEqual(s.shop.wishes, []);
  assert.equal(s.shop.goalRewardId, null);
  assert.equal(s.shop.rewards.length, 21);
  assert.deepEqual(s.pet, { food: 3, at: now.toISOString(), bites: 0, room: 'meadow', extra: null, wear: [], items: [], out: [], freePaint: true, tricks: 0, lessons: 0, trip: null });
  const { flagsReached, ...monsters } = s.monsters;
  assert.equal(flagsReached, 0);
  assert.deepEqual(monsters, { companionId: null, owned: [], eggs: 0, floorReached: 0, stage: 0, hats: [], wearing: null });
  assert.deepEqual(s.records, { bestRun: 0, medals: [] });
  assert.equal(s.timer, null);
  // It is plain data: a round trip through JSON changes nothing.
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.throws(() => createState(), TypeError);
});

test('defaults: text typed by people is trimmed and limited, never cut through an emoji', () => {
  assert.equal(cleanText('  hello  ', 10), 'hello');
  assert.equal(cleanText('a\nb\tc', 10), 'a b c');
  assert.equal(cleanText('abcdefghij', 4), 'abcd');
  assert.equal(cleanText(null, 4), '');
  assert.equal(cleanText(undefined, 4), '');
  assert.equal(cleanText(42, 4), '42');
  assert.equal(cleanText('<b>x</b>', 20), '<b>x</b>', 'kept as given: the screens escape it');
  assert.equal(cleanText('🎻🎻🎻🎻', 2), '🎻🎻');
  assert.equal(Array.from(cleanText('x'.repeat(100), LIMITS.taskName)).length, 40);
  assert.deepEqual(
    [LIMITS.taskName, LIMITS.wish, LIMITS.reason, LIMITS.note, LIMITS.monsterName, LIMITS.childName, LIMITS.friendName],
    [40, 30, 60, 80, 12, 20, 20],
  );
});

test('defaults: fixCoins raises to 10 and to a multiple of 5', () => {
  assert.equal(fixCoins(0), 10);
  assert.equal(fixCoins(-50), 10);
  assert.equal(fixCoins(1), 10);
  assert.equal(fixCoins(9), 10);
  assert.equal(fixCoins(10), 10);
  assert.equal(fixCoins(11), 15);
  assert.equal(fixCoins(12.4), 15);
  assert.equal(fixCoins(15), 15);
  assert.equal(fixCoins(30), 30);
  assert.equal(fixCoins('20'), 20);
  assert.equal(fixCoins('lots'), 10);
  assert.equal(fixCoins(undefined), 10);
  assert.equal(fixCoins(null), 10);
  assert.equal(fixCoins(NaN), 10);
  assert.equal(fixCoins(Infinity), 10);
  assert.equal(fixCoins(100000), 100);
  assert.equal(fmtCoins(1200), '1,200');
  assert.equal(fmtCoins(-1200), '-1,200');
  assert.equal(fmtCoins(999), '999');
  assert.equal(fmtCoins(1234567), '1,234,567');
  assert.equal(coinWord(1), '1 coin');
  assert.equal(coinWord(20), '20 coins');
});

test('defaults: coinsOn and miniCoinsOn never go under 10', () => {
  const t = { coins: 15, coinsNext: 20, coinsNextFrom: '2027-01-06', timer: { type: 'music', miniCoins: 10 } };
  assert.equal(coinsOn(t, '2027-01-05'), 15);
  assert.equal(coinsOn(t, '2027-01-06'), 20);
  assert.equal(coinsOn(t, '2027-01-07'), 20);
  assert.equal(coinsOn({ coins: 3, coinsNext: null, coinsNextFrom: null }, MON), 10);
  assert.equal(coinsForward(t), 20, 'the price a form shows is the one going forward');
  assert.equal(coinsForward({ coins: 15, coinsNext: null }), 15);
  assert.equal(coinsForward({ coins: 2, coinsNext: null }), 10);
  assert.equal(miniCoinsOn(t, MON), 10);
  assert.equal(miniCoinsOn({ coins: 10, coinsNext: null, timer: { type: 'music', miniCoins: 30 } }, MON), 10, 'a mini never pays more than the full session');
  assert.equal(miniCoinsOn({ coins: 15, coinsNext: null, timer: { type: 'music', miniCoins: 2 } }, MON), 10);
});

test('defaults: ids come from one counter', () => {
  const s = createState(at(MON));
  assert.equal(nextId(s, 'L', 6), 'L000001');
  assert.equal(nextId(s, 'K', 6), 'K000002');
  assert.equal(nextId(s, 'T', 4), 'T0003');
  assert.equal(nextId(s, 'W', 4), 'W0004');
  assert.equal(s.meta.seq, 4);
  assert.equal(seqOf('L000231'), 231);
  assert.equal(seqOf('T0007'), 7);
  assert.equal(seqOf(null), 0);
});

test('defaults: a blank task is a must-do that pays 10', () => {
  const b = blankTask();
  assert.equal(b.kind, 'must');
  assert.equal(b.coins, 10);
  assert.equal(b.custom, true);
  assert.deepEqual(b.timer, { type: 'none' });
});

test('defaults: isScheduled in a brand-new state', () => {
  const s = createState(at(MON));
  const by = Object.fromEntries(s.tasks.map((t) => [t.id, t]));
  assert.equal(isScheduled(s, by['brush-am'], MON), true);
  assert.equal(isScheduled(s, by.maths, MON), false, 'homework is off');
  assert.equal(isScheduled(s, { ...by.maths, active: true }, MON), true);
  assert.equal(isScheduled(s, { ...by.maths, active: true }, SAT), false);
  assert.equal(isScheduled(s, by.puzzles, MON), false);
  assert.equal(isScheduled(s, by.puzzles, WED), true);
  assert.equal(isScheduled(s, by.puzzles, SUN), true);
  assert.equal(isScheduled(s, by.outside, MON), true);
  assert.equal(isScheduled(s, by.help, MON), false, 'the three extras are off');
  assert.equal(isScheduled(s, null, MON), false);
});
