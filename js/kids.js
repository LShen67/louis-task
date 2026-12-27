// Louis Task: the children on this device. Each child has a whole document of their own (coins, pet, tasks, shop, history)
// under a key of their own, so nothing one child does can reach another's. The first child keeps the key the app has
// always used and is never moved. A small list says who there is and who was here last. The PIN is the same for all.

import { STORAGE_KEY, createState } from './defaults.js';
import { levelView } from './levels.js';
import { dayKey, toDate } from './time.js';
import { load, save, readKey, writeKey, removeKey, useKey } from './store.js';

export const FIRST = 'main';
export const MAX_KIDS = 6;
const LIST_KEY = `${STORAGE_KEY}:kids`;
const HERE_KEY = 'louis-task:here';                 // for as long as the app stays open: who is here (index.html reads it too)
const PARTS = ['', ':sync', ':sync-base', ':previous', ':broken'];
const ID = /^[a-z][a-z0-9]{3,11}$/;

let current = FIRST;

export const keyOf = (id) => (id === FIRST ? STORAGE_KEY : `${STORAGE_KEY}:kid:${id}`);
/** The child this page belongs to. It stays the same until the page is loaded again. */
export const id = () => current;

// ---------------------------------------------------------------------------------------------------------------
// The list: { open, ask, draft, gone: [shared names], list: [{ id, as, join }] }
// `as` is the name a child has in the family's shared store (sync.js), the same on every device. It is not a real name.
// `join`: this child is to be shared as well, but could not be yet (there was no internet when the setup ended).
// ---------------------------------------------------------------------------------------------------------------

function read() {
  let box = null;
  try { box = JSON.parse(readKey(LIST_KEY)); } catch { box = null; }
  const good = (x) => typeof x === 'string' && ID.test(x);
  const seen = new Set();
  const list = (box && Array.isArray(box.list) ? box.list : [])
    .filter((k) => k && good(k.id) && !seen.has(k.id) && seen.add(k.id))
    .map((k) => ({ id: k.id, as: good(k.as) ? k.as : k.id, ...(k.join === true ? { join: true } : {}) }));
  if (!list.length) list.push({ id: FIRST, as: FIRST });
  return {
    open: box && list.some((k) => k.id === box.open) ? box.open : list[0].id,
    ask: !(box && box.ask === false),
    draft: box && good(box.draft) && !seen.has(box.draft) ? box.draft : null,
    gone: box && Array.isArray(box.gone) ? [...new Set(box.gone.filter(good))] : [],
    list,
  };
}

function change(fn) {
  const box = read();
  const out = fn(box);
  return { ...writeKey(LIST_KEY, JSON.stringify(box)), out };
}

function here(next) {
  try {
    if (next !== undefined) sessionStorage.setItem(HERE_KEY, next);
    return sessionStorage.getItem(HERE_KEY);
  } catch {
    return null;
  }
}

function random(n) {
  const from = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b, i) => from[b % (i ? from.length : 24)]).join('');        // the first is always a letter
}

export function newId() {
  const box = read();
  const taken = new Set([...box.list.flatMap((k) => [k.id, k.as]), ...box.gone, box.draft]);
  for (;;) {
    const made = random(6);
    if (!taken.has(made)) return made;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// What a grown-up or a child sees of each child
// ---------------------------------------------------------------------------------------------------------------

/** What is waiting for a grown-up in one child's document: { approvals, tickets, wishes, total }. */
export function waitingIn(state) {
  const s = state || {};
  let approvals = 0;
  try {
    for (const day of Object.values(s.days || {})) {
      for (const ticks of Object.values((day && day.ticks) || {})) for (const t of ticks || []) if (t && t.state === 'pending') approvals += 1;
    }
  } catch { /* keep what we have */ }
  const shop = s.shop || {};
  const tickets = (shop.tickets || []).filter((t) => t && t.state === 'waiting').length;
  const wishes = (shop.wishes || []).filter((w) => w && w.state === 'open').length;
  return { approvals, tickets, wishes, total: approvals + tickets + wishes };
}

function look(state, now) {
  const meta = (state && state.meta) || {};
  let pet = null;
  try { pet = levelView(state, toDate(now)).companion; } catch { pet = null; }
  return {
    name: String((state && state.settings && state.settings.childName) || '').trim(), ready: !!meta.setupDone, welcomed: !!meta.welcomeDone, pet,
    waiting: waitingIn(state).total,
  };
}

const looks = new Map();                            // key -> { text, seen }: a document is read again only when it changed
function glance(kid, state, now) {
  if (kid.id === current && state) return look(state, now);
  const text = readKey(keyOf(kid.id));
  const kept = looks.get(kid.id);
  if (kept && kept.text === text) return kept.seen;
  let doc = null;
  try { doc = JSON.parse(text); } catch { doc = null; }
  const seen = { ...look(doc, now), missing: !text, damaged: !!text && !doc };
  looks.set(kid.id, { text, seen });
  return seen;
}

/** Every child on this device, in the order they were added. `state`: the live document of the child this page belongs to. */
export function all(state, now) {
  return read().list.map((kid) => ({ ...kid, here: kid.id === current, ...glance(kid, state, now) }));
}
/** The ones who can be chosen: their setup is finished. */
export const ready = (state, now) => all(state, now).filter((k) => k.ready);
export const has = (kid) => read().list.some((k) => k.id === kid);
export const isDraft = () => !has(current);
export const asOf = (kid) => (read().list.find((k) => k.id === kid) || { as: kid }).as;

export const asks = () => read().ask;
export const setAsk = (on) => change((box) => { box.ask = !!on; });

// ---------------------------------------------------------------------------------------------------------------
// Who is here
// ---------------------------------------------------------------------------------------------------------------

/**
 * Called once as the page opens: works out whose page this is and points the saving at that child's document.
 * -> { id, chosen }   chosen: somebody has said so already since the app was opened.
 * A child whose setup was left unfinished is passed over, so the others are not met by the setup steps.
 */
export function start(now) {
  const box = read();
  const mine = here();
  const known = box.list.some((k) => k.id === mine) || (mine && mine === box.draft && !!readKey(keyOf(mine)));
  current = null;
  if (known) current = mine;
  else {
    const first = [box.open, ...box.list.map((k) => k.id)];
    current = first.find((k) => glance({ id: k }, null, now).ready) || box.open;
  }
  useKey(keyOf(current));
  return { id: current, chosen: !!known };
}

/** From the next time the page loads it belongs to this child. */
export function choose(kid) {
  here(kid);
  if (has(kid)) change((box) => { box.open = kid; });
}
/** Somebody has said that the child shown is the one who is here. */
export const arrived = () => { here(current); };

// ---------------------------------------------------------------------------------------------------------------
// Adding and removing
// ---------------------------------------------------------------------------------------------------------------

function wipe(kid) {
  for (const part of PARTS) removeKey(keyOf(kid) + part);
  looks.delete(kid);
}

/** The child who was open before a new one was begun. */
export function openId() {
  return read().open;
}

/** A document for one more child: the same PIN and the same family times as the child who is open now. */
export function blank(state, now) {
  const next = createState(toDate(now));
  next.pin = state && state.pin ? JSON.parse(JSON.stringify(state.pin)) : null;
  const from = (state && state.settings) || {};
  for (const k of ['wake', 'lightsOut', 'schoolDays', 'schoolHoliday', 'reduceMotion']) {
    if (from[k] !== undefined) next.settings[k] = JSON.parse(JSON.stringify(from[k]));
  }
  if (next.settings.schoolHoliday) next.settings.holidaySince = dayKey(toDate(now));
  return next;
}

/** Starts one more child. It joins the list when its setup is finished. -> { ok, id } or { ok: false, message } */
export function begin(state, now) {
  const box = read();
  if (box.list.length >= MAX_KIDS) return { ok: false, error: 'full', message: `There is room for ${MAX_KIDS} children on one device.` };
  const next = blank(state, now);
  next.settings.friendName = String((state.settings && state.settings.childName) || '');        // "Play with ..." the first one
  if (box.draft) wipe(box.draft);
  const kid = newId();
  const saved = save(next, keyOf(kid));
  if (!saved.ok) return saved;
  const listed = change((b) => { b.draft = kid; });
  if (!listed.ok) {
    wipe(kid);
    return listed;
  }
  return { ok: true, id: kid };
}

/** The child is on the list from now on. -> true when it was new there. */
export function keep(kid, as) {
  return change((box) => {
    if (box.draft === kid) box.draft = null;
    if (box.list.some((k) => k.id === kid)) return false;
    box.list.push({ id: kid, as: as || kid });
    box.gone = box.gone.filter((x) => x !== (as || kid));
    if (kid === current) box.open = kid;
    return true;
  }).out;
}

/** The child's name in the shared store, when it turns out to be there already (or must not be taken for another). */
export function setAs(kid, as) {
  change((box) => {
    const k = box.list.find((x) => x.id === kid);
    if (k) k.as = as;
    box.gone = box.gone.filter((x) => x !== as);
  });
}

export function setJoin(kid, on) {
  if (!!(read().list.find((k) => k.id === kid) || {}).join === !!on) return;
  change((box) => {
    const k = box.list.find((x) => x.id === kid);
    if (k && on) k.join = true;
    else if (k) delete k.join;
  });
}

/** Setup of one more child was given up. */
export function dropDraft() {
  change((box) => {
    if (box.draft) wipe(box.draft);
    box.draft = null;
  });
}

/** Takes a child off this device, with everything kept for them here. The last one stays. -> { ok, next } */
export function remove(kid) {
  const box = read();
  const gone = box.list.find((k) => k.id === kid);
  if (!gone || box.list.length < 2) return { ok: false, error: 'last', message: 'The only child cannot be removed. Use "Start fresh" instead.' };
  const rest = box.list.filter((k) => k.id !== kid);
  const done = change((b) => {
    b.list = rest;
    b.gone = [...new Set([...b.gone, gone.as])];
    if (b.open === kid) b.open = rest[0].id;
  });
  if (!done.ok) return done;
  wipe(kid);
  const next = rest.find((k) => glance(k).ready) || rest[0];
  return { ok: true, next: next.id };
}

/** Children in the shared store that are neither here nor were taken off this device. */
export function unknown(names) {
  const box = read();
  const known = new Set([...box.list.map((k) => k.as), ...box.gone]);
  return names.filter((as) => ID.test(as) && !known.has(as)).slice(0, Math.max(0, MAX_KIDS - box.list.length));
}
export const removed = () => read().gone;
export const forgive = () => change((box) => { box.gone = []; });

// ---------------------------------------------------------------------------------------------------------------
// The other children's documents, while this page belongs to somebody else
// ---------------------------------------------------------------------------------------------------------------

/**
 * A document that is not the one on the screen: { key, state, write(fn), store() }. write() refuses when somebody has
 * saved that document meanwhile (another window of the app), so nothing done there is lost.
 */
export function open(kid, now, made) {
  const key = keyOf(kid);
  let text = readKey(key);
  const state = made || load(now, key).state;
  return {
    key, state,
    write(fn) {
      if (readKey(key) !== text) return false;
      fn(state);
      const saved = save(state, key);
      text = readKey(key);
      return saved.ok;
    },
    drop: () => wipe(kid),
  };
}

/** One PIN for the grown-up area, whoever is open. */
export function sharePin(pin) {
  if (!pin || !pin.hash) return;
  const box = read();
  for (const kid of [...box.list.map((k) => k.id), box.draft]) {
    if (!kid || kid === current) continue;
    let doc = null;
    try { doc = JSON.parse(readKey(keyOf(kid))); } catch { doc = null; }
    if (!doc || typeof doc !== 'object') continue;
    doc.pin = pin;
    writeKey(keyOf(kid), JSON.stringify(doc));
  }
}

/** The key of the shared store, if any child on this device is syncing: one key serves them all. */
export function syncKey() {
  for (const { id: kid } of read().list) {
    try {
      const kept = JSON.parse(readKey(`${keyOf(kid)}:sync`));
      if (kept && kept.key && kept.on) return kept.key;
    } catch { /* not this one */ }
  }
  return '';
}

/** A new key in place of the old one, for the other children too. */
export function shareSyncKey(key) {
  for (const { id: kid } of read().list) {
    if (kid === current) continue;
    const at = `${keyOf(kid)}:sync`;
    try {
      const kept = JSON.parse(readKey(at));
      if (kept && kept.on) writeKey(at, JSON.stringify({ ...kept, key }));
    } catch { /* not syncing */ }
  }
}
