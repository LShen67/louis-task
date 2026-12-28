// Louis Task: saving and loading. This is the only engine module that touches localStorage
// (backup.js, sync.js and kids.js use the three small key helpers at the bottom).
// One JSON document for each child. The first child's key is 'louis-task:v1'; kids.js says which key this page uses.

import { STORAGE_KEY, createState } from './defaults.js';
import { sanitize } from './rules.js';

let KEY = STORAGE_KEY;
/** The key this page saves under, and where everything else about this child hangs (':sync', ':previous'). */
export const dataKey = () => KEY;
export function useKey(key) { KEY = key || STORAGE_KEY; }

function storage() {
  try {
    const ls = globalThis.localStorage;
    return ls && typeof ls.getItem === 'function' ? ls : null;
  } catch {
    return null; // some browsers throw when storage is switched off
  }
}

function isQuota(err) {
  if (!err) return false;
  return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014;
}

const WORDS = {
  unavailable: 'This browser will not let the app save here. Private browsing may be on.',
  full: 'The device is out of room, so the app could not save. Export a backup now.',
  corrupt: 'The saved data could not be read, so the app starts fresh. A copy of the old data was kept.',
};

/**
 * Reads the stored document and makes it safe (see rules.sanitize).
 * -> { state, fresh, notes, error, message }
 *   fresh: true when nothing was stored (a brand-new state is returned; setup will run).
 *   notes: plain sentences for anything sanitize had to change (for example coins raised to 10).
 *   error: null | 'unavailable' (storage cannot be used) | 'corrupt' (the stored text was not JSON).
 * A state is always returned, so the app can run in memory even when storage is broken.
 * `now` is optional (the current time is used) and only matters for a brand-new state. `key`: another child's document.
 */
export function load(now, key = KEY) {
  const when = now ? new Date(now) : new Date();
  const ls = storage();
  if (!ls) return { state: createState(when), fresh: true, notes: [], error: 'unavailable', message: WORDS.unavailable };
  let text;
  try {
    text = ls.getItem(key);
  } catch {
    return { state: createState(when), fresh: true, notes: [], error: 'unavailable', message: WORDS.unavailable };
  }
  if (text === null || text === undefined || text === '') {
    return { state: createState(when), fresh: true, notes: [], error: null, message: '' };
  }
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    doc = undefined;
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    try { ls.setItem(`${key}:broken`, text); } catch { /* no room for the copy */ }
    return { state: createState(when), fresh: true, notes: [WORDS.corrupt], error: 'corrupt', message: WORDS.corrupt };
  }
  const { state, notes } = sanitize(doc, when);
  return { state, fresh: false, notes, error: null, message: '' };
}

/**
 * Writes the document. -> { ok: true, error: null } or { ok: false, error: 'full' | 'unavailable', message }.
 * A failed save changes nothing: the state stays in memory and the caller can offer an export.
 */
export function save(state, key = KEY) {
  const ls = storage();
  if (!ls) return { ok: false, error: 'unavailable', message: WORDS.unavailable };
  const before = state.meta ? state.meta.rev : undefined;
  let text;
  try {
    if (state.meta) state.meta.rev = (Number(state.meta.rev) || 0) + 1;
    text = JSON.stringify(state);
  } catch {
    if (state.meta) state.meta.rev = before;
    return { ok: false, error: 'unavailable', message: 'The data could not be written.' };
  }
  try {
    ls.setItem(key, text);
  } catch (err) {
    if (state.meta) state.meta.rev = before;
    const code = isQuota(err) ? 'full' : 'unavailable';
    return { ok: false, error: code, message: WORDS[code] };
  }
  return { ok: true, error: null };
}

/**
 * Calls `callback` when another tab on this device saves (the 'storage' event for our key).
 * Returns a function that stops listening. The caller should then load() again.
 */
export function onExternalChange(callback) {
  const w = typeof globalThis.window !== 'undefined' ? globalThis.window : null;
  if (!w || typeof w.addEventListener !== 'function' || typeof callback !== 'function') return () => {};
  const handler = (ev) => {
    if (!ev || ev.key === KEY || ev.key === null) callback(ev);
  };
  w.addEventListener('storage', handler);
  return () => w.removeEventListener('storage', handler);
}

/**
 * Asks the browser to keep the data even when the device runs low on room.
 * -> Promise<{ ok, persisted, error }>. Never rejects.
 */
export async function askToPersist() {
  try {
    const st = globalThis.navigator && globalThis.navigator.storage;
    if (!st || typeof st.persist !== 'function') return { ok: false, persisted: false, error: 'not-offered' };
    if (typeof st.persisted === 'function' && (await st.persisted())) return { ok: true, persisted: true, error: null };
    const persisted = await st.persist();
    return { ok: true, persisted: !!persisted, error: null };
  } catch {
    return { ok: false, persisted: false, error: 'failed' };
  }
}

/** Can anything be saved here at all? False in some private-browsing modes. */
export function storageWorks() {
  const ls = storage();
  if (!ls) return false;
  const key = `${STORAGE_KEY}:probe`;
  try {
    ls.setItem(key, '1');
    ls.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Removes the stored document (used by "Start fresh" after the state has been replaced in memory). */
export function clearStored() {
  const ls = storage();
  if (!ls) return { ok: false, error: 'unavailable', message: WORDS.unavailable };
  try {
    ls.removeItem(KEY);
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: 'unavailable', message: WORDS.unavailable };
  }
}

/** Removes the copy kept of data that could not be read ("Start fresh" leaves nothing behind). */
export function removeBroken() {
  removeKey(`${KEY}:broken`);
}

// ---- small key helpers, for backup.js, sync.js and kids.js ----

export function readKey(key) {
  const ls = storage();
  if (!ls) return null;
  try { return ls.getItem(key); } catch { return null; }
}

export function writeKey(key, text) {
  const ls = storage();
  if (!ls) return { ok: false, error: 'unavailable', message: WORDS.unavailable };
  try {
    ls.setItem(key, text);
    return { ok: true, error: null };
  } catch (err) {
    const code = isQuota(err) ? 'full' : 'unavailable';
    return { ok: false, error: code, message: WORDS[code] };
  }
}

export function removeKey(key) {
  const ls = storage();
  if (!ls) return;
  try { ls.removeItem(key); } catch { /* nothing to do */ }
}

export function allKeys() {
  const ls = storage();
  try { return ls ? Array.from({ length: ls.length }, (_, i) => ls.key(i)) : []; } catch { return []; }
}
