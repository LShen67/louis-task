// Louis Task: grown-ups' sync. The card in Settings, the sheet that connects a device (also from the first page of
// setup), and the line on Home when something needs a grown-up. The work itself is in sync.js.

import * as ui from '../ui.js';
import { summarise } from '../backup.js';
import { keyPage } from '../sync.js';
import { formError } from './pinpad.js';

const { h } = ui;
const HOLD_SECONDS = 10 * 60;      // time to make the key on GitHub without the grown-up area locking behind it

function ago(app, iso) {
  const minutes = Math.floor((app.now().getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return ui.plural(minutes, 'minute') + ' ago';
  if (minutes < 24 * 60) return ui.plural(Math.floor(minutes / 60), 'hour') + ' ago';
  return ui.plural(Math.floor(minutes / 1440), 'day') + ' ago';
}

/** What to say about the sync now: { text, warn }. */
function statusLine(app, s) {
  if (s.status === 'busy') return { text: 'Syncing...' };
  if (s.status === 'trouble') return { text: s.words, warn: true };
  const last = s.last ? 'Last synced ' + ago(app, s.last) + '.' : 'Not synced yet.';
  return { text: s.status === 'waiting' ? s.words + ' ' + last : last };
}

function howToGetKey(store, hold) {
  return h('details.pa-fold', { id: 'sync-how' },
    h('summary', null, 'First device? Make a key on GitHub'),
    h('ol.pa-numbers', null,
      h('li', null, h('span', null, 'Open GitHub\'s page for a new key. The name, the time limit (a year) and the permission are filled in.'),
        h('div', null, h('a.btn.btn--ghost.btn--small', { href: keyPage(store), target: '_blank', rel: 'noopener noreferrer', id: 'sync-make-key', onclick: hold }, 'Open the page on GitHub'))),
      h('li', null, 'Under "Repository access", choose "Only select repositories" and pick ', h('b', null, store.repo), '.'),
      h('li', null, 'Under "Permissions", check that Contents says "Read and write".'),
      h('li', null, 'Press "Generate token", copy the key, come back here and paste it below.')));
}

const alike = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Is a child who is on this device one of those in the shared store? -> one of `there`, 'new' or null (cancelled) */
async function whoIsIt(kid, there) {
  const name = kid.name || 'the child on this device';
  const s = ui.sheet({
    title: 'Is ' + name + ' already there?', parent: true, class: 'pa-who-sheet',
    body: h('div.stack', null,
      h('p', null, there.length > 1 ? 'The shared store already holds these children.' : 'The shared store already holds a child.'),
      there.map((x) => ui.button(name + ' and ' + (x.name || 'the shared child') + ' are the same child', {
        kind: alike(x.name, kid.name) ? 'primary' : 'ghost', block: true, id: 'sync-same-' + x.as, onClick: () => s.close(x),
      })),
      ui.button('No, ' + name + ' is not there yet', {
        kind: there.some((x) => alike(x.name, kid.name)) ? 'ghost' : 'primary', block: true, id: 'sync-other-child', onClick: () => s.close('new'),
      }),
      h('p.muted.small', null, 'Each child keeps their own progress. All of them will be on every device that syncs.')),
    actions: [{ label: 'Cancel', kind: 'ghost', id: 'sync-who-none' }],
  });
  const pick = await s.closed;
  return pick && (pick === 'new' || pick.as) ? pick : null;
}

/** Two lots of progress: which one is his? -> 'theirs' | 'mine' | null */
async function whichOne(state, found, name) {
  const here = summarise(state);
  const pick = await ui.sheet({
    title: 'Which progress should ' + (name || 'he') + ' keep?', parent: true,
    body: h('div.stack', null,
      h('div.pa-pair', null,
        ui.card({ id: 'sync-there', tint: true }, h('h3.h3', null, 'Shared copy'), h('p', null, found.text)),
        ui.card({ id: 'sync-here', tint: true }, h('h3.h3', null, 'This device'), h('p', null, here.text))),
      h('p.muted.small', null, 'The two cannot be added together. If you use the shared copy, what is on this device is kept for 7 days under Backup. If you use this device\'s, his other devices change to it as well.')),
    actions: [
      { label: 'Use the shared copy', id: 'sync-use-theirs', value: 'theirs' },
      { label: 'Use this device\'s', kind: 'ghost', id: 'sync-use-mine', value: 'mine' },
      { label: 'Cancel', kind: 'ghost', id: 'sync-use-none' },
    ],
  }).closed;
  return pick || null;
}

/** Looks at what the key reaches, asks if there is a choice to make, and connects. -> { ok, message, cancelled } */
async function connect(app, key, opts) {
  const o = opts || {};
  const tried = await app.sync.check(key);
  if (!tried.ok) return tried;
  const isNew = !app.state.meta.setupDone;
  if (isNew && !tried.all.length) {
    return { ok: false, message: 'There is no shared copy yet. Set up this device first, then switch on sync in Settings.' };
  }

  // Which child is which: the ones on this device that are not syncing yet, against the ones in the shared store.
  const plan = [];
  if (isNew) {
    plan.push({ id: app.kids.all().find((k) => k.here).id, as: tried.all[0].as, use: 'theirs' });      // the others follow by themselves
  } else {
    const here = app.kids.list().sort((a, b) => b.here - a.here).filter((k) => !app.kids.syncOf(k.id).isOn());
    const syncing = new Set(app.kids.all().filter((k) => app.kids.syncOf(k.id).isOn()).map((k) => k.as));
    let there = tried.all.filter((x) => !syncing.has(x.as));
    const taken = new Set(tried.all.map((x) => x.as));
    for (const kid of here) {
      const same = there.filter((x) => alike(x.name, kid.name));
      let match = null;
      if (same.length === 1) [match] = same;
      else if (there.length) {
        match = await whoIsIt(kid, there);
        if (!match) return { ok: false, cancelled: true };
      }
      if (match && match !== 'new') {
        const use = await whichOne(kid.here ? app.state : app.kids.stateOf(kid.id), match, here.length > 1 ? kid.name : '');
        if (!use) return { ok: false, cancelled: true };
        plan.push({ id: kid.id, as: match.as, use });
        there = there.filter((x) => x !== match);
      } else {
        // Not there yet. The name it has in the store must not be another child's.
        plan.push({ id: kid.id, as: taken.has(kid.as) ? app.kids.newId() : kid.as, use: 'mine' });
      }
    }
  }
  if (o.before) {
    const ready = await o.before();
    if (!ready || !ready.ok) return { ok: false, message: ready && ready.message };
  }
  // All the names first: a child who is matched must not also arrive as somebody new.
  const was = plan.map((p) => app.kids.asOf(p.id));
  for (const p of plan) app.kids.setAs(p.id, p.as);
  for (let i = 0; i < plan.length; i += 1) {
    const done = await app.kids.syncOf(plan[i].id).connect(key, plan[i].use);
    if (!done.ok) {
      for (let j = i; j < plan.length; j += 1) app.kids.setAs(plan[j].id, was[j]);
      return done;
    }
  }
  return { ok: true };
}

/** Everything about the key goes for every child on this device. */
function leaveAll(app, opts) {
  for (const kid of app.kids.all()) {
    app.kids.setJoin(kid.id, false);
    app.kids.syncOf(kid.id).leave(opts);
  }
}

/**
 * The sheet where a key is pasted. fresh: from setup, on a device with nothing on it yet. renew: a new key in place of
 * one that has run out. before(): runs just before the device changes (setup saves the PIN there).
 * -> a promise of true when the device is connected.
 */
export function openConnect(app, opts) {
  const o = opts || {};
  const err = formError('sync-error');
  const input = ui.textInput({ id: 'sync-key', spellcheck: false, autocapitalize: 'none', placeholder: 'github_pat_...' });
  const hold = () => app.parent.holdOpen(HOLD_SECONDS);
  let busy = false;
  let connected = false;
  const sheet = ui.sheet({
    title: o.renew ? 'A new key' : o.fresh ? 'Connect this device' : 'Sync between devices', parent: true, class: 'pa-sync-sheet',
    body: [
      o.renew ? null : h('p', null, 'His progress goes to a private store on GitHub that belongs to your family, and each device reads it from there. Each device needs the key once.'),
      h('p', null, h('b', null, 'Already syncing another device? '), 'There, open Settings, "Sync between devices", and copy the key. Paste it here.'),
      howToGetKey(app.sync.store, hold),
      ui.field('Key', input),
      ui.note('The key opens his shared progress only. Treat it like a password, and do not post it anywhere.', { icon: '🔑', line: true }),
      err.el,
    ],
    actions: [
      {
        label: o.renew ? 'Use this key' : 'Connect', id: 'sync-connect',
        onClick: async () => {
          if (busy) return false;
          err.clear();
          if (!input.value.trim()) {
            err.show('Paste the key first.');
            return false;
          }
          busy = true;
          const btn = document.getElementById('sync-connect');
          if (btn) btn.disabled = true;
          const done = o.renew ? await app.sync.renew(input.value) : await connect(app, input.value, o);
          if (o.renew && done.ok) app.kids.shareSyncKey(input.value.trim());
          busy = false;
          if (btn) btn.disabled = false;
          if (!done.ok) {
            if (!done.cancelled) err.show(done.message);
            return false;
          }
          connected = true;
          return true;
        },
      },
      { label: 'Not now', kind: 'ghost', id: 'sync-cancel' },
    ],
  });
  // Going to GitHub and back must not lock the grown-up area while this sheet is open.
  for (const type of ['click', 'input']) sheet.el.addEventListener(type, hold);
  hold();
  return sheet.closed.then(() => {
    app.parent.releaseHold();
    return connected;
  });
}

async function copyKey(app) {
  const key = app.sync.key();
  try {
    await navigator.clipboard.writeText(key);
    app.toast('The key is copied. Paste it on the other device.');
  } catch (err) {
    ui.sheet({
      title: 'The key', parent: true,
      body: [h('p', null, 'Press and hold to select it, then copy.'), h('p.pa-key', { id: 'sync-key-text' }, key)], actions: [{ label: 'Done' }],
    });
  }
}

/** The card in Settings. It keeps its own words up to date while it is on the page. */
export function syncCard(app) {
  const card = ui.card({ title: 'Sync between devices', id: 'set-sync' });
  if (!app.sync) {
    card.append(h('p.muted', null, 'Sync is not available just now. Close the app and open it again.'));
    return card;
  }
  const box = h('div.stack');
  card.append(box);
  const fill = (...parts) => box.replaceChildren(...parts.filter(Boolean));

  const start = async (key) => {
    if (!key) {
      if (await openConnect(app)) app.toast('Sync is on.');
      draw();
      return;
    }
    const done = await connect(app, key);
    if (done.ok) app.toast('Sync is on.');
    else if (!done.cancelled) app.toast(done.message);
    draw();
  };

  function draw() {
    const s = app.sync.status();
    const key = app.sync.key() || app.kids.syncKey();             // another child on this device may be syncing already
    if (!s.on) {
      fill(
        h('p', null, key
          ? (app.kids.several() ? 'Sync is off for ' + (app.state.settings.childName || 'this child') + ' on this device.' : 'Sync is off on this device.') + ' Its progress stays here, and the shared copy stays where it is.'
          : 'Keep his progress the same on a tablet, a phone and a laptop. It is off until you switch it on.'),
        h('div.btn-row', null,
          key
            ? ui.button('Switch it on again', { icon: '🔄', id: 'set-sync-again', onClick: () => start(key) })
            : ui.button('Set up sync', { icon: '🔄', id: 'set-sync-start', onClick: () => start() }),
          app.sync.hasKey() ? ui.button('Forget the key', { kind: 'ghost', id: 'set-sync-forget', onClick: () => { leaveAll(app, {}); draw(); } }) : null));
      return;
    }
    const line = statusLine(app, s);
    fill(
      line.warn ? ui.note(line.text, { warn: true, icon: '⚠️' }) : h('p', { id: 'sync-status', role: 'status' }, h('b', null, 'Sync is on. '), line.text),
      s.replacedAt ? ui.note('On ' + ui.fmtDate(new Date(s.replacedAt)) + ' another device\'s progress was chosen for all his devices. What was here before is kept for 7 days under Backup.', { icon: 'ℹ️', line: true }) : null,
      h('div.btn-row', null,
        s.kind === 'key'
          ? ui.button('Put in a new key', { icon: '🔑', id: 'set-sync-renew', onClick: async () => { if (await openConnect(app, { renew: true })) app.toast('Sync is on again.'); draw(); } })
          : ui.button('Sync now', { icon: '🔄', id: 'set-sync-now', disabled: s.status === 'busy', onClick: () => { app.sync.now(); } }),
        ui.button('Copy the key for another device', { kind: 'ghost', icon: '📋', id: 'set-sync-copy', onClick: () => { copyKey(app); } }),
        ui.button('Stop on this device', {
          kind: 'ghost', id: 'set-sync-stop',
          onClick: async () => {
            const yes = await ui.confirmBox({
              title: 'Stop syncing on this device?', parent: true,
              text: 'His progress stays on this device, and on the others. From now on, what is done here is not shared.',
              yes: 'Stop syncing', no: 'Keep it on',
            });
            if (!yes) return;
            leaveAll(app, { forgetKey: false });
            draw();
          },
        })),
      h('p.muted.small', null, 'It syncs by itself a few seconds after a change, and when the app is opened. Without the internet everything still works, and it catches up later. The PIN, the sound and the running timer belong to each device.'));
  }

  draw();
  const onSync = () => {
    if (card.isConnected) draw();
    else document.removeEventListener('lt-sync', onSync);
  };
  document.addEventListener('lt-sync', onSync);
  return card;
}

/** For Home: a note when sync has stopped and a grown-up is needed, or null. */
export function syncNote(app) {
  if (!app.sync || !app.sync.isOn()) return null;
  const s = app.sync.status();
  const quiet = s.last ? Math.floor((app.now().getTime() - new Date(s.last).getTime()) / 86400000) : 0;
  if (s.status !== 'trouble' && quiet < 3) return null;
  return h('div.note.note--warn', { id: 'home-sync' },
    h('span.note__icon', { 'aria-hidden': 'true' }, '🔄'),
    h('div.stack.stack--tight', null,
      h('span', null, s.status === 'trouble' ? 'Sync has stopped. ' + s.words : 'This device last synced ' + ui.plural(quiet, 'day') + ' ago.'),
      h('a.pa-link', { href: '#/parent/settings' }, 'Open Settings')));
}

/** Before a backup, an undo or "Start fresh" replaces what is here: this device stops syncing, so the others do not change. */
export function stopFirst(app, forgetKey) {
  if (!app.sync || !app.sync.hasKey()) return false;
  const was = app.sync.isOn();
  app.sync.leave({ forgetKey: !!forgetKey });
  return was;
}
