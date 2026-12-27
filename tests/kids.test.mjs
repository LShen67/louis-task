// Several children on one device: whose document is whose, and that nothing one child has can reach another's.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as kids from '../js/kids.js';
import * as rules from '../js/rules.js';
import * as store from '../js/store.js';
import * as backup from '../js/backup.js';
import { STORAGE_KEY, createState } from '../js/defaults.js';
import { MON, at, ok, setup, checkInvariants, MemoryStorage, useStorage } from './kit.test.mjs';

const now = at(MON, '16:00');
const fine = (r) => {
  assert.equal(r.ok, true, r.message);
  return r;
};
const LIST = `${STORAGE_KEY}:kids`;

/** A device: its storage, and what the browser remembers for as long as the app stays open. */
function device(fn) {
  const ls = new MemoryStorage();
  const session = new MemoryStorage();
  const back = useStorage(ls);
  const had = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { value: session, configurable: true, writable: true });
  try {
    return fn({ ls, session, reopen: () => { session.map.clear(); return open(); }, reload: () => open() });
  } finally {
    back();
    store.useKey(STORAGE_KEY);
    if (had) Object.defineProperty(globalThis, 'sessionStorage', had);
    else delete globalThis.sessionStorage;
  }
}

/** What main.js does as the page opens. */
function open() {
  const { id, chosen } = kids.start(now);
  return { id, chosen, state: store.load(now).state };
}

const PIN = { salt: 'c2FsdA==', hash: 'aGFzaA==', recoverySalt: 'c2FsdA==', recoveryHash: 'aGFzaA==', failCount: 0, lockedUntil: null };

function family(d) {
  const sam = setup();
  sam.pin = { ...PIN };
  ok(rules.addCoins(sam, { amount: 300, now }));
  store.save(sam);
  const first = d.reload();
  const made = fine(kids.begin(first.state, now));
  kids.choose(made.id);
  const alex = d.reload();
  ok(rules.finishSetup(alex.state, { childName: 'Alex', gentle: true, now }));
  store.save(alex.state);
  kids.keep(made.id);
  return { sam: 'main', alex: made.id };
}

test('kids: with one child everything is where it always was', () => device((d) => {
  const sam = setup();
  store.save(sam);
  const text = d.ls.getItem(STORAGE_KEY);
  const page = d.reload();
  assert.deepEqual([page.id, page.chosen], ['main', false]);
  assert.equal(store.dataKey(), STORAGE_KEY);
  assert.equal(d.ls.getItem(STORAGE_KEY), text, 'opening the app moves nothing');
  assert.equal(d.ls.getItem(LIST), null, 'and writes no list');
  assert.equal(kids.ready(page.state, now).length, 1);
}));

test('kids: a second child has a document of their own, with the same PIN and family times', () => device((d) => {
  const sam = setup();
  sam.pin = { ...PIN };
  sam.settings.wake = '06:30';
  ok(rules.addCoins(sam, { amount: 300, now }));
  store.save(sam);
  const first = d.reload();
  const text = d.ls.getItem(STORAGE_KEY);
  const made = fine(kids.begin(first.state, now));
  assert.equal(kids.ready(first.state, now).length, 1, 'not on the list before the setup is finished');
  kids.choose(made.id);
  const page = d.reload();
  assert.equal(page.id, made.id);
  assert.equal(kids.isDraft(), true);
  assert.deepEqual([page.state.meta.setupDone, rules.wallet(page.state).balance, page.state.settings.wake, page.state.settings.friendName], [false, 0, '06:30', 'Sam']);
  assert.deepEqual(page.state.pin, PIN);
  assert.equal(d.ls.getItem(STORAGE_KEY), text, 'the first child\'s document is not touched');
}));

test('kids: what one child does never reaches the other, and neither do the copies kept for undo', () => device((d) => {
  const { alex } = family(d);
  const samText = d.ls.getItem(STORAGE_KEY);
  const page = d.reload();
  assert.equal(page.id, alex);
  ok(rules.addCoins(page.state, { amount: 50, now }));
  store.save(page.state);
  backup.keepPrevious(page.state, now);
  assert.equal(d.ls.getItem(STORAGE_KEY), samText);
  assert.equal(d.ls.getItem(`${STORAGE_KEY}:previous`), null);
  kids.choose('main');
  const back = d.reload();
  assert.equal(rules.wallet(back.state).balance, 300);
  assert.equal(backup.previousAvailable(now), null);
  checkInvariants(back.state, now);
  assert.deepEqual(kids.ready(back.state, now).map((k) => [k.name, k.here]), [['Sam', true], ['Alex', false]]);
}));

test('kids: the app opens on the last child, and knows whether somebody has said who is here', () => device((d) => {
  const { alex } = family(d);
  assert.deepEqual([d.reload().id, d.reload().chosen], [alex, true], 'the page loaded again: the same child');
  const fresh = d.reopen();
  assert.deepEqual([fresh.id, fresh.chosen], [alex, false], 'opened anew: the last child, but not yet asked');
  kids.choose('main');
  assert.deepEqual([d.reopen().id], ['main']);
  assert.equal(kids.asks(), true);
  kids.setAsk(false);
  assert.equal(kids.asks(), false);
}));

test('kids: a setup that was left unfinished does not stand in the others\' way', () => device((d) => {
  store.save(setup());
  const first = d.reload();
  const made = fine(kids.begin(first.state, now));
  kids.choose(made.id);
  assert.equal(d.reload().id, made.id, 'while the app stays open the setup goes on');
  assert.equal(d.reopen().id, 'main', 'opened anew, the finished child is there');
  const again = fine(kids.begin(d.reload().state, now));
  assert.equal(d.ls.getItem(kids.keyOf(made.id)), null, 'starting again clears the last try away');
  kids.dropDraft();
  assert.equal(d.ls.getItem(kids.keyOf(again.id)), null);
  assert.equal(kids.ready(null, now).length, 1);
}));

test('kids: one PIN for all, also its wrong tries; an empty one is never handed on', () => device((d) => {
  const { alex } = family(d);
  d.reload();
  kids.sharePin({ ...PIN, hash: 'bmV3', failCount: 3 });
  const sam = JSON.parse(d.ls.getItem(STORAGE_KEY));
  assert.deepEqual([sam.pin.hash, sam.pin.failCount], ['bmV3', 3]);
  assert.equal(sam.ledger.length, 1, 'only the PIN changed');
  kids.sharePin(null);
  assert.equal(JSON.parse(d.ls.getItem(STORAGE_KEY)).pin.hash, 'bmV3');
  assert.ok(kids.has(alex));
}));

test('kids: taking a child off removes everything of theirs, and only theirs', () => device((d) => {
  const { alex } = family(d);
  const page = d.reload();
  backup.keepPrevious(page.state, now);
  store.writeKey(`${kids.keyOf(alex)}:sync`, '{"key":"k","on":true}');
  const samText = d.ls.getItem(STORAGE_KEY);
  const gone = fine(kids.remove(alex));
  assert.equal(gone.next, 'main');
  assert.deepEqual([...d.ls.map.keys()].sort(), [STORAGE_KEY, LIST].sort());
  assert.equal(d.ls.getItem(STORAGE_KEY), samText);
  assert.equal(kids.remove('main').ok, false, 'the last one stays');
  assert.deepEqual(kids.unknown(['main', alex, 'newone']), ['newone'], 'and is not fetched again from the shared store');
  kids.forgive();
  assert.deepEqual(kids.unknown(['main', alex]), [alex]);
}));

test('kids: the first child can be taken off as well', () => device((d) => {
  const { alex } = family(d);
  kids.choose('main');
  d.reload();
  assert.equal(fine(kids.remove('main')).next, alex);
  assert.equal(d.ls.getItem(STORAGE_KEY), null);
  const page = d.reopen();
  assert.deepEqual([page.id, page.state.settings.childName], [alex, 'Alex']);
}));

test('kids: a document that cannot be read is kept, and a damaged list still finds the first child', () => device((d) => {
  const { alex } = family(d);
  d.ls.setItem(kids.keyOf(alex), '{"broken');
  assert.equal(d.reopen().id, 'main');
  assert.equal(kids.has(alex), true);
  assert.equal(d.ls.getItem(kids.keyOf(alex)), '{"broken');
  for (const junk of ['{', '[]', 'null', '{"list":7}', '{"list":[{"id":"../x"},{"id":"main","as":"NO"}],"open":"nobody","gone":"x"}']) {
    d.ls.setItem(LIST, junk);
    const page = d.reopen();
    assert.equal(page.id, 'main', junk);
    assert.equal(page.state.settings.childName, 'Sam');
    assert.equal(kids.asOf('main'), 'main');
  }
}));

test('kids: another child\'s document is not saved over when it has changed meanwhile', () => device((d) => {
  const { alex } = family(d);
  const page = d.reload();
  const doc = kids.open('main', now);
  assert.equal(doc.write((s) => ok(rules.addCoins(s, { amount: 10, now }))), true);
  assert.equal(rules.wallet(store.load(now, STORAGE_KEY).state).balance, 310);
  const other = kids.open('main', now);
  doc.write((s) => ok(rules.addCoins(s, { amount: 10, now })));
  assert.equal(other.write((s) => ok(rules.addCoins(s, { amount: 500, now }))), false);
  assert.equal(rules.wallet(store.load(now, STORAGE_KEY).state).balance, 320);
  assert.equal(page.id, alex);
}));

test('kids: no more than six', () => device((d) => {
  store.save(setup());
  const { state } = d.reload();
  for (let i = 0; i < 5; i += 1) kids.keep(kids.newId());
  assert.equal(kids.begin(state, now).ok, false);
  assert.deepEqual(kids.unknown(['another']), []);
}));

test('kids: what waits for a grown-up is counted for each', () => device((d) => {
  const { alex } = family(d);
  const page = d.reload();
  const doc = kids.open('main', now);
  doc.write((s) => ok(rules.completeTask(s, { taskId: 'maths', how: 'solo', now })));
  assert.deepEqual(kids.ready(page.state, now).map((k) => k.waiting), [1, 0]);
  assert.equal(kids.id(), alex);
}));

test('kids: one more child during a school holiday is on holiday from today', () => {
  const now = new Date('2027-01-04T10:00:00');
  const state = createState(now);
  state.settings.schoolHoliday = true;
  const { settings } = kids.blank(state, now);
  assert.deepEqual([settings.schoolHoliday, settings.holidaySince], [true, '2027-01-04']);
});
