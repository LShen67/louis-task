// Louis Task: sync between his devices, for a grown-up to switch on in Settings. Off until then.
// There is no server of our own: the shared copy is one file in a private GitHub repository that belongs to the family,
// and each device holds a key that reaches only that repository. A round is: see whether the shared copy has changed,
// put it together with what is here (merge.js), and send back whatever it was missing. Everything still works offline:
// what is done then is shared the next time there is a connection. The PIN never leaves the device.
// Each child has a file of their own there, so a device can hold all the family's children or only some of them.

import { toDate } from './time.js';
import { STORAGE_KEY, HISTORY_DAYS } from './defaults.js';
import { foldHistory } from './levels.js';
import { keepPrevious, leaveSync, summarise } from './backup.js';
import { readKey, writeKey, removeKey, allKeys } from './store.js';
import { mergeInto, adopt, sharedOf, stable, textOf, isNewer, FORMAT } from './merge.js';

const API = 'https://api.github.com';
/** The file of a child: the first one's is progress.json, the others have their shared name in it (kids.js). */
export const fileOf = (as) => (!as || as === 'main' ? 'progress.json' : `progress-${as}.json`);
/** -> the shared name of the child a file belongs to, or null. */
export function childOf(file) {
  const m = /^progress(?:-([a-z][a-z0-9]{3,11}))?\.json$/.exec(String(file));
  return m ? m[1] || 'main' : null;
}
const SOON_MS = 4000;             // after a change here, wait a moment for the next one
const GAP_MS = 12000;             // and never send more often than this
const LOOK_MS = 45000;            // how often an open app looks for changes made elsewhere
const RETRY_MS = 60000;

/** Whose repository: the account this copy of the app is published under (name.github.io/louis-task). */
export function storeOf(loc) {
  const host = String((loc && loc.hostname) || '').toLowerCase();
  const name = String((loc && loc.pathname) || '').split('/').filter(Boolean)[0] || 'louis-task';
  if (host.endsWith('.github.io')) return { owner: host.slice(0, -'.github.io'.length), repo: `${name}-data` };
  return { owner: 'example', repo: 'louis-task-data' };
}

/** GitHub's own page for making the key, with everything filled in that can be. */
export function keyPage(store) {
  return `${'https://github.com/settings/personal-access-tokens/new'}?${new URLSearchParams({
    name: 'Louis Task sync', description: 'Lets Louis Task share progress between our devices', target_name: store.owner,
    expires_in: '366', contents: 'write',
  })}`;
}

class Trouble extends Error {
  constructor(text, kind) {
    super(text);
    this.kind = kind;
  }
}

/** The file: plain text with one line for each day and each coin entry, so the store keeps small differences only. */
export function writeFile(doc, line) {
  const rows = (open, list, close) => (list.length ? `${open}\n${list.join(',\n')}\n${close}` : `${open}${close}`);
  const part = (k) => {
    if (k === 'ledger') return rows('[', doc.ledger.map(stable), ']');
    if (k === 'days') return rows('{', Object.keys(doc.days).sort().map((d) => `${JSON.stringify(d)}:${stable(doc.days[d])}`), '}');
    return stable(doc[k]);
  };
  const body = Object.keys(doc).filter((k) => doc[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${part(k)}`).join(',\n');
  return `{"app":"louis-task","format":${JSON.stringify(FORMAT)},"line":${JSON.stringify(line)},"doc":{\n${body}\n}}\n`;
}

/** -> { doc, line } or a Trouble. */
export function readFile(text) {
  let box = null;
  try { box = JSON.parse(text); } catch (err) { box = null; }
  const doc = box && box.app === 'louis-task' ? box.doc : null;
  if (!doc || !doc.meta || !doc.days || !Array.isArray(doc.ledger) || !Array.isArray(doc.tasks) || !doc.shop) {
    throw new Trouble('The shared copy could not be read. Nothing on this device was changed.', 'broken');
  }
  if (isNewer(box.format)) throw new Trouble('Another device has a newer version of the app. Close this one and open it again to carry on syncing.', 'old');
  return { doc, line: String(box.line || '') };
}

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(s);
}

function random(n) {
  const from = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b, i) => from[b % (i ? from.length : 24)]).join('');     // the first is always a letter
}

/** A short mark of a shared copy, to know it again. */
function markOf(doc) {
  let a = 7;
  let b = 11;
  for (const c of textOf(doc)) {
    a = Math.imul(a ^ c.codePointAt(0), 0x01000193);
    b = Math.imul(b + c.codePointAt(0), 0x5bd1e995) ^ (b >>> 13);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${textOf(doc).length}`;
}
const OPENS = ['opens', 'useful'];
const changedDays = (list, was) => Object.fromEntries(Object.entries(list || {}).filter(([day, n]) => n !== (was || {})[day]));

/**
 * host: {
 *   state()                 the live state document
 *   write(fn)               fn(state) changes the live state in place; it is then saved. -> true when it was saved
 *   kid()                   whose document it is: { key: where it is saved here, as: the child's name in the shared store }
 *   family(names)           the children that have a file in the shared store (called after a round that worked)
 *   shown(changed)          the state or the status changed: draw what needs drawing
 *   now(), store, fetch, wait(fn, ms) -> cancel()
 * }
 */
export function createSync(host) {
  const store = host.store;
  const kid = host.kid || (() => ({ key: STORAGE_KEY, as: 'main' }));
  const KEY = () => `${kid().key}:sync`;
  const BASE_KEY = () => `${kid().key}:sync-base`;
  const FILE = () => fileOf(kid().as);
  const load = () => {
    try {
      const kept = JSON.parse(readKey(KEY()));
      return kept && typeof kept === 'object' ? kept : {};
    } catch (err) {
      return {};
    }
  };
  let st = load();                                  // { key, on, line, sha, last, note }
  let status = 'idle';                              // idle | busy | waiting (it will try again) | trouble (a grown-up is needed)
  let words = '';
  let kind = '';
  let going = null;
  let timer = null;
  let lastTry = 0;
  let fromHere = 0;                                 // counts changes made here, so none slips by while a round is on its way
  let turn = 0;                                     // goes up when sync is stopped here: a round still on its way then ends
  let sent = -1;                                    // where that count stood when everything here had been shared
  let agreed = null;                                // { sha, doc }: the shared copy this device last agreed with
  let trying = false;                               // a key is being tried: no ordinary round meanwhile
  let present = null;                               // the children in the shared store when it was last looked at
  let tight = false;                                // the device is short of room: keep that copy in memory only

  const keep = () => writeKey(KEY(), JSON.stringify(st));
  const clock = () => toDate(host.now()).getTime();
  const isOn = () => !!(st.key && st.on);

  function base() {
    // Only the copy this very state last agreed with will do. Anything else could look like things were removed.
    if (!st.sha || host.state().meta.synced !== st.sha) return null;
    if (!agreed || agreed.sha !== st.sha) {
      try { agreed = JSON.parse(readKey(BASE_KEY())); } catch (err) { agreed = null; }
    }
    return agreed && agreed.sha === st.sha ? agreed.doc : null;
  }

  async function call(path, options) {
    const o = options || {};
    let r;
    try {
      r = await host.fetch(`${API}/repos/${store.owner}/${store.repo}${path}`, {
        cache: 'no-store', ...o, headers: { Authorization: `Bearer ${st.key}`, Accept: 'application/vnd.github+json', ...(o.headers || {}) },
      });
    } catch (err) {
      throw new Trouble('No connection just now. It will sync by itself later.', 'offline');
    }
    if (r.ok) return r;
    if (r.status === 401) throw new Trouble('The key has run out or was removed. Make a new one to carry on.', 'key');
    if (r.status === 409 || (r.status === 422 && o.method)) throw new Trouble('Another device was saving too. It will try again shortly.', 'again');
    if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) {
      throw new Trouble('GitHub asked the app to slow down. It will sync by itself later.', 'offline');
    }
    if (r.status === 403 || r.status === 404) {
      throw new Trouble(o.method
        ? 'The key can read the shared copy but not change it. Make one with Contents set to "Read and write".'
        : `The key cannot reach ${store.repo}. When you make it, choose "Only select repositories" and pick ${store.repo}.`, 'key');
    }
    throw new Trouble('GitHub is not answering properly. It will try again later.', 'offline');
  }

  /** The shared copy: { sha, doc, line }, sha null when there is none yet; doc null when it is the one we know. */
  async function look(known) {
    const file = (await listing()).find((f) => f.name === FILE());
    if (!file) return { sha: null, doc: null, line: '' };
    if (file.sha === known) return { sha: file.sha, doc: null, line: st.line };
    return { sha: file.sha, ...await fetchFile(file.name) };
  }

  async function listing() {
    const files = await (await call(`/contents?t=${clock()}`)).json();
    const ours = (Array.isArray(files) ? files : []).filter((f) => childOf(f.name));
    present = ours.map((f) => childOf(f.name)).sort((a, b) => (b === 'main') - (a === 'main') || (a < b ? -1 : 1));
    return ours;
  }

  async function fetchFile(name) {
    return readFile(await (await call(`/contents/${name}?t=${clock()}`, { headers: { Accept: 'application/vnd.github.raw+json' } })).text());
  }

  function tellFamily() {
    if (present && host.family) host.family(present);
  }

  async function send(doc, line, sha) {
    const r = await call(`/contents/${FILE()}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Sync', content: base64(writeFile(doc, line)), ...(sha ? { sha } : {}) }),
    });
    return (await r.json()).content.sha;
  }

  /** Saves what a round led to: a new state for this device (null when it stays as it is), and only then what was agreed. */
  function settle(next, doc, sha, line) {
    const saved = host.write((state) => {
      const tag = state.meta.tag;
      if (next) {
        for (const k of Object.keys(state)) delete state[k];
        Object.assign(state, next);
      }
      state.meta.tag = tag;
      state.meta.synced = sha;
    });
    if (!saved) throw new Trouble('This device cannot save right now, so it did not sync.', 'broken');
    agreed = { sha, doc };
    if (tight || !writeKey(BASE_KEY(), JSON.stringify(agreed)).ok) removeKey(BASE_KEY());
    st.sha = sha;
    st.line = line;
    delete st.tried;
    keep();
  }

  /** -> true when something on this device changed. */
  async function round() {
    st = load();                                    // another window of the app may have synced, or stopped the sync
    if (!isOn()) return false;
    const mineTurn = turn;
    const stopped = () => turn !== mineTurn || !load().on;       // here, or in another window
    const known = base();
    const there = await look(known ? st.sha : null);
    if (stopped()) return false;
    if (known && there.sha && !there.doc && sent === fromHere) return false;      // nothing new on either side
    const live = host.state();
    const now = host.now();

    if (there.doc && st.line && there.line !== st.line) {
      // On another device a grown-up chose that device's progress for everyone. What was here is kept for 7 days.
      keepPrevious(live, now, kid().key);
      st.note = toDate(now).toISOString();
      settle(adopt(live, there.doc, now).state, there.doc, there.sha, there.line);
      return true;
    }

    const line = there.line || st.line || random(8);
    const theirs = there.doc || known;
    const seen = fromHere;
    const mine = sharedOf(live);
    let doc = mine;
    let next = null;
    let from = known;
    if (there.doc && known && st.tried && st.tried.mark === markOf(there.doc)) {
      // This device saved that, and never heard that it had worked: the openings counted until then are in it already.
      from = { ...known };
      for (const k of OPENS) from[k] = { ...known[k], ...st.tried[k] };
    }
    if (there.doc) next = mergeInto(live, from, there.doc, now).state;
    else if (Object.keys(live.days).length > HISTORY_DAYS) next = JSON.parse(JSON.stringify(live));
    if (next) {
      foldHistory(next);
      doc = sharedOf(next);
    }
    let sha = there.sha;
    if (!theirs || !sha || textOf(doc) !== textOf(theirs)) {
      st.tried = { mark: markOf(doc) };
      for (const k of OPENS) st.tried[k] = changedDays(mine[k], known && known[k]);
      keep();
      sha = await send(doc, line, there.sha);
    }
    if (stopped()) return false;
    let changed = textOf(doc) !== textOf(mine);
    if (seen !== fromHere || textOf(sharedOf(host.state())) !== textOf(mine)) {
      // Something was ticked, here or in another window, while that was on its way: it goes on top, and is sent in the next round.
      next = mergeInto(host.state(), mine, doc, host.now()).state;
      changed = true;
      sent = -1;
      soon();
    } else {
      sent = fromHere;
    }
    settle(changed ? next : null, doc, sha, line);
    return changed;
  }

  function set(s, w, k) {
    status = s;
    words = w || '';
    kind = k || '';
  }

  /** One sync. -> true when it worked. */
  function now() {
    if (going) return going;
    if (!isOn() || trying) return Promise.resolve(false);
    if (timer) timer();
    timer = null;
    lastTry = clock();
    going = (async () => {
      set('busy');
      host.shown(false);
      let changed = false;
      try {
        for (let go = 0; ; go += 1) {
          try {
            changed = await alone(round);
            break;
          } catch (err) {
            if (err.kind !== 'again' || go >= 4) throw err;
            await new Promise((done) => { host.wait(done, 300 + Math.random() * 900); });
          }
          if (!isOn()) return false;
        }
        if (!isOn()) {
          set('idle');
          return false;
        }
        st.last = toDate(host.now()).toISOString();
        keep();
        set('idle');
        tellFamily();
        return true;
      } catch (err) {
        if (!err.kind) console.error('[sync]', err);
        const helpless = err.kind === 'key' || err.kind === 'broken';
        set(helpless ? 'trouble' : 'waiting', err.kind ? err.message : 'Something went wrong while syncing. It will try again later.', err.kind || 'other');
        if (!helpless) soon(RETRY_MS);
        return false;
      } finally {
        going = null;
        host.shown(changed);
      }
    })();
    return going;
  }

  /** Two windows of the app on one device take turns. */
  function alone(fn) {
    const locks = typeof navigator !== 'undefined' && navigator.locks;
    return locks && typeof locks.request === 'function' ? locks.request('louis-task-sync', fn) : fn();
  }

  function soon(ms) {
    if (!isOn() || timer || status === 'trouble') return;
    timer = host.wait(() => {
      timer = null;
      now();
    }, Math.max(ms || SOON_MS, GAP_MS - (clock() - lastTry)));
  }

  function forget() {
    turn += 1;
    if (timer) timer();
    timer = null;
    agreed = null;
    sent = -1;
    removeKey(BASE_KEY());
    host.write((state) => leaveSync(state));
    set('idle');
  }

  return {
    store,
    isOn,
    hasKey: () => !!st.key,
    key: () => st.key || '',
    status: () => ({ on: isOn(), status, words, kind, last: st.last || null, replacedAt: st.note || null }),
    now,

    /** Something was saved here: share it in a moment. */
    changed() {
      fromHere += 1;
      soon();
    },
    /** The device is full: his progress comes first, so the copy that sync keeps for itself goes. */
    makeRoom() {
      const copies = allKeys().filter((k) => k.startsWith(STORAGE_KEY) && k.endsWith(':sync-base'));      // the other children's too
      const first = isOn() && !tight;
      tight = true;
      for (const k of [BASE_KEY(), ...copies]) removeKey(k);
      return first || copies.length > 0;
    },
    /** The app is open and in view: look for changes made elsewhere now and then. */
    look() {
      if (isOn() && !going && status !== 'trouble' && clock() - lastTry >= LOOK_MS) now();
    },
    /** Out of sight: send what is waiting straight away. Back in view: look at once (resolves when that is done). */
    hidden() { if (timer && status !== 'waiting') now(); },
    /** Another child is about to be chosen: resolves once what is waiting has been sent, or could not be. */
    flush: () => going || (isOn() && timer && status !== 'waiting' ? now() : Promise.resolve(true)),
    visible() {
      if (isOn() && !going && clock() - lastTry > 5000) now();
      return going || Promise.resolve(false);
    },

    /**
     * Tries a key and says what is there. Nothing is changed yet, here or there.
     * -> { ok: true, found: null | summary of this child's shared copy, all: [{ as, name, ...summary }] of every child there }
     * or { ok: false, message }
     */
    async check(key) {
      if (going) await going;
      trying = true;
      const old = st;
      st = { key: String(key || '').trim() };
      try {
        if (!/^(github_pat_|gh[a-z]_)\w{20,}$/.test(st.key)) throw new Trouble('That does not look like a GitHub key. It starts with github_pat_ and is quite long.', 'key');
        const repo = await (await call('')).json();
        if (repo.private !== true) throw new Trouble(`${store.repo} is not private, so his progress is not sent there. Make it private on GitHub first.`, 'key');
        const all = [];
        await listing();
        for (const as of present) {
          const { doc } = await fetchFile(fileOf(as));
          all.push({ as, name: String((doc.settings && doc.settings.childName) || '').trim(), ...summarise(doc) });
        }
        return { ok: true, found: all.find((x) => x.as === kid().as) || null, all };
      } catch (err) {
        if (!err.kind) console.error('[sync]', err);
        return { ok: false, message: err.kind ? err.message : 'That did not work. Please try again.' };
      } finally {
        st = old;
        trying = false;
      }
    },

    /**
     * Switches sync on. use: 'theirs' takes the shared copy (what was here is kept for 7 days), 'mine' makes this
     * device's progress the shared copy for every device. Without a shared copy, this device's progress becomes it.
     */
    async connect(key, use) {
      if (going) await going;
      trying = true;
      const old = st;
      st = { key: String(key || '').trim(), on: true };
      try {
        const there = await alone(() => look(null));
        const when = host.now();
        const live = host.state();
        const tag = random(4);
        if (there.doc && use !== 'mine') {
          if (live.meta.setupDone) keepPrevious(live, when, kid().key);
          host.write((state) => { state.meta.tag = tag; });
          settle(adopt(live, there.doc, when).state, there.doc, there.sha, there.line);
        } else {
          host.write((state) => { state.meta.tag = tag; });
          const doc = sharedOf(host.state());
          const line = random(8);
          const seen = fromHere;
          const sha = await send(doc, line, there.sha);
          settle(seen === fromHere ? JSON.parse(JSON.stringify(host.state())) : mergeInto(host.state(), doc, doc, host.now()).state, doc, sha, line);
        }
        st.last = toDate(when).toISOString();
        keep();
        set('idle');
        lastTry = clock();
        soon();
        host.shown(true);
        tellFamily();
        return { ok: true };
      } catch (err) {
        if (!err.kind) console.error('[sync]', err);
        st = old;
        host.write((state) => leaveSync(state));
        return { ok: false, message: err.kind ? err.message : 'That did not work. Please try again.' };
      } finally {
        trying = false;
      }
    },

    /** A new key in place of one that has run out. Nothing else changes. -> { ok } or { ok: false, message } */
    async renew(key) {
      const tried = await this.check(key);
      if (!tried.ok) return tried;
      st.key = String(key).trim();
      keep();
      set('idle');
      const worked = await now();
      return worked ? { ok: true } : { ok: false, message: words };
    },

    /** Stops syncing on this device. Its progress stays here, and the shared copy stays there. */
    leave({ forgetKey } = {}) {
      forget();
      st = forgetKey === false && st.key ? { key: st.key } : {};
      if (st.key) keep();
      else removeKey(KEY());
      host.shown(false);
    },
  };
}
