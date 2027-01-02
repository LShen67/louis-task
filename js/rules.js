// Louis Task: the rules. Ticks, coins, bonuses, sunny days, timers, approvals, corrections, tasks and settings.
//
// Every function that changes the state mutates the state object it is given and returns
//   { ok: true, events: [...] }   or   { ok: false, error: 'short-code', message: 'plain words' }.
// Nothing here reads the clock, storage or the page: "now" (a Date) is always passed in.
// No Math.random: ids come from meta.seq.

import {
  toDate, dayKey, isDayKey, addDays, diffDays, mondayOf, weekdayOf, hm, fmtHm, atTime, parts, partAt, isGoodnight,
  goodnightStart, lastGoodnightStart, weekdayName, dayLabel, laterDay,
} from './time.js';
import {
  POT, JOY, SCHEMA, MIN_COINS, FLOORS, FLOORS_BEFORE, SOLO_STEPS, SUN_MEDALS, MONSTERS, HATS, THEMES, SKIP_REASONS, BONUS_REASONS,
  CORRECTION_REASONS, FOCUS_ACTIVITIES, LIMITS, NAMED_TASKS, GENTLE_TASKS,
  FREE_OPENS, OPEN_PRICE, OPEN_DAYS, ALL_DONE_BONUS, SUN_CHEST_BONUS, SUN_CHEST_EVERY, GRADUATION_BONUS, GROWNUP_BONUS_CHOICES, MAX_GIFT,
  UNDO_MINUTES, LOOK_WINDOW_MINUTES, PARENT_DAYS, REST_DAYS_BACK,
  REWARD_SET, TRIPS, tripOf, oneEach, BED_BEFORE, BED_TIMED, CUTLERY_BEFORE, MUSIC_BEFORE, COINS_BEFORE, CHESS_BEFORE, FOODS, PET_ITEMS, OWN_PAINT, FIRST_ROOM, TUMMY, TRICKS_BY_BITES,
  taskLibrary, blankTask, defaultRewards, defaultSettings, createState, newPet, newerShop, taskName, fillNames,
  appDay, nextId, seqOf, isId, findTask, tasksInOrder, isSchoolDay, isScheduled, coinsOn, turnCoins, miniCoinsOn, getDay,
  addEntry, cleanText, fixCoins, fmtCoins, fail, done,
} from './defaults.js';
import { balanceOf, lifetimeOf, pendingOf, sunnyTotal, bonusActive, refreshLevels, levelView, foldHistory, eggStart, potOf } from './levels.js';
import { growPot, coverFromPot } from './pot.js';
import { cleanGoals, seedGoals, chessCounts, paceNumbers, swimGoal, swimJoins, goalOfKey, noteOfKey, monthNote, monthOfKey, practiceNumbers } from './goals.js';
import { goalView, typicalDay, fixPrice, estimate } from './shop.js';
import { namesOf } from './chess.js';

const CHESS_TASK = 'chess';                // the card a game on Lichess ticks

// ---------------------------------------------------------------------------------------------------------------
// Error codes and their plain-words messages
// ---------------------------------------------------------------------------------------------------------------

export const MESSAGES = {
  'bad-gift': 'Pick 10 coins or more, in steps of 5, and no more than 10,000 at once.',
  'no-task': 'That task is not on the list.',
  'use-timer': 'Use the Focus timer for this one.',
  'wrong-day': 'That day cannot be ticked now.',
  'future-day': 'That day has not come yet.',
  'too-old': 'That is more than 7 days ago.',
  'next-day-only': 'You can collect this one tomorrow.',
  'others-first': 'Do some other tasks first. Then this one shows up.',
  'too-late': 'It is too late for that now.',
  'not-scheduled': 'That task is not on the list for that day.',
  'already-done': 'That one is already ticked.',
  'need-how': 'Say how it went: by myself, or someone reminded me.',
  'need-timer': 'Start the timer first.',
  'timer-short': 'The timer has not finished yet.',
  'no-tick': 'That tick cannot be found.',
  'not-yours': 'A grown-up added this one, so a grown-up changes it.',
  'spent': 'Those coins have been spent, so this cannot be undone now.',
  'bad-reason': 'Pick one of the reasons.',
  'not-skipped': 'That card is not folded away.',
  'no-steps': 'That task has no steps.',
  'no-timer': 'That task has no timer.',
  'goodnight': 'It is Goodnight time. Timers start again in the morning.',
  'timer-running': 'Another timer is running. Finish or stop it first.',
  'no-running-timer': 'No timer is running.',
  'eyes-done': 'Coins for this are done for today.',
  'eyes-soon': 'You have just had an eye break. The next one comes after some more work.',
  'too-early': 'Not yet. Keep going a little longer.',
  'not-pending': 'That one is not waiting for a grown-up.',
  'bad-amount': 'A surprise bonus is 10, 20 or 30 coins.',
  'need-reason': 'Say why first.',
  'no-entry': 'That entry cannot be found.',
  'not-correctable': 'Only coins earned for a task can be corrected.',
  'already-corrected': 'That entry has already been undone.',
  'bad-how': 'Pick "by myself" or "with a reminder".',
  'bad-day': 'That is not a day the app knows.',
  'bad-task': 'That task cannot be saved as it is.',
  'need-name': 'Give it a name first.',
  'bad-repeat': 'Pick when it repeats: every day, some weekdays, or one date.',
  'graduated': 'That task is already one of the things he just does.',
  'not-allowed': 'That is not possible for this task.',
  'bad-setting': 'One of the settings is not valid.',
  'already-setup': 'Setup is already finished.',
};

function no(code, extra) {
  return fail(code, MESSAGES[code], extra);
}

const iso = (d) => d.toISOString();
const EMPTY_DAY = Object.freeze({ ticks: Object.freeze({}), skips: Object.freeze({}), steps: Object.freeze({}), sunny: false, restDay: false });
const KIND_IDS = ['must', 'fun', 'focus'];
const BLOCK_IDS = ['morning', 'afternoon', 'evening', 'any'];
const LEDGER_TYPES = ['earn', 'bonus', 'gift', 'spend', 'refund', 'undo', 'correction', 'note', 'pot'];
/** Notes about his goals for the year (goals.js): a step that is done, a goal that is finished, a count that was reached. */
const GOAL_NOTES = ['step', 'goal', 'count', 'month'];

// ---------------------------------------------------------------------------------------------------------------
// The app day
// ---------------------------------------------------------------------------------------------------------------

/** The app day: the later of the device date and meta.lastSeenDay. It never goes backwards on its own. */
export function today(state, now) {
  return appDay(state, toDate(now));
}

/** { balance, pending, lifetime } */
export function wallet(state) {
  return { balance: balanceOf(state), pending: pendingOf(state), lifetime: lifetimeOf(state) };
}

// ---------------------------------------------------------------------------------------------------------------
// Looking things up
// ---------------------------------------------------------------------------------------------------------------

function findTick(state, tickId) {
  if (!tickId) return null;
  for (const day of Object.keys(state.days)) {
    const ticks = state.days[day].ticks || {};
    for (const taskId of Object.keys(ticks)) {
      const list = ticks[taskId];
      const index = list.findIndex((t) => t.id === tickId);
      if (index >= 0) return { day, taskId, list, index, tick: list[index] };
    }
  }
  return null;
}

function removeTick(state, found) {
  found.list.splice(found.index, 1);
  if (found.list.length === 0) delete state.days[found.day].ticks[found.taskId];
}

function entryById(state, id) {
  if (!id) return null;
  for (let i = state.ledger.length - 1; i >= 0; i -= 1) if (state.ledger[i].id === id) return state.ledger[i];
  return null;
}

/** Has this entry been reversed by an undo or a correction? */
function isReversed(state, id) {
  return state.ledger.some((e) => (e.type === 'undo' || e.type === 'correction') && e.ref === id);
}

function nameOf(state, task) {
  return task ? taskName(task, state.settings) : 'A task';
}

// ---------------------------------------------------------------------------------------------------------------
// One day: stars, sunny, All done
// ---------------------------------------------------------------------------------------------------------------

function isNoneSet(d, taskId) {
  return !!(d.skips && d.skips[taskId] && d.skips[taskId].reason === 'none-set');
}

/**
 * The facts of a day that the bonuses hang on.
 *  - musts: every must-do scheduled that day; counted: those not folded away as "Nothing set today".
 *  - fills: one for each ticked must-do (done or pending) plus one if a focus session was finished, oldest first.
 *  - possible: star-slot tasks scheduled (counted must-dos + 1 for the focus task); threshold = min(setting, possible).
 */
export function dayFacts(state, day) {
  const d = state.days[day] || EMPTY_DAY;
  const musts = [];
  let focusTask = null;
  for (const t of state.tasks) {
    if (t.kind === 'must' && isScheduled(state, t, day)) musts.push(t);
    if (t.kind === 'focus' && isScheduled(state, t, day) && !focusTask) focusTask = t;
  }
  const counted = musts.filter((t) => !isNoneSet(d, t.id));
  const fills = [];
  let soloCount = 0;
  let focusFill = null;
  for (const taskId of Object.keys(d.ticks || {})) {
    const list = d.ticks[taskId];
    if (!list || !list.length) continue;
    const task = findTask(state, taskId);
    if (!task) continue;
    if (task.kind === 'must') {
      const tick = list[0];
      if (tick.how === 'solo') soloCount += 1;
      fills.push({
        taskId, tickId: tick.id, at: tick.at, icon: task.icon,
        how: tick.state === 'pending' ? 'pending' : (tick.how || 'done'),
        answer: tick.how || null,
      });
    } else if (task.kind === 'focus' && !focusFill) {
      focusFill = { taskId, tickId: list[0].id, at: list[0].at, icon: task.icon, how: 'focus', answer: null };
    }
  }
  if (focusFill) fills.push(focusFill);
  fills.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  const possible = counted.length + (focusTask ? 1 : 0);
  const wanted = Math.max(1, Math.round(Number(state.settings.sunnyThreshold) || 3));
  const threshold = Math.min(wanted, possible);
  const filled = fills.length;
  const qualifies = possible >= 1 && filled >= threshold;
  const allTicked = counted.length >= 1 && counted.every((t) => (d.ticks[t.id] || []).length > 0);
  return {
    musts, counted, focusTask, fills, filled, possible, threshold, qualifies,
    soloCount, allTicked,
  };
}

function payBonus(state, { sub, key, amount, day, at, cause, away, reason, taskId, name, by }) {
  const entry = addEntry(state, {
    at: iso(at), day, type: 'bonus', amount, sub, key, cause: cause || null, reason: reason || null,
    taskId: taskId || null, name: name || null, by: by || 'app', away: !!away,
  });
  return { type: 'bonus', sub, amount, key, day, reason: reason || null, ledgerId: entry.id };
}

/**
 * Looks at one day again after its ticks changed: sets the sun when the day first qualifies (and pays the Sun chest
 * on every 5th sunny day), and pays All done once. Returns the events.
 */
function evaluateDay(state, day, at, ctx) {
  const events = [];
  const d = state.days[day];
  if (!d) return events;
  const cause = ctx && ctx.cause ? ctx.cause : null;
  const away = !!(ctx && ctx.away);
  const f = dayFacts(state, day);

  if (!d.sunny && f.qualifies) {
    d.sunny = true;
    const total = sunnyTotal(state);
    events.push({ type: 'sunny', day, total });
    // Also a chest that went back with an "Oops, undo", when another day has become sunny in the meantime.
    const reached = Math.floor(total / SUN_CHEST_EVERY) * SUN_CHEST_EVERY;
    if (reached > 0) {
      const key = `sunChest:${reached}`;
      const again = state.ledger.some((e) => e.type === 'bonus' && e.key === key);
      if ((total === reached || again) && !bonusActive(state, key)) {
        events.push(payBonus(state, {
          sub: 'sunChest', key, amount: SUN_CHEST_BONUS, day, at, cause, away, reason: `${reached} sunny days`,
        }));
      }
    }
  }
  if (d.sunny && f.allTicked) {
    const key = `allDone:${day}`;
    if (!bonusActive(state, key)) {
      events.push(payBonus(state, {
        sub: 'allDone', key, amount: ALL_DONE_BONUS, day, at, cause, away, reason: 'Every must-do ticked',
      }));
    }
  }
  return events;
}

/**
 * Two devices were put together: on days both worked on, he may have earned a sun or a bonus that neither had alone.
 * `chests`: how many Sun chests the sunny days on one of them had reached.
 */
export function settleDays(state, days, now, chests = Infinity) {
  const at = toDate(now);
  const events = [];
  for (const day of [...days].sort()) events.push(...evaluateDay(state, day, at, { cause: null, away: true }));
  for (let n = (chests + 1) * SUN_CHEST_EVERY; n <= sunnyTotal(state); n += SUN_CHEST_EVERY) {
    if (bonusActive(state, `sunChest:${n}`)) continue;
    const day = Object.keys(state.days).filter((d) => state.days[d].sunny).sort().pop();
    events.push(payBonus(state, { sub: 'sunChest', key: `sunChest:${n}`, amount: SUN_CHEST_BONUS, day, at, away: true, reason: `${n} sunny days` }));
  }
  return finish(state, at, events, true);
}

/** A grown-up changed the list: with fewer cards on it, what he has ticked today may now be a sunny day or all of it. */
function settleToday(state, at) {
  const events = evaluateDay(state, appDay(state, at), at, { cause: null, away: true });
  if (events.length) finish(state, at, events, true);
}

/** Marks that are kept, but not shown to him. */
const KEPT_QUIETLY = ['floor', 'medal', 'bestRun'];

/** After any change: bring the levels up to date. Things that happened while he was away are kept for delivery. */
function finish(state, at, events, away) {
  const all = (events || []).concat(refreshLevels(state, at));
  if (away) {
    if (!Array.isArray(state.meta.awayEvents)) state.meta.awayEvents = [];
    for (const e of all) {
      if (e.type === 'earn' || e.type === 'bonus' || e.type === 'pending') continue; // these come from the ledger
      if (KEPT_QUIETLY.includes(e.type)) continue;
      state.meta.awayEvents.push(e);
    }
    if (state.meta.awayEvents.length > 60) state.meta.awayEvents = state.meta.awayEvents.slice(-60);
  }
  return all;
}

// ---------------------------------------------------------------------------------------------------------------
// Ticking a task
// ---------------------------------------------------------------------------------------------------------------

/** Why the child cannot answer this task for this day right now (an error code), or null when he can. */
/**
 * A card with `after` shows up once he has done that many other tasks that day. How many are still to go? 0: it is there.
 * "Not today" is not doing one. With fewer tasks than that on the list, all of them are enough, so it can always be reached.
 */
export function othersFirst(state, task, day) {
  if (!task.after || !isScheduled(state, task, day)) return 0;
  const d = state.days[day] || EMPTY_DAY;
  const ticked = (x) => (d.ticks[x.id] || []).length > 0;
  if (ticked(task) || d.skips[task.id]) return 0;
  const others = state.tasks.filter((x) => x.id !== task.id);
  const done = others.filter(ticked).length;
  const left = others.filter((x) => !ticked(x) && !x.after && !x.nextDayOnly && isScheduled(state, x, day) && !isNoneSet(d, x.id)).length;
  return Math.min(Math.max(0, task.after - done), left);
}

function childGate(state, task, day, at) {
  const t = appDay(state, at);
  if (day === t && othersFirst(state, task, day)) return 'others-first';
  if (day === t) return task.nextDayOnly ? 'next-day-only' : null;
  if (day > t) return 'future-day';
  if (day === addDays(t, -1)) {
    if (task.block !== 'evening' && !task.nextDayOnly) return 'wrong-day';
    if (at.getTime() >= goodnightStart(state.settings, t).getTime()) return 'too-late';
    return othersFirst(state, task, day) ? 'others-first' : null;
  }
  return 'wrong-day';
}

/**
 * If this card were put back to to-do now, could he still tick it himself? Yes for today's cards until Goodnight, and
 * for evening cards while the Last night strip will ask about them. Otherwise a grown-up adds the tick (completeTask
 * with by: 'parent').
 */
export function canTickAgain(state, { taskId, day, now } = {}) {
  const at = toDate(now);
  const task = findTask(state, taskId);
  if (!task || !isDayKey(day)) return false;
  const t = appDay(state, at);
  if (day === t && !isGoodnight(state.settings, at)) return true;
  if (task.block !== 'evening' && !task.nextDayOnly) return false;
  return day === t || childGate(state, task, day, at) === null;
}

function musicLengths(task) {
  const full = Math.max(1, Number(task.timer.fullMinutes) || 10) * 60;
  const mini = Math.min(full, Math.max(1, Number(task.timer.miniMinutes) || 5) * 60);
  return { full, mini };
}

/**
 * Ticks a task for a day.
 *   by 'child' (the default): today, or yesterday for evening cards until tonight's Goodnight ("Last night").
 *   by 'parent': any of the last 7 days ("Added by a grown-up"); paid at once even for check tasks.
 * how: 'solo' | 'reminded' for must-dos. variant: 'mini' | 'full' for music tasks. job: the job he picked.
 * A child tick today on a brush or music task needs that task's timer to have run long enough, or `already`:
 * he says he has done it without the timer. seen: Lichess says so (chessPlayed): nobody was asked "by myself?", and a check is still a check.
 */
export function completeTask(state, { taskId, day, how, variant, job, now, by, already, seen } = {}) {
  const at = toDate(now);
  const t = appDay(state, at);
  const isParent = by === 'parent';
  // A timer that ran past midnight belongs to the day it was started on.
  const late = !day && !isParent && !!state.timer && state.timer.taskId === taskId && state.timer.day === addDays(t, -1);
  const theDay = late ? state.timer.day : day || t;
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  if (task.kind === 'focus') return no('use-timer');
  if (!isDayKey(theDay)) return no('bad-day');
  if (isParent) {
    if (theDay > t) return no('future-day');
    if (diffDays(t, theDay) > PARENT_DAYS) return no('too-old');
  } else {
    const gate = late ? null : childGate(state, task, theDay, at);
    if (gate) return no(gate);
  }
  if (!isScheduled(state, task, theDay)) return no('not-scheduled');
  const had = state.days[theDay];
  if (had && (had.ticks[taskId] || []).length > 0) return no('already-done');

  let answer = null;
  if (task.kind === 'must') {
    if (how === 'solo' || how === 'reminded') answer = how;
    else if (isParent) answer = seen ? null : 'reminded';
    else return no('need-how');
  }

  const timerType = task.timer ? task.timer.type : 'none';
  let kindOfSession = null;
  if (timerType === 'music') kindOfSession = variant === 'mini' ? 'mini' : (variant === 'full' ? 'full' : null);
  let usedTimer = false;
  if (!isParent && !already && (theDay === t || late) && (timerType === 'brush' || timerType === 'music')) {
    const tm = state.timer;
    if (!tm || tm.taskId !== taskId) return no('need-timer');
    const elapsed = (at.getTime() - new Date(tm.startedAt).getTime()) / 1000;
    if (timerType === 'brush') {
      if (elapsed < (Number(task.timer.seconds) || 120)) return no('timer-short');
    } else {
      const { full, mini } = musicLengths(task);
      if (elapsed < mini) return no('timer-short');
      if (kindOfSession === 'full' && elapsed < full) return no('timer-short');
      if (!kindOfSession) kindOfSession = elapsed >= full ? 'full' : 'mini';
    }
    usedTimer = true;
  } else if (timerType === 'music' && !kindOfSession) {
    kindOfSession = 'full';
  }

  const coins = kindOfSession === 'mini' ? miniCoinsOn(task, theDay) : coinsOn(task, theDay);
  const pending = task.mode === 'check' && task.kind === 'must' && (!isParent || !!seen);
  const d = getDay(state, theDay, true);
  const tick = {
    id: nextId(state, 'K', 6),
    state: pending ? 'pending' : 'done',
    how: answer,
    variant: kindOfSession,
    coins,
    at: iso(at),
    by: isParent ? 'parent' : 'child',
    ledgerId: null,
    job: cleanText(job, LIMITS.job) || null,
  };
  if (d.skips[taskId]) delete d.skips[taskId];
  d.ticks[taskId] = [tick];

  const name = nameOf(state, task);
  const events = [];
  if (pending) {
    events.push({ type: 'pending', amount: coins, taskId, tickId: tick.id, how: answer, day: theDay, name });
  } else {
    const entry = addEntry(state, {
      at: iso(at), day: theDay, type: 'earn', amount: coins, taskId, tickId: tick.id, name,
      by: isParent ? 'parent' : 'child', sub: isParent ? 'added' : null, away: isParent, variant: kindOfSession,
    });
    tick.ledgerId = entry.id;
    events.push({
      type: 'earn', amount: coins, taskId, tickId: tick.id, how: answer, variant: kindOfSession,
      quiet: task.kind === 'fun', day: theDay, name,
    });
  }
  // Ticked with it, without it or by a grown-up: its timer has nothing left to do.
  const own = state.timer && state.timer.taskId === taskId;
  if (own && (usedTimer || already || (state.timer.day || t) === theDay)) state.timer = null;
  events.push(...evaluateDay(state, theDay, at, { cause: tick.id, away: isParent }));
  return done(finish(state, at, events, isParent), { tickId: tick.id, tick, day: theDay });
}

/** Is there still a chess card to tick for that day? Not one that was undone: a grown-up's word counts for more than Lichess. */
export function wantsChess(state, day) {
  const task = findTask(state, CHESS_TASK);
  if (!task || !task.active || task.stage !== 'earning' || !isScheduled(state, task, day)) return false;
  const d = state.days[day];
  if (d && (d.ticks[CHESS_TASK] || []).length > 0) return false;
  const undone = new Set(state.ledger.filter((e) => e.type === 'correction' && e.ref).map((e) => e.ref));
  return !state.ledger.some((e) => e.taskId === CHESS_TASK && e.day === day
    && ((e.type === 'earn' && (e.sub === 'lichess' || undone.has(e.id))) || (e.type === 'note' && e.sub === 'notYet')));
}

/** Lichess has a game of his on that day (chess.js): the card is ticked and paid, as if he had tapped it. */
export function chessPlayed(state, { day, now } = {}) {
  if (!isDayKey(day) || !wantsChess(state, day)) return no('already-done');
  const res = completeTask(state, { taskId: CHESS_TASK, day, by: 'parent', seen: true, now });
  if (!res.ok) return res;
  res.tick.by = 'child';
  if (res.tick.state === 'pending') return res;
  const entry = entryById(state, res.tick.ledgerId);
  entry.by = 'app';
  entry.sub = 'lichess';
  return res;
}

/** The coins that Lichess brought him for the chess card of that day, while a grown-up can still take them back, or null. */
export function lichessPaid(state, day, now) {
  const mine = new Set(state.ledger.filter((e) => e.type === 'earn' && e.sub === 'lichess' && e.taskId === CHESS_TASK && e.day === day).map((e) => e.id));
  const e = mine.size ? correctableList(state, now).find((x) => mine.has(x.ledgerId)) : null;
  return e ? { ledgerId: e.ledgerId, amount: e.amount, name: e.name } : null;
}

/** The facts of a day as they would be without one of its ticks. */
function factsWithout(state, day, taskId, tick) {
  const d = state.days[day];
  const ticks = { ...d.ticks, [taskId]: (d.ticks[taskId] || []).filter((t) => t !== tick) };
  if (!ticks[taskId].length) delete ticks[taskId];
  return dayFacts({ ...state, days: { ...state.days, [day]: { ...d, ticks } } }, day);
}

/**
 * What an "Oops, undo" of this tick would take back: its own coins and the bonuses it caused. A bonus stays when the
 * day has earned it without this tick too (a fourth star, say, when three are enough).
 */
function undoCost(state, { tick, day, taskId }) {
  const own = tick.ledgerId ? entryById(state, tick.ledgerId) : null;
  const ownLive = own && !isReversed(state, own.id) ? own : null;
  const caused = state.ledger.filter((e) => e.type === 'bonus' && e.cause === tick.id && !isReversed(state, e.id));
  const rest = caused.length ? factsWithout(state, day, taskId, tick) : null;
  const stands = (e) => (e.sub === 'sunChest' && rest.qualifies)
    || (e.sub === 'captain' && rest.soloCount >= Math.min(3, rest.counted.length))
    || (e.sub === 'allDone' && rest.qualifies && rest.allTicked);
  const bonuses = caused.filter((e) => !stands(e));
  const total = (ownLive ? ownLive.amount : 0) + bonuses.reduce((s, e) => s + e.amount, 0);
  return { own: ownLive, bonuses, total };
}

function undoWindow(tick, at) {
  const age = at.getTime() - new Date(tick.at).getTime();
  return age <= UNDO_MINUTES * 60000 && age >= -60000;
}

/**
 * The child's own "Oops, undo": for 10 minutes, and only while the wallet still holds the coins.
 * Takes back the tick's own coins and any bonus it caused, removes the tick, and clears the sun if the day no
 * longer qualifies. The entries are kept in the ledger but hidden from his history.
 */
export function undoTick(state, { tickId, now } = {}) {
  const at = toDate(now);
  const found = findTick(state, tickId);
  if (!found) return no('no-tick');
  const { tick, day, taskId } = found;
  if (tick.by !== 'child' || tick.auto) return no('not-yours');
  if (!undoWindow(tick, at)) return fail('too-late', 'Undo is only for the first 10 minutes.');
  const cost = undoCost(state, found);
  if (balanceOf(state) + openCoins(state, tick.at) + potOf(state) < cost.total) return no('spent');
  // A coin that opening the app took since then does not stand in the way: it goes back.
  for (const e of openCharges(state, tick.at)) if (balanceOf(state) < cost.total) giveBackOpen(state, e, at);
  coverFromPot(state, cost.total, 'child', at);

  const task = findTask(state, taskId);
  const name = nameOf(state, task);
  for (const e of [cost.own, ...cost.bonuses]) {
    if (!e) continue;
    e.hidden = true;
    addEntry(state, {
      at: iso(at), day: e.day, type: 'undo', amount: -e.amount, taskId: e.taskId, tickId: tick.id, sub: e.sub, key: e.key,
      ref: e.id, by: 'child', hidden: true, name: e.name || name, reason: 'Oops, undo',
    });
  }
  removeTick(state, found);
  const d = state.days[day];
  // A bonus that stays now hangs on the last tick that is left, so undoing that one takes it back too.
  const left = Object.values(d.ticks).flat().sort((a, b) => (a.at < b.at ? 1 : -1))[0];
  for (const e of state.ledger) if (left && e.type === 'bonus' && e.cause === tick.id && !cost.bonuses.includes(e)) e.cause = left.id;
  if (d.sunny && !dayFacts(state, day).qualifies) d.sunny = false;
  return done(finish(state, at, [], false), { undone: { taskId, day, amount: cost.total } });
}

/**
 * "Not today": folds a card away. No coins, no mark against him. Reasons: tired, tricky, no-time, none-set
 * (only for tasks that allow it, such as homework), not-last-night (the answer in the Last night strip).
 */
export function skipTask(state, { taskId, day, reason, now } = {}) {
  const at = toDate(now);
  const t = appDay(state, at);
  const theDay = day || t;
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  if (task.kind === 'focus') return no('not-allowed');
  if (!isDayKey(theDay)) return no('bad-day');
  const gate = childGate(state, task, theDay, at);
  if (gate) return no(gate);
  const why = reason || (theDay === t ? null : 'not-last-night');
  if (!SKIP_REASONS.some((r) => r.id === why)) return no('bad-reason');
  if (why === 'none-set' && !task.allowNoneSet) return no('bad-reason');
  if (!isScheduled(state, task, theDay)) return no('not-scheduled');
  const had = state.days[theDay];
  if (had && (had.ticks[taskId] || []).length > 0) return no('already-done');
  const d = getDay(state, theDay, true);
  d.skips[taskId] = { reason: why, at: iso(at) };
  const events = evaluateDay(state, theDay, at, { cause: null, away: false });
  return done(finish(state, at, events, false), { skip: d.skips[taskId], day: theDay });
}

/** Unfolds a card he folded away (the same day, or last night's until Goodnight). */
export function unskipTask(state, { taskId, day, now } = {}) {
  const at = toDate(now);
  const t = appDay(state, at);
  const theDay = day || t;
  const d = state.days[theDay];
  if (!d || !d.skips[taskId]) return no('not-skipped');
  if (theDay !== t) {
    if (theDay !== addDays(t, -1)) return no('wrong-day');
    if (at.getTime() >= goodnightStart(state.settings, t).getTime()) return no('too-late');
  }
  delete d.skips[taskId];
  return done([], { day: theDay });
}

/** Sets how many step ticks are done for a task on a day (0 to the task's number of steps). */
export function setSteps(state, { taskId, day, n } = {}) {
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  if (!(task.steps > 0)) return no('no-steps');
  const theDay = day || state.meta.lastSeenDay;
  if (!isDayKey(theDay)) return no('bad-day');
  const d = getDay(state, theDay, true);
  const value = Math.max(0, Math.min(task.steps, Math.round(Number(n) || 0)));
  d.steps[taskId] = value;
  return done([], { n: value, total: task.steps, day: theDay });
}

// ---------------------------------------------------------------------------------------------------------------
// Timers. They run on stored start times, so closing the app neither stops them nor lets them be skipped.
// ---------------------------------------------------------------------------------------------------------------

function focusSettings(state) {
  const f = state.settings.focus || {};
  return {
    minutes: Math.max(1, Number(f.minutes) || 20),
    lookSeconds: Math.max(1, Number(f.lookSeconds) || 20),
    paidPerDay: Math.max(1, Math.round(Number(f.paidPerDay) || 5)),
  };
}

function focusCounts(state, day) {
  let paid = 0;
  let total = 0;
  const d = state.days[day];
  if (d) {
    for (const taskId of Object.keys(d.ticks)) {
      const task = findTask(state, taskId);
      if (!task || task.kind !== 'focus') continue;
      for (const s of d.ticks[taskId]) {
        total += 1;
        if (s.paid) paid += 1;
      }
    }
  }
  return { paid, total, extra: total - paid };
}

/** Is this timer still worth something, so that starting another one would lose it? */
function timerBusy(state, tm, at) {
  const elapsed = (at.getTime() - new Date(tm.startedAt).getTime()) / 1000;
  if (tm.type === 'brush') {
    const task = findTask(state, tm.taskId);
    return elapsed < ((task && task.timer && Number(task.timer.seconds)) || 120);
  }
  if (tm.type === 'music') return true;
  if (tm.type === 'focus') {
    if (tm.lookStartedAt) return true;
    const chime = new Date(tm.chimeAt).getTime();
    return at.getTime() < chime + LOOK_WINDOW_MINUTES * 60000;
  }
  return false;
}

/**
 * Starts the timer for a task (brush, music or focus). `activity` ('homework' | 'reading' | 'screen') is for the
 * focus log only. Not available during Goodnight, unless a grown-up has opened the app (`open`). If the same task's timer is already running it is kept as it is.
 * If another task's timer is still running: error 'timer-running' (pass replace: true to drop it and start this one).
 */
export function startTimer(state, { taskId, activity, now, replace, open } = {}) {
  const at = toDate(now);
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  const type = task.timer ? task.timer.type : 'none';
  if (type !== 'brush' && type !== 'music' && type !== 'focus') return no('no-timer');
  if (!open && isGoodnight(state.settings, at)) return no('goodnight');
  const t = appDay(state, at);
  if (!isScheduled(state, task, t)) return no('not-scheduled');
  if (type !== 'focus') {
    if (task.nextDayOnly) return no('next-day-only');
    if (othersFirst(state, task, t)) return no('others-first');
    const d = state.days[t];
    if (d && (d.ticks[taskId] || []).length > 0) return no('already-done');
  }
  const cur = state.timer;
  if (cur) {
    const busy = timerBusy(state, cur, at);
    if (cur.taskId === taskId && (busy || cur.type !== 'focus')) {
      return done([], { timer: timerView(state, at), resumed: true });
    }
    if (cur.taskId !== taskId && busy && !replace) {
      return no('timer-running', { running: { taskId: cur.taskId, type: cur.type } });
    }
  }
  const f = focusSettings(state);
  const act = FOCUS_ACTIVITIES.some((a) => a.id === activity) ? activity : null;
  state.timer = {
    type, taskId, startedAt: iso(at),
    phase: type === 'focus' ? 'focus' : 'run',
    chimeAt: type === 'focus' ? iso(new Date(at.getTime() + f.minutes * 60000)) : null,
    lookStartedAt: null, lookMode: null,
    activity: type === 'focus' ? act : null,
    day: t,
    open: !!open,
    lookSeconds: type === 'focus' ? f.lookSeconds : null,
  };
  return done([], { timer: timerView(state, at), resumed: false });
}

/**
 * The running timer as the Timer screen needs it, or null when none is running.
 * Common: type, taskId, name, icon, startedAt, elapsed (whole seconds), canFinish.
 *   brush: total, remaining, done, quarter (0..3: which corner is lit).
 *   music: miniAt, fullAt (seconds), miniReached, fullReached, miniCoins, fullCoins, note.
 *   focus: phase 'focus' | 'chime' | 'late' | 'look' | 'lookDone', total, remaining, chimeAt, sinceChime,
 *          windowLeft, look { mode, total, remaining, done }, willPay, paidToday, cap, sessionNumber, activity.
 */
export function timerView(state, now) {
  const tm = state.timer;
  if (!tm) return null;
  const at = toDate(now);
  const task = findTask(state, tm.taskId);
  const started = new Date(tm.startedAt).getTime();
  const elapsed = Math.max(0, Math.floor((at.getTime() - started) / 1000));
  const base = {
    type: tm.type, taskId: tm.taskId, name: nameOf(state, task), icon: task ? task.icon : '⏱️', kind: task ? task.kind : 'must',
    startedAt: tm.startedAt, elapsed, day: tm.day || appDay(state, at),
  };
  if (tm.type === 'brush') {
    const total = (task && task.timer && Number(task.timer.seconds)) || 120;
    const isDone = elapsed >= total;
    return {
      ...base, total, remaining: Math.max(0, total - elapsed), done: isDone,
      quarter: Math.min(3, Math.floor(elapsed / (total / 4))), canFinish: isDone,
    };
  }
  if (tm.type === 'music') {
    const { full, mini } = task && task.timer && task.timer.type === 'music' ? musicLengths(task) : { full: 600, mini: 300 };
    const day = base.day;
    return {
      ...base, miniAt: mini, fullAt: full, miniReached: elapsed >= mini, fullReached: elapsed >= full,
      miniCoins: task ? (mini < full ? miniCoinsOn(task, day) : coinsOn(task, day)) : MIN_COINS, fullCoins: task ? coinsOn(task, day) : MIN_COINS,
      note: task ? task.note || '' : '', canFinish: elapsed >= mini,
    };
  }
  // focus
  const chime = new Date(tm.chimeAt).getTime();
  const total = Math.max(1, Math.round((chime - started) / 1000));
  const lookTotal = Number(tm.lookSeconds) || focusSettings(state).lookSeconds;
  const windowMs = LOOK_WINDOW_MINUTES * 60000;
  const counts = focusCounts(state, appDay(state, at));
  const cap = focusSettings(state).paidPerDay;
  let phase;
  let look = null;
  let inWindow;
  if (tm.lookStartedAt) {
    const ls = new Date(tm.lookStartedAt).getTime();
    const lookElapsed = Math.max(0, Math.floor((at.getTime() - ls) / 1000));
    const lookDone = lookElapsed >= lookTotal;
    phase = lookDone ? 'lookDone' : 'look';
    inWindow = ls - chime <= windowMs;
    look = { mode: tm.lookMode || 'look', startedAt: tm.lookStartedAt, total: lookTotal, remaining: Math.max(0, lookTotal - lookElapsed), done: lookDone };
  } else if (at.getTime() < chime) {
    phase = 'focus';
    inWindow = true;
  } else {
    inWindow = at.getTime() - chime <= windowMs;
    phase = inWindow ? 'chime' : 'late';
  }
  return {
    ...base, phase, total, remaining: Math.max(0, Math.ceil((chime - at.getTime()) / 1000)),
    chimeAt: tm.chimeAt, sinceChime: Math.max(0, Math.floor((at.getTime() - chime) / 1000)),
    windowLeft: tm.lookStartedAt ? 0 : Math.max(0, Math.ceil((chime + windowMs - at.getTime()) / 1000)),
    look, lookSeconds: lookTotal, inWindow,
    paidToday: counts.paid, cap, coinsLeft: counts.paid < cap,
    willPay: inWindow && counts.paid < cap,
    coins: task ? coinsOn(task, appDay(state, at)) : MIN_COINS,
    sessionNumber: counts.total + 1,
    activity: tm.activity || null,
    canFinish: phase === 'lookDone',
  };
}

/** Stops the running timer early. Nothing is saved and no coins move. */
export function stopTimer(state, { now } = {}) {
  const at = toDate(now);
  const tm = state.timer;
  if (!tm) return done([], { stopped: null });
  const elapsed = Math.max(0, Math.floor((at.getTime() - new Date(tm.startedAt).getTime()) / 1000));
  state.timer = null;
  return done([], { stopped: { type: tm.type, taskId: tm.taskId, elapsed } });
}

/** After the chime: he starts the far-look ('look': the 20-second ring) or a proper break ('break'). */
export function focusLook(state, { mode, now } = {}) {
  const at = toDate(now);
  const tm = state.timer;
  if (!tm || tm.type !== 'focus') return no('no-running-timer');
  if (at.getTime() < new Date(tm.chimeAt).getTime()) return no('too-early');
  if (!tm.lookStartedAt) {
    tm.lookStartedAt = iso(at);
    tm.lookMode = mode === 'break' ? 'break' : 'look';
    tm.phase = 'look';
  }
  return done([], { timer: timerView(state, at) });
}

/**
 * Ends a focus session after the far-look has lasted its length. The session is logged. It pays the focus task's
 * coins when the far-look started within 10 minutes of the chime and fewer than paidPerDay sessions were paid today.
 * -> { ok, events, session: { n, paid, late, overCap, coins, paidToday, cap } }
 */
export function focusFinish(state, { now } = {}) {
  const at = toDate(now);
  const tm = state.timer;
  if (!tm || tm.type !== 'focus') return no('no-running-timer');
  if (!tm.lookStartedAt) return no('too-early');
  const lookTotal = Number(tm.lookSeconds) || focusSettings(state).lookSeconds;
  const ls = new Date(tm.lookStartedAt).getTime();
  if (at.getTime() - ls < lookTotal * 1000) return no('too-early');
  const task = findTask(state, tm.taskId);
  if (!task) {
    state.timer = null;
    return no('no-task');
  }
  const late = ls - new Date(tm.chimeAt).getTime() > LOOK_WINDOW_MINUTES * 60000;
  return logFocus(state, task, at, { late, activity: tm.activity || null, lookMode: tm.lookMode || 'look' });
}

/**
 * "I have already done it" for an eye break without the timer. It pays like any other, up to the paid sessions of a day,
 * and no sooner after the last one than a session takes.
 */
export function focusAlready(state, { taskId, now, open } = {}) {
  const at = toDate(now);
  const task = findTask(state, taskId);
  if (!task || task.kind !== 'focus') return no('no-task');
  if (!open && isGoodnight(state.settings, at)) return no('goodnight');
  const day = appDay(state, at);
  if (!isScheduled(state, task, day)) return no('not-scheduled');
  const { minutes, paidPerDay } = focusSettings(state);
  if (focusCounts(state, day).paid >= paidPerDay) return no('eyes-done');
  const before = (state.days[day] && state.days[day].ticks[taskId]) || [];
  if (before.some((s) => Math.abs(at.getTime() - new Date(s.at).getTime()) < minutes * 60000)) return no('eyes-soon');
  return logFocus(state, task, at, { late: false, activity: null, lookMode: 'look' });
}

/** Writes one finished focus session down, pays it if it counts, and puts a running focus timer away. */
function logFocus(state, task, at, { late, activity, lookMode }) {
  const day = appDay(state, at);
  const d = getDay(state, day, true);
  const counts = focusCounts(state, day);
  const cap = focusSettings(state).paidPerDay;
  const overCap = counts.paid >= cap;
  const paid = !late && !overCap;
  const coins = paid ? coinsOn(task, day) : 0;
  const tick = {
    id: nextId(state, 'K', 6), state: 'done', how: null, variant: null, coins, at: iso(at), by: 'child',
    ledgerId: null, job: null, paid, activity, lookMode,
  };
  if (!d.ticks[task.id]) d.ticks[task.id] = [];
  d.ticks[task.id].push(tick);
  const events = [];
  const name = nameOf(state, task);
  const n = counts.total + 1;
  if (paid) {
    const entry = addEntry(state, { at: iso(at), day, type: 'earn', amount: coins, taskId: task.id, tickId: tick.id, by: 'child', name });
    tick.ledgerId = entry.id;
    events.push({ type: 'earn', amount: coins, taskId: task.id, tickId: tick.id, how: null, variant: null, quiet: false, focus: true, n, day, name });
  }
  if (state.timer && state.timer.type === 'focus') state.timer = null;
  events.push(...evaluateDay(state, day, at, { cause: tick.id, away: false }));
  return done(finish(state, at, events, false), {
    tickId: tick.id,
    session: { n, paid, late, overCap, coins, paidToday: counts.paid + (paid ? 1 : 0), cap },
  });
}

const NIGHT_TIMER_MS = 60 * 60000;

/** Is a timer running that was started while a grown-up had the app open during Goodnight, or in the 10 minutes before it? */
export function startedAtNight(state) {
  const tm = state.timer;
  if (!tm) return false;
  const started = new Date(tm.startedAt).getTime();
  return isGoodnight(state.settings, new Date(started)) || (!!tm.open && isGoodnight(state.settings, new Date(started + 10 * 60000)));
}

/**
 * Timers that Goodnight (or the end of the day, when Goodnight mode is off) has ended. A brush timer may finish.
 * Music and focus timers end quietly: a music session that had reached the mini length is credited without fanfare.
 * A timer started during Goodnight, while a grown-up had the app open, may finish. It ends by itself after an hour.
 */
function endTimers(state, at) {
  const tm = state.timer;
  if (!tm) return false;
  const started = new Date(tm.startedAt);
  if (Number.isNaN(started.getTime())) {
    state.timer = null;
    return true;
  }
  let boundary;
  if (startedAtNight(state)) {
    boundary = new Date(started.getTime() + NIGHT_TIMER_MS);
    if (at.getTime() < boundary.getTime()) return false;
  } else if (state.settings.goodnight !== false) {
    boundary = lastGoodnightStart(state.settings, at);
  } else {
    boundary = atTime(dayKey(at), 0);
  }
  if (started.getTime() >= boundary.getTime()) return false;
  if (tm.type === 'brush') {
    if (at.getTime() - started.getTime() <= 30 * 60000) return false; // allowed to finish and be answered
    state.timer = null;
    return true;
  }
  state.timer = null;
  if (tm.type !== 'music') return true;
  const task = findTask(state, tm.taskId);
  if (!task || !task.timer || task.timer.type !== 'music') return true;
  const day = isDayKey(tm.day) ? tm.day : dayKey(started);
  const elapsed = (boundary.getTime() - started.getTime()) / 1000;
  const { full, mini } = musicLengths(task);
  if (elapsed < mini) return true;
  const d = getDay(state, day, true);
  if ((d.ticks[task.id] || []).length > 0) return true;
  const variant = elapsed >= full ? 'full' : 'mini';
  const coins = variant === 'mini' ? miniCoinsOn(task, day) : coinsOn(task, day);
  const pending = task.mode === 'check' && task.kind === 'must';
  const tick = {
    id: nextId(state, 'K', 6), state: pending ? 'pending' : 'done', how: null, variant, coins,
    at: iso(boundary), by: 'child', ledgerId: null, job: null, auto: true,
  };
  if (d.skips[task.id]) delete d.skips[task.id];
  d.ticks[task.id] = [tick];
  if (!pending) {
    const entry = addEntry(state, {
      at: iso(at), day, type: 'earn', amount: coins, taskId: task.id, tickId: tick.id, by: 'app', sub: 'goodnight',
      away: true, name: nameOf(state, task), variant,
    });
    tick.ledgerId = entry.id;
  }
  const events = evaluateDay(state, day, at, { cause: tick.id, away: true });
  finish(state, at, events, true);
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Homework: approve, approve all, not yet
// ---------------------------------------------------------------------------------------------------------------

function approveFound(state, found, at, by) {
  const { tick, day, taskId } = found;
  const task = findTask(state, taskId);
  const amount = fixCoins(tick.coins);
  const name = nameOf(state, task);
  const entry = addEntry(state, {
    at: iso(at), day, type: 'earn', amount, taskId, tickId: tick.id, name, by,
    sub: by === 'app' ? 'auto' : 'approved', away: true, variant: tick.variant || null,
  });
  tick.state = 'done';
  tick.coins = amount;
  tick.ledgerId = entry.id;
  const events = [{ type: 'earn', amount, taskId, tickId: tick.id, how: tick.how, variant: tick.variant || null, quiet: false, day, name }];
  events.push(...evaluateDay(state, day, at, { cause: tick.id, away: true }));
  return events;
}

function pendingTicks(state) {
  const out = [];
  for (const day of Object.keys(state.days).sort()) {
    const ticks = state.days[day].ticks || {};
    for (const taskId of Object.keys(ticks)) {
      ticks[taskId].forEach((tick, index) => {
        if (tick.state === 'pending') out.push({ day, taskId, list: ticks[taskId], index, tick });
      });
    }
  }
  return out;
}

/** A grown-up checks one waiting tick: its coins land. */
export function approve(state, { tickId, now } = {}) {
  const at = toDate(now);
  const found = findTick(state, tickId);
  if (!found) return no('no-tick');
  if (found.tick.state !== 'pending') return no('not-pending');
  const events = approveFound(state, found, at, 'parent');
  return done(finish(state, at, events, true), { tickId });
}

/** "Approve all": every waiting tick. */
export function approveAll(state, { now } = {}) {
  const at = toDate(now);
  const events = [];
  let count = 0;
  for (const found of pendingTicks(state)) {
    events.push(...approveFound(state, found, at, 'parent'));
    count += 1;
  }
  return done(finish(state, at, events, true), { count });
}

/**
 * "Not yet": the waiting tick is removed, so the card is to-do again. No fine. A note (with the grown-up's optional
 * short words) goes in his history and his next delivery. A sun or bonus already awarded stays.
 */
export function notYet(state, { tickId, note, now } = {}) {
  const at = toDate(now);
  const found = findTick(state, tickId);
  if (!found) return no('no-tick');
  if (found.tick.state !== 'pending') return no('not-pending');
  const task = findTask(state, found.taskId);
  removeTick(state, found);
  addEntry(state, {
    at: iso(at), day: found.day, type: 'note', amount: 0, sub: 'notYet', taskId: found.taskId, tickId,
    reason: cleanText(note, LIMITS.note) || null, by: 'parent', away: true, name: nameOf(state, task),
  });
  return done([], { taskId: found.taskId, day: found.day });
}

/** The waiting list for the grown-ups' Home: every tick waiting for a check, oldest first. */
export function waitingList(state) {
  return pendingTicks(state).map(({ day, taskId, tick }) => {
    const task = findTask(state, taskId);
    return {
      tickId: tick.id, taskId, day, at: tick.at, coins: tick.coins, how: tick.how,
      name: nameOf(state, task), icon: task ? task.icon : '⭐',
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Grown-up bonus, corrections, star changes, rest days
// ---------------------------------------------------------------------------------------------------------------

function weekEntries(state, monday) {
  const end = addDays(monday, 6);
  return state.ledger.filter((e) => e.day >= monday && e.day <= end);
}

/** The reason chips for a surprise bonus, with names filled in. "Brushing looked good" is offered once a week. */
export function bonusReasons(state, now) {
  const monday = mondayOf(appDay(state, toDate(now)));
  const used = new Set(weekEntries(state, monday).filter((e) => e.type === 'bonus' && e.sub === 'grownup').map((e) => e.reasonId));
  return BONUS_REASONS.map((r) => ({
    id: r.id, text: fillNames(r.text, state.settings), weekly: !!r.weekly, offered: !(r.weekly && used.has(r.id)),
  }));
}

/** Coins given as surprise bonuses in the current Monday-to-Sunday week (the parent area shows a note above 60). */
export function grownupBonusWeek(state, now) {
  const monday = mondayOf(appDay(state, toDate(now)));
  return weekEntries(state, monday).filter((e) => e.type === 'bonus' && e.sub === 'grownup').reduce((s, e) => s + e.amount, 0);
}

/**
 * A surprise from a grown-up for something already done: 10, 20 or 30 coins, with a reason
 * (the id of one of BONUS_REASONS, or typed words up to 60 characters).
 */
export function grownupBonus(state, { amount, reason, now } = {}) {
  const at = toDate(now);
  const coins = Number(amount);
  if (!GROWNUP_BONUS_CHOICES.includes(coins)) return no('bad-amount');
  const chip = BONUS_REASONS.find((r) => r.id === reason);
  const text = chip ? fillNames(chip.text, state.settings) : cleanText(reason, LIMITS.reason);
  if (!text) return no('need-reason');
  const day = appDay(state, at);
  const entry = addEntry(state, {
    at: iso(at), day, type: 'bonus', sub: 'grownup', amount: coins, reason: text, by: 'parent', away: true,
    reasonId: chip ? chip.id : null,
  });
  const events = [{ type: 'bonus', sub: 'grownup', amount: coins, reason: text, day, ledgerId: entry.id, key: null }];
  return done(finish(state, at, events, true), { ledgerId: entry.id });
}

/**
 * Coins a grown-up puts straight into his wallet: any amount from 10, in steps of 5, with a reason or without one.
 * They are for spending. They do not count as earned, so they bring no eggs and do not change what a typical day is.
 */
export function addCoins(state, { amount, reason, now } = {}) {
  const at = toDate(now);
  const coins = Number(amount);
  if (!Number.isInteger(coins) || coins < MIN_COINS || coins > MAX_GIFT || coins % 5 !== 0) return no('bad-gift');
  const entry = addEntry(state, {
    at: iso(at), day: appDay(state, at), type: 'gift', amount: coins, reason: cleanText(reason, LIMITS.reason) || null, by: 'parent', away: true,
  });
  return done(finish(state, at, [], true), { ledgerId: entry.id, amount: coins });
}

/** The last coins a grown-up added, while they can still be taken back (7 days): { ledgerId, amount, at, reason } or null. */
export function lastAdded(state, now) {
  const t = appDay(state, toDate(now));
  for (let i = state.ledger.length - 1; i >= 0; i -= 1) {
    const e = state.ledger[i];
    if (e.type !== 'gift' || isReversed(state, e.id)) continue;
    return diffDays(t, e.day) <= PARENT_DAYS ? { ledgerId: e.id, amount: e.amount, at: e.at, reason: e.reason } : null;
  }
  return null;
}

/**
 * Takes back coins that were added by mistake, never more than he has in his wallet and his pot. If he has not been shown them yet
 * and all of them come back, neither line is in his history. With sync on he may have seen them on another device, so both lines stay.
 */
export function takeBackAdded(state, { ledgerId, now } = {}) {
  const at = toDate(now);
  const entry = entryById(state, ledgerId);
  if (!entry || entry.type !== 'gift') return no('no-entry');
  if (isReversed(state, entry.id)) return no('already-corrected');
  const t = appDay(state, at);
  if (diffDays(t, entry.day) > PARENT_DAYS) return no('too-old');
  coverFromPot(state, entry.amount, 'parent', at);
  const amount = Math.max(0, Math.min(entry.amount, balanceOf(state)));
  const seen = !!state.meta.tag || amount < entry.amount || (seqOf(entry.id) <= (Number(state.meta.deliveredSeq) || 0) && !(state.meta.late || []).includes(entry.id));
  if (!seen) entry.hidden = true;
  addEntry(state, {
    at: iso(at), day: t, type: 'correction', amount: -amount, ref: entry.id, reason: 'Added by mistake', by: 'parent', away: seen, hidden: !seen,
    name: 'Coins from a grown-up',
  });
  return done(finish(state, at, [], true), { amount });
}

// ---------------------------------------------------------------------------------------------------------------
// How often he opens the app
// ---------------------------------------------------------------------------------------------------------------

/** What he has done himself today and yesterday, as one number: ticks, a timer that runs, bites for his pet. */
export function deeds(state, now) {
  const t = appDay(state, toDate(now));
  let n = (state.timer ? 1 : 0) + state.pet.bites;
  for (const day of [t, addDays(t, -1)]) {
    for (const list of Object.values((state.days[day] || EMPTY_DAY).ticks)) n += list.filter((x) => x.by === 'child' && !x.auto).length;
  }
  return n;
}

/**
 * He has opened the app himself. When he does something in it (`useful`) that is all. Just to look, the first FREE_OPENS of a day are free; each one after that costs a coin. With an empty
 * wallet it is free as well: he can always come in to earn.
 * -> { ok, events: [], n, day, charged, ledgerId, useful }
 */
export function countOpen(state, { useful, now } = {}) {
  const at = toDate(now);
  const day = appDay(state, at);
  for (const list of [state.opens, state.useful]) for (const k of Object.keys(list)) if (diffDays(day, k) >= OPEN_DAYS) delete list[k];
  if (useful) {
    state.useful[day] = (state.useful[day] || 0) + 1;
    return done([], { n: state.useful[day], day, charged: 0, ledgerId: null, useful: true });
  }
  const n = (state.opens[day] || 0) + 1;
  state.opens[day] = n;
  const charged = n > FREE_OPENS && balanceOf(state) >= OPEN_PRICE ? OPEN_PRICE : 0;
  const entry = charged ? addEntry(state, {
    at: iso(at), day, type: 'spend', amount: -charged, by: 'app', sub: 'open', name: 'Opened the app', reason: String(n),
  }) : null;
  return done([], { n, day, charged, ledgerId: entry ? entry.id : null, useful: false });
}

function giveBackOpen(state, entry, at) {
  entry.hidden = true;
  addEntry(state, { at: iso(at), day: entry.day, type: 'refund', amount: -entry.amount, by: 'app', sub: 'open', ref: entry.id, name: entry.name, hidden: true });
}

/** The coins that opening the app has cost since a moment, newest first. */
function openCharges(state, since) {
  return state.ledger.filter((e) => e.type === 'spend' && e.sub === 'open' && !e.hidden && e.at >= since).reverse();
}
function openCoins(state, since) {
  return openCharges(state, since).reduce((n, e) => n - e.amount, 0);
}

/** It was a grown-up after all, or it turned out useful: the opening is not counted, and the coin goes back. */
export function uncountOpen(state, { day, ledgerId, useful, now } = {}) {
  const list = useful ? state.useful : state.opens;
  if (!list[day]) return no('no-entry');
  list[day] -= 1;
  if (!list[day]) delete list[day];
  const entry = entryById(state, ledgerId);
  if (entry && entry.sub === 'open' && !entry.hidden) giveBackOpen(state, entry, toDate(now));
  return done([]);
}

/** { n: just to look, useful, free, price } for one day. */
export function opensOn(state, day) {
  return { n: (state.opens && state.opens[day]) || 0, useful: (state.useful && state.useful[day]) || 0, free: FREE_OPENS, price: OPEN_PRICE };
}

function loggedDay(entry) {
  try { return dayKey(entry.at); } catch { return entry.day; }
}

/**
 * "Undo this entry" by a grown-up, within 7 days, with a reason (the id of one of CORRECTION_REASONS, or typed words).
 * Takes back that task's coins only, never more than he has in his wallet and his pot, and removes the tick so the card is to-do
 * again. It never touches bonuses, suns or lifetime coins, and it shows in his history with the reason.
 */
export function correctEntry(state, { ledgerId, reason, now } = {}) {
  const at = toDate(now);
  const entry = entryById(state, ledgerId);
  if (!entry) return no('no-entry');
  if (entry.type !== 'earn') return no('not-correctable');
  if (isReversed(state, entry.id)) return no('already-corrected');
  const t = appDay(state, at);
  if (diffDays(t, loggedDay(entry)) > PARENT_DAYS && diffDays(t, entry.day) > PARENT_DAYS) return no('too-old');
  const chip = CORRECTION_REASONS.find((r) => r.id === reason);
  const text = chip ? chip.text : cleanText(reason, LIMITS.reason);
  if (!text) return no('need-reason');
  coverFromPot(state, entry.amount, 'parent', at);
  const amount = Math.max(0, Math.min(entry.amount, balanceOf(state)));
  const made = addEntry(state, {
    at: iso(at), day: entry.day, type: 'correction', amount: -amount, taskId: entry.taskId, tickId: entry.tickId,
    ref: entry.id, reason: text, by: 'parent', away: true, name: entry.name, reasonId: chip ? chip.id : null,
  });
  const found = findTick(state, entry.tickId);
  if (found) removeTick(state, found);
  return done(finish(state, at, [], true), { amount, ledgerId: made.id });
}

/** A star can be changed for 7 days, counted from the day the tick was for or the day it was made. */
function howWindowOpen(today, found) {
  return diffDays(today, found.day) <= PARENT_DAYS || diffDays(today, loggedDay(found.tick)) <= PARENT_DAYS;
}

/** Entries a grown-up can still correct: coins earned for a task in the last 7 days, newest first. */
export function correctableList(state, now) {
  const t = appDay(state, toDate(now));
  const reversed = new Set(state.ledger.filter((e) => (e.type === 'undo' || e.type === 'correction') && e.ref).map((e) => e.ref));
  const out = [];
  for (let i = state.ledger.length - 1; i >= 0; i -= 1) {
    const e = state.ledger[i];
    if (e.type !== 'earn' || reversed.has(e.id)) continue;
    if (diffDays(t, loggedDay(e)) > PARENT_DAYS && diffDays(t, e.day) > PARENT_DAYS) continue;
    const task = findTask(state, e.taskId);
    const found = findTick(state, e.tickId);
    out.push({
      ledgerId: e.id, tickId: e.tickId, taskId: e.taskId, day: e.day, at: e.at, amount: e.amount,
      name: e.name || nameOf(state, task), icon: task ? task.icon : '⭐',
      how: found ? found.tick.how : null,
      canSetHow: !!(found && task && task.kind === 'must' && howWindowOpen(t, found)),
    });
  }
  return out;
}

/**
 * A grown-up changes a star to a tick, or back, within 7 days. Coins never move. His history shows "Changed to 'with a reminder' by a grown-up".
 */
export function setHow(state, { tickId, how, now } = {}) {
  const at = toDate(now);
  if (how !== 'solo' && how !== 'reminded') return no('bad-how');
  const found = findTick(state, tickId);
  if (!found) return no('no-tick');
  const task = findTask(state, found.taskId);
  if (!task || task.kind !== 'must') return no('not-allowed');
  if (!howWindowOpen(appDay(state, at), found)) return no('too-old');
  if (found.tick.how === how) return done([], { changed: false });
  found.tick.how = how;
  addEntry(state, {
    at: iso(at), day: found.day, type: 'note', amount: 0, sub: 'how', taskId: found.taskId, tickId,
    reason: how === 'reminded' ? "Changed to 'with a reminder' by a grown-up" : "Changed to 'by myself' by a grown-up",
    by: 'parent', away: false, name: nameOf(state, task),
  });
  return done(finish(state, at, [], true), { changed: true });
}

/** Marks one of the last 14 days as a rest day (illness, travel, flat battery) so a run carries on, or unmarks it. */
export function setRestDay(state, { day, on, now } = {}) {
  const at = toDate(now);
  const t = appDay(state, at);
  if (!isDayKey(day)) return no('bad-day');
  if (day > t) return no('future-day');
  if (diffDays(t, day) > REST_DAYS_BACK) return fail('too-old', 'That is more than 14 days ago.');
  const wanted = on !== false;
  if (!wanted && !state.days[day]) return done([], { day, restDay: false });
  const d = getDay(state, day, true);
  d.restDay = wanted;
  return done(finish(state, at, [], true), { day, restDay: d.restDay });
}

// ---------------------------------------------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------------------------------------------

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normRepeat(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.type === 'daily') return { type: 'daily' };
  if (r.type === 'weekdays') {
    if (!Array.isArray(r.days)) return null;
    const days = [...new Set(r.days.map((x) => Math.round(Number(x))).filter((x) => x >= 0 && x <= 6))];
    return days.length ? { type: 'weekdays', days } : null;
  }
  if (r.type === 'once') return isDayKey(r.date) ? { type: 'once', date: r.date } : null;
  return null;
}

function normTimer(tm, kind) {
  if (kind === 'focus') return { type: 'focus' };
  if (!tm || typeof tm !== 'object') return null;
  if (tm.type === 'none') return { type: 'none' };
  if (tm.type === 'brush') return { type: 'brush', seconds: clampInt(tm.seconds, 30, 600, 120) };
  if (tm.type === 'music') {
    const fullMinutes = clampInt(tm.fullMinutes, 5, 20, 10);
    const miniMinutes = clampInt(tm.miniMinutes, 1, fullMinutes, Math.min(5, fullMinutes));
    return { type: 'music', fullMinutes, miniMinutes, miniCoins: fixCoins(tm.miniCoins) };
  }
  return null;
}

function textList(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  return value.map((x) => cleanText(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

/**
 * Copies the fields of `src` that are present onto `task`, cleaning each one. Coins are handled by the caller.
 * Returns an error code when a field cannot be used, otherwise null.
 */
function applyTaskFields(task, src) {
  const has = (k) => Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined;
  if (has('name')) {
    const name = cleanText(src.name, LIMITS.taskName);
    if (!name) return 'need-name';
    task.name = name;
  }
  if (has('icon')) task.icon = cleanText(src.icon, LIMITS.icon) || task.icon || '⭐';
  if (has('kind') && src.kind !== task.kind) {
    if (task.kind === 'focus' || src.kind === 'focus') return 'bad-task';
    if (src.kind !== 'must' && src.kind !== 'fun') return 'bad-task';
    task.kind = src.kind;
  }
  if (has('block')) {
    if (!BLOCK_IDS.includes(src.block)) return 'bad-task';
    task.block = src.block;
  }
  if (has('repeat')) {
    const r = normRepeat(src.repeat);
    if (!r) return 'bad-repeat';
    task.repeat = r;
  }
  for (const k of ['schoolOnly', 'schoolNext', 'allowNoneSet', 'nextDayOnly']) if (has(k)) task[k] = !!src[k];
  if (has('mode')) {
    if (src.mode !== 'trust' && src.mode !== 'check') return 'bad-task';
    task.mode = src.mode;
  }
  if (has('timer')) {
    const tm = normTimer(src.timer, task.kind);
    if (!tm) return 'bad-task';
    task.timer = tm;
  }
  if (has('steps')) task.steps = clampInt(src.steps, 0, 6, 0);
  if (has('stepLabels')) task.stepLabels = textList(src.stepLabels, 6, LIMITS.stepLabel);
  if (has('jobs')) task.jobs = textList(src.jobs, 5, LIMITS.job);
  if (has('doneMeans')) task.doneMeans = cleanText(src.doneMeans, LIMITS.line);
  if (has('why')) task.why = cleanText(src.why, LIMITS.line);
  if (has('ask')) task.ask = cleanText(src.ask, LIMITS.line);
  if (has('past')) task.past = cleanText(src.past, LIMITS.line);
  if (has('note')) task.note = cleanText(src.note, LIMITS.note);
  settleTask(task);
  return null;
}

/** Keeps a task's fields consistent with its kind. */
function settleTask(task) {
  if (task.kind === 'focus') {
    task.timer = { type: 'focus' };
    task.mode = 'trust';
    task.nextDayOnly = false;
    task.allowNoneSet = false;
    task.steps = 0;
  } else {
    if (!task.timer || task.timer.type === 'focus') task.timer = { type: 'none' };
    if (task.kind === 'fun') {
      task.mode = 'trust';
      task.allowNoneSet = false;
    }
  }
  if (task.timer.type === 'music') task.timer.miniCoins = Math.min(fixCoins(task.timer.miniCoins), fixCoins(task.coins));
  if (!Array.isArray(task.stepLabels)) task.stepLabels = [];
  if (task.stepLabels.length > task.steps) task.stepLabels = task.stepLabels.slice(0, task.steps);
  if (!Array.isArray(task.jobs)) task.jobs = [];
}

/**
 * Adds a task (no id, or an id the list does not have) or changes one. Everything shows at once, except a change to
 * the coins of a task that existed before today: that starts tomorrow (coinsNext, coinsNextFrom). Before setup is
 * finished everything is immediate. Coins are raised to at least 10 and to a multiple of 5.
 * -> { ok, events: [], task, notes, coinsFrom }  (coinsFrom: the day a coin change starts, or null)
 */
export function saveTask(state, { task: src, now } = {}) {
  const at = toDate(now);
  if (!src || typeof src !== 'object') return no('bad-task');
  const t = appDay(state, at);
  const notes = [];
  const existing = src.id ? findTask(state, src.id) : null;
  const hasCoins = src.coins !== undefined && src.coins !== null;
  const coins = hasCoins ? fixCoins(src.coins) : null;
  if (hasCoins && coins !== Number(src.coins)) {
    notes.push(`Coins set to ${coins}: every task pays 10 or more, in steps of 5.`);
  }

  if (!existing) {
    const made = blankTask();
    made.coins = coins === null ? MIN_COINS : coins;
    const err = applyTaskFields(made, src);
    if (err) return no(err);
    if (!made.name) return no('need-name');
    made.id = `c${String(nextId(state, '', 4))}`;
    made.custom = true;
    made.active = src.active !== false;
    made.createdOn = t;
    made.activeFrom = made.active ? t : null;
    made.stage = 'earning';
    made.graduatedOn = null;
    made.order = state.tasks.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1;
    settleTask(made);
    state.tasks.push(made);
    return done([], { task: made, notes, coinsFrom: null, created: true });
  }

  const draft = JSON.parse(JSON.stringify(existing));
  const err = applyTaskFields(draft, src);
  if (err) return no(err);
  // `coins` in the patch is the price going forward (what the form shows: coinsNext when a change is waiting,
  // otherwise coins). The same number again changes nothing; the current price cancels a waiting change.
  let coinsFrom = draft.coinsNextFrom || null;
  const waiting = draft.coinsNext !== null && draft.coinsNext !== undefined;
  const forward = waiting ? draft.coinsNext : draft.coins;
  if (coins !== null && coins !== forward) {
    const immediate = !state.meta.setupDone || !existing.createdOn || existing.createdOn >= t;
    if (coins === draft.coins || immediate) {
      draft.coins = coins;
      draft.coinsNext = null;
      draft.coinsNextFrom = null;
      coinsFrom = null;
    } else {
      draft.coinsNext = coins;
      draft.coinsNextFrom = addDays(t, 1);
      coinsFrom = draft.coinsNextFrom;
    }
  }
  if (src.active !== undefined) {
    const on = !!src.active;
    switchTask(draft, on, t);
  }
  settleTask(draft);
  // His questions and praise say what the card was called: under a new name they are made from that name.
  if (draft.name !== existing.name) {
    if (src.ask === undefined) draft.ask = '';
    if (src.past === undefined) draft.past = '';
  }
  if (state.timer && state.timer.taskId === existing.id && draft.timer.type !== state.timer.type) state.timer = null;
  Object.assign(existing, draft);
  if (!draft.offOn) delete existing.offOn;
  settleToday(state, at);
  return done([], { task: existing, notes, coinsFrom, created: false });
}

/** Off and on again on the same day is a slip of the finger: the task goes on as if nothing had happened. */
function switchTask(task, on, day) {
  if (!on && task.active) task.offOn = day;
  if (on && !task.active) {
    if (task.offOn !== day) task.activeFrom = day;
    delete task.offOn;
  }
  task.active = on;
}

/** Switches a task on or off. Switching on takes effect today; ticks already made stay. */
export function setTaskActive(state, { taskId, active, now } = {}) {
  const at = toDate(now);
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  const on = !!active;
  if (on && task.stage === 'graduated') return no('graduated');
  switchTask(task, on, appDay(state, at));
  settleToday(state, at);
  return done([], { task });
}

/** Moves a task one place up or down in the card order. dir: 'up' | 'down' (or -1 | 1). */
export function moveTask(state, { taskId, dir } = {}) {
  const list = tasksInOrder(state);
  const index = list.findIndex((x) => x.id === taskId);
  if (index < 0) return no('no-task');
  const step = dir === 'up' || dir === -1 ? -1 : 1;
  const other = index + step;
  if (other >= 0 && other < list.length) {
    const tmp = list[index];
    list[index] = list[other];
    list[other] = tmp;
  }
  list.forEach((x, i) => { x.order = i + 1; });
  state.tasks.sort((a, b) => a.order - b.order);           // kept in the order it is saved in
  return done([], { order: list.map((x) => x.id) });
}

/**
 * Retires a task to "Things I just do": its stage becomes 'graduated', it leaves the paid list, and the 100-coin
 * gift is paid once (key graduation:<taskId>).
 */
export function graduateTask(state, { taskId, now } = {}) {
  const at = toDate(now);
  const task = findTask(state, taskId);
  if (!task) return no('no-task');
  if (task.kind === 'focus') return no('not-allowed');
  if (task.stage === 'graduated') return no('graduated');
  const t = appDay(state, at);
  task.stage = 'graduated';
  task.graduatedOn = t;
  const name = nameOf(state, task);
  const events = [{ type: 'graduated', taskId, name }];
  const key = `graduation:${taskId}`;
  if (!bonusActive(state, key)) {
    events.push(payBonus(state, {
      sub: 'graduation', key, amount: GRADUATION_BONUS, day: t, at, away: true, taskId, name, by: 'parent',
      reason: `${name} is now something you just do`,
    }));
  }
  settleToday(state, at);
  return done(finish(state, at, events, true), { task });
}

// ---------------------------------------------------------------------------------------------------------------
// Settings and setup
// ---------------------------------------------------------------------------------------------------------------

const WAKE_RANGE = [5 * 60, 10 * 60];
const LIGHTS_RANGE = [18 * 60, 23 * 60];
const FOCUS_MINUTES = [15, 20, 25, 30];
const LOOK_SECONDS = [20, 30, 60];

function normDays(value) {
  if (!Array.isArray(value)) return null;
  return [...new Set(value.map((x) => Math.round(Number(x))).filter((x) => x >= 0 && x <= 6))].sort((a, b) => a - b);
}

/**
 * Changes settings. `patch` may hold any of: childName, friendName, wake, lightsOut, schoolDays, schoolHoliday,
 * sunnyThreshold (2 to 5), autoApprove, goodnight, focus { minutes 15|20|25|30, lookSeconds 20|30|60, paidPerDay 1..6 },
 * sound, reduceMotion, petHunger, theme, chess (his names on Lichess), and useDeviceDate: true (a grown-up accepts the device date after the clock looked odd).
 * Nothing is changed when any value is not valid.
 */
export function saveSettings(state, { patch, now } = {}) {
  const at = toDate(now);
  if (!patch || typeof patch !== 'object') return no('bad-setting');
  const bad = (message) => fail('bad-setting', message);
  const next = {};
  let focus = null;
  for (const key of Object.keys(patch)) {
    const v = patch[key];
    if (v === undefined) continue;
    if (key === 'childName') next.childName = cleanText(v, LIMITS.childName);
    else if (key === 'friendName') next.friendName = cleanText(v, LIMITS.friendName);
    else if (key === 'wake') {
      const m = hm(v);
      if (Number.isNaN(m) || m < WAKE_RANGE[0] || m > WAKE_RANGE[1]) return bad('Wake-up time must be between 05:00 and 10:00.');
      next.wake = fmtHm(m);
    } else if (key === 'lightsOut') {
      const m = hm(v);
      if (Number.isNaN(m) || m < LIGHTS_RANGE[0] || m > LIGHTS_RANGE[1]) return bad('Lights-out must be between 18:00 and 23:00.');
      next.lightsOut = fmtHm(m);
    } else if (key === 'schoolDays') {
      const days = normDays(v);
      if (!days) return bad('School days must be a list of weekdays.');
      next.schoolDays = days;
    } else if (key === 'schoolHoliday' || key === 'autoApprove' || key === 'goodnight' || key === 'sound' || key === 'reduceMotion' || key === 'petHunger') {
      next[key] = !!v;
    } else if (key === 'sunnyThreshold') {
      const n = Math.round(Number(v));
      if (!(n >= 2 && n <= 5)) return bad('A sunny day needs 2 to 5 tasks.');
      next.sunnyThreshold = n;
    } else if (key === 'focus') {
      if (!v || typeof v !== 'object') return bad('The eye-break settings are not valid.');
      focus = { ...state.settings.focus };
      if (v.minutes !== undefined) {
        if (!FOCUS_MINUTES.includes(Number(v.minutes))) return bad('Focus time is 15, 20, 25 or 30 minutes.');
        focus.minutes = Number(v.minutes);
      }
      if (v.lookSeconds !== undefined) {
        if (!LOOK_SECONDS.includes(Number(v.lookSeconds))) return bad('The far-look is 20, 30 or 60 seconds.');
        focus.lookSeconds = Number(v.lookSeconds);
      }
      if (v.paidPerDay !== undefined) {
        const n = Math.round(Number(v.paidPerDay));
        if (!(n >= 1 && n <= 6)) return bad('Paid eye breaks are 1 to 6 a day.');
        focus.paidPerDay = n;
      }
    } else if (key === 'chess') {
      const names = namesOf(v);
      if (!names) return bad('Type his name on Lichess, as in lichess.org/@/name. More than one: put a comma between them.');
      const had = state.settings.chess;
      // Games from before it was switched on do not count, or a week of them would be paid at once.
      next.chess = names.length ? { names, from: had ? had.from : appDay(state, at) } : null;
    } else if (key === 'theme') {
      if (!THEMES.some((th) => th.id === v)) return bad('Pick one of the three themes.');
      next.theme = v;
    }
  }
  const day = appDay(state, at);
  const was = state.settings;
  if (next.schoolHoliday === true && !was.schoolHoliday) next.holidaySince = day;
  if (next.schoolHoliday === false && was.schoolHoliday) {
    const last = addDays(day, -1);
    // On since before the app wrote the day down: then all of it, which is what Week has shown until now.
    const from = was.holidaySince || state.meta.setupOn || dayKey(state.meta.createdAt);
    if (from <= last) next.holidays = [...(was.holidays || []), [from, last]].slice(-20);
    delete was.holidaySince;
  }
  Object.assign(state.settings, next);
  if (next.chess === null) delete state.settings.chess;
  if (focus) state.settings.focus = focus;
  if (patch.useDeviceDate === true) {
    state.meta.lastSeenDay = dayKey(at);
    state.meta.clockOdd = false;
    // What the savings pot grew in weeks that have not come yet goes again, as far as it is still in there.
    for (const e of state.ledger.filter((x) => x.type === 'pot' && x.sub === 'grow' && x.day > state.meta.lastSeenDay).reverse()) {
      if (potOf(state) >= e.pot) state.ledger.splice(state.ledger.indexOf(e), 1);
    }
  }
  if (state.meta.setupDone) settleToday(state, at);
  return done([], { settings: state.settings });
}

/**
 * Ends the setup wizard. Sets the names, times and school days; switches on the task list (gentle: true for the six
 * "Gentle start" cards, false for the ten named cards, left out to keep the switches as they are; or tasksOn: [ids]);
 * prices the untouched default rewards for the typical day; and starts every task today.
 * rewardsOff: [reward ids] to leave off the starter shop.
 */
export function finishSetup(state, { childName, friendName, wake, lightsOut, schoolDays, gentle, tasksOn, rewardsOff, now } = {}) {
  const at = toDate(now);
  if (state.meta.setupDone) return no('already-setup');
  const res = saveSettings(state, { patch: { childName, friendName, wake, lightsOut, schoolDays }, now: at });
  if (!res.ok) return res;
  const t = appDay(state, at);

  let on = null;
  if (Array.isArray(tasksOn)) on = tasksOn;
  else if (gentle === true) on = GENTLE_TASKS;
  else if (gentle === false) on = NAMED_TASKS;
  for (const task of state.tasks) {
    if (on && !task.custom) task.active = on.includes(task.id);
    if (task.coinsNext !== null && task.coinsNext !== undefined) task.coins = fixCoins(task.coinsNext);
    task.coinsNext = null;
    task.coinsNextFrom = null;
    task.createdOn = t;
    task.activeFrom = task.active ? t : null;
  }

  state.meta.setupOn = t;
  const typical = typicalDay(state, at);
  const base = defaultRewards(100);
  const scaled = defaultRewards(typical);
  for (const r of state.shop.rewards) {
    const b = base.find((x) => x.id === r.id);
    const s = scaled.find((x) => x.id === r.id);
    if (b && s && r.shelf !== 'hat' && r.price === b.price) r.price = s.price;
    if (Array.isArray(rewardsOff) && rewardsOff.includes(r.id)) r.active = false;
  }
  if (state.shop.goalRewardId) {
    const g = state.shop.rewards.find((r) => r.id === state.shop.goalRewardId);
    if (!g || !g.active) state.shop.goalRewardId = null;
  }

  state.meta.setupDone = true;
  state.meta.lastSeenDay = t;
  state.meta.clockOdd = false;
  state.meta.deliveredSeq = state.meta.seq;
  state.meta.awayEvents = [];
  return done([], { typical, day: t });
}

/**
 * What finishSetup would give, without changing anything: for step 4 of the wizard ("Starter shop").
 * -> { typical, tasksOn: [ids], rewards: [{ ...reward, price, estimate }] }
 * Takes the same `gentle` / `tasksOn` choice as finishSetup.
 */
export function setupPreview(state, { gentle, tasksOn, now } = {}) {
  const at = toDate(now);
  const copy = {
    meta: { ...state.meta },
    settings: state.settings,
    tasks: state.tasks.map((task) => ({ ...task })),
    ledger: [],
    days: {},
  };
  let on = null;
  if (Array.isArray(tasksOn)) on = tasksOn;
  else if (gentle === true) on = GENTLE_TASKS;
  else if (gentle === false) on = NAMED_TASKS;
  for (const task of copy.tasks) if (on && !task.custom) task.active = on.includes(task.id);
  const typical = typicalDay(copy, at);
  const base = defaultRewards(100);
  const scaled = defaultRewards(typical);
  const rewards = state.shop.rewards.map((r) => {
    const b = base.find((x) => x.id === r.id);
    const sc = scaled.find((x) => x.id === r.id);
    const price = b && sc && r.shelf !== 'hat' && r.price === b.price ? sc.price : r.price;
    return { ...r, price, estimate: estimate(price, typical) };
  });
  return { typical, tasksOn: copy.tasks.filter((task) => task.active).map((task) => task.id), rewards };
}

/** The child's welcome is over (starter picked, theme and goal chosen). */
export function finishWelcome(state) {
  state.meta.welcomeDone = true;
  return done([]);
}

/** "Start fresh": everything on this device is replaced by a brand-new state, in place. Setup runs again. */
export function startFresh(state, { now } = {}) {
  const fresh = createState(toDate(now));
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh);
  return done([]);
}

// ---------------------------------------------------------------------------------------------------------------
// History and delivery
// ---------------------------------------------------------------------------------------------------------------

function entryLine(state, e) {
  const task = e.taskId ? findTask(state, e.taskId) : null;
  const name = e.name || nameOf(state, task);
  const icon = task ? task.icon : '⭐';
  if (e.type === 'earn') {
    const mini = e.variant === 'mini' ? ' (mini)' : '';
    if (e.sub === 'approved') return { icon, kind: 'approved', text: `${name}: checked by a grown-up` };
    if (e.sub === 'auto') return { icon, kind: 'auto', text: `${name}: your coins have landed` };
    if (e.sub === 'lichess') return { icon, kind: 'auto', text: `${name}: I saw your game on Lichess` };
    if (e.sub === 'added') return { icon, kind: 'added', text: `${name}: Added by a grown-up` };
    if (e.sub === 'goodnight') return { icon, kind: 'mini', text: `${name}${mini}: saved at Goodnight` };
    return { icon, kind: 'earn', text: `${name}${mini}` };
  }
  if (e.type === 'bonus') {
    // Paid until December 2026.
    if (e.sub === 'captain') return { icon: '🧢', kind: 'bonus', text: `Captain bonus: ${e.reason || 'stars by myself'}` };
    if (e.sub === 'allDone') return { icon: '🎉', kind: 'bonus', text: 'All done bonus: every must-do ticked' };
    if (e.sub === 'sunChest') return { icon: '🌞', kind: 'bonus', text: `Sun chest: ${e.reason || 'sunny days'}` };
    if (e.sub === 'graduation') return { icon: '🏅', kind: 'bonus', text: `Graduation gift: ${e.reason || name}` };
    return { icon: '🎁', kind: 'bonus', text: `Surprise from a grown-up: ${e.reason || 'well done'}` };
  }
  if (e.type === 'pot') {
    if (e.sub === 'grow') return { icon: '🌱', kind: 'pot', text: `My savings pot grew by ${fmtCoins(e.pot)} coins` };
    return { icon: '🐷', kind: 'pot', text: e.amount < 0 ? 'Into my savings pot' : 'Out of my savings pot' };
  }
  if (e.type === 'gift') return { icon: '🎁', kind: 'gift', text: `Coins from a grown-up${e.reason ? `: ${e.reason}` : ''}` };
  if (e.type === 'spend') {
    if (e.sub === 'open') return { icon: '📱', kind: 'open', text: `Opened the app (number ${e.reason || ''} that day)` };
    if (e.hatId) return { icon: '🎩', kind: 'hat', text: `Hat: ${name}` };
    if (e.foodId) return { icon: (FOODS.find((f) => f.id === e.foodId) || FOODS[0]).icon, kind: 'food', text: `Food: ${name}` };
    const trip = TRIPS.find((x) => x.id === tripOf(e));
    if (trip) return { icon: trip.icon, kind: 'pet', text: `A trip for my pet: ${trip.name}` };
    if (e.itemId) return { icon: '🐾', kind: 'pet', text: `For my pet: ${name}` };
    return { icon: '🎟️', kind: 'ticket', text: `Ticket: ${name}` };
  }
  if (e.type === 'refund') {
    const who = e.by === 'parent' ? ' by a grown-up' : '';
    return { icon: '↩️', kind: 'refund', text: `Handed back${who}: ${name}${e.reason ? ` (${e.reason})` : ''}` };
  }
  if (e.type === 'correction') {
    return { icon: '✏️', kind: 'correction', text: `Grown-up correction: ${name}. ${e.reason || 'Changed by a grown-up'}` };
  }
  if (e.type === 'note' && GOAL_NOTES.includes(e.sub)) {
    if (e.sub === 'month') return { icon: '📅', kind: 'goal', text: monthOfKey(state, e.key) || 'A new month for your goals.' };
    const goal = goalOfKey(state, e.key);
    // A grown-up's own words about the step go with it: "You worked hard on the slow part."
    const words = noteOfKey(state, e.key);
    const what = `${e.reason ? ` ${e.reason}` : ''}${words ? `. ${words}` : ''}`;
    if (e.sub === 'count') return { icon: goal ? goal.icon : '🎯', kind: 'goal', text: `${e.name || 'My goal'}:${what}!` };
    return { icon: goal ? goal.icon : '🎯', kind: 'goal', text: e.sub === 'goal' ? `${e.name || 'My goal'}: every step is done!${what}` : `${e.name || 'My goal'}: a step is done.${what}` };
  }
  if (e.type === 'note') {
    if (e.sub === 'notYet') {
      return { icon: '⏳', kind: 'notYet', text: `${name}: not yet. No coins this time.${e.reason ? ` "${e.reason}"` : ''}` };
    }
    return { icon: '✏️', kind: 'note', text: `${name}: ${e.reason || 'Changed by a grown-up'}` };
  }
  return { icon: '↩️', kind: 'undo', text: `Undone: ${name}` };
}

/**
 * His coin history, newest first, as plain lines: { id, at, day, icon, text, amount, type, sub }.
 * Hidden pairs (his own "Oops, undo") are left out. `limit` defaults to 100.
 */
export function history(state, { limit } = {}) {
  const max = Number(limit) > 0 ? Math.round(Number(limit)) : 100;
  const out = [];
  for (let i = state.ledger.length - 1; i >= 0 && out.length < max; i -= 1) {
    const e = state.ledger[i];
    if (e.hidden || e.type === 'undo' || (e.type === 'note' && GOAL_NOTES.includes(e.sub))) continue;      // a step of a goal is not about coins
    const line = entryLine(state, e);
    out.push({ id: e.id, at: e.at, day: e.day, icon: line.icon, text: line.text, amount: e.amount, type: e.type, sub: e.sub || null });
  }
  return out;
}

/** What the days before the history add up to, for the end of the list: { before, earned, text }, or null. */
export function earlierCoins(state) {
  const a = state.archive;
  if (!a) return null;
  return { before: a.before, earned: a.lifetime, text: `Before ${dayLabel(a.before)} ${a.before.slice(0, 4)}: ${fmtCoins(a.lifetime)} coins earned` };
}

/**
 * What arrived while he was away, oldest first: homework a grown-up checked (or that landed by itself), surprise
 * bonuses, ticks a grown-up added, corrections, hand-backs by a grown-up and "not yet".
 * -> { count, coins, items: [{ id, kind, icon, text, amount, taskId, day, reason }], events: [...] }
 * `events` is ready for app.celebrate(). Call markDelivered(state) once it has been shown.
 */
export function delivery(state) {
  const since = Number(state.meta.deliveredSeq) || 0;
  const late = new Set(state.meta.late || []);            // came from another device, with an id from before that
  const todayKey = state.meta.lastSeenDay;
  const items = [];
  const events = [];
  let coins = 0;
  const told = new Set();
  for (const e of state.ledger) {
    if (!e.away || e.hidden || (seqOf(e.id) <= since && !late.has(e.id))) continue;
    // Two devices that both noticed the same step or the same count tell it once.
    if (e.type === 'note' && GOAL_NOTES.includes(e.sub) && e.key) {
      if (told.has(e.key)) continue;
      told.add(e.key);
    }
    const line = entryLine(state, e);
    let text = line.text;
    if (e.type === 'note' && e.sub === 'notYet') {
      const name = e.name || nameOf(state, findTask(state, e.taskId));
      if (todayKey && e.day === todayKey) text = `${name}: not yet. Have another go.`;
      else if (todayKey && e.day === addDays(todayKey, -1)) text = `${name} from yesterday: not yet. No coins this time.`;
      else text = `${name} from ${weekdayName(e.day, true)}: not yet. No coins this time.`;
      if (e.reason) text += ` "${e.reason}"`;
    }
    items.push({ id: e.id, kind: line.kind, icon: line.icon, text, amount: e.amount, taskId: e.taskId, day: e.day, reason: e.reason || null });
    coins += e.amount;
    if (e.type === 'earn' && e.amount > 0) {
      events.push({ type: 'earn', amount: e.amount, taskId: e.taskId, tickId: e.tickId, how: null, variant: e.variant || null, quiet: false, day: e.day, name: e.name, text });
    } else if (e.type === 'bonus' && e.amount > 0) {
      events.push({ type: 'bonus', sub: e.sub, amount: e.amount, key: e.key, day: e.day, reason: e.reason || null, ledgerId: e.id, text });
    }
  }
  const extra = Array.isArray(state.meta.awayEvents) ? state.meta.awayEvents : [];
  for (const ev of extra) events.push({ ...ev });
  return { count: items.length, coins, items, events };
}

/** The delivery has been shown: nothing in it will be delivered again. */
export function markDelivered(state) {
  state.meta.deliveredSeq = Number(state.meta.seq) || 0;
  state.meta.awayEvents = [];
  if (state.meta.late) state.meta.late = [];
  return done([]);
}

// ---------------------------------------------------------------------------------------------------------------
// The Today screen
// ---------------------------------------------------------------------------------------------------------------

function skipInfo(skip) {
  if (!skip) return null;
  const r = SKIP_REASONS.find((x) => x.id === skip.reason);
  return { reason: skip.reason, label: r ? r.label : 'Not today', icon: r ? r.icon : '🍃', at: skip.at };
}

function minutesOfDate(at) {
  return at.getHours() * 60 + at.getMinutes();
}

/**
 * Everything the Today screen needs for one day. The screen never re-derives a rule.
 * Works for past days too (the grown-ups' day repair uses card.canAdd).
 * { open: true }: a grown-up has opened the app, so timers can start during Goodnight too.
 */
export function dayView(state, day, now, { open, all } = {}) {
  const at = toDate(now);
  const t = appDay(state, at);
  const theDay = isDayKey(day) ? day : t;
  const isToday = theDay === t;
  const settings = state.settings;
  const d = state.days[theDay] || EMPTY_DAY;
  const balance = balanceOf(state);
  const tm = state.timer;
  const facts = dayFacts(state, theDay);
  const schoolDay = isSchoolDay(settings, theDay);
  const part = partAt(settings, at);
  const p = parts(settings);
  const goodnight = isGoodnight(settings, at);
  const lastNightOpen = theDay === addDays(t, -1) && at.getTime() < goodnightStart(settings, t).getTime();
  const parentCanAdd = theDay <= t && diffDays(t, theDay) <= PARENT_DAYS;

  const makeCard = (task) => {
    const ticks = d.ticks[task.id] || [];
    const tick = ticks[0] || null;
    const skip = d.skips[task.id] || null;
    const scheduled = isScheduled(state, task, theDay);
    const coins = coinsOn(task, theDay);
    let status = 'todo';
    if (tick) {
      if (tick.state === 'pending') status = 'pending';
      else if (tick.how === 'solo') status = 'solo';
      else if (tick.how === 'reminded') status = 'reminded';
      else status = 'done';
    } else if (skip) status = 'skipped';
    else if (task.nextDayOnly && isToday) status = 'nextDay';

    const timerType = task.timer ? task.timer.type : 'none';
    let timer = null;
    if (timerType === 'brush' || timerType === 'music') {
      const running = !!tm && tm.taskId === task.id;
      const elapsed = running ? Math.max(0, Math.floor((at.getTime() - new Date(tm.startedAt).getTime()) / 1000)) : 0;
      if (timerType === 'brush') {
        const seconds = Number(task.timer.seconds) || 120;
        timer = { type: 'brush', seconds, running, elapsed, finished: running && elapsed >= seconds };
      } else {
        const { full, mini } = musicLengths(task);
        timer = {
          type: 'music', fullMinutes: full / 60, miniMinutes: mini / 60, miniCoins: mini < full ? miniCoinsOn(task, theDay) : coins, fullCoins: coins,
          running, elapsed, miniReached: running && elapsed >= mini, fullReached: running && elapsed >= full,
          finished: running && elapsed >= mini,
        };
      }
    }
    const gate = scheduled ? childGate(state, task, theDay, at) : 'not-scheduled';
    const open = !tick && !skip && !gate;
    const needsTimer = open && isToday && !!timer && !timer.finished;
    let undo = null;
    if (tick && tick.by === 'child' && !tick.auto) {
      const cost = undoCost(state, { tick, day: theDay, taskId: task.id }).total;
      undo = {
        tickId: tick.id, amount: cost,
        until: iso(new Date(new Date(tick.at).getTime() + UNDO_MINUTES * 60000)),
        offered: undoWindow(tick, at) && balance + openCoins(state, tick.at) + potOf(state) >= cost,
      };
    }
    return {
      taskId: task.id, task, name: nameOf(state, task), icon: task.icon, kind: task.kind, block: task.block, mode: task.mode,
      coins, paid: tick ? tick.coins : null, status, scheduled,
      tick, tickId: tick ? tick.id : null, how: tick ? tick.how : null, variant: tick ? tick.variant : null,
      job: tick ? tick.job : null, by: tick ? tick.by : null, ledgerId: tick ? tick.ledgerId : null,
      canTick: open && !needsTimer, needsTimer, blocked: tick || skip ? null : gate,
      undo,
      skip: skipInfo(skip), canSkip: open && isToday, canUnskip: !!skip && (isToday || lastNightOpen),
      allowNoneSet: !!task.allowNoneSet,
      nextDay: status === 'nextDay',
      steps: task.steps > 0
        ? { total: task.steps, done: Math.min(task.steps, d.steps[task.id] || 0), labels: [...(task.stepLabels || [])] }
        : null,
      timer,
      doneMeans: task.doneMeans || '', why: task.why || '', note: task.note || '', jobs: [...(task.jobs || [])],
      canAdd: parentCanAdd && scheduled && !tick,
    };
  };

  // A card that comes after others is not there yet: he does not see it, a grown-up (all: true) does.
  const shown = tasksInOrder(state).filter((task) => (isScheduled(state, task, theDay) && (all || !isToday || !othersFirst(state, task, theDay))) || (d.ticks[task.id] || []).length > 0 || !!d.skips[task.id]);
  const cards = shown.filter((task) => task.kind === 'must').map(makeCard);
  const fun = shown.filter((task) => task.kind === 'fun').map(makeCard);

  let focus = null;
  const focusTask = shown.find((task) => task.kind === 'focus') || null;
  if (focusTask) {
    const fs = focusSettings(state);
    const sessions = (d.ticks[focusTask.id] || []).map((s, i) => ({ id: s.id, n: i + 1, at: s.at, paid: !!s.paid, activity: s.activity || null }));
    const paid = sessions.filter((s) => s.paid).length;
    const scheduled = isScheduled(state, focusTask, theDay);
    focus = {
      taskId: focusTask.id, task: focusTask, name: nameOf(state, focusTask), icon: focusTask.icon,
      coins: coinsOn(focusTask, theDay), scheduled,
      paid, extra: sessions.length - paid, cap: fs.paidPerDay, total: sessions.length,
      dots: Array.from({ length: fs.paidPerDay }, (_, i) => i < paid),
      coinsLeft: paid < fs.paidPerDay,
      running: !!tm && tm.type === 'focus',
      canStart: isToday && scheduled && (!goodnight || !!open),
      minutes: fs.minutes, lookSeconds: fs.lookSeconds,
      doneMeans: focusTask.doneMeans || '', why: focusTask.why || '',
      sessions,
    };
  }

  let tab = part;
  if (part === 'goodnight') tab = minutesOfDate(at) >= p.goodnight ? 'evening' : 'morning';
  const tabs = [
    { id: 'morning', label: 'Morning' },
    { id: 'afternoon', label: schoolDay ? 'After school' : 'Daytime' },
    { id: 'evening', label: 'Evening' },
  ].map((b) => {
    const list = cards.filter((c) => c.block === b.id || c.block === 'any');
    return { id: b.id, label: b.label, current: isToday && tab === b.id, cards: list, left: list.filter((c) => c.status === 'todo').length };
  });

  const slots = [];
  for (let i = 0; i < facts.threshold; i += 1) {
    const f = facts.fills[i];
    slots.push(f ? { filled: true, how: f.how, answer: f.answer, taskId: f.taskId, icon: f.icon } : { filled: false, how: null, answer: null, taskId: null, icon: null });
  }
  const stars = {
    threshold: facts.threshold, possible: facts.possible, filled: facts.filled,
    toGo: Math.max(0, facts.threshold - facts.filled), more: Math.max(0, facts.filled - facts.threshold),
    slots, fills: facts.fills,
  };

  const todo = cards.filter((c) => c.status === 'todo');
  // A must-do that comes after others is still to come, as long as there is something he can do to reach it.
  const toCome = isToday && !all && state.tasks.some((x) => x.kind === 'must' && othersFirst(state, x, theDay))
    && (fun.some((c) => c.status === 'todo') || (!!focus && focus.canStart && !focus.total));
  const forMorning = cards.filter((c) => c.status === 'nextDay');
  const current = tabs.find((x) => x.id === tab);
  const allDonePaid = bonusActive(state, `allDone:${theDay}`);

  const monday = mondayOf(theDay);
  const weekDays = [];
  let sunnyCount = 0;
  for (let i = 0; i < 7; i += 1) {
    const k = addDays(monday, i);
    const rec = state.days[k];
    const sunny = !!(rec && rec.sunny);
    if (sunny) sunnyCount += 1;
    weekDays.push({
      day: k, weekday: weekdayOf(k), label: weekdayName(k), letter: weekdayName(k).charAt(0),
      sunny, restDay: !!(rec && rec.restDay), isToday: k === t, isFuture: k > t,
    });
  }

  const companion = levelView(state, at).companion;

  return {
    day: theDay, today: t, isToday, weekday: weekdayOf(theDay), dayName: weekdayName(theDay, true), schoolDay,
    part, tab, goodnight, clockOdd: !!state.meta.clockOdd,
    childName: settings.childName || '',
    tabs, cards, fun, focus,
    stars,
    sunny: !!d.sunny,
    restDay: !!d.restDay,
    allDone: {
      paid: allDonePaid, complete: facts.allTicked,
      nothingLeft: cards.length > 0 && todo.length === 0 && !toCome,
      forMorning: forMorning.map((c) => ({ taskId: c.taskId, name: c.name, icon: c.icon })),
    },
    left: {
      count: todo.length, inTab: current ? current.left : 0,
      cards: todo.map((c) => ({ taskId: c.taskId, name: c.name, icon: c.icon, block: c.block })),
    },
    week: {
      monday, days: weekDays, sunnyCount,
      caption: sunnyCount === 0 ? '' : `${sunnyCount} sunny ${sunnyCount === 1 ? 'day' : 'days'} this week`,
    },
    wallet: { balance, pending: pendingOf(state), lifetime: lifetimeOf(state) },
    goal: goalView(state),
    companion,
    timerRunning: tm ? { taskId: tm.taskId, type: tm.type } : null,
  };
}

/**
 * The "Last night" strip: yesterday's evening cards (and the bedtime card) that have no answer yet.
 * It is open until tonight's Goodnight starts. Answer with completeTask({ taskId, day: view.day, how })
 * or skipTask({ taskId, day: view.day, reason: 'not-last-night' }).
 * `answered` lists what he answered here in the last 10 minutes, newest first, so a wrong tap can be put right:
 * undoTick({ tickId }) for a card he ticked, unskipTask({ taskId, day: view.day }) for "Not last night".
 */
export function lastNight(state, now) {
  const at = toDate(now);
  const t = appDay(state, at);
  const y = addDays(t, -1);
  const open = at.getTime() < goodnightStart(state.settings, t).getTime();
  const d = state.days[y] || EMPTY_DAY;
  const cards = [];
  const answered = [];
  if (open && state.meta.setupDone) {
    for (const task of tasksInOrder(state)) {
      if (task.kind === 'focus') continue;
      if (task.block !== 'evening' && !task.nextDayOnly) continue;
      if (!isScheduled(state, task, y) || othersFirst(state, task, y)) continue;
      const given = (d.ticks[task.id] || [])[0];
      const skipped = d.skips[task.id];
      if (given || skipped) {
        // Only an answer given today, in the strip: a card he ticked yesterday evening is not "last night".
        const mark = given || skipped;
        const his = given ? given.by === 'child' && !given.auto : true;
        if (his && dayKey(new Date(mark.at)) > y && undoWindow(mark, at)) {
          answered.push({
            taskId: task.id, day: y, name: nameOf(state, task), icon: task.icon, kind: task.kind, at: mark.at,
            tickId: given ? given.id : null, how: given ? given.how : null,
          });
        }
        continue;
      }
      const name = nameOf(state, task);
      const must = task.kind === 'must';
      cards.push({
        taskId: task.id, task, day: y, name, icon: task.icon, kind: task.kind, mode: task.mode,
        coins: coinsOn(task, y),
        question: fillNames(task.ask, state.settings) || `${name} last night?`,
        answers: must
          ? [{ how: 'solo', label: 'Yes, by myself' }, { how: 'reminded', label: 'Yes, someone reminded me' }]
          : [{ how: null, label: 'Yes' }],
        no: { reason: 'not-last-night', label: 'Not last night' },
      });
    }
  }
  answered.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return { day: y, open, count: cards.length, cards, answered };
}

// ---------------------------------------------------------------------------------------------------------------
// tick(): call at start, when the page becomes visible, and once a minute
// ---------------------------------------------------------------------------------------------------------------

/**
 * Keeps the state in step with the clock, in this order: the new day and the clock rule; automatic homework approval
 * (from wake-up time the morning after, when the setting is on); coin changes that start today; timers that Goodnight
 * has ended; old days folded into totals. Coins that land here are for his next delivery, so `events` is always empty.
 * -> { ok: true, events: [], changed, newDay, day }
 */
export function tick(state, now) {
  const at = toDate(now);
  const device = dayKey(at);
  const before = state.meta.lastSeenDay;
  const beforeSeq = state.meta.seq;
  const hearts = state.pet.joyFrom;
  let changed = false;
  let newDay = false;
  if (!before || device > before) {
    state.meta.lastSeenDay = device;
    newDay = !!before;
    changed = true;
    if (state.meta.clockOdd) state.meta.clockOdd = false;
  } else {
    const odd = device < before;
    if (!!state.meta.clockOdd !== odd) {
      state.meta.clockOdd = odd;
      changed = true;
    }
  }
  const t = state.meta.lastSeenDay;

  if (state.settings.autoApprove !== false) {
    const wake = parts(state.settings).wake;
    const events = [];
    for (const found of pendingTicks(state)) {
      // The morning after he answered: a card for yesterday that he answers this morning waits until tomorrow.
      const answered = laterDay(found.day, dayKey(new Date(found.tick.at)));
      if (at.getTime() < atTime(addDays(answered, 1), wake).getTime()) continue;
      events.push(...approveFound(state, found, at, 'app'));
    }
    if (events.length) finish(state, at, events, true);
  }

  for (const task of state.tasks) if (turnCoins(task, t)) changed = true;

  if (endTimers(state, at)) changed = true;
  if (growPot(state, at)) changed = true;
  if (monthNote(state, at)) changed = true;      // a new month: what he did for his goals in the one before
  settleToday(state, at);                     // a card that left his list can have made the day complete
  if (!state.meta.tag && foldHistory(state)) changed = true;      // with sync on, sync.js does this just before it shares
  // Fed while the device date was wrong: the pet's day starts again from now.
  if (new Date(state.pet.at).getTime() > at.getTime() + 60000) {
    state.pet.at = iso(at);
    changed = true;
  }
  if (hearts && new Date(hearts).getTime() > at.getTime() + 60000) state.pet.joyFrom = iso(at);

  if (finish(state, at, [], true).length > 0) changed = true;
  if (state.meta.seq !== beforeSeq || state.pet.joyFrom !== hearts) changed = true;
  return done([], { changed, newDay, day: t });
}

// ---------------------------------------------------------------------------------------------------------------
// sanitize(): make any stored or imported document safe
// ---------------------------------------------------------------------------------------------------------------

function isObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isIso(v) {
  return typeof v === 'string' && v.length >= 10 && !Number.isNaN(new Date(v).getTime());
}

function show(v) {
  if (v === undefined) return 'nothing';
  if (typeof v === 'number' || typeof v === 'string') return String(v).slice(0, 20);
  return 'something odd';
}

/**
 * Repairs a stored or imported document so the rest of the app can trust it: wrong types are put right, unknown tasks
 * are kept, every task's coins are raised to at least 10 and to a multiple of 5, ids are made unique, and the wallet
 * cannot start below zero. The document is repaired in place.
 * -> { state, notes }  (notes: one plain sentence for each thing that was changed; empty when nothing was)
 * `now` is optional and only used when dates are missing.
 */
export function sanitize(input, now) {
  const notes = [];
  const note = (text) => { if (notes.length < 100) notes.push(text); };

  let when = null;
  if (now !== undefined && now !== null) {
    try { when = toDate(now); } catch { when = null; }
  }
  if (!when && isObj(input) && isObj(input.meta) && isIso(input.meta.createdAt)) when = new Date(input.meta.createdAt);
  if (!when) when = new Date(0);

  if (!isObj(input)) {
    return { state: createState(when), notes: ['The saved data could not be read, so the app starts fresh.'] };
  }
  const s = input;
  const fresh = createState(when);

  if (s.schema !== SCHEMA) {
    note(s.schema === undefined ? 'The version number was missing and was set.' : `The data said version ${show(s.schema)}. It is now read as version ${SCHEMA}.`);
    s.schema = SCHEMA;
  }

  // ---- meta ----
  if (!isObj(s.meta)) {
    s.meta = fresh.meta;
    note('The app details were missing and were set again.');
  }
  const m = s.meta;
  if (!isIso(m.createdAt)) {
    m.createdAt = when.toISOString();
    note('The start date was missing and was set again.');
  }
  const intOr = (v, fallback, min) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min ? n : fallback;
  };
  m.seq = intOr(m.seq, 0, 0);
  for (const k of ['setupDone', 'welcomeDone', 'clockOdd']) {
    if (typeof m[k] !== 'boolean') {
      if (m[k] !== undefined) note(`"${k}" in the app details was not valid and was set again.`);
      m[k] = !!m[k] && m[k] !== 'false';
    }
  }
  if (!isDayKey(m.lastSeenDay)) {
    if (m.lastSeenDay !== undefined && m.lastSeenDay !== null) note('The last day the app saw was not valid and was set again.');
    m.lastSeenDay = dayKey(when);
  }
  m.deliveredSeq = intOr(m.deliveredSeq, 0, 0);
  if (m.tag !== undefined && !(typeof m.tag === 'string' && /^[a-z][a-z0-9]{2,5}$/.test(m.tag))) delete m.tag;
  if (m.synced !== undefined && typeof m.synced !== 'string') delete m.synced;
  if (m.potTip !== undefined && !isDayKey(m.potTip)) delete m.potTip;
  // Which full weeks of his goals were cheered on this device (goals.js).
  const wc = m.weekCheer;
  if (wc !== undefined && !(isObj(wc) && isDayKey(wc.of) && Array.isArray(wc.keys) && wc.keys.length <= 24 && wc.keys.every((k) => typeof k === 'string' && k.length <= 60))) delete m.weekCheer;
  if (m.late !== undefined) m.late = Array.isArray(m.late) ? m.late.filter((id) => isId('L', id)) : [];
  m.awayEvents = Array.isArray(m.awayEvents) ? m.awayEvents.filter((e) => isObj(e) && typeof e.type === 'string').slice(-60) : [];
  if (m.lastExportAt !== null && !isIso(m.lastExportAt)) {
    if (m.lastExportAt !== undefined) note('The date of the last backup was not valid and was cleared.');
    m.lastExportAt = null;
  }
  if (!isDayKey(m.setupOn)) m.setupOn = m.setupDone ? dayKey(m.createdAt) : null;
  m.rev = intOr(m.rev, 0, 0);
  const startDayKey = m.setupOn || dayKey(m.createdAt);

  // ---- settings ----
  if (!isObj(s.settings)) {
    s.settings = fresh.settings;
    note('The settings were missing and were set to the usual ones.');
  }
  const st = s.settings;
  const ds = defaultSettings();
  for (const [k, max] of [['childName', LIMITS.childName], ['friendName', LIMITS.friendName]]) {
    if (typeof st[k] !== 'string') {
      if (st[k] !== undefined) note(`The ${k === 'childName' ? "child's" : "friend's"} name was not valid and was cleared.`);
      st[k] = '';
    } else {
      const c = cleanText(st[k], max);
      if (c !== st[k]) {
        st[k] = c;
        note(`The ${k === 'childName' ? "child's" : "friend's"} name was tidied to fit ${max} characters.`);
      }
    }
  }
  const timeOk = (v, range) => {
    const n = hm(v);
    return !Number.isNaN(n) && n >= range[0] && n <= range[1];
  };
  if (!timeOk(st.wake, WAKE_RANGE)) {
    note(`The wake-up time was not valid and was set to ${ds.wake}.`);
    st.wake = ds.wake;
  } else st.wake = fmtHm(hm(st.wake));
  if (!timeOk(st.lightsOut, LIGHTS_RANGE)) {
    note(`The lights-out time was not valid and was set to ${ds.lightsOut}.`);
    st.lightsOut = ds.lightsOut;
  } else st.lightsOut = fmtHm(hm(st.lightsOut));
  const days = normDays(st.schoolDays);
  if (!days) {
    note('The school days were not valid and were set to Monday to Friday.');
    st.schoolDays = [...ds.schoolDays];
  } else st.schoolDays = days;
  if (st.holidaySince !== undefined && !(st.schoolHoliday && isDayKey(st.holidaySince))) delete st.holidaySince;
  if (st.holidays !== undefined) {
    st.holidays = (Array.isArray(st.holidays) ? st.holidays : []).filter((x) => Array.isArray(x) && x.length === 2 && x.every(isDayKey) && x[0] <= x[1]).slice(-20);
    if (!st.holidays.length) delete st.holidays;
  }
  if (st.chess !== undefined) {
    const names = isObj(st.chess) && Array.isArray(st.chess.names) ? namesOf(st.chess.names.join(',')) : null;
    if (names && names.length) st.chess = { names, from: isDayKey(st.chess.from) ? st.chess.from : dayKey(when) };
    else delete st.chess;
  }
  for (const k of ['schoolHoliday', 'autoApprove', 'goodnight', 'sound']) {
    if (typeof st[k] !== 'boolean') {
      note(`The "${k}" setting was not valid and was set again.`);
      st[k] = ds[k];
    }
  }
  const th = Math.round(Number(st.sunnyThreshold));
  if (!Number.isFinite(th) || th < 2 || th > 5 || th !== st.sunnyThreshold) {
    const fixed = Number.isFinite(th) ? Math.max(2, Math.min(5, th)) : ds.sunnyThreshold;
    if (fixed !== st.sunnyThreshold) note(`The sunny-day number was not valid and was set to ${fixed}.`);
    st.sunnyThreshold = fixed;
  }
  if (!isObj(st.focus)) {
    note('The eye-break settings were not valid and were set to the usual ones.');
    st.focus = { ...ds.focus };
  } else {
    const f = st.focus;
    const fixNum = (k, min, max, label) => {
      const n = Math.round(Number(f[k]));
      const good = Number.isFinite(n) && n >= min && n <= max;
      if (!good || n !== f[k]) {
        const fixed = good ? n : ds.focus[k];
        if (fixed !== f[k]) note(`${label} was not valid and was set to ${fixed}.`);
        f[k] = fixed;
      }
    };
    fixNum('minutes', 1, 60, 'The focus time');
    fixNum('lookSeconds', 5, 120, 'The far-look time');
    fixNum('paidPerDay', 1, 6, 'The number of paid eye breaks');
  }
  if (!THEMES.some((x) => x.id === st.theme)) {
    note('The theme was not one of the three and was set to Lagoon.');
    st.theme = ds.theme;
  }
  if (typeof st.reduceMotion !== 'boolean') st.reduceMotion = false;
  if (typeof st.petHunger !== 'boolean') st.petHunger = true;

  // ---- pin ----
  if (s.pin === undefined) s.pin = null;
  if (s.pin !== null) {
    const p = s.pin;
    if (!isObj(p) || typeof p.salt !== 'string' || typeof p.hash !== 'string' || !p.salt || !p.hash) {
      s.pin = null;
      note('The PIN could not be read. Please set a new one.');
    } else {
      if (typeof p.recoverySalt !== 'string' || typeof p.recoveryHash !== 'string') {
        p.recoverySalt = null;
        p.recoveryHash = null;
      }
      p.failCount = intOr(p.failCount, 0, 0);
      if (p.lockedUntil !== null && !isIso(p.lockedUntil)) p.lockedUntil = null;
    }
  }

  // ---- tasks ----
  if (!Array.isArray(s.tasks)) {
    s.tasks = fresh.tasks;
    note('The task list was missing and was set to the usual one.');
  }
  const lib = taskLibrary();
  const libById = new Map(lib.map((x) => [x.id, x]));
  const seenTasks = new Set();
  const tasks = [];
  s.tasks.forEach((raw, index) => {
    if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id.trim()) {
      note('A task that could not be read was left out.');
      return;
    }
    if (seenTasks.has(raw.id)) {
      note(`The task "${show(raw.name || raw.id)}" was in the list twice. The second copy was left out.`);
      return;
    }
    seenTasks.add(raw.id);
    const base = libById.get(raw.id) || null;
    const t = raw;
    const def = base || blankTask();

    let name = typeof t.name === 'string' ? cleanText(t.name, LIMITS.taskName) : '';
    if (!name) {
      name = def.name || 'Task';
      note(`A task had no name. It is now called "${name}".`);
    } else if (name !== t.name) note(`The task name "${name}" was tidied to fit ${LIMITS.taskName} characters.`);
    t.name = name;
    const label = `Task "${name}"`;
    const fixed = (what) => note(`${label}: ${what} was not valid and was set again.`);

    if (typeof t.icon !== 'string' || !cleanText(t.icon, LIMITS.icon)) {
      if (t.icon !== undefined) fixed('the picture');
      t.icon = def.icon || '⭐';
    } else t.icon = cleanText(t.icon, LIMITS.icon);

    let kind = t.kind;
    if (raw.id === 'focus') kind = 'focus';
    else if (!KIND_IDS.includes(kind) || kind === 'focus') kind = base ? base.kind : 'must';
    if (kind !== t.kind) fixed('the kind');
    t.kind = kind;

    if (t.block === 'afterSchool') t.block = 'afternoon';
    if (!BLOCK_IDS.includes(t.block)) {
      fixed('the part of the day');
      t.block = def.block;
    }

    const coins = fixCoins(t.coins);
    if (coins !== t.coins) note(`${label}: coins changed from ${show(t.coins)} to ${coins}. Every task pays 10 or more, in steps of 5.`);
    t.coins = coins;
    if (t.coinsNext === undefined || t.coinsNext === null || !isDayKey(t.coinsNextFrom)) {
      if (t.coinsNext !== undefined && t.coinsNext !== null) fixed('the coin change for later');
      t.coinsNext = null;
      t.coinsNextFrom = null;
    } else {
      const next = fixCoins(t.coinsNext);
      if (next !== t.coinsNext) note(`${label}: the coins for later changed from ${show(t.coinsNext)} to ${next}.`);
      t.coinsNext = next;
    }
    if (t.coinsPrev === undefined || t.coinsPrev === null || !isDayKey(t.coinsPrevUntil)) {
      t.coinsPrev = null;
      t.coinsPrevUntil = null;
    } else t.coinsPrev = fixCoins(t.coinsPrev);

    const repeat = normRepeat(t.repeat);
    if (!repeat) {
      fixed('the repeat rule');
      t.repeat = JSON.parse(JSON.stringify(def.repeat));
    } else t.repeat = repeat;

    for (const k of ['schoolOnly', 'allowNoneSet', 'nextDayOnly']) {
      if (typeof t[k] !== 'boolean') {
        if (t[k] !== undefined) fixed(`"${k}"`);
        t[k] = !!def[k];
      }
    }
    if (typeof t.schoolNext !== 'boolean') t.schoolNext = !!def.schoolNext;
    if (t.mode !== 'trust' && t.mode !== 'check') {
      fixed('trust or check');
      t.mode = def.mode;
    }
    t.after = clampInt(t.after === undefined ? def.after : t.after, 0, 9, 0);
    const timer = normTimer(t.timer, kind);
    if (!timer) {
      fixed('the timer');
      t.timer = kind === 'focus' ? { type: 'focus' } : JSON.parse(JSON.stringify(def.timer.type === 'focus' ? { type: 'none' } : def.timer));
    } else {
      if (timer.type === 'music' && isObj(t.timer) && timer.miniCoins !== t.timer.miniCoins) {
        note(`${label}: the mini session changed from ${show(t.timer.miniCoins)} to ${timer.miniCoins} coins.`);
      }
      t.timer = timer;
    }
    const steps = clampInt(t.steps, 0, 6, 0);
    if (steps !== t.steps) {
      if (t.steps !== undefined) fixed('the number of steps');
      t.steps = steps;
    }
    t.stepLabels = textList(t.stepLabels, 6, LIMITS.stepLabel);
    t.jobs = textList(t.jobs, 5, LIMITS.job);
    for (const [k, max] of [['doneMeans', LIMITS.line], ['why', LIMITS.line], ['ask', LIMITS.line], ['past', LIMITS.line], ['note', LIMITS.note]]) {
      t[k] = typeof t[k] === 'string' ? cleanText(t[k], max) : (def[k] || '');
    }
    if (typeof t.active !== 'boolean') {
      fixed('the on or off switch');
      t.active = false;
    }
    if (t.stage !== 'earning' && t.stage !== 'graduated') {
      fixed('the stage');
      t.stage = 'earning';
    }
    if (!isDayKey(t.graduatedOn)) t.graduatedOn = null;
    if (!isDayKey(t.createdOn)) {
      if (t.createdOn !== undefined && t.createdOn !== null) fixed('the start day');
      t.createdOn = startDayKey;
    }
    if (t.offOn !== undefined && (t.active || !isDayKey(t.offOn))) delete t.offOn;
    if (!isDayKey(t.activeFrom)) t.activeFrom = t.active ? t.createdOn : null;
    if (typeof t.custom !== 'boolean') t.custom = !base;
    t.order = Number.isFinite(Number(t.order)) ? Number(t.order) : 1000 + index;
    settleTask(t);
    tasks.push(t);
  });
  // Saved by an earlier version: the card "Eat without using hands", the bedtime card and the present rewards are brought in, once.
  // Each change belongs to one version, so it is brought in once and never over what a grown-up chose since.
  const older = isObj(s.shop) && s.shop.set !== REWARD_SET;
  const from = older ? Number(s.shop.set) || 1 : REWARD_SET;
  const eating = from < 6 ? tasks.find((x) => x.id === 'cutlery' && x.name === CUTLERY_BEFORE) : null;
  if (eating) for (const k of ['name', 'doneMeans', 'ask', 'past']) eating[k] = libById.get('cutlery')[k];
  const bed = older ? tasks.find((x) => x.id === 'bed' && x.name === BED_BEFORE && x.stage === 'earning') : null;
  if (bed) {
    const now = libById.get('bed');
    for (const k of ['name', 'kind', 'doneMeans', 'ask']) bed[k] = now[k];
    if (JSON.stringify(bed.repeat) === JSON.stringify({ type: 'weekdays', days: [0, 1, 2, 3, 4] })) bed.repeat = JSON.parse(JSON.stringify(now.repeat));
    if (!bed.active) Object.assign(bed, { active: true, activeFrom: m.lastSeenDay });
    settleTask(bed);
  }
  // The bedtime card says 8:30 by itself, whenever the lights go out: for some days it had followed that setting.
  const timed = from < 15 ? tasks.find((x) => x.id === 'bed' && BED_TIMED.test(x.name)) : null;
  if (timed) for (const k of ['name', 'ask', 'past', 'doneMeans']) timed[k] = libById.get('bed')[k];
  // Homework comes off his list, also a card for it that the family made. Only switched off: his history and what waits for a check stay.
  for (const x of from < 14 ? tasks : []) {
    const homework = ['maths', 'english'].includes(x.id) || /\bhomework\b/i.test(x.name);
    if (homework && x.active && x.stage === 'earning') switchTask(x, false, m.lastSeenDay);
  }
  // Outside time and reading something he chose are on from the start now, and come on here too.
  for (const x of from < 12 ? tasks : []) {
    if (!['outside', 'read'].includes(x.id) || x.active || x.stage !== 'earning') continue;
    delete x.offOn;
    Object.assign(x, { active: true, activeFrom: m.lastSeenDay });
  }
  for (const x of from < 8 ? tasks : []) {
    if (x.coins === COINS_BEFORE[x.id] && !x.coinsNext) x.coins = libById.get(x.id).coins;
  }
  // A game of chess pays less from now on. One from an earlier day (Lichess is asked six days back) pays what it said then.
  const chess = from < 16 ? tasks.find((x) => x.id === 'chess' && x.coins === CHESS_BEFORE && !x.coinsNext) : null;
  if (chess) {
    if (!chess.coinsPrevUntil) Object.assign(chess, { coinsPrev: CHESS_BEFORE, coinsPrevUntil: addDays(laterDay(dayKey(when), m.lastSeenDay), -1) });
    chess.coins = libById.get('chess').coins;
  }
  for (const x of from < 7 ? tasks.filter((y) => ['piano', 'violin'].includes(y.id)) : []) {
    if (x.timer.type !== 'music' || x.timer.fullMinutes !== MUSIC_BEFORE.fullMinutes || x.timer.miniMinutes !== MUSIC_BEFORE.miniMinutes) continue;
    const { fullMinutes, miniMinutes } = libById.get(x.id).timer;
    Object.assign(x.timer, { fullMinutes, miniMinutes });
    if (x.doneMeans === MUSIC_BEFORE.doneMeans) x.doneMeans = libById.get(x.id).doneMeans;
  }
  for (const x of lib) {
    if (seenTasks.has(x.id)) continue;
    // The swimming card comes on with the goal that counts it (goals.js, swimGoal): for an app in use that gets that goal now.
    const swims = x.id === 'swim' && from < 23 && m.setupDone && swimJoins(s.goals, from);
    const joins = older && (['cutlery', 'bed'].includes(x.id) || swims);
    const bedtime = joins && x.id === 'cutlery' ? tasks.find((y) => y.id === 'brush-pm') : null;
    x.active = joins;
    x.activeFrom = joins ? m.lastSeenDay : null;
    x.createdOn = startDayKey;
    x.order = bedtime ? bedtime.order - 0.5 : 2000 + x.order;
    tasks.push(x);
  }
  tasks.sort((a, b) => a.order - b.order);
  tasks.forEach((x, i) => { x.order = i + 1; });
  s.tasks = tasks;
  const taskById = new Map(tasks.map((x) => [x.id, x]));

  // ---- days ----
  if (!isObj(s.days)) {
    if (s.days !== undefined) note('The record of days was not valid and was cleared.');
    s.days = {};
  }
  const tickIds = new Set();
  const ticksNeedingId = [];
  for (const key of Object.keys(s.days)) {
    const d = s.days[key];
    if (!isDayKey(key) || !isObj(d)) {
      delete s.days[key];
      note(`A day that could not be read ("${show(key)}") was left out.`);
      continue;
    }
    if (!isObj(d.ticks)) d.ticks = {};
    if (!isObj(d.skips)) d.skips = {};
    if (!isObj(d.steps)) d.steps = {};
    d.sunny = d.sunny === true;
    d.restDay = d.restDay === true;
    const noon = atTime(key, 12 * 60).toISOString();
    for (const taskId of Object.keys(d.ticks)) {
      let list = d.ticks[taskId];
      if (isObj(list)) list = [list];
      if (!Array.isArray(list)) {
        delete d.ticks[taskId];
        note(`A tick on ${key} could not be read and was left out.`);
        continue;
      }
      const task = taskById.get(taskId) || null;
      const tName = task ? task.name : taskId;
      const isFocus = !!task && task.kind === 'focus';
      const good = [];
      for (const tk of list) {
        if (!isObj(tk)) {
          note(`A tick on ${key} could not be read and was left out.`);
          continue;
        }
        if (!isId('K', tk.id) || tickIds.has(tk.id)) {
          tk.id = null;
          ticksNeedingId.push(tk);
        } else tickIds.add(tk.id);
        tk.state = tk.state === 'pending' ? 'pending' : 'done';
        tk.how = tk.how === 'solo' || tk.how === 'reminded' ? tk.how : null;
        tk.variant = tk.variant === 'mini' || tk.variant === 'full' ? tk.variant : null;
        if (!isIso(tk.at)) tk.at = noon;
        tk.by = tk.by === 'parent' ? 'parent' : 'child';
        tk.ledgerId = typeof tk.ledgerId === 'string' ? tk.ledgerId : null;
        tk.job = typeof tk.job === 'string' ? (cleanText(tk.job, LIMITS.job) || null) : null;
        if (isFocus) {
          tk.paid = tk.paid === true;
          tk.state = 'done';
          tk.coins = tk.paid ? fixCoins(tk.coins === undefined ? task.coins : tk.coins) : 0;
        } else {
          const c = fixCoins(tk.coins === undefined || tk.coins === null ? (task ? task.coins : MIN_COINS) : tk.coins);
          if (tk.state === 'pending' && tk.coins !== undefined && c !== tk.coins) {
            note(`A waiting tick for "${tName}" on ${key}: coins changed from ${show(tk.coins)} to ${c}.`);
          }
          tk.coins = c;
        }
        good.push(tk);
      }
      if (!isFocus && good.length > 1) {
        note(`"${tName}" was ticked more than once on ${key}. Only the first tick was kept.`);
        for (const extra of good.splice(1)) {
          const i = ticksNeedingId.indexOf(extra);
          if (i >= 0) ticksNeedingId.splice(i, 1);
        }
      }
      if (good.length) d.ticks[taskId] = good;
      else delete d.ticks[taskId];
    }
    for (const taskId of Object.keys(d.skips)) {
      const sk = d.skips[taskId];
      if (!isObj(sk) || !SKIP_REASONS.some((r) => r.id === sk.reason)) {
        delete d.skips[taskId];
        note(`A "not today" on ${key} could not be read and was left out.`);
        continue;
      }
      if (!isIso(sk.at)) sk.at = noon;
    }
    for (const taskId of Object.keys(d.steps)) {
      const n = Math.round(Number(d.steps[taskId]));
      if (!Number.isFinite(n) || n < 0) delete d.steps[taskId];
      else d.steps[taskId] = Math.min(6, n);
    }
  }

  // ---- ledger ----
  if (!Array.isArray(s.ledger)) {
    if (s.ledger !== undefined) note('The coin history was not valid and was cleared.');
    s.ledger = [];
  }
  const entryIds = new Set();
  const entriesNeedingId = [];
  const ledger = [];
  for (const e of s.ledger) {
    if (!isObj(e) || !LEDGER_TYPES.includes(e.type)) {
      note('A coin entry that could not be read was left out.');
      continue;
    }
    let amount = Math.round(Number(e.amount));
    if (!Number.isFinite(amount)) amount = 0;
    if (e.type === 'pot') {
      const still = e.sub === 'grow' || e.sub === 'fix';          // these never were in the wallet
      const pot = still ? clampInt(e.pot, 0, e.sub === 'grow' ? POT.most : 1e7, 0) : -amount;
      if (!pot) {
        note('A coin entry that could not be read was left out.');
        continue;
      }
      if (still) amount = 0;
      else e.sub = amount < 0 ? 'in' : 'out';
      if (pot !== e.pot || amount !== e.amount) note('A coin entry had an amount that was not valid. It was put right.');
      e.pot = pot;
      e.amount = amount;
    } else delete e.pot;
    if (e.type === 'earn' || e.type === 'bonus' || e.type === 'gift') {
      const raised = fixCoins(amount, 0);
      if (raised !== e.amount) note(`A coin entry of ${show(e.amount)} was changed to ${raised}. Every coin entry is 10 or more, in steps of 5.`);
      amount = raised;
    } else {
      if (e.type === 'spend' || e.type === 'undo') amount = -Math.abs(amount);
      else if (e.type === 'refund') amount = Math.abs(amount);
      else if (e.type === 'note') amount = 0;
      if (amount !== e.amount) note('A coin entry had an amount that was not valid. It was put right.');
    }
    e.amount = amount;
    if (!isIso(e.at)) e.at = m.createdAt;
    if (!isDayKey(e.day)) e.day = dayKey(e.at);
    if (e.by !== 'child' && e.by !== 'parent' && e.by !== 'app') e.by = 'app';
    e.hidden = e.hidden === true;
    e.away = e.away === true;
    for (const k of ['taskId', 'tickId', 'sub', 'key', 'cause', 'reason', 'ref', 'ticketId', 'name']) {
      if (typeof e[k] !== 'string' || !e[k]) e[k] = null;
    }
    if (e.reason) e.reason = cleanText(e.reason, LIMITS.note) || null;
    if (e.name) e.name = cleanText(e.name, LIMITS.rewardName) || null;
    if (!isId('L', e.id) || entryIds.has(e.id)) {
      e.id = null;
      e.away = false; // it gets a new id below: it must not be delivered as if it had just arrived
      entriesNeedingId.push(e);
    } else entryIds.add(e.id);
    ledger.push(e);
  }
  s.ledger = ledger;

  // ---- archive: the totals of folded days ----
  if (s.archive === undefined) s.archive = null;
  if (s.archive !== null && !isObj(s.archive)) {
    s.archive = null;
    note('The totals of the older days were not valid and were cleared.');
  }
  if (s.archive) {
    const a = s.archive;
    let fine = true;
    const kept = { before: a.before };
    if (!isDayKey(kept.before) || mondayOf(kept.before) !== kept.before) {
      const keys = Object.keys(s.days).sort();
      kept.before = mondayOf(isDayKey(a.before) ? a.before : (keys[0] || startDayKey));
      fine = false;
    }
    for (const k of ['days', 'balance', 'lifetime', 'sunny', 'solo', 'run']) {
      const n = Number(a[k]);
      kept[k] = typeof a[k] === 'number' && Number.isInteger(n) && n >= 0 && n <= 1e7 ? n : 0;
      if (kept[k] !== a[k]) fine = false;
    }
    if (a.pot !== undefined) {
      kept.pot = Number.isInteger(a.pot) && a.pot >= 0 && a.pot <= 1e7 ? a.pot : 0;
      if (kept.pot !== a.pot) fine = false;
    }
    if (a.joy !== undefined) {
      kept.joy = clampInt(a.joy, 0, JOY, 0);
      if (kept.joy !== a.joy) fine = false;
    }
    if (a.ticks !== undefined) {
      const ticks = {};
      for (const [year, list] of Object.entries(isObj(a.ticks) ? a.ticks : {})) {
        if (!/^\d{4}$/.test(year) || !isObj(list)) continue;
        for (const [id, n] of Object.entries(list)) if (Number.isInteger(n) && n >= 1 && n <= 1e6) ticks[year] = { ...ticks[year], [id]: n };
      }
      if (JSON.stringify(ticks) !== JSON.stringify(a.ticks)) fine = false;
      if (Object.keys(ticks).length) kept.ticks = ticks;
    }
    if (!fine) note('The totals of the older days had something that was not valid. It was put right.');
    s.archive = kept;
  }

  // ---- shop ----
  if (!isObj(s.shop)) {
    s.shop = fresh.shop;
    note('The shop was missing and was set to the usual one.');
  }
  const shop = s.shop;
  if (!Array.isArray(shop.rewards)) {
    shop.rewards = defaultRewards(100);
    note('The rewards were missing and were set to the usual ones.');
    shop.set = REWARD_SET;
  }
  if (older && shop.set !== REWARD_SET) {
    shop.rewards = shop.rewards.filter(isObj);
    newerShop(shop, m.setupDone);
  }
  const rewardIds = new Set();
  const rewards = [];
  for (const r of shop.rewards) {
    if (!isObj(r) || typeof r.id !== 'string' || !r.id || rewardIds.has(r.id)) {
      note('A reward that could not be read was left out.');
      continue;
    }
    const rName = (typeof r.name === 'string' && cleanText(r.name, LIMITS.rewardName)) || 'Reward';
    r.name = rName;
    r.icon = (typeof r.icon === 'string' && cleanText(r.icon, LIMITS.icon)) || '🎁';
    if (!['today', 'week', 'big', 'hat'].includes(r.shelf)) {
      note(`Reward "${rName}": the shelf was not valid, so it is now on the Today shelf.`);
      r.shelf = 'today';
    }
    if (r.shelf === 'hat') {
      if (!HATS.some((h) => h.id === r.hatId)) {
        note(`A hat that the app does not know ("${rName}") was left out.`);
        continue;
      }
    } else r.hatId = null;
    const price = fixPrice(r.price);
    if (price !== r.price) note(`Reward "${rName}": price changed from ${show(r.price)} to ${price}. Prices are 10 or more, in steps of 5.`);
    r.price = price;
    if (typeof r.active !== 'boolean') r.active = r.active !== undefined ? !!r.active : true;
    if (typeof r.custom !== 'boolean') r.custom = false;
    r.perDay = r.perDay ? clampInt(r.perDay, 1, 9, null) : null;
    if (r.weekend !== undefined && r.weekend !== true) delete r.weekend;
    rewardIds.add(r.id);
    rewards.push(r);
  }
  for (const h of defaultRewards(100).filter((x) => x.shelf === 'hat')) {
    if (!rewards.some((r) => r.shelf === 'hat' && r.hatId === h.hatId)) {
      if (rewardIds.has(h.id)) h.id = `${h.id}-hat`;
      rewards.push(h);
      rewardIds.add(h.id);
    }
  }
  shop.rewards = rewards;

  const ticketIds = new Set();
  const ticketsNeedingId = [];
  const tickets = [];
  for (const tk of Array.isArray(shop.tickets) ? shop.tickets : []) {
    if (!isObj(tk)) {
      note('A ticket that could not be read was left out.');
      continue;
    }
    tk.name = (typeof tk.name === 'string' && cleanText(tk.name, LIMITS.rewardName)) || 'Reward';
    tk.icon = (typeof tk.icon === 'string' && cleanText(tk.icon, LIMITS.icon)) || '🎟️';
    tk.rewardId = typeof tk.rewardId === 'string' ? tk.rewardId : null;
    const price = Math.max(0, Math.round(Number(tk.price)) || 0);
    if (price !== tk.price) note(`The ticket "${tk.name}" had a price that was not valid. It was put right.`);
    tk.price = price;
    if (!isIso(tk.boughtAt)) tk.boughtAt = m.createdAt;
    if (!['waiting', 'enjoyed', 'returned'].includes(tk.state)) {
      note(`The ticket "${tk.name}" had a state that was not valid. It is now waiting.`);
      tk.state = 'waiting';
    }
    if (tk.closedAt !== null && !isIso(tk.closedAt)) tk.closedAt = tk.state === 'waiting' ? null : tk.boughtAt;
    tk.note = typeof tk.note === 'string' ? cleanText(tk.note, LIMITS.reason) : '';
    if (!isId('T', tk.id) || ticketIds.has(tk.id)) {
      tk.id = null;
      ticketsNeedingId.push(tk);
    } else ticketIds.add(tk.id);
    tickets.push(tk);
  }
  shop.tickets = tickets;

  const wishIds = new Set();
  const wishesNeedingId = [];
  const wishes = [];
  for (const w of Array.isArray(shop.wishes) ? shop.wishes : []) {
    const text = isObj(w) && typeof w.text === 'string' ? cleanText(w.text, LIMITS.wish) : '';
    if (!text) {
      note('A wish that could not be read was left out.');
      continue;
    }
    w.text = text;
    w.icon = (typeof w.icon === 'string' && cleanText(w.icon, LIMITS.icon)) || '⭐';
    if (!isIso(w.at)) w.at = m.createdAt;
    if (!['open', 'granted', 'declined'].includes(w.state)) w.state = 'open';
    w.reply = typeof w.reply === 'string' ? cleanText(w.reply, LIMITS.reason) : '';
    w.rewardId = typeof w.rewardId === 'string' ? w.rewardId : null;
    if (!isId('W', w.id) || wishIds.has(w.id)) {
      w.id = null;
      wishesNeedingId.push(w);
    } else wishIds.add(w.id);
    wishes.push(w);
  }
  shop.wishes = wishes;

  if (shop.goalRewardId !== null) {
    const g = rewards.find((r) => r.id === shop.goalRewardId);
    if (!g || !g.active || g.shelf === 'hat') {
      if (shop.goalRewardId !== undefined) note('The goal pointed at a reward that is not on the shelves, so it was cleared.');
      shop.goalRewardId = null;
    }
  }

  // ---- monsters ----
  if (!isObj(s.monsters)) {
    s.monsters = fresh.monsters;
    note('The monsters were missing and were set again.');
  }
  const mo = s.monsters;
  const ownedIds = new Set();
  const owned = [];
  for (const o of Array.isArray(mo.owned) ? mo.owned : []) {
    const known = isObj(o) ? MONSTERS.find((x) => x.id === o.id) : null;
    if (!known || ownedIds.has(known.id)) {
      note('A monster that the app does not know was left out.');
      continue;
    }
    ownedIds.add(known.id);
    o.name = (typeof o.name === 'string' && cleanText(o.name, LIMITS.monsterName)) || known.name;
    if (o.paint === undefined) o.paint = OWN_PAINT;
    owned.push(o);
  }
  const floorsUsed = new Set();
  for (const o of owned) {
    let f = Math.round(Number(o.floor));
    if (!Number.isFinite(f) || f < 0 || floorsUsed.has(f)) {
      f = 0;
      while (floorsUsed.has(f)) f += 1;
    }
    o.floor = f;
    floorsUsed.add(f);
  }
  mo.owned = owned;
  if (mo.companionId !== null && !ownedIds.has(mo.companionId)) {
    if (mo.companionId !== undefined) note('The companion was not one of his monsters, so it was set again.');
    mo.companionId = owned.length ? owned[0].id : null;
  }
  if (mo.companionId === null && owned.length) mo.companionId = owned[0].id;
  const eggs = Math.max(0, Math.min(MONSTERS.length - owned.length, intOr(mo.eggs, 0, 0)));
  if (eggs !== mo.eggs) {
    if (mo.eggs !== undefined) note('The number of eggs was not valid and was put right.');
    mo.eggs = eggs;
  }
  const floorReached = Math.min(FLOORS.length, intOr(mo.floorReached, 0, 0));
  if (floorReached !== mo.floorReached) {
    if (mo.floorReached !== undefined) note('The way to the next egg was not valid and was put right.');
    mo.floorReached = floorReached;
  }
  mo.flagsReached = intOr(mo.flagsReached, 0, 0);
  // Eggs come more slowly now. What he has stays, and so does how far he was on the way to the next one. Once.
  if (from < 11 && mo.eggShift === undefined) mo.eggShift = eggStart(FLOORS_BEFORE, floorReached, lifetimeOf(s));
  if (mo.eggShift !== undefined) {
    const shift = intOr(mo.eggShift, 0, 0);
    if (shift > 0) mo.eggShift = shift;
    else delete mo.eggShift;
  }
  const stage = Math.min(SOLO_STEPS.length, intOr(mo.stage, 0, 0));
  if (stage !== mo.stage) {
    if (mo.stage !== undefined) note("The companion's size was not valid and was put right.");
    mo.stage = stage;
  }
  const hats = [...new Set((Array.isArray(mo.hats) ? mo.hats : []).filter((h) => HATS.some((x) => x.id === h)))];
  if (!Array.isArray(mo.hats) || hats.length !== mo.hats.length) {
    if (mo.hats !== undefined) note('The hats were not valid and were put right.');
  }
  mo.hats = hats;
  if (mo.wearing !== null && !hats.includes(mo.wearing)) {
    if (mo.wearing !== undefined) note('He was wearing a hat he does not own, so it was taken off.');
    mo.wearing = null;
  }

  // ---- the pet ----
  if (s.pet === undefined) s.pet = newPet(when);
  if (!isObj(s.pet)) {
    s.pet = newPet(when);
    note('The pet could not be read and was set again.');
  }
  const pet = s.pet;
  const known = (list, kind) => [...new Set((Array.isArray(list) ? list : []).filter((id) => PET_ITEMS.some((x) => x.id === id && (!kind || x.kind === kind))))];
  const items = known(pet.items);
  const has = (id, kind) => items.includes(id) && PET_ITEMS.some((x) => x.id === id && x.kind === kind);
  const tidy = {
    food: clampInt(pet.food, 0, TUMMY, 3),
    at: isIso(pet.at) ? pet.at : when.toISOString(),
    bites: clampInt(pet.bites, 0, 1e6, 0),
    room: has(pet.room, 'room') ? pet.room : FIRST_ROOM,
    extra: has(pet.extra, 'extra') ? pet.extra : null,
    wear: oneEach(known(pet.wear, 'wear').filter((id) => items.includes(id))),
    items,
    out: known(pet.out, 'toy').filter((id) => items.includes(id)),
    freePaint: pet.freePaint === true,
    // Tricks used to be learned by bites alone: what it knew then, it still knows.
    tricks: clampInt(pet.tricks, 0, TRICKS_BY_BITES.length, TRICKS_BY_BITES.filter((n) => (Number(pet.bites) || 0) >= n).length),
    // Visits from before they taught a trick count too.
    lessons: clampInt(pet.lessons, 0, 1e6, (Array.isArray(s.ledger) ? s.ledger : []).filter((e) => isObj(e) && tripOf(e) === 'school').length),
    trip: isObj(pet.trip) && TRIPS.some((x) => x.id === pet.trip.id) && isIso(pet.trip.at) 
      ? { id: pet.trip.id, at: pet.trip.at, ...(mo.owned.some((o) => o.id === pet.trip.who) ? { who: pet.trip.who } : {}) } : null,
    ...(isIso(pet.joyFrom) ? { joyFrom: pet.joyFrom } : {}),
  };
  if (JSON.stringify({ ...tidy, joyFrom: undefined }) !== JSON.stringify({ food: pet.food, at: pet.at, bites: pet.bites, room: pet.room, extra: pet.extra, wear: pet.wear || [], items: pet.items, out: pet.out, freePaint: pet.freePaint, tricks: pet.tricks === undefined ? tidy.tricks : pet.tricks, lessons: pet.lessons === undefined ? tidy.lessons : pet.lessons, trip: pet.trip || null })) {
    note('Something about the pet was not valid and was put right.');
  }
  s.pet = tidy;
  for (const o of mo.owned) if (o.paint !== OWN_PAINT && !has(o.paint, 'paint')) o.paint = OWN_PAINT;

  // ---- his goals for the year ----
  const goals = cleanGoals(s.goals, { hasTask: (id) => taskById.has(id), note, today: m.lastSeenDay });
  s.goals = goals.goals;
  if (from < 21 && m.setupDone) seedGoals(s);          // an app in use when they came in starts with the three ready-made ones
  if (from < 22) chessCounts(s);                       // the ready-made chess goal was a rating for a few days: now it counts by itself
  if (from < 23) paceNumbers(s);                       // and its numbers for the year come from a pace a day
  if (from < 23 && m.setupDone) swimGoal(s, (id) => taskById.has(id));      // and swimming twice a week joins the ready-made goals
  if (from < 26) practiceNumbers(s);                   // practising the piano and the violin has a number for the week
  // Five eye breaks a day pay, where there were the usual three. Another number that a grown-up chose stays.
  if (from < 24 && isObj(s.settings) && isObj(s.settings.focus) && s.settings.focus.paidPerDay === 3) s.settings.focus.paidPerDay = 5;

  // ---- how often he opened the app ----
  for (const key of ['opens', 'useful']) {
    const list = {};
    for (const [day, n] of Object.entries(isObj(s[key]) ? s[key] : {})) if (isDayKey(day) && Number(n) >= 1) list[day] = clampInt(n, 1, 9999, 1);
    s[key] = list;
  }

  // ---- records ----
  if (!isObj(s.records)) {
    s.records = { bestRun: 0, medals: [] };
    note('The records were missing and were set again.');
  }
  const bestRun = intOr(s.records.bestRun, 0, 0);
  if (bestRun !== s.records.bestRun) {
    if (s.records.bestRun !== undefined) note('The best run was not valid and was put right.');
    s.records.bestRun = bestRun;
  }
  const medals = [...new Set((Array.isArray(s.records.medals) ? s.records.medals : []).filter((n) => SUN_MEDALS.includes(n)))].sort((a, b) => a - b);
  if (!Array.isArray(s.records.medals) || medals.length !== s.records.medals.length) {
    if (s.records.medals !== undefined) note('The medals were not valid and were put right.');
  }
  s.records.medals = medals;

  // ---- timer ----
  if (s.timer === undefined) s.timer = null;
  if (s.timer !== null) {
    const tm = s.timer;
    const ok = isObj(tm) && ['brush', 'music', 'focus'].includes(tm.type) && taskById.has(tm.taskId) && isIso(tm.startedAt)
      && (tm.type !== 'focus' || isIso(tm.chimeAt));
    if (!ok) {
      s.timer = null;
      note('A timer that could not be read was stopped.');
    } else {
      if (tm.lookStartedAt !== null && !isIso(tm.lookStartedAt)) tm.lookStartedAt = null;
      if (tm.lookMode !== 'look' && tm.lookMode !== 'break') tm.lookMode = tm.lookStartedAt ? 'look' : null;
      if (tm.type !== 'focus') tm.chimeAt = null;
      if (!isDayKey(tm.day)) tm.day = dayKey(tm.startedAt);
      if (typeof tm.activity !== 'string') tm.activity = null;
      if (typeof tm.phase !== 'string') tm.phase = tm.type === 'focus' ? (tm.lookStartedAt ? 'look' : 'focus') : 'run';
    }
  }

  // ---- ids: the counter must be past every id in use, then anything without an id gets one ----
  let maxSeq = m.seq;
  const bump = (id) => { maxSeq = Math.max(maxSeq, seqOf(id)); };
  entryIds.forEach(bump);
  tickIds.forEach(bump);
  ticketIds.forEach(bump);
  wishIds.forEach(bump);
  for (const r of rewards) if (isId('R', r.id)) bump(r.id);
  goals.ids.forEach(bump);
  for (const x of tasks) if (isId('c', x.id)) bump(x.id);
  if (maxSeq !== m.seq) {
    m.seq = maxSeq;
    note('The id counter was behind and was moved on.');
  }
  for (const tk of ticksNeedingId) tk.id = nextId(s, 'K', 6);
  for (const e of entriesNeedingId) e.id = nextId(s, 'L', 6);
  for (const tk of ticketsNeedingId) tk.id = nextId(s, 'T', 4);
  for (const w of wishesNeedingId) w.id = nextId(s, 'W', 4);
  const needed = ticksNeedingId.length + entriesNeedingId.length + ticketsNeedingId.length + wishesNeedingId.length;
  if (needed > 0) note(`${needed} ${needed === 1 ? 'item had' : 'items had'} a missing or repeated id and got a new one.`);
  if (m.deliveredSeq > m.seq) m.deliveredSeq = m.seq;

  // ---- the savings pot and the wallet can never be below zero ----
  const inPot = potOf(s);
  if (inPot < 0) {
    addEntry(s, {
      at: ledger.length ? ledger[ledger.length - 1].at : m.createdAt, day: m.lastSeenDay, type: 'pot', sub: 'fix', amount: 0, pot: -inPot,
      by: 'app', hidden: true,
    });
    note('The savings pot added up to less than nothing. It was put right.');
  }
  const balance = balanceOf(s);
  if (balance < 0) {
    addEntry(s, {
      at: ledger.length ? ledger[ledger.length - 1].at : m.createdAt, day: m.lastSeenDay, type: 'correction', amount: -balance,
      reason: 'Repaired by the app', by: 'app', hidden: true,
    });
    note(`The coin history added up to less than zero. ${fmtCoins(-balance)} coins were added so the wallet starts at 0.`);
  }

  return { state: s, notes };
}
