import test from 'node:test';
import assert from 'node:assert/strict';

import * as pin from '../js/pin.js';
import * as rules from '../js/rules.js';
import { createState } from '../js/defaults.js';
import { MON, at, plus, setup } from './kit.test.mjs';

const now = at(MON, '20:00');

test('pin: a 4-digit PIN is stored only as salted hashes', async () => {
  const state = createState(now);
  assert.equal(pin.hasPin(state), false);
  const r = await pin.setPin(state, '4821', 'teapot');
  assert.deepEqual(r, { ok: true, events: [], error: null });
  assert.equal(pin.hasPin(state), true);
  assert.deepEqual(Object.keys(state.pin).sort(), ['failCount', 'hash', 'lockedUntil', 'recoveryHash', 'recoverySalt', 'salt']);
  assert.equal(state.pin.failCount, 0);
  assert.equal(state.pin.lockedUntil, null);
  const text = JSON.stringify(state.pin);
  assert.ok(!text.includes('4821'), 'the PIN itself is nowhere in the data');
  assert.ok(!text.includes('teapot'));
  for (const k of ['salt', 'hash', 'recoverySalt', 'recoveryHash']) {
    assert.equal(typeof state.pin[k], 'string');
    assert.match(state.pin[k], /^[A-Za-z0-9+/]+=*$/, 'base64');
  }
  assert.equal(Buffer.from(state.pin.salt, 'base64').length, 16);
  assert.equal(Buffer.from(state.pin.hash, 'base64').length, 32, 'a SHA-256 sized hash');
  assert.notEqual(state.pin.salt, state.pin.recoverySalt);
  // The same PIN on another device gives a different salt and hash.
  const other = createState(now);
  await pin.setPin(other, '4821', 'teapot');
  assert.notEqual(other.pin.salt, state.pin.salt);
  assert.notEqual(other.pin.hash, state.pin.hash);
  // It is plain data and survives being saved.
  const back = JSON.parse(JSON.stringify(state));
  assert.equal((await pin.checkPin(back, '4821', now)).ok, true);
  assert.deepEqual(rules.sanitize(back, now).notes, []);
});

test('pin: the hash is PBKDF2-SHA-256 with 100,000 rounds', async () => {
  const state = createState(now);
  await pin.setPin(state, '0007', 'teapot');
  const { pbkdf2Sync } = await import('node:crypto');
  const expected = pbkdf2Sync('0007', Buffer.from(state.pin.salt, 'base64'), 100000, 32, 'sha256').toString('base64');
  assert.equal(state.pin.hash, expected);
  const word = pbkdf2Sync('teapot', Buffer.from(state.pin.recoverySalt, 'base64'), 100000, 32, 'sha256').toString('base64');
  assert.equal(state.pin.recoveryHash, word);
});

test('pin: only 4 digits will do, and the first PIN needs a recovery word', async () => {
  const state = createState(now);
  for (const badPin of ['', '123', '12345', 'abcd', '12 4', null, undefined, 12.5]) {
    const r = await pin.setPin(state, badPin, 'teapot');
    assert.deepEqual([r.ok, r.error], [false, 'bad-pin'], String(badPin));
    assert.equal(r.message, 'The PIN is 4 digits.');
  }
  assert.equal(state.pin, null);
  for (const word of [undefined, '', '  ', 'ab']) {
    const r = await pin.setPin(state, '1234', word);
    assert.deepEqual([r.ok, r.error], [false, 'need-word'], String(word));
  }
  assert.equal(state.pin, null);
  assert.equal((await pin.setPin(state, 1234, 'teapot')).ok, true, 'digits given as a number are fine');
  assert.equal((await pin.checkPin(state, '1234', now)).ok, true);
});

test('pin: the right PIN opens, a wrong one does not, and a good try clears the count', async () => {
  const state = setup();
  assert.deepEqual(await pin.checkPin(state, '1234', now), { ok: false, error: 'no-pin', lockedUntil: null, message: 'No PIN has been set yet.' });
  await pin.setPin(state, '4821', 'teapot');
  assert.deepEqual(await pin.checkPin(state, '4821', now), { ok: true, events: [], error: null, lockedUntil: null });
  const wrong = await pin.checkPin(state, '0000', now);
  assert.deepEqual([wrong.ok, wrong.error, wrong.triesLeft, wrong.lockedUntil], [false, 'wrong', 4, null]);
  assert.equal(wrong.message, 'That is not right. 4 tries left.');
  assert.equal(state.pin.failCount, 1);
  for (const guess of ['482', '48210', '', 'abcd', null]) {
    assert.equal((await pin.checkPin(state, guess, now)).ok, false);
  }
  // Those were five wrong tries in all: see the next test. Start again with a clean count here.
  state.pin.failCount = 2;
  state.pin.lockedUntil = null;
  assert.equal((await pin.checkPin(state, '4821', now)).ok, true);
  assert.equal(state.pin.failCount, 0);
  assert.deepEqual(pin.lockState(state, now), { locked: false, lockedUntil: null, secondsLeft: 0, triesLeft: 5 });
});

test('pin: five wrong tries pause entry for 60 seconds', async () => {
  const state = setup();
  await pin.setPin(state, '4821', 'teapot');
  const tries = [];
  for (let i = 0; i < 4; i += 1) tries.push(await pin.checkPin(state, '1111', plus(now, i)));
  assert.deepEqual(tries.map((t) => t.error), ['wrong', 'wrong', 'wrong', 'wrong']);
  assert.deepEqual(tries.map((t) => t.triesLeft), [4, 3, 2, 1]);
  assert.equal(tries[3].message, 'That is not right. 1 try left.');
  assert.equal(pin.lockState(state, plus(now, 4)).locked, false);

  const fifthAt = plus(now, 5);
  const fifth = await pin.checkPin(state, '1111', fifthAt);
  assert.deepEqual([fifth.ok, fifth.error, fifth.triesLeft], [false, 'locked', 0]);
  assert.equal(fifth.lockedUntil, plus(fifthAt, 60).toISOString());
  assert.equal(state.pin.lockedUntil, fifth.lockedUntil);
  assert.match(fifth.message, /Wait one minute/);

  // While it is paused even the right PIN is refused, and trying does not make the pause longer.
  const during = await pin.checkPin(state, '4821', plus(fifthAt, 30));
  assert.deepEqual([during.ok, during.error, during.lockedUntil], [false, 'locked', fifth.lockedUntil]);
  assert.equal(during.message, 'Wait 30 seconds, then try again.');
  assert.deepEqual(pin.lockState(state, plus(fifthAt, 30)), { locked: true, lockedUntil: fifth.lockedUntil, secondsLeft: 30, triesLeft: 5 });
  await pin.checkPin(state, '0000', plus(fifthAt, 59));
  assert.equal(state.pin.lockedUntil, fifth.lockedUntil);

  // After 60 seconds the right PIN works again.
  assert.equal(pin.lockState(state, plus(fifthAt, 60)).locked, false);
  const after = await pin.checkPin(state, '4821', plus(fifthAt, 60));
  assert.deepEqual(after, { ok: true, events: [], error: null, lockedUntil: null });
  assert.equal(state.pin.lockedUntil, null);

  // And five more wrong tries pause it again.
  let last;
  for (let i = 0; i < 5; i += 1) last = await pin.checkPin(state, '2222', plus(fifthAt, 100 + i));
  assert.equal(last.error, 'locked');
  // The pause is part of the saved data, so closing the app does not skip it.
  const back = JSON.parse(JSON.stringify(state));
  assert.equal((await pin.checkPin(back, '4821', plus(fifthAt, 110))).error, 'locked');
});

test('pin: the recovery word resets a forgotten PIN', async () => {
  const state = setup();
  await pin.setPin(state, '4821', '  Tea Pot ');
  const wrong = await pin.resetWithWord(state, 'kettle', '9090', now);
  assert.deepEqual([wrong.ok, wrong.error, wrong.triesLeft], [false, 'wrong', 4]);
  assert.equal((await pin.checkPin(state, '9090', now)).ok, false, 'a wrong word changes nothing');
  assert.equal((await pin.checkPin(state, '4821', now)).ok, true);

  const badNew = await pin.resetWithWord(state, 'tea pot', '90', now);
  assert.deepEqual([badNew.ok, badNew.error], [false, 'bad-pin']);

  // Capitals and extra spaces in the word do not matter.
  const r = await pin.resetWithWord(state, 'TEA   pot', '9090', now);
  assert.deepEqual(r, { ok: true, events: [], error: null, lockedUntil: null });
  assert.equal((await pin.checkPin(state, '9090', now)).ok, true);
  assert.equal((await pin.checkPin(state, '4821', now)).ok, false, 'the old PIN is gone');
  // The word still works afterwards.
  assert.equal((await pin.resetWithWord(state, 'tea pot', '5555', now)).ok, true);
  assert.equal((await pin.checkPin(state, '5555', now)).ok, true);
});

test('pin: the recovery word is guarded by the same pause, and it lifts a pause when it is right', async () => {
  const state = setup();
  await pin.setPin(state, '4821', 'teapot');
  let last;
  for (let i = 0; i < 5; i += 1) last = await pin.resetWithWord(state, `guess${i}`, '9090', plus(now, i));
  assert.equal(last.error, 'locked');
  const during = await pin.resetWithWord(state, 'teapot', '9090', plus(now, 20));
  assert.deepEqual([during.ok, during.error], [false, 'locked']);
  const after = await pin.resetWithWord(state, 'teapot', '9090', plus(now, 70));
  assert.equal(after.ok, true);
  assert.equal(state.pin.failCount, 0);
  assert.equal(state.pin.lockedUntil, null);

  const none = createState(now);
  const r = await pin.resetWithWord(none, 'teapot', '9090', now);
  assert.deepEqual([r.ok, r.error], [false, 'no-word']);
});

test('pin: changing the PIN later keeps the recovery word unless a new one is given', async () => {
  const state = setup();
  await pin.setPin(state, '4821', 'teapot');
  const word = [state.pin.recoverySalt, state.pin.recoveryHash];
  assert.equal((await pin.setPin(state, '7777')).ok, true);
  assert.deepEqual([state.pin.recoverySalt, state.pin.recoveryHash], word);
  assert.equal((await pin.checkPin(state, '7777', now)).ok, true);
  assert.equal((await pin.checkPin(state, '4821', now)).ok, false);
  assert.equal((await pin.resetWithWord(state, 'teapot', '1212', now)).ok, true);
  assert.equal((await pin.setPin(state, '3434', 'lantern')).ok, true);
  assert.equal((await pin.resetWithWord(state, 'teapot', '5656', now)).ok, false);
  assert.equal((await pin.resetWithWord(state, 'lantern', '5656', now)).ok, true);
});

test('pin: without crypto.subtle the functions answer plainly instead of throwing', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const state = setup();
  await pin.setPin(state, '4821', 'teapot');
  Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true, writable: true });
  try {
    const fresh = setup();
    assert.deepEqual([(await pin.setPin(fresh, '1234', 'teapot')).ok, (await pin.setPin(fresh, '1234', 'teapot')).error], [false, 'no-crypto']);
    assert.equal(fresh.pin, null);
    assert.equal((await pin.checkPin(state, '4821', now)).error, 'no-crypto');
    assert.equal((await pin.resetWithWord(state, 'teapot', '1234', now)).error, 'no-crypto');
    assert.equal(state.pin.failCount, 0, 'a browser problem is not a wrong try');
  } finally {
    if (had) Object.defineProperty(globalThis, 'crypto', had);
    else delete globalThis.crypto;
  }
  assert.equal((await pin.checkPin(state, '4821', now)).ok, true);
});

test('pin: a pause that began while the device date was wrong does not last until that date', async () => {
  const state = createState(at(MON, '08:00'));
  assert.equal((await pin.setPin(state, '4821', 'teapot')).ok, true);
  const ahead = at('2027-02-01', '16:00');
  for (let i = 0; i < 5; i += 1) await pin.checkPin(state, '1111', plus(ahead, i));
  assert.equal(pin.lockState(state, plus(ahead, 10)).locked, true, 'the usual minute');
  assert.equal(pin.lockState(state, at(MON, '16:00')).locked, false, 'the date has been put right');
  assert.equal((await pin.checkPin(state, '4821', at(MON, '16:00'))).ok, true);
});
