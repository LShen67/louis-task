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
const SLOW_MS = 20000;

/** "name1, name2" -> ['name1', 'name2'], or null when one of them cannot be a Lichess name. */
export function namesOf(text) {
  const seen = new Set();
  const names = String(text || '').split(/[\s,;]+/).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
  return names.length <= MOST_NAMES && names.every((x) => /^[a-z0-9][a-z0-9_-]{1,29}$/i.test(x)) ? names : null;
}

/** What Lichess answers -> { '2026-12-28': 2 }: the games that count, by day. Lichess counts days in UTC. */
export function gamesByDay(activity) {
  const out = {};
  for (const x of Array.isArray(activity) ? activity : []) {
    const start = x && x.interval && Number(x.interval.start);
    if (!Number.isFinite(start) || !x.games) continue;
    const day = new Date(start).toISOString().slice(0, 10);
    const n = COUNTED.reduce((sum, kind) => {
      const g = x.games[kind] || {};
      return sum + (Number(g.win) || 0) + (Number(g.loss) || 0) + (Number(g.draw) || 0);
    }, 0);
    if (n > 0) out[day] = (out[day] || 0) + n;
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

/** The games of all his names together. Throws when Lichess cannot be reached. One request at a time, as Lichess asks. */
export async function fetchGames(names, fetch) {
  const out = {};
  for (const name of names) {
    const days = gamesByDay(await ask(`${encodeURIComponent(name)}/activity`, fetch));
    for (const day of Object.keys(days)) out[day] = (out[day] || 0) + days[day];
  }
  return out;
}

/** What his public page says he has done so far: the games that count, and the puzzles he has solved. */
export function totalsOf(user) {
  const perfs = (user && user.perfs) || {};
  const n = (x) => Math.max(0, Math.round(Number(x && x.games) || 0));
  return { games: COUNTED.reduce((sum, kind) => sum + n(perfs[kind]), 0), puzzles: n(perfs.puzzle) };
}

/** The totals of all his names together (beside his chess goal, goals.js). Throws when Lichess cannot be reached. */
export async function fetchTotals(names, fetch) {
  const out = { games: 0, puzzles: 0 };
  for (const name of names) {
    const t = totalsOf(await ask(encodeURIComponent(name), fetch));
    out.games += t.games;
    out.puzzles += t.puzzles;
  }
  return out;
}

/** The first of these names that nobody on Lichess has, or null. */
export async function unknownName(names, fetch) {
  for (const name of names) if (!(await ask(encodeURIComponent(name), fetch))) return name;
  return null;
}

/**
 * Looks now and then, and has the days with a game ticked.
 *   get()        -> { names, from, need(day) }: from which day on it counts, and whether that day still lacks its tick
 *   played(days) -> a list of days with a game, oldest first
 */
export function watchChess({ get, played, now, fetch }) {
  let last = 0;
  let busy = null;
  async function look(force) {
    const { names, from, need } = get();
    if (!names || !names.length) return null;
    const today = dayKey(now());
    // Not only today: the card may be for some days of the week, or be ticked by hand before yesterday's game was seen.
    const earlier = [1, 2, 3, 4, 5, 6].map((n) => addDays(today, -n)).some((d) => d >= from && need(d));
    const every = need(today) ? AGAIN_MS : earlier ? EARLIER_MS : Infinity;
    if (!force && Date.now() - last < every) return null;
    if (busy) return busy;
    last = Date.now();
    busy = (async () => {
      try {
        const games = await fetchGames(names, fetch);
        const days = Object.keys(games).filter((d) => d >= from && d >= addDays(today, -6) && d <= today && need(d)).sort();
        if (days.length) played(days);
        return games;
      } finally { busy = null; }
    })();
    return busy;
  }
  return { look };
}
