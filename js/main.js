// Louis Task: the shell.
// Creates the app object, owns routing, the once-a-minute tick, the idle lock,
// "Grown-up is here" preview, the theme and sound settings, and the service worker.
// Views are loaded one by one with import() inside try/catch, so a broken or
// missing view shows a friendly card instead of stopping the app.

import * as ui from './ui.js';
import * as audio from './audio.js';
import * as install from './install.js';
import { initUpdates } from './update.js';
import { createOpens } from './opens.js';

const THEMES = ['lagoon', 'mint', 'deepsea'];
const IDLE_LOCK_MS = 2 * 60 * 1000;      // the grown-up area locks after 2 minutes idle
const PREVIEW_MS = 10 * 60 * 1000;       // "Grown-up is here" lasts 10 minutes
const NIGHT_OPEN_MS = 5 * 60 * 1000;     // during Goodnight a grown-up opens the app for 5 minutes
const PREVIEW_KEY = 'louis-task:preview';
const PASS_KEY = 'louis-task:pass';      // the grown-up area stays open while a grown-up goes from one child to another
const PASS_MS = 20 * 1000;
const ASK_AGAIN_MS = 10 * 60 * 1000;     // out of sight for this long: somebody else may have picked the device up
const OTHERS_MS = 5 * 60 * 1000;         // how often the children who are not on the screen are synced

// Route name -> the view file in js/views/ and the area it belongs to.
const ROUTES = {
  'today': { view: 'today', area: 'child' },
  'pet': { view: 'pet', area: 'child' },
  'shop': { view: 'shop', area: 'child' },
  'coins': { view: 'coins', area: 'child' },
  'goals': { view: 'goals', area: 'child' },
  'timer': { view: 'timer', area: 'child' },
  'welcome': { view: 'welcome', area: 'child' },
  'who': { view: 'who', area: 'child' },
  'setup': { view: 'setup', area: 'grownup' },
  'pin': { view: 'pinpad', area: 'grownup' },
  'parent': { view: 'parent-home', area: 'grownup' },
  'parent/week': { view: 'parent-week', area: 'grownup' },
  'parent/tasks': { view: 'parent-tasks', area: 'grownup' },
  'parent/rewards': { view: 'parent-rewards', area: 'grownup' },
  'parent/goals': { view: 'parent-goals', area: 'grownup' },
  'parent/settings': { view: 'parent-settings', area: 'grownup' },
};
const CHILD_TABS = ['today', 'pet', 'shop'];

const root = document.getElementById('app');
const bannerRegion = document.getElementById('app-banners');
const html = document.documentElement;

let engine = null;                 // { time, rules, store, kids }
let asking = false;                // several children: "Who is here?" comes first
let hiddenAt = 0;
let switching = false;
let lastPin = '';
let syncOthers = () => {};         // set once sync has loaded
let fxModule = null;               // js/fx.js once loaded
let lastActivity = Date.now();
let touched = false;                // has anybody tapped or typed since the page opened?
let holdUntil = 0;                 // keep the grown-up area open across a file chooser or print dialog
let cleanup = null;                // the current view's clean-up function
let renderSeq = 0;
let rendering = false;
let renderQueued = false;
let renderLoop = 0;
let pendingRender = false;
let shown = null;                  // what is on screen now: { name, view, area, params, wanted }
let lastSig = '';
let minuteTimer = null;
const viewCache = new Map();

const lockState = { unlocked: false, preview: false, previewEndsAt: 0 };

// ---------------------------------------------------------------------------
// The app object: the one thing every screen is given
// ---------------------------------------------------------------------------

const app = {
  state: null,
  route: { name: 'today', params: {}, wanted: 'today', hash: '' },
  mem: {},                          // scratch space for views that lasts until the page is closed (which tab, which step)
  storage: { fresh: false, notes: [], error: null, saveError: null },
  sync: null,                       // js/sync.js once loaded; it does nothing until a grown-up switches it on
  version: '1',

  now() {
    return new Date();
  },

  /**
   * Change the state. fn(state) mutates it and returns the engine's result; the state is then
   * saved, the current view is drawn again and the result is returned.
   * commit(fn, { silent: true }) saves without drawing again; { itself: true }: the app does it, not he. fn may be async.
   */
  commit(fn, opts) {
    const wasSetUp = isSetUp();
    const before = hisDeeds();
    let result;
    try {
      result = fn(app.state);
      const more = hisDeeds() - before;
      if (more && !lockState.unlocked && !(opts && opts.itself)) opens.did(more);
    } catch (err) {
      console.error('[app] commit failed', err);
      afterCommit(wasSetUp, opts);
      return { ok: false, error: 'exception', message: 'That did not work. Please try again.' };
    }
    if (result && typeof result.then === 'function') {
      return result.then((value) => {
        afterCommit(wasSetUp, opts);
        return value;
      }, (err) => {
        console.error('[app] commit failed', err);
        afterCommit(wasSetUp, opts);
        return { ok: false, error: 'exception', message: 'That did not work. Please try again.' };
      });
    }
    afterCommit(wasSetUp, opts);
    return result;
  },

  /** Asks Lichess now -> a promise of { day: games }, or null when no name is filled in. */
  chessNow: () => lookForChess(true),

  /** Swap the whole state document (backup import, undo of an import, start fresh). Saves and draws again. */
  replaceState(next) {
    if (!next || typeof next !== 'object') return { ok: false, error: 'no-state', message: 'There was nothing to load.' };
    app.state = next;
    runTick();
    const saved = persist();
    applySettings();
    render();
    return saved;
  },

  /** Go to a screen: go('#/pet'), go('#/timer?task=brush-am'), go('#/today', { replace: true }). */
  go(hash, opts) {
    const target = normaliseHash(hash);
    if (target === location.hash) {
      render();
      return;
    }
    if (opts && opts.replace) {
      replaceHash(target);
      render();
    } else {
      location.hash = target;
    }
  },

  /** Build a hash: href('timer', { task: 'brush-am' }) -> '#/timer?task=brush-am'. */
  href(name, params) {
    const query = new URLSearchParams();
    for (const key of Object.keys(params || {})) {
      const v = params[key];
      if (v !== null && v !== undefined && v !== '') query.set(key, String(v));
    }
    const q = query.toString();
    return '#/' + String(name || 'today').replace(/^#?\/?/, '') + (q ? '?' + q : '');
  },

  /** Draw the current view again. */
  rerender() {
    render();
  },

  parent: {
    get unlocked() { return lockState.unlocked; },
    get preview() { return lockState.preview; },
    get previewEndsAt() { return lockState.previewEndsAt ? new Date(lockState.previewEndsAt) : null; },

    /** The PIN pad calls this after a correct PIN. Goes on to the route that was asked for. */
    unlock(next) {
      lockState.unlocked = true;
      opens.grownup();
      touch();
      if (lockState.preview) setPreview(false);
      const r = app.route || {};
      if (r.name === 'pin') {
        const target = safeNext(next || (r.params && r.params.next));
        if (target === location.hash) render();
        else app.go(target, { replace: true });
      } else {
        render();
      }
    },

    /** Lock the grown-up area now. */
    lock() {
      if (!lockState.unlocked) return;
      lockState.unlocked = false;
      holdUntil = 0;
      ui.closeAll();
      if (shown && shown.area === 'grownup') render();
    },

    /**
     * "Grown-up is here": child screens for 10 minutes, even during Goodnight and outside shop hours. Needs the area unlocked.
     * startPreview({ short: true }) is "Open for 5 minutes", offered during Goodnight.
     */
    startPreview(opts) {
      if (!lockState.unlocked) return false;
      lockState.unlocked = false;
      setPreview(true, opts && opts.short ? NIGHT_OPEN_MS : PREVIEW_MS);
      ui.closeAll();
      if (location.hash === '#/today') render();
      else app.go('#/today');
      return true;
    },

    /** End "Grown-up is here" (the Finish button on the banner). */
    endPreview() {
      if (!lockState.preview) return;
      setPreview(false);
      // A timer that is still going may finish: it is the one thing left on the screen.
      if (isNight() && engine.rules.startedAtNight(app.state) && shown && shown.area === 'child') replaceHash('#/timer');
      render();
    },

    /** Keep the area unlocked while a file chooser or print dialog hides the page (ui.pickFile and ui.printArea call this). */
    holdOpen(seconds) {
      holdUntil = Date.now() + Math.max(1, Number(seconds) || 120) * 1000;
    },

    /** The file chooser or print dialog has closed: the usual locks apply again. */
    releaseHold() {
      holdUntil = 0;
      touch();
    },

    /** Count as activity (restarts the 2-minute idle lock). */
    touch() {
      touch();
    },
  },

  /** The coin moment. Views pass the events an engine call returned. */
  celebrate(events, opts) {
    if (!Array.isArray(events) || !events.length) return;
    if (shown && shown.area === 'child' && isNight() && !lockState.preview) return;      // nothing moves at night
    const run = (mod) => {
      try {
        if (mod && typeof mod.celebrate === 'function') mod.celebrate(app, events, opts);
      } catch (err) {
        console.error('[app] celebrate failed', err);
      }
    };
    if (fxModule) run(fxModule);
    else loadFx().then(run);
  },

  /** A short message at the bottom of the screen. */
  toast(text, opts) {
    return ui.toast(text, opts);
  },

  /** { balance, pending, lifetime } from the engine; never throws. */
  wallet() {
    try {
      const w = engine.rules.wallet(app.state);
      return { balance: Number(w.balance) || 0, pending: Number(w.pending) || 0, lifetime: Number(w.lifetime) || 0 };
    } catch (err) {
      return { balance: 0, pending: 0, lifetime: 0 };
    }
  },

  /** What is waiting for a grown-up: { approvals, tickets, wishes, total }. The key badge shows total. */
  waiting() {
    return engine.kids.waitingIn(app.state);
  },

  /** The children on this device (kids.js). */
  kids: {
    /** Those who can be chosen: [{ id, as, here, name, pet, waiting, ... }]. */
    list: () => engine.kids.ready(app.state, app.now()),
    /** Also those whose setup is not finished. */
    all: () => engine.kids.all(app.state, app.now()),
    several: () => engine.kids.ready(app.state, app.now()).length > 1,
    /** Is the child on the screen a further one, whose setup is not finished yet? */
    adding: () => !isSetUp() && engine.kids.ready(app.state, app.now()).length > 0,
    asks: () => engine.kids.asks(),
    setAsk: (on) => engine.kids.setAsk(on),
    setAs: (kid, as) => engine.kids.setAs(kid, as),
    setJoin: (kid, on) => engine.kids.setJoin(kid, on),
    asOf: (kid) => engine.kids.asOf(kid),
    newId: () => engine.kids.newId(),
    removed: () => engine.kids.removed().length,
    syncKey: () => engine.kids.syncKey(),
    shareSyncKey: (key) => engine.kids.shareSyncKey(key),
    /** The sync of any child on this device: the live one for the child on the screen. */
    syncOf: (kid) => (kid === engine.kids.id() ? app.sync : app.syncFor(kid)),

    /** Another child's document, only to look at. */
    stateOf: (kid) => engine.kids.open(kid, app.now()).state,

    /** The one who is here now. Another child's page is loaded afresh, so nothing of the last one is left on it. */
    async choose(kid, opts) {
      if (switching) return false;
      if (kid === engine.kids.id()) {
        asking = false;
        engine.kids.arrived();
        app.go('#/today');
        return true;
      }
      if (app.storage.saveError) {
        ui.toast('This device cannot save right now. Ask a grown-up.');
        return false;
      }
      switching = true;
      const grownup = lockState.unlocked && !!(opts && opts.grownup);
      root.inert = true;
      ui.closeAll();
      if (app.sync) await Promise.race([app.sync.flush(), new Promise((done) => { setTimeout(done, 2000); })]);
      engine.kids.choose(kid);
      try {
        if (grownup) sessionStorage.setItem(PASS_KEY, kid + '|' + Date.now());
      } catch (err) { /* then the PIN is asked for again */ }
      replaceHash(grownup ? (opts.to || '#/parent') : '#/today');
      location.reload();
      return true;
    },

    /** One more child: its setup starts at once. Grown-ups only. */
    add() {
      if (!lockState.unlocked) return { ok: false };
      const made = engine.kids.begin(app.state, app.now());
      if (made.ok) app.kids.choose(made.id, { grownup: true, to: '#/setup' });
      return made;
    },

    /** Setup of one more child is given up: back to the others. */
    cancel() {
      const others = app.kids.list().filter((k) => !k.here);
      const back = others.find((k) => k.id === engine.kids.openId()) || others[0];
      if (!back) return;
      const draft = engine.kids.isDraft();
      app.kids.choose(back.id, { grownup: true, to: '#/parent/settings' });      // still unlocked, unless it was left alone
      if (draft) engine.kids.dropDraft();
    },

    /** Takes a child off this device. Grown-ups only. */
    remove(kid) {
      if (!lockState.unlocked) return { ok: false };
      const gone = engine.kids.remove(kid);
      if (gone.ok && kid === engine.kids.id()) {
        app.state = null;                           // nothing may save it again
        if (app.sync) app.sync = null;
        switching = true;
        engine.kids.choose(gone.next);
        try { sessionStorage.setItem(PASS_KEY, gone.next + '|' + Date.now()); } catch (err) { /* the PIN again, then */ }
        replaceHash('#/parent/settings');
        location.reload();
      }
      return gone;
    },

    /** Children taken off this device before come back from the shared store. */
    bringBack() {
      engine.kids.forgive();
      return app.sync ? app.sync.now() : Promise.resolve(false);
    },
  },
};

// ---------------------------------------------------------------------------
// Saving, settings, ticking
// ---------------------------------------------------------------------------

function isSetUp() {
  return !!(app.state && app.state.meta && app.state.meta.setupDone);
}

/** Saves the state. `quiet`: the sync itself is saving, so there is nothing new to share. */
function persist(quiet) {
  if (!app.state) return { ok: false, error: 'removed' };
  let res;
  try {
    res = engine.store.save(app.state);
  } catch (err) {
    res = { ok: false, error: String((err && err.message) || err) };
  }
  if (res && res.error === 'full' && app.sync && app.sync.makeRoom()) res = engine.store.save(app.state);
  if (!res || res.ok === false) {
    const first = !app.storage.saveError;
    app.storage.saveError = (res && res.error) || 'save-failed';
    if (first) console.warn('[app] could not save', app.storage.saveError);
    return { ok: false, error: app.storage.saveError };
  }
  app.storage.saveError = null;
  const pin = JSON.stringify(app.state.pin || null);
  if (pin !== lastPin) {
    if (lastPin) engine.kids.sharePin(app.state.pin);
    lastPin = pin;
  }
  if (isSetUp() && engine.kids.isDraft()) joined();
  if (!quiet && app.sync) app.sync.changed();
  return { ok: true };
}

/** One more child is set up: it is on the list now, and syncs when the others do. */
function joined() {
  const kid = engine.kids.id();
  engine.kids.keep(kid);
  if (!engine.kids.syncKey()) return;
  engine.kids.setJoin(kid, true);
  setTimeout(() => join(kid), 0);
}

/** Shares a child who is new here, if there is a connection. Otherwise it is tried again later. */
async function join(kid) {
  const key = engine.kids.syncKey();
  const sync = key && app.sync && app.kids.syncOf(kid);
  if (!sync) return;
  const done = sync.isOn() ? { ok: true } : await sync.connect(key, 'mine');
  if (done.ok) engine.kids.setJoin(kid, false);
}

function afterCommit(wasSetUp, opts) {
  persist();
  applySettings();
  if (!wasSetUp && isSetUp()) {
    // Setup has just finished: the grown-up is at the device, so keep the area open for them.
    lockState.unlocked = true;
    opens.grownup();
    touch();
    askToPersist();
  }
  if (opts && opts.silent) updateBanners();
  else render();
}

function askToPersist() {
  try {
    const p = engine.store.askToPersist && engine.store.askToPersist();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (err) { /* not offered here */ }
}

function applySettings() {
  const settings = (app.state && app.state.settings) || {};
  const theme = THEMES.includes(settings.theme) ? settings.theme : 'lagoon';
  if (html.dataset.theme !== theme) html.dataset.theme = theme;
  if (settings.reduceMotion) html.dataset.motion = 'reduce';
  else delete html.dataset.motion;
  audio.setEnabled(settings.sound !== false);
  syncChromeColour();
}

function syncChromeColour() {
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const cs = getComputedStyle(html);
    let name = '--bar-bg';
    if (html.dataset.page === 'night') name = '--night-bg';
    else if (html.dataset.page === 'parent') name = '--parent-bar';
    else if (html.dataset.page === 'bare') name = '--bg';
    let colour = cs.getPropertyValue(name).trim();
    if (html.classList.contains('has-banner')) colour = cs.getPropertyValue('--teal-deep').trim();
    if (colour && meta.getAttribute('content') !== colour) meta.setAttribute('content', colour);
  } catch (err) { /* cosmetic only */ }
}

/** rules.tick(): new day, clock rule, automatic approval, coin changes, timers that Goodnight ends. Returns true when the state changed. */
function runTick() {
  let before = '';
  try { before = JSON.stringify(app.state); } catch (err) { /* compare nothing */ }
  try {
    const result = engine.rules.tick(app.state, app.now());
    if (result && result.newDay) openOnToday();
  } catch (err) {
    console.error('[app] tick failed', err);
  }
  let after = '';
  try { after = JSON.stringify(app.state); } catch (err) { /* compare nothing */ }
  if (after !== before) {
    persist();
    return true;
  }
  return false;
}

/**
 * A new day opens on Today, where the Last night strip and the morning delivery are, whichever child screen
 * was left open the evening before. Only the address changes here; the next draw follows it.
 */
function openOnToday() {
  if (!isSetUp()) return;
  const wanted = parseHash(location.hash);
  const def = ROUTES[wanted.name];
  if (!def || def.area !== 'child' || wanted.name === 'today' || wanted.name === 'welcome') return;
  if (shown && shown.area !== 'child') return;
  replaceHash('#/today');
}

function isNight(now) {
  try {
    return !!engine.time.isGoodnight(app.state.settings, now || app.now());
  } catch (err) {
    return false;
  }
}

/** A short string that changes when the day, the part of the day, Goodnight or shop hours change. */
function timeSignature() {
  const now = app.now();
  const bits = [];
  try { bits.push(engine.rules.today(app.state, now)); } catch (err) { bits.push('?'); }
  try { bits.push(engine.time.partAt(app.state.settings, now)); } catch (err) { bits.push('?'); }
  try { bits.push(engine.time.shopIsOpen(app.state.settings, now) ? 'open' : 'shut'); } catch (err) { bits.push('?'); }
  bits.push(isNight(now) ? 'night' : 'day');
  return bits.join('|');
}

/** Re-read storage (another tab may have saved). Returns true when the state was replaced. */
function syncFromStorage() {
  if (app.storage.saveError) return false;       // a failed save keeps the state in memory
  let loaded;
  try {
    loaded = engine.store.load();
  } catch (err) {
    return false;
  }
  if (!loaded || !loaded.state || loaded.error) return false;
  if (loaded.fresh && isSetUp() && !engine.kids.has(engine.kids.id())) {
    location.reload();                           // this child was taken off the device in another window
    return false;
  }
  if (loaded.fresh && isSetUp()) {
    // Storage was emptied while the app was open. Keep what we have and write it back.
    persist();
    return false;
  }
  let same = false;
  try { same = JSON.stringify(loaded.state) === JSON.stringify(app.state); } catch (err) { same = false; }
  if (same) return false;
  app.state = loaded.state;
  return true;
}

// How often he opens the app himself (opens.js).
const opens = createOpens({
  counts: install.isIpad(),
  kid: () => engine.kids.id(),
  now: () => Date.now(),
  busy: () => !!(app.state && app.state.timer),
  his: () => opensHis(),
  here: () => lockState.unlocked || lockState.preview,
  count: (useful) => {
    const result = app.commit((state) => engine.rules.countOpen(state, { useful, now: app.now() }), { silent: true });
    if (!result.ok || useful) return result;
    if (leaving) unsaid = result;                        // he is told when he comes back
    else sayOpen(result);
    return result;
  },
  back: (counted, kid) => {
    const undo = (state) => engine.rules.uncountOpen(state, { ...counted, now: app.now() });
    if (counted.ledgerId && !lockState.unlocked) app.toast('Your coin is back: this time you did something.', { ms: 6000 });
    if (kid === engine.kids.id()) app.commit(undo, { silent: true });
    else if (engine.kids.has(kid)) engine.kids.open(kid, app.now()).write(undo);
  },
});
/** What he has done so far, to see whether an opening was a useful one. */
function hisDeeds() {
  try { return isSetUp() ? engine.rules.deeds(app.state, app.now()) : 0; } catch (err) { return 0; }
}

/** Is one of his screens on, with no grown-up at it? */
function opensHis() {
  return !!(document.visibilityState === 'visible' || leaving) && !switching && !!app.state && isSetUp() && !!app.state.meta.welcomeDone
    && !lockState.unlocked && !!shown && shown.area === 'child' && !['who', 'goodnight', 'welcome'].includes(shown.name);
}
let leaving = false;
let unsaid = null;

/** Tells him about his last free opening, and about each one that cost a coin. */
function sayOpen(result) {
  if (result.charged) {
    timeRender(false);
    app.toast('You opened the app ' + result.n + ' times today just to look. That was 1 coin. Do a task or feed your monster, and it comes back.', { ms: 9000 });
  } else if (result.n === engine.rules.opensOn(app.state, result.day).free) {
    app.toast('That was your last free look today. Opening the app to do a task is always free.', { ms: 8000 });
  }
}

function touch() {
  lastActivity = Date.now();
}

/** A tap or a key on the page: the file chooser or print dialog (if there was one) is over, so its extra time ends. */
function onActivity() {
  touched = true;
  holdUntil = 0;
  touch();
}

function checkDeadlines() {
  const t = Date.now();
  if (lockState.unlocked && t - lastActivity >= IDLE_LOCK_MS && t >= holdUntil) app.parent.lock();
  if (lockState.preview && t >= lockState.previewEndsAt) app.parent.endPreview();
}

function setPreview(on, ms) {
  lockState.preview = !!on;
  lockState.previewEndsAt = on ? Date.now() + ms : 0;
  try {
    if (on) sessionStorage.setItem(PREVIEW_KEY, String(lockState.previewEndsAt));
    else sessionStorage.removeItem(PREVIEW_KEY);
  } catch (err) { /* only a convenience */ }
}

function restorePreview() {
  try {
    const until = Number(sessionStorage.getItem(PREVIEW_KEY));
    if (until && until > Date.now() && until - Date.now() <= PREVIEW_MS) {
      lockState.preview = true;
      lockState.previewEndsAt = until;
    } else {
      sessionStorage.removeItem(PREVIEW_KEY);
    }
  } catch (err) { /* only a convenience */ }
}

/** A grown-up has just come here from another child's pages: the PIN is not asked for again. */
function restorePass() {
  try {
    const [kid, at] = String(sessionStorage.getItem(PASS_KEY)).split('|');
    sessionStorage.removeItem(PASS_KEY);
    const age = Date.now() - Number(at);
    if (kid === engine.kids.id() && age >= -1000 && age < PASS_MS) lockState.unlocked = true;
  } catch (err) { /* then the PIN is asked for */ }
}

/** True when a draw now would wipe what someone is typing. */
function someoneIsBusy() {
  const a = document.activeElement;
  if (a && root.contains(a)) {
    const tag = a.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range'].includes(a.type)) return true;
  }
  return !!(shown && shown.area === 'grownup' && ui.hasOpenLayer());
}

/** Draw again because time moved on. Waits while someone is typing, unless it must happen now. */
function timeRender(mustNow) {
  if (!mustNow && someoneIsBusy()) {
    pendingRender = true;
    return;
  }
  pendingRender = false;
  render();
}

/** Has he played on Lichess? (chess.js) Off until a grown-up fills in a name. */
let chess = null;
function lookForChess(force) {
  const on = app.state && app.state.settings.chess;
  if (!on || !isSetUp() || (!force && document.visibilityState !== 'visible')) return Promise.resolve(null);
  if (!chess) {
    chess = import('./chess.js').then((mod) => mod.watchChess({
      get: () => ({ ...(app.state.settings.chess || {}), need: (day) => engine.rules.wantsChess(app.state, day) }),
      played: (days) => {
        app.commit((state) => days.map((day) => engine.rules.chessPlayed(state, { day, now: app.now() })).pop(), { silent: true, itself: true });
        if (!shown || shown.name !== 'pin') timeRender(false);          // half a PIN, or half a word, is not wiped
      },
      now: () => app.now(),
      fetch: (url, options) => window.fetch(url, options),
    }));
    chess.catch(() => { chess = null; });
  }
  const job = chess.then((watch) => watch.look(force));
  return force ? job : job.catch((err) => { console.info('[app] Lichess did not answer', err && err.message); return null; });
}

/**
 * How many games and puzzles his Lichess page shows, for the count beside a chess goal (goals.js): asked once a day,
 * after the look for today's game, and only while such a goal is there.
 */
let totalsTried = 0;
async function lookForTotals() {
  const names = app.state && app.state.settings.chess && app.state.settings.chess.names;
  const goals = app.state && app.state.goals;
  if (!names || !names.length || !isSetUp() || document.visibilityState !== 'visible') return;
  if (!goals.list.some((g) => g.taskId === 'chess')) return;
  const who = names.map((x) => x.toLowerCase()).sort().join(',');
  const today = engine.rules.today(app.state, app.now());
  if (goals.lichess && goals.lichess.for === who && goals.lichess.on === today) return;
  if (Date.now() - totalsTried < 60 * 60 * 1000) return;
  totalsTried = Date.now();
  try {
    const [mod, goalsMod] = await Promise.all([import('./chess.js'), import('./goals.js')]);
    const totals = await mod.fetchTotals(names, (url, options) => window.fetch(url, options));
    app.commit((state) => goalsMod.setLichess(state, { names, ...totals, now: app.now() }), { silent: true, itself: true });
    if (shown && shown.name === 'goals') timeRender(false);
  } catch (err) {
    console.info('[app] Lichess did not answer', err && err.message);
  }
}

/** First what the other devices have to say (sync): a grown-up may have undone the card there. */
function chessAfterSync() {
  Promise.resolve(app.sync ? app.sync.visible() : null).then(() => lookForChess()).then(() => lookForTotals());
}

function onMinute() {
  const wasNight = lastSig.endsWith('|night');
  const changed = runTick();
  checkDeadlines();
  const sig = timeSignature();
  const onChildPage = !!(shown && shown.area === 'child');
  const nightBegan = !wasNight && sig.endsWith('|night') && onChildPage && !lockState.preview;
  // Grown-up pages only draw again when the tick changed something (they do not depend on the part of the day).
  if (changed || pendingRender || (sig !== lastSig && onChildPage)) timeRender(nightBegan);
  scheduleMinute();
  lookForChess().then(() => lookForTotals());
}

function scheduleMinute() {
  if (minuteTimer) clearTimeout(minuteTimer);
  const wait = 60000 - (Date.now() % 60000) + 300;      // just after the next minute begins
  minuteTimer = setTimeout(onMinute, wait);
}

/** Is he still busy with a timer? One that ended long ago says nothing about who is here now. */
function timerGoes() {
  const t = engine.rules.timerView(app.state, app.now());
  if (!t) return false;
  if (t.type === 'focus') return t.phase !== 'late';
  return t.elapsed * 1000 < (t.type === 'music' ? t.fullAt : t.total) * 1000 + ASK_AGAIN_MS;
}

function onVisible() {
  if (!app.state) return;
  const longAway = !!hiddenAt && Date.now() - hiddenAt >= ASK_AGAIN_MS;
  const stale = !!hiddenAt && Date.now() - hiddenAt >= 60000;      // timers of the page stood still while the device slept
  hiddenAt = 0;
  if (holdUntil) {
    // Back from a file chooser or the print dialog: that counts as activity, but only inside the time
    // that was asked for. Coming back any later is an ordinary return, and the idle lock applies.
    const inTime = Date.now() < holdUntil;
    holdUntil = 0;
    if (inTime) touch();
  }
  checkDeadlines();                        // is a grown-up still at it?
  opens.visible();                         // before the tick, which may end a timer
  const wasNight = lastSig.endsWith('|night');
  const replaced = syncFromStorage();
  const changed = runTick();
  checkDeadlines();
  // After the tick, which ends a timer that was forgotten. On a grown-ups' page (locked by now) it comes when they leave it.
  if (longAway && !asking && isSetUp() && app.state.meta.welcomeDone && !lockState.unlocked && !timerGoes()
    && engine.kids.asks() && app.kids.several()) {
    asking = true;
    pendingRender = true;
  }
  if (replaced) applySettings();
  const sig = timeSignature();
  const onChildPage = !!(shown && shown.area === 'child');
  const nightBegan = !wasNight && sig.endsWith('|night') && onChildPage && !lockState.preview;
  if (replaced || changed || pendingRender || ((stale || sig !== lastSig) && onChildPage)) timeRender(nightBegan || replaced);
  scheduleMinute();
  const told = unsaid;
  unsaid = null;
  if (told && opensHis()) sayOpen(told);
  else if (told && told.charged) pendingRender = true;
  chessAfterSync();
  syncOthers();
}

function onHidden() {
  if (!app.state) return;
  if (!hiddenAt) {
    leaving = true;
    opens.hidden();
    leaving = false;
  }
  hiddenAt = Date.now();
  if (lockState.unlocked && Date.now() >= holdUntil) app.parent.lock();
  if (app.sync) app.sync.hidden();
}

// ---------------------------------------------------------------------------
// Sync between devices (off until a grown-up switches it on)
// ---------------------------------------------------------------------------

function startSync(mod) {
  const { kids } = engine;
  const common = {
    store: mod.storeOf(location),
    now: () => app.now(),
    fetch: (url, options) => window.fetch(url, options),
  };

  /**
   * The sync of a child who is not on the screen. It does one thing when asked and then rests: whatever could not be
   * done now is done the next time. `made`: a new document for a child found in the shared store.
   */
  app.syncFor = (kid, as, made) => {
    const doc = kids.open(kid, app.now(), made);
    return mod.createSync({
      ...common,
      kid: () => ({ key: kids.keyOf(kid), as: as || kids.asOf(kid) }),
      state: () => doc.state,
      write: (fn) => doc.write(fn),
      shown: () => {},
      wait: (fn, ms) => {
        if (ms > 1500) return () => {};
        const id = setTimeout(fn, ms);
        return () => clearTimeout(id);
      },
    });
  };

  // Children who are in the shared store but not on this device yet: they come here by themselves.
  // Two windows of the app take turns, so nobody comes twice.
  const family = (names) => {
    if (!app.sync || !app.sync.key() || !kids.unknown(names).length) return Promise.resolve();
    return navigator.locks ? navigator.locks.request('louis-task-family', () => fetchKids(names)) : fetchKids(names);
  };
  let finding = false;
  const fetchKids = async (names) => {
    const key = app.sync && app.sync.key();
    if (finding || !key) return;
    finding = true;
    let found = false;
    try {
      for (const as of kids.unknown(names)) {
        const kid = kids.newId();
        const made = kids.blank(app.state, app.now());
        const done = await app.syncFor(kid, as, made).connect(key, 'theirs');
        if (done.ok && made.meta.setupDone && kids.unknown([as]).length) {
          kids.keep(kid, as);
          found = true;
        } else {
          kids.open(kid, app.now(), made).drop();
        }
      }
    } finally {
      finding = false;
    }
    if (!found) return;
    timeRender(false);
    document.dispatchEvent(new CustomEvent('lt-sync'));
  };

  let othersAt = -Infinity;
  let othersBusy = false;
  syncOthers = async (force) => {
    if (othersBusy || !app.state || (!force && performance.now() - othersAt < 60000)) return;
    othersBusy = true;
    othersAt = performance.now();
    const before = JSON.stringify(app.kids.all());
    try {
      for (const kid of kids.all(app.state, app.now())) {
        if (kid.join) await join(kid.id);
        else if (!kid.here && kid.ready) await app.syncFor(kid.id).now();
      }
    } catch (err) {
      console.warn('[app] the other children did not sync', err);
    } finally {
      othersBusy = false;
    }
    if (app.state && shown && shown.area === 'grownup' && JSON.stringify(app.kids.all()) !== before) timeRender(false);
  };

  app.sync = mod.createSync({
    ...common,
    kid: () => ({ key: kids.keyOf(kids.id()), as: kids.asOf(kids.id()) }),
    state: () => app.state,
    family: (names) => { family(names).catch((err) => console.warn('[app] a child could not be fetched', err)); },
    wait: (fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
    write: (fn) => {
      fn(app.state);
      return persist(true).ok;
    },
    shown: (changed) => {
      if (changed) {
        runTick();
        applySettings();
        timeRender(false);
      }
      document.dispatchEvent(new CustomEvent('lt-sync'));
      if (app.sync && app.sync.status().kind === 'old' && navigator.serviceWorker) {
        navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => { /* another time */ });
      }
    },
  });
  setInterval(() => { if (document.visibilityState === 'visible' && app.sync) app.sync.look(); }, 15000);
  setInterval(() => { if (document.visibilityState === 'visible') syncOthers(); }, OTHERS_MS);
  app.sync.now().then(() => syncOthers());
}

// ---------------------------------------------------------------------------
// A focus timer that chimes while another child screen is open
// ---------------------------------------------------------------------------

// Today and the timer screen chime for themselves. On My Pet, Shop and My coins the shell does it,
// once for each timer, and says where the timer is. It asks the engine every second and changes nothing.
function watchFocusTimer() {
  const timer = app.state && app.state.timer;
  if (!timer || timer.type !== 'focus') return;
  if (!shown || shown.area !== 'child' || ['today', 'timer', 'goodnight', 'welcome'].includes(shown.name)) return;
  let view = null;
  try {
    view = engine.rules.timerView(app.state, app.now());
  } catch (err) {
    view = null;
  }
  if (!view || view.type !== 'focus' || view.phase !== 'chime') return;
  const mem = app.mem.timer || (app.mem.timer = {});
  if (mem.chimes && mem.chimes.key === view.startedAt) return;        // it has chimed already
  mem.chimes = { key: view.startedAt, n: 1 };                        // Today and the timer screen will not chime again for it
  audio.chime();
  audio.buzz([200, 120, 200]);
  ui.toast('Time to look far away. Your timer is on Today.', { ms: 6000 });
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

function normaliseHash(hash) {
  let s = String(hash || '').trim();
  if (!s) return '#/today';
  if (s[0] !== '#') s = '#' + (s[0] === '/' ? s : '/' + s);
  if (s === '#' || s === '#/') return '#/today';
  if (s[1] !== '/') s = '#/' + s.slice(1);
  return s;
}

function parseHash(hash) {
  let s = String(hash || '').replace(/^#\/?/, '');
  let query = '';
  const q = s.indexOf('?');
  if (q >= 0) {
    query = s.slice(q + 1);
    s = s.slice(0, q);
  }
  s = s.replace(/\/+$/, '');
  const params = {};
  try {
    new URLSearchParams(query).forEach((v, k) => { params[k] = v; });
  } catch (err) { /* no query */ }
  let name = s || 'today';
  if (!ROUTES[name]) {
    // '#/timer/brush-am' -> timer with params.id = 'brush-am'
    const parts = name.split('/');
    const two = parts.slice(0, 2).join('/');
    if (ROUTES[two]) {
      if (parts.length > 2 && params.id === undefined) params.id = decodeURIComponent(parts.slice(2).join('/'));
      name = two;
    } else if (ROUTES[parts[0]]) {
      if (params.id === undefined) params.id = decodeURIComponent(parts.slice(1).join('/'));
      name = parts[0];
    }
  }
  return { name, params };
}

function replaceHash(hash) {
  try {
    history.replaceState(history.state, '', hash);
  } catch (err) {
    location.hash = hash;
  }
}

/** Where to go after the PIN: only ever a grown-up page. */
function safeNext(next) {
  const target = typeof next === 'string' && next.startsWith('#/') ? next : '#/parent';
  const r = parseHash(target);
  const def = ROUTES[r.name];
  if (!def || def.area !== 'grownup' || r.name === 'pin') return '#/parent';
  return target;
}

/** Apply the routing rules to the address and say what to show. */
function resolve(depth) {
  const wanted = parseHash(location.hash);
  const meta = (app.state && app.state.meta) || {};
  const again = () => ((depth || 0) < 4 ? resolve((depth || 0) + 1) : { name: 'today', view: 'today', area: 'child', params: {}, wanted: 'today' });

  // 1. Setup first.
  if (!meta.setupDone) {
    // One more child on a device that is in use: a grown-up's work, so once the area has locked the PIN comes first.
    if (!lockState.unlocked && app.kids.adding()) {
      return { name: 'pin', view: 'pinpad', area: 'grownup', params: { next: '#/setup' }, wanted: 'setup' };
    }
    if (wanted.name !== 'setup') replaceHash('#/setup');
    return { name: 'setup', view: 'setup', area: 'grownup', params: wanted.name === 'setup' ? wanted.params : {}, wanted: 'setup' };
  }

  const def = ROUTES[wanted.name];
  if (!def) {
    replaceHash('#/today');
    return again();
  }

  // 2. Grown-up pages sit behind the PIN pad.
  if (def.area === 'grownup') {
    if (!lockState.unlocked) {
      const next = wanted.name === 'pin' ? safeNext(wanted.params.next) : safeNext(location.hash);
      return { name: 'pin', view: 'pinpad', area: 'grownup', params: Object.assign({}, wanted.params, { next }), wanted: wanted.name };
    }
    if (wanted.name === 'pin') {
      replaceHash(safeNext(wanted.params.next));
      return again();
    }
    return { name: wanted.name, view: def.view, area: 'grownup', params: wanted.params, wanted: wanted.name };
  }

  // Leaving for a child page locks the grown-up area.
  if (lockState.unlocked) {
    lockState.unlocked = false;
    holdUntil = 0;
  }

  // Several children: who is here? This comes before Goodnight, because their bedtimes may differ.
  const several = (asking || wanted.name === 'who') && app.kids.several();
  if (several && (wanted.name === 'who' || !lockState.preview)) {
    return { name: 'who', view: 'who', area: 'child', params: {}, wanted: 'who' };
  }
  if (wanted.name === 'who') {
    replaceHash('#/today');
    return again();
  }

  // 3. Goodnight: one still picture, unless a grown-up is here.
  if (isNight() && !lockState.preview) {
    const timer = app.state.timer;
    const allowed = engine.rules.startedAtNight(app.state);
    if (allowed && wanted.name === 'today') {
      replaceHash('#/timer');                        // back from the grown-ups' pages, or the app was opened again
      return again();
    }
    if (wanted.name === 'timer' && timer && (timer.type === 'brush' || allowed)) {
      // A brush timer that was already running is allowed to finish, and so is any timer he started while the app was open.
      return { name: 'timer', view: 'timer', area: 'child', params: wanted.params, wanted: 'timer' };
    }
    return { name: 'goodnight', view: 'goodnight', area: 'child', params: wanted.params, wanted: wanted.name };
  }

  // 4. The welcome comes before the other child pages.
  if (!meta.welcomeDone && wanted.name !== 'welcome') {
    replaceHash('#/welcome');
    return again();
  }

  return { name: wanted.name, view: def.view, area: 'child', params: wanted.params, wanted: wanted.name };
}

function loadView(name) {
  return import('./views/' + name + '.js').then((mod) => {
    viewCache.set(name, mod);
    return mod;
  });
}

function loadFx() {
  return import('./fx.js').then((mod) => {
    fxModule = mod;
    return mod;
  }, (err) => {
    console.error('[app] fx.js did not load', err);
    return null;
  });
}

function runCleanup() {
  const fn = cleanup;
  cleanup = null;
  if (typeof fn === 'function') {
    try {
      fn();
    } catch (err) {
      console.error('[app] view clean-up failed', err);
    }
  }
}

function render() {
  if (rendering) {
    renderQueued = true;
    return;
  }
  if (!app.state || !engine || switching) return;
  const target = resolve();
  const seq = ++renderSeq;
  const cached = viewCache.get(target.view);
  if (cached) {
    paint(target, cached, null, seq);
    return;
  }
  loadView(target.view).then(
    (mod) => { if (seq === renderSeq) paint(target, mod, null, seq); },
    (err) => { if (seq === renderSeq) paint(target, null, err, seq); }
  );
}

function focusKey(el) {
  if (!el || !root.contains(el)) return null;
  if (el.id) return '#' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id);
  if (el.dataset && el.dataset.key) return '[data-key="' + String(el.dataset.key).replace(/"/g, '') + '"]';
  if (el.dataset && el.dataset.tab) return '[data-tab="' + String(el.dataset.tab).replace(/"/g, '') + '"]';
  return null;
}

function paint(target, mod, loadError, seq) {
  rendering = true;
  try {
    paintNow(target, mod, loadError, seq);
  } catch (err) {
    console.error('[app] drawing failed', err);
  } finally {
    rendering = false;
  }
  if (!html.dataset.started) markStarted();
  if (renderQueued) {
    renderQueued = false;
    renderLoop += 1;
    if (renderLoop <= 5) Promise.resolve().then(render);
    else console.error('[app] a view keeps asking to be drawn again while it is being drawn');
    setTimeout(() => { renderLoop = 0; }, 0);
  }
}

function paintNow(target, mod, loadError, seq) {
  const sameView = !!(shown && shown.view === target.view);
  const opening = !shown;
  const scrollY = sameView ? window.scrollY : 0;
  const refocus = sameView ? focusKey(document.activeElement) : null;

  runCleanup();
  pendingRender = false;
  if (!sameView) ui.closeAll();
  app.route = { name: target.name, params: target.params || {}, wanted: target.wanted || target.name, hash: location.hash };
  shown = target;
  delete html.dataset.page;
  html.dataset.route = target.name;
  root.replaceChildren();

  let problem = loadError;
  if (!problem) {
    if (!mod || typeof mod.render !== 'function') {
      problem = new Error('The view "' + target.view + '" has no render()');
    } else {
      try {
        const out = mod.render(app, root, target.params || {});
        if (typeof out === 'function') {
          cleanup = out;
        } else if (out && typeof out.then === 'function') {
          out.then((fn) => {
            if (typeof fn !== 'function') return;
            if (seq === renderSeq) cleanup = fn;
            else { try { fn(); } catch (err) { /* stale */ } }
          }, (err) => {
            if (seq === renderSeq) showProblem(target, err);
          });
        }
      } catch (err) {
        problem = err;
        runCleanup();
      }
    }
  }
  if (problem) showProblem(target, problem);

  lastSig = timeSignature();
  updateBanners();
  syncChromeColour();
  if (sameView) {
    if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
    if (refocus) {
      const el = ui.reachable(root.querySelector(refocus));
      if (el && typeof el.focus === 'function') {
        try { el.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }
  } else {
    window.scrollTo(0, 0);
    announcePage(opening);
  }
}

/** The window's title says which page this is, and the focus moves to its heading unless the page put it elsewhere. */
function announcePage(opening) {
  const heading = root.querySelector('h1');
  const words = heading ? heading.textContent.trim() : '';
  document.title = words && words !== 'Louis Task' ? words + ' - Louis Task' : 'Louis Task';
  if (!heading || opening || ui.hasOpenLayer() || root.contains(document.activeElement)) return;
  heading.tabIndex = -1;
  try { heading.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
}

function showProblem(target, err) {
  console.error('[app] could not show "' + target.view + '"', err);
  const detail = String((err && err.message) || err || '').slice(0, 200);
  try {
    root.replaceChildren();
    if (target.name === 'goodnight') {
      const body = ui.page(app, root, { kind: 'night', center: true });
      body.append(ui.h('p.h2', null, 'Time to rest. See you tomorrow.'));
      return;
    }
    const grownup = target.area === 'grownup';
    const body = grownup
      ? ui.page(app, root, { kind: 'parent', title: 'Grown-ups', back: isSetUp() ? '#/today' : null, done: false })
      : ui.page(app, root, {
        kind: 'child', title: 'Louis Task', tab: CHILD_TABS.includes(target.name) ? target.name : null,
        back: target.name === 'today' ? null : '#/today',
      });
    body.append(ui.problemCard({
      detail,
      // Loading the whole app again is the only sure way: a file that failed once stays failed for this page.
      // Everything is saved at every tap, so nothing is lost.
      onRetry: () => location.reload(),
    }));
  } catch (err2) {
    console.error(err2);
    root.textContent = 'This page is having a rest. Please close the app and open it again.';
  }
}

// ---------------------------------------------------------------------------
// Banners above the page
// ---------------------------------------------------------------------------

let bannerKey = '';

function updateBanners() {
  if (!bannerRegion) return;
  const area = shown ? shown.area : 'child';
  const night = !!(shown && shown.name === 'goodnight');
  const meta = (app.state && app.state.meta) || {};
  const items = [];
  const openUntil = lockState.preview && isNight() ? ui.fmtTime(app.parent.previewEndsAt) : '';
  if (lockState.preview && area === 'child') items.push('preview');
  if (meta.clockOdd && area === 'child' && !night && meta.setupDone) items.push('clock');
  if (app.storage.saveError && !night) items.push('save');
  const key = items.join(',') + openUntil;
  if (key !== bannerKey) {
    bannerKey = key;
    bannerRegion.replaceChildren();
    for (const item of items) {
      if (item === 'preview') {
        const finish = ui.h('button.banner__btn', { type: 'button', id: 'preview-finish' }, 'Finish');
        finish.addEventListener('click', () => app.parent.endPreview());
        bannerRegion.append(ui.h('div.banner', { role: 'status', dataset: { banner: 'preview' } },
          ui.h('span.banner__text', null, openUntil ? 'Open until ' + openUntil : 'A grown-up is here'), finish));
      } else if (item === 'clock') {
        bannerRegion.append(ui.h('div.banner.banner--note', { role: 'status', dataset: { banner: 'clock' } },
          ui.h('span.banner__text', null, 'The clock looks odd. Ask a grown-up.')));
      } else if (item === 'save') {
        bannerRegion.append(ui.h('div.banner.banner--note', { role: 'alert', dataset: { banner: 'save' } },
          ui.h('span.banner__text', null, 'This device cannot save right now. Ask a grown-up.')));
      }
    }
  }
  syncBannerHeight();
}

function syncBannerHeight() {
  if (!bannerRegion) return;
  const height = bannerRegion.childNodes.length ? bannerRegion.offsetHeight : 0;
  html.classList.toggle('has-banner', height > 0);
  html.style.setProperty('--banner-h', height + 'px');
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

function markStarted() {
  html.dataset.started = '1';
}

function showFatal(err) {
  console.error('[app] could not start', err);
  const fail = document.getElementById('boot-fail');
  const wait = document.getElementById('boot-wait');
  if (wait) wait.hidden = true;
  if (fail) {
    fail.hidden = false;
    const detail = document.createElement('p');
    detail.className = 'boot__detail';
    detail.textContent = 'For grown-ups: ' + String((err && err.message) || err || 'unknown error').slice(0, 300);
    fail.append(detail);
  } else if (root) {
    root.textContent = 'Louis Task could not start. Please reload the page.';
  }
}

/**
 * May the page be loaded again now, for a new version, without spoiling anything? Setup keeps what is typed in memory
 * only, so there, and while a grown-up is here, only a page that nobody has touched yet may go.
 */
function isQuiet() {
  return !switching && (!touched || (isSetUp() && !lockState.preview)) && !app.state.timer && !lockState.unlocked && !app.storage.saveError
    && !ui.hasOpenLayer() && !someoneIsBusy();
}

async function boot() {
  try {
    const [time, rules, store, kids] = await Promise.all([
      import('./time.js'),
      import('./rules.js'),
      import('./store.js'),
      import('./kids.js'),
    ]);
    engine = { time, rules, store, kids };
  } catch (err) {
    showFatal(err);
    return;
  }

  try {
    ui.setArt(await import('./art.js'));
  } catch (err) {
    console.warn('[app] art.js did not load, using stand-in drawings', err);
  }

  let chosen = true;
  try {
    chosen = engine.kids.start(app.now()).chosen;
    const loaded = engine.store.load() || {};
    if (!loaded.state) throw new Error((loaded && loaded.error) || 'There is no state to start from');
    app.state = loaded.state;
    app.storage.fresh = !!loaded.fresh;
    app.storage.notes = Array.isArray(loaded.notes) ? loaded.notes : [];
    app.storage.error = loaded.error || null;
  } catch (err) {
    showFatal(err);
    return;
  }

  lastPin = JSON.stringify(app.state.pin || null);
  restorePreview();
  opens.start();
  restorePass();
  if (lockState.unlocked) opens.grownup();
  runTick();
  if (app.kids.several()) asking = !chosen && engine.kids.asks();
  if (!asking) engine.kids.arrived();
  applySettings();

  window.addEventListener('hashchange', () => render());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') onHidden();
    else onVisible();
  });
  window.addEventListener('pagehide', onHidden);
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) onVisible(); });
  for (const type of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input']) {
    window.addEventListener(type, onActivity, { capture: true, passive: true });
  }
  window.addEventListener('resize', syncBannerHeight);
  setInterval(checkDeadlines, 5000);
  setInterval(watchFocusTimer, 1000);
  setInterval(opens.beat, 1000);
  scheduleMinute();
  setTimeout(chessAfterSync, 2500);

  try {
    if (typeof engine.store.onExternalChange === 'function') {
      engine.store.onExternalChange(() => {
        if (!syncFromStorage()) return;
        runTick();
        applySettings();
        timeRender(true);
      });
    }
  } catch (err) {
    console.warn('[app] cannot watch other tabs', err);
  }

  if (!location.hash || location.hash === '#' || location.hash === '#/') replaceHash('#/today');
  markStarted();
  render();
  loadFx();
  initUpdates(isQuiet);
  import('./sync.js').then(startSync).catch((err) => console.warn('[app] sync did not load', err));
  // A copy kept for undoing an import goes once its 7 days are over, whether or not Settings is opened.
  import('./backup.js').then((mod) => mod.previousAvailable(app.now())).catch(() => { /* another time */ });
  if (isSetUp() && install.isStandalone()) askToPersist();
}

window.ltApp = app;          // handy in the console and in end-to-end tests
boot();

export { app };
