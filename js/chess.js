// Louis Task: a game of chess on Lichess ticks its own card.
// A grown-up fills in his Lichess name in Settings. While the app is open it then asks lichess.org how many games that
// name has played on which day (https://lichess.org/api#tag/Users/operation/apiUserActivity: public, no key, no sign-in)
// and ticks "Play a game of chess" for those days. Only rapid and classical games count: the ones to think about.
// Nothing about him is sent, except the name that was filled in.

import { dayKey, addDays } from './time.js';

const API = 'https://lichess.org/api/user/';
export const COUNTED = ['rapid', 'classical'];
export const MOST_NAMES = 4;
const AGAIN_MS = 5 * 60 * 1000;            // how often it looks while today's game is still to come
const EARLIER_MS = 60 * 60 * 1000;         // and while only a day before today may still have one
const COUNT_MS = 15 * 60 * 1000;           // and while a goal counts what he does there
const SLOW_MS = 20000;

/** "name1, name2" -> ['name1', 'name2'], or null when one of them cannot be a Lichess name. */
export function namesOf(text) {
  const seen = new Set();
  const names = String(text || '').split(/[\s,;]+/).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
  return names.length <= MOST_NAMES && names.every((x) => /^[a-z0-9][a-z0-9_-]{1,29}$/i.test(x)) ? names : null;
}

/** A moment that can be a day: not every number is one. */
const sane = (ms) => Number.isFinite(ms) && ms > 0 && ms < 8e15;

/** What Lichess answers -> { '2026-12-28': 2 }: the games that count, by day. Lichess counts days in UTC. */
export function gamesByDay(activity) {
  const out = {};
  for (const x of Array.isArray(activity) ? activity : []) {
    const start = x && x.interval && Number(x.interval.start);
    if (!sane(start) || !x.games) continue;
    const day = new Date(start).toISOString().slice(0, 10);
    const n = COUNTED.reduce((sum, kind) => {
      const g = x.games[kind] || {};
      return sum + (Number(g.win) || 0) + (Number(g.loss) || 0) + (Number(g.draw) || 0);
    }, 0);
    if (n > 0) out[day] = (out[day] || 0) + n;
  }
  return out;
}

/**
 * The same games one by one, as far as Lichess tells them apart in this answer: { '2026-12-28': { rw: 1, cl: 1 } }, one
 * rapid game won and one classical game lost. First letter: the kind; second: won, lost or drawn.
 */
export function kindsByDay(activity) {
  const out = {};
  for (const x of Array.isArray(activity) ? activity : []) {
    const start = x && x.interval && Number(x.interval.start);
    if (!sane(start) || !x.games) continue;
    const day = new Date(start).toISOString().slice(0, 10);
    for (const kind of COUNTED) {
      for (const [end, letter] of [['win', 'w'], ['loss', 'l'], ['draw', 'd']]) {
        const n = Number((x.games[kind] || {})[end]) || 0;
        if (n > 0) (out[day] = out[day] || {})[kind[0] + letter] = ((out[day] || {})[kind[0] + letter] || 0) + n;
      }
    }
  }
  return out;
}

async function ask(path, fetch) {
  const stop = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(SLOW_MS) : undefined;
  const res = await fetch(API + path, { credentials: 'omit', signal: stop });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`lichess ${res.status}`);
  return res.json();
}

/** The same answer -> { '2026-12-28': 12 }: the puzzles he solved, by day. A puzzle he got wrong is not counted. */
export function solvedByDay(activity) {
  const out = {};
  for (const x of Array.isArray(activity) ? activity : []) {
    const start = x && x.interval && Number(x.interval.start);
    const n = Number(x && x.puzzles && x.puzzles.score && x.puzzles.score.win) || 0;
    if (!sane(start) || n <= 0) continue;
    const day = new Date(start).toISOString().slice(0, 10);
    out[day] = (out[day] || 0) + Math.round(n);
  }
  return out;
}

/**
 * What all his names together did on each of the last days: { day: { games, solved } }. Lichess tells about seven days.
 * Throws when Lichess cannot be reached. One request at a time, as Lichess asks.
 */
export async function fetchDays(names, fetch) {
  return together(await fetchByName(names, fetch));
}

/** The same for each name apart: { name: { day: { games, solved, kinds } } }, names in small letters. kinds: kindsByDay(). */
export async function fetchByName(names, fetch) {
  const out = {};
  for (const name of names) {
    const activity = await ask(`${encodeURIComponent(name)}/activity`, fetch);
    const [games, solved, kinds] = [gamesByDay(activity), solvedByDay(activity), kindsByDay(activity)];
    const days = {};
    for (const day of new Set([...Object.keys(games), ...Object.keys(solved)])) {
      days[day] = { games: games[day] || 0, solved: solved[day] || 0, ...(kinds[day] ? { kinds: kinds[day] } : {}) };
    }
    out[String(name).toLowerCase()] = days;
  }
  return out;
}

function together(byName) {
  const out = {};
  for (const days of Object.values(byName)) {
    for (const [day, n] of Object.entries(days)) {
      const had = out[day] || { games: 0, solved: 0 };
      out[day] = { games: had.games + n.games, solved: had.solved + n.solved };
    }
  }
  return out;
}

/** What Lichess told, without the games a grown-up removed: removed is { name: { day: { rw: 1 } } } (goals.js). */
function without(byName, removed) {
  return Object.fromEntries(Object.entries(byName).map(([name, days]) => [name, Object.fromEntries(Object.entries(days).map(([day, n]) => {
    const less = Object.values(((removed || {})[name] || {})[day] || {}).reduce((sum, x) => sum + x, 0);
    return [day, { ...n, games: Math.max(0, n.games - less) }];
  }))]));
}

/** The games of all his names together, by day. */
export async function fetchGames(names, fetch) {
  const days = await fetchDays(names, fetch);
  return Object.fromEntries(Object.keys(days).filter((day) => days[day].games > 0).map((day) => [day, days[day].games]));
}

/** The first of these names that nobody on Lichess has, or null. */
export async function unknownName(names, fetch) {
  for (const name of names) if (!(await ask(encodeURIComponent(name), fetch))) return name;
  return null;
}

/**
 * Looks now and then, and has the days with a game ticked.
 *   get()        -> { names, from, need(day), removed }: from which day on it counts, whether that day still lacks its
 *                   tick, and the games a grown-up removed, which tick nothing
 *   played(days) -> a list of days with a game, oldest first
 */
export function watchChess({ get, played, counted, now, fetch }) {
  let last = 0;
  let busy = null;
  async function look(force) {
    const { names, from, need, count } = get();
    if (!names || !names.length) return null;
    const today = dayKey(now());
    // Not only today: the card may be for some days of the week, or be ticked by hand before yesterday's game was seen.
    const earlier = [1, 2, 3, 4, 5, 6].map((n) => addDays(today, -n)).some((d) => d >= from && need(d));
    // While a goal counts his puzzles and games (goals.js) it keeps looking now and then, so the count is not a day behind.
    const every = need(today) ? AGAIN_MS : Math.min(earlier ? EARLIER_MS : Infinity, count ? COUNT_MS : Infinity);
    if (!force && Date.now() - last < every) return null;
    if (busy) return busy;
    last = Date.now();
    busy = (async () => {
      try {
        const byName = await fetchByName(names, fetch);
        const all = together(byName);
        const left = together(without(byName, get().removed));
        const games = Object.fromEntries(Object.keys(left).filter((d) => left[d].games > 0).map((d) => [d, left[d].games]));
        // The names were changed while Lichess was answering: what came is kept for the names that were asked, no card
        // is ticked for a name that is gone, and the new names are asked at the next look.
        const same = JSON.stringify((get().names || []).map((x) => String(x).toLowerCase()).sort()) === JSON.stringify(names.map((x) => String(x).toLowerCase()).sort());
        if (!same) last = 0;
        const days = Object.keys(games).filter((d) => d >= from && d >= addDays(today, -6) && d <= today && need(d)).sort();
        if (same && days.length) played(days);
        if (count && typeof counted === 'function') counted(all, byName, names);
        return games;
      } finally { busy = null; }
    })();
    return busy;
  }
  return { look };
}
