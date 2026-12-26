// The shared copy: a pretend GitHub, several devices, lost connections and answers that arrive late.

import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import { createState } from '../js/defaults.js';
import { previousAvailable } from '../js/backup.js';
import { createSync, storeOf, keyPage, writeFile, readFile } from '../js/sync.js';
import { sharedOf, stable, FORMAT } from '../js/merge.js';
import { MON, TUE, at, plus, ok, setup, doTask, checkInvariants, rng, MemoryStorage, useStorage } from './kit.test.mjs';

const KEY = `github_pat_${'a'.repeat(40)}`;

/** A pretend GitHub: one private repository, reached with one key. */
class Hub {
  constructor() {
    this.files = new Map([['README.md', { sha: 's0', text: 'x' }]]);
    this.n = 0;
    this.private = true;
    this.offline = false;
    this.key = KEY;
    this.canWrite = true;
    this.saves = 0;
    this.seen = [];
    this.before = null;           // called once, just before a save is taken in
  }

  answer(status, body, headers = {}) {
    return {
      ok: status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] || null },
      json: async () => JSON.parse(typeof body === 'string' ? body : JSON.stringify(body)), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  }

  fetch = async (url, o = {}) => {
    await null;
    this.seen.push(`${o.method || 'GET'} ${url.replace(/\?.*/, '')}`);
    if (this.offline) throw new TypeError('Failed to fetch');
    if (o.headers.Authorization !== `Bearer ${this.key}`) return this.answer(401, {});
    const path = new URL(url).pathname.replace('/repos/example/louis-task-data', '');
    if (path === '') return this.answer(200, { private: this.private });
    if (path === '/contents') return this.answer(200, [...this.files].map(([name, f]) => ({ name, sha: f.sha })));
    const name = path.replace('/contents/', '');
    const file = this.files.get(name);
    if (o.method === 'PUT') {
      if (!this.canWrite) return this.answer(403, {});
      if (this.before) {
        const fn = this.before;
        this.before = null;
        await fn();
      }
      const body = JSON.parse(o.body);
      const have = this.files.get(name);
      if ((have ? have.sha : undefined) !== body.sha) return this.answer(have && !body.sha ? 422 : 409, {});
      this.n += 1;
      this.saves += 1;
      this.files.set(name, { sha: `s${this.n}`, text: Buffer.from(body.content, 'base64').toString('utf8') });
      return this.answer(200, { content: { sha: `s${this.n}` } });
    }
    return file ? this.answer(200, file.text) : this.answer(404, {});
  };

  doc() { return JSON.parse(this.files.get('progress.json').text).doc; }
}

/** A device: its own storage, state and clock. Its storage is put in place while it runs. */
class Device {
  constructor(hub, state, time) {
    this.storage = new MemoryStorage();
    this.state = state || createState(time);
    this.time = time;
    this.waits = [];
    this.saves = true;
    this.hub = hub;
    this.open();
  }

  open() {
    this.in(() => {
      this.sync = createSync({
        store: storeOf({ hostname: 'localhost', pathname: '/' }), now: () => this.time, state: () => this.state,
        fetch: async (url, o) => {
          const r = await this.hub.fetch(url, o);
          globalThis.localStorage = this.storage;           // another device may have run meanwhile
          return r;
        },
        write: (fn) => { fn(this.state); return this.saves; },
        shown: () => {},
        wait: (fn, ms) => {
          if (ms < 2000) { setTimeout(fn, 0); return () => {}; }
          const w = { fn };
          this.waits.push(w);
          return () => { this.waits = this.waits.filter((x) => x !== w); };
        },
      });
    });
  }

  in(fn) {
    globalThis.localStorage = this.storage;
    return fn();
  }

  async go(time) {
    if (time) this.time = time;
    this.waits = [];
    const worked = await this.in(() => this.sync.now());
    checkInvariants(this.state, this.time, null, { shared: true });
    return worked;
  }

  do(fn) {
    const result = this.in(() => fn(this.state));
    this.in(() => this.sync.changed());
    return result;
  }
}

async function withStorage(fn) {
  const back = useStorage(new MemoryStorage());
  try { await fn(); } finally { back(); }
}

const alike = (hub, ...devices) => { for (const d of devices) assert.equal(stable(sharedOf(d.state)), stable(hub.doc())); };

test('sync: whose repository, and the page for the key', () => {
  assert.deepEqual(storeOf({ hostname: 'Somebody.github.io', pathname: '/louis-task/index.html' }), { owner: 'somebody', repo: 'louis-task-data' });
  const url = new URL(keyPage({ owner: 'somebody', repo: 'x' }));
  assert.equal(url.origin, 'https://github.com');
  assert.equal(url.searchParams.get('contents'), 'write');
  assert.equal(url.searchParams.get('target_name'), 'somebody');
});

test('sync: the file reads back as it was, one line for each day and coin entry', () => {
  const state = setup();
  ok(doTask(state, 'brush-am', MON, '07:10'));
  ok(rules.saveSettings(state, { patch: { friendName: 'A},{"b' }, now: at(MON, '08:00') }));
  const doc = sharedOf(state);
  const text = writeFile(doc, 'abc');
  assert.equal(stable(readFile(text).doc), stable(doc));
  assert.equal(readFile(text).line, 'abc');
  assert.throws(() => readFile('{"app":"other"}'), /could not be read/);
  assert.throws(() => readFile(text.replace(JSON.stringify(FORMAT), JSON.stringify(FORMAT.map((n) => n + 1)))), /newer version/);
});

test('sync: a second device joins, and both carry on together', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  assert.deepEqual(await a.in(() => a.sync.check(KEY)), { ok: true, found: null, all: [] });
  assert.equal((await a.in(() => a.sync.connect(KEY))).ok, true);
  const b = new Device(hub, null, at(MON, '16:05'));
  const seen = await b.in(() => b.sync.check(` ${KEY} `));
  assert.equal(seen.found.earned, 10);
  assert.equal((await b.in(() => b.sync.connect(KEY, 'theirs'))).ok, true);
  assert.equal(b.state.meta.setupDone, true);
  assert.equal(b.state.settings.childName, 'Sam');
  assert.equal(rules.delivery(b.state).count, 0, 'nothing old is shown as news');
  a.do((s) => ok(doTask(s, 'maths', MON, '16:10')));
  b.do((s) => ok(rules.grownupBonus(s, { amount: 20, reason: 'started', now: at(MON, '16:11') })));
  assert.equal(a.waits.length, 1, 'a change is sent in a moment');
  await a.go(at(MON, '16:12'));
  await b.go(at(MON, '16:12'));
  await a.go(at(MON, '16:13'));
  alike(hub, a, b);
  assert.equal(rules.wallet(a.state).balance, 30);
  assert.equal(rules.delivery(a.state).count, 1, 'the surprise is shown where he plays');
  const saves = hub.saves;
  for (const d of [a, b, a, b]) await d.go(at(MON, '16:20'));
  assert.equal(hub.saves, saves, 'nothing new, nothing sent');
}));

test('sync: the key and the PIN never reach the shared copy', () => withStorage(async () => {
  const hub = new Hub();
  const state = setup();
  state.pin = { salt: 'c2FsdA==', hash: 'aGFzaA==', recoverySalt: null, recoveryHash: null, failCount: 0, lockedUntil: null };
  const a = new Device(hub, state, at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  const text = hub.files.get('progress.json').text;
  assert.ok(!text.includes('github_pat') && !text.includes('aGFzaA') && !text.includes('"pin"'));
  assert.ok(!JSON.stringify(a.state).includes('github_pat'), 'the key is not in the document that backups are made from');
}));

test('sync: a public repository, a wrong key and a key that cannot write are refused in plain words', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  const before = JSON.stringify(a.state);
  hub.private = false;
  assert.match((await a.in(() => a.sync.check(KEY))).message, /not private/);
  hub.private = true;
  assert.match((await a.in(() => a.sync.check('hello'))).message, /does not look like/);
  assert.match((await a.in(() => a.sync.check(`github_pat_${'b'.repeat(40)}`))).message, /run out or was removed/);
  hub.canWrite = false;
  assert.match((await a.in(() => a.sync.connect(KEY))).message, /Read and write/);
  assert.equal(a.sync.isOn(), false);
  assert.equal(JSON.stringify(a.state), before, 'nothing on the device changed');
}));

test('sync: two devices that save at the same moment', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  const b = new Device(hub, null, at(MON, '16:00'));
  await b.in(() => b.sync.connect(KEY, 'theirs'));
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  b.do((s) => ok(doTask(s, 'piano', MON, '16:30')));
  hub.before = () => b.go(at(MON, '17:00'));                      // b gets in first
  assert.equal(await a.go(at(MON, '17:00')), true);
  await b.go(at(MON, '17:01'));
  alike(hub, a, b);
  assert.equal(rules.wallet(b.state).balance, 25);
}));

test('sync: a tick made while a sync is on its way is kept and sent next', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  hub.before = async () => { a.do((s) => ok(doTask(s, 'piano', MON, '16:30'))); };
  await a.go(at(MON, '17:00'));
  assert.ok(a.state.days[MON].ticks.piano && a.state.days[MON].ticks['brush-am']);
  assert.equal(hub.doc().days[MON].ticks.piano, undefined);
  await a.go(at(MON, '17:01'));
  alike(hub, a);
  assert.equal(rules.wallet(a.state).balance, 25);
}));

test('sync: no connection, then a connection; and the app closed before the last step', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  hub.offline = true;
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  assert.equal(await a.go(at(MON, '17:00')), false);
  assert.equal(a.sync.status().status, 'waiting');
  assert.equal(a.waits.length, 1, 'it will try again by itself');
  hub.offline = false;
  const old = JSON.parse(JSON.stringify(a.state));
  assert.equal(await a.go(at(MON, '17:05')), true);
  alike(hub, a);
  // The device lost what it saved last (closed too soon, or full): it holds an older state than the notes about its sync.
  a.state = old;
  ok(doTask(a.state, 'piano', MON, '16:30'));
  await a.go(at(MON, '17:10'));
  alike(hub, a);
  assert.equal(rules.wallet(a.state).balance, 25);
}));

test('sync: the key runs out, and a new one carries on', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  hub.key = `github_pat_${'c'.repeat(40)}`;
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  assert.equal(await a.go(at(MON, '17:00')), false);
  assert.deepEqual([a.sync.status().status, a.sync.status().kind], ['trouble', 'key']);
  assert.equal((await a.in(() => a.sync.renew(hub.key))).ok, true);
  alike(hub, a);
}));

test('sync: a newer version elsewhere waits for this app to update, and sends nothing', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  const file = hub.files.get('progress.json');
  hub.files.set('progress.json', { sha: 'new', text: file.text.replace(JSON.stringify(FORMAT), JSON.stringify(FORMAT.map((n) => n + 1))) });
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  const saves = hub.saves;
  assert.equal(await a.go(at(MON, '17:00')), false);
  assert.equal(a.sync.status().kind, 'old');
  assert.equal(hub.saves, saves);
  assert.equal(rules.wallet(a.state).balance, 10);
}));

test('sync: "use this device\'s progress" moves the other devices over, and theirs can be brought back', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  ok(doTask(a.state, 'brush-am', MON, '07:10'));
  await a.in(() => a.sync.connect(KEY));
  const c = new Device(hub, setup(), at(MON, '16:00'));
  ok(doTask(c.state, 'piano', MON, '16:30'));
  await c.in(() => c.sync.connect(KEY, 'mine'));
  assert.equal(rules.wallet(c.state).balance, 15);
  await a.go(at(MON, '17:00'));
  assert.equal(rules.wallet(a.state).balance, 15);
  assert.ok(a.sync.status().replacedAt);
  assert.match(a.in(() => previousAvailable(at(MON, '17:01'))).text, /10 coins/);
  alike(hub, a, c);
}));

test('sync: a full device keeps his progress and carries on syncing', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  assert.equal(a.in(() => a.sync.makeRoom()), true);
  assert.equal(a.storage.map.has('louis-task:v1:sync-base'), false);
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  await a.go(at(MON, '17:00'));
  assert.equal(a.storage.map.has('louis-task:v1:sync-base'), false, 'it does not take the room again');
  a.open();                                                         // the app is opened again without that copy
  a.do((s) => ok(doTask(s, 'piano', MON, '16:30')));
  await a.go(at(MON, '17:10'));
  alike(hub, a);
  assert.equal(rules.wallet(a.state).balance, 25);
}));

test('sync: when nothing changed on either side, nothing is worked out or sent', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  await a.go(at(MON, '16:01'));
  hub.seen.length = 0;
  const rev = JSON.stringify(a.state);
  await a.go(at(MON, '16:02'));
  assert.equal(hub.seen.length, 1, 'one look');
  assert.equal(JSON.stringify(a.state), rev);
}));

test('sync: leaving keeps the progress here and there', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  a.in(() => a.sync.leave({ forgetKey: false }));
  assert.deepEqual([a.sync.isOn(), a.sync.hasKey(), a.state.meta.tag], [false, true, undefined]);
  a.in(() => a.sync.leave());
  assert.equal(a.sync.hasKey(), false);
  assert.equal(a.storage.map.size, 0, 'nothing about the sync is left on the device');
  assert.ok(hub.files.has('progress.json'));
  const seen = hub.seen.length;
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  await a.go(at(MON, '17:00'));
  assert.equal(hub.seen.length, seen, 'and nothing is sent');
}));

test('sync: random changes, lost connections and reopened apps end the same everywhere', () => withStorage(async () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const r = rng(seed);
    const hub = new Hub();
    const a = new Device(hub, setup(), at(MON, '07:00'));
    await a.in(() => a.sync.connect(KEY));
    const devices = [a];
    for (let i = 0; i < 2; i += 1) {
      const d = new Device(hub, null, at(MON, '07:00'));
      await d.in(() => d.sync.connect(KEY, 'theirs'));
      devices.push(d);
    }
    let now = at(MON, '07:10');
    for (let step = 0; step < 50; step += 1) {
      const d = r.pick(devices);
      d.time = now;
      d.do((s) => {
        const task = r.pick(s.tasks);
        if (r.chance(0.5)) rules.completeTask(s, { taskId: task.id, how: 'solo', now });
        else if (r.chance(0.5)) rules.grownupBonus(s, { amount: 30, reason: 'started', now });
        else shop.buy(s, { rewardId: r.pick(s.shop.rewards).id, now });
      });
      hub.offline = r.chance(0.2);
      if (r.chance(0.1)) d.open();
      if (r.chance(0.2)) {
        const other = r.pick(devices);
        hub.before = other === d ? null : () => other.go(now);
      }
      if (r.chance(0.5)) await d.go(now);
      hub.before = null;
      now = plus(now, 60 * (4 + r.int(10)));
    }
    hub.offline = false;
    for (let i = 0; i < 3; i += 1) for (const d of devices) await d.go(at(TUE, '09:00'));
    alike(hub, ...devices);
  }
}));

test('sync: something ticked in another window while a sync is on its way is kept', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  a.do((s) => ok(doTask(s, 'brush-am', MON, '07:10')));
  // The other window saves, and this one reads it: nobody here called changed().
  hub.before = async () => { a.state = JSON.parse(JSON.stringify(a.state)); ok(doTask(a.state, 'piano', MON, '16:30')); };
  await a.go(at(MON, '17:00'));
  assert.ok(a.state.days[MON].ticks.piano && a.state.days[MON].ticks['brush-am']);
  await a.go(at(MON, '17:01'));
  alike(hub, a);
}));

test('sync: switched off while a sync is on its way, as before an import, nothing more is sent', () => withStorage(async () => {
  const hub = new Hub();
  const a = new Device(hub, setup(), at(MON, '16:00'));
  await a.in(() => a.sync.connect(KEY));
  const was = hub.files.get('progress.json').text;
  const ask = hub.fetch;
  hub.fetch = async (url, o) => {
    hub.fetch = ask;
    const r = await ask(url, o);
    a.in(() => a.sync.leave({ forgetKey: false }));
    a.state = setup();                                       // the backup that was brought in
    ok(doTask(a.state, 'brush-am', MON, '07:10'));
    return r;
  };
  a.do((s) => ok(doTask(s, 'piano', MON, '16:30')));
  await a.go(at(MON, '17:00'));
  assert.equal(hub.files.get('progress.json').text, was);
  assert.equal(a.state.meta.synced, undefined);
  assert.equal(a.in(() => a.sync.isOn()), false);
}));
