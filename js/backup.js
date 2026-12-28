// Louis Task: backup. Export the whole history to a file, read a file back in, and keep the replaced data for a
// one-step undo for 7 days. Import replaces and never merges. The PIN and any running timer are not in a backup.

import { toDate, dayKey, dayLabel } from './time.js';
import { SCHEMA, fmtCoins } from './defaults.js';
import { balanceOf, lifetimeOf, isRecorded } from './levels.js';
import { sanitize } from './rules.js';
import { readKey, writeKey, removeKey, dataKey } from './store.js';

const previousKey = (key) => `${key || dataKey()}:previous`;
const KEEP_DAYS = 7;
const MAX_FILE_CHARS = 30 * 1000 * 1000;

function bad(error, message) {
  return { ok: false, state: null, summary: null, notes: [], error, message };
}

/** A few numbers about a state, for the import and undo screens. */
export function summarise(state) {
  const folded = (state.archive && Number(state.archive.days)) || 0;
  const days = folded + Object.values(state.days || {}).filter(isRecorded).length;
  const earned = lifetimeOf(state);
  const tasksOn = (state.tasks || []).filter((t) => t.active && t.stage === 'earning').length;
  const dayWord = days === 1 ? 'day' : 'days';
  return {
    days, earned, balance: balanceOf(state), tasksOn,
    text: `${fmtCoins(days)} ${dayWord}, ${fmtCoins(earned)} coins earned`,
    holdsText: `This backup holds ${fmtCoins(days)} ${dayWord} and ${fmtCoins(earned)} coins earned.`,
    replaceText: `This will replace what is on this device: ${fmtCoins(days)} ${dayWord}, ${fmtCoins(earned)} coins earned.`,
  };
}

/**
 * The backup file: the whole document without `pin` and `timer`, plus `exportedAt`.
 * It also stamps state.meta.lastExportAt, so call it inside app.commit() to have that saved.
 * -> { filename: 'louis-task-backup-YYYY-MM-DD.json', text }
 */
export function exportData(state, now) {
  const at = toDate(now);
  state.meta.lastExportAt = at.toISOString();
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.pin;
  delete copy.timer;
  leaveSync(copy);
  copy.app = 'louis-task';
  copy.exportedAt = at.toISOString();
  return { filename: `louis-task-backup-${dayKey(at)}.json`, text: JSON.stringify(copy) };
}

/**
 * Reads the text of a backup file. Nothing on the device is changed.
 * -> { ok: true, state, summary, notes, error: null }
 *    state: the document made safe (coins under 10 raised and reported in notes), with pin and timer set to null.
 *    summary: { days, earned, balance, tasksOn, exportedAt, text, holdsText, replaceText }
 * or { ok: false, error: 'empty' | 'too-big' | 'not-json' | 'not-a-backup' | 'newer-version', message }.
 * `now` is optional.
 */
export function readImport(text, now) {
  if (typeof text !== 'string' || !text.trim()) return bad('empty', 'That file is empty.');
  if (text.length > MAX_FILE_CHARS) return bad('too-big', 'That file is too big to be a Louis Task backup.');
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return bad('not-json', 'That file is not a Louis Task backup.');
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return bad('not-a-backup', 'That file is not a Louis Task backup.');
  if (typeof doc.schema !== 'number' || !Number.isFinite(doc.schema) || doc.schema < 1) {
    return bad('not-a-backup', 'That file is not a Louis Task backup.');
  }
  if (doc.schema > SCHEMA) {
    return bad('newer-version', 'This backup was made by a newer version of the app. Update the app first, then try again.');
  }
  const looksRight = doc.meta && typeof doc.meta === 'object' && Array.isArray(doc.tasks) && Array.isArray(doc.ledger)
    && doc.days && typeof doc.days === 'object';
  if (!looksRight) return bad('not-a-backup', 'That file is not a Louis Task backup.');

  const exportedAt = typeof doc.exportedAt === 'string' && !Number.isNaN(new Date(doc.exportedAt).getTime()) ? doc.exportedAt : null;
  delete doc.exportedAt;
  delete doc.app;
  doc.pin = null;
  doc.timer = null;
  leaveSync(doc);
  const { state, notes } = sanitize(doc, now);
  return { ok: true, state, summary: { ...summarise(state), exportedAt }, notes, error: null, message: '' };
}

/** What ties a document to this device's sync does not belong in a copy of it. */
export function leaveSync(state) {
  for (const k of ['tag', 'synced', 'late']) delete state.meta[k];
}

function replaceIn(target, source) {
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, JSON.parse(JSON.stringify(source)));
}

/**
 * Keeps a copy of the current data (PIN included) so one import can be undone for 7 days.
 * `key`: when it is not the child on the screen. -> { ok } or { ok: false, error, message } when there is no room.
 */
export function keepPrevious(state, now, key) {
  const at = toDate(now);
  let text;
  try {
    text = JSON.stringify({ keptAt: at.toISOString(), state });
  } catch {
    return { ok: false, error: 'unavailable', message: 'The data could not be copied.' };
  }
  return writeKey(previousKey(key), text);
}

function readPrevious() {
  const text = readKey(previousKey());
  if (!text) return null;
  try {
    const box = JSON.parse(text);
    if (!box || typeof box !== 'object' || !box.state || typeof box.state !== 'object') return null;
    const kept = new Date(box.keptAt);
    if (Number.isNaN(kept.getTime())) return null;
    return { keptAt: kept, state: box.state };
  } catch {
    return null;
  }
}

/**
 * Is there replaced data that can still be brought back? null when there is none (or it is older than 7 days, in
 * which case it is removed). Otherwise { keptAt, expiresAt, days, earned, balance, text }.
 */
export function previousAvailable(now) {
  const at = toDate(now);
  const box = readPrevious();
  if (!box) {
    if (readKey(previousKey())) removeKey(previousKey());
    return null;
  }
  const expires = new Date(box.keptAt.getTime() + KEEP_DAYS * 86400000);
  if (at.getTime() > expires.getTime()) {
    removeKey(previousKey());
    return null;
  }
  const sum = summarise(box.state);
  return {
    keptAt: box.keptAt.toISOString(), expiresAt: expires.toISOString(),
    days: sum.days, earned: sum.earned, balance: sum.balance,
    text: `What was on this device before (${sum.text}) is kept until ${dayLabel(dayKey(expires))}.`,
  };
}

/**
 * Brings back the data kept before the last import and removes the kept copy.
 * Pass the live state to have it replaced in place: restorePrevious(app.state).
 * -> { ok: true, state } or { ok: false, error: 'nothing-kept', message }.
 */
export function restorePrevious(liveState) {
  const box = readPrevious();
  if (!box) return { ok: false, state: null, error: 'nothing-kept', message: 'There is nothing to bring back.' };
  const { state } = sanitize(box.state);
  leaveSync(state);                          // sync has been switched off first
  removeKey(previousKey());
  if (liveState && typeof liveState === 'object') {
    replaceIn(liveState, state);
    return { ok: true, state: liveState, error: null };
  }
  return { ok: true, state, error: null };
}

/**
 * The whole import in one step, for use inside app.commit(): keeps the current data for the undo, then replaces the
 * live state in place with the imported one. This device keeps its own PIN.
 * -> { ok: true, events: [], kept }  (kept: false when there was no room for the undo copy)
 */
export function applyImport(state, imported, now) {
  const kept = keepPrevious(state, now);
  const pin = state.pin || null;
  replaceIn(state, imported);
  state.pin = pin;
  state.timer = null;
  return { ok: true, events: [], kept: !!kept.ok };
}
