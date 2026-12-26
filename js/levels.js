// Louis Task: the numbers that are worked out, never stored (balance, lifetime coins, sunny days, solo stars, runs),
// and the levels they drive (Tower floors and eggs, the companion's size, medals, best run).
// Pure: no clock, no storage, no page.

import { addDays, mondayOf, dayKey } from './time.js';
import {
  FLOORS, FLAG_STEP, SOLO_STEPS, SUN_MEDALS, MONSTERS, STARTERS, HATS, CAPTAIN_HAT, LIMITS,
  appDay, cleanText, fail, done, taskName, tasksInOrder,
} from './defaults.js';

// ---------------------------------------------------------------------------------------------------------------
// Worked-out totals
// ---------------------------------------------------------------------------------------------------------------

/** The wallet: the sum of the whole ledger. */
export function balanceOf(state) {
  let sum = 0;
  for (const e of state.ledger) sum += e.amount;
  return sum;
}

/** Lifetime coins (the Tower): earn + bonus, less those reversed by the child's own undo. Corrections do not count. */
export function lifetimeOf(state) {
  let sum = 0;
  for (const e of state.ledger) {
    if (e.type === 'earn' || e.type === 'bonus' || e.type === 'undo') sum += e.amount;
  }
  return Math.max(0, sum);
}

/** Coins "on their way": pending homework ticks. They are not in the ledger until approved. */
export function pendingOf(state) {
  let sum = 0;
  for (const day of Object.keys(state.days)) {
    const ticks = state.days[day].ticks || {};
    for (const id of Object.keys(ticks)) {
      for (const t of ticks[id]) if (t.state === 'pending') sum += t.coins || 0;
    }
  }
  return sum;
}

/** How many days are sunny. */
export function sunnyTotal(state) {
  let n = 0;
  for (const day of Object.keys(state.days)) if (state.days[day].sunny) n += 1;
  return n;
}

/** Lifetime solo stars: every tick answered "by myself". */
export function soloStars(state) {
  let n = 0;
  for (const day of Object.keys(state.days)) {
    const ticks = state.days[day].ticks || {};
    for (const id of Object.keys(ticks)) {
      for (const t of ticks[id]) if (t.how === 'solo') n += 1;
    }
  }
  return n;
}

/** Is there a paid bonus with this key that has not been undone? */
export function bonusActive(state, key) {
  const undone = new Set();
  for (const e of state.ledger) if (e.type === 'undo' && e.ref) undone.add(e.ref);
  for (const e of state.ledger) {
    if (e.type === 'bonus' && e.key === key && !undone.has(e.id)) return true;
  }
  return false;
}

/** { floor: 0..11, flags } for a lifetime total. */
export function floorOf(lifetime) {
  let floor = 0;
  for (const at of FLOORS) if (lifetime >= at) floor += 1;
  const top = FLOORS[FLOORS.length - 1];
  const flags = lifetime > top ? Math.floor((lifetime - top) / FLAG_STEP) : 0;
  return { floor, flags };
}

/** Companion stage 0..5 for a number of solo stars. */
export function stageOf(stars) {
  let stage = 0;
  for (const at of SOLO_STEPS) if (stars >= at) stage += 1;
  return stage;
}

function firstDay(state) {
  const keys = Object.keys(state.days).sort();
  let first = keys.length ? keys[0] : null;
  if (state.meta && state.meta.createdAt) {
    let created = null;
    try { created = dayKey(state.meta.createdAt); } catch { created = null; }
    if (created && (!first || created < first)) first = created;
  }
  return first;
}

/**
 * The current run of sunny days, counted back from `today` (from yesterday when today is not sunny yet).
 * Sunny days count, rest days are passed over, and the first non-sunny day in each Monday-to-Sunday week is passed
 * over silently. The second one ends the run.
 */
export function currentRun(state, today) {
  const first = firstDay(state);
  if (!first) return 0;
  const isSunny = (d) => !!(state.days[d] && state.days[d].sunny);
  const isRest = (d) => !!(state.days[d] && state.days[d].restDay);
  let d = today;
  if (!isSunny(d)) d = addDays(d, -1);
  let run = 0;
  const forgiven = new Set();
  let guard = 0;
  while (d >= first && guard < 5000) {
    guard += 1;
    if (isSunny(d)) {
      run += 1;
    } else if (!isRest(d)) {
      const week = mondayOf(d);
      if (forgiven.has(week)) break;
      forgiven.add(week);
    }
    d = addDays(d, -1);
  }
  return run;
}

/** The two monsters on offer: the first two not yet owned, in MONSTERS order. */
export function eggOffer(state) {
  const owned = new Set((state.monsters.owned || []).map((m) => m.id));
  return MONSTERS.filter((m) => !owned.has(m.id)).slice(0, 2).map((m) => ({ id: m.id, name: m.name }));
}

// ---------------------------------------------------------------------------------------------------------------
// Levels: marks that never fall
// ---------------------------------------------------------------------------------------------------------------

/**
 * Brings the stored high-water marks up to date and returns an event for each new thing:
 * { type: 'floor', floor }, { type: 'floor', floor, flag: true, n }, { type: 'egg', n }, { type: 'grow', stage },
 * { type: 'medal', n }, { type: 'bestRun', n }. rules.js calls this after every change to coins, stars or suns.
 */
export function refreshLevels(state, now) {
  const events = [];
  const m = state.monsters;
  const r = state.records;
  const life = lifetimeOf(state);
  const { floor, flags } = floorOf(life);

  if (floor > (m.floorReached || 0)) {
    for (let f = (m.floorReached || 0) + 1; f <= floor; f += 1) {
      events.push({ type: 'floor', floor: f, lifetime: life });
      const room = MONSTERS.length - (m.owned || []).length - (m.eggs || 0);
      if (room > 0) {
        m.eggs = (m.eggs || 0) + 1;
        events.push({ type: 'egg', n: m.eggs, floor: f });
      }
    }
    m.floorReached = floor;
  }
  if (flags > (m.flagsReached || 0)) {
    for (let f = (m.flagsReached || 0) + 1; f <= flags; f += 1) {
      events.push({ type: 'floor', floor: FLOORS.length + f, flag: true, n: f, lifetime: life });
    }
    m.flagsReached = flags;
  }

  const stage = stageOf(soloStars(state));
  if (stage > (m.stage || 0)) {
    for (let s = (m.stage || 0) + 1; s <= stage; s += 1) events.push({ type: 'grow', stage: s });
    m.stage = stage;
  }

  const suns = sunnyTotal(state);
  if (!Array.isArray(r.medals)) r.medals = [];
  for (const at of SUN_MEDALS) {
    if (suns >= at && !r.medals.includes(at)) {
      r.medals.push(at);
      events.push({ type: 'medal', n: at });
    }
  }
  r.medals.sort((a, b) => a - b);

  const run = currentRun(state, appDay(state, now));
  if (run > (r.bestRun || 0)) {
    r.bestRun = run;
    if (run >= 2) events.push({ type: 'bestRun', n: run });
  }
  return events;
}

// ---------------------------------------------------------------------------------------------------------------
// The Tower screen
// ---------------------------------------------------------------------------------------------------------------

/** Everything the Tower screen (and the companion on Today) needs. */
export function levelView(state, now) {
  const today = appDay(state, now);
  const m = state.monsters;
  const life = lifetimeOf(state);
  const worked = floorOf(life);
  const floor = Math.max(m.floorReached || 0, worked.floor);
  const flags = Math.max(m.flagsReached || 0, worked.flags);
  const top = FLOORS[FLOORS.length - 1];

  let nextFloor;
  let from;
  if (floor < FLOORS.length) {
    nextFloor = { n: floor + 1, at: FLOORS[floor], toGo: Math.max(0, FLOORS[floor] - life), flag: false, egg: true };
    from = floor === 0 ? 0 : FLOORS[floor - 1];
  } else {
    const at = top + (flags + 1) * FLAG_STEP;
    nextFloor = { n: FLOORS.length + flags + 1, at, toGo: Math.max(0, at - life), flag: true, egg: false };
    from = top + flags * FLAG_STEP;
  }
  const span = Math.max(1, nextFloor.at - from);
  const have = Math.min(span, Math.max(0, life - from));
  const progress = { from, to: nextFloor.at, have, percent: Math.round((have / span) * 100) };

  const stars = soloStars(state);
  const stage = Math.max(m.stage || 0, stageOf(stars));
  const companionOwned = (m.owned || []).find((o) => o.id === m.companionId) || null;
  const captainToday = bonusActive(state, `captain:${today}`);
  const companion = companionOwned
    ? {
      id: companionOwned.id,
      name: companionOwned.name,
      stage,
      wearing: m.wearing || null,
      captain: captainToday,
      hat: captainToday ? CAPTAIN_HAT : (m.wearing || null),
    }
    : null;
  let nextGrow = null;
  if (stage < SOLO_STEPS.length) {
    const at = SOLO_STEPS[stage];
    const toGo = Math.max(0, at - stars);
    nextGrow = {
      stage: stage + 1, at, toGo,
      text: companion ? `${toGo} more ${toGo === 1 ? 'star' : 'stars'} and ${companion.name} grows` : `${toGo} more ${toGo === 1 ? 'star' : 'stars'} to grow`,
    };
  }

  const suns = sunnyTotal(state);
  const earned = new Set(state.records.medals || []);
  const medals = SUN_MEDALS.map((n) => ({ n, earned: earned.has(n) || suns >= n }));
  const nextMedalAt = SUN_MEDALS.find((n) => suns < n && !earned.has(n));
  const nextMedal = nextMedalAt ? { n: nextMedalAt, toGo: nextMedalAt - suns } : null;
  const run = currentRun(state, today);

  const graduated = tasksInOrder(state)
    .filter((t) => t.stage === 'graduated')
    .map((t) => ({ taskId: t.id, name: taskName(t, state.settings), icon: t.icon, graduatedOn: t.graduatedOn }));

  const ownedHats = new Set(m.hats || []);
  return {
    lifetime: life,
    floor,
    flags,
    floors: FLOORS.map((at, i) => ({ n: i + 1, at, reached: floor >= i + 1 })),
    nextFloor,
    progress,
    eggs: m.eggs || 0,
    offer: (m.eggs || 0) > 0 ? eggOffer(state) : [],
    nextOffer: eggOffer(state),
    monsters: (m.owned || []).map((o) => ({
      id: o.id, name: o.name, floor: o.floor, isCompanion: o.id === m.companionId,
      stage: o.id === m.companionId ? stage : 0,
    })),
    companion,
    soloStars: stars,
    stage,
    nextGrow,
    hats: HATS.map((h) => ({ id: h.id, name: h.name, owned: ownedHats.has(h.id), wearing: m.wearing === h.id })),
    wearing: m.wearing || null,
    medals,
    nextMedal,
    sunnyDays: suns,
    bestRun: Math.max(state.records.bestRun || 0, run),
    currentRun: run,
    showRun: run >= 2,
    graduated,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Choices he makes
// ---------------------------------------------------------------------------------------------------------------

function monsterDefault(id) {
  const m = MONSTERS.find((x) => x.id === id);
  return m ? m.name : '';
}

/** The welcome: he picks one of the three starters and names it. It becomes his companion. */
export function pickStarter(state, { monsterId, name } = {}) {
  if (!STARTERS.includes(monsterId)) return fail('no-monster', 'Pick one of the three monsters.');
  const m = state.monsters;
  if ((m.owned || []).length > 0) return fail('already-picked', 'You already have your first monster.');
  const given = cleanText(name, LIMITS.monsterName) || monsterDefault(monsterId);
  m.owned = [{ id: monsterId, name: given, floor: 0 }];
  m.companionId = monsterId;
  return done([], { monster: m.owned[0] });
}

/** Opens one waiting egg: he picks one of the two on offer (and may name it). The other comes back next time. */
export function pickEgg(state, { monsterId, name } = {}) {
  const m = state.monsters;
  if (!(m.eggs > 0)) return fail('no-egg', 'There is no egg to open yet.');
  const offer = eggOffer(state);
  if (!offer.some((o) => o.id === monsterId)) return fail('not-on-offer', 'Pick one of the two eggs.');
  const usedFloors = new Set((m.owned || []).map((o) => o.floor));
  let floor = 0;
  while (usedFloors.has(floor)) floor += 1;
  const monster = { id: monsterId, name: cleanText(name, LIMITS.monsterName) || monsterDefault(monsterId), floor };
  m.owned.push(monster);
  m.eggs -= 1;
  if (!m.companionId) m.companionId = monsterId;
  return done([], { monster });
}

/** Makes one of his monsters the companion. */
export function setCompanion(state, { monsterId } = {}) {
  const m = state.monsters;
  if (!(m.owned || []).some((o) => o.id === monsterId)) return fail('no-monster', 'That monster has not hatched yet.');
  m.companionId = monsterId;
  return done([]);
}

/** Renames a monster (up to 12 characters). */
export function renameMonster(state, { monsterId, name } = {}) {
  const monster = (state.monsters.owned || []).find((o) => o.id === monsterId);
  if (!monster) return fail('no-monster', 'That monster has not hatched yet.');
  const given = cleanText(name, LIMITS.monsterName);
  if (!given) return fail('need-name', 'Type a name first.');
  monster.name = given;
  return done([], { monster });
}

/** Puts on a hat he owns, or takes the hat off when hatId is empty. */
export function wearHat(state, { hatId } = {}) {
  const m = state.monsters;
  if (!hatId) {
    m.wearing = null;
    return done([]);
  }
  if (!(m.hats || []).includes(hatId)) return fail('no-hat', 'That hat is not yours yet.');
  m.wearing = hatId;
  return done([]);
}
