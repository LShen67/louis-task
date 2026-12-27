import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import { addDays, parts, fmtHm, isGoodnight } from '../js/time.js';
import { createState } from '../js/defaults.js';
import {
  MON, TUE, at, ok, bad, setup, brush, checkInvariants,
} from './kit.test.mjs';

test('settings: names are kept as typed, trimmed, and limited to 20 characters', () => {
  const state = setup();
  const now = at(MON, '09:00');
  ok(rules.saveSettings(state, { patch: { childName: '  Samuel the Magnificent of Nowhere  ', friendName: '<Alex & co>' }, now }));
  assert.equal(state.settings.childName, 'Samuel the Magnifice');
  assert.equal(state.settings.friendName, '<Alex & co>', 'kept as given: the screens escape it');
  assert.equal(rules.dayView(state, MON, now).fun.find((c) => c.taskId === 'play').name, 'Play with <Alex & co>');
  ok(rules.saveSettings(state, { patch: { friendName: '' }, now }));
  assert.equal(rules.dayView(state, MON, now).fun.find((c) => c.taskId === 'play').name, 'Play together');
  assert.equal(rules.dayView(state, MON, now).childName, 'Samuel the Magnifice');
});

test('settings: wake-up and lights-out move Goodnight and the shop hours with them', () => {
  const state = setup();
  const now = at(MON, '09:00');
  ok(rules.saveSettings(state, { patch: { wake: '6:15', lightsOut: '21:30' }, now }));
  assert.equal(state.settings.wake, '06:15');
  assert.equal(state.settings.lightsOut, '21:30');
  const p = parts(state.settings);
  assert.deepEqual([p.morning, p.goodnight, p.shopOpen, p.shopClose].map(fmtHm), ['05:45', '20:30', '05:45', '19:30']);
  assert.equal(isGoodnight(state.settings, at(MON, '20:29')), false);
  assert.equal(isGoodnight(state.settings, at(MON, '20:30')), true);
  assert.equal(shop.shopView(state, at(MON, '19:00')).open, true);
  for (const patch of [{ wake: '04:59' }, { wake: '10:01' }, { wake: 'seven' }, { wake: 7 }, { lightsOut: '17:59' }, { lightsOut: '23:01' }, { lightsOut: '' }]) {
    const r = bad(rules.saveSettings(state, { patch, now }), 'bad-setting');
    assert.match(r.message, /must be between/);
  }
  assert.equal(state.settings.wake, '06:15');
  assert.equal(state.settings.lightsOut, '21:30');
});

test('settings: a patch with one bad value changes nothing at all', () => {
  const state = setup();
  const before = JSON.stringify(state);
  bad(rules.saveSettings(state, { patch: { childName: 'Robin', sunnyThreshold: 4, theme: 'neon' }, now: at(MON, '09:00') }), 'bad-setting');
  assert.equal(JSON.stringify(state), before);
  bad(rules.saveSettings(state, { patch: null, now: at(MON, '09:00') }), 'bad-setting');
  bad(rules.saveSettings(state, { patch: { focus: 'short' }, now: at(MON, '09:00') }), 'bad-setting');
  bad(rules.saveSettings(state, { patch: { schoolDays: 'weekdays' }, now: at(MON, '09:00') }), 'bad-setting');
  assert.equal(JSON.stringify(state), before);
});

test('settings: school days, switches, theme and unknown keys', () => {
  const state = setup();
  const now = at(MON, '09:00');
  ok(rules.saveSettings(state, { patch: { schoolDays: [5, 1, 1, 3, 9, -2, '2'] }, now }));
  assert.deepEqual(state.settings.schoolDays, [1, 2, 3, 5]);
  ok(rules.saveSettings(state, { patch: { schoolDays: [] }, now }));
  assert.deepEqual(state.settings.schoolDays, [], 'home-schooled, or a long holiday');
  assert.ok(!rules.dayView(state, MON, now).cards.some((c) => c.taskId === 'maths'));
  ok(rules.saveSettings(state, { patch: { sound: false, reduceMotion: true, goodnight: false, autoApprove: false, schoolHoliday: true }, now }));
  assert.deepEqual(
    [state.settings.sound, state.settings.reduceMotion, state.settings.goodnight, state.settings.autoApprove, state.settings.schoolHoliday],
    [false, true, false, false, true],
  );
  for (const theme of ['lagoon', 'mint', 'deepsea']) {
    ok(rules.saveSettings(state, { patch: { theme }, now }));
    assert.equal(state.settings.theme, theme);
  }
  bad(rules.saveSettings(state, { patch: { theme: 'purple' }, now }), 'bad-setting');
  ok(rules.saveSettings(state, { patch: { somethingNew: 1, theme: 'mint' }, now }));
  assert.equal('somethingNew' in state.settings, false, 'keys the app does not know are ignored');
  ok(rules.saveSettings(state, { patch: {}, now }));
  ok(rules.saveSettings(state, { patch: { wake: undefined }, now }));
  assert.equal(state.settings.wake, '07:00');
  checkInvariants(state, now, []);
});

test('settings: with Goodnight mode off there is no Goodnight part of the day', () => {
  const state = setup();
  ok(rules.saveSettings(state, { patch: { goodnight: false }, now: at(MON, '09:00') }));
  const v = rules.dayView(state, MON, at(MON, '21:00'));
  assert.deepEqual([v.goodnight, v.part, v.tab], [false, 'evening', 'evening']);
  assert.equal(v.focus.canStart, true);
  // The Last night strip still closes at the same clock time (1 hour before lights-out).
  ok(rules.tick(state, at(TUE, '07:00')));
  assert.equal(rules.lastNight(state, at(TUE, '18:59')).open, true);
  assert.equal(rules.lastNight(state, at(TUE, '19:00')).open, false);
});

test('today screen: every card says what can be done with it right now', () => {
  const state = setup({ all: true });
  const now = at(MON, '16:00');
  const v = rules.dayView(state, MON, now);
  const by = (id) => [...v.cards, ...v.fun].find((c) => c.taskId === id);
  // A plain card: ready to answer.
  assert.deepEqual([by('outside').status, by('outside').canTick, by('outside').needsTimer, by('outside').blocked], ['todo', true, false, null]);
  // A timer card: the timer comes first.
  assert.deepEqual([by('piano').status, by('piano').canTick, by('piano').needsTimer], ['todo', false, true]);
  // Tomorrow morning's card.
  assert.deepEqual([by('bed').status, by('bed').canTick, by('bed').blocked], ['nextDay', false, 'next-day-only']);
  // Only homework can be "Nothing set today".
  assert.deepEqual([by('maths').allowNoneSet, by('piano').allowNoneSet], [true, false]);
  // Words for the task sheet come with the card.
  assert.equal(by('help').jobs.length, 4);
  assert.equal(by('ready').steps.labels.length, 3);
  assert.equal(by('maths').mode, 'check');
  assert.equal(by('chess').kind, 'fun');
  assert.ok(by('piano').doneMeans.length > 0 && by('piano').why.length > 0);
  for (const c of [...v.cards, ...v.fun]) {
    assert.equal(c.coins >= 10, true);
    assert.equal(typeof c.name, 'string');
    assert.equal(c.task.id, c.taskId);
  }
});

test('today screen: an earlier day is for looking, and for a grown-up to repair', () => {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.tick(state, at(addDays(MON, 3), '09:00')));
  const now = at(addDays(MON, 3), '09:30');
  const v = rules.dayView(state, MON, now);
  assert.deepEqual([v.day, v.today, v.isToday], [MON, addDays(MON, 3), false]);
  const by = (id) => [...v.cards, ...v.fun].find((c) => c.taskId === id);
  assert.deepEqual([by('brush-am').status, by('brush-am').canAdd], ['solo', false]);
  assert.deepEqual([by('piano').status, by('piano').canTick, by('piano').canSkip, by('piano').canAdd, by('piano').blocked], ['todo', false, false, true, 'wrong-day']);
  assert.equal(v.focus.canStart, false);
  assert.ok(v.tabs.every((t) => !t.current));
  // More than 7 days back nothing can be added any more.
  ok(rules.tick(state, at(addDays(MON, 9), '09:00')));
  const old = rules.dayView(state, MON, at(addDays(MON, 9), '09:30'));
  assert.ok(old.cards.every((c) => !c.canAdd));
  // A day that has not come yet shows its cards, and nothing can be done on it.
  const future = rules.dayView(state, addDays(MON, 12), at(addDays(MON, 9), '09:30'));
  assert.ok(future.cards.length > 0);
  assert.ok(future.cards.every((c) => !c.canTick && !c.canAdd && c.blocked === 'future-day'));
  // A day key that is not a day gives today.
  assert.equal(rules.dayView(state, 'never', at(addDays(MON, 9), '09:30')).isToday, true);
});

test('setup: a brand-new state can be looked at before setup is finished', () => {
  const state = createState(at(MON, '20:15'));
  const now = at(MON, '20:15');
  assert.doesNotThrow(() => {
    rules.tick(state, now);
    rules.dayView(state, null, now);
    rules.lastNight(state, now);
    rules.delivery(state);
    rules.history(state, {});
    shop.shopView(state, now);
  });
  assert.equal(rules.lastNight(state, now).count, 0);
  assert.equal(shop.typicalDay(state, now), 160);
  assert.deepEqual(rules.wallet(state), { balance: 0, pending: 0, lifetime: 0 });
});
