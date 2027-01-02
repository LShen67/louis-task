// Louis Task: grown-ups' Settings.
// First what a grown-up needs most: times, names, the children on this device and sync. Under "More settings": school days, the switches, eye breaks,
// the look, backup (export, import, one-step undo), install help, PIN and recovery word, "Start fresh" and the three
// plain notes.
// Also exports the pieces the setup wizard and Home use: timeFields, exportBackup, importBackup, installHelp, watchInstall.

import * as ui from '../ui.js';
import * as time from '../time.js';
import * as install from '../install.js';
import { THEMES, LIMITS, POT } from '../defaults.js';
import { saveSettings, startFresh, today } from '../rules.js';
import { typicalDay } from '../shop.js';
import { flags } from '../insight.js';
import { exportData, readImport, summarise, keepPrevious, previousAvailable, restorePrevious } from '../backup.js';
import { setPin, checkPin, hasPin } from '../pin.js';
import { removeBroken } from '../store.js';
import { formError, pinInput, pinChooser, weekdayChips } from './pinpad.js';
import { syncCard, stopFirst } from './parent-sync.js';
import { kidsCard } from './parent-kids.js';
import { namesOf, unknownName } from '../chess.js';

const { h } = ui;

// ---------------------------------------------------------------------------
// Pieces shared with the setup wizard and Home
// ---------------------------------------------------------------------------

/**
 * Wake-up and lights-out boxes with the two lines worked out from them (the sleep window, and when Goodnight
 * mode and the shop start and stop). timeFields({ wake, lightsOut, idPrefix, onChange(values) }) -> { el, get() }.
 */
export function timeFields(opts) {
  const o = opts || {};
  const p = o.idPrefix || 'times';
  const values = { wake: o.wake || '07:00', lightsOut: o.lightsOut || '20:00' };
  const sleep = h('p.pa-sleep', { id: p + '-sleep' });
  const derived = h('p.muted.small', { id: p + '-derived' });
  const refresh = () => {
    const ok = !Number.isNaN(time.hm(values.wake)) && !Number.isNaN(time.hm(values.lightsOut));
    if (!ok) {
      sleep.textContent = 'Type both times to see the sleep window.';
      derived.textContent = '';
      return;
    }
    const win = time.sleepWindow(values);
    const parts = time.parts(values);
    sleep.textContent = 'Sleep window: ' + win.text + '.';
    sleep.classList.toggle('is-outside', !win.ok);
    derived.textContent = 'Goodnight mode runs from ' + ui.fmtTime(parts.goodnight) + ' to ' + ui.fmtTime(parts.morning)
      + '. The shop is open from ' + ui.fmtTime(parts.shopOpen) + ' to ' + ui.fmtTime(parts.shopClose) + '.';
  };
  const change = (key) => (value) => {
    values[key] = value;
    refresh();
    if (typeof o.onChange === 'function') o.onChange({ ...values });
  };
  const wake = ui.textInput({ type: 'time', id: p + '-wake', value: values.wake, onInput: change('wake') });
  const lights = ui.textInput({ type: 'time', id: p + '-lights', value: values.lightsOut, onInput: change('lightsOut') });
  refresh();
  return {
    el: h('div.stack', null,
      h('div.pa-pair', null,
        ui.field('Wake-up time', wake, { hint: 'Between 5 am and 10 am.' }),
        ui.field('Lights-out', lights, { hint: 'Between 6 pm and 11 pm.' })),
      sleep, derived),
    get: () => ({ ...values }),
  };
}

/** Makes the backup file and hands it to the browser as a download. Returns true when it worked. */
export function exportBackup(app) {
  const file = app.commit((state) => exportData(state, app.now()));
  if (file && file.filename && app.kids.several()) {                 // whose it is, so two files are not mixed up
    const who = app.state.settings.childName.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    if (who) file.filename = file.filename.replace('backup-', 'backup-' + who + '-');
  }
  if (file && typeof file.text === 'string' && file.filename) {
    ui.saveFile(file.filename, file.text);
    app.toast('Backup saved as ' + file.filename);
    return true;
  }
  app.toast('The backup could not be made. Please try again.');
  return false;
}

/**
 * Import: choose a file, read it, show what it holds and what the engine had to tidy, ask, then replace.
 * What was on the device is kept for a one-step undo for 7 days (not when opts.fresh: a new device has nothing to keep).
 * This device keeps its own PIN. opts.before() runs once the parent has said yes, and can still stop it. Returns a promise of { ok, kept } or { ok: false, error }.
 */
export async function importBackup(app, opts) {
  const fresh = !!(opts && opts.fresh);
  const file = await ui.pickFile(app, { accept: '.json,application/json' });
  if (!file) return { ok: false, error: 'cancelled' };
  const read = readImport(file.text, app.now());
  if (!read.ok) {
    ui.sheet({
      title: 'That file cannot be used',
      parent: true,
      body: [
        h('p', { id: 'import-problem' }, read.message || 'That file is not a Louis Task backup.'),
        h('p.muted', null, 'A backup file is named louis-task-backup, then a date, and ends in .json.'),
      ],
      actions: [{ label: 'OK' }],
    });
    return read;
  }

  const lines = [h('p.bold', { id: 'import-holds' }, read.summary.holdsText)];
  if (read.summary.exportedAt) {
    lines.push(h('p.muted', null, 'The file was saved on ' + ui.fmtDate(new Date(read.summary.exportedAt)) + '.'));
  }
  if (!fresh) {
    lines.push(ui.note(summarise(app.state).replaceText + ' An import replaces. It never merges.', { icon: '⚠️', line: true, class: 'pa-import-replace' }));
  }
  if (read.notes && read.notes.length) {
    lines.push(h('div.stack.stack--tight', { id: 'import-notes' },
      h('p.bold', null, 'The app tidied a few things in the file:'),
      h('ul.pa-bullets', null, read.notes.map((n) => h('li', null, n)))));
  }
  if (!fresh && app.sync && app.sync.isOn()) {
    lines.push(ui.note('Sync is switched off on this device first, so his other devices do not change.', { icon: '🔄', line: true, class: 'pa-import-sync' }));
  }
  if (!fresh && app.kids.several()) {
    lines.push(ui.note('This is for ' + (app.state.settings.childName || 'the child you are looking at') + ' only. The other children stay as they are.', { icon: '👧', line: true }));
  }
  const older = fresh ? null : previousAvailable(app.now());
  if (older) {
    lines.push(ui.note('Only the latest import can be undone. The copy kept from before the last one (' + ui.plural(older.days, 'day') + ', '
      + ui.coinsText(older.earned) + ' earned) will be replaced by what is here now.', { icon: '⚠️', line: true, class: 'pa-import-older' }));
  }
  lines.push(h('p.muted.small', null, fresh
    ? 'The PIN is not in a backup. This device uses the one you have just chosen.'
    : 'The PIN is not in a backup, so this device keeps its own. What is here now is kept for 7 days, so the import can be undone once.'));

  const yes = await ui.confirmBox({
    title: 'Bring in this backup?', parent: true, class: 'pa-import-sheet',
    body: h('div.stack', null, lines),
    yes: fresh ? 'Bring it in' : 'Replace what is here', no: 'Cancel', danger: !fresh,
  });
  if (!yes) return { ok: false, error: 'cancelled' };

  if (opts && opts.before) {
    const ready = await opts.before();
    if (!ready || !ready.ok) return { ok: false, error: 'before', message: ready && ready.message };
  }

  let kept = false;
  if (!fresh) {
    const k = keepPrevious(app.state, app.now());
    kept = !!(k && k.ok);
    if (!kept) {
      const go = await ui.confirmBox({
        title: 'No room to keep a copy', parent: true,
        text: 'There is no room on this device to keep what is here now, so this import could not be undone. Export a backup first if you are not sure.',
        yes: 'Import anyway', no: 'Stop', danger: true,
      });
      if (!go) return { ok: false, error: 'cancelled' };
    }
  }
  stopFirst(app);
  const next = read.state;
  next.pin = app.state.pin || null;
  app.mem.setup = null;
  app.mem.settings = null;
  const done = app.replaceState(next);
  if (done && done.ok === false) app.toast('The backup is loaded, but this device could not save it.');
  else app.toast(kept ? 'The backup is in. What was here is kept for 7 days.' : 'The backup is in.');
  return { ok: true, kept, fresh };
}

export function stepsBlock(s, mine) {
  const title = mine && s.platform === 'other' ? 'On this device' : s.title;
  return h('div.pa-steps', null,
    h('h3.pa-steps__title', null, title + ' (' + s.browser + ')'),
    h('ol.pa-steps__list', null, s.steps.map((step) => h('li', null,
      h('span.emoji.pa-steps__icon', { 'aria-hidden': 'true' }, step.icon), h('span', null, step.text)))));
}

/** Install help: an Install button where the browser offers one, and plain steps (iPad and iPhone included). */
export function installHelp(app) {
  const box = h('div.stack.pa-install');
  if (install.isStandalone()) {
    box.append(ui.note('The app is installed on this device. It opens from the home screen.', { icon: '✅' }));
    return box;
  }
  if (install.wasInstalled()) {
    box.append(ui.note('Installed. Open it from the home screen from now on.', { icon: '✅' }));
    return box;
  }
  box.append(h('p', null, 'Put the app on the home screen. It then opens like any other app, works without the internet, and the browser is less likely to clear its data.'));
  if (install.canInstall()) {
    box.append(h('div', null, ui.button('Install app', {
      icon: '📲', id: 'install-app',
      onClick: async () => {
        const answer = await install.promptInstall();
        if (answer === 'unavailable') app.toast('The browser did not offer to install. Use the steps below.');
        app.rerender();
      },
    })));
  }
  const mine = install.installSteps();
  box.append(stepsBlock(mine, true));
  if (install.shouldAddFirst()) {
    box.append(h('div', { id: 'install-move' }, ui.note('The Home Screen app keeps its own data and starts empty. To take everything with you, switch on sync here (Grown-ups, Settings), then open the new icon and choose "Connect it" on its first page. Or export a backup file here and bring it in there.', { icon: '📦' })));
  }
  const others = install.allInstallSteps().filter((s) => s.platform !== mine.platform);
  if (others.length) {
    box.append(h('details.pa-fold', null, h('summary', null, 'Steps for other devices'), h('div.stack', null, others.map((o) => stepsBlock(o, false)))));
  }
  return box;
}

/** Draw the screen again when the browser's install offer arrives or goes. Returns a function that stops watching. */
export function watchInstall(app) {
  let watching = true;
  const stop = install.onChange(() => {
    // After the notice has gone round, not during it: drawing again swaps this listener for a new one.
    Promise.resolve().then(() => { if (watching) app.rerender(); });
  });
  return () => {
    watching = false;
    stop();
  };
}

// ---------------------------------------------------------------------------
// The Settings screen
// ---------------------------------------------------------------------------

function save(app, patch, opts) {
  const result = app.commit((state) => saveSettings(state, { patch, now: app.now() }), { silent: !(opts && opts.redraw) });
  if (!result || !result.ok) {
    app.toast((result && result.message) || 'That did not save. Please try again.');
    app.rerender();
    return false;
  }
  return true;
}

function link(href, text) {
  return h('a.pa-link', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
}

function fold(id, title, ...children) {
  return h('details.pa-fold', { id }, h('summary', null, title), h('div.stack.pa-fold__body', null, children));
}

function bullets(items) {
  return h('ul.pa-bullets', null, items.map((x) => h('li', null, x)));
}

/** What has been typed and not saved yet, kept while the page is drawn again or left for another one. */
function drafts(app) {
  if (!app.mem.settings) app.mem.settings = { times: null, names: null };
  return app.mem.settings;
}

function timesCard(app) {
  const s = app.state.settings;
  const mem = drafts(app);
  const from = mem.times || { wake: s.wake, lightsOut: s.lightsOut };
  const same = (v) => v.wake === s.wake && v.lightsOut === s.lightsOut;
  const btn = ui.button('Save times', { id: 'set-times-save', small: true, disabled: same(from) });
  const fields = timeFields({
    wake: from.wake, lightsOut: from.lightsOut, idPrefix: 'set',
    onChange: (v) => {
      btn.disabled = same(v);
      mem.times = same(v) ? null : { wake: v.wake, lightsOut: v.lightsOut };
    },
  });
  btn.addEventListener('click', () => {
    const v = fields.get();
    mem.times = null;
    if (save(app, v, { redraw: true })) app.toast('Times saved.');
  });
  return ui.card({ title: 'Times', id: 'set-times' }, fields.el, h('div', null, btn));
}

function schoolCard(app) {
  const s = app.state.settings;
  return ui.card({ title: 'School', id: 'set-school' },
    h('div.stack.stack--tight', null,
      h('p.bold.small', null, 'School days'),
      weekdayChips({ value: s.schoolDays, idPrefix: 'set-school-day', label: 'School days', onChange: (days) => save(app, { schoolDays: days }) }),
      h('p.muted.small', null, 'Tasks marked "school days only" show on these days.')),
    ui.toggle({
      label: 'School holiday', hint: 'Hides school-only tasks until you switch it off again.',
      checked: s.schoolHoliday, id: 'set-holiday', onChange: (on) => save(app, { schoolHoliday: on }),
    }));
}

function rulesCard(app) {
  const s = app.state.settings;
  return ui.card({ title: 'The day', id: 'set-day' },
    ui.toggle({
      label: 'Goodnight mode',
      hint: 'From 1 hour before lights-out his screens show one still picture until morning. Evening cards are asked about the next morning, for full coins. Anything else he did late, you can add in Week.',
      checked: s.goodnight !== false, id: 'set-goodnight', onChange: (on) => save(app, { goodnight: on }),
    }),
    ui.toggle({
      label: 'His pet gets hungry, and wants to go out',
      hint: 'A little hungry at breakfast time, at lunchtime and at teatime, about 30 coins of food a day. A hungry pet asks for a snack and does no tricks until it has eaten. From Size 2 on it also has 5 hearts: one goes each morning, and a trip to the playground or the nursery brings back 2 or 3, about 10 coins a day. It never gets ill or runs away.',
      checked: s.petHunger !== false, id: 'set-pet-hunger', onChange: (on) => save(app, { petHunger: on }),
    }),
    h('div.pa-setting', null,
      h('div.pa-setting__text', null,
        h('span.bold', null, 'Tasks for a sunny day'),
        h('span.muted.small', null, 'Between 2 and 5. On a day with fewer tasks, the number drops to fit.')),
      ui.stepper({ value: s.sunnyThreshold, min: 2, max: 5, label: 'Tasks for a sunny day', onChange: (n) => save(app, { sunnyThreshold: n }) })),
    ui.toggle({
      label: 'Coins that wait for a check land by themselves',
      hint: 'At wake-up time the next morning, if no grown-up has checked. He never waits more than one night. Switch off to always check first.',
      checked: s.autoApprove !== false, id: 'set-auto', onChange: (on) => save(app, { autoApprove: on }),
    }));
}

function focusCard(app) {
  const f = app.state.settings.focus || {};
  return ui.card({ title: 'Eye breaks', id: 'set-focus' },
    h('div.stack.stack--tight', null,
      h('p.bold.small', null, 'Focus time'),
      ui.segmented({
        label: 'Focus time', value: Number(f.minutes) || 20, class: 'pa-seg-minutes',
        options: [15, 20, 25, 30].map((n) => ({ value: n, label: n + ' min' })),
        onChange: (n) => save(app, { focus: { minutes: n } }),
      })),
    h('div.stack.stack--tight', null,
      h('p.bold.small', null, 'Far-look'),
      ui.segmented({
        label: 'Far-look', value: Number(f.lookSeconds) || 20, class: 'pa-seg-look',
        options: [20, 30, 60].map((n) => ({ value: n, label: n + ' sec' })),
        onChange: (n) => save(app, { focus: { lookSeconds: n } }),
      }),
      h('p.muted.small', null, 'Far away means about 6 metres or more.')),
    h('div.pa-setting', null,
      h('div.pa-setting__text', null,
        h('span.bold', null, 'Paid sessions a day'),
        h('span.muted.small', null, 'Later sessions still run. They are logged without coins.')),
      ui.stepper({ value: Number(f.paidPerDay) || 5, min: 1, max: 6, label: 'Paid sessions a day', onChange: (n) => save(app, { focus: { paidPerDay: n } }) })));
}

function lookCard(app) {
  const s = app.state.settings;
  const themes = h('div.pa-themes', { role: 'group', 'aria-label': 'Theme' });
  for (const th of THEMES) {
    const on = (s.theme || 'lagoon') === th.id;
    const b = h('button.pa-theme', { type: 'button', 'aria-pressed': on ? 'true' : 'false', id: 'set-theme-' + th.id, dataset: { theme: th.id } },
      h('span.pa-theme__bar', { 'aria-hidden': 'true' }),
      h('span.pa-theme__body', null,
        ui.svg(ui.artMarkup('coinSvg'), 'pa-theme__coin'),
        h('span.pa-theme__name', null, th.name)));
    b.addEventListener('click', () => {
      if (!save(app, { theme: th.id })) return;
      for (const other of themes.querySelectorAll('.pa-theme')) other.setAttribute('aria-pressed', other === b ? 'true' : 'false');
    });
    themes.append(b);
  }
  return ui.card({ title: 'Sound and look', id: 'set-look' },
    ui.toggle({ label: 'Sound', hint: 'Coin clinks and timer chimes. Goodnight is always silent.', checked: s.sound !== false, id: 'set-sound', onChange: (on) => save(app, { sound: on }) }),
    ui.toggle({ label: 'Less movement', hint: 'Keeps things still. The device\'s own "reduce motion" setting always counts too.', checked: !!s.reduceMotion, id: 'set-motion', onChange: (on) => save(app, { reduceMotion: on }) }),
    h('div.stack.stack--tight', null,
      h('p.bold.small', null, 'Theme'),
      themes,
      h('p.muted.small', null, 'He can pick his own in the welcome. All three are free.')));
}

function namesCard(app) {
  const s = app.state.settings;
  const mem = drafts(app);
  const draft = mem.names || { childName: s.childName || '', friendName: s.friendName || '' };
  const err = formError('set-names-error');
  const same = () => draft.childName === (s.childName || '') && draft.friendName === (s.friendName || '');
  const btn = ui.button('Save names', { id: 'set-names-save', small: true, disabled: same() });
  const changed = () => {
    btn.disabled = same();
    mem.names = same() ? null : draft;
  };
  btn.addEventListener('click', () => {
    err.clear();
    if (!draft.childName.trim()) return err.show("Type the child's first name.");
    mem.names = null;
    if (save(app, { childName: draft.childName, friendName: draft.friendName }, { redraw: true })) app.toast('Names saved.');
    return undefined;
  });
  return ui.card({ title: 'Names', id: 'set-names' },
    h('div.pa-pair', null,
      ui.field("Child's first name", ui.textInput({
        id: 'set-child', value: draft.childName, maxLength: LIMITS.childName, autocapitalize: 'words',
        onInput: (v) => { draft.childName = v; changed(); },
      })),
      ui.field("Playmate's name", ui.textInput({
        id: 'set-friend', value: draft.friendName, maxLength: LIMITS.friendName, autocapitalize: 'words',
        onInput: (v) => { draft.friendName = v; changed(); },
      }), { hint: 'Used for the card "Play with ...". Leave empty for "Play together".' })),
    h('p.muted.small', null, 'Names stay on this device, and on the ones it syncs with. They are in the backup file, so keep that file private.'),
    err.el, h('div', null, btn));
}

/** His name on Lichess: a game there ticks "Play a game of chess" by itself (chess.js). */
function chessCard(app) {
  const s = app.state.settings;
  const card = app.state.tasks.find((x) => x.id === 'chess' && x.active && x.stage === 'earning');
  const saved = s.chess ? s.chess.names.join(', ') : '';
  const mem = drafts(app);
  const err = formError('set-chess-error');
  const say = h('p.small', { id: 'set-chess-say', role: 'status' }, mem.chessSaid || (saved ? 'On since ' + ui.fmtDate(s.chess.from) + '.' : ''));
  const tell = (words) => { mem.chessSaid = words; say.textContent = words; };
  const input = ui.textInput({
    id: 'set-chess', value: mem.chess === undefined ? saved : mem.chess, maxLength: 120, autocapitalize: 'off', placeholder: 'For example: knight_rider',
    onInput: (v) => { mem.chess = v; mem.chessSaid = ''; btn.disabled = v.trim() === saved; },
  });
  const btn = ui.button('Save', { id: 'set-chess-save', small: true, disabled: input.value.trim() === saved });
  btn.addEventListener('click', async () => {
    err.clear();
    const asked = input.value;
    const names = namesOf(asked);
    if (!names) { err.show('Type his name on Lichess, as in lichess.org/@/name. More than one: put a comma between them.'); return; }
    btn.disabled = true;
    tell(names.length ? 'Asking Lichess…' : '');
    let unknown = null;
    let reached = true;
    try { unknown = names.length ? await unknownName(names, (url, o) => window.fetch(url, o)) : null; } catch (e) { reached = false; }
    if (unknown) {
      btn.disabled = false;
      tell('');
      err.show('Nobody on Lichess is called ' + unknown + '.');
      return;
    }
    if (mem.chess === asked) mem.chess = undefined;          // he may have typed on meanwhile
    if (!save(app, { chess: names.join(', ') })) return;
    let words = names.length ? 'Saved. Lichess did not answer just now; the app will ask again.' : 'Switched off.';
    if (names.length && reached) {
      try {
        const n = ((await app.chessNow()) || {})[today(app.state, app.now())] || 0;
        const ticked = ((app.state.days[today(app.state, app.now())] || { ticks: {} }).ticks.chess || []).length > 0;
        words = n ? 'Saved. He has played ' + ui.plural(n, 'game') + ' today' + (ticked ? ', so the card is ticked.' : '.') : 'Saved. No game yet today.';
      } catch (e) { /* as it says */ }
    }
    mem.chessSaid = words;
    app.rerender();
  });
  return ui.card({ title: 'Chess on Lichess', id: 'set-chess-card' },
    h('p.muted', null, 'When he has played a rapid or classical game on Lichess, "Play a game of chess" is ticked and paid by itself, once a day. The app looks when it is open.'),
    card ? null : ui.note('The card "Play a game of chess" is not on his list. Switch it on in Tasks first.', { icon: '♟️' }),
    ui.field('His name on Lichess', input, { hint: 'More than one: put a comma between them. Empty: off.' }),
    err.el, h('div', null, btn), say,
    h('p.muted.small', null, 'It asks lichess.org how many games that name played each day, which anybody can see. Nothing else about him is sent.'));
}

function backupCard(app) {
  const state = app.state;
  const now = app.now();
  const card = ui.card({ title: 'Backup', id: 'set-backup' });
  const last = state.meta.lastExportAt;
  if (last) {
    const days = Math.max(0, Math.floor((now.getTime() - new Date(last).getTime()) / 86400000));
    card.append(h('p', { id: 'set-backup-last' }, 'Last backup: ' + (days === 0 ? 'today' : ui.plural(days, 'day') + ' ago')
      + ' (' + ui.fmtDate(new Date(last)) + ').'));
  } else {
    card.append(h('p', { id: 'set-backup-last' }, 'No backup has been saved from this device yet.'));
  }
  const reminder = flags(state, now).find((f) => f.kind === 'backup');
  if (reminder) card.append(ui.note(reminder.text, { warn: true, icon: '💾', class: 'pa-backup-reminder' }));
  if (app.storage && app.storage.saveError) {
    card.append(ui.note('This device cannot save right now. Export a backup so nothing is lost.', { warn: true, icon: '⚠️' }));
  }
  card.append(h('div.btn-row', null,
    ui.button('Export', { icon: ui.icon('download'), id: 'set-export', onClick: () => exportBackup(app) }),
    ui.button('Import', { kind: 'ghost', icon: ui.icon('upload'), id: 'set-import', onClick: () => { importBackup(app); } })));
  card.append(h('p.muted.small', null, 'Export saves one file with the whole history. Import replaces what is on this device with a file. To keep several devices the same, use sync instead.'));

  const prev = previousAvailable(now);
  if (prev) {
    card.append(h('div.pa-undo', { id: 'set-undo' },
      h('p', null, prev.text),
      h('div', null, ui.button('Bring back what was here', {
        kind: 'ghost', small: true, id: 'set-undo-import',
        onClick: async () => {
          const yes = await ui.confirmBox({
            title: 'Bring back what was here?', parent: true,
            text: 'This device goes back to how it was before that, and what came in is removed from it. The backup file or the shared copy is not touched.' + (app.sync && app.sync.isOn() ? ' Sync is switched off on this device first.' : ''),
            yes: 'Yes, bring it back', no: 'Leave it',
          });
          if (!yes) return;
          stopFirst(app);
          const back = restorePrevious();
          if (!back.ok) {
            app.toast(back.message || 'There is nothing to bring back.');
            app.rerender();
            return;
          }
          app.mem.setup = null;
          app.mem.settings = null;
          back.state.pin = app.state.pin || back.state.pin;         // the PIN in use today stays
          app.replaceState(back.state);
          app.toast('What was here before is back.');
        },
      }))));
  }
  return card;
}

function openChangePin(app) {
  const err = formError('newpin-error');
  const chooser = pinChooser({
    idPrefix: 'newpin', wordOptional: true, pinLabel: 'New PIN (4 digits)', againLabel: 'The new PIN again',
    wordLabel: 'New recovery word (optional)', wordHint: 'Leave empty to keep the word you have. If you change it, write it down.',
  });
  let busy = false;
  ui.sheet({
    title: 'Change the PIN', parent: true,
    body: [chooser.el, ui.note('This is a child lock, not security.', { icon: '🔑' }), err.el],
    actions: [
      {
        label: 'Save the new PIN', id: 'newpin-save',
        onClick: async () => {
          if (busy) return false;
          err.clear();
          const read = chooser.read();
          if (!read.ok) {
            err.show(read.message);
            return false;
          }
          busy = true;
          const result = await app.commit((state) => setPin(state, read.pin, read.word || undefined), { silent: true });
          busy = false;
          if (!result || !result.ok) {
            err.show(result && result.message);
            return false;
          }
          app.toast(read.word ? 'The new PIN and recovery word are set.' : 'The new PIN is set.');
          return true;
        },
      },
      { label: 'Cancel', kind: 'ghost' },
    ],
  });
}

function openStartFresh(app) {
  const err = formError('fresh-error');
  const first = pinInput({ id: 'fresh-pin', label: 'PIN' });
  const again = pinInput({ id: 'fresh-pin-again', label: 'PIN again' });
  const needPin = hasPin(app.state);
  let busy = false;
  ui.sheet({
    title: 'Start fresh?', parent: true,
    body: [
      ui.note((app.kids.several() ? 'Everything of ' + (app.state.settings.childName || 'this child') + "'s on this device is removed" : 'Everything on this device is removed')
        + ': tasks, coins, tickets, monsters and history. Only a backup file can bring it back.' + (app.kids.several() ? ' The other children stay as they are.' : '') + (app.sync && app.sync.isOn() ? ' Sync stops here first: his other devices and the shared copy keep everything.' : ''), { warn: true, icon: '⚠️' }),
      h('div', null, ui.button('Export a backup first', { kind: 'ghost', icon: ui.icon('download'), id: 'fresh-export', onClick: () => exportBackup(app) })),
      needPin ? h('p', null, 'To go ahead, type the PIN twice.') : null,
      needPin ? h('div.pin-chooser__pair', null, ui.field('PIN', first), ui.field('PIN again', again)) : null,
      err.el,
    ],
    actions: [
      {
        label: 'Start fresh', kind: 'danger', id: 'fresh-go',
        onClick: async () => {
          if (busy) return false;
          err.clear();
          if (needPin) {
            if (!/^\d{4}$/.test(first.value) || first.value !== again.value) {
              err.show('Type the same 4-digit PIN in both boxes.');
              return false;
            }
            busy = true;
            const check = await app.commit((state) => checkPin(state, first.value, app.now()), { silent: true });
            busy = false;
            if (!check || !check.ok) {
              first.value = '';
              again.value = '';
              err.show(check && check.message);
              return false;
            }
          }
          stopFirst(app, true);
          // Nothing may be left behind: the copy kept for an import undo goes too (reading it back removes it).
          if (previousAvailable(app.now())) restorePrevious();
          removeBroken();
          app.mem.setup = null;
          app.mem.settings = null;
          const pin = app.kids.several() ? app.state.pin : null;            // the others still need it
          app.commit((state) => {
            const done = startFresh(state, { now: app.now() });
            state.pin = pin;
            return done;
          });
          app.toast('Everything was removed. Setup starts again.');
          return true;
        },
      },
      { label: 'Keep everything', kind: 'ghost' },
    ],
  });
}

function deviceCard(app) {
  const card = ui.card({ title: 'This device', id: 'set-device' });
  card.append(installHelp(app));
  card.append(h('hr.divider'));
  card.append(h('div.btn-row', null,
    ui.button('Change the PIN', { kind: 'ghost', icon: ui.icon('key'), id: 'set-pin', onClick: () => openChangePin(app) }),
    ui.button('Print week chart', {
      kind: 'ghost', icon: ui.icon('print'), id: 'set-print',
      onClick: () => {
        import('./parent-week.js').then((mod) => mod.printWeekChart(app), () => app.toast('The chart could not be made.'));
      },
    })));
  card.append(h('p.muted.small', null, 'The PIN opens the grown-up area. The recovery word sets a new PIN if it is forgotten. Without both, the grown-up area cannot be opened, so write the word down.'));
  return card;
}

function clockCard(app) {
  const state = app.state;
  if (!state.meta.clockOdd) return null;
  const now = app.now();
  const appDay = today(state, now);
  const device = time.dayKey(now);
  return ui.card({ title: 'The clock looks odd', id: 'set-clock' },
    ui.note('The app is on ' + ui.fmtDayLong(appDay) + ', but this device says ' + ui.fmtDayLong(device)
      + '. The app never goes back a day by itself, so nothing can be earned twice.', { warn: true, icon: '🕰️' }),
    h('p.muted.small', null, 'If the device date is wrong, fix it in the device settings and the app carries on. If the device date is right, use it.'),
    h('div', null, ui.button('Use the device date', {
      id: 'set-device-date',
      onClick: async () => {
        const yes = await ui.confirmBox({
          title: 'Use the device date?', parent: true,
          text: 'The app moves to ' + ui.fmtDayLong(device) + '. Do this only when the date on this device is right.',
          yes: 'Yes, use it', no: 'Not now',
        });
        if (!yes) return;
        if (save(app, { useDeviceDate: true }, { redraw: true })) app.toast('The app now follows the device date.');
      },
    })));
}

function freshCard(app) {
  return ui.card({ title: 'Start fresh', id: 'set-fresh', flat: true },
    h('p.muted.small', null, 'Removes everything on this device and runs setup again. An export is offered first, and the PIN is asked for twice.'),
    h('div', null, ui.button('Start fresh', { kind: 'danger', small: true, id: 'set-start-fresh', onClick: () => openStartFresh(app) })));
}

function notesCard(app) {
  const state = app.state;
  const typical = typicalDay(state, app.now());
  const name = (state.settings.childName || '').trim() || 'him';
  const how = fold('note-how', 'How to use this well',
    bullets([
      'Coins come after the task, never before. A price cannot be raised on the day: a coin change starts tomorrow.',
      'Be consistent. The same rules, every day, from every grown-up.',
      'Praise the specific thing, in person. Home suggests one sentence to say out loud each day.',
      'Remind once at most, calmly, then leave the list to him. The app itself never reminds him.',
      '"I did it by myself" and "Someone reminded me" pay the same, so telling the truth is free. If a star looks wrong, ask about it. Do not fine it.',
      'Honour tickets quickly. Give the reward soon after he shows the ticket, or hand it back with a reason.',
      'Expect about ten weeks for a habit, not one.',
      'Plan to graduate tasks. When one has become routine, retire it together to "Things I just do", and let him pick the next task.',
      'A long list is never pass or fail. A sunny day needs only a few tasks, and one new task a week is plenty.',
      'Tell ' + name + ': a good day is about ' + ui.fmt(typical) + ' coins.',
      'Fun tasks pay coins too. Watch for "how many coins?" before he agrees to play.',
      'The eye-break timer cannot chime when the app is closed or the screen is off. Prop the device beside him for reading or paper homework. For a screen session on this same device, use a second device or a kitchen timer.',
      'More than one child? Add them under "Children" above. Each has their own coins, pet and tasks. Better not to compare the two.',
      'Using more than one device? Switch on sync, so his coins and his pet are the same everywhere. With one device, export a backup now and then. Write the recovery word down.',
    ]),
    h('div.stack.stack--tight', null,
      h('p.bold.small', null, 'More reading (each opens in a new tab)'),
      h('ul.pa-linklist', null,
        h('li', null, link('https://www.healthychildren.org/English/family-life/family-dynamics/Pages/Positive-Reinforcement-Through-Rewards.aspx', 'American Academy of Pediatrics on rewards')),
        h('li', null, link('https://pmc.ncbi.nlm.nih.gov/articles/PMC3505409/', 'A short paper on how habits form')))));

  const sure = fold('note-sure', 'How sure are we?',
    h('div.stack.stack--tight', null,
      h('h3.pa-note-h', null, 'Eye breaks'),
      h('p', null, 'The College of Optometrists recommends the 20-20-20 rule to rest the eyes, and says the evidence that less close work prevents short-sightedness is not strong. In a small trial with 29 computer users, reminders eased tired and dry eyes, but the improvement was gone a week after they stopped. That is why it is a timer he starts himself, not an end-of-day tick. The app never tells him that screens damage eyes.'),
      h('p.small', null, link('https://www.college-optometrists.org/category-landing-pages/clinical-topics/myopia/myopia-management-guidance-faqs', 'College of Optometrists on myopia and screen breaks')),
      h('p.small', null, link('https://pubmed.ncbi.nlm.nih.gov/35963776/', 'The trial of 20-20-20 reminders (2023)'))),
    h('div.stack.stack--tight', null,
      h('h3.pa-note-h', null, 'Outside time'),
      h('p', null, 'More time outdoors may lower the chance of becoming short-sighted, which is why "Outside time" is on his list.'),
      h('p.small', null, link('https://www.cochrane.org/CD013549/EYES_interventions-increase-time-spent-outdoors-preventing-incidence-and-progression-myopia-children', 'Cochrane on time spent outdoors'))),
    h('div.stack.stack--tight', null,
      h('h3.pa-note-h', null, 'Sleep'),
      h('p', null, 'Setup and Settings check the time between lights-out and wake-up against the 9 to 12 hours that the American Academy of Sleep Medicine advises for ages 6 to 12. (The NHS says 9 to 13 hours for children.) Goodnight mode starts 1 hour before lights-out, so nothing happens late in the evening.'),
      h('p.small', null, link('https://aasm.org/resources/pdf/pediatricsleepdurationconsensus.pdf', 'American Academy of Sleep Medicine on sleep for children (PDF)')),
      h('p.small', null, link('https://www.nhs.uk/conditions/insomnia/', 'NHS on how much sleep people need'))),
    h('div.stack.stack--tight', null,
      h('h3.pa-note-h', null, 'Teeth'),
      h('p', null, 'The brush timer runs for 2 minutes and ends on "Spit, don\'t rinse". The NHS page has the full advice.'),
      h('p.small', null, link('https://www.nhs.uk/live-well/healthy-teeth-and-gums/taking-care-of-childrens-teeth/', "NHS on taking care of children's teeth"))),
    h('div.stack.stack--tight', null,
      h('h3.pa-note-h', null, 'What the app can and cannot check'),
      bullets([
        'A timer that he starts must really run to its end. "I have already done it" pays without the timer, on his word. You can undo a task on Home, or in Week for 7 days.',
        'A card set to "A grown-up checks" waits for you. When coins land by themselves the next morning, the check is weaker. That setting can be switched off.',
        'The "by myself" star is his own answer and cannot be checked. No coins depend on it.',
        'The app counts how often he opens it on the iPad. On a phone or a computer nothing is counted. An opening during which your PIN is typed is yours and does not count. One in which he ticks a task, runs a timer or feeds his pet is always free.',
        'Coins he puts in his savings pot (in My coins) grow a little: ' + POT.grow + ' for every ' + POT.each + ' that stay in from Monday to Sunday, ' + POT.most + ' a week at most. He can take them out at any time. What grows does not count as earned, so it brings no eggs. Once a week, from Monday, a card on Today shows him what half of his coins would grow to in 1 week and in 1 year.',
        'His goals for the year (Home, then Goals) are paths of small steps that you tick, for example after a lesson. He sees the next step on Today and is told when you tick one. Steps pay no coins. Beside each goal the app counts by itself how often he ticked its task. The chess goal has no steps: it adds up the puzzles he solved and the rapid and classical games he played, as his public Lichess page shows them day by day. He picks himself how many puzzles a day (25, 30 or 35), on his goals page, and can type there how many he solved today (of his number and the one from Lichess the bigger counts, so nothing is counted twice), and you can add by hand what he did elsewhere (Goals, "Change by hand"). A game that should not count you take out under the chess goal ("Recent games from Lichess"); it stays out when Lichess is checked again. The swimming goal counts how often he ticks the card "Go swimming", towards twice a week. Chess has a number for the week too (his pace a day, times seven). He can say "I did my next step": you then say yes or not yet on Home. After a tick you can add a few words about the work he put in. On the first day of a month he is told what he did in the month before; if Lichess could not tell that whole month, type its puzzles and games in Goals ("Change by hand", under the chess goal). Week, "Day by day", shows what he really earned and did. Practising the piano and the violin has a number for the week that he picks himself (4, 5 or 6 times). Two weeks after his goals arrived, and then every three months, Home reminds you of a goal talk with him.',
        'No photo proof is asked for, ever.',
      ])));

  const never = fold('note-never', 'What this app will never do',
    bullets([
      'Pay less than 10 coins for a task. The floor is checked when a task is saved, every time the app loads, and when a backup is imported.',
      'Take coins away as a fine. Coins never expire or fade, and there are no loans or advances. The balance goes down only when he spends, when he puts coins in his savings pot, when he opens the app on the iPad more than 10 times in a day just to look (1 coin each time, and never with an empty wallet), or when a grown-up corrects a mistaken entry, and a correction always shows in his history with a reason.',
      'Pay before the task, or raise a price on the day.',
      'Ask anything of him late in the evening while Goodnight mode is on. Evening cards are asked about the next morning for full coins, and a grown-up can add anything else in Week.',
      'Send notifications, or ask him to come back. The one reminder, about his savings pot, is a card on Today once a week.',
      'Let his pet get ill, shrink or run away. When it is hungry it asks for a snack, and one snack puts it right. When it wants to play it says so, and one trip makes it happy.',
      'Use countdown offers, random prizes, streak warnings or a visible zero. A missed day produces no message and removes nothing.',
      'Compare him with anyone else. Only with his own past weeks.',
      'Ask for photo proof.',
      'Send anything to anyone else. There are no accounts and no analytics. His data stays on this device, unless you switch on sync: then it also goes to your own private store on GitHub, and nowhere else. With his Lichess name filled in, the app asks lichess.org for that name\'s games, and says nothing about him.',
    ]));

  return ui.card({ title: 'Three plain notes', id: 'set-notes' }, how, sure, never);
}

export function render(app, root, params) {
  const body = ui.page(app, root, { kind: 'parent', title: 'Settings', tab: 'settings' });
  const mem = app.mem.settingsPage || (app.mem.settingsPage = { more: false });
  if (params && params.more) mem.more = true;
  const columns = (cards) => h('div.pa-columns', null, cards.filter(Boolean));
  // The backup comes to the front when it matters: this device cannot save, or something can still be brought back.
  const urgent = !!(app.storage && app.storage.saveError) || !!previousAvailable(app.now());
  body.append(
    columns([clockCard(app), urgent ? backupCard(app) : null, timesCard(app), namesCard(app), kidsCard(app), syncCard(app), chessCard(app)]),
    ui.fold({ id: 'set-more', title: 'More settings', open: mem.more, class: 'pa-more', onToggle: (on) => { mem.more = on; } },
      columns([
        schoolCard(app), rulesCard(app), focusCard(app), lookCard(app), urgent ? null : backupCard(app), deviceCard(app),
        notesCard(app), freshCard(app),
      ])));
  return watchInstall(app);
}
