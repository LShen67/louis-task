import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as store from '../js/store.js';
import * as backup from '../js/backup.js';
import * as pin from '../js/pin.js';
import { STORAGE_KEY } from '../js/defaults.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, at, ok, setup, brush, music, MemoryStorage, useStorage, checkInvariants,
} from './kit.test.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));

/** Runs a test body with a fake localStorage in place, and always takes it away again. */
function withStorage(storage, body) {
  const restore = useStorage(storage);
  let result;
  try {
    result = body(storage);
  } catch (err) {
    restore();
    throw err;
  }
  if (result && typeof result.then === 'function') return result.finally(restore);
  restore();
  return result;
}

function played() {
  const state = setup();
  ok(brush(state, 'brush-am', 'solo', at(MON, '07:10')));
  ok(rules.completeTask(state, { taskId: 'maths', how: 'solo', now: at(MON, '16:00') }));
  ok(music(state, 'piano', 'solo', at(MON, '16:10')));
  ok(rules.grownupBonus(state, { amount: 30, reason: 'truth', now: at(MON, '17:30') }));
  ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '17:40') }));
  ok(shop.addWish(state, { icon: '🛹', text: 'Skate park', now: at(MON, '17:45') }));
  ok(rules.tick(state, at(TUE, '07:30')));
  ok(rules.completeTask(state, { taskId: 'chess', now: at(TUE, '08:00') }));
  return state;
}

test('store: nothing stored means a fresh state, and setup will run', () => {
  withStorage(new MemoryStorage(), (ls) => {
    const r = store.load(at(MON, '08:00'));
    assert.equal(r.fresh, true);
    assert.equal(r.error, null);
    assert.deepEqual(r.notes, []);
    assert.equal(r.state.meta.setupDone, false);
    assert.equal(r.state.meta.lastSeenDay, MON);
    assert.equal(r.state.tasks.length, 17);
    assert.equal(ls.map.size, 0, 'loading writes nothing');
    assert.doesNotThrow(() => store.load(), 'the time is optional');
  });
});

test('store: one entry, key louis-task:v1, one JSON document; what is saved is what loads', () => {
  withStorage(new MemoryStorage(), (ls) => {
    const state = played();
    const saved = store.save(state);
    assert.deepEqual(saved, { ok: true, error: null });
    assert.deepEqual([...ls.map.keys()], ['louis-task:v1']);
    assert.equal(STORAGE_KEY, 'louis-task:v1');
    assert.equal(ls.getItem(STORAGE_KEY), JSON.stringify(state));
    const r = store.load(at(TUE, '09:00'));
    assert.equal(r.fresh, false);
    assert.equal(r.error, null);
    assert.deepEqual(r.notes, []);
    assert.deepEqual(r.state, clone(state));
    assert.equal(JSON.stringify(r.state), JSON.stringify(state), 'exactly the same document, so two tabs can compare');
    assert.notEqual(r.state, state, 'a new object each time');
    assert.equal(rules.wallet(r.state).balance, rules.wallet(state).balance);
    checkInvariants(r.state, at(TUE, '09:00'), []);
    // Saving again and again keeps one entry.
    store.save(r.state);
    store.save(r.state);
    assert.equal(ls.map.size, 1);
  });
});

test('store: the 10-coin floor on load: anything lower in storage is raised, and reported', () => {
  withStorage(new MemoryStorage(), (ls) => {
    const state = played();
    state.tasks.find((t) => t.id === 'maths').coins = 5;
    state.tasks.find((t) => t.id === 'chess').coins = 0;
    state.tasks.find((t) => t.id === 'piano').coins = 14;
    ls.setItem(STORAGE_KEY, JSON.stringify(state));
    const r = store.load(at(TUE, '09:00'));
    const coins = (id) => r.state.tasks.find((t) => t.id === id).coins;
    assert.deepEqual([coins('maths'), coins('chess'), coins('piano')], [10, 10, 15]);
    assert.ok(r.state.tasks.every((t) => t.coins >= 10 && t.coins % 5 === 0));
    assert.equal(r.notes.length, 3);
    assert.match(r.notes[0], /Maths homework.*from 5 to 10/);
    assert.equal(r.error, null);
    assert.equal(r.fresh, false);
    // And what he is then paid is the raised amount.
    ok(rules.tick(r.state, at(WED, '07:00')));
    const done = ok(rules.completeTask(r.state, { taskId: 'chess', now: at(WED, '10:00') }));
    assert.equal(done.events[0].amount, 10);
  });
});

test('store: text that is not a document starts fresh, keeps a copy, and says so', () => {
  for (const junk of ['{"schema":1,"meta":', 'hello', '[1,2,3]', '42', 'null']) {
    withStorage(new MemoryStorage(), (ls) => {
      ls.setItem(STORAGE_KEY, junk);
      const r = store.load(at(MON, '08:00'));
      assert.equal(r.error, 'corrupt');
      assert.equal(r.fresh, true);
      assert.equal(r.state.meta.setupDone, false);
      assert.equal(r.notes.length, 1);
      assert.match(r.message, /could not be read/);
      assert.equal(ls.getItem(`${STORAGE_KEY}:broken`), junk, 'the unreadable text is kept, not thrown away');
      assert.equal(ls.getItem(STORAGE_KEY), junk, 'loading does not overwrite');
    });
  }
});

test('store: when storage is unavailable the app still gets a state and a plain error', () => {
  // No localStorage at all (some private modes).
  const restore = useStorage(undefined);
  try {
    const r = store.load(at(MON, '08:00'));
    assert.equal(r.error, 'unavailable');
    assert.equal(r.fresh, true);
    assert.ok(r.state && r.state.tasks.length === 17);
    assert.match(r.message, /will not let the app save/);
    const s = store.save(r.state);
    assert.deepEqual([s.ok, s.error], [false, 'unavailable']);
    assert.equal(store.storageWorks(), false);
  } finally {
    restore();
  }
  // Storage that throws on every call.
  const broken = new MemoryStorage();
  broken.broken = true;
  withStorage(broken, () => {
    const r = store.load(at(MON, '08:00'));
    assert.equal(r.error, 'unavailable');
    assert.ok(r.state);
    assert.equal(store.save(r.state).ok, false);
    assert.equal(store.storageWorks(), false);
  });
  withStorage(new MemoryStorage(), () => assert.equal(store.storageWorks(), true));
});

test('store: a full device makes save fail without losing what is in memory', () => {
  withStorage(new MemoryStorage(200), (ls) => {
    const state = played();
    const before = JSON.stringify(state);
    const r = store.save(state);
    assert.deepEqual([r.ok, r.error], [false, 'full']);
    assert.match(r.message, /Export a backup/);
    assert.equal(JSON.stringify(state), before, 'a failed save changes nothing');
    assert.equal(ls.map.size, 0);
    // The state is still there to be exported.
    const file = backup.exportData(state, at(TUE, '09:00'));
    assert.ok(file.text.length > 200);
  });
});

test('store: another tab saving is noticed through the storage event', () => {
  const listeners = [];
  const fakeWindow = {
    addEventListener: (type, fn) => listeners.push([type, fn]),
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex((l) => l[0] === type && l[1] === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true });
  try {
    let calls = 0;
    const stop = store.onExternalChange(() => { calls += 1; });
    assert.equal(listeners.length, 1);
    assert.equal(listeners[0][0], 'storage');
    listeners[0][1]({ key: 'something-else' });
    assert.equal(calls, 0, 'other keys are ignored');
    listeners[0][1]({ key: STORAGE_KEY });
    listeners[0][1]({ key: null }); // storage cleared
    assert.equal(calls, 2);
    stop();
    assert.equal(listeners.length, 0);
  } finally {
    if (had) Object.defineProperty(globalThis, 'window', had);
    else delete globalThis.window;
  }
  // Outside a browser it is simply a no-op.
  assert.equal(typeof store.onExternalChange(() => {}), 'function');
});

test('store: the second tab reads the newer data instead of overwriting it', () => {
  withStorage(new MemoryStorage(), () => {
    const tabA = played();
    store.save(tabA);
    const tabB = store.load(at(TUE, '09:00')).state;
    ok(rules.completeTask(tabA, { taskId: 'play', now: at(TUE, '09:10') }));
    store.save(tabA);
    // Tab B becomes visible: it loads again before doing anything.
    const fresh = store.load(at(TUE, '09:11')).state;
    assert.notEqual(JSON.stringify(fresh), JSON.stringify(tabB));
    assert.equal(rules.wallet(fresh).balance, rules.wallet(tabA).balance);
    assert.equal(fresh.days[TUE].ticks.play.length, 1);
  });
});

test('store: asking the browser to keep the data never throws', async () => {
  const r = await store.askToPersist();
  assert.equal(typeof r.ok, 'boolean');
  assert.equal(typeof r.persisted, 'boolean');
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { persisted: async () => false, persist: async () => true } }, configurable: true, writable: true });
  try {
    assert.deepEqual(await store.askToPersist(), { ok: true, persisted: true, error: null });
    globalThis.navigator.storage.persist = async () => { throw new Error('denied'); };
    assert.deepEqual(await store.askToPersist(), { ok: false, persisted: false, error: 'failed' });
  } finally {
    if (had) Object.defineProperty(globalThis, 'navigator', had);
    else delete globalThis.navigator;
  }
});

test('backup: export gives louis-task-backup-YYYY-MM-DD.json without the PIN and the timer', async () => {
  const state = played();
  ok(await pin.setPin(state, '4821', 'teapot'));
  ok(rules.startTimer(state, { taskId: 'violin', now: at(TUE, '08:30') }));
  const now = at(TUE, '09:00');
  const file = backup.exportData(state, now);
  assert.equal(file.filename, 'louis-task-backup-2027-01-05.json');
  const doc = JSON.parse(file.text);
  assert.equal('pin' in doc, false, 'the PIN is not in the backup');
  assert.equal('timer' in doc, false);
  assert.ok(!file.text.includes(state.pin.hash));
  assert.ok(!file.text.includes(state.pin.recoveryHash));
  assert.ok(!file.text.includes(state.pin.salt));
  assert.equal(doc.exportedAt, now.toISOString());
  assert.equal(doc.schema, 1);
  assert.equal(doc.ledger.length, state.ledger.length, 'the whole history travels in the file');
  assert.deepEqual(doc.days, clone(state.days));
  assert.equal(state.meta.lastExportAt, now.toISOString(), 'the export is remembered for the 14-day reminder');
  assert.ok(state.pin && state.timer, 'the device keeps its own PIN and timer');
});

test('backup: a round trip brings everything back except the PIN', async () => {
  const state = played();
  ok(await pin.setPin(state, '4821', 'teapot'));
  const now = at(TUE, '09:00');
  const file = backup.exportData(state, now);
  const r = backup.readImport(file.text, at(WED, '10:00'));
  assert.equal(r.ok, true);
  assert.equal(r.error, null);
  assert.deepEqual(r.notes, []);
  assert.equal(r.state.pin, null);
  assert.equal(r.state.timer, null);
  const expected = clone(state);
  expected.pin = null;
  expected.timer = null;
  assert.deepEqual(clone(r.state), expected);
  assert.deepEqual(rules.wallet(r.state), rules.wallet(state));
  assert.equal(r.summary.exportedAt, now.toISOString());
  assert.equal(r.summary.days, 2);
  assert.equal(r.summary.earned, rules.wallet(state).lifetime);
  assert.equal(r.summary.balance, rules.wallet(state).balance);
  assert.equal(r.summary.tasksOn, 10);
  assert.equal(r.summary.holdsText, `This backup holds 2 days and ${r.summary.earned} coins earned.`);
  assert.equal(backup.summarise(state).replaceText, `This will replace what is on this device: 2 days, ${r.summary.earned} coins earned.`);
  checkInvariants(r.state, at(WED, '10:00'), []);
  // Exporting the imported state gives the same file again (apart from the export time).
  const second = JSON.parse(backup.exportData(r.state, now).text);
  assert.deepEqual(second, JSON.parse(file.text));
});

test('backup: the 10-coin floor on import: anything under 10 is raised and reported to the grown-up', () => {
  const state = played();
  const doc = JSON.parse(backup.exportData(state, at(TUE, '09:00')).text);
  doc.tasks.find((t) => t.id === 'maths').coins = 1;
  doc.tasks.find((t) => t.id === 'violin').coins = 9;
  doc.tasks.find((t) => t.id === 'piano').timer.miniCoins = 5;
  doc.shop.rewards.find((x) => x.id === 'r-story').price = 2;
  doc.tasks.push({ id: 'c0999', name: 'Feed the cat', icon: '🐈', kind: 'must', block: 'morning', coins: 5, repeat: { type: 'daily' }, mode: 'trust', active: true, stage: 'earning', custom: true });
  const r = backup.readImport(JSON.stringify(doc), at(WED, '10:00'));
  assert.equal(r.ok, true);
  assert.ok(r.state.tasks.every((t) => t.coins >= 10 && t.coins % 5 === 0));
  assert.equal(r.state.tasks.find((t) => t.id === 'c0999').coins, 10, 'custom tasks are kept and raised too');
  assert.equal(r.state.tasks.find((t) => t.id === 'piano').timer.miniCoins, 10);
  assert.equal(r.state.shop.rewards.find((x) => x.id === 'r-story').price, 10);
  const text = r.notes.join('\n');
  assert.equal(r.notes.filter((n) => /coins changed|price changed|mini session changed/.test(n)).length, 5, 'each raise is reported');
  assert.match(text, /Task "Maths homework": coins changed from 1 to 10/);
  assert.match(text, /Task "Play violin": coins changed from 9 to 10/);
  assert.match(text, /Task "Feed the cat": coins changed from 5 to 10/);
  assert.match(text, /mini session changed from 5 to 10/);
  assert.match(text, /Reward "Choose tonight's story": price changed from 2 to 10/);
});

test('backup: files that are not a Louis Task backup, or come from a newer version, are refused in plain words', () => {
  const good = JSON.parse(backup.exportData(played(), at(TUE, '09:00')).text);
  const cases = [
    ['', 'empty'],
    ['   ', 'empty'],
    [undefined, 'empty'],
    ['not json at all', 'not-json'],
    ['{"schema":1,', 'not-json'],
    ['[]', 'not-a-backup'],
    ['"text"', 'not-a-backup'],
    ['{"hello":"world"}', 'not-a-backup'],
    [JSON.stringify({ schema: 1 }), 'not-a-backup'],
    [JSON.stringify({ ...good, schema: 'one' }), 'not-a-backup'],
    [JSON.stringify({ ...good, schema: 0 }), 'not-a-backup'],
    [JSON.stringify({ ...good, tasks: 'none' }), 'not-a-backup'],
    [JSON.stringify({ ...good, ledger: undefined }), 'not-a-backup'],
    [JSON.stringify({ ...good, schema: 2 }), 'newer-version'],
    [JSON.stringify({ ...good, schema: 99 }), 'newer-version'],
  ];
  for (const [text, code] of cases) {
    const r = backup.readImport(text, at(WED, '10:00'));
    assert.equal(r.ok, false, String(text).slice(0, 30));
    assert.equal(r.error, code, String(text).slice(0, 30));
    assert.equal(r.state, null);
    assert.ok(r.message.length > 10);
  }
  assert.match(backup.readImport(JSON.stringify({ ...good, schema: 2 })).message, /newer version/);
});

test('backup: a backup that carries a PIN or a timer has them ignored', async () => {
  const state = played();
  const doc = JSON.parse(backup.exportData(state, at(TUE, '09:00')).text);
  doc.pin = { salt: 'AAAA', hash: 'BBBB', recoverySalt: 'CCCC', recoveryHash: 'DDDD', failCount: 0, lockedUntil: null };
  doc.timer = { type: 'brush', taskId: 'brush-am', startedAt: at(TUE, '08:00').toISOString() };
  const r = backup.readImport(JSON.stringify(doc), at(WED, '10:00'));
  assert.equal(r.ok, true);
  assert.equal(r.state.pin, null);
  assert.equal(r.state.timer, null);
});

test('backup: import replaces (never merges), keeps the device PIN, and can be undone once for 7 days', async () => {
  await withStorage(new MemoryStorage(), async (ls) => {
    // The old device: two days of play. The file is its backup.
    const old = played();
    const file = backup.exportData(old, at(TUE, '09:00'));

    // This device: a different history and its own PIN.
    const live = setup({ gentle: true });
    ok(await pin.setPin(live, '1379', 'lantern'));
    ok(rules.completeTask(live, { taskId: 'chess', now: at(MON, '10:00') }));
    ok(rules.completeTask(live, { taskId: 'play', now: at(MON, '10:05') }));
    ok(rules.startTimer(live, { taskId: 'brush-am', now: at(MON, '10:06') }));
    store.save(live);
    const before = clone(live);
    const now = at(WED, '10:00');

    assert.equal(backup.previousAvailable(now), null);
    const read = backup.readImport(file.text, now);
    assert.equal(read.ok, true);
    assert.equal(JSON.stringify(live), JSON.stringify(before), 'reading a file changes nothing');

    const done = backup.applyImport(live, read.state, now);
    assert.deepEqual(done, { ok: true, events: [], kept: true });
    // Replaced, not merged: this device now holds the old device's history and none of its own.
    assert.deepEqual(rules.wallet(live), rules.wallet(old));
    assert.equal(live.ledger.length, old.ledger.length);
    assert.equal(live.days[MON].ticks.play, undefined);
    assert.equal(live.tasks.filter((t) => t.active).length, 10);
    assert.equal(live.settings.childName, 'Sam');
    assert.deepEqual(live.pin, before.pin, 'this device keeps its own PIN');
    assert.equal((await pin.checkPin(live, '1379', now)).ok, true);
    assert.equal(live.timer, null);
    store.save(live);
    checkInvariants(live, now, []);

    // The replaced data is kept for one undo.
    const kept = backup.previousAvailable(now);
    assert.ok(kept, 'truthy while the undo is available');
    assert.equal(kept.keptAt, now.toISOString());
    assert.equal(kept.expiresAt, at(addDays(WED, 7), '10:00').toISOString());
    assert.equal(kept.days, 1);
    assert.equal(kept.earned, 20);
    assert.match(kept.text, /kept until 13 Jan/);
    assert.ok(backup.previousAvailable(at(addDays(WED, 7), '09:59')), 'still there on the seventh day');

    const undone = backup.restorePrevious(live);
    assert.equal(undone.ok, true);
    assert.equal(undone.state, live, 'the live state is replaced in place');
    assert.deepEqual(clone(live), before, 'exactly what was there before the import, timer and PIN included');
    assert.equal(backup.previousAvailable(now), null, 'one step only');
    assert.deepEqual([backup.restorePrevious(live).ok, backup.restorePrevious(live).error], [false, 'nothing-kept']);
    assert.ok(ls.getItem(STORAGE_KEY));
  });
});

test('backup: the kept copy is removed after 7 days', () => {
  withStorage(new MemoryStorage(), (ls) => {
    const live = played();
    assert.equal(backup.keepPrevious(live, at(WED, '10:00')).ok, true);
    assert.ok(ls.getItem(`${STORAGE_KEY}:previous`));
    assert.equal(backup.previousAvailable(at(addDays(WED, 7), '10:01')), null);
    assert.equal(ls.getItem(`${STORAGE_KEY}:previous`), null, 'it is cleared away');
    // A damaged copy is no copy.
    ls.setItem(`${STORAGE_KEY}:previous`, '{"keptAt":');
    assert.equal(backup.previousAvailable(at(WED, '10:00')), null);
    assert.equal(backup.restorePrevious().ok, false);
    // Without a live state to replace, restorePrevious hands the state back.
    assert.equal(backup.keepPrevious(live, at(WED, '10:00')).ok, true);
    const r = backup.restorePrevious();
    assert.equal(r.ok, true);
    assert.deepEqual(clone(r.state), clone(live));
  });
});

test('backup: with no room for the undo copy the import still works and says so', () => {
  withStorage(new MemoryStorage(50), () => {
    const live = setup();
    const read = backup.readImport(backup.exportData(played(), at(TUE, '09:00')).text, at(WED, '10:00'));
    const r = backup.applyImport(live, read.state, at(WED, '10:00'));
    assert.deepEqual([r.ok, r.kept], [true, false]);
    assert.equal(live.ledger.length, read.state.ledger.length);
    assert.equal(backup.previousAvailable(at(WED, '10:00')), null);
  });
});

test('backup: an old backup on a newer day does not confuse the clock rule', () => {
  const old = played();
  const file = backup.exportData(old, at(TUE, '09:00'));
  const live = setup({ day: addDays(MON, 30) });
  const now = at(addDays(MON, 40), '10:00');
  ok(rules.tick(live, now));
  const restore = useStorage(new MemoryStorage());
  try {
    backup.applyImport(live, backup.readImport(file.text, now).state, now);
  } finally {
    restore();
  }
  assert.equal(live.meta.lastSeenDay, TUE);
  const r = ok(rules.tick(live, now));
  assert.equal(r.newDay, true);
  assert.equal(live.meta.clockOdd, false);
  assert.equal(rules.today(live, now), addDays(MON, 40));
  assert.equal(rules.wallet(live).pending, 0, 'homework that was waiting in the backup has landed');
});

test('store: "Start fresh" replaces everything in place and setup runs again', () => {
  withStorage(new MemoryStorage(), (ls) => {
    const state = played();
    store.save(state);
    const same = state;
    ok(rules.startFresh(state, { now: at(WED, '10:00') }));
    assert.equal(state, same);
    assert.equal(state.meta.setupDone, false);
    assert.equal(state.ledger.length, 0);
    assert.deepEqual(state.days, {});
    assert.equal(state.pin, null);
    assert.equal(state.meta.lastSeenDay, WED);
    store.save(state);
    assert.equal(store.load(at(WED, '10:01')).state.meta.setupDone, false);
    assert.deepEqual(store.clearStored(), { ok: true, error: null });
    assert.equal(ls.getItem(STORAGE_KEY), null);
    assert.equal(store.load(at(WED, '10:02')).fresh, true);
  });
});
