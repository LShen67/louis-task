// Louis Task: the timer screen. One screen, three modes.
//   brush: a 2:00 ring round a monster mouth; the lit corner moves every 30 seconds.
//   music: a count-up ring with marks at the mini and the full length.
//   focus: a calm countdown, a chime, then a far-look (or a proper break).
// Timers run from the start time stored in the state (rules.timerView), so closing the app
// or reloading the page neither stops them nor lets them be skipped. This file only draws.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import * as rules from '../rules.js';
import * as lines from '../lines.js';
import { doneButtons, askHeader, startTimerFor, eyeDots, alreadyButton, openTaskSheet, openFocusSheet } from './tasksheet.js';

const CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const RESULT_MS = 10 * 60 * 1000;      // how long a finished far-look stays on this screen

// ---------------------------------------------------------------------------
// Keeping the screen awake (where the browser allows it)
// ---------------------------------------------------------------------------

let sentinel = null;
let wanted = false;
let asking = false;

function acquire() {
  if (sentinel || asking || !wanted) return;
  let wakeLock = null;
  try {
    wakeLock = typeof navigator !== 'undefined' ? navigator.wakeLock : null;
  } catch (err) {
    wakeLock = null;
  }
  if (!wakeLock || typeof wakeLock.request !== 'function') return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  asking = true;
  let request;
  try {
    request = wakeLock.request('screen');
  } catch (err) {
    asking = false;
    return;
  }
  Promise.resolve(request).then((lock) => {
    asking = false;
    if (!lock) return;
    if (!wanted) {
      try {
        const p = lock.release();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (err) { /* already let go */ }
      return;
    }
    sentinel = lock;
    if (typeof lock.addEventListener === 'function') {
      lock.addEventListener('release', () => {
        if (sentinel === lock) sentinel = null;
      });
    }
  }, () => {
    asking = false;
  });
}

function release() {
  const lock = sentinel;
  sentinel = null;
  if (!lock) return;
  try {
    const p = lock.release();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (err) { /* already let go */ }
}

/** The timer screen wants the screen to stay on (true) or no longer minds (false). */
function wantAwake(on) {
  wanted = !!on;
  if (wanted) {
    acquire();
    return;
  }
  // The screen is drawn again straight after its clean-up: only let go if nobody asked again.
  Promise.resolve().then(() => {
    if (!wanted) release();
  });
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wanted) acquire();
  });
}

// ---------------------------------------------------------------------------
// Drawing pieces
// ---------------------------------------------------------------------------

const R = 86;
const LEN = 2 * Math.PI * R;

/** A ring that fills clockwise from the top. ring.setFrac(0..1) moves it. marks: [{ at: 0..1, on }]. */
function ringNode(opts) {
  const o = opts || {};
  const marks = (o.marks || []).map((m, i) => {
    const a = ((m.at * 360) - 90) * Math.PI / 180;
    const p = (r) => `${(100 + r * Math.cos(a)).toFixed(1)}`;
    const q = (r) => `${(100 + r * Math.sin(a)).toFixed(1)}`;
    return `<line class="tm-ring__mark${m.on ? ' is-on' : ''}" data-mark="${i}" x1="${p(R - 12)}" y1="${q(R - 12)}" x2="${p(R + 12)}" y2="${q(R + 12)}"/>`;
  }).join('');
  const markup = '<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">' +
    `<circle class="tm-ring__track" cx="100" cy="100" r="${R}"/>` +
    `<circle class="tm-ring__go" cx="100" cy="100" r="${R}" stroke-dasharray="${LEN.toFixed(1)}" transform="rotate(-90 100 100)"/>` +
    marks + '</svg>';
  const el = ui.h('div', { class: ['tm-ring', o.class] },
    ui.h('div.tm-ring__art', { html: markup }),
    ui.h('div.tm-ring__inner', null, o.inner));
  const go = el.querySelector('.tm-ring__go');
  el.setFrac = (value) => {
    const f = Math.max(0, Math.min(1, Number(value) || 0));
    go.style.strokeDashoffset = String((LEN * (1 - f)).toFixed(1));
    go.style.opacity = f <= 0.002 ? '0' : '1';
    el.dataset.frac = f.toFixed(3);
  };
  el.setMarks = (states) => {
    el.querySelectorAll('.tm-ring__mark').forEach((line, i) => line.classList.toggle('is-on', !!states[i]));
  };
  el.setFrac(o.frac || 0);
  return el;
}

/**
 * The monster's mouth in four corners. 0 top left, 1 top right, 2 bottom right, 3 bottom left
 * (as he sees it). An original drawing: two eyes, a wide mouth, three teeth in each corner.
 */
function mouthMarkup() {
  const O = '#0A4F55';
  const xs = [34, 49, 64, 83, 98, 113];
  const corner = (n) => {
    const right = n === 1 || n === 2;
    const top = n < 2;
    const teeth = xs.slice(right ? 3 : 0, right ? 6 : 3)
      .map((x) => `<rect class="tm-tooth" x="${x}" y="${top ? 58 : 112}" width="13" height="20" rx="5"/>`).join('');
    const glow = `<rect class="tm-q__glow" x="${right ? 80 : 31}" y="${top ? 54 : 108}" width="49" height="28" rx="11"/>`;
    const sx = right ? 133 : 27;
    const sy = top ? 60 : 130;
    const spark = `<path class="tm-q__spark" transform="translate(${sx} ${sy})" d="M0 -7L1.8 -1.8L7 0L1.8 1.8L0 7L-1.8 1.8L-7 0L-1.8 -1.8Z"/>`;
    return `<g class="tm-q" data-q="${n}">${glow}${teeth}${spark}</g>`;
  };
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 156" aria-hidden="true" focusable="false">' +
    `<g stroke="${O}" stroke-width="4"><circle cx="58" cy="21" r="15" fill="#FFFFFF"/><circle cx="102" cy="21" r="15" fill="#FFFFFF"/></g>` +
    `<circle cx="60" cy="23" r="6.5" fill="${O}"/><circle cx="104" cy="23" r="6.500" fill="${O}"/>` +
    `<rect x="6" y="42" width="148" height="106" rx="46" fill="#2BB3A3" stroke="${O}" stroke-width="4"/>` +
    '<rect x="16" y="52" width="128" height="86" rx="38" fill="#083B42"/>' +
    '<ellipse cx="80" cy="121" rx="25" ry="12" fill="#FF9478"/>' +
    corner(0) + corner(1) + corner(2) + corner(3) +
    '</svg>';
}

function setCorners(face, quarter, finished) {
  face.querySelectorAll('.tm-q').forEach((g) => {
    const n = Number(g.dataset.q);
    g.classList.toggle('is-lit', !finished && n === quarter);
    g.classList.toggle('is-done', finished || n < quarter);
  });
}

/** How it went, for a must-do; one "Done" for something on the Fun shelf, which has no stars. */
function answerNode(view, onPick) {
  if (view.kind === 'fun') {
    return ui.h('div.tm-answer', null, ui.button('Done', { icon: '✅', big: true, block: true, id: 'tm-done-fun', onClick: () => onPick(null) }));
  }
  return ui.h('div.tm-answer', null, askHeader('How did it go?', 'tm-help'), doneButtons({ idPrefix: 'tm-done', onPick }));
}

function stopLink(label, onClick) {
  return ui.button(label || 'Stop', { kind: 'link', id: 'tm-stop', class: 'tm-stop', onClick });
}

function frame(app, root, title, extra, mem) {
  return ui.page(app, root, Object.assign({
    kind: 'bare', title, class: ['tm-page'].concat(extra && extra.classes ? extra.classes : []).join(' '),
    back: () => {
      if (mem) mem.result = null;
      app.go('#/today');
    },
    backLabel: 'Back to Today',
  }, extra && extra.page ? extra.page : {}));
}

// ---------------------------------------------------------------------------
// What the taps do
// ---------------------------------------------------------------------------

function stopNow(app, mem, words) {
  app.commit((s) => rules.stopTimer(s, { now: app.now() }), { silent: true });
  mem.ask = null;
  mem.result = null;
  app.go('#/today');
  if (words) app.toast(words);
}

/** A brush or music timer has been answered: tick the task, then let the coins land on Today. */
function finishTask(app, mem, view, how, variant) {
  const result = app.commit((s) => rules.completeTask(s, {
    taskId: view.taskId, how, variant: variant || undefined, now: app.now(),
  }), { silent: true });
  if (!result.ok) {
    app.toast(result.message);
    if (result.error === 'already-done' || result.error === 'not-scheduled' || result.error === 'no-task') {
      // The card was answered somewhere else (another tab, a grown-up): this timer has nothing left to do.
      stopNow(app, mem, '');
      return;
    }
    app.rerender();
    return;
  }
  mem.ask = null;
  app.mem.pendingFx = { events: result.events, taskId: view.taskId, at: Date.now() };
  app.go('#/today');
}

function finishFocus(app, mem) {
  const running = app.state.timer;
  if (!running || running.type !== 'focus') return;
  const activity = running.activity || null;
  const result = app.commit((s) => rules.focusFinish(s, { now: app.now() }), { silent: true });
  if (!result.ok) {
    if (result.error !== 'no-running-timer' && result.error !== 'too-early') app.toast(result.message);
    app.rerender();
    return;
  }
  mem.result = { session: result.session, activity, at: Date.now() };
  app.rerender();
  app.celebrate(result.events, { from: document.querySelector('.tm-result__pic') });
}

function look(app, mode) {
  const result = app.commit((s) => rules.focusLook(s, { mode, now: app.now() }), { silent: true });
  if (!result.ok) app.toast(result.message);
  app.rerender();
}

// ---------------------------------------------------------------------------
// Sounds as the timer moves on
// ---------------------------------------------------------------------------

function chimeFor(mem, view, n) {
  mem.chimes = { key: view.startedAt, n };
  audio.chime();
  audio.buzz([200, 120, 200]);
}

function sounds(prev, cur, mem) {
  if (cur.type === 'brush') {
    if (!prev.done && cur.done) {
      audio.done();
      audio.buzz(160);
    } else if (!cur.done && cur.quarter !== prev.quarter) audio.tick();
  } else if (cur.type === 'music') {
    if (!prev.fullReached && cur.fullReached) {
      audio.done();
      audio.buzz(160);
    } else if (!prev.miniReached && cur.miniReached) audio.tick();
  } else if (cur.type === 'focus') {
    const mine = mem.chimes && mem.chimes.key === cur.startedAt ? mem.chimes.n : 0;
    if (prev.phase === 'focus' && cur.phase !== 'focus' && mine < 1) chimeFor(mem, cur, 1);
    else if (cur.phase === 'chime' && cur.sinceChime >= 60 && mine === 1) chimeFor(mem, cur, 2);   // once more after a minute
    if (prev.phase === 'look' && cur.phase === 'lookDone') {
      audio.chime();
      audio.buzz(160);
    }
  }
}

/** The screen is kept awake while something is counting, not while the screen waits for an answer. */
function needsAwake(view) {
  if (view.type === 'brush') return !view.done;
  if (view.type === 'music') return view.elapsed < view.fullAt + 300;
  return view.phase !== 'late';
}

/** What has to change for the screen to be drawn again (everything else is updated in place). */
function stageKey(view, mem) {
  if (view.type === 'brush') return `brush|${view.done}`;
  if (view.type === 'music') return ['music', view.miniReached, view.fullReached, mem.ask ? mem.ask.variant : ''].join('|');
  return ['focus', view.phase, view.look ? view.look.mode : '', view.coinsLeft].join('|');
}

// ---------------------------------------------------------------------------
// Brush
// ---------------------------------------------------------------------------

function drawBrush(app, root, view, mem) {
  const body = frame(app, root, view.name, { classes: ['tm-page--brush'] }, mem);
  const face = ui.h('div.tm-mouth', { html: mouthMarkup() });
  setCorners(face, view.quarter, view.done);
  const ring = ringNode({ frac: view.elapsed / view.total, inner: face, class: 'tm-ring--brush' });

  if (view.done) {
    body.append(ring,
      ui.h('h2.tm-title', { id: 'tm-title' }, "Spit, don't rinse."),
      ui.h('p.tm-lead', null, 'The timer has finished.'),
      answerNode(view, (how) => finishTask(app, mem, view, how)));
    return null;
  }

  const time = ui.h('p.tm-time', { role: 'timer', 'aria-live': 'off', id: 'tm-time' }, ui.fmtClock(view.remaining));
  const corner = ui.h('p.tm-corner', { id: 'tm-corner', 'aria-live': 'polite' }, `Brush: ${CORNERS[view.quarter].toLowerCase()}`);
  const dots = ui.h('div.tm-steps', { 'aria-hidden': 'true' },
    CORNERS.map((name, i) => ui.h('span', { class: ['tm-steps__dot', i < view.quarter && 'is-done', i === view.quarter && 'is-on'] })));
  body.append(ring, time, corner, dots,
    alreadyButton(() => openTaskSheet(app, view.taskId, { already: true })),
    stopLink('Stop', () => stopNow(app, mem, "Stopped early. Nothing was saved, and that's fine.")));

  return (cur) => {
    ring.setFrac(cur.elapsed / cur.total);
    time.textContent = ui.fmtClock(cur.remaining);
    if (corner.dataset.q !== String(cur.quarter)) {
      corner.dataset.q = String(cur.quarter);
      corner.textContent = `Brush: ${CORNERS[cur.quarter].toLowerCase()}`;
      setCorners(face, cur.quarter, cur.done);
      dots.childNodes.forEach((dot, i) => {
        dot.classList.toggle('is-done', i < cur.quarter);
        dot.classList.toggle('is-on', i === cur.quarter);
      });
    }
  };
}

// ---------------------------------------------------------------------------
// Music
// ---------------------------------------------------------------------------

function drawMusic(app, root, view, mem) {
  const body = frame(app, root, view.name, { classes: ['tm-page--music'] }, mem);
  const asking = !!(mem.ask && mem.ask.taskId === view.taskId && view.miniReached);
  const time = ui.h('span.tm-time.tm-time--in', { role: 'timer', 'aria-live': 'off', id: 'tm-time' }, ui.fmtClock(view.elapsed));
  const ring = ringNode({
    frac: view.elapsed / view.fullAt,
    marks: [{ at: view.miniAt / view.fullAt, on: view.miniReached }, { at: 1, on: view.fullReached }],
    inner: [ui.h('span.tm-ring__icon.emoji', { 'aria-hidden': 'true' }, view.icon), time],
    class: 'tm-ring--music',
  });
  const legend = ui.h('ul.tm-legend', null,
    view.miniAt >= view.fullAt ? null : ui.h('li', { class: ['tm-legend__item', view.miniReached && 'is-on'], dataset: { mark: 'mini' } },
      ui.h('span.tm-legend__mark', { 'aria-hidden': 'true' }),
      ui.h('span', null, `Mini at ${ui.fmtClock(view.miniAt)}`), ui.coins(view.miniCoins, { size: 'sm' })),
    ui.h('li', { class: ['tm-legend__item', view.fullReached && 'is-on'], dataset: { mark: 'full' } },
      ui.h('span.tm-legend__mark', { 'aria-hidden': 'true' }),
      ui.h('span', null, `Full at ${ui.fmtClock(view.fullAt)}`), ui.coins(view.fullCoins, { size: 'sm' })));
  body.append(ring);

  if (asking) {
    const variant = view.fullReached ? 'full' : mem.ask.variant;
    body.append(
      ui.h('h2.tm-title', { id: 'tm-title' }, variant === 'full' ? 'Full session done.' : 'A mini session.'),
      answerNode(view, (how) => finishTask(app, mem, view, how, view.fullReached ? 'full' : variant)));
    if (!view.fullReached) {
      body.append(ui.button('Keep playing', {
        kind: 'link', id: 'tm-keep',
        onClick: () => {
          mem.ask = null;
          app.rerender();
        },
      }));
    }
  } else {
    body.append(legend);
    if (view.note) {
      body.append(ui.h('p.tm-weekly', null, ui.emoji('📝'), ui.h('span', null, ui.h('b', null, 'This week: '), view.note)));
    }
    if (view.fullReached) {
      body.append(ui.button(`Full session done (${ui.coinsText(view.fullCoins)})`, {
        kind: 'gold', big: true, block: true, id: 'tm-full',
        onClick: () => {
          mem.ask = { taskId: view.taskId, variant: 'full' };
          app.rerender();
        },
      }));
    } else if (view.miniReached) {
      body.append(
        ui.button(`Finish as a mini (${ui.coinsText(view.miniCoins)})`, {
          block: true, id: 'tm-mini',
          onClick: () => {
            mem.ask = { taskId: view.taskId, variant: 'mini' };
            app.rerender();
          },
        }),
        ui.h('p.tm-note', null, 'Or keep going for the full session.'));
    } else {
      body.append(ui.h('p.tm-lead', null, 'Play away. The ring fills as you go.'));
    }
    if (!view.fullReached) body.append(alreadyButton(() => openTaskSheet(app, view.taskId, { already: true })));
    body.append(stopLink('Stop', () => {
      const cur = rules.timerView(app.state, app.now());
      const early = !(cur && cur.miniReached);
      ui.sheet({
        title: early ? 'Want to carry on later?' : 'Stop without finishing?',
        class: 'td-sheet',
        body: [ui.h('p', null, early
          ? 'Nothing is saved yet. You can start again whenever you like.'
          : 'Nothing will be saved. Or go back and finish as a mini.')],
        actions: [
          { label: 'Keep playing', id: 'tm-stop-no' },
          { label: 'Stop for now', kind: 'ghost', id: 'tm-stop-yes', onClick: () => stopNow(app, mem, 'OK. Nothing was saved this time.') },
        ],
      });
    }));
  }

  return (cur) => {
    ring.setFrac(cur.elapsed / cur.fullAt);
    time.textContent = ui.fmtClock(cur.elapsed);
  };
}

// ---------------------------------------------------------------------------
// Focus
// ---------------------------------------------------------------------------

function confirmStop(app, mem) {
  ui.sheet({
    title: 'Stop the timer?',
    class: 'td-sheet',
    body: [ui.h('p', null, 'Stopping early is fine. There are no coins for this one.')],
    actions: [
      { label: 'Keep going', id: 'tm-stop-no' },
      { label: 'Stop', kind: 'ghost', id: 'tm-stop-yes', onClick: () => stopNow(app, mem, "Stopped early. That's fine.") },
    ],
  });
}

function drawFocus(app, root, view, mem) {
  const calm = view.phase === 'focus' || (view.phase === 'look' && view.look && view.look.mode === 'look');
  const body = frame(app, root, 'Focus timer', { classes: ['tm-page--focus', calm ? 'tm-page--calm' : 'tm-page--wake'] }, mem);
  body.dataset.phase = view.phase;

  if (view.phase === 'focus') {
    const time = ui.h('span.tm-time.tm-time--in', { role: 'timer', 'aria-live': 'off', id: 'tm-time' }, ui.fmtClock(view.remaining));
    const ring = ringNode({
      frac: view.elapsed / view.total, class: 'tm-ring--focus',
      inner: [ui.h('span.tm-ring__icon.emoji', { 'aria-hidden': 'true' }, view.icon), time],
    });
    body.append(ring, ui.h('p.tm-lead', null, 'When it chimes, look far away within 10 minutes.'));
    if (!view.coinsLeft) body.append(ui.h('p.tm-note', { id: 'tm-cap' }, 'Coins for this are done for today. The timer still works.'));
    if (view.coinsLeft) body.append(alreadyButton(() => openFocusSheet(app)));
    body.append(stopLink('Stop', () => confirmStop(app, mem)));
    return (cur) => {
      ring.setFrac(cur.elapsed / cur.total);
      time.textContent = ui.fmtClock(cur.remaining);
    };
  }

  if (view.phase === 'chime' || view.phase === 'late') {
    const late = view.phase === 'late';
    const thing = lines.spot(view.startedAt);
    body.append(
      ui.h('div.tm-far', { 'aria-hidden': 'true' }, ui.h('span.emoji', null, '🪟'), ui.h('span.emoji', null, '👀')),
      ui.h('h2.tm-title', { id: 'tm-title' }, late ? 'Welcome back.' : 'Look far away.'),
      ui.h('p.tm-lead', null, late
        ? 'You can still rest your eyes with a far-look. No coins for this one.'
        : 'Find something out of the window.'),
      ui.h('p.tm-spot', null, `Can you spot ${thing}?`));
    if (!late && !view.coinsLeft) body.append(ui.h('p.tm-note', { id: 'tm-cap' }, 'Coins for this are done for today.'));
    const row = ui.h('div.btn-row.tm-btns');
    row.append(ui.button("I'm looking", { icon: '👀', big: true, id: 'tm-look', onClick: () => look(app, 'look') }));
    if (late) {
      row.append(ui.button(`Start a fresh ${Math.round(view.total / 60)} minutes`, {
        kind: 'ghost', big: true, icon: '⏱️', id: 'tm-fresh',
        onClick: () => startTimerFor(app, view.taskId, { activity: view.activity }),
      }));
    } else {
      row.append(ui.button('Proper break', { kind: 'ghost', big: true, icon: '🚶', id: 'tm-break', onClick: () => look(app, 'break') }));
    }
    body.append(row);
    if (!late) body.append(ui.h('p.tm-note', null, 'A proper break: stand up, get a drink, look outside.'));
    body.append(late
      ? stopLink("I've finished", () => stopNow(app, mem, ''))
      : stopLink('Stop', () => confirmStop(app, mem)));
    return null;
  }

  // The far-look itself.
  const mode = view.look ? view.look.mode : 'look';
  if (mode === 'break') {
    const ready = view.phase === 'lookDone';
    body.append(
      ui.h('div.tm-far', { 'aria-hidden': 'true' }, ui.h('span.emoji', null, '🚶'), ui.h('span.emoji', null, '🥤')),
      ui.h('h2.tm-title', { id: 'tm-title' }, 'Proper break.'),
      ui.h('p.tm-lead', null, 'Stand up, get a drink, look outside.'),
      ui.button("I'm back", { big: true, block: true, icon: '👋', id: 'tm-back', disabled: !ready, onClick: () => finishFocus(app, mem) }),
      ready ? null : ui.h('p.tm-note', null, 'A little longer first. The button wakes up soon.'));
    return null;
  }
  const count = ui.h('span.tm-time.tm-time--in.tm-time--big', { role: 'timer', 'aria-live': 'off', id: 'tm-time' }, String(view.look.remaining));
  const ring = ringNode({
    frac: (view.look.total - view.look.remaining) / view.look.total, class: 'tm-ring--look', inner: count,
  });
  body.append(ring,
    ui.h('h2.tm-title', { id: 'tm-title' }, 'Keep looking far away.'),
    ui.h('p.tm-lead', null, 'A chime will tell you when. No need to watch the screen.'));
  return (cur) => {
    if (!cur.look) return;
    ring.setFrac((cur.look.total - cur.look.remaining) / cur.look.total);
    count.textContent = String(cur.look.remaining);
  };
}

function drawResult(app, root, mem) {
  const r = mem.result;
  const s = r.session;
  const body = frame(app, root, 'Focus timer', { classes: ['tm-page--result'], page: { wallet: true } }, mem);
  const day = rules.dayView(app.state, null, app.now(), { open: app.parent.preview });
  const f = day.focus;
  const box = ui.h('div.tm-result', { dataset: { paid: s.paid ? 'true' : 'false', n: String(s.n) } },
    ui.h('div.tm-result__pic', { 'aria-hidden': 'true' }, ui.h('span.emoji', null, '👀')),
    ui.h('h2.tm-title', { id: 'tm-title' }, 'Eyes rested.'),
    ui.h('p.tm-lead', null, `That was your ${ui.ordinal(s.n)} far-look today.`));
  if (s.paid) box.append(ui.coins(s.coins, { plus: true, size: 'lg' }));
  else if (s.overCap) box.append(ui.h('p.tm-note', { id: 'tm-cap' }, 'Coins for this are done for today.'));
  else box.append(ui.h('p.tm-note', null, 'No coins for this one. The far-look came a little later.'));
  if (f) box.append(eyeDots(f));
  if (s.paid && f && !f.coinsLeft) {
    box.append(ui.h('p.tm-note', { id: 'tm-cap' }, 'Coins for this are done for today. The timer still works.'));
  }
  body.append(box);
  const row = ui.h('div.btn-row.tm-btns');
  if (f && f.canStart) {
    row.append(ui.button(`Another ${f.minutes} minutes`, {
      icon: '⏱️', big: true, id: 'tm-again',
      onClick: () => startTimerFor(app, f.taskId, { activity: r.activity }),
    }));
  }
  row.append(ui.button("I've finished", {
    kind: 'ghost', big: true, id: 'tm-finished',
    onClick: () => {
      mem.result = null;
      app.go('#/today');
    },
  }));
  body.append(row);
}

function drawIdle(app, root, params, mem) {
  const body = frame(app, root, 'Timer', null, mem);
  const day = rules.dayView(app.state, null, app.now(), { open: app.parent.preview });
  const wantedId = params.task || params.id || '';
  const card = wantedId ? day.cards.find((c) => c.taskId === wantedId && c.timer && c.status === 'todo') : null;
  const focus = day.focus && wantedId === day.focus.taskId && day.focus.canStart ? day.focus : null;
  if (card || focus) {
    const name = card ? card.name : 'Focus timer';
    body.append(
      ui.h('div.tm-far', { 'aria-hidden': 'true' }, ui.h('span.emoji', null, card ? card.icon : focus.icon || '👀')),
      ui.h('h2.tm-title', { id: 'tm-title' }, name),
      ui.h('p.tm-lead', null, card ? card.doneMeans : 'When it chimes, look far away within 10 minutes.'),
      ui.button(focus ? `Start ${focus.minutes} minutes` : 'Start the timer', {
        icon: '⏱️', big: true, block: true, id: 'tm-start',
        onClick: () => startTimerFor(app, card ? card.taskId : focus.taskId),
      }));
    return;
  }
  body.append(ui.empty({
    icon: '⏱️', title: 'No timer is running',
    text: 'Pick a card on Today to start one.',
    action: ui.button('Back to Today', { href: '#/today', id: 'tm-home' }),
  }));
}

// ---------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------

export function render(app, root, params) {
  const mem = app.mem.timer || (app.mem.timer = {});
  const view = rules.timerView(app.state, app.now());

  if (!view) {
    wantAwake(false);
    mem.ask = null;
    if (mem.result && Math.abs(Date.now() - mem.result.at) < RESULT_MS) drawResult(app, root, mem);
    else {
      mem.result = null;
      drawIdle(app, root, params || {}, mem);
    }
    return null;
  }

  mem.result = null;
  if (mem.ask && mem.ask.taskId !== view.taskId) mem.ask = null;
  let update = null;
  if (view.type === 'brush') update = drawBrush(app, root, view, mem);
  else if (view.type === 'music') update = drawMusic(app, root, view, mem);
  else update = drawFocus(app, root, view, mem);

  // A timer that was already chiming when the screen opened chimes once (where sound is unlocked).
  if (view.type === 'focus' && view.phase !== 'focus' && !(mem.chimes && mem.chimes.key === view.startedAt)) {
    if (view.phase === 'chime' && view.sinceChime < 60) chimeFor(mem, view, 1);
    else mem.chimes = { key: view.startedAt, n: 2 };
  }

  const key = stageKey(view, mem);
  let prev = view;
  let stopped = false;
  let awake = needsAwake(view);
  const autoFinish = (v) => v.type === 'focus' && v.phase === 'lookDone' && v.look && v.look.mode === 'look';
  const beat = () => {
    if (stopped) return;
    const cur = rules.timerView(app.state, app.now());
    if (!cur || cur.taskId !== prev.taskId || cur.startedAt !== prev.startedAt) {
      app.rerender();
      return;
    }
    sounds(prev, cur, mem);
    prev = cur;
    if (needsAwake(cur) !== awake) {
      awake = !awake;
      wantAwake(awake);
    }
    if (autoFinish(cur)) {
      finishFocus(app, mem);          // the 20-second ring has ended: he need not touch the screen
      return;
    }
    if (stageKey(cur, mem) !== key) {
      app.rerender();
      return;
    }
    if (update) update(cur);
  };
  const interval = setInterval(beat, 250);
  if (autoFinish(view)) {
    Promise.resolve().then(() => {
      if (!stopped) finishFocus(app, mem);
    });
  }
  wantAwake(awake);

  return () => {
    stopped = true;
    clearInterval(interval);
    wantAwake(false);
  };
}
