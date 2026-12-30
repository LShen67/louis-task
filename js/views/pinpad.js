// Louis Task: the grown-ups' PIN pad.
// Big number keys, four dots, a wrong-PIN shake with plain words, the calm one-minute pause after five wrong
// tries, and "Forgot the PIN?" (the recovery word sets a new one). The PIN is typed on this device only.
//
// This file also holds the small form pieces the other grown-up screens share (they all sit behind this pad):
// formError, pinInput, pinChooser, weekdayChips, reasonPicker, priceControl, item, switchEl, taskWhen, estimateWords.

import * as ui from '../ui.js';
import { setPin, checkPin, resetWithWord, hasPin, lockState } from '../pin.js';
import { BLOCKS } from '../defaults.js';

const { h } = ui;

// ---------------------------------------------------------------------------
// Shared pieces for the grown-up screens
// ---------------------------------------------------------------------------

/** A line for a form's problem: { el, show(text), clear() }. Hidden while empty. */
export function formError(id) {
  const el = h('p.pa-error', { role: 'alert', id: id || null, hidden: true });
  return {
    el,
    show(text) {
      el.textContent = String(text || 'That did not work. Please try again.');
      el.hidden = false;
      try { el.scrollIntoView({ block: 'nearest' }); } catch (err) { /* not needed */ }
    },
    clear() {
      el.textContent = '';
      el.hidden = true;
    },
  };
}

/** A box for a 4-digit PIN. Digits only, shown as dots. */
export function pinInput(opts) {
  const o = opts || {};
  const el = ui.textInput({
    id: o.id, inputMode: 'numeric', maxLength: 4, big: true, label: o.label, autocomplete: 'off',
    class: 'pin-field', placeholder: '••••', autocapitalize: 'off', spellcheck: false,
    onInput: (value) => {
      const clean = String(value).replace(/\D/g, '').slice(0, 4);
      if (clean !== value) el.value = clean;
      if (typeof o.onInput === 'function') o.onInput(clean);
    },
  });
  el.setAttribute('pattern', '[0-9]*');
  el.setAttribute('autocorrect', 'off');
  el.setAttribute('data-lpignore', 'true');
  return el;
}

/**
 * Boxes to choose a PIN: the PIN, the same PIN again and (unless word: false) a recovery word.
 * Returns { el, read(optional) -> { ok, empty, pin, word, message }, clear() }.
 * read(true) accepts three empty boxes (the caller then keeps the PIN it has).
 */
export function pinChooser(opts) {
  const o = opts || {};
  const p = o.idPrefix || 'pin';
  const first = pinInput({ id: p + '-new', label: 'PIN' });
  const again = pinInput({ id: p + '-again', label: 'The same PIN again' });
  const word = o.word === false ? null : ui.textInput({
    id: p + '-word', maxLength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: false,
    placeholder: 'For example: teapot',
  });
  const el = h('div.pin-chooser', null,
    h('div.pin-chooser__pair', null,
      ui.field(o.pinLabel || 'PIN (4 digits)', first),
      ui.field(o.againLabel || 'The same PIN again', again)),
    word ? ui.field(o.wordLabel || 'Recovery word', word, {
      hint: o.wordHint || 'It sets a new PIN if this one is forgotten. Write it down.',
    }) : null);
  return {
    el,
    read(optional) {
      const a = first.value.trim();
      const b = again.value.trim();
      const w = word ? word.value.trim() : '';
      if (optional && !a && !b && !w) return { ok: true, empty: true, pin: '', word: '' };
      if (!/^\d{4}$/.test(a)) return { ok: false, message: 'The PIN is 4 digits.' };
      if (a !== b) return { ok: false, message: 'The two PINs are not the same. Type them again.' };
      if (word && !o.wordOptional && w.length < 3) {
        return { ok: false, message: 'Choose a recovery word of 3 letters or more, and write it down.' };
      }
      if (word && w && w.length < 3) return { ok: false, message: 'The recovery word needs 3 letters or more.' };
      return { ok: true, empty: false, pin: a, word: w };
    },
    clear() {
      first.value = '';
      again.value = '';
      if (word) word.value = '';
    },
  };
}

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];       // weeks are shown Monday to Sunday

/** Seven day chips, Monday first. They switch themselves; onChange gets the chosen weekdays (0 = Sunday). */
export function weekdayChips(opts) {
  const o = opts || {};
  const chosen = new Set((o.value || []).map(Number));
  const el = h('div.chips.pa-days', { role: 'group', 'aria-label': o.label || 'Days' });
  for (const wd of WEEK_ORDER) {
    const chip = ui.chip(ui.weekdayName(wd), {
      on: chosen.has(wd), id: o.idPrefix ? o.idPrefix + '-' + wd : null,
      onClick: () => {
        if (chosen.has(wd)) chosen.delete(wd);
        else chosen.add(wd);
        chip.setAttribute('aria-pressed', chosen.has(wd) ? 'true' : 'false');
        if (typeof o.onChange === 'function') o.onChange(WEEK_ORDER.filter((d) => chosen.has(d)).sort((a, b) => a - b));
      },
    });
    chip.setAttribute('aria-label', ui.weekdayName(wd, true));
    chip.dataset.day = String(wd);
    el.append(chip);
  }
  return el;
}

/**
 * A reason: ready-made chips and a box to type one instead.
 * reasonPicker({ chips: [{ id, text, disabled, hint }], max, placeholder, typedLabel, idPrefix })
 * Returns { el, get() -> the chip's id, or the typed words, or '' }.
 */
export function reasonPicker(opts) {
  const o = opts || {};
  let picked = o.picked && (o.chips || []).some((c) => c.id === o.picked && !c.disabled) ? o.picked : null;
  const buttons = [];
  const input = ui.textInput({
    id: (o.idPrefix || 'reason') + '-typed', maxLength: o.max || 60, placeholder: o.placeholder || 'Or type your own',
    label: o.typedLabel || 'Reason in your own words',
    onInput: () => {
      if (input.value.trim() && picked !== null) {
        picked = null;
        for (const b of buttons) b.setAttribute('aria-pressed', 'false');
      }
      if (typeof o.onChange === 'function') o.onChange();
    },
  });
  const chips = h('div.chips');
  for (const c of o.chips || []) {
    const b = ui.chip(c.text + (c.disabled && c.hint ? ' (' + c.hint + ')' : ''), {
      disabled: !!c.disabled, on: picked === c.id, id: (o.idPrefix || 'reason') + '-' + c.id,
      onClick: () => {
        picked = picked === c.id ? null : c.id;
        for (const other of buttons) other.setAttribute('aria-pressed', other === b && picked !== null ? 'true' : 'false');
        if (picked !== null) input.value = '';
        if (typeof o.onChange === 'function') o.onChange();
      },
    });
    b.dataset.reason = c.id;
    buttons.push(b);
    chips.append(b);
  }
  const el = h('div.pa-reason', null, buttons.length ? chips : null, input);
  return {
    el,
    get() {
      if (picked !== null) return picked;
      return input.value.trim();
    },
  };
}

/** A price in tens, from 10: minus, a box to type in, plus. Returns { el, get(), set(n), setDisabled(off) }. */
export function priceControl(opts) {
  const o = opts || {};
  const min = 10;
  const max = o.max || 100000;
  const tidy = (n) => {
    let v = Math.round((Number(n) || 0) / 10) * 10;
    if (v < min) v = min;
    if (v > max) v = max;
    return v;
  };
  let value = tidy(o.value);
  const input = ui.textInput({
    id: o.id || 'price', inputMode: 'numeric', maxLength: 6, value: String(value), label: o.label || 'Price in coins',
    class: 'pa-price__box',
    onInput: (text) => {
      const digits = String(text).replace(/\D/g, '');
      if (digits !== text) input.value = digits;
      if (digits) {
        value = tidy(digits);
        tell();
      }
    },
    onChange: () => show(),
  });
  const minus = h('button.stepper__btn', { type: 'button', 'aria-label': '10 coins less', id: (o.id || 'price') + '-less' }, ui.icon('minus'));
  const plus = h('button.stepper__btn', { type: 'button', 'aria-label': '10 coins more', id: (o.id || 'price') + '-more' }, ui.icon('plus'));
  function tell() {
    if (typeof o.onChange === 'function') o.onChange(value);
  }
  function show() {
    input.value = String(value);
    minus.disabled = input.disabled || value <= min;
    plus.disabled = input.disabled || value >= max;
  }
  minus.addEventListener('click', () => { value = tidy(value - 10); show(); tell(); });
  plus.addEventListener('click', () => { value = tidy(value + 10); show(); tell(); });
  show();
  return {
    el: h('div.pa-price', { role: 'group', 'aria-label': o.label || 'Price in coins' }, minus, input, plus),
    get: () => value,
    set(n) { value = tidy(n); show(); },
    setDisabled(off) { input.disabled = !!off; show(); },
  };
}

/**
 * One entry of a grown-up list: a picture, a title and a line under it, then tags and buttons on a second line.
 * item({ icon, title, sub, under: [nodes], end, tags: [nodes], actions: [nodes], off, id, dataset, class })
 * under: small labels below the words. tags: at the left of the second line. actions: at its right.
 */
export function item(opts) {
  const o = opts || {};
  const under = (o.under || []).filter(Boolean);
  const head = h('div.pa-item__head', null,
    o.icon ? h('span.pa-item__icon', { 'aria-hidden': 'true' }, o.icon instanceof Node ? o.icon : String(o.icon)) : null,
    h('div.pa-item__main', null,
      h('div.pa-item__title', null, o.title),
      o.sub ? h('div.pa-item__sub', null, o.sub) : null,
      under.length ? h('div.pa-item__under', null, under) : null),
    o.end ? h('div.pa-item__end', null, o.end) : null);
  const tags = (o.tags || []).filter(Boolean);
  const actions = (o.actions || []).filter(Boolean);
  const foot = tags.length || actions.length
    ? h('div.pa-item__foot', null, tags, actions.length ? h('div.pa-item__actions', null, actions) : null)
    : null;
  return h('div', { class: ['pa-item', o.off && 'is-off', o.class], id: o.id || null, dataset: o.dataset || null }, head, foot);
}

/** A bare on/off switch for a list entry (its words are read out, not shown). */
export function switchEl(opts) {
  const o = opts || {};
  const input = h('input', { type: 'checkbox', role: 'switch', id: o.id || null });
  input.checked = !!o.checked;
  if (o.disabled) input.disabled = true;
  input.addEventListener('change', () => { if (typeof o.onChange === 'function') o.onChange(input.checked, input); });
  return h('label.switch.pa-switch', null, h('span.sr-only', null, o.label || 'On'), input, h('span.switch__track', { 'aria-hidden': 'true' }));
}

function sameDays(a, b) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** "every day", "Mon to Fri", "Wed, Sat, Sun", or the one date. */
export function repeatWords(task) {
  const r = (task && task.repeat) || { type: 'daily' };
  if (r.type === 'once') return 'once, on ' + ui.fmtDay(r.date);
  if (r.type !== 'weekdays') return 'every day';
  const days = (r.days || []).map(Number);
  if (days.length === 7) return 'every day';
  if (sameDays(days, [1, 2, 3, 4, 5])) return 'Mon to Fri';
  if (sameDays(days, [0, 1, 2, 3, 4])) return 'Sun to Thu';
  if (sameDays(days, [0, 6])) return 'Sat and Sun';
  return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => ui.weekdayName(d)).join(', ');
}

/** One line saying when a task is on: "After school · Mon to Fri · school days only". */
export function taskWhen(task) {
  const block = BLOCKS.find((b) => b.id === task.block);
  const bits = [block ? block.label : 'Any time', repeatWords(task)];
  if (task.schoolOnly) bits.push('school days only');
  if (task.schoolNext) bits.push('before a school day');
  return bits.join(' · ');
}

/**
 * The words of a time-to-earn estimate without the "At about 100 coins a day:" lead.
 * estimateWords(e) -> "About 2 days"; estimateWords(e, true) -> "About 12 days if he saves everything, about 5 weeks if he saves a third."
 */
export function estimateWords(estimate, long) {
  if (!estimate) return '';
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (!long) return cap(String(estimate.short || ''));
  const text = String(estimate.text || '');
  const cut = text.indexOf(': ');
  return cap(cut >= 0 ? text.slice(cut + 2) : text);
}

// ---------------------------------------------------------------------------
// The PIN pad
// ---------------------------------------------------------------------------

export function render(app, root, params) {
  const mem = app.mem.pinpad || (app.mem.pinpad = { mode: 'enter' });
  const next = params && params.next;
  const stops = [];
  const alive = { on: true };
  const body = ui.page(app, root, { kind: 'parent', title: 'Grown-ups', back: app.kids.adding() ? () => app.kids.cancel() : '#/today', done: false, class: 'pin-page' });

  if (!hasPin(app.state)) drawChoose(app, body, mem, next, alive);
  else if (mem.mode === 'forgot') drawForgot(app, body, mem, next, alive);
  else drawPad(app, body, mem, next, alive, stops);

  return () => {
    alive.on = false;
    for (const stop of stops) stop();
    // Leaving the pad for another screen puts it back to plain PIN entry for next time.
    setTimeout(() => { if (app.route.name !== 'pin') mem.mode = 'enter'; }, 0);
  };
}

function drawPad(app, body, mem, next, alive, stops) {
  let digits = '';
  let busy = false;
  const lock = lockState(app.state, app.now());
  const paused = !!lock.locked;

  const dots = h('div.pin-dots', { role: 'img', 'aria-label': 'No digits typed yet' },
    [0, 1, 2, 3].map(() => h('span.pin-dot')));
  const msg = h('p.pin-msg', { role: 'status', 'aria-live': 'polite', id: 'pin-msg' });
  const keys = [];

  const show = () => {
    Array.from(dots.children).forEach((dot, i) => dot.classList.toggle('is-on', i < digits.length));
    dots.setAttribute('aria-label', digits.length ? digits.length + ' of 4 digits typed' : 'No digits typed yet');
  };
  const setOff = (off) => { for (const k of keys) k.disabled = off; };
  const shake = () => {
    dots.classList.remove('is-shake');
    void dots.offsetWidth;
    dots.classList.add('is-shake');
  };

  async function press(key) {
    if (busy || paused || !alive.on) return;
    if (key === 'back') {
      digits = digits.slice(0, -1);
      show();
      return;
    }
    if (digits.length >= 4) return;
    digits += key;
    show();
    msg.textContent = '';
    if (digits.length < 4) return;
    busy = true;
    setOff(true);
    const tried = digits;
    const result = await app.commit((state) => checkPin(state, tried, app.now()), { silent: true });
    if (!alive.on) return;
    if (result && result.ok) {
      mem.mode = 'enter';
      app.parent.unlock(next);
      return;
    }
    digits = '';
    show();
    if (result && result.error === 'locked') {
      app.rerender();
      return;
    }
    busy = false;
    setOff(false);
    msg.textContent = (result && result.message) || 'That is not right. Try again.';
    shake();
  }

  const pad = h('div.pin-keys', { role: 'group', 'aria-label': 'Number keys' });
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']) {
    if (k === '') {
      pad.append(h('span.pin-key.pin-key--gap', { 'aria-hidden': 'true' }));
      continue;
    }
    const btn = k === 'back'
      ? h('button.pin-key.pin-key--back', { type: 'button', 'aria-label': 'Rub out the last digit', id: 'pin-key-back' }, ui.icon('back'))
      : h('button.pin-key', { type: 'button', id: 'pin-key-' + k, dataset: { digit: k } }, k);
    btn.addEventListener('click', () => press(k));
    if (paused) btn.disabled = true;
    keys.push(btn);
    pad.append(btn);
  }

  const box = h('div.pin-box', null,
    h('h2.pin-title', null, paused ? 'A short rest' : 'Type the PIN'),
    paused
      ? h('div.pin-pause', { role: 'status', id: 'pin-pause' },
        h('span.emoji.pin-pause__icon', { 'aria-hidden': 'true' }, '🌿'),
        h('p', null, 'Too many wrong tries. The keys will work again in a minute.'))
      : dots,
    paused ? null : msg,
    pad,
    paused ? null : ui.button('Forgot the PIN?', {
      kind: 'link', id: 'pin-forgot',
      onClick: () => { mem.mode = 'forgot'; app.rerender(); },
    }));
  body.append(box);

  if (paused) {
    // No ticking clock: the pad simply comes back when the minute is over.
    const wait = Math.max(500, new Date(lock.lockedUntil).getTime() - app.now().getTime() + 400);
    const timer = setTimeout(() => { if (alive.on) app.rerender(); }, wait);
    stops.push(() => clearTimeout(timer));
    return;
  }

  const onKey = (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (ui.hasOpenLayer()) return;
    if (/^\d$/.test(ev.key)) press(ev.key);
    else if (ev.key === 'Backspace') press('back');
  };
  document.addEventListener('keydown', onKey);
  stops.push(() => document.removeEventListener('keydown', onKey));
}

function drawForgot(app, body, mem, next, alive) {
  const err = formError('pin-reset-error');
  const word = ui.textInput({
    id: 'pin-reset-word', maxLength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: false,
  });
  const chooser = pinChooser({ idPrefix: 'pin-reset', word: false, pinLabel: 'New PIN (4 digits)', againLabel: 'The new PIN again' });
  let busy = false;

  async function submit() {
    if (busy) return;
    err.clear();
    if (!word.value.trim()) return err.show('Type the recovery word first.');
    const read = chooser.read();
    if (!read.ok) return err.show(read.message);
    busy = true;
    const result = await app.commit((state) => resetWithWord(state, word.value, read.pin, app.now()), { silent: true });
    busy = false;
    if (!alive.on) return undefined;
    if (result && result.ok) {
      mem.mode = 'enter';
      app.toast('The new PIN is set.');
      app.parent.unlock(next);
      return undefined;
    }
    if (result && result.error === 'locked') {
      mem.mode = 'enter';
      app.rerender();
      return undefined;
    }
    return err.show(result && result.message);
  }

  const form = h('form.pin-box.pin-box--form', { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); submit(); } },
    h('h2.pin-title', null, 'Set a new PIN'),
    h('p.muted', null, 'Type the recovery word that was chosen at setup, then a new PIN.'),
    ui.field('Recovery word', word),
    chooser.el,
    err.el,
    h('div.btn-row', null,
      ui.button('Set the new PIN', { id: 'pin-reset-save', type: 'submit' }),
      ui.button('Back to the PIN pad', { kind: 'ghost', id: 'pin-reset-back', onClick: () => { mem.mode = 'enter'; app.rerender(); } })));
  body.append(form);
}

function drawChoose(app, body, mem, next, alive) {
  const err = formError('pin-choose-error');
  const chooser = pinChooser({ idPrefix: 'pin-choose' });
  let busy = false;

  async function submit() {
    if (busy) return;
    err.clear();
    const read = chooser.read();
    if (!read.ok) return err.show(read.message);
    busy = true;
    const result = await app.commit((state) => setPin(state, read.pin, read.word), { silent: true });
    busy = false;
    if (!alive.on) return undefined;
    if (result && result.ok) {
      mem.mode = 'enter';
      app.parent.unlock(next);
      return undefined;
    }
    return err.show(result && result.message);
  }

  const form = h('form.pin-box.pin-box--form', { novalidate: true, onsubmit: (ev) => { ev.preventDefault(); submit(); } },
    h('h2.pin-title', null, 'Choose a PIN'),
    h('p.muted', null, 'This device has no grown-up PIN yet. A backup file never carries one, so choose it here.'),
    chooser.el,
    ui.note('This is a child lock, not security.', { icon: '🔑' }),
    err.el,
    ui.button('Save the PIN and go in', { id: 'pin-choose-save', type: 'submit', block: true }));
  body.append(form);
}
