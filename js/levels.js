// Louis Task: the numbers that are worked out, never stored (balance, lifetime coins, sunny days, solo stars, runs),
// and the levels they drive (eggs for coins earned, how big the pet is, and a few marks that are kept but not shown).
// Pure: no clock, no storage, no page.

import { addDays, atTime, diffDays, mondayOf, dayKey, parts, toDate } from './time.js';
import {
  HISTORY_DAYS, FLOORS, FLAG_STEP, SOLO_STEPS, SUN_MEDALS, MONSTERS, STARTERS, HATS, OWN_PAINT, LIMITS, JOY, JOY_START, JOY_FLOOR, TRIPS, tripOf,
  appDay, oneScarf, seqOf, cleanText, fail, done, taskName, tasksInOrder,
} from './defaults.js';

// ---------------------------------------------------------------------------------------------------------------
// Worked-out totals
// ---------------------------------------------------------------------------------------------------------------

/** What the folded days carry for one of the totals (0 when nothing has been folded yet). */
function carried(state, key) {
  return (state.archive && Number(state.archive[key])) || 0;
}

/** The wallet: the sum of the whole ledger, with what the folded days carry. */
export function balanceOf(state) {
  let sum = carried(state, 'balance');
  for (const e of state.ledger) sum += e.amount;
  return sum;
}

/** The coins in his savings pot (pot.js). They are not in the wallet. */
export function potOf(state) {
  let sum = carried(state, 'pot');
  for (const e of state.ledger) if (e.pot) sum += e.pot;
  return sum;
}

/** Lifetime coins, which bring the eggs: earn + bonus, less those reversed by the child's own undo. Corrections do not count. */
export function lifetimeOf(state) {
  let sum = carried(state, 'lifetime');
  for (const e of state.ledger) {
    if (e.type === 'earn' || e.type === 'bonus' || e.type === 'undo') sum += e.amount;
  }
  return Math.max(0, sum);
}

/**
 * The coins that count towards eggs: what he has earned, and a head start he keeps from when eggs came sooner
 * (monsters.eggShift, set once by eggStart).
 */
export function eggCoins(state) {
  return lifetimeOf(state) + (Number(state.monsters && state.monsters.eggShift) || 0);
}

/**
 * Eggs came sooner once (`before`: the thresholds then). He keeps every egg he has, and is as far on the way to the next
 * one as he was, in proportion. -> the coins to count on top of what he has earned
 */
export function eggStart(before, reached, life) {
  const top = FLOORS.length;
  const f = Math.max(0, Math.min(top, Math.round(Number(reached) || 0)));
  if (f >= top) return FLOORS[top - 1] - Math.min(life, before[top - 1]);
  const [wasFrom, wasTo] = [f ? before[f - 1] : 0, before[f]];
  const [from, to] = [f ? FLOORS[f - 1] : 0, FLOORS[f]];
  const part = Math.max(0, Math.min(1, (life - wasFrom) / (wasTo - wasFrom)));
  let shift = Math.round((from + part * (to - from) - life) / 5) * 5;
  if (part < 1 && life + shift >= to) shift -= 5;              // rounding never hands out an egg
  return Math.max(0, shift);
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
  let n = carried(state, 'sunny');
  for (const day of Object.keys(state.days)) if (state.days[day].sunny) n += 1;
  return n;
}

/** Lifetime solo stars: every tick answered "by myself". */
export function soloStars(state) {
  let n = carried(state, 'solo');
  for (const day of Object.keys(state.days)) {
    const ticks = state.days[day].ticks || {};
    for (const id of Object.keys(ticks)) {
      for (const t of ticks[id]) if (t.how === 'solo') n += 1;
    }
  }
  return n;
}

/**
 * How many hearts the pet has at a moment, or null while it is still Size 1 (pet.joyFrom is set when it reaches Size 2).
 * Nothing else is kept: it is worked out from the trips in the ledger, so two devices always agree.
 */
export function heartsAt(state, when) {
  if (!state.pet || !state.pet.joyFrom) return null;
  const until = toDate(when);
  const { wake } = parts(state.settings);
  const low = state.settings.petHunger === false ? JOY_FLOOR : 0;
  const mornings = (from, to) => {
    const first = dayKey(from);
    const days = Math.min(JOY + 1, diffDays(dayKey(to), first));
    let n = 0;
    for (let i = 0; i <= days; i += 1) {
      const t = atTime(addDays(first, i), wake).getTime();
      if (t > from.getTime() && t <= to.getTime()) n += 1;
    }
    return n;
  };
  let at = new Date(state.pet.joyFrom);
  let n = JOY_START;
  const a = state.archive;
  if (a && a.joy !== undefined && atTime(a.before, 0) > at) {
    at = atTime(a.before, 0);
    n = a.joy;
  }
  const fall = (to) => { n = Math.max(Math.min(n, low), n - mornings(at, to)); };
  const trips = state.ledger.filter((e) => tripOf(e) && new Date(e.at) > at && new Date(e.at) <= until).sort((x, y) => new Date(x.at) - new Date(y.at));
  for (const e of trips) {
    const then = new Date(e.at);
    fall(then);
    n = Math.min(JOY, n + TRIPS.find((x) => x.id === tripOf(e)).joy);
    at = then;
  }
  fall(until);
  return n;
}

/** What makes his pet grow: the stars he earned by himself and the bites he fed it. */
export function growthOf(state) {
  return soloStars(state) + ((state.pet && Number(state.pet.bites)) || 0);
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
  if (state.archive) return state.archive.before;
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
  const isSunny = !!(state.days[today] && state.days[today].sunny);
  return runBackFrom(state, isSunny ? today : addDays(today, -1));
}

/** The run that ends on `from`. When it reaches back to the folded days it goes on with the run they carry. */
function runBackFrom(state, from) {
  const first = firstDay(state);
  if (!first) return 0;
  const isSunny = (d) => !!(state.days[d] && state.days[d].sunny);
  const isRest = (d) => !!(state.days[d] && state.days[d].restDay);
  let d = from;
  let run = 0;
  const forgiven = new Set();
  let guard = 0;
  while (d >= first && guard < 5000) {
    guard += 1;
    if (isSunny(d)) {
      run += 1;
    } else if (!isRest(d)) {
      const week = mondayOf(d);
      if (forgiven.has(week)) return run;
      forgiven.add(week);
    }
    d = addDays(d, -1);
  }
  return run + carried(state, 'run');
}

// ---------------------------------------------------------------------------------------------------------------
// Folding old days away
// ---------------------------------------------------------------------------------------------------------------

/** Does a day record hold anything? Opening a card can leave an empty one behind. */
export function isRecorded(d) {
  return !!d && (Object.keys(d.ticks || {}).length > 0 || Object.keys(d.skips || {}).length > 0 || !!d.sunny || !!d.restDay);
}

function hasPending(d) {
  return Object.values(d.ticks || {}).some((list) => list.some((t) => t.state === 'pending'));
}

function madeOn(entry) {
  try { return dayKey(entry.at); } catch { return entry.day; }
}

/**
 * Keeps the saved data from growing for ever. The most recent HISTORY_DAYS days with anything on them stay as they are;
 * whole weeks before that are folded into state.archive, which carries their totals, and are then removed.
 * No total changes: not the wallet, lifetime coins, sunny days, stars or runs. Days are counted, not dates, so a long
 * break or a wrong clock never folds recent days away. Homework still waiting for a grown-up, and coins he has not
 * been shown yet, are kept until they are dealt with.
 * state.archive: { before: the first day still kept day by day, days, balance, lifetime, sunny, solo, run, pot (once he has used it),
 *                  joy (the pet's hearts as that day began), ticks (year -> task -> how often it was ticked) }
 * -> true when something was folded.
 */
export function foldHistory(state) {
  const keys = new Set(Object.keys(state.days));
  for (const e of state.ledger) keys.add(e.day);
  if (keys.size <= HISTORY_DAYS) return false;
  // A Monday, so that a week is never cut in two (runs forgive one day in each week).
  let before = mondayOf([...keys].sort()[keys.size - HISTORY_DAYS]);
  const old = state.archive;
  if (old && old.before > before) before = old.before;

  const oldDays = Object.keys(state.days).filter((day) => day < before && !hasPending(state.days[day]));
  const shown = Number(state.meta.deliveredSeq) || 0;
  const goes = (e) => e.day < before && madeOn(e) < before && !(e.away && !e.hidden && seqOf(e.id) > shown);
  const oldEntries = state.ledger.filter(goes);
  if (!oldDays.length && !oldEntries.length) return false;

  const a = old ? { ...old } : { before, days: 0, balance: 0, lifetime: 0, sunny: 0, solo: 0, run: 0 };
  if (!old || before > old.before) a.run = runBackFrom(state, addDays(before, -1));
  a.before = before;
  const start = atTime(before, 0);
  if (state.pet.joyFrom && new Date(state.pet.joyFrom) < start) a.joy = heartsAt(state, start);
  for (const day of oldDays) {
    const d = state.days[day];
    if (isRecorded(d)) a.days += 1;
    if (d.sunny) a.sunny += 1;
    for (const list of Object.values(d.ticks || {})) for (const t of list) if (t.how === 'solo') a.solo += 1;
    // How often each task was ticked, year by year: his goals count these (goals.js).
    for (const [id, list] of Object.entries(d.ticks || {})) {
      if (!list.length) continue;
      const year = day.slice(0, 4);
      a.ticks = { ...a.ticks, [year]: { ...(a.ticks && a.ticks[year]), [id]: ((a.ticks && a.ticks[year] && a.ticks[year][id]) || 0) + list.length } };
    }
    delete state.days[day];
  }
  for (const e of oldEntries) {
    a.balance += e.amount;
    if (e.pot) a.pot = (a.pot || 0) + e.pot;
    if (e.type === 'earn' || e.type === 'bonus' || e.type === 'undo') a.lifetime += e.amount;
  }
  if (oldEntries.length) {
    const gone = new Set(oldEntries);
    state.ledger = state.ledger.filter((e) => !gone.has(e));
  }
  state.archive = a;
  return true;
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
  const { floor, flags } = floorOf(eggCoins(state));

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

  const stage = stageOf(growthOf(state));
  if (stage > (m.stage || 0)) {
    for (let s = (m.stage || 0) + 1; s <= stage; s += 1) events.push({ type: 'grow', stage: s });
    m.stage = stage;
  }
  if ((m.stage || 0) >= 1 && state.pet && !state.pet.joyFrom) state.pet.joyFrom = toDate(now).toISOString();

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
// Everything about his pet, his monsters and the eggs
// ---------------------------------------------------------------------------------------------------------------

/** Everything My Pet (and the companion on Today) needs. */
export function levelView(state, now) {
  const today = appDay(state, now);
  const m = state.monsters;
  const life = lifetimeOf(state);
  const egg = eggCoins(state);
  const worked = floorOf(egg);
  const floor = Math.max(m.floorReached || 0, worked.floor);
  const flags = Math.max(m.flagsReached || 0, worked.flags);
  const top = FLOORS[FLOORS.length - 1];

  let nextFloor;
  let from;
  if (floor < FLOORS.length) {
    nextFloor = { n: floor + 1, at: FLOORS[floor], toGo: Math.max(0, FLOORS[floor] - egg), flag: false, egg: true };
    from = floor === 0 ? 0 : FLOORS[floor - 1];
  } else {
    const at = top + (flags + 1) * FLAG_STEP;
    nextFloor = { n: FLOORS.length + flags + 1, at, toGo: Math.max(0, at - egg), flag: true, egg: false };
    from = top + flags * FLAG_STEP;
  }
  const span = Math.max(1, nextFloor.at - from);
  const have = Math.min(span, Math.max(0, egg - from));
  const progress = { from, to: nextFloor.at, have, percent: Math.round((have / span) * 100) };

  const stars = soloStars(state);
  const growth = growthOf(state);
  const stage = Math.max(m.stage || 0, stageOf(growth));
  const companionOwned = (m.owned || []).find((o) => o.id === m.companionId) || null;
  const companion = companionOwned
    ? {
      id: companionOwned.id,
      name: companionOwned.name,
      stage,
      paint: companionOwned.paint || OWN_PAINT,
      extra: (state.pet && state.pet.extra) || null,
      wear: (state.pet && state.pet.wear) || [],
      wearing: m.wearing || null,
      hat: m.wearing || null,
    }
    : null;
  let nextGrow = null;
  if (stage < SOLO_STEPS.length) {
    const at = SOLO_STEPS[stage];
    const from = stage > 0 ? SOLO_STEPS[stage - 1] : 0;
    const toGo = Math.max(0, at - growth);
    nextGrow = {
      stage: stage + 1, at, toGo, have: Math.min(at - from, Math.max(0, growth - from)), span: at - from,
      text: companion ? `${toGo} more and ${companion.name} grows` : `${toGo} more to grow`,
    };
  }

  // Coins earned (never coins spent) bring the next egg, while there are monsters left to hatch.
  const room = MONSTERS.length - (m.owned || []).length - (m.eggs || 0);
  const nextEgg = nextFloor.flag || room <= 0 ? null : { toGo: nextFloor.toGo, have: progress.have, span };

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
    nextEgg,
    monsters: (m.owned || []).map((o) => ({
      id: o.id, name: o.name, floor: o.floor, isCompanion: o.id === m.companionId,
      stage: o.id === m.companionId ? stage : 0, paint: o.paint || OWN_PAINT,
    })),
    companion,
    soloStars: stars,
    growth,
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
  m.owned = [{ id: monsterId, name: given, floor: 0, paint: OWN_PAINT }];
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
  const monster = { id: monsterId, name: cleanText(name, LIMITS.monsterName) || monsterDefault(monsterId), floor, paint: OWN_PAINT };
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
  if (hatId === 'scarf') oneScarf(state, 'hat');
  return done([]);
}
