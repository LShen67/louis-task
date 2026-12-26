// Louis Task: the grown-ups' PIN. A child lock, not security.
// 4 digits, stored only as a salted PBKDF2-SHA-256 hash (100,000 rounds) made with crypto.subtle.
// A recovery word, hashed the same way, resets a forgotten PIN. Five wrong tries pause entry for 60 seconds.
// Every function here is async and never rejects: it returns { ok: false, error, message } instead.

const ROUNDS = 100000;
export const MAX_TRIES = 5;
export const LOCK_SECONDS = 60;

function cryptoOrNull() {
  const c = globalThis.crypto;
  return c && c.subtle && typeof c.getRandomValues === 'function' ? c : null;
}

function toB64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

async function derive(c, secret, salt) {
  const key = await c.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, key, 256);
  return toB64(new Uint8Array(bits));
}

async function hashNew(c, secret) {
  const salt = c.getRandomValues(new Uint8Array(16));
  return { salt: toB64(salt), hash: await derive(c, secret, salt) };
}

async function matches(c, secret, salt, hash) {
  if (typeof salt !== 'string' || typeof hash !== 'string' || !salt || !hash) return false;
  let made;
  try {
    made = await derive(c, secret, fromB64(salt));
  } catch {
    return false;
  }
  if (made.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < made.length; i += 1) diff |= made.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

function cleanPin(pin) {
  const s = String(pin === null || pin === undefined ? '' : pin).trim();
  return /^\d{4}$/.test(s) ? s : null;
}

/** A recovery word is compared without caring about capitals or extra spaces. */
function cleanWord(word) {
  return String(word === null || word === undefined ? '' : word).trim().toLowerCase().replace(/\s+/g, ' ');
}

function ms(now) {
  const d = now instanceof Date ? now : new Date(now === undefined || now === null ? Date.now() : now);
  return d.getTime();
}

const NO_CRYPTO = { ok: false, error: 'no-crypto', message: 'This browser cannot keep a PIN here. Open the app from its web address.' };

/** Is a PIN set? */
export function hasPin(state) {
  return !!(state && state.pin && state.pin.hash);
}

/** { locked, lockedUntil, secondsLeft, triesLeft } */
export function lockState(state, now) {
  const p = state && state.pin;
  if (!p) return { locked: false, lockedUntil: null, secondsLeft: 0, triesLeft: MAX_TRIES };
  const until = p.lockedUntil ? new Date(p.lockedUntil).getTime() : 0;
  const t = ms(now);
  // A pause never ends further off than its own length. If it seems to, the device's date was wrong when it began.
  const locked = until > t && until - t <= LOCK_SECONDS * 1000;
  return {
    locked, lockedUntil: locked ? p.lockedUntil : null,
    secondsLeft: locked ? Math.ceil((until - t) / 1000) : 0,
    triesLeft: Math.max(0, MAX_TRIES - (Number(p.failCount) || 0)),
  };
}

function wrongTry(p, now) {
  p.failCount = (Number(p.failCount) || 0) + 1;
  if (p.failCount >= MAX_TRIES) {
    p.failCount = 0;
    p.lockedUntil = new Date(ms(now) + LOCK_SECONDS * 1000).toISOString();
    return {
      ok: false, error: 'locked', lockedUntil: p.lockedUntil, triesLeft: 0,
      message: 'Too many wrong tries. Wait one minute, then try again.',
    };
  }
  const left = MAX_TRIES - p.failCount;
  return {
    ok: false, error: 'wrong', lockedUntil: null, triesLeft: left,
    message: `That is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
  };
}

/**
 * Sets the PIN (4 digits) and, when given, the recovery word (3 characters or more).
 * The first time, a recovery word is needed. Later, leave it out to change the PIN and keep the word.
 * -> { ok: true, events: [] } or { ok: false, error: 'bad-pin' | 'need-word' | 'no-crypto', message }
 */
export async function setPin(state, pin, recoveryWord) {
  const c = cryptoOrNull();
  if (!c) return { ...NO_CRYPTO };
  const digits = cleanPin(pin);
  if (!digits) return { ok: false, error: 'bad-pin', message: 'The PIN is 4 digits.' };
  const word = cleanWord(recoveryWord);
  const old = state.pin && typeof state.pin === 'object' ? state.pin : null;
  const keepWord = !word && old && old.recoverySalt && old.recoveryHash;
  if (!word && !keepWord) return { ok: false, error: 'need-word', message: 'Choose a recovery word as well, and write it down.' };
  if (word && word.length < 3) return { ok: false, error: 'need-word', message: 'The recovery word needs 3 letters or more.' };
  try {
    const main = await hashNew(c, digits);
    const rec = keepWord ? { salt: old.recoverySalt, hash: old.recoveryHash } : await hashNew(c, word);
    state.pin = {
      salt: main.salt, hash: main.hash, recoverySalt: rec.salt, recoveryHash: rec.hash, failCount: 0, lockedUntil: null,
    };
    return { ok: true, events: [], error: null };
  } catch {
    return { ...NO_CRYPTO };
  }
}

/**
 * Checks a PIN. Five wrong tries pause entry for 60 seconds.
 * -> { ok: true, events: [], lockedUntil: null }
 * or { ok: false, error: 'wrong', triesLeft, lockedUntil: null, message }
 * or { ok: false, error: 'locked', lockedUntil: ISO time, message }
 * or { ok: false, error: 'no-pin' | 'no-crypto', lockedUntil: null, message }
 * The state changes (failCount, lockedUntil), so save it afterwards.
 */
export async function checkPin(state, pin, now) {
  const p = state && state.pin;
  if (!p || !p.hash) return { ok: false, error: 'no-pin', lockedUntil: null, message: 'No PIN has been set yet.' };
  const lock = lockState(state, now);
  if (lock.locked) {
    return { ok: false, error: 'locked', lockedUntil: lock.lockedUntil, triesLeft: 0, message: `Wait ${lock.secondsLeft} seconds, then try again.` };
  }
  const c = cryptoOrNull();
  if (!c) return { ...NO_CRYPTO, lockedUntil: null };
  const digits = cleanPin(pin);
  const good = digits ? await matches(c, digits, p.salt, p.hash) : false;
  if (!good) return wrongTry(p, now);
  p.failCount = 0;
  p.lockedUntil = null;
  return { ok: true, events: [], error: null, lockedUntil: null };
}

/**
 * Resets a forgotten PIN with the recovery word. Wrong words count towards the same 60-second pause.
 * -> { ok: true, events: [], lockedUntil: null } or { ok: false, error: 'wrong' | 'locked' | 'bad-pin' | 'no-word' | 'no-crypto', message, lockedUntil }
 */
export async function resetWithWord(state, word, newPin, now) {
  const p = state && state.pin;
  if (!p || !p.recoveryHash || !p.recoverySalt) {
    return { ok: false, error: 'no-word', lockedUntil: null, message: 'No recovery word was set on this device.' };
  }
  const lock = lockState(state, now);
  if (lock.locked) {
    return { ok: false, error: 'locked', lockedUntil: lock.lockedUntil, triesLeft: 0, message: `Wait ${lock.secondsLeft} seconds, then try again.` };
  }
  const digits = cleanPin(newPin);
  if (!digits) return { ok: false, error: 'bad-pin', lockedUntil: null, message: 'The new PIN is 4 digits.' };
  const c = cryptoOrNull();
  if (!c) return { ...NO_CRYPTO, lockedUntil: null };
  const good = await matches(c, cleanWord(word), p.recoverySalt, p.recoveryHash);
  if (!good) return wrongTry(p, now);
  try {
    const main = await hashNew(c, digits);
    p.salt = main.salt;
    p.hash = main.hash;
    p.failCount = 0;
    p.lockedUntil = null;
    return { ok: true, events: [], error: null, lockedUntil: null };
  } catch {
    return { ...NO_CRYPTO, lockedUntil: null };
  }
}
