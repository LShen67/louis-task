// Louis Task: looking back. The week grid, the grown-up's digest for a day, per-task numbers, and the flags.
// Pure: no clock, no storage, no page. Nothing here changes the state.

import { toDate, addDays, diffDays, mondayOf, weekdayOf, weekdayName, dayLabel, isDayKey, dayKey } from './time.js';
import {
  SKIP_REASONS, appDay, countsAsEarned, tasksInOrder, isScheduled, taskName, fillNames, fmtCoins,
} from './defaults.js';
import { sunnyTotal, levelView } from './levels.js';
import { economyWarnings } from './shop.js';
import { grownupBonusWeek, othersFirst, canTickAgain } from './rules.js';
import { countedBetween } from './goals.js';

const EMPTY = { ticks: {}, skips: {}, steps: {}, sunny: false, restDay: false };

function startOf(state) {
  if (state.meta.setupOn) return state.meta.setupOn;
  try { return dayKey(state.meta.createdAt); } catch { return null; }
}

function skipLabel(reason) {
  const r = SKIP_REASONS.find((x) => x.id === reason);
  return r ? r.label : 'Not today';
}

function cellFor(state, task, day, today) {
  const d = state.days[day] || EMPTY;
  const ticks = d.ticks[task.id] || [];
  const skip = d.skips[task.id] || null;
  const scheduled = isScheduled(state, task, day);
  const base = { day, scheduled, future: day > today };
  if (ticks.length > 0) {
    if (task.kind === 'focus') {
      return { ...base, status: 'dot', count: ticks.length, paid: ticks.filter((x) => x.paid).length };
    }
    const tick = ticks[0];
    let status = 'dot';
    if (tick.state === 'pending') status = 'pending';
    else if (tick.how === 'solo') status = 'solo';
    else if (tick.how === 'reminded') status = 'reminded';
    return {
      ...base, status, count: 1, tickId: tick.id, ledgerId: tick.ledgerId || null, how: tick.how || null,
      variant: tick.variant || null, by: tick.by, coins: tick.coins,
    };
  }
  if (skip) return { ...base, status: 'skipped', reason: skip.reason, label: skipLabel(skip.reason) };
  // A card that comes after others never showed up that day.
  if (!scheduled || (day < today && othersFirst(state, task, day))) return { ...base, status: 'off' };
  return { ...base, status: 'blank' };
}

/** How often he opened the app from one day to another: { opens, looks: just to look }. null before the app began to count. */
function opensBetween(state, from, to) {
  const lists = [state.opens || {}, state.useful || {}];
  if (!lists.some((x) => Object.keys(x).some((day) => day <= to))) return { opens: null, looks: null };
  const [looks, useful] = lists.map((x) => Object.keys(x).filter((day) => day >= from && day <= to).reduce((n, day) => n + x[day], 0));
  return { opens: looks + useful, looks };
}

/** The numbers of a week: sunny days, solo stars, coins earned and coins spent (plus a few more). */
export function weekSummary(state, monday) {
  const end = addDays(monday, 6);
  let sunnyDays = 0;
  let soloStars = 0;
  let ticks = 0;
  let focusSessions = 0;
  let recorded = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = state.days[addDays(monday, i)];
    if (!d) continue;
    if (d.sunny) sunnyDays += 1;
    let any = Object.keys(d.skips || {}).length > 0;
    for (const taskId of Object.keys(d.ticks || {})) {
      const task = state.tasks.find((x) => x.id === taskId);
      for (const t of d.ticks[taskId]) {
        any = true;
        if (task && task.kind === 'focus') focusSessions += 1;
        else ticks += 1;
        if (t.how === 'solo') soloStars += 1;
      }
    }
    if (any) recorded += 1;
  }
  let earned = 0;
  let spent = 0;
  for (const e of state.ledger) {
    if (e.day < monday || e.day > end) continue;
    if (countsAsEarned(e)) earned += e.amount;
    else if (e.type === 'spend' || e.type === 'refund') spent -= e.amount;
  }
  return { ...opensBetween(state, monday, end), sunnyDays, soloStars, earned: Math.max(0, earned), spent: Math.max(0, spent), ticks, focusSessions, recorded };
}

/**
 * Day by day, for a grown-up: the coins he earned, and what was counted for his goals. The last `n` days with today
 * last, and none from before the app was set up.
 * -> { days: [{ day, earned, puzzles, games, times }], perDay: { earned, puzzles, games }, chess, ticked: a card name or null }
 */
export function dayByDay(state, now, n = 14) {
  const last = appDay(state, toDate(now));
  const start = state.meta.setupOn || last;
  const chess = state.goals.list.some((g) => g.count && g.count.puzzles);
  const counted = state.goals.list.filter((g) => g.count && g.count.times && g.taskId);
  const task = counted.length ? state.tasks.find((t) => t.id === counted[0].taskId) : null;
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const day = addDays(last, -i);
    if (day < start) continue;
    const c = countedBetween(state, day, day);
    const d = state.days[day];
    days.push({ day, earned: 0, puzzles: c.puzzles, games: c.games, times: counted.reduce((sum, g) => sum + ((((d || {}).ticks || {})[g.taskId]) || []).length, 0) });
  }
  const byDay = new Map(days.map((d) => [d.day, d]));
  for (const e of state.ledger) if (byDay.has(e.day) && countsAsEarned(e)) byDay.get(e.day).earned += e.amount;
  for (const d of days) d.earned = Math.max(0, d.earned);
  const mean = (k) => (days.length ? Math.round(days.reduce((sum, d) => sum + d[k], 0) / days.length) : 0);
  return { days, perDay: { earned: mean('earned'), puzzles: mean('puzzles'), games: mean('games') }, chess, ticked: task ? taskName(task, state.settings) : null };
}

/**
 * One line about the week for a grown-up: what is worth a look, or that all is well. Only must-dos with at least three
 * scheduled days in the last seven count, and at most two are named, the least done first.
 * -> { ok, taskIds, text }
 */
export function weekLine(state, now) {
  // Over the last 7 days, or over 14 for a card that is on for a few days of the week only.
  const rows = taskStats(state, now).filter((r) => r.kind === 'must' && (r.last7.of >= 3 || r.of14 >= 4))
    .map((r) => ({ ...r, last7: r.last7.of >= 3 ? r.last7 : { done: r.done14, of: r.of14, text: `${r.done14} of the last ${r.of14} scheduled days` } }));
  if (!rows.length) return { ok: true, taskIds: [], text: 'It is too early to say how the tasks are going. Look again in a few days.' };
  const low = rows.filter((r) => r.last7.done * 2 < r.last7.of)
    .sort((a, b) => a.last7.done / a.last7.of - b.last7.done / b.last7.of).slice(0, 2);
  if (!low.length) return { ok: true, taskIds: [], text: 'Everything is going well.' };
  return { ok: false, taskIds: low.map((r) => r.taskId), text: `Worth a look: ${low.map((r) => `${r.name} (${r.last7.text})`).join(', and ')}.` };
}

/**
 * Numbers for each task that is on (the grown-ups' Week screen):
 * done and scheduled days over 4 and 10 weeks with percentages, the solo share, "5 of the last 7 days", and the
 * "not today" reasons of the last 4 weeks. Today counts only once it is ticked; rest days and "Nothing set today"
 * days are not counted against him.
 * -> [{ taskId, name, icon, kind, since, done4, of4, pct4, done10, of10, pct10, solo, reminded, soloShare,
 *       last7: { done, of }, skips: { tired, tricky, 'no-time', 'none-set', 'not-last-night' }, tricky14,
 *       done14, of14, lastTwenty: { count, solo } }]
 */
export function taskStats(state, now) {
  const today = appDay(state, toDate(now));
  const out = [];
  for (const task of tasksInOrder(state)) {
    if (!task.active || task.stage !== 'earning') continue;
    const since = [task.createdOn, task.activeFrom].filter(Boolean).sort().pop() || startOf(state) || today;
    const row = {
      taskId: task.id, name: taskName(task, state.settings), icon: task.icon, kind: task.kind, since,
      done4: 0, of4: 0, pct4: null, done10: 0, of10: 0, pct10: null,
      solo: 0, reminded: 0, soloShare: null,
      last7: { done: 0, of: 0 }, done14: 0, of14: 0,
      skips: { tired: 0, tricky: 0, 'no-time': 0, 'none-set': 0, 'not-last-night': 0 }, tricky14: 0,
      lastTwenty: { count: 0, solo: 0 },
    };
    for (let back = 0; back < 70; back += 1) {
      const day = addDays(today, -back);
      if (day < since) break;
      const d = state.days[day] || EMPTY;
      const ticked = (d.ticks[task.id] || []).length > 0;
      const skip = d.skips[task.id] || null;
      if (skip && back < 28 && row.skips[skip.reason] !== undefined) row.skips[skip.reason] += 1;
      if (skip && skip.reason === 'tricky' && back < 14) row.tricky14 += 1;
      let counted = ticked || (isScheduled(state, task, day) && !othersFirst(state, task, day));      // a card that never showed up was not missed
      if (skip && skip.reason === 'none-set') counted = false;
      if (d.restDay && !ticked) counted = false;
      if (back === 0 && !ticked) counted = false;
      if (!counted) continue;
      row.of10 += 1;
      if (ticked) row.done10 += 1;
      if (back < 28) {
        row.of4 += 1;
        if (ticked) row.done4 += 1;
      }
      if (back < 14) {
        row.of14 += 1;
        if (ticked) row.done14 += 1;
      }
      if (back < 7) {
        row.last7.of += 1;
        if (ticked) row.last7.done += 1;
      }
      if (ticked) {
        const how = d.ticks[task.id][0].how;
        if (how === 'solo') row.solo += 1;
        else if (how === 'reminded') row.reminded += 1;
      }
    }
    row.pct4 = row.of4 > 0 ? Math.round((row.done4 / row.of4) * 100) : null;
    row.pct10 = row.of10 > 0 ? Math.round((row.done10 / row.of10) * 100) : null;
    row.soloShare = row.solo + row.reminded > 0 ? Math.round((row.solo / (row.solo + row.reminded)) * 100) : null;
    row.last7.text = `${row.last7.done} of the last ${row.last7.of === 7 ? '7 days' : `${row.last7.of} scheduled ${row.last7.of === 1 ? 'day' : 'days'}`}`;

    // The last 20 completions among the days that are kept one by one.
    const days = Object.keys(state.days).sort().reverse();
    for (const day of days) {
      if (row.lastTwenty.count >= 20) break;
      const list = state.days[day].ticks[task.id] || [];
      if (!list.length) continue;
      row.lastTwenty.count += 1;
      if (list[0].how === 'solo') row.lastTwenty.solo += 1;
    }
    out.push(row);
  }
  return out;
}

/**
 * The grid for the week that starts on `monday` (any day of the week will do; left out: this week).
 * Rows are his tasks, columns the seven days. Cell status: 'solo' (gold star), 'reminded' (teal tick),
 * 'dot' (fun task, eye break, or a session with no star question), 'pending' (outlined coin), 'skipped' (leaf),
 * 'blank' (nothing), 'off' (not scheduled: pale hatch).
 */
export function weekView(state, monday, now) {
  const at = toDate(now);
  const today = appDay(state, at);
  const mon = mondayOf(isDayKey(monday) ? monday : today);
  const thisMonday = mondayOf(today);
  const start = startOf(state) || today;
  // Weeks that have been folded away can no longer be shown day by day.
  const firstMonday = state.archive ? state.archive.before : mondayOf(start < today ? start : today);

  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(mon, i);
    const d = state.days[day];
    days.push({
      day, weekday: weekdayOf(day), label: weekdayName(day), letter: weekdayName(day).charAt(0), date: dayLabel(day),
      isToday: day === today, isFuture: day > today, sunny: !!(d && d.sunny), restDay: !!(d && d.restDay),
      recorded: !!d && (Object.keys(d.ticks || {}).length > 0 || Object.keys(d.skips || {}).length > 0),
    });
  }

  const stats = new Map(taskStats(state, at).map((r) => [r.taskId, r]));
  const rows = [];
  for (const task of tasksInOrder(state)) {
    const cells = days.map((d) => cellFor(state, task, d.day, today));
    const touched = cells.some((c) => c.status !== 'off' && c.status !== 'blank');
    const on = task.active && task.stage === 'earning';
    if (!on && !touched) continue;
    if (!touched && task.repeat.type === 'once' && (task.repeat.date < mon || task.repeat.date > addDays(mon, 6))) continue;
    rows.push({
      taskId: task.id, name: taskName(task, state.settings), icon: task.icon, kind: task.kind,
      active: !!task.active, stage: task.stage, coins: task.coins,
      cells,
      done: cells.filter((c) => ['solo', 'reminded', 'dot', 'pending'].includes(c.status)).length,
      stats: stats.get(task.id) || null,
    });
  }

  const summary = weekSummary(state, mon);
  const last = weekSummary(state, addDays(mon, -7));
  const suns = sunnyTotal(state);
  const level = levelView(state, at);
  return {
    monday: mon, sunday: addDays(mon, 6),
    label: `${dayLabel(mon)} to ${dayLabel(addDays(mon, 6))}`,
    isThisWeek: mon === thisMonday,
    prevMonday: addDays(mon, -7), nextMonday: addDays(mon, 7),
    hasPrev: mon > firstMonday, hasNext: mon < thisMonday,
    days, rows,
    summary, last, hasLast: addDays(mon, -7) >= firstMonday,
    caption: summary.sunnyDays === 0 ? '' : `${summary.sunnyDays} sunny ${summary.sunnyDays === 1 ? 'day' : 'days'} this week`,
    totals: {
      sunnyDays: suns, bestRun: level.bestRun, currentRun: level.currentRun, showRun: level.showRun,
      nextMedal: level.nextMedal, medals: level.medals,
    },
  };
}

/**
 * A week for a grown-up to read: what he did by himself, what took a reminder, what was left out, and how that compares
 * with the weeks before. Only must-dos count: the other cards ask nobody "by myself?". Today counts once it is ticked.
 * -> { monday, label, done, of, solo, reminded, share, before: { label, share } | null,
 *      own: [name], reminders: [{ name, n, of }], left: [{ name, n, of }], weeks: [{ monday, label, share, done, sunny }], text: [lines] }
 */
export function weekReport(state, monday, now) {
  const today = appDay(state, toDate(now));
  const start = startOf(state) || today;
  const tasks = tasksInOrder(state).filter((x) => x.kind === 'must');
  const week = (mon) => {
    const out = { monday: mon, label: dayLabel(mon), done: 0, of: 0, solo: 0, reminded: 0, sunny: 0, rows: [] };
    for (let i = 0; i < 7; i += 1) if ((state.days[addDays(mon, i)] || EMPTY).sunny) out.sunny += 1;
    for (const task of tasks) {
      const row = { name: taskName(task, state.settings), icon: task.icon, done: 0, of: 0, solo: 0, reminded: 0 };
      for (let i = 0; i < 7; i += 1) {
        const day = addDays(mon, i);
        if (day > today) break;
        const d = state.days[day] || EMPTY;
        const tick = (d.ticks[task.id] || [])[0];
        const skip = d.skips[task.id];
        if (!tick) {
          const asked = day >= start && day !== today && task.active && task.stage === 'earning' && isScheduled(state, task, day)
            && !othersFirst(state, task, day)                            // it never showed up
            && !(!skip && day === addDays(today, -1) && canTickAgain(state, { taskId: task.id, day, now }));     // he is still asked about last night
          if (!asked || d.restDay || (skip && skip.reason === 'none-set')) continue;
        }
        row.of += 1;
        if (!tick) continue;
        row.done += 1;
        if (tick.how === 'solo') row.solo += 1;
        else if (tick.how === 'reminded') row.reminded += 1;
      }
      if (!row.of) continue;
      for (const k of ['done', 'of', 'solo', 'reminded']) out[k] += row[k];
      out.rows.push(row);
    }
    out.share = out.solo + out.reminded ? Math.round((out.solo / (out.solo + out.reminded)) * 100) : null;
    return out;
  };
  const mon = mondayOf(isDayKey(monday) ? monday : today);
  const first = state.archive ? state.archive.before : mondayOf(start < today ? start : today);
  const weeks = [];
  for (let k = 5; k >= 0; k -= 1) if (addDays(mon, -7 * k) >= first) weeks.push(week(addDays(mon, -7 * k)));
  const it = weeks.length ? weeks[weeks.length - 1] : week(mon);
  const before = [...weeks].slice(0, -1).reverse().find((w) => w.share !== null) || null;
  const own = it.rows.filter((r) => r.solo === r.of).map((r) => r.name);
  const reminders = it.rows.filter((r) => r.reminded).sort((a, b) => b.reminded / b.done - a.reminded / a.done || b.reminded - a.reminded)
    .map((r) => ({ name: r.name, n: r.reminded, of: r.done }));
  const left = it.rows.filter((r) => r.done < r.of).sort((a, b) => (b.of - b.done) / b.of - (a.of - a.done) / a.of || (b.of - b.done) - (a.of - a.done))
    .map((r) => ({ name: r.name, n: r.of - r.done, of: r.of }));

  const name = (state.settings.childName || '').trim() || 'He';
  const label = `${dayLabel(mon)} to ${dayLabel(addDays(mon, 6))}`;
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const text = [];
  if (!it.done) text.push(`${name} has not ticked any must-do cards in this week.`);
  else {
    text.push(`${name} did ${it.done} of ${it.of} tasks${it.share === null ? '' : `, ${it.solo} of them by himself${it.solo + it.reminded === it.done ? ` (${it.share}%)` : ''}`}.`);
    if (before && it.share !== null) {
      const by = it.share - before.share;
      text.push(Math.abs(by) < 5 ? `That is about the same as the week of ${before.label} (${before.share}%).`
        : `That is ${by > 0 ? 'more' : 'less'} than in the week of ${before.label} (${before.share}%).`);
    }
    if (own.length) text.push(`Every time, and without a reminder: ${own.join(', ')}.`);
    if (reminders.length) text.push(`With a reminder: ${reminders.slice(0, 4).map((r) => `${r.name} (${times(r.n)})`).join(', ')}.`);
    if (left.length) text.push(`Left out: ${left.slice(0, 4).map((r) => `${r.name} (${times(r.n)})`).join(', ')}.`);
    if (it.sunny) text.push(`Sunny days: ${it.sunny}.`);
  }
  return {
    monday: mon, label, done: it.done, of: it.of, solo: it.solo, reminded: it.reminded, share: it.share, sunny: it.sunny,
    before: before ? { label: before.label, share: before.share } : null, own, reminders, left,
    weeks: weeks.map((w) => ({ monday: w.monday, label: w.label, share: w.share, done: w.done, of: w.of, sunny: w.sunny })), text,
  };
}

/** From Monday to Wednesday: the Monday of last week, when that week has enough in it to report on. Else null. */
export function reportDue(state, now) {
  const today = appDay(state, toDate(now));
  const mon = mondayOf(today);
  if (diffDays(today, mon) > 2) return null;
  const last = addDays(mon, -7);
  if (state.archive && last < state.archive.before) return null;
  return weekSummary(state, last).recorded >= 3 ? last : null;
}

/**
 * The grown-up's digest for one day: what he did, what he did by himself, any "Not today" reasons, the coins of the
 * day, and one suggested sentence to say out loud. With no day it is the app day.
 */
export function digest(state, theDay) {
  const day = isDayKey(theDay) ? theDay : state.meta.lastSeenDay; // no day given: the app day
  const d = state.days[day] || EMPTY;
  const did = [];
  const solo = [];
  const reminded = [];
  const waiting = [];
  const skipped = [];
  let focusSessions = 0;
  for (const task of tasksInOrder(state)) {
    const ticks = d.ticks[task.id] || [];
    const name = taskName(task, state.settings);
    if (ticks.length > 0) {
      if (task.kind === 'focus') {
        focusSessions += ticks.length;
        did.push({ taskId: task.id, name, icon: task.icon, kind: task.kind, status: 'dot', how: null, count: ticks.length });
        continue;
      }
      const tick = ticks[0];
      let status = 'dot';
      if (tick.state === 'pending') status = 'pending';
      else if (tick.how === 'solo') status = 'solo';
      else if (tick.how === 'reminded') status = 'reminded';
      const item = {
        taskId: task.id, name, icon: task.icon, kind: task.kind, status, how: tick.how || null, tickId: tick.id,
        variant: tick.variant || null, job: tick.job || null, by: tick.by, count: 1,
      };
      did.push(item);
      if (tick.how === 'solo') solo.push(item);
      if (tick.how === 'reminded') reminded.push(item);
      if (tick.state === 'pending') waiting.push(item);
    }
    const skip = d.skips[task.id];
    if (skip) skipped.push({ taskId: task.id, name, icon: task.icon, reason: skip.reason, label: skipLabel(skip.reason) });
  }
  let coins = 0;
  for (const e of state.ledger) {
    if (e.day === day && countsAsEarned(e)) coins += e.amount;
  }

  const pastOf = (item) => {
    const task = state.tasks.find((x) => x.id === item.taskId);
    return task && task.past ? fillNames(task.past, state.settings) : `did "${item.name}"`;
  };
  const turn = isDayKey(day) ? Math.abs(diffDays(day, '2024-01-01')) : 0;
  let sentence;
  if (solo.length > 0) {
    const pick = solo[turn % solo.length];
    sentence = turn % 2 === 0
      ? `You ${pastOf(pick)} without anyone asking. I noticed.`
      : `You ${pastOf(pick)} by yourself. That took remembering.`;
  } else if (reminded.length > 0) {
    const pick = reminded[turn % reminded.length];
    sentence = `You ${pastOf(pick)} today, and you said straight out that you had a reminder. Thank you for that.`;
  } else if (did.length > 0) {
    const pick = did[turn % did.length];
    sentence = pick.kind === 'focus'
      ? `You rested your eyes ${focusSessions === 1 ? 'once' : `${focusSessions} times`} today. Well remembered.`
      : `You ${pastOf(pick)} today. I liked seeing that.`;
  } else {
    sentence = 'Nothing was ticked today. No need to mention it: tomorrow is a fresh start.';
  }

  return {
    day, dayName: isDayKey(day) ? weekdayName(day, true) : '',
    did, solo, reminded, waiting, skipped, focusSessions,
    ...opensBetween(state, day, day),
    coins: Math.max(0, coins), sunny: !!d.sunny, restDay: !!d.restDay,
    sentence,
  };
}

/**
 * Things a grown-up may want to look at, as plain lines: { id, kind, text, taskId?, ticketId?, rewardId? }.
 * kind: 'graduate' (ready to graduate), 'hard' (finding it hard), 'ticket' (waiting over 3 days),
 * 'backup' (older than 14 days), 'clock' (the clock looks wrong), 'economy' (the two warnings),
 * 'bonus' (more than 60 surprise coins this week), 'busy' (a day with more than 8 must-dos).
 */
export function flags(state, now) {
  const at = toDate(now);
  const today = appDay(state, at);
  const out = [];
  if (!state.meta.setupDone) return out;

  if (state.meta.clockOdd) {
    out.push({
      id: 'clock', kind: 'clock',
      text: `The clock looks wrong. The app is staying on ${dayLabel(today)}. If the device date is right, choose "Use the device date" in Settings.`,
    });
  }

  // Days in the last 14 on which the app was used at all. After a fortnight away nothing is "hard": it was just away.
  let used14 = 0;
  for (let back = 0; back < 14; back += 1) {
    const d = state.days[addDays(today, -back)];
    if (d && (Object.keys(d.ticks || {}).length > 0 || Object.keys(d.skips || {}).length > 0)) used14 += 1;
  }

  for (const row of taskStats(state, at)) {
    const age = diffDays(today, row.since);
    if (row.kind === 'must' && age >= 70 && row.pct10 !== null && row.pct10 >= 80
      && row.lastTwenty.count >= 20 && row.lastTwenty.solo >= 16) {
      out.push({
        id: `graduate:${row.taskId}`, kind: 'graduate', taskId: row.taskId,
        text: `"${row.name}" looks ready to graduate: done on ${row.pct10}% of its days, and ${row.lastTwenty.solo} of the last 20 by himself.`,
      });
    }
    // The Fun shelf is his to use or not.
    const low = row.kind === 'must' && age >= 14 && used14 >= 7 && row.of14 >= 5 && row.done14 / row.of14 < 0.5;
    if (row.kind !== 'focus' && (row.tricky14 >= 3 || low)) {
      out.push({
        id: `hard:${row.taskId}`, kind: 'hard', taskId: row.taskId,
        text: row.tricky14 >= 3
          ? `"${row.name}" was marked "Too tricky" ${row.tricky14} times in two weeks. Try lowering the bar, for example fewer steps or a shorter session.`
          : `"${row.name}" was done on ${row.done14} of its last ${row.of14} days. Try lowering the bar, for example fewer steps or a shorter session.`,
      });
    }
  }

  for (const tk of state.shop.tickets) {
    if (tk.state !== 'waiting') continue;
    const waited = Math.floor((at.getTime() - new Date(tk.boughtAt).getTime()) / 86400000);
    if (waited > 3) {
      out.push({
        id: `ticket:${tk.id}`, kind: 'ticket', ticketId: tk.id,
        text: `The ticket "${tk.name}" has been waiting ${waited} days. Give it soon, or hand it back.`,
      });
    }
  }

  const start = startOf(state);
  if (state.meta.tag) {
    // Sync is on, so there is a second copy already.
  } else if (state.meta.lastExportAt) {
    const age = Math.floor((at.getTime() - new Date(state.meta.lastExportAt).getTime()) / 86400000);
    if (age > 14) out.push({ id: 'backup', kind: 'backup', text: `The last backup was ${age} days ago. Save a new one in Settings.` });
  } else if (start && diffDays(today, start) >= 14) {
    out.push({ id: 'backup', kind: 'backup', text: 'There is no backup yet. Save one in Settings so nothing is lost.' });
  }

  for (const w of economyWarnings(state, at)) {
    out.push({ id: `economy:${w.id}${w.rewardId ? `:${w.rewardId}` : ''}`, kind: 'economy', rewardId: w.rewardId || null, text: w.text });
  }

  const gifts = grownupBonusWeek(state, at);
  if (gifts > 60) {
    out.push({
      id: 'bonus', kind: 'bonus',
      text: `Surprise bonuses add up to ${fmtCoins(gifts)} coins this week. Keep them rare so tasks stay the main way to earn.`,
    });
  }

  let busiest = 0;
  for (let wd = 0; wd < 7; wd += 1) {
    const school = state.settings.schoolDays.includes(wd);
    const n = state.tasks.filter((t) => {
      if (!t.active || t.stage !== 'earning' || t.kind !== 'must') return false;
      const r = t.repeat || { type: 'daily' };
      if (r.type === 'once') return false;
      if (r.type === 'weekdays' && !r.days.includes(wd)) return false;
      if (t.schoolOnly && !school) return false;
      if (t.schoolNext && !state.settings.schoolDays.includes((wd + 1) % 7)) return false;
      return true;
    }).length;
    busiest = Math.max(busiest, n);
  }
  if (busiest > 8) {
    out.push({ id: 'busy', kind: 'busy', text: `Some days have ${busiest} must-dos. A shorter list is easier to finish.` });
  }

  return out;
}
