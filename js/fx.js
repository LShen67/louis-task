// Louis Task: the coin moment.
//   celebrate(app, events, opts)   the events an engine call returned
//   deliver(app, delivery, opts)   what arrived while he was away (rules.delivery)
// Coins fly into the wallet, the number counts up and one line names what he did.
// Bigger moments (a sunny day, Captain, a Sun chest, a new Tower floor, a medal, the
// companion growing) get a full-screen version. Fun tasks get a small quiet "+10".
// A tap anywhere closes it. The small ones also close by themselves; the full-screen
// one stays until it is tapped, so there is always time to read it. With reduced
// motion nothing flies and nothing counts: the same words are shown still.

import * as ui from './ui.js';
import * as audio from './audio.js';
import * as lines from './lines.js';
import { levelView } from './levels.js';

const SMALL_MS = 1700;       // "about 1.5 seconds"
const PENDING_MS = 2600;     // a longer line to read
const QUIET_MS = 1300;

let current = null;          // the moment on screen now: { close() }
let leftGrownupsAt = 0;      // when a grown-up page was last left (the time of day, in milliseconds)

// The time of day, not performance.now(): that one can stand still while a device sleeps, and a grown-up who
// handed the device back last night must not count as "just here" the next morning.
function clock() {
  return Date.now();
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // The shell's own listener runs first and draws the new page, so Today asks a moment later.
  window.addEventListener('hashchange', (ev) => {
    try {
      const old = new URL(ev.oldURL).hash || '';
      if (/^#\/(parent|pin|setup)/.test(old)) leftGrownupsAt = clock();
    } catch (err) { /* only a courtesy */ }
  });
}

/**
 * True just after someone left the grown-up area (the person holding the device is then a grown-up,
 * so Today keeps his delivery for him to open himself).
 */
export function cameFromGrownups(ms) {
  const since = clock() - leftGrownupsAt;
  return since >= 0 && since < (ms || 4000);
}

/** Ends words that a person typed with a full stop, unless they already end a sentence. */
function stop(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function sum(list) {
  return list.reduce((total, e) => total + (Number(e.amount) || 0), 0);
}

function companionOf(app) {
  try {
    return levelView(app.state, app.now()).companion || null;
  } catch (err) {
    return null;
  }
}

function monsterName(app, companion) {
  return (companion && companion.name) || 'Your monster';
}

/** A small original drawing of a chest with a sun on it, for the Sun chest. */
function chestMarkup() {
  const O = '#0A4F55';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 104" aria-hidden="true" focusable="false">' +
    '<g stroke="#FFF8E7" stroke-width="9" stroke-linejoin="round" fill="#FFF8E7">' +
    '<path d="M16 50C16 28 34 14 60 14s44 14 44 36v40H16z"/></g>' +
    `<path d="M16 50C16 28 34 14 60 14s44 14 44 36z" fill="#2BB3A3" stroke="${O}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M16 50h88v40H16z" fill="#1E9488" stroke="${O}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M34 20v70M86 20v70" stroke="#F5B301" stroke-width="8"/>` +
    `<path d="M34 20v70M86 20v70" stroke="${O}" stroke-width="1.5" opacity=".35"/>` +
    `<path d="M16 50h88" stroke="${O}" stroke-width="4"/>` +
    `<circle cx="60" cy="52" r="13" fill="#F5B301" stroke="#B87400" stroke-width="3"/>` +
    '<g stroke="#B87400" stroke-width="3" stroke-linecap="round">' +
    '<path d="M60 31v5M60 68v5M39 52h5M76 52h5M45 37l3.5 3.5M71.500 63.500l3.500 3.500M75 37l-3.500 3.500M48.500 63.500L45 67"/></g>' +
    '</svg>';
}

function boxOf(markup) {
  const m = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(String(markup || ''));
  return m ? [Number(m[1]), Number(m[2])] : [1, 1];
}

function artNode(markup, className) {
  const [w, h] = boxOf(markup);
  const el = ui.svg(markup, ['fx-art', className]);
  el.style.aspectRatio = `${w} / ${h}`;
  return el;
}

/**
 * Works out what to show for a list of events, without touching the page.
 * -> { kind: 'quiet' | 'small' | 'pending' | 'big', total, pending, line, honest, rows, hero, taskId }
 */
export function describe(app, events) {
  const list = (Array.isArray(events) ? events : []).filter((e) => e && typeof e === 'object');
  const settings = (app && app.state && app.state.settings) || {};
  const companion = companionOf(app);
  const earns = list.filter((e) => e.type === 'earn');
  const waiting = list.filter((e) => e.type === 'pending');
  const bonuses = list.filter((e) => e.type === 'bonus');
  const total = sum(earns) + sum(bonuses);
  const pending = sum(waiting);

  let line = '';
  let honest = '';
  let taskId = null;
  // Events from rules.delivery() carry their own words: they are shown as labelled rows instead.
  const first = earns.find((e) => !e.text) || waiting[0] || null;
  if (first) {
    taskId = first.taskId || null;
    const seed = first.tickId || `${first.taskId}|${first.day}`;
    if (first.focus) line = lines.focusLine(first.n, seed);
    else {
      line = lines.doneLine({
        taskId: first.taskId, how: first.how, variant: first.variant, fun: !!first.quiet, name: first.name, seed,
      }, settings);
    }
    if (first.how === 'reminded') honest = lines.honestLine(seed);
  }

  const rows = [];
  let hero = null;
  const lead = (rank, kind, title, extra) => {
    if (!hero || rank > hero.rank) hero = Object.assign({ rank, kind, title }, extra || {});
  };
  for (const e of list) {
    if (e.type === 'earn' && e.text) {
      rows.push({ kind: 'landed', icon: '⭐', title: e.text, text: '', amount: Number(e.amount) || 0 });
      lead(10, 'delivery', 'While you were away');
    } else if (e.type === 'sunny') {
      const text = e.total > 1 ? `${ui.fmt(e.total)} sunny days so far.` : 'Your first sunny day.';
      rows.push({ kind: 'sunny', icon: '☀️', title: 'Sunny day!', text });
      lead(40, 'sunny', 'Sunny day!');
    } else if (e.type === 'bonus') {
      const amount = Number(e.amount) || 0;
      if (e.sub === 'captain') {
        const why = String(e.reason || '3 stars by myself').replace('by myself', 'by yourself');
        rows.push({ kind: 'captain', icon: '🧢', title: 'Captain!', text: stop(why), amount });
        lead(50, 'captain', 'Captain!');
      } else if (e.sub === 'allDone') {
        rows.push({ kind: 'allDone', icon: '🎉', title: 'All done!', text: 'Every must-do ticked.', amount });
        lead(30, 'allDone', 'All done!');
      } else if (e.sub === 'sunChest') {
        rows.push({ kind: 'sunChest', icon: '🌞', title: 'Sun chest!', text: stop(e.reason || 'Sunny days'), amount });
        lead(70, 'sunChest', 'Sun chest!');
      } else if (e.sub === 'graduation') {
        rows.push({ kind: 'gift', icon: '🏅', title: 'Graduation gift', text: stop(e.reason || 'Something you just do now'), amount });
        lead(65, 'graduation', 'Graduation!');
      } else {
        rows.push({ kind: 'grownup', icon: '🎁', title: 'Surprise from a grown-up', text: stop(e.reason), amount });
        lead(20, 'grownup', 'A surprise!');
      }
    } else if (e.type === 'floor') {
      if (e.flag) {
        rows.push({ kind: 'floor', icon: '🚩', title: 'A gold flag for your Tower!', text: '' });
        lead(80, 'floor', 'A gold flag!', { floor: 11, flags: Number(e.n) || 1 });
      } else {
        rows.push({ kind: 'floor', icon: '🏰', title: 'New Tower floor!', text: `Floor ${e.floor}.` });
        lead(80, 'floor', 'New Tower floor!', { floor: Number(e.floor) || 1, flags: 0 });
      }
    } else if (e.type === 'egg') {
      rows.push({ kind: 'egg', icon: '🥚', title: 'An egg is waiting in your Tower', text: '' });
    } else if (e.type === 'grow') {
      const who = monsterName(app, companion);
      rows.push({ kind: 'grow', icon: '🌱', title: `${who} grew!`, text: 'The stars you earned by yourself did that.' });
      lead(60, 'grow', `${who} grew!`);
    } else if (e.type === 'medal') {
      rows.push({ kind: 'medal', icon: '🏅', title: 'A new medal!', text: `${ui.fmt(e.n)} sunny days.`, n: e.n });
      lead(75, 'medal', 'A new medal!', { n: e.n });
    } else if (e.type === 'bestRun') {
      rows.push({ kind: 'bestRun', icon: '🌤️', title: `Best run: ${ui.fmt(e.n)} sunny days`, text: '' });
    } else if (e.type === 'graduated') {
      // The gift that comes with it carries the words; on its own it still gets a line.
      if (!list.some((x) => x.type === 'bonus' && x.sub === 'graduation')) {
        rows.push({ kind: 'graduated', icon: '🎓', title: 'Something you just do now', text: stop(e.name) });
      }
      lead(66, 'graduation', 'Graduation!');
    }
  }

  let kind = 'small';
  if (rows.length) kind = 'big';
  else if (!earns.length && waiting.length) kind = 'pending';
  else if (earns.length && earns.every((e) => e.quiet)) kind = 'quiet';
  else if (!earns.length && !waiting.length) kind = 'none';
  return { kind, total, pending, line, honest, rows, hero, taskId, companion };
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function centreOf(from) {
  let r = from;
  if (r && typeof r.getBoundingClientRect === 'function') r = r.getBoundingClientRect();
  if (r && Number.isFinite(r.left) && Number.isFinite(r.width) && (r.width > 0 || r.height > 0)) {
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  if (r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.width === undefined) return { x: r.x, y: r.y };
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.62 };
}

/** Coins that fly from one place to another, over everything. Returns how long the flight takes. */
function fly(from, to, count, outline) {
  if (!to || ui.reducedMotion()) return 0;
  const start = centreOf(from);
  start.x = Math.max(24, Math.min(window.innerWidth - 24, start.x));
  start.y = Math.max(24, Math.min(window.innerHeight - 24, start.y));
  const end = centreOf(to);
  const host = document.getElementById('layers') || document.body;
  const layer = ui.h('div.fx-fly', { 'aria-hidden': 'true' });
  host.append(layer);
  const markup = outline ? ui.artMarkup('coinSvg', { outline: true }) : ui.artMarkup('coinSvg');
  const each = 620;
  const gap = 70;
  let left = count;
  const done = (node) => {
    node.remove();
    left -= 1;
    if (left <= 0) layer.remove();
  };
  for (let i = 0; i < count; i += 1) {
    const coin = ui.svg(markup, 'fx-coin');
    const jx = ((i * 37) % 41) - 20;
    const jy = ((i * 53) % 31) - 15;
    coin.style.left = `${start.x + jx - 18}px`;
    coin.style.top = `${start.y + jy - 18}px`;
    layer.append(coin);
    const dx = end.x - start.x - jx;
    const dy = end.y - start.y - jy;
    if (typeof coin.animate !== 'function') {
      done(coin);
      continue;
    }
    const anim = coin.animate([
      { transform: 'translate(0, 0) scale(.5)', opacity: 0 },
      { transform: `translate(${dx * 0.12}px, ${dy * 0.12 - 46}px) scale(1.15)`, opacity: 1, offset: 0.28 },
      { transform: `translate(${dx}px, ${dy}px) scale(.55)`, opacity: 1 },
    ], { duration: each, delay: i * gap, easing: 'cubic-bezier(.3, .1, .3, 1)', fill: 'both' });
    anim.onfinish = () => done(coin);
    anim.oncancel = () => done(coin);
  }
  return each + (count - 1) * gap;
}

function coinCount(amount) {
  return Math.max(3, Math.min(8, Math.round((Number(amount) || 0) / 5)));
}

/**
 * Counts the wallet on the page up from what it held before to what it holds now.
 * Returns a function that settles it at once.
 */
function countWallet(app, total, delay) {
  const chip = ui.walletEl();
  const num = chip && chip.querySelector('[data-wallet-n]');
  if (!num || !(total > 0)) return () => {};
  const balance = app.wallet().balance;
  const before = Math.max(0, balance - total);
  let stop = null;
  let timer = null;
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    if (stop) stop();
    if (num.isConnected) num.textContent = ui.fmt(app.wallet().balance);
    chip.classList.remove('fx-bump');
  };
  if (ui.reducedMotion()) {
    num.textContent = ui.fmt(balance);
    return settle;
  }
  num.textContent = ui.fmt(before);
  const go = () => {
    timer = null;
    if (settled) return;
    chip.classList.add('fx-bump');
    stop = ui.countUp(num, before, balance, 700);
  };
  if (delay > 0) timer = setTimeout(go, delay);
  else go();
  return settle;
}

/** The Tower bar, moving from where it was to where it is now. */
function towerBar(app, total) {
  if (!(total > 0)) return null;
  let lv;
  try {
    lv = levelView(app.state, app.now());
  } catch (err) {
    return null;
  }
  if (!lv || !lv.progress || !lv.nextFloor) return null;
  const span = Math.max(1, lv.progress.to - lv.progress.from);
  const have = Math.max(0, Math.min(span, lv.progress.have));
  const before = Math.max(0, have - total);
  const still = ui.reducedMotion();
  const bar = ui.progress({ value: still ? have : before, max: span, label: 'Tower' });
  if (!still) {
    const fill = bar.querySelector('.progress__fill');
    const pct = Math.round((have / span) * 1000) / 10;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!fill) return;
      fill.style.width = `${pct}%`;
      if (have > 0) fill.removeAttribute('data-empty');
    }));
  }
  const what = lv.nextFloor.flag ? 'the next flag' : 'the next floor';
  return ui.h('div.fx-tower', null,
    ui.h('span.fx-tower__icon', { 'aria-hidden': 'true', html: ui.iconMarkup('tower') }),
    ui.h('div.fx-tower__bar', null, bar,
      ui.h('span.fx-tower__text', null, `${ui.fmt(lv.nextFloor.toGo)} to ${what}`)));
}

/**
 * Keeps the line for the companion's speech bubble on Today, so it can be read after the moment has gone.
 * Returns a function that puts it in the bubble that is on the page now.
 */
function say(app, plan) {
  if (!plan.line) return () => {};
  const text = plan.honest ? `${plan.line} ${plan.honest}` : plan.line;
  const mem = app.mem.today || (app.mem.today = { more: {} });
  mem.said = { text, at: app.now().getTime() };
  return () => {
    const bubble = document.querySelector('[data-td-bubble]');
    if (bubble && mem.said && mem.said.text === text) bubble.textContent = text;
  };
}

function closeCurrent() {
  const c = current;
  current = null;
  if (c) {
    try {
      c.close();
    } catch (err) { /* already gone */ }
  }
}

function rowNode(row) {
  return ui.h('li.fx-row', { dataset: { fxRow: row.kind || '' } },
    ui.h('span.fx-row__icon.emoji', { 'aria-hidden': 'true' }, row.icon || '⭐'),
    ui.h('span.fx-row__main', null,
      ui.h('span.fx-row__title', null, row.title || ''),
      row.text ? ui.h('span.fx-row__text', null, row.text) : null),
    row.amount ? ui.h('span.fx-row__end', null, ui.coins(row.amount, { plus: row.amount > 0, size: 'sm' })) : null);
}

function heroNode(app, plan) {
  const hero = plan.hero;
  const c = plan.companion || {};
  if (!hero) return null;
  if (hero.kind === 'sunny') return artNode(ui.artMarkup('sunSvg'), 'fx-art--sun');
  if (hero.kind === 'captain') return ui.monster(app, { mood: 'cheer', hat: 'captain', size: 'lg', class: 'fx-art--monster' });
  if (hero.kind === 'grow') return ui.monster(app, { mood: 'cheer', size: 'lg', class: 'fx-art--monster' });
  if (hero.kind === 'sunChest') return artNode(chestMarkup(), 'fx-art--chest');
  if (hero.kind === 'floor') {
    return artNode(ui.artMarkup('towerSvg', { floors: Math.max(0, Math.min(11, hero.floor || 0)), flags: hero.flags || 0 }), 'fx-art--tower');
  }
  if (hero.kind === 'medal') return artNode(ui.artMarkup('medalSvg', hero.n), 'fx-art--medal');
  if (hero.kind === 'graduation') return artNode(ui.artMarkup('medalSvg', 'task'), 'fx-art--medal');
  if (hero.kind === 'allDone') {
    const markup = ui.artMarkup('hammockSvg', c.id, { stage: c.stage, hat: c.hat, paint: c.paint, extra: c.extra });
    if (markup) return artNode(markup, 'fx-art--hammock');
    return ui.monster(app, { mood: 'cheer', size: 'lg', class: 'fx-art--monster' });
  }
  return ui.h('span.fx-art.fx-art--emoji.emoji', { 'aria-hidden': 'true' }, hero.kind === 'delivery' ? '📬' : '🎁');
}

function open(app, o) {
  // o: { content, kind, ms, label, sticky, onClose }
  const settle = [];
  const layer = ui.overlay({
    content: o.content,
    class: ['fx-moment', `fx-moment--${o.dark ? 'big' : 'light'}`].join(' '),
    label: o.label || 'Coins',
    ms: o.sticky ? 0 : o.ms,
    clear: !!o.clear,
    onClose: () => {
      for (const fn of settle) {
        try {
          fn();
        } catch (err) { /* nothing to settle */ }
      }
      if (current === api) current = null;
      if (typeof o.onClose === 'function') o.onClose();
    },
  });
  layer.el.dataset.fx = o.kind;
  const api = { close: () => layer.close(), el: layer.el, settle, closed: layer.closed };
  current = api;
  return api;
}

// ---------------------------------------------------------------------------
// The moments
// ---------------------------------------------------------------------------

function showQuiet(app, plan, o) {
  const pill = ui.h('div.fx-quiet', { dataset: { fxTotal: String(plan.total) } }, ui.coins(plan.total, { plus: true, quiet: true }));
  const moment = open(app, {
    content: pill, kind: 'quiet', ms: QUIET_MS, clear: true, label: `${ui.coinsText(plan.total)}`, onClose: o.onClose,
  });
  const flight = fly(o.from, ui.walletEl(), 3, false);
  moment.settle.push(countWallet(app, plan.total, Math.max(0, flight - 200)));
  o.speak();
  audio.tick();
  return moment;
}

function showSmall(app, plan, o) {
  const pending = plan.kind === 'pending';
  const amount = pending ? plan.pending : plan.total;
  const words = pending ? lines.pendingLine(plan.pending) : plan.line;
  const card = ui.h('div.fx-card', { class: pending ? 'fx-card--pending' : null },
    ui.h('div.fx-card__top', null,
      ui.monster(app, { mood: 'cheer', hat: plan.companion ? plan.companion.hat : undefined, class: 'fx-card__monster' }),
      ui.h('div.fx-card__words', null,
        ui.h('p.fx-card__line', { dataset: { fxLine: '' } }, words),
        !pending && plan.honest ? ui.h('p.fx-card__honest', { dataset: { fxHonest: '' } }, plan.honest) : null)),
    ui.h('div.fx-card__foot', null,
      ui.h('span.fx-card__coins', { dataset: { fxTotal: String(amount) } },
        ui.coins(amount, { plus: !pending, pending, size: 'lg' })),
      pending ? null : towerBar(app, plan.total)));
  const moment = open(app, {
    content: card, kind: plan.kind, ms: pending ? PENDING_MS : SMALL_MS, sticky: o.sticky, onClose: o.onClose,
    label: pending ? words : `${ui.coinsText(amount)}. ${words}`,
  });
  moment.settle.push(o.speak);
  const chip = ui.walletEl();
  if (pending) {
    fly(o.from, chip, 3, true);
    audio.done();
  } else {
    const flight = fly(o.from, chip, coinCount(amount), false);
    moment.settle.push(countWallet(app, plan.total, Math.max(0, flight - 260)));
    audio.coin();
  }
  return moment;
}

function showBig(app, plan, o) {
  const box = ui.h('div.fx-big');
  const hero = heroNode(app, plan);
  if (hero) box.append(ui.h('div.fx-big__art', null, hero));
  box.append(ui.h('h2.fx-big__title', { dataset: { fxTitle: '' } }, plan.hero ? plan.hero.title : 'Look at that!'));
  // The biggest thing is the headline; its own row is not repeated underneath unless it carries coins.
  const top = plan.hero ? plan.rows.find((r) => r.kind === plan.hero.kind) : null;
  const rows = plan.rows.filter((r) => r !== top || r.amount)
    .map((r) => (r === top && r.text ? Object.assign({}, r, { title: r.text, text: '' }) : r));
  if (top && !top.amount && top.text) box.append(ui.h('p.fx-big__sub', { dataset: { fxSub: '' } }, top.text));
  if (plan.line) box.append(ui.h('p.fx-big__line', { dataset: { fxLine: '' } }, plan.line));
  if (plan.honest) box.append(ui.h('p.fx-big__honest', { dataset: { fxHonest: '' } }, plan.honest));
  if (plan.pending > 0) box.append(ui.h('p.fx-big__line', { dataset: { fxPending: String(plan.pending) } }, lines.pendingLine(plan.pending)));
  if (rows.length) box.append(ui.h('ul.fx-rows', null, rows.map(rowNode)));
  let number = null;
  if (plan.total > 0) {
    const badge = ui.coins(plan.total, { plus: true, size: 'xl' });
    number = badge.querySelector('.coin__n');
    box.append(ui.h('div.fx-big__total', { dataset: { fxTotal: String(plan.total) } }, badge));
  }
  box.append(ui.h('p.fx-big__tap', null, 'Tap anywhere'));
  const moment = open(app, {
    content: box, kind: 'big', dark: true, sticky: true, onClose: o.onClose,
    label: stop(plan.hero ? plan.hero.title : 'Look at that!') + (plan.total > 0 ? ` ${ui.coinsText(plan.total)}.` : ''),
  });
  moment.settle.push(o.speak);
  if (number && !ui.reducedMotion()) {
    moment.settle.push(ui.countUp(number, 0, plan.total, 800, (v) => `+${ui.fmt(v)}`));
  }
  audio.fanfare();
  return moment;
}

/**
 * The coin moment for the events an engine call returned.
 * opts: from (an element, a DOMRect or { x, y }: where coins fly from), sticky (stay until tapped), onClose.
 * Returns { close(), el, closed } or null when there was nothing to show.
 */
export function celebrate(app, events, opts) {
  const o = opts || {};
  if (o.delivery) return deliver(app, o.delivery, o);
  const plan = describe(app, events);
  if (plan.kind === 'none') return null;
  closeCurrent();
  const how = Object.assign({}, o, { speak: say(app, plan) });
  if (plan.kind === 'quiet') return showQuiet(app, plan, how);
  if (plan.kind === 'big') return showBig(app, plan, how);
  return showSmall(app, plan, how);
}

/**
 * The morning delivery: everything that landed while he was away, in one moment with plain labels.
 * `delivery` is what rules.delivery(state) returned. It stays until it is tapped.
 */
export function deliver(app, delivery, opts) {
  const o = opts || {};
  const d = delivery || {};
  const items = Array.isArray(d.items) ? d.items : [];
  const plan = describe(app, (d.events || []).filter((e) => e && e.type !== 'earn' && e.type !== 'bonus'));
  if (!items.length && !plan.rows.length) return null;
  closeCurrent();
  const coins = Number(d.coins) || 0;
  const box = ui.h('div.fx-big.fx-big--delivery');
  box.append(
    ui.h('div.fx-big__art', null, ui.h('span.fx-art.fx-art--emoji.emoji', { 'aria-hidden': 'true' }, '📬')),
    ui.h('h2.fx-big__title', { dataset: { fxTitle: '' } }, 'While you were away'));
  const list = ui.h('ul.fx-rows');
  for (const item of items) {
    list.append(ui.h('li.fx-row', { dataset: { fxRow: item.kind || 'item' } },
      ui.h('span.fx-row__icon.emoji', { 'aria-hidden': 'true' }, item.icon || '⭐'),
      ui.h('span.fx-row__main', null, ui.h('span.fx-row__title', null, item.text || '')),
      item.amount ? ui.h('span.fx-row__end', null, ui.coins(item.amount, { plus: item.amount > 0, size: 'sm' })) : null));
  }
  for (const row of plan.rows) list.append(rowNode(row));
  box.append(list);
  let number = null;
  if (coins > 0) {
    const badge = ui.coins(coins, { plus: true, size: 'xl' });
    number = badge.querySelector('.coin__n');
    box.append(ui.h('div.fx-big__total', { dataset: { fxTotal: String(coins) } }, badge));
  }
  // A tap anywhere closes it; the button is there so that it is plain what to do.
  box.append(ui.button('OK', { kind: 'gold', id: 'fx-ok', class: 'fx-big__ok' }));
  const moment = open(app, {
    content: box, kind: 'delivery', dark: true, sticky: true, onClose: o.onClose, label: 'While you were away',
  });
  if (number && !ui.reducedMotion()) {
    moment.settle.push(ui.countUp(number, 0, coins, 800, (v) => `+${ui.fmt(v)}`));
  }
  if (coins > 0) audio.coin();
  else audio.done();
  return moment;
}
