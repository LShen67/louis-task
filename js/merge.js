// Louis Task: two devices, one child. Puts together what was done here and what was done on another device.
// Both started from the same shared copy (the base), so what each one changed is known: new things from both are kept,
// and a thing changed on one side only takes that change. What was done twice counts once: one tick for a task and day,
// one payment for a tick, one bonus of each kind, one hat. Coins cannot be spent twice: the later swap made here is
// taken back. Pure: no clock, no storage, no page.

import { dayKey, toDate } from './time.js';
import { oneEach, tripOf, turnCoins, REWARD_SET, SCHEMA, shelfRoom, SUN_CHEST_EVERY, TUMMY, FOODS, FIRST_ROOM, OWN_PAINT, seqOf, addEntry } from './defaults.js';
import { balanceOf, potOf, sunnyTotal } from './levels.js';
import { MAX_GOALS, moreKinds } from './goals.js';
import { sanitize, settleDays, today } from './rules.js';

/**
 * What a device can read. Raise the last number whenever the saved document gains something an older version of the app
 * would drop or undo: a device that finds a higher number waits for its own update before it syncs again.
 */
export const FORMAT = [SCHEMA, REWARD_SET, 12];
export const isNewer = (format) => !Array.isArray(format) || FORMAT.some((n, i) => (Number(format[i]) || 0) > n);

// These belong to one device and never leave it: the PIN, a running timer, what has been shown here, its clock and sound.
const LOCAL_META = ['tag', 'synced', 'rev', 'lastSeenDay', 'clockOdd', 'deliveredSeq', 'late', 'awayEvents', 'lastExportAt', 'potTip', 'weekCheer'];
const LOCAL_SETTINGS = ['sound', 'reduceMotion'];

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** The same text for the same data, whatever order its parts were written in. */
export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
/** The text of a whole shared document, worked out once for each (they are never changed in place). */
const texts = new WeakMap();
export function textOf(doc) {
  if (!texts.has(doc)) texts.set(doc, stable(doc));
  return texts.get(doc);
}
const same = (a, b) => a === b || (a !== undefined && b !== undefined && stable(a) === stable(b));

/** The part of the state that all his devices share. */
export function sharedOf(state) {
  const doc = clone(state);
  delete doc.pin;
  delete doc.timer;
  for (const k of LOCAL_META) delete doc.meta[k];
  for (const k of LOCAL_SETTINGS) delete doc.settings[k];
  return doc;
}

/** A whole state again: the shared part, with this device's own things from `local`. */
function withLocal(doc, local) {
  const s = clone(doc);
  s.pin = clone(local.pin) || null;
  s.timer = clone(local.timer) || null;
  for (const k of LOCAL_META) if (local.meta[k] !== undefined) s.meta[k] = clone(local.meta[k]);
  for (const k of LOCAL_SETTINGS) s.settings[k] = local.settings[k];
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Small pieces. b: the base, m: mine (here), t: theirs (the shared copy). Without a base, theirs decides.
// ---------------------------------------------------------------------------------------------------------------

function pick(b, m, t) {
  if (same(m, t)) return t;
  if (b === undefined) return t !== undefined ? t : m;
  return same(m, b) ? t : m;                // changed on both: the device that syncs last decides
}

function fields(b, m, t) {
  const out = {};
  for (const k of new Set([...Object.keys(t || {}), ...Object.keys(m || {})])) {
    const v = pick(b ? b[k] : undefined, m ? m[k] : undefined, t ? t[k] : undefined);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** The same for objects in objects, `levels` deep: each of the smallest parts is decided by itself. */
function deep(b, m, t, levels) {
  if (!levels) return fields(b, m, t);
  const out = {};
  for (const k of new Set([...Object.keys(t || {}), ...Object.keys(m || {})])) out[k] = deep((b || {})[k], (m || {})[k], (t || {})[k], levels - 1);
  return out;
}

/** Fields that only make sense together: they are taken from one side. */
function together(out, b, m, t, keys) {
  const part = (o) => (o ? keys.map((k) => (o[k] === undefined ? null : o[k])) : undefined);
  const from = same(pick(part(b), part(m), part(t)), part(m)) ? m : t;
  for (const k of keys) if (from[k] !== undefined) out[k] = from[k];
  return out;
}

const byId = (list) => new Map((list || []).map((x) => [x.id, x]));

/** Things with an id: theirs in their order, then what is new here. */
function list(b, m, t, join) {
  const bs = byId(b);
  const ms = byId(m);
  const ts = byId(t);
  const out = [];
  for (const x of t || []) {
    const old = bs.get(x.id);
    const mine = ms.get(x.id);
    if (mine) out.push(join(old, mine, x));
    else if (!old || !same(x, old)) out.push(x);        // new there, or removed here but changed there
  }
  for (const x of m || []) {
    if (ts.has(x.id)) continue;
    const old = bs.get(x.id);
    if (!old || !same(x, old)) out.push(x);
  }
  return out;
}

/** A set of words: what either side added is in, what either side removed is out. */
function words(b, m, t) {
  const was = new Set(b || []);
  const mine = new Set(m || []);
  const out = (t || []).filter((x) => mine.has(x) || !was.has(x));
  for (const x of m || []) if (!was.has(x) && !out.includes(x)) out.push(x);
  return out;
}

const oneSide = (b, m, t) => (b && same(m, b) ? t : b && same(t, b) ? m : t);

// ---------------------------------------------------------------------------------------------------------------
// The parts of the document
// ---------------------------------------------------------------------------------------------------------------

function joinTick(b, m, t) {
  const out = fields(b, m, t);
  if (m.state !== t.state) {                // checked on one device only
    const done = m.state === 'done' ? m : t;
    out.state = 'done';
    out.coins = done.coins;
    out.ledgerId = done.ledgerId;
  } else {
    out.coins = t.coins;
    out.ledgerId = t.ledgerId;
  }
  return out;
}

/**
 * Eye breaks can be had several times a day, but one break ticked on two devices is one break, and no more are paid
 * than the most for a day. What is new here gives way to what the shared copy has.
 */
function joinBreaks(ticks, before, there, focus, swapped) {
  const at = (x) => new Date(x.at).getTime();
  const paid = ticks.filter((x) => x.paid && (there.has(x.id) || before.has(x.id)));
  return ticks.filter((x) => {
    if (!x.paid || there.has(x.id) || before.has(x.id)) return true;
    const twin = paid.find((y) => Math.abs(at(x) - at(y)) < focus.minutes * 60000 && there.has(y.id) && !before.has(y.id))
      || (paid.length >= focus.paidPerDay ? paid[paid.length - 1] : null);
    if (twin) swapped.set(x.id, twin.id);
    else paid.push(x);
    return !twin;
  });
}

/** One day. `swapped` collects ticks from here that gave way to the same tick made elsewhere: id -> the id that stays. */
function joinDay(b, m, t, focusIds, swapped, focus, refused, known) {
  const old = b || {};
  const out = { ...fields(b, m, t), ticks: {}, skips: fields(old.skips, m.skips, t.skips), steps: {} };
  if (!b && known) out.restDay = !!(m.restDay || t.restDay);          // a day that is new on both
  for (const id of new Set([...Object.keys(m.skips || {}), ...Object.keys(t.skips || {})])) {
    const gone = old.skips && old.skips[id] && (!(m.skips || {})[id] || !(t.skips || {})[id]);
    if (gone) delete out.skips[id];
  }
  for (const id of new Set([...Object.keys(m.steps || {}), ...Object.keys(t.steps || {})])) {
    const was = (old.steps || {})[id];
    const here = (m.steps || {})[id];
    const there = (t.steps || {})[id];
    out.steps[id] = here !== undefined && there !== undefined && was !== here && was !== there ? Math.max(here, there) : pick(was, here, there);
  }
  for (const id of new Set([...Object.keys(t.ticks || {}), ...Object.keys(m.ticks || {})])) {
    // One that got "not yet" must not stand in for the same task ticked again after it.
    let ticks = list((old.ticks || {})[id], (m.ticks || {})[id], (t.ticks || {})[id], joinTick).filter((x) => !refused.has(x.id));
    if (ticks.length > 1 && !focusIds.has(id)) {
      const there = byId((t.ticks || {})[id]);
      const stays = ticks.find((x) => there.has(x.id)) || ticks[0];
      for (const x of ticks) if (x !== stays) swapped.set(x.id, stays.id);
      ticks = [stays];
    } else if (focusIds.has(id)) ticks = joinBreaks(ticks, byId((old.ticks || {})[id]), byId((t.ticks || {})[id]), focus, swapped);
    if (ticks.length) {
      out.ticks[id] = ticks;
      delete out.skips[id];
    }
  }
  return out;
}

function joinDays(b, m, t, focusIds, swapped, gone, focus, refused) {
  const out = {};
  for (const day of [...new Set([...Object.keys(t), ...Object.keys(m)])].sort()) {
    if (m[day] && t[day]) out[day] = joinDay(b && b[day], m[day], t[day], focusIds, swapped, focus, refused, !!b);
    else if (t[day]) out[day] = t[day];
    else if (!(b && b[day]) && !gone(day)) out[day] = m[day];     // otherwise it has been folded into the totals
  }
  return out;
}

const time = (e) => new Date(e.at).getTime() || 0;

/** The coin history: what both knew, then everything new from both in the order it happened. */
function joinLedger(b, m, t, gone, mineNew) {
  const bs = byId(b);
  const ts = byId(t);
  const ms = byId(m);
  const old = [];
  const fresh = [];
  for (const e of t) {
    const mine = ms.get(e.id);
    if (!mine && bs.has(e.id) && e.type === 'pot' && e.sub === 'grow') continue;       // the clock was wrong: a grown-up put it right here
    let one = mine && mine.hidden && !e.hidden ? { ...e, hidden: true } : e;
    if (mine && e.type === 'pot' && e.key && mine.pot > e.pot) one = { ...one, pot: mine.pot };     // a week that turned out to grow more
    if (bs.has(e.id)) old.push(one);
    else fresh.push(one);
  }
  for (const e of m) {
    if (ts.has(e.id) || bs.has(e.id) || gone(e.day, e)) continue;
    fresh.push(e);
    mineNew.add(e.id);
  }
  return old.concat(fresh.map((e, i) => [e, i]).sort((x, y) => time(x[0]) - time(y[0]) || x[1] - y[1]).map((x) => x[0]));
}

function joinMonsters(b, m, t) {
  const old = b || { owned: [], hats: [], eggs: 0, floorReached: 0, flagsReached: 0, stage: 0 };
  const out = { ...fields(b, m, t) };
  // Two first monsters picked on two devices: the one that was shared first is his.
  const mine = !old.owned.length && m.owned.length && t.owned.length ? m.owned.slice(1).filter((x) => x.id !== t.owned[0].id) : m.owned;
  out.owned = list(b ? b.owned : undefined, mine, t.owned, fields);
  if (!out.owned.some((x) => x.id === out.companionId)) out.companionId = t.companionId || m.companionId;
  const given = (x) => (x.eggs || 0) + Math.max(1, x.owned.length);     // every egg he ever got, hatched or not, and his first monster
  out.eggs = Math.max(0, Math.max(given(m), given(t)) - Math.max(1, out.owned.length));
  for (const k of ['floorReached', 'flagsReached', 'stage']) out[k] = Math.max(m[k] || 0, t[k] || 0);
  const shift = Math.max(m.eggShift || 0, t.eggShift || 0);          // the head start he keeps from when eggs came sooner
  if (shift) out.eggShift = shift;
  else delete out.eggShift;
  out.hats = words(old.hats, m.hats, t.hats);
  if (out.wearing && !out.hats.includes(out.wearing)) out.wearing = null;
  return out;
}

/**
 * His goals: each goal and each step on its own, so a step ticked on one device and a name changed on the other both stay.
 * The Lichess totals only grow.
 */
function joinGoals(b, m, t) {
  const old = b || {};
  const [mine, theirs] = [m || {}, t || {}];
  const steps = (x, y, z) => list(x ? x.steps : undefined, y.steps, z.steps, fields)
    .sort((p, q) => (p.order - q.order) || (p.id < q.id ? -1 : 1)).map((s, i) => ({ ...s, order: i + 1 }));
  // A goal that counts by itself: what he has been told about is never told again.
  const count = (x, y, z) => Object.fromEntries(Object.keys(z.count).map((k) => {
    const [b2, m2, t2] = [x && x.count && x.count[k], y.count[k] || z.count[k], z.count[k]];
    const to = pick(b2 ? b2.to : undefined, m2.to, t2.to);
    // What was added by hand on each device since they last agreed is added up, like coins.
    const [mine2, theirs2] = [m2.by || 0, t2.by || 0];
    const by = b2 ? (b2.by || 0) + (mine2 - (b2.by || 0)) + (theirs2 - (b2.by || 0)) : (theirs2 || mine2);
    // And what was added by hand in this week: of two weeks the later one, and in one week it is added up too.
    const of = [m2.week, t2.week].filter(Boolean).map((w) => w.of).sort().pop();
    const inWeek = (w) => (w && w.of === of ? w.n : 0);
    const [wb, wm, wt] = [inWeek(b2 && b2.week), inWeek(m2.week), inWeek(t2.week)];
    const n = b2 ? wb + (wm - wb) + (wt - wb) : Math.max(wm, wt);
    return [k, { to, told: Math.min(to, Math.max(m2.told || 0, t2.told || 0)), by, ...(of && n > 0 ? { week: { of, n } } : {}) }];
  }));
  const out = {
    ...fields(old, mine, theirs),
    // The puzzles he typed himself: day by day, so that what was typed on two devices for different days all stays.
    ...((mine.typed || theirs.typed) ? { typed: fields(old.typed, mine.typed, theirs.typed) } : {}),
    // The games a grown-up took out: name by name, day by day, and for each kind of game how many.
    ...((mine.removed || theirs.removed) ? { removed: deep(old.removed, mine.removed, theirs.removed, 2) } : {}),
    list: list(old.list, mine.list, theirs.list, (x, y, z) => ({ ...fields(x, y, z), steps: steps(x, y, z), ...(y.count && z.count ? { count: count(x, y, z) } : {}) })).slice(0, MAX_GOALS),
  };
  // What Lichess said about a day only grows, so the larger number of each day is the right one.
  const [a, c] = [mine.lichess, theirs.lichess];
  if (a && c && a.for === c.for) {
    const days = { ...c.days };
    for (const [day, n] of Object.entries(a.days)) days[day] = { g: Math.max(n.g, (days[day] || {}).g || 0), p: Math.max(n.p, (days[day] || {}).p || 0) };
    out.lichess = { for: a.for, days, on: a.on > c.on ? a.on : c.on };
  }
  // Each Lichess name keeps its own days: of both devices the larger number of every day, whatever the names in Settings.
  if (out.lichess && ((a && a.by) || (c && c.by))) {
    const by = {};
    for (const side of [c, a]) {
      for (const [name, days] of Object.entries((side && side.by) || {})) {
        by[name] = by[name] || {};
        for (const [day, n] of Object.entries(days)) {
          const had = by[name][day] || {};
          const k = moreKinds(had.k, n.k);
          by[name][day] = { g: Math.max(n.g, had.g || 0), p: Math.max(n.p, had.p || 0), ...(k ? { k } : {}) };
        }
      }
    }
    out.lichess = { ...out.lichess, by };
  }
  return out;
}

/** How often he opened the app: what each device counted since they last agreed is added up. */
function joinOpens(b, m, t) {
  const out = {};
  for (const day of new Set([...Object.keys(m || {}), ...Object.keys(t || {})])) {
    const here = (m || {})[day] || 0;
    const there = (t || {})[day] || 0;
    const was = (b || {})[day] || 0;
    const n = b ? here + there - was : Math.max(here, there);
    if (n > 0) out[day] = n;
  }
  return out;
}

const bitesOf = (entries) => entries.reduce((n, e) => n + ((FOODS.find((f) => f.id === e.foodId) || {}).bites || 0), 0);

/**
 * `mine`, `theirs`: the coin entries only one side has. Bites and lessons are counted from them, not from the totals: when the
 * answer to a save never came, the shared copy holds what was done here already.
 */
function joinPet(b, m, t, mine, theirs) {
  const out = fields(b, m, t);
  out.bites = t.bites + bitesOf(mine);
  out.lessons = (t.lessons || 0) + mine.filter((e) => tripOf(e) === 'school').length;        // two visits on two devices are two lessons
  const eaten = (x) => same([x.food, x.at], b ? [b.food, b.at] : null);
  if (eaten(m)) [out.food, out.at] = [t.food, t.at];
  else if (eaten(t)) [out.food, out.at] = [m.food, m.at];
  else {
    const last = time(m) > time(t) ? m : t;
    const other = last === m ? t : m;
    out.at = last.at;
    out.food = same([m.food, m.at], [t.food, t.at]) || !b ? last.food : Math.min(TUMMY, last.food + bitesOf(other === m ? mine : theirs));
  }
  out.items = words(b && b.items, m.items, t.items);
  out.out = words(b && b.out, m.out, t.out).filter((x) => out.items.includes(x));
  out.wear = oneEach(words(b && b.wear, m.wear, t.wear).filter((x) => out.items.includes(x)));
  if (out.extra && !out.items.includes(out.extra)) out.extra = null;
  if (out.room !== FIRST_ROOM && !out.items.includes(out.room)) out.room = FIRST_ROOM;
  out.freePaint = m.freePaint && t.freePaint;
  out.tricks = Math.max(m.tricks || 0, t.tricks || 0);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Counting once
// ---------------------------------------------------------------------------------------------------------------

/**
 * The ticks a grown-up said "not yet" to, and no grown-up approved on another device. Coins that both sides have already are
 * his: an older version let them land, and he may have spent them.
 */
function refusedIn(mine, theirs) {
  const ledger = [...mine, ...theirs];
  const here = byId(mine);
  const there = byId(theirs);
  const refused = new Set(ledger.filter((e) => e.type === 'note' && e.sub === 'notYet').map((e) => e.tickId));
  for (const e of ledger) if (e.type === 'earn' && (e.sub === 'approved' || (here.has(e.id) && there.has(e.id)))) refused.delete(e.tickId);
  return refused;
}

/** Drops entries made here that say again what the shared copy already says. `drop(entry)` removes one. */
function countOnce(s, mineNew, swapped, refused) {
  const dropped = new Set();
  const drop = (e) => { dropped.add(e.id); };
  const live = () => s.ledger.filter((e) => !dropped.has(e.id));

  for (const e of s.ledger) {
    if (!swapped.has(e.tickId) || !mineNew.has(e.id)) continue;
    if (e.type !== 'bonus') drop(e);
  }
  // "Not yet" on one device, and in the morning the other one, which had not heard, let the coins land by itself: it is not yet.
  for (const e of s.ledger) if ((e.type === 'earn' && refused.has(e.tickId)) || (e.ref && dropped.has(e.ref))) drop(e);
  // In each group one entry stays: theirs if there is one, otherwise the first.
  const oneOf = (group, only) => {
    const seen = new Map();
    for (const e of live()) {
      const key = group(e);
      if (!key) continue;
      const kept = seen.get(key);
      if (!kept) seen.set(key, e);
      else if (mineNew.has(e.id)) drop(e);
      else if (mineNew.has(kept.id)) {
        drop(kept);
        seen.set(key, e);
      }
    }
    if (only) only(seen);
  };
  oneOf((e) => (e.type === 'earn' && e.tickId ? e.tickId : null), (seen) => {
    for (const d of Object.values(s.days)) {
      for (const ticks of Object.values(d.ticks)) {
        for (const tick of ticks) {
          const paid = seen.get(tick.id);
          if (paid) {                       // paid somewhere, so it is not waiting any more
            tick.state = 'done';
            tick.ledgerId = paid.id;
            tick.coins = paid.amount;
          }
        }
      }
    }
  });
  const follow = () => {                    // what answered a dropped entry goes with it
    for (const e of live()) if (e.ref && dropped.has(e.ref) && mineNew.has(e.id)) drop(e);
  };
  follow();
  oneOf((e) => ((e.type === 'undo' || e.type === 'correction') && e.ref ? e.ref : null));
  oneOf((e) => (e.type === 'refund' && (e.ref || e.ticketId)) || null);
  const undone = new Set(live().filter((e) => e.type === 'undo').map((e) => e.ref));
  oneOf((e) => (e.type === 'bonus' && e.key && !undone.has(e.id) ? e.key : null));
  oneOf((e) => (e.type === 'pot' && e.key ? e.key : null));           // a week grows once
  const back = new Set(live().filter((e) => e.type === 'refund' && e.ref).map((e) => e.ref));
  oneOf((e) => (e.type === 'spend' && (e.hatId || e.itemId) && !back.has(e.id) ? e.hatId || e.itemId : null));
  const tickets = byId(s.shop.tickets);
  for (const e of live()) {
    const ticket = e.type === 'refund' && e.ticketId ? tickets.get(e.ticketId) : null;
    if (ticket && ticket.state !== 'returned' && mineNew.has(e.id)) drop(e);
  }
  follow();
  s.ledger = live();
  for (const e of s.ledger) if (swapped.has(e.cause)) e.cause = swapped.get(e.cause);

  // A tick whose coins were taken back is off the list, whichever device took them back.
  const reversed = new Set(s.ledger.filter((e) => (e.type === 'undo' || e.type === 'correction') && e.ref).map((e) => e.ref));
  for (const d of Object.values(s.days)) {
    for (const id of Object.keys(d.ticks)) {
      d.ticks[id] = d.ticks[id].filter((tick) => !refused.has(tick.id) && !(tick.ledgerId && reversed.has(tick.ledgerId)));
      if (!d.ticks[id].length) delete d.ticks[id];
    }
  }
}

/** Undoes a swap made here, as if it had not happened. False when it cannot be (the ticket has been used). */
function takeBack(s, entry) {
  const pet = s.pet;
  if (entry.ticketId) {
    const ticket = s.shop.tickets.find((x) => x.id === entry.ticketId);
    if (ticket && ticket.state !== 'waiting') return false;
    s.shop.tickets = s.shop.tickets.filter((x) => x !== ticket);
  } else if (entry.hatId) {
    s.monsters.hats = s.monsters.hats.filter((x) => x !== entry.hatId);
    if (s.monsters.wearing === entry.hatId) s.monsters.wearing = null;
  } else if (entry.itemId) {
    pet.items = pet.items.filter((x) => x !== entry.itemId);
    pet.out = pet.out.filter((x) => x !== entry.itemId);
    pet.wear = (pet.wear || []).filter((x) => x !== entry.itemId);
    if (pet.extra === entry.itemId) pet.extra = null;
    if (pet.room === entry.itemId) pet.room = FIRST_ROOM;
    for (const o of s.monsters.owned) if (o.paint === entry.itemId) o.paint = OWN_PAINT;
  } else if (tripOf(entry)) {
    if (pet.trip && pet.trip.at === entry.at) pet.trip = null;
    if (tripOf(entry) === 'school') pet.lessons = Math.max(0, (pet.lessons || 0) - 1);
  } else if (entry.foodId) {
    const food = FOODS.find((f) => f.id === entry.foodId);
    const bites = food ? food.bites : 0;
    pet.food = Math.max(0, pet.food - bites);
    pet.bites = Math.max(0, pet.bites - bites);
  }
  s.ledger = s.ledger.filter((e) => e !== entry);
  return true;
}

/** The wallet and the daily limits hold for all his devices together. */
/** Moves out of the savings pot (1) or into it (-1), newest first, become smaller by as much as `short` says. */
function lessMoved(s, sign, short, which) {
  for (const e of s.ledger.filter((x) => x.type === 'pot' && x.amount * sign > 0 && which(x)).reverse()) {
    const by = Math.min(short(), Math.abs(e.amount));
    if (by <= 0) return;
    e.amount -= sign * by;
    e.pot = -e.amount;
  }
}

function spendOnce(s, mineNew) {
  lessMoved(s, 1, () => -potOf(s), (e) => mineNew.has(e.id));             // the same coins taken out on two devices
  const back = new Set(s.ledger.filter((e) => e.type === 'refund').map((e) => e.ref || e.ticketId));
  const swaps = s.ledger.filter((e) => e.type === 'spend' && e.sub !== 'open' && mineNew.has(e.id) && !back.has(e.id) && !back.has(e.ticketId)).reverse();
  for (const reward of s.shop.rewards) {
    if (!reward.perDay) continue;
    const count = {};
    for (const x of s.shop.tickets) {
      if (x.rewardId !== reward.id || x.state === 'returned') continue;
      const day = dayKey(x.boughtAt);
      count[day] = (count[day] || 0) + 1;
    }
    for (const e of [...swaps]) {
      const day = e.rewardId === reward.id ? dayKey(e.at) : null;
      if (day && count[day] > reward.perDay && takeBack(s, e)) {
        count[day] -= 1;
        swaps.splice(swaps.indexOf(e), 1);
      }
    }
  }
  // Coins for opening the app go back first, from either device: they never cost him a thing he has bought.
  for (const e of s.ledger.filter((x) => x.type === 'spend' && x.sub === 'open' && !back.has(x.id)).reverse()) {
    if (balanceOf(s) >= 0) break;
    s.ledger = s.ledger.filter((x) => x !== e);
  }
  // Put aside on one and spent on the other: he keeps what he bought, and less went into the pot.
  lessMoved(s, -1, () => Math.min(-balanceOf(s), potOf(s)), () => true);
  s.ledger = s.ledger.filter((e) => e.type !== 'pot' || e.pot);
  for (const e of swaps) {
    if (balanceOf(s) >= 0) break;
    takeBack(s, e);
  }
  // A correction never takes more than the wallet holds.
  for (const e of s.ledger) {
    const short = -balanceOf(s);
    if (short <= 0) break;
    if (e.type === 'correction' && e.amount < 0 && mineNew.has(e.id)) e.amount = e.amount + short >= 0 ? 0 : e.amount + short;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The whole document
// ---------------------------------------------------------------------------------------------------------------

/**
 * Two shared documents and the one both came from (null when that is not known) -> one, and the days both worked on.
 * `day` is today, on the device that puts them together.
 */
function mergeShared(b, m, t, day) {
  const base = b || {};
  const old = base.shop || {};
  const swapped = new Map();
  const mineNew = new Set();
  const before = t.archive ? t.archive.before : null;
  const gone = (day, e) => !!before && day < before && (!e || dayKey(e.at) < before);
  const s = { ...fields(b, m, t) };
  s.meta = {
    ...fields(base.meta, m.meta, t.meta), createdAt: t.meta.createdAt, setupOn: t.meta.setupOn || m.meta.setupOn,
    setupDone: m.meta.setupDone || t.meta.setupDone, welcomeDone: m.meta.welcomeDone || t.meta.welcomeDone,
    seq: Math.max(m.meta.seq, t.meta.seq),
  };
  s.settings = fields(base.settings, m.settings, t.settings);
  // Coins that changed because their day had come are nobody's doing. With all three brought to today, only what a grown-up
  // changed is a change; otherwise this device's own tidying would undo what was set on the other one.
  const turned = (tasks) => tasks && tasks.map((x) => {
    const y = { ...x };
    while (turnCoins(y, day));
    return y;
  });
  s.tasks = list(turned(base.tasks), turned(m.tasks), turned(t.tasks), (x, y, z) => together(fields(x, y, z), x, y, z, ['coins', 'coinsNext', 'coinsNextFrom', 'coinsPrev', 'coinsPrevUntil']))
    .sort((x, y) => x.order - y.order).map((x, i) => ({ ...x, order: i + 1 }));
  const focusIds = new Set(s.tasks.filter((x) => x.kind === 'focus').map((x) => x.id));
  const refused = refusedIn(m.ledger, t.ledger);
  s.days = joinDays(base.days, m.days, t.days, focusIds, swapped, gone, { minutes: 20, paidPerDay: 5, ...s.settings.focus }, refused);
  s.ledger = joinLedger(base.ledger, m.ledger, t.ledger, gone, mineNew);
  s.archive = t.archive;                    // only a device that is sharing folds old days away, just before it shares
  s.shop = {
    ...fields(old, m.shop, t.shop), set: Math.max(m.shop.set || 0, t.shop.set || 0),
    rewards: list(old.rewards, m.shop.rewards, t.shop.rewards, fields),
    tickets: list(old.tickets, m.shop.tickets, t.shop.tickets, oneSide),
    wishes: list(old.wishes, m.shop.wishes, t.shop.wishes, oneSide),
  };
  const there = byId(t.shop.rewards);
  for (const shelf of ['today', 'week', 'big']) {
    const on = s.shop.rewards.filter((r) => r.active && r.shelf === shelf);
    for (const r of [...on].reverse()) {
      if (on.filter((x) => x.active).length <= shelfRoom(shelf)) break;
      const theirs = there.get(r.id);
      if (!theirs || !theirs.active || theirs.shelf !== shelf) r.active = false;
    }
  }
  const goal = s.shop.rewards.find((r) => r.id === s.shop.goalRewardId);
  if (!goal || !goal.active || goal.shelf === 'hat') s.shop.goalRewardId = null;
  s.monsters = joinMonsters(base.monsters, m.monsters, t.monsters);
  const [known, here] = [byId(base.ledger), byId(m.ledger)];
  s.pet = joinPet(base.pet, m.pet, t.pet, m.ledger.filter((e) => mineNew.has(e.id)), t.ledger.filter((e) => !known.has(e.id) && !here.has(e.id)));
  s.records = {
    ...fields(base.records, m.records, t.records), bestRun: Math.max(m.records.bestRun || 0, t.records.bestRun || 0),
    medals: [...new Set([...t.records.medals, ...m.records.medals])].sort((x, y) => x - y),
  };
  s.goals = joinGoals(base.goals, m.goals, t.goals);
  s.opens = joinOpens(base.opens, m.opens, t.opens);
  s.useful = joinOpens(base.useful, m.useful, t.useful);
  const doc = clone(s);
  countOnce(doc, mineNew, swapped, refused);
  const { trip, wear } = doc.pet;
  spendOnce(doc, mineNew);
  // A swap made here was taken back: the trip or the clothes from the other device are there again.
  if (trip && !doc.pet.trip) doc.pet.trip = clone(t.pet.trip) || null;
  if (doc.pet.wear.length < wear.length) doc.pet.wear = oneEach([...(t.pet.wear || []).filter((x) => doc.pet.items.includes(x)), ...doc.pet.wear]);
  const days = Object.keys(doc.days).filter((d) => m.days[d] && t.days[d]
    && !same(m.days[d], base.days && base.days[d]) && !same(t.days[d], base.days && base.days[d]));
  return { doc, days };
}

/** What came from elsewhere while he was not looking is shown on this device too, once. */
function announce(s, local, theirs) {
  const known = new Set(local.ledger.map((e) => e.id));
  const shown = Number(s.meta.deliveredSeq) || 0;
  const before = local.archive ? local.archive.before : null;
  const news = theirs.ledger.filter((e) => e.away && !e.hidden && !known.has(e.id) && !(before && e.day < before));
  const late = new Set((s.meta.late || []).concat(news.filter((e) => seqOf(e.id) <= shown).map((e) => e.id)));
  const there = new Set(s.ledger.map((e) => e.id));
  s.meta.late = [...late].filter((id) => there.has(id));
  if (!news.length) return;
  const events = [];
  if (s.monsters.eggs > local.monsters.eggs) events.push({ type: 'egg', n: s.monsters.eggs });
  for (let n = (local.monsters.stage || 0) + 1; n <= s.monsters.stage; n += 1) events.push({ type: 'grow', stage: n });
  s.meta.awayEvents = (s.meta.awayEvents || []).concat(events).slice(-60);
}

/**
 * Brings the shared copy into this device's state. `base` is the shared copy this state last agreed with, or null when
 * that is not known (then nothing is removed). Nothing passed in is changed. -> { state, notes }
 */
export function mergeInto(state, base, theirs, now) {
  // A copy from before an update gets the update's own changes first, so they do not look like something a grown-up did.
  const present = (d) => (!d || !d.shop || (d.shop.set === REWARD_SET && d.pet && d.pet.lessons !== undefined) ? d : sharedOf(sanitize(withLocal(d, state), now).state));
  return mergePresent(state, present(base), present(theirs), now);
}

function mergePresent(state, base, theirs, now) {
  const mine = sharedOf(state);
  let doc = theirs;
  let days = null;
  const equal = (x, y) => x === y || textOf(x) === textOf(y);
  if (!(base && equal(mine, base)) && !equal(mine, theirs)) {
    if (base && equal(theirs, base)) doc = mine;
    else ({ doc, days } = mergeShared(base, mine, theirs, today(state, now)));
  }
  const s = withLocal(doc, state);
  s.meta.seq = Math.max(s.meta.seq, state.meta.seq);
  // What is written down here may be shared before this device has it (he goes on meanwhile): its ids must not be used again.
  const { tag } = s.meta;
  if (tag) s.meta.tag = `${tag.slice(0, 5)}m`;
  const short = -balanceOf(s);
  if (short > 0) {                          // a tick was undone here after its coins were spent there: he starts from 0
    const at = toDate(now);
    addEntry(s, { at: at.toISOString(), day: dayKey(at), type: 'correction', amount: short, reason: 'Repaired by the app', by: 'app', hidden: true });
  }
  announce(s, state, theirs);
  const fixed = sanitize(s, now);
  if (days) {                              // together they may have reached a new floor, a medal or a bonus
    const chests = Math.max(...[mine, theirs].map((d) => Math.floor(sunnyTotal(d) / SUN_CHEST_EVERY)));
    settleDays(fixed.state, [...new Set([...days, today(state, now)])], now, chests);
  }
  if (tag) fixed.state.meta.tag = tag;
  return fixed;
}

/** This device takes the shared copy as it is. Only its PIN and its own few settings stay. -> { state, notes } */
export function adopt(state, theirs, now) {
  const s = withLocal(theirs, state);
  s.timer = null;
  s.meta.deliveredSeq = s.meta.seq;
  s.meta.awayEvents = [];
  s.meta.late = [];
  return sanitize(s, now);
}
