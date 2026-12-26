// Louis Task: days, clock times and the parts of the day.
// Pure functions. Nothing here reads the clock: every function is given the date it needs.
//
// A "day" is a local calendar date written 'YYYY-MM-DD'. Day keys sort as text.
// Weekday numbers follow JavaScript: 0 = Sunday ... 6 = Saturday. Weeks run Monday to Sunday.

const DAY_MS = 86400000;

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Any Date, ISO string or millisecond number -> Date. Throws when it is not a real date. */
export function toDate(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (value === null || value === undefined || Number.isNaN(d.getTime())) {
    throw new TypeError('A date ("now") is needed here.');
  }
  return d;
}

/** Local calendar date of a Date: '2027-01-20'. */
export function dayKey(date) {
  const d = toDate(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** True for a real 'YYYY-MM-DD' date. */
export function isDayKey(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function utcOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** addDays('2027-01-31', 1) -> '2027-02-01'. Works across clock changes because it never uses local time. */
export function addDays(day, n) {
  const t = new Date(utcOf(day) + n * DAY_MS);
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}

/** Whole days from b to a: diffDays('2027-01-03', '2027-01-01') -> 2. */
export function diffDays(a, b) {
  return Math.round((utcOf(a) - utcOf(b)) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(day) {
  return new Date(utcOf(day)).getUTCDay();
}

/** The Monday of the Monday-to-Sunday week that holds this day. */
export function mondayOf(day) {
  return addDays(day, -((weekdayOf(day) + 6) % 7));
}

/** '07:30' -> 450 (minutes after midnight). NaN when the text is not a clock time. */
export function hm(text) {
  if (typeof text !== 'string') return NaN;
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

/** 450 -> '07:30'. */
export function fmtHm(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/** The local moment that is `minutes` after midnight on `day`. */
export function atTime(day, minutes) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes, 0, 0);
}

/** Minutes after local midnight of a Date. */
export function minutesOf(date) {
  const d = toDate(date);
  return d.getHours() * 60 + d.getMinutes();
}

/** The later of two day keys (either may be empty). */
export function laterDay(a, b) {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

const WAKE_DEFAULT = 7 * 60;
const LIGHTS_DEFAULT = 20 * 60;

/**
 * The parts of the day, in minutes after midnight, from the two times a grown-up sets.
 * Defaults (wake 07:00, lights-out 20:00):
 *   morning 06:30, afternoon 12:00, evening 17:30, goodnight 19:00, shopOpen 06:30, shopClose 18:00.
 */
export function parts(settings) {
  const s = settings || {};
  let wake = hm(s.wake);
  let lights = hm(s.lightsOut);
  if (Number.isNaN(wake)) wake = WAKE_DEFAULT;
  if (Number.isNaN(lights)) lights = LIGHTS_DEFAULT;
  const morning = Math.max(0, wake - 30);
  const afternoon = Math.max(12 * 60, morning + 60);
  const goodnight = Math.max(afternoon + 60, lights - 60);
  const evening = Math.max(afternoon + 30, Math.min(17 * 60 + 30, goodnight - 60));
  const shopOpen = morning;
  const shopClose = Math.max(shopOpen, lights - 120);
  return { morning, afternoon, evening, goodnight, shopOpen, shopClose, wake, lightsOut: lights };
}

/** True from 1 hour before lights-out until 30 minutes before wake-up, when the Goodnight setting is on. */
export function isGoodnight(settings, date) {
  if (!settings || settings.goodnight === false) return false;
  const p = parts(settings);
  const m = minutesOf(date);
  return m >= p.goodnight || m < p.morning;
}

/** 'morning' | 'afternoon' | 'evening' | 'goodnight' ('goodnight' only when the setting is on). */
export function partAt(settings, date) {
  if (isGoodnight(settings, date)) return 'goodnight';
  const p = parts(settings);
  const m = minutesOf(date);
  if (m < p.afternoon) return 'morning';
  if (m < p.evening) return 'afternoon';
  return 'evening';
}

/** The shop is open from the start of the morning until 2 hours before lights-out. */
export function shopIsOpen(settings, date) {
  const p = parts(settings);
  const m = minutesOf(date);
  return m >= p.shopOpen && m < p.shopClose;
}

/** The moment Goodnight starts on the evening of `day` (used as the cut-off for "Last night" answers). */
export function goodnightStart(settings, day) {
  return atTime(day, parts(settings).goodnight);
}

/** The most recent moment at or before `date` at which a Goodnight began. */
export function lastGoodnightStart(settings, date) {
  const d = toDate(date);
  const p = parts(settings);
  const day = dayKey(d);
  const tonight = atTime(day, p.goodnight);
  if (d.getTime() >= tonight.getTime()) return tonight;
  return atTime(addDays(day, -1), p.goodnight);
}

/**
 * The sleep window between lights-out and wake-up, with the line the setup wizard shows:
 * { hours: 11, ok: true, text: '11 hours, inside the 9 to 12 advised for ages 6 to 12' }.
 */
export function sleepWindow(settings) {
  const p = parts(settings);
  const minutes = (24 * 60 - p.lightsOut + p.wake) % (24 * 60);
  const hours = Math.round((minutes / 60) * 10) / 10;
  const words = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  if (hours < 9) return { hours, ok: false, text: `${words}: less than the 9 to 12 advised for ages 6 to 12` };
  if (hours > 12) return { hours, ok: false, text: `${words}: more than the 9 to 12 advised for ages 6 to 12` };
  return { hours, ok: true, text: `${words}, inside the 9 to 12 advised for ages 6 to 12` };
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'Mon', or 'Monday' when long is true. */
export function weekdayName(day, long) {
  return (long ? WEEKDAY_LONG : WEEKDAY_SHORT)[weekdayOf(day)];
}

/** '20 Jan'. */
export function dayLabel(day) {
  const [, m, d] = day.split('-').map(Number);
  return `${d} ${MONTH_SHORT[m - 1]}`;
}
