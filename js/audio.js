// Louis Task: small sounds made in the browser with the Web Audio API (shell).
// Nothing here throws: where audio is missing or blocked the functions do nothing.
// Sound is unlocked by the first tap or key press, and is silent when
// settings.sound is false (main.js calls setEnabled).

let ctx = null;
let master = null;
let enabled = true;
let unlocked = false;

function context() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  } catch (err) {
    ctx = null;
    master = null;
  }
  return ctx;
}

function ready() {
  if (!enabled) return null;
  const c = context();
  if (!c) return null;
  try {
    if (c.state !== 'running' && typeof c.resume === 'function') {
      const p = c.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch (err) { /* stays quiet */ }
  return c;
}

/** One note. at and dur are seconds from now. */
function note(c, o) {
  const t0 = c.currentTime + (o.at || 0) + 0.01;
  const dur = o.dur || 0.2;
  const peak = o.gain || 0.2;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function play(notes) {
  const c = ready();
  if (!c) return false;
  try {
    for (const n of notes) note(c, n);
    return true;
  } catch (err) {
    return false;
  }
}

/** Switch all sound on or off (the grown-up's sound setting). */
export function setEnabled(on) {
  enabled = !!on;
}

export function isEnabled() {
  return enabled;
}

/** True once a tap has unlocked sound in this browser. */
export function isUnlocked() {
  return unlocked;
}

/** Unlock sound. Runs by itself on the first tap; a Start button may also call it. */
export function unlock() {
  if (!enabled) return false;
  const c = context();
  if (!c) return false;
  try {
    if (c.state !== 'running' && typeof c.resume === 'function') {
      const p = c.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    // A silent blip: some tablets only unlock once something has played inside a tap.
    const buffer = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(c.destination);
    src.start(0);
    unlocked = true;
    return true;
  } catch (err) {
    return false;
  }
}

/** Coin clink: coins landing in the wallet. */
export function coin() {
  return play([
    { freq: 1975.5, dur: 0.09, gain: 0.16, type: 'triangle' },
    { freq: 2637, at: 0.07, dur: 0.38, gain: 0.2 },
    { freq: 5274, at: 0.07, dur: 0.2, gain: 0.04 },
  ]);
}

/** A bigger fanfare: a sunny day, Captain, a Sun chest, a new floor. */
export function fanfare() {
  return play([
    { freq: 523.25, dur: 0.16, gain: 0.2, type: 'triangle' },
    { freq: 659.25, at: 0.12, dur: 0.16, gain: 0.2, type: 'triangle' },
    { freq: 783.99, at: 0.24, dur: 0.16, gain: 0.2, type: 'triangle' },
    { freq: 1046.5, at: 0.36, dur: 0.7, gain: 0.24, type: 'triangle' },
    { freq: 523.25, at: 0.36, dur: 0.8, gain: 0.08 },
    { freq: 659.25, at: 0.36, dur: 0.8, gain: 0.08 },
    { freq: 783.99, at: 0.36, dur: 0.8, gain: 0.08 },
    { freq: 2093, at: 0.52, dur: 0.5, gain: 0.07 },
  ]);
}

/** A soft two-note chime: the focus timer has finished, time to look far away. */
export function chime() {
  return play([
    { freq: 659.25, dur: 1.1, gain: 0.22, attack: 0.02 },
    { freq: 1318.5, dur: 0.6, gain: 0.035, attack: 0.02 },
    { freq: 880, at: 0.45, dur: 1.5, gain: 0.22, attack: 0.02 },
    { freq: 1760, at: 0.45, dur: 0.8, gain: 0.035, attack: 0.02 },
  ]);
}

/** A soft tick: the brush timer moves to the next corner. */
export function tick() {
  return play([
    { freq: 880, to: 660, dur: 0.06, gain: 0.1, type: 'triangle', attack: 0.003 },
  ]);
}

/** A gentle "done": a fun tile, a step tick, a timer that finished. */
export function done() {
  return play([
    { freq: 587.33, dur: 0.14, gain: 0.16, type: 'triangle' },
    { freq: 880, at: 0.11, dur: 0.34, gain: 0.18, type: 'triangle' },
  ]);
}

const SOUNDS = { coin, fanfare, chime, tick, done };

/** Play a sound by name: sound('coin'). Unknown names do nothing. */
export function sound(name) {
  const fn = SOUNDS[name];
  return fn ? fn() : false;
}

/** A short buzz where the device offers one. Quiet when sound is off. buzz(80) or buzz([60, 40, 60]). */
export function buzz(pattern) {
  if (!enabled) return false;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      return navigator.vibrate(pattern === undefined ? 60 : pattern);
    }
  } catch (err) { /* not offered */ }
  return false;
}

// Unlock on the first tap or key press.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const types = ['pointerdown', 'touchend', 'keydown', 'click'];
  const first = () => {
    if (!enabled || unlocked) return;
    if (unlock()) for (const t of types) window.removeEventListener(t, first, true);
  };
  for (const t of types) window.addEventListener(t, first, { capture: true, passive: true });
}
