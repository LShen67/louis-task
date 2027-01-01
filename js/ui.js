// Louis Task: shared interface helpers.
// Everything a person typed goes into the page through textContent (h() does
// this for every string child) or through esc(). The only raw markup used here
// is our own icon set below and the SVG strings that js/art.js returns.

// ---------------------------------------------------------------------------
// Art: main.js hands over js/art.js with setArt(). Until then (or if art.js is
// missing) simple stand-in drawings are used, so nothing here can fail to load.
// ---------------------------------------------------------------------------

let artModule = null;

export function setArt(mod) {
  artModule = mod || null;
}

const STAND_IN_ART = {
  coinSvg: (opts) => (opts && opts.outline
    ? '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="24" cy="24" r="20" fill="#FFF3CC" stroke="#B57A00" stroke-width="3" stroke-dasharray="6 5"/>' +
      '<path d="M17 24.5l5 5 9-11" fill="none" stroke="#B57A00" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="24" cy="24" r="21" fill="#F5B301" stroke="#C28500" stroke-width="3"/>' +
      '<circle cx="24" cy="24" r="14" fill="none" stroke="#FFD95A" stroke-width="3"/>' +
      '<path d="M17 24.5l5 5 9-11" fill="none" stroke="#7A5200" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'),
  starSvg: () =>
    '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M24 4l6 13 14 1.6-10.4 9.6L36.6 42 24 35l-12.6 7 3-13.8L4 18.6 18 17z" fill="#F5B301" stroke="#C28500" stroke-width="3" stroke-linejoin="round"/></svg>',
  tickSvg: () =>
    '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="21" fill="#0B7A7A"/>' +
    '<path d="M14 25l7 7 13-15" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  leafSvg: () =>
    '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M8 40C8 20 20 8 42 8c0 20-12 32-30 32z" fill="#9BD8C8" stroke="#0B7A7A" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M10 40L32 18" stroke="#0B7A7A" stroke-width="3" stroke-linecap="round"/></svg>',
  sunSvg: () =>
    '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<g stroke="#C28500" stroke-width="3" stroke-linecap="round"><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M39 9l-4 4M9 39l4-4"/></g>' +
    '<circle cx="24" cy="24" r="11" fill="#F5B301" stroke="#C28500" stroke-width="3"/></svg>',
  monsterSvg: (id, opts) => {
    const asleep = opts && opts.mood === 'asleep';
    const eyes = asleep
      ? '<path d="M34 46q6 5 12 0M54 46q6 5 12 0" fill="none" stroke="#0A4F55" stroke-width="4" stroke-linecap="round"/>'
      : '<circle cx="40" cy="44" r="8" fill="#FFFFFF"/><circle cx="60" cy="44" r="8" fill="#FFFFFF"/>' +
        '<circle cx="41" cy="45" r="4" fill="#0A4F55"/><circle cx="61" cy="45" r="4" fill="#0A4F55"/>';
    const mouth = asleep
      ? '<circle cx="50" cy="64" r="3" fill="#0A4F55"/>'
      : '<path d="M38 60q12 12 24 0" fill="none" stroke="#0A4F55" stroke-width="4" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M50 12c22 0 34 16 34 40 0 22-12 36-34 36S16 74 16 52c0-24 12-40 34-40z" fill="#2BB3A3" stroke="#0A4F55" stroke-width="4"/>' +
      eyes + mouth + '</svg>';
  },
};

/** The SVG markup for a drawing from js/art.js, for example artMarkup('sunSvg'). Returns '' when there is none. */
export function artMarkup(name, ...args) {
  const fn = artModule && artModule[name];
  if (typeof fn === 'function') {
    try {
      const out = fn(...args);
      if (typeof out === 'string' && out) return out;
    } catch (err) {
      console.error('[ui] art.' + name + ' failed', err);
    }
  }
  const standIn = STAND_IN_ART[name];
  return standIn ? standIn(...args) : '';
}

// Our own line icons (24 x 24, drawn with the current text colour).
const ICONS = {
  back: '<path d="M20 12H5M11 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  key: '<circle cx="8" cy="15.5" r="4.5"/><path d="M11.4 12.1L20 3.5M16 7.5l3 3M13.2 10.3l2.2 2.2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  today: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M8.2 12.4l2.8 2.8 5-6"/>',
  goal: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r=".9"/>',
  shop: '<path d="M4 10l1.6-5.5h12.8L20 10M5.5 12.5V20h13v-7.5"/><path d="M4 10a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 10M10 20v-4.5h4V20"/>',
  paw: '<path d="M12 12.5c-3.2 0-5.6 2.6-5.6 5 0 1.700 1.300 2.700 2.900 2.700 1 0 1.800-.5 2.700-.5s1.700.5 2.700.5c1.600 0 2.900-1 2.900-2.700 0-2.400-2.400-5-5.600-5z"/><ellipse cx="5.300" cy="11" rx="1.700" ry="2.200"/><ellipse cx="9.400" cy="6.300" rx="1.700" ry="2.300"/><ellipse cx="14.600" cy="6.300" rx="1.700" ry="2.300"/><ellipse cx="18.700" cy="11" rx="1.700" ry="2.200"/>',
  week: '<rect x="4" y="5.5" width="16" height="15" rx="4"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01"/>',
  home: '<path d="M4 11.5L12 4l8 7.5M6.5 10v10h11V10M10 20v-5h4v5"/>',
  tasks: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4 6.5l1 1 2-2.2M4 12l1 1 2-2.2M4 17.5l1 1 2-2.2"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2.5"/><path d="M4 13h16M12 9v11M12 9c-1-4-6-4-5-1 .5 1.4 3 1 5 1zm0 0c1-4 6-4 5-1-.5 1.4-3 1-5 1z"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 115 1c-.6 1.2-2.5 1.6-2.5 3.3M12 17.2h.01"/>',
  print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 01-1-1v-5a2 2 0 012-2h12a2 2 0 012 2v5a1 1 0 01-1 1h-2M7 14h10v6H7z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  sound: '<path d="M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/>',
};

/** Markup for one of our own line icons: back, close, key, lock, today, paw, shop, week, home, tasks, gift, settings, chevron, check, plus, minus, up, down, help, print, download, upload, sound. */
export function iconMarkup(name) {
  const inner = ICONS[name] || '';
  return '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
}

// ---------------------------------------------------------------------------
// Building elements
// ---------------------------------------------------------------------------

const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'htmlFor', 'tabIndex', 'type', 'name', 'id',
  'placeholder', 'maxLength', 'minLength', 'min', 'max', 'step', 'readOnly', 'required', 'multiple', 'href', 'title',
  'autocomplete', 'inputMode', 'src', 'alt', 'open', 'download', 'accept', 'rows', 'pattern']);

function addChild(el, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    for (const c of child) addChild(el, c);
    return;
  }
  if (child instanceof Node) {
    el.appendChild(child);
    return;
  }
  el.appendChild(document.createTextNode(String(child)));
}

/**
 * Build an element.
 *   h('div.card', { id: 'x', onclick: fn }, 'words', otherNode, [more])
 * The tag may carry classes and an id: 'button.btn.btn--gold#save'.
 * attrs (optional): class (string or array), style (string or object), dataset (object),
 * on<event> (function), text (textContent), html (TRUSTED markup only: art.js output or
 * iconMarkup()), aria-* and any other attribute. null, undefined and false are skipped.
 * Children: strings and numbers become text nodes (never HTML); nodes; arrays; null and false are skipped.
 */
export function h(tag, attrs, ...children) {
  let name = 'div';
  let id = '';
  const classes = [];
  String(tag || 'div').split(/(?=[.#])/).forEach((part, i) => {
    if (part[0] === '.') classes.push(part.slice(1));
    else if (part[0] === '#') id = part.slice(1);
    else if (i === 0) name = part;
  });
  const el = document.createElement(name || 'div');
  if (id) el.id = id;

  const isAttrs = attrs !== null && typeof attrs === 'object' && !(attrs instanceof Node) && !Array.isArray(attrs);
  if (!isAttrs && attrs !== undefined) children.unshift(attrs);

  if (isAttrs) {
    for (const key of Object.keys(attrs)) {
      const v = attrs[key];
      if (v === null || v === undefined || v === false) {
        if (v === false && PROPS.has(key) && key in el && typeof el[key] === 'boolean') el[key] = false;
        continue;
      }
      if (key === 'class' || key === 'className') {
        const list = Array.isArray(v) ? v : String(v).split(/\s+/);
        for (const c of list) if (c) classes.push(String(c));
      } else if (key === 'style') {
        if (typeof v === 'string') el.style.cssText = v;
        else for (const p of Object.keys(v)) {
          if (v[p] === null || v[p] === undefined || v[p] === false) continue;
          if (p.startsWith('--') || p.includes('-')) el.style.setProperty(p, String(v[p]));
          else el.style[p] = v[p];
        }
      } else if (key === 'dataset') {
        for (const d of Object.keys(v)) if (v[d] !== null && v[d] !== undefined) el.dataset[d] = String(v[d]);
      } else if (key === 'text') {
        el.textContent = String(v);
      } else if (key === 'html') {
        el.innerHTML = String(v);
      } else if (key.length > 2 && key.slice(0, 2) === 'on' && typeof v === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), v);
      } else if (PROPS.has(key) && key in el) {
        el[key] = v;
      } else if (v === true) {
        el.setAttribute(key, '');
      } else {
        el.setAttribute(key, String(v));
      }
    }
  }
  if (classes.length) el.className = classes.join(' ');
  for (const child of children) addChild(el, child);
  return el;
}

/** Escape text for the rare case where an HTML string is built by hand. Prefer h() and textContent. */
export function esc(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Wrap TRUSTED SVG markup (art.js or iconMarkup) in a span. svg(markup, 'my-class') */
export function svg(markup, className) {
  const el = document.createElement('span');
  el.className = ['art'].concat(className || []).flat().filter(Boolean).join(' ');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = String(markup || '');
  return el;
}

/** A drawing from js/art.js as an element: art('sunSvg'), art('eggSvg', 'rookle'). Size it with CSS. */
export function art(name, ...args) {
  return svg(artMarkup(name, ...args), 'art--' + String(name).replace(/Svg$/, ''));
}

/** One of our own line icons as an element: icon('back'). */
export function icon(name, className) {
  return svg(iconMarkup(name), ['icon', className]);
}

/** An emoji picture. emoji('🎻') is decoration; emoji('🎻', 'Violin') is read out. */
export function emoji(char, label) {
  const el = document.createElement('span');
  el.className = 'emoji';
  el.textContent = String(char || '');
  if (label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', String(label));
  } else {
    el.setAttribute('aria-hidden', 'true');
  }
  return el;
}

/** True when motion should be kept still (the device asks, or the grown-up setting). */
export function reducedMotion() {
  try {
    if (document.documentElement.dataset.motion === 'reduce') return true;
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Numbers and dates
// ---------------------------------------------------------------------------

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];

function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }
  return new Date(value);
}

/** 1200 -> "1,200". */
export function fmt(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (v < 0 ? '-' : '') + s;
}

/** plural(1, 'day') -> "1 day"; plural(3, 'day') -> "3 days"; plural(2, 'wish', 'wishes') -> "2 wishes". */
export function plural(n, one, many) {
  const v = Number(n) || 0;
  return fmt(v) + ' ' + (v === 1 ? one : (many || one + 's'));
}

/** coinsText(20) -> "20 coins". */
export function coinsText(n) {
  return plural(n, 'coin');
}

/** ordinal(2) -> "2nd". */
export function ordinal(n) {
  const v = Math.round(Number(n) || 0);
  const tens = v % 100;
  if (tens >= 11 && tens <= 13) return v + 'th';
  return v + (['th', 'st', 'nd', 'rd'][v % 10] || 'th');
}

/** weekdayName(1) -> "Mon"; weekdayName(1, true) -> "Monday". 0 is Sunday. */
export function weekdayName(weekday, long) {
  const i = ((Number(weekday) % 7) + 7) % 7;
  return (long ? DAYS_LONG : DAYS_SHORT)[i];
}

/** fmtDay('2027-01-04') -> "Mon 4 Jan". Takes a day key or a Date. */
export function fmtDay(day) {
  const d = toDate(day);
  if (isNaN(d)) return '';
  return DAYS_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()];
}

/** fmtDayLong('2027-01-04') -> "Monday 4 January". */
export function fmtDayLong(day) {
  const d = toDate(day);
  if (isNaN(d)) return '';
  return DAYS_LONG[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()];
}

/** fmtDate('2027-01-04') -> "4 Jan 2027". */
export function fmtDate(day) {
  const d = toDate(day);
  if (isNaN(d)) return '';
  return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
}

/** relDay('2027-01-04', '2027-01-04') -> "Today"; the day before -> "Yesterday"; otherwise "Mon 4 Jan". */
export function relDay(day, todayKey) {
  const a = toDate(day);
  const b = toDate(todayKey);
  if (isNaN(a) || isNaN(b)) return fmtDay(day);
  const diff = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) -
    new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff === -1) return 'Tomorrow';
  return fmtDay(day);
}

/** fmtTime('07:30') -> "7:30 am"; fmtTime(1080) -> "6 pm"; fmtTime(new Date()) works too. */
export function fmtTime(value) {
  let minutes;
  if (value instanceof Date) minutes = value.getHours() * 60 + value.getMinutes();
  else if (typeof value === 'number') minutes = value;
  else {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
    if (m) minutes = Number(m[1]) * 60 + Number(m[2]);
    else {
      const d = new Date(value);
      if (isNaN(d)) return '';
      minutes = d.getHours() * 60 + d.getMinutes();
    }
  }
  minutes = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return h12 + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' am' : ' pm');
}

/** fmtClock(120) -> "2:00"; fmtClock(3725) -> "1:02:05". For timers. */
export function fmtClock(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh) return hh + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  return mm + ':' + String(ss).padStart(2, '0');
}

/** Count a number up (or down) inside an element. Returns a function that stops it. */
export function countUp(el, from, to, ms, format) {
  const show = (v) => { el.textContent = (format || fmt)(v); };
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  const length = ms === undefined ? 700 : ms;
  if (reducedMotion() || length <= 0 || a === b || typeof requestAnimationFrame !== 'function') {
    show(b);
    return () => {};
  }
  let stopped = false;
  const start = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const step = (t) => {
    if (stopped) return;
    const p = Math.min(1, (t - start) / length);
    const eased = 1 - Math.pow(1 - p, 3);
    show(Math.round(a + (b - a) * eased));
    if (p < 1) requestAnimationFrame(step);
  };
  show(a);
  requestAnimationFrame(step);
  return () => { stopped = true; show(b); };
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

/**
 * The coin badge: a coin and a number.
 * coins(20), coins(20, { size: 'sm' | 'lg' | 'xl', pending: true, quiet: true, plus: true })
 * pending = "on its way" (outlined); quiet = the small grey number on Fun tiles; plus shows "+20".
 */
export function coins(n, opts) {
  const o = opts || {};
  const v = Math.round(Number(n) || 0);
  const text = (o.plus && v > 0 ? '+' : '') + fmt(v);
  const el = h('span', {
    class: ['coin', o.size && o.size !== 'md' ? 'coin--' + o.size : '', o.pending ? 'coin--pending' : '', o.quiet ? 'coin--quiet' : '', o.class],
    role: 'img',
    'aria-label': o.label || (coinsText(v) + (o.pending ? ', on their way' : '')),
  });
  const pic = svg(o.pending ? artMarkup('coinSvg', { outline: true }) : artMarkup('coinSvg'), 'coin__art');
  el.append(pic, h('span.coin__n', { 'aria-hidden': 'true' }, text));
  return el;
}

/**
 * A card: card('Title', child, child) or card({ title, class, tint, flat, soft, id }, child...).
 * Its children are stacked with a gap (the card also has the class "stack").
 */
export function card(first, ...children) {
  let opts = {};
  if (first !== null && typeof first === 'object' && !(first instanceof Node) && !Array.isArray(first)) opts = first;
  else if (typeof first === 'string') opts = { title: first };
  else children.unshift(first);
  const el = h('div', { class: ['card', 'stack', opts.tint && 'card--tint', opts.flat && 'card--flat', opts.soft && 'card--soft', opts.class], id: opts.id });
  if (opts.title) el.append(h('h2.card__title', null, opts.title));
  for (const c of children) addChild(el, c);
  return el;
}

/** A titled group of things: section('Fun shelf', node, node). */
export function section(title, ...children) {
  const el = h('section.section');
  if (title) el.append(h('h2.section__title', null, title));
  for (const c of children) addChild(el, c);
  return el;
}

/**
 * A button.
 * button('I did it by myself', { kind: 'gold', icon: '⭐', onClick, big, small, block, round, disabled, href, label, class, id })
 * kind: 'primary' (teal, default) | 'gold' | 'ghost' | 'danger' (grown-up screens only) | 'link' (underlined words).
 * icon: an emoji string, or a Node (for example icon('plus')). href makes it a link that looks like a button.
 */
export function button(label, opts) {
  const o = opts || {};
  const kind = o.kind || 'primary';
  const cls = kind === 'link'
    ? ['link-btn', o.class]
    : ['btn', kind !== 'primary' ? 'btn--' + kind : 'btn--primary', o.big && 'btn--big', o.small && 'btn--small',
      o.block && 'btn--block', o.round && 'btn--round', o.class];
  const attrs = { class: cls, id: o.id, 'aria-label': o.label, dataset: o.dataset };
  let el;
  if (o.href) {
    el = h('a', Object.assign(attrs, { href: o.href, role: 'button' }));
  } else {
    el = h('button', Object.assign(attrs, { type: o.type || 'button' }));
    if (o.disabled) el.disabled = true;
  }
  if (o.icon) {
    el.append(o.icon instanceof Node ? h('span.btn__icon', { 'aria-hidden': 'true' }, o.icon)
      : h('span.btn__icon.emoji', { 'aria-hidden': 'true' }, String(o.icon)));
  }
  if (label !== null && label !== undefined && label !== '') el.append(h('span.btn__label', null, label));
  if (typeof o.onClick === 'function') el.addEventListener('click', (ev) => {
    if (o.href) ev.preventDefault();
    o.onClick(ev);
  });
  return el;
}

/** A chip you can switch on and off: chip('Too tired', { on, icon: '😴', onClick }). chip('Wed', { static: true }) is only a label. */
export function chip(label, opts) {
  const o = opts || {};
  if (o.static) return h('span', { class: ['chip', 'chip--static', o.class] }, o.icon ? emoji(o.icon) : null, label);
  const el = h('button', { type: 'button', class: ['chip', o.class], 'aria-pressed': o.on ? 'true' : 'false', id: o.id },
    o.icon ? (o.icon instanceof Node ? o.icon : emoji(o.icon)) : null, h('span', null, label));
  if (o.disabled) el.disabled = true;
  if (typeof o.onClick === 'function') el.addEventListener('click', o.onClick);
  return el;
}

/**
 * Segmented tabs.
 * segmented({ label: 'Part of the day', value: 'morning', options: [{ value: 'morning', label: 'Morning', icon: '🌅' }, ...], onChange(value) })
 */
export function segmented(opts) {
  const o = opts || {};
  const el = h('div.seg', { role: 'group', 'aria-label': o.label || null, class: o.class });
  const buttons = [];
  for (const opt of o.options || []) {
    const on = opt.value === o.value;
    const b = h('button', { type: 'button', class: ['seg__btn', on && 'is-on'], 'aria-pressed': on ? 'true' : 'false', dataset: { value: opt.value } },
      opt.icon ? (opt.icon instanceof Node ? opt.icon : emoji(opt.icon)) : null, h('span', null, opt.label));
    b.addEventListener('click', () => {
      for (const other of buttons) {
        const isMe = other === b;
        other.classList.toggle('is-on', isMe);
        other.setAttribute('aria-pressed', isMe ? 'true' : 'false');
      }
      if (typeof o.onChange === 'function') o.onChange(opt.value);
    });
    buttons.push(b);
    el.append(b);
  }
  return el;
}

/**
 * A grid of pictures to pick one from (the emoji for a task, a reward or a wish).
 * pickGrid({ label: 'Picture', value: '🎬', options: ['🎬', '🎲', ...] or [{ value, icon, label }], onChange(value) })
 */
export function pickGrid(opts) {
  const o = opts || {};
  const el = h('div', { class: ['pick-grid', o.class], role: 'group', 'aria-label': o.label || 'Pick one' });
  const buttons = [];
  for (const opt of o.options || []) {
    const item = typeof opt === 'object' && opt !== null ? opt : { value: opt, icon: opt, label: String(opt) };
    const on = item.value === o.value;
    const b = h('button.pick-grid__btn', { type: 'button', 'aria-pressed': on ? 'true' : 'false', 'aria-label': item.label || String(item.value), dataset: { value: item.value } },
      item.icon instanceof Node ? item.icon : String(item.icon === undefined ? item.value : item.icon));
    b.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', other === b ? 'true' : 'false');
      if (typeof o.onChange === 'function') o.onChange(item.value);
    });
    buttons.push(b);
    el.append(b);
  }
  return el;
}

/**
 * A progress bar with an optional line of words under it.
 * progress({ value: 320, max: 1200, gold: true, big: true, label: 'Goal', text: '320 of 1,200. 880 to go.' })
 */
export function progress(opts) {
  const o = opts || {};
  const max = Math.max(1, Number(o.max) || 1);
  const value = Math.max(0, Math.min(max, Number(o.value) || 0));
  const pct = Math.round((value / max) * 1000) / 10;
  const fill = h('span.progress__fill', { style: { width: pct + '%' }, dataset: { empty: value <= 0 ? 'true' : null } });
  const bar = h('div', {
    class: ['progress', o.gold && 'progress--gold', o.big && 'progress--big'],
    role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(value),
    'aria-label': o.label || o.text || 'Progress',
  }, fill);
  if (!o.text) return bar;
  return h('div', { class: ['progress-wrap', o.class] }, bar, h('div.progress-wrap__label', null, o.text));
}

/**
 * One row of a list.
 * row({ icon: '🎬', title: 'Choose the family film', sub: 'Bought Mon 4 Jan', end: coins(150), onClick, href, chevron })
 * icon: an emoji string or a Node. end: a string or a Node shown on the right.
 */
export function row(opts) {
  const o = opts || {};
  const tag = typeof o.onClick === 'function' ? 'button' : (o.href ? 'a' : 'div');
  const el = h(tag, { class: ['list-row', o.class], type: tag === 'button' ? 'button' : null, href: o.href || null, id: o.id });
  if (o.icon) el.append(h('span.list-row__icon', { 'aria-hidden': 'true' }, o.icon instanceof Node ? o.icon : String(o.icon)));
  const main = h('span.list-row__main');
  if (o.title !== undefined && o.title !== null) main.append(h('span.list-row__title', null, o.title));
  if (o.sub) main.append(h('span.list-row__sub', null, o.sub));
  el.append(main);
  if (o.end !== undefined && o.end !== null && o.end !== false) el.append(h('span.list-row__end', null, o.end));
  if (o.chevron) el.append(svg(iconMarkup('chevron'), 'list-row__chev'));
  if (typeof o.onClick === 'function') el.addEventListener('click', o.onClick);
  return el;
}

/** A list of rows in one card: list(row(...), row(...)) or list({ plain: true }, ...rows). */
export function list(first, ...rows) {
  let opts = {};
  if (first !== null && typeof first === 'object' && !(first instanceof Node) && !Array.isArray(first)) opts = first;
  else rows.unshift(first);
  const el = h('div', { class: ['list', opts.plain && 'list--plain', opts.class] });
  for (const r of rows) addChild(el, r);
  return el;
}

/** An empty state: empty({ icon: '🎟️', title: 'No tickets yet', text: 'Tickets you get will wait here.', action: node }). */
export function empty(opts) {
  const o = opts || {};
  const el = h('div', { class: ['empty', o.class] });
  if (o.icon) el.append(h('div.empty__icon', { 'aria-hidden': 'true' }, o.icon instanceof Node ? o.icon : String(o.icon)));
  if (o.title) el.append(h('h2.empty__title', null, o.title));
  if (o.text) el.append(h('p.empty__text', null, o.text));
  if (o.action) addChild(el, o.action);
  return el;
}

/** A short note: note('Coins change tomorrow.', { icon: '💡', warn, line }). */
export function note(text, opts) {
  const o = opts || {};
  return h('div', { id: o.id, class: ['note', o.warn && 'note--warn', o.line && 'note--line', o.class], role: o.warn ? 'alert' : null },
    o.icon ? h('span.note__icon', { 'aria-hidden': 'true' }, String(o.icon)) : null,
    h('div', null, text));
}

/**
 * A task card (the picture cards on Today).
 * taskCard({ icon: '🎻', name: 'Play violin', coins: 15, state: 'todo', note: 'Tick these in the morning', onClick, id })
 * state: 'todo' | 'pending' (on its way, dashed gold outline) | 'star' (by myself) | 'tick' (with a reminder) | 'folded' (not today).
 * end: your own Node for the right-hand side instead of the coin badge and stamp.
 */
export function taskCard(opts) {
  const o = opts || {};
  const state = ['todo', 'pending', 'star', 'tick', 'folded'].includes(o.state) ? o.state : 'todo';
  const words = { todo: 'To do', pending: 'Coins on their way', star: 'Done by myself', tick: 'Done with a reminder', folded: 'Not today' }[state];
  const tag = typeof o.onClick === 'function' ? 'button' : (o.href ? 'a' : 'div');
  const amount = Math.round(Number(o.coins) || 0);
  const label = [o.name, words, state === 'folded' || !amount ? '' : coinsText(amount)].filter(Boolean).join('. ');
  const el = h(tag, {
    class: ['task-card', 'task-card--' + state, o.class], type: tag === 'button' ? 'button' : null, href: o.href || null,
    id: o.id, 'aria-label': o.label || label, dataset: Object.assign({ state }, o.dataset || {}),
  });
  el.append(h('span.task-card__icon', { 'aria-hidden': 'true' }, String(o.icon || '')));
  const main = h('span.task-card__main', null, h('span.task-card__name', null, o.name || ''));
  if (o.note) main.append(h('span.task-card__note', null, o.note));
  el.append(main);
  const end = h('span.task-card__end');
  if (o.end) addChild(end, o.end);
  else {
    if (state === 'star') end.append(svg(artMarkup('starSvg'), 'task-card__stamp'));
    if (state === 'tick') end.append(svg(artMarkup('tickSvg'), 'task-card__stamp'));
    if (state === 'folded') end.append(svg(artMarkup('leafSvg'), 'task-card__stamp'));
    if (amount && state !== 'folded') {
      end.append(coins(amount, { size: state === 'todo' || state === 'pending' ? 'md' : 'sm', pending: state === 'pending' }));
    }
  }
  el.append(end);
  if (typeof o.onClick === 'function') el.addEventListener('click', o.onClick);
  return el;
}

/**
 * A monster drawing. With no id it is the companion, at its own size and wearing its own hat.
 * monster(app, { id, mood: 'happy' | 'asleep' | 'cheer', stage, hat, size: 'sm' | 'lg' | 'xl', label, class })
 */
export function monster(app, opts) {
  const o = opts || {};
  const m = (app && app.state && app.state.monsters) || {};
  const id = o.id || m.companionId || 'pawnkin';
  const isCompanion = !o.id || o.id === m.companionId;
  const stage = o.stage !== undefined ? o.stage : (isCompanion ? (m.stage || 0) : 0);
  const hat = o.hat !== undefined ? o.hat : (isCompanion ? (m.wearing || null) : null);
  const owned = (m.owned || []).find((x) => x && x.id === id);
  // His own choices: each monster has its colour, and the companion wears what he picked in My Pet.
  const paint = o.paint !== undefined ? o.paint : (owned && owned.paint) || null;
  const pet = (app && app.state && app.state.pet) || {};
  const extra = o.extra !== undefined ? o.extra : (isCompanion ? pet.extra || null : null);
  const wear = o.wear !== undefined ? o.wear : (isCompanion ? pet.wear || [] : []);
  const el = svg(artMarkup('monsterSvg', id, { stage, hat, paint, extra, wear, mood: o.mood || 'happy' }),
    ['monster', o.size && o.size !== 'md' ? 'monster--' + o.size : '', o.class]);
  const name = o.label || (owned && owned.name) || '';
  if (name) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', name);
    el.removeAttribute('aria-hidden');
  }
  el.dataset.monster = id;
  return el;
}

/**
 * A monster with a speech bubble.
 * monsterSays(app, { text: 'Morning. Ready for 2 things?', top: false, ...the options of monster() })
 * top: true puts the monster above the bubble (centred), for big moments.
 */
export function monsterSays(app, opts) {
  const o = opts || {};
  const el = h('div', { class: ['monster-says', o.top && 'monster-says--top', o.wrapClass] }, monster(app, o));
  if (o.text) el.append(h('p.bubble', null, o.text));
  return el;
}

// ---------------------------------------------------------------------------
// Forms (grown-up area)
// ---------------------------------------------------------------------------

/** A labelled field: field('Wake-up time', inputNode, { hint, error }). */
export function field(label, control, opts) {
  const o = opts || {};
  const el = h('label', { class: ['field', o.class] }, h('span.field__label', null, label), control);
  if (o.hint) el.append(h('span.field__hint', null, o.hint));
  if (o.error) el.append(h('span.field__error', { role: 'alert' }, o.error));
  return el;
}

/** A text input: textInput({ value, placeholder, maxLength, type, name, id, autocomplete, inputMode, big, onInput(value, ev), onChange(value, ev) }). */
export function textInput(opts) {
  const o = opts || {};
  const el = h('input', {
    class: ['input', o.big && 'input--big', o.class], type: o.type || 'text', value: o.value === undefined || o.value === null ? '' : String(o.value),
    placeholder: o.placeholder, maxLength: o.maxLength, name: o.name, id: o.id, autocomplete: o.autocomplete || 'off',
    inputMode: o.inputMode, min: o.min, max: o.max, step: o.step, required: o.required, 'aria-label': o.label,
    autocapitalize: o.autocapitalize, spellcheck: o.spellcheck === undefined ? null : String(!!o.spellcheck),
  });
  if (typeof o.onInput === 'function') el.addEventListener('input', (ev) => o.onInput(el.value, ev));
  if (typeof o.onChange === 'function') el.addEventListener('change', (ev) => o.onChange(el.value, ev));
  return el;
}

/** A drop-down: select({ value, options: [{ value, label }] or ['a', 'b'], onChange(value), id, label }). */
export function select(opts) {
  const o = opts || {};
  const el = h('select', { class: ['select', o.class], id: o.id, name: o.name, 'aria-label': o.label });
  for (const opt of o.options || []) {
    const item = typeof opt === 'object' && opt !== null ? opt : { value: opt, label: String(opt) };
    const node = h('option', { value: String(item.value) }, item.label);
    if (String(item.value) === String(o.value)) node.selected = true;
    el.append(node);
  }
  if (typeof o.onChange === 'function') el.addEventListener('change', () => o.onChange(el.value));
  return el;
}

/**
 * Something folded away behind its title: fold({ id, title, count, open, onToggle(open), class }, ...children).
 * The screens are drawn again after every change, so whether it is open comes from the caller's own memory.
 */
export function fold(opts, ...children) {
  const o = opts || {};
  const body = h('div.fold__body');
  for (const c of children) addChild(body, c);
  const el = h('details.fold', { id: o.id, class: o.class },
    h('summary.fold__head', { id: o.id ? o.id + '-head' : null },
      h('span.fold__title', null, o.title), o.count ? h('span.fold__count', null, String(o.count)) : null),
    body);
  el.open = !!o.open;
  if (typeof o.onToggle === 'function') el.addEventListener('toggle', () => o.onToggle(el.open));
  return el;
}

/** Where the focus can go for `el`: itself, or the title of the fold it has been folded into. */
export function reachable(el) {
  const folded = el && !el.closest('summary') ? el.closest('details:not([open])') : null;
  return folded ? folded.querySelector('summary') : el;
}

/** An on/off switch with words: toggle({ label, hint, checked, onChange(checked), disabled, id }). */
export function toggle(opts) {
  const o = opts || {};
  const input = h('input', { type: 'checkbox', role: 'switch', id: o.id });
  input.checked = !!o.checked;
  if (o.disabled) input.disabled = true;
  if (typeof o.onChange === 'function') input.addEventListener('change', () => o.onChange(input.checked));
  return h('label', { class: ['switch', o.class] },
    h('span.switch__text', null, h('span.switch__label', null, o.label || ''), o.hint ? h('span.switch__hint', null, o.hint) : null),
    input, h('span.switch__track', { 'aria-hidden': 'true' }));
}

/** A number with minus and plus buttons: stepper({ value, min, max, step, label, format(n), onChange(n) }). */
export function stepper(opts) {
  const o = opts || {};
  const min = o.min === undefined ? -Infinity : Number(o.min);
  const max = o.max === undefined ? Infinity : Number(o.max);
  const step = Number(o.step) || 1;
  let value = Number(o.value) || 0;
  const out = h('span.stepper__value', { 'aria-live': 'polite' });
  const minus = h('button.stepper__btn', { type: 'button', 'aria-label': 'Less' + (o.label ? ': ' + o.label : '') }, icon('minus'));
  const plus = h('button.stepper__btn', { type: 'button', 'aria-label': 'More' + (o.label ? ': ' + o.label : '') }, icon('plus'));
  const show = () => {
    out.textContent = typeof o.format === 'function' ? o.format(value) : String(value);
    minus.disabled = value <= min;
    plus.disabled = value >= max;
  };
  const move = (by) => {
    const next = Math.max(min, Math.min(max, value + by));
    if (next === value) return;
    value = next;
    show();
    if (typeof o.onChange === 'function') o.onChange(value);
  };
  minus.addEventListener('click', () => move(-step));
  plus.addEventListener('click', () => move(step));
  show();
  return h('div', { class: ['stepper', o.class], role: 'group', 'aria-label': o.label || null }, minus, out, plus);
}

// ---------------------------------------------------------------------------
// Layers: sheets, the full-screen overlay and toasts
// ---------------------------------------------------------------------------

const layers = [];
let uid = 0;

function layerHost() {
  return document.getElementById('layers') || document.body;
}

function syncLayerClass() {
  document.documentElement.classList.toggle('has-layer', layers.length > 0);
}

function focusable(container) {
  return Array.from(container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

function trapTab(ev, container) {
  if (ev.key !== 'Tab') return;
  const items = focusable(container);
  if (!items.length) {
    ev.preventDefault();
    container.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (ev.shiftKey && (active === first || !container.contains(active))) {
    ev.preventDefault();
    last.focus();
  } else if (!ev.shiftKey && (active === last || !container.contains(active))) {
    ev.preventDefault();
    first.focus();
  }
}

function openLayer(layer) {
  layers.push(layer);
  syncLayerClass();
}

function dropLayer(layer) {
  const i = layers.indexOf(layer);
  if (i >= 0) layers.splice(i, 1);
  syncLayerClass();
}

/** True while a sheet or overlay is open. */
export function hasOpenLayer() {
  return layers.length > 0;
}

/** How long a second fast tap is caught after a sheet or a big moment opens or closes. */
const TAP_SETTLE_MS = 400;
let shield = null;

/**
 * Catches taps for a moment, so the second tap of a double tap cannot press whatever has just appeared under the
 * finger. An invisible layer lies over the whole screen and takes itself away; calling it again starts the time afresh.
 * It stays through a change of screen, which is when a stray tap does most harm. Only taps are caught: the keyboard
 * works as usual.
 */
export function tapShield(ms) {
  dropShield();
  const el = h('div.tap-shield', { 'aria-hidden': 'true' });
  layerHost().append(el);
  shield = { el, timer: setTimeout(dropShield, ms || TAP_SETTLE_MS) };
}

/** False for the first moment after something opened: a tap that early was meant for what was there before. */
function settled(openedAt) {
  const age = Date.now() - openedAt;
  return age < 0 || age >= TAP_SETTLE_MS;
}

function dropShield() {
  if (!shield) return;
  clearTimeout(shield.timer);
  shield.el.remove();
  shield = null;
}

/** Close every sheet and overlay at once (main.js does this when the screen changes or the grown-up area locks). */
export function closeAll() {
  for (const layer of layers.slice()) {
    try {
      layer.close(undefined, true);
    } catch (err) {
      console.error(err);
    }
  }
}

/**
 * A sheet that slides up from the bottom (a centred box on wide screens).
 *   const s = sheet({ title, body, actions, onClose, dismissable, parent, class, label });
 * body: a Node, an array of Nodes, or a string (shown as plain text).
 * actions: an array of Nodes or of { label, kind, icon, value, onClick(sheet), close, disabled, big }.
 *   A button closes the sheet after onClick unless close is false or onClick returns false
 *   (or a promise of false). The sheet's result is the button's value.
 * dismissable (default true): the close button, a tap outside and Escape close it with result undefined.
 * parent: grown-up sizing (set by itself on grown-up pages).
 * Returns { el, body, actions, close(result), closed } where closed is a promise of the result.
 */
export function sheet(opts) {
  const o = opts || {};
  const dismissable = o.dismissable !== false;
  const isParent = o.parent !== undefined ? !!o.parent : document.documentElement.dataset.page === 'parent';
  const opener = document.activeElement;
  const titleId = 'sheet-title-' + (++uid);
  const openedAt = Date.now();
  let closed = false;
  let settle;
  const whenClosed = new Promise((resolve) => { settle = resolve; });

  const bodyEl = h('div.sheet__body');
  addChild(bodyEl, typeof o.body === 'string' ? h('p', null, o.body) : o.body);
  const actionsEl = h('div.sheet__actions');
  const closeBtn = dismissable
    ? h('button.sheet__close', { type: 'button', 'aria-label': 'Close' }, h('span', { html: iconMarkup('close') }))
    : null;
  const head = (o.title || dismissable)
    ? h('div.sheet__head', null, h('h2.sheet__title', { id: titleId }, o.title || ''), closeBtn)
    : null;
  const panel = h('div', {
    class: ['sheet', isParent && 'sheet--parent', o.class], role: 'dialog', 'aria-modal': 'true',
    'aria-labelledby': o.title ? titleId : null, 'aria-label': o.title ? null : (o.label || 'Sheet'), tabindex: '-1',
  }, h('div.sheet__grip', { 'aria-hidden': 'true' }), head, bodyEl, actionsEl);
  const backdrop = h('div.sheet-backdrop', null, panel);

  const api = { el: panel, backdrop, body: bodyEl, actions: actionsEl, close, closed: whenClosed };

  function onKey(ev) {
    if (layers[layers.length - 1] !== api) return;
    if (ev.key === 'Escape' && dismissable) {
      ev.preventDefault();
      close();
    } else {
      trapTab(ev, panel);
    }
  }

  function close(result, instant) {
    if (closed) return;
    closed = true;
    dropLayer(api);
    document.removeEventListener('keydown', onKey, true);
    backdrop.classList.remove('is-open');
    if (!instant) tapShield();
    const finish = () => {
      backdrop.remove();
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
        try { opener.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    };
    if (instant || reducedMotion()) finish();
    else setTimeout(finish, 260);
    if (typeof o.onClose === 'function') {
      try { o.onClose(result); } catch (err) { console.error(err); }
    }
    settle(result);
  }

  for (const a of o.actions || []) {
    if (a === null || a === undefined || a === false) continue;
    if (a instanceof Node) {
      actionsEl.append(a);
      continue;
    }
    const btn = button(a.label, { kind: a.kind, icon: a.icon, big: a.big, disabled: a.disabled, class: a.class, id: a.id });
    btn.addEventListener('click', async () => {
      let keep = false;
      if (typeof a.onClick === 'function') {
        try {
          let r = a.onClick(api);
          if (r && typeof r.then === 'function') r = await r;
          keep = r === false;
        } catch (err) {
          console.error(err);
          keep = true;
        }
      }
      if (a.close !== false && !keep) close(a.value);
    });
    actionsEl.append(btn);
  }

  if (closeBtn) closeBtn.addEventListener('click', () => close());
  backdrop.addEventListener('pointerdown', (ev) => {
    backdrop.dataset.down = ev.target === backdrop ? '1' : '';
  });
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop && backdrop.dataset.down === '1' && dismissable && settled(openedAt)) close();
  });
  document.addEventListener('keydown', onKey, true);

  layerHost().append(backdrop);
  openLayer(api);
  tapShield();                                 // the second tap of a double tap must not press a button of the sheet
  // Next frame, so the slide-up runs.
  void backdrop.offsetHeight;
  backdrop.classList.add('is-open');
  const auto = panel.querySelector('[autofocus]');
  try { (auto || panel).focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  return api;
}

/**
 * Ask a yes-or-no question in a sheet. Resolves true for yes, false for anything else.
 *   if (await confirmBox({ title: 'Hand this ticket back?', text: 'You get all 150 coins back.', yes: 'Yes, hand it back', no: 'Keep it' })) ...
 * danger: true makes the yes button red (grown-up screens only).
 */
export function confirmBox(opts) {
  const o = typeof opts === 'string' ? { title: opts } : (opts || {});
  const s = sheet({
    title: o.title || 'Are you sure?',
    body: o.body || (o.text ? h('p', null, o.text) : null),
    parent: o.parent,
    class: o.class,
    actions: [
      { label: o.yes || 'Yes', kind: o.danger ? 'danger' : (o.kind || 'primary'), icon: o.yesIcon, value: true },
      { label: o.no || 'No', kind: 'ghost', icon: o.noIcon, value: false },
    ],
  });
  return s.closed.then((v) => v === true);
}

/**
 * A full-screen layer for big moments.
 *   const o = overlay({ content: node, class: 'fx-moment', dismissOnTap: true, ms: 1500, label: 'Coins', clear: false, onClose });
 * dismissOnTap (default true): a tap anywhere or Escape closes it (a tap only once it has been up for a moment, so
 * that a double tap does not close it unseen). ms: close by itself after that long.
 * clear: true has no dark background and lets taps through (for things that fly over the page).
 * Returns { el, close(), closed }.
 */
export function overlay(opts) {
  const o = opts || {};
  const dismiss = o.dismissOnTap !== false;
  const openedAt = Date.now();
  const opener = document.activeElement;
  let closed = false;
  let timer = null;
  let settle;
  const whenClosed = new Promise((resolve) => { settle = resolve; });
  const el = h('div', {
    class: ['overlay', o.clear && 'overlay--clear', o.class], role: o.clear ? 'status' : 'dialog',
    'aria-modal': o.clear ? null : 'true', 'aria-label': o.label || 'Message', tabindex: '-1',
  });
  addChild(el, o.content);
  const api = { el, close, closed: whenClosed };

  function onKey(ev) {
    if (layers[layers.length - 1] !== api) return;
    if (ev.key === 'Escape' && dismiss) {
      ev.preventDefault();
      close();
    } else if (!o.clear) {
      trapTab(ev, el);
    }
  }

  function close(result, instant) {
    if (closed) return;
    closed = true;
    if (timer) clearTimeout(timer);
    if (!o.clear) dropLayer(api);
    document.removeEventListener('keydown', onKey, true);
    el.classList.remove('is-open');
    if (!instant && !o.clear) tapShield();
    const finish = () => {
      el.remove();
      if (!o.clear && opener && typeof opener.focus === 'function' && document.contains(opener)) {
        try { opener.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    };
    if (instant || reducedMotion()) finish();
    else setTimeout(finish, 240);
    if (typeof o.onClose === 'function') {
      try { o.onClose(result); } catch (err) { console.error(err); }
    }
    settle(result);
  }

  if (dismiss && !o.clear) {
    el.addEventListener('click', () => {
      if (settled(openedAt)) close();
    });
  }
  document.addEventListener('keydown', onKey, true);
  layerHost().append(el);
  if (o.clear) clearLayers.add(api);
  else openLayer(api);
  whenClosed.then(() => clearLayers.delete(api));
  void el.offsetHeight;
  el.classList.add('is-open');
  if (!o.clear) {
    try { el.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
  }
  if (o.ms) timer = setTimeout(() => close(), o.ms);
  return api;
}

const clearLayers = new Set();

/** A short message at the bottom of the screen: toast('OK. It will be here tomorrow.', { ms: 3200 }). */
export function toast(text, opts) {
  const o = opts || {};
  const host = layerHost();
  let stack = host.querySelector(':scope > .toast-stack');
  if (!stack) {
    stack = h('div.toast-stack', { role: 'status', 'aria-live': 'polite' });
    host.append(stack);
  }
  while (stack.children.length >= 2) stack.firstChild.remove();
  const el = h('div.toast', null, String(text === null || text === undefined ? '' : text));
  stack.append(el);
  void el.offsetHeight;
  el.classList.add('is-open');
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    el.classList.remove('is-open');
    setTimeout(() => el.remove(), reducedMotion() ? 0 : 260);
  };
  setTimeout(close, o.ms || 3200);
  return { el, close };
}

// ---------------------------------------------------------------------------
// The page frame
// ---------------------------------------------------------------------------

const CHILD_TABS = [
  { id: 'today', label: 'Today', hash: '#/today', icon: 'today' },
  { id: 'goals', label: 'Goals', hash: '#/goals', icon: 'goal' },
  { id: 'pet', label: 'My Pet', hash: '#/pet', icon: 'paw' },
  { id: 'shop', label: 'Shop', hash: '#/shop', icon: 'shop' },
];

const PARENT_TABS = [
  { id: 'home', label: 'Home', hash: '#/parent', icon: 'home' },
  { id: 'week', label: 'Week', hash: '#/parent/week', icon: 'week' },
  { id: 'tasks', label: 'Tasks', hash: '#/parent/tasks', icon: 'tasks' },
  { id: 'rewards', label: 'Rewards', hash: '#/parent/rewards', icon: 'gift' },
  { id: 'settings', label: 'Settings', hash: '#/parent/settings', icon: 'settings' },
];

function safeCall(fn, fallback) {
  try {
    const v = fn();
    return v === undefined || v === null ? fallback : v;
  } catch (err) {
    return fallback;
  }
}

/** The back arrow. target: a hash such as '#/today', or a function. */
export function backButton(target, label) {
  const inner = h('span', { html: iconMarkup('back') });
  if (typeof target === 'function') {
    const b = h('button.topbar__back', { type: 'button', 'aria-label': label || 'Back' }, inner);
    b.addEventListener('click', target);
    return b;
  }
  return h('a.topbar__back', { href: target || '#/today', 'aria-label': label || 'Back' }, inner);
}

/** The wallet chip: the balance, with "+N" in a dashed pill when homework coins are on their way. Opens My coins. */
export function walletChip(app) {
  const w = safeCall(() => app.wallet(), { balance: 0, pending: 0 });
  const balance = Math.max(0, Math.round(Number(w.balance) || 0));
  const pending = Math.max(0, Math.round(Number(w.pending) || 0));
  const label = coinsText(balance) + (pending ? '. ' + fmt(pending) + ' more on their way' : '') + '. Open My coins';
  const el = h('a.wallet-chip', { href: '#/coins', 'aria-label': label, dataset: { wallet: '' } },
    h('span.wallet-chip__pill', null,
      svg(artMarkup('coinSvg'), 'wallet-chip__coin'),
      h('span.wallet-chip__n', { dataset: { walletN: '' } }, fmt(balance))),
    pending ? h('span.wallet-chip__pending', { 'aria-hidden': 'true' }, '+' + fmt(pending)) : null);
  return el;
}

/** The wallet chip that is on the page now (for coins that fly to it), or null. Its number is inside [data-wallet-n]. */
export function walletEl() {
  return document.querySelector('[data-wallet]');
}

/** The grown-ups key with its "N waiting" badge. Opens the grown-up area (the PIN pad first). */
export function keyButton(app) {
  const n = safeCall(() => app.waiting().total, 0);
  const label = 'Grown-ups' + (n ? '. ' + n + ' waiting' : '');
  return h('a.key-btn', { href: '#/parent', 'aria-label': label, dataset: { key: 'grownups' } },
    h('span.key-btn__face', null,
      h('span', { html: iconMarkup('key'), class: 'key-btn__icon' }),
      h('span.key-btn__label', null, 'Grown-ups')),
    n ? h('span.key-btn__badge', { 'aria-hidden': 'true' }, String(n), h('span.key-btn__badge-word', null, 'waiting')) : null);
}

/** A child's face: the pet, or an egg before there is one. Every pet is drawn the same size here, so nobody's is smaller. */
export function kidFace(kid) {
  const p = kid.pet;
  return svg(p ? artMarkup('monsterSvg', p.id, { stage: 5, hat: p.wearing || null, paint: p.paint, extra: p.extra, wear: p.wear }) : artMarkup('eggSvg'), 'kid-face');
}

/** Several children: whose screens these are, and the way to "Who is here?". null when there is only one child. */
export function whoButton(app) {
  const kids = safeCall(() => (app.kids.several() ? app.kids.list() : []), []);
  const me = kids.find((k) => k.here);
  if (!me) return null;
  return h('a.who-btn', { href: '#/who', 'aria-label': (me.name || 'This child') + ' is here. Choose someone else', dataset: { key: 'who' } },
    h('span.who-btn__face', null, kidFace(me)), h('span.who-btn__name', null, me.name));
}

/** Grown-up pages with several children: whose pages these are, and the way to the others. null with only one child. */
export function kidBar(app) {
  const kids = safeCall(() => (app.kids.several() ? app.kids.list() : []), []);
  if (!kids.length) return null;
  return h('div.kidbar', { role: 'group', 'aria-label': 'Whose pages' }, kids.map((k) => {
    const b = h('button.kidbar__btn', {
      type: 'button', 'aria-pressed': k.here ? 'true' : 'false', dataset: { kid: k.id },
      'aria-label': k.name + (!k.here && k.waiting ? '. ' + fmt(k.waiting) + ' waiting' : ''),
    }, h('span.kidbar__face', null, kidFace(k)), h('span', null, k.name),
    !k.here && k.waiting ? h('span.kidbar__badge', null, fmt(k.waiting)) : null);
    b.addEventListener('click', () => { if (!k.here) app.kids.choose(k.id, { grownup: true, to: location.hash.replace(/\?.*$/, '') }); });
    return b;
  }));
}

/** The bottom bar: Today, Goals, My Pet, Shop. active is one of their ids or null. */
export function bottomBar(app, active) {
  const inner = h('div.bottombar__inner');
  for (const t of CHILD_TABS) {
    const on = t.id === active;
    inner.append(h('a', {
      class: ['bottombar__btn', on && 'is-active'], href: t.hash, 'aria-current': on ? 'page' : null, dataset: { tab: t.id },
    }, h('span.bottombar__icon', { html: iconMarkup(t.icon) }), h('span.bottombar__label', null, t.label)));
  }
  return h('nav.bottombar', { 'aria-label': 'Main' }, inner);
}

/** The grown-up tabs: Home, Week, Tasks, Rewards, Settings. */
export function parentNav(app, active) {
  const nav = h('nav.parentnav', { 'aria-label': 'Grown-up pages' });
  for (const t of PARENT_TABS) {
    const on = t.id === active;
    nav.append(h('a', { class: ['parentnav__btn', on && 'is-active'], href: t.hash, 'aria-current': on ? 'page' : null, dataset: { tab: t.id } },
      h('span', { html: iconMarkup(t.icon) }), h('span', null, t.label)));
  }
  return nav;
}

/**
 * The page frame. Clears root, draws the bars and returns the element to put the screen in.
 *   const body = page(app, root, { title: 'Shop', tab: 'shop', back: '#/today' });
 *   body.append(...);
 * Options:
 *   kind    'child' (default) | 'parent' | 'bare' (no bars unless asked) | 'night' (the dark Goodnight page)
 *   title   words in the top bar
 *   back    a hash such as '#/today' or a function: shows the back arrow. Leave out on Today.
 *   lead    a Node shown at the left of the top bar (after the back arrow)
 *   actions a Node or array of Nodes shown at the right, before the wallet
 *   wallet  show the wallet chip (default: child pages only)
 *   key     show the grown-ups key (default: child and night pages)
 *   tab     which tab is lit. Child: 'today' | 'pet' | 'shop'. Parent: 'home' | 'week' | 'tasks' | 'rewards' | 'settings'.
 *   nav     show the bottom bar (child) or the grown-up tabs (parent). Default: child pages yes; parent pages when tab is given.
 *   done    parent pages: show the "Done" button that leaves and locks the grown-up area (default true when unlocked)
 *   wide    a wider body, for grids.   center: centre the body's content.   class: extra class on the page.
 * The returned body has body.frame = { page, topbar, nav }.
 */
export function page(app, root, opts) {
  const o = opts || {};
  const kind = ['child', 'parent', 'bare', 'night'].includes(o.kind) ? o.kind : 'child';
  const isChild = kind === 'child';
  const isParent = kind === 'parent';
  const showWallet = o.wallet !== undefined ? !!o.wallet : isChild;
  const showKey = o.key !== undefined ? !!o.key : (isChild || kind === 'night');
  const showNav = o.nav !== undefined ? !!o.nav : (isChild || (isParent && !!o.tab));
  const unlocked = !!(app && app.parent && app.parent.unlocked);
  const showDone = isParent && (o.done !== undefined ? !!o.done : unlocked);

  const topbar = h('header.topbar');
  if (o.back) topbar.append(backButton(o.back, o.backLabel));
  const lead = o.lead || (!o.back && (isChild || kind === 'night') ? whoButton(app) : null);
  if (lead) topbar.append(h('div.topbar__lead', null, lead));
  if (o.title) topbar.append(h('h1.topbar__title', null, o.title));
  const actions = h('div.topbar__actions');
  addChild(actions, o.actions);
  if (showWallet) actions.append(walletChip(app));
  if (showKey) actions.append(keyButton(app));
  if (showDone) {
    actions.append(h('a.key-btn.key-btn--text', { href: '#/today', 'aria-label': 'Done. Lock the grown-up area', dataset: { key: 'done' } },
      h('span.key-btn__face', null, h('span', { html: iconMarkup('lock') }), h('span.key-btn__label', null, 'Done'))));
  }
  if (actions.childNodes.length) topbar.append(actions);
  const hasTop = topbar.childNodes.length > 0;

  const body = h('main', { class: ['page__body', o.wide && 'page__body--wide', o.center && 'page__body--center'], id: 'main' });
  const nav = showNav ? (isParent ? parentNav(app, o.tab || null) : bottomBar(app, o.tab || null)) : null;

  const el = h('div', { class: ['page', 'page--' + kind, showNav && !isParent && 'page--nav', o.class], dataset: { kind } });
  if (hasTop) el.append(topbar);
  if (nav && isParent) el.append(nav);
  const kids = nav && isParent ? kidBar(app) : null;
  if (kids) el.append(kids);
  el.append(body);
  if (nav && !isParent) el.append(nav);

  root.replaceChildren(el);
  document.documentElement.dataset.page = kind;
  body.frame = { page: el, topbar: hasTop ? topbar : null, nav };
  return body;
}

/** The friendly card main.js shows when a screen cannot load. problemCard({ title, text, detail, onRetry }). */
export function problemCard(opts) {
  const o = opts || {};
  const el = h('div.card.stack', { role: 'alert' },
    h('div.row', null, h('span.emoji.big', { 'aria-hidden': 'true' }, '🧰'), h('h2.h2', null, o.title || 'This page is having a rest')),
    h('p', null, o.text || 'The rest of the app still works. Try another page, or ask a grown-up.'));
  if (typeof o.onRetry === 'function') el.append(h('div', null, button('Try again', { kind: 'ghost', onClick: o.onRetry })));
  if (o.detail) el.append(h('p.tiny.muted', null, 'For grown-ups: ' + String(o.detail)));
  return el;
}

// ---------------------------------------------------------------------------
// Files and printing (grown-up area)
// ---------------------------------------------------------------------------

/** Save text as a file on the device: saveFile('louis-task-backup-2027-01-04.json', text). */
export function saveFile(filename, text, mime) {
  const blob = new Blob([String(text)], { type: mime || 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: 'display:none' });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

/**
 * Let the grown-up choose a file. Resolves { name, text } or null when nothing was chosen.
 * Keeps the grown-up area open while the file chooser hides the page.
 *   const file = await pickFile(app, { accept: '.json,application/json' });
 */
export function pickFile(app, opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: o.accept || '.json,application/json', style: 'position:fixed;left:-999px;top:0;opacity:0' });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      input.remove();
      if (app && app.parent && typeof app.parent.releaseHold === 'function') app.parent.releaseHold();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return finish(null);
      const read = typeof file.text === 'function'
        ? file.text()
        : new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(r.error);
          r.readAsText(file);
        });
      read.then((text) => finish({ name: file.name, text }), () => finish(null));
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.append(input);
    if (app && app.parent && typeof app.parent.holdOpen === 'function') app.parent.holdOpen(300);
    input.click();
  });
}

/**
 * Print one thing and nothing else (the week chart for the fridge).
 * The node is copied into a "print-area" directly under <body> for the print and removed afterwards.
 *   printArea(app, chartNode);
 */
export function printArea(app, node) {
  const html = document.documentElement;
  document.querySelectorAll('body > .print-area--only-print').forEach((el) => el.remove());
  const holder = h('div.print-area.print-area--only-print');
  holder.append(node instanceof Node ? node.cloneNode(true) : document.createTextNode(String(node)));
  document.body.append(holder);
  html.classList.add('is-printing');
  if (app && app.parent && typeof app.parent.holdOpen === 'function') app.parent.holdOpen(300);
  const done = () => {
    window.removeEventListener('afterprint', done);
    html.classList.remove('is-printing');
    holder.remove();
    // Some phones say "printed" before their own print screen has covered the page: only let go when it has not.
    setTimeout(() => {
      if (document.visibilityState === 'visible' && app && app.parent && app.parent.releaseHold) app.parent.releaseHold();
    }, 1000);
  };
  window.addEventListener('afterprint', done);
  try {
    window.print();
  } catch (err) {
    done();
  }
}
