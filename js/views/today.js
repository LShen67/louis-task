// Louis Task: Today, the home screen.
// Everything on it comes from rules.dayView(): this file never works out a rule itself.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import * as rules from '../rules.js';
import { POT, UNDO_MINUTES } from '../defaults.js';
import { levelView } from '../levels.js';
import * as lines from '../lines.js';
import * as fx from '../fx.js';
import { tummy, happiness, tripNow } from '../pet.js';
import { potTip, putIn, tipSeen } from '../pot.js';
import { goalsView } from '../goals.js';
import { cheerWeek, openTyped, lichessTools } from './goals.js';
import { openTaskSheet, openFocusSheet, rectOfTask, eyeDots } from './tasksheet.js';

const MAX_CARDS = 6;                 // cards shown at once before "More"
const SAID_MS = 60000;               // how long the companion keeps saying what he just did
const CARD_STATE = {
  todo: 'todo', pending: 'pending', solo: 'star', reminded: 'tick', done: 'tick', skipped: 'folded', nextDay: 'todo',
};

function artSpan(name, className, ...args) {
  return ui.h('span', { class: ['td-art', className], 'aria-hidden': 'true', html: ui.artMarkup(name, ...args) });
}

// ---------------------------------------------------------------------------
// The top: companion, stars, week strip, goal
// ---------------------------------------------------------------------------

function heroNode(app, view, mem, now) {
  const c = view.companion || {};
  const recent = mem.said && now.getTime() - mem.said.at >= 0 && now.getTime() - mem.said.at < SAID_MS;
  const greeting = lines.greeting({
    part: view.tab, name: view.childName, left: sort(view).now.filter((c) => c.status === 'todo').length, leftAll: view.left.count,
    cards: view.cards.length, nothingLeft: view.allDone.nothingLeft, seed: view.day,
  });
  const belly = view.companion ? tummy(app.state, now) : null;
  const hungry = !!belly && belly.level === 'hungry';
  const text = recent ? mem.said.text : hungry ? `My tummy is rumbling${view.childName ? `, ${view.childName}` : ''}. Can you feed me?` : greeting;
  const says = ui.monsterSays(app, {
    text, stage: c.stage, hat: c.hat === undefined ? undefined : c.hat,
    mood: hungry && !recent ? 'hungry' : view.allDone.nothingLeft ? 'cheer' : 'happy', wrapClass: 'td-hero__says',
  });
  const bubble = says.querySelector('.bubble');
  if (bubble) {
    bubble.dataset.tdBubble = '';
    bubble.setAttribute('aria-live', 'polite');
  }
  const hero = ui.h('div.td-hero', null, says);

  let lv = null;
  try {
    lv = levelView(app.state, now);
  } catch (err) { /* the line below is only a nicety */ }
  if (lv && view.companion && lv.nextGrow) {
    hero.append(ui.h('p.td-solo', { id: 'td-solo', dataset: { togo: String(lv.nextGrow.toGo) } },
      artSpan('starSvg', 'td-solo__star'),
      ui.h('span.td-solo__text', null, lv.nextGrow.text)));
  }
  if (belly && (hungry || belly.level === 'peckish')) {
    hero.append(ui.h('div.td-feed', null, ui.button(`Feed ${view.companion.name || 'my pet'}`, { href: '#/pet', kind: hungry ? 'gold' : 'ghost', small: true, icon: '🍎', id: 'td-feed' })));
  } else if (belly) {
    // One wish at a time, and food comes first.
    const joy = happiness(app.state, now);
    if (joy && joy.level === 'low' && !tripNow(app.state, now)) {
      hero.append(ui.h('div.td-feed', null, ui.button(`Take ${view.companion.name || 'my pet'} out`, { href: '#/pet', kind: 'ghost', small: true, icon: '🎠', id: 'td-out' })));
    }
  }
  return hero;
}

function slotArt(slot) {
  if (!slot.filled) return artSpan('starSvg', 'td-slot__art', { empty: true });
  const how = slot.how === 'pending' ? slot.answer : slot.how;
  if (how === 'solo') return artSpan('starSvg', 'td-slot__art');
  if (how === 'focus') return ui.h('span.td-slot__eye.emoji', { 'aria-hidden': 'true' }, slot.icon || '👀');
  return artSpan('tickSvg', 'td-slot__art', { badge: true });
}

function starsNode(view) {
  const s = view.stars;
  if (!s.threshold) return null;
  const slots = ui.h('div.td-slots');
  for (const slot of s.slots) {
    slots.append(ui.h('span', {
      class: ['td-slot', slot.filled && 'is-filled', slot.how && `td-slot--${slot.how}`],
      dataset: { how: slot.how || 'empty' },
    }, slotArt(slot)));
  }
  if (s.more > 0) slots.append(ui.h('span.td-slots__more', null, `+${s.more}`));
  let caption;
  if (view.sunny) caption = 'Sunny day!';
  else caption = s.toGo === 1 ? '1 more for a sunny day' : `${s.toGo} more for a sunny day`;
  const label = `${Math.min(s.filled, s.threshold)} of ${s.threshold} stars today. ${caption}`;
  return ui.h('div.td-stars', { role: 'img', 'aria-label': label, dataset: { filled: String(s.filled), sunny: view.sunny ? 'true' : 'false' } },
    slots,
    ui.h('span.td-stars__caption', { 'aria-hidden': 'true' },
      view.sunny ? artSpan('sunSvg', 'td-stars__sun') : null, caption));
}

function weekNode(view) {
  const row = ui.h('ol.td-week__days');
  for (const d of view.week.days) {
    const name = ui.weekdayName(d.weekday, true);
    row.append(ui.h('li', {
      class: ['td-day', d.sunny && 'is-sunny', d.isToday && 'is-today', d.isFuture && 'is-future'],
      'aria-label': name + (d.sunny ? ', a sunny day' : '') + (d.isToday ? ', today' : ''),
      dataset: { day: d.day, sunny: d.sunny ? 'true' : 'false' },
    },
    ui.h('span.td-day__dot.td-art', { 'aria-hidden': 'true', html: d.sunny ? ui.artMarkup('sunSvg') : '' }),
    ui.h('span.td-day__letter', { 'aria-hidden': 'true' }, d.letter)));
  }
  return ui.h('div.td-week', null, row,
    view.week.caption ? ui.h('p.td-week__caption', null, view.week.caption) : null);
}

function goalNode(view) {
  const g = view.goal;
  if (!g) return null;
  return ui.h('a.card.card--tap.td-goal', { href: '#/shop', id: 'td-goal', 'aria-label': `My goal: ${g.name}. ${g.text} Open the Shop` },
    ui.h('span.td-goal__head', null,
      ui.h('span.td-goal__icon.emoji', { 'aria-hidden': 'true' }, g.icon),
      ui.h('span.td-goal__name', null, g.name),
      g.ready ? ui.h('span.tag', null, 'Ready') : null),
    ui.progress({ value: g.have, max: g.price, gold: true, text: g.text, label: 'My goal' }));
}

/** Once a week: what half of his coins would grow to in his savings pot, in a week and in a year. */
function tipNode(app, now) {
  const tip = potTip(app.state, now);
  if (!tip) return null;
  const { put, pot, wallet } = tip;
  // The card goes at once and his tasks move up under his finger, so a second fast tap is caught.
  const answer = (change, after) => {
    ui.tapShield();
    const result = app.commit(change);
    if (!result.ok) app.toast(result.message);
    else if (after) after();
  };
  const seen = () => answer((s) => tipSeen(s, app.now()));
  const save = () => answer((s) => putIn(s, { coins: put, now: app.now() }), () => {
    audio.done();
    app.toast(`${ui.coinsText(put)} are in your pot.`);
  });
  const tile = (label, then) => ui.h('li.td-tip__tile', null,
    ui.h('span.td-tip__when', null, label),
    ui.coins(then.coins, { size: 'lg' }),
    ui.h('span.td-tip__more', null, `${ui.fmt(then.more)} more`));

  return ui.h('section.card.td-tip', { id: 'td-tip', 'aria-label': 'My savings pot' },
    ui.h('h2.td-tip__title', null, ui.emoji('🐷'), put ? ' Save some coins?' : ' Your savings are growing'),
    ui.h('p', null, put
      ? `You have ${ui.coinsText(wallet)}. What if you put half of them, ${wallet % 2 ? 'about ' : ''}${ui.fmt(put)}, in your savings pot${pot ? `, with the ${ui.fmt(pot)} in it,` : ''} and leave them there?`
      : `You have ${ui.coinsText(pot)} in your savings pot. What if you leave them there?`),
    ui.h('ul.td-tip__tiles', null, tile('After 1 week', tip.week), tile('After 1 year', tip.year)),
    ui.h('p.muted.small', { id: 'td-tip-when' }, `The ${put ? 'first' : 'next'} ${ui.fmt(tip.week.more)} grow on ${ui.fmtDayLong(tip.week.day)}, after a whole week.`
      + `${tip.most ? ` ${POT.most} a week is the most.` : ''} You can take your coins out at any time.`),
    ui.h('div.td-tip__btns', null, put
      ? [ui.button(`Put ${ui.fmt(put)} in`, { id: 'td-tip-put', kind: 'gold', onClick: save }), ui.button('Not this week', { id: 'td-tip-no', kind: 'ghost', onClick: seen })]
      : ui.button('OK', { id: 'td-tip-ok', kind: 'primary', onClick: seen })));
}

/** His goals for the year: only the next step of each. The whole paths are a tap away. */
function goalsNode(app, now) {
  const v = goalsView(app.state, now);
  const going = v.goals.filter((g) => g.next);
  if (!going.length) return null;
  // A number of the week that has just become full is cheered right here: the line sparkles and his pet hops.
  const fresh = new Set([...cheerWeek(app)].map((key) => key.split(':')[0]));
  if (fresh.size) Promise.resolve().then(() => { const pet = document.querySelector('.td-hero .monster'); if (pet) pet.classList.add('is-hop'); });
  return ui.h('a.card.card--tap.td-goals', { href: '#/goals', id: 'td-goals', 'aria-label': `${v.title}. ${going.map((g) => `${g.name}, ${g.next.done ? '' : 'next step: '}${g.next.text}`).join('. ')}. Open my goals` },
    ui.h('span.td-goals__title', { 'aria-hidden': 'true' }, v.title),
    ui.h('span.td-goals__list', { 'aria-hidden': 'true' }, going.map((g) => ui.h('span', { class: ['td-goals__item', fresh.has(g.id) && 'is-cheer'], dataset: { goal: g.id } },
      ui.h('span.td-goals__icon.emoji', null, g.icon),
      ui.h('span.td-goals__main', null,
        ui.h('span.td-goals__next', null, g.next.text),
        ui.h('span.td-goals__sub', null, g.meters ? soFar(g) : `${g.name}: step ${g.done + 1} of ${g.total}${practiceWords(g)}`))))));
}

/**
 * Today's puzzles towards his pace a day, where he looks every day: a bar, a way to type his number, and the Lichess
 * buttons. Never a zero: before the first puzzle it says what the plan is.
 */
function puzzlesNode(app, now) {
  const goal = goalsView(app.state, now).goals.find((g) => g.lichess && !g.finished);
  const m = goal && goal.meters.find((x) => x.id === 'puzzles');
  if (!m || !m.day || m.done) return null;
  const d = m.day;
  const full = d.have >= d.to;
  return ui.card({ class: 'td-puzzles', id: 'td-puzzles' },
    ui.h('h2.td-puzzles__title', null, ui.emoji(goal.icon), ' Puzzles today'),
    ui.progress({
      value: d.have, max: d.to, gold: full, label: 'Puzzles today',
      text: full ? `${ui.plural(d.have, 'puzzle')}. Done for today!` : d.have > 0 ? `${ui.fmt(d.have)} of ${ui.fmt(d.to)}` : `${ui.plural(d.to, 'puzzle')} is the plan`,
    }),
    ui.h('div.td-puzzles__row', null, ui.button(goal.typedToday ? `Today: ${ui.fmt(goal.typedToday)}. Change it` : 'I solved puzzles today', {
      kind: 'ghost', small: true, id: 'td-puzzles-type', onClick: () => openTyped(app, goal),
    })),
    lichessTools(app, goal, 'td-lichess'));
}

/** Practising for a goal with steps, this week: said once there is something to say, and never a zero. */
function practiceWords(goal) {
  const p = goal.practice;
  if (!p || !p.have) return '';
  return p.have >= p.to ? '. Practice this week: done!' : `. Practice this week: ${p.have} of ${p.to}`;
}

/** A goal that counts by itself: what he has so far, and never a zero. */
function soFar(goal) {
  const parts = goal.meters.filter((m) => m.have > 0).map((m) => `${ui.plural(m.have, m.one)}${m.id === 'times' ? ' this year' : ''}`);
  return parts.length ? `So far: ${parts.join(' and ')}` : goal.name;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function cardNote(card) {
  if (card.status === 'nextDay') return 'Tick this in the morning';
  if (card.status === 'skipped') return card.skip ? card.skip.label : 'Not today';
  if (card.status === 'pending') return 'On its way';
  if (card.status !== 'todo') {
    if (card.variant === 'mini') return 'Mini session';
    return card.job || '';
  }
  if (card.timer) {
    if (card.timer.running) return card.timer.finished && card.timer.type === 'brush' ? 'Timer finished' : 'Timer running';
    return card.timer.type === 'brush' ? `${Math.round(card.timer.seconds / 60) || 2}-minute timer` : 'With a timer';
  }
  if (card.steps && card.steps.done > 0) return `${card.steps.done} of ${card.steps.total} steps`;
  return '';
}

function undoButton(app, card) {
  return ui.button('Oops, undo', {
    kind: 'link', icon: '↩️', id: `td-undo-${card.taskId}`, class: 'td-undo',
    onClick: () => {
      const result = app.commit((s) => rules.undoTick(s, { tickId: card.undo.tickId, now: app.now() }));
      app.toast(result.ok ? 'Undone. The card is back.' : result.message);
    },
  });
}

/** The goal that a card counts for, while that goal is not finished: its name, or null. */
function goalFor(app, taskId) {
  const goal = goalsView(app.state, app.now()).goals.find((g) => g.taskId === taskId && !g.finished);
  return goal ? goal.name : null;
}

function cardNode(app, card, mem) {
  const state = CARD_STATE[card.status] || 'todo';
  const forGoal = goalFor(app, card.taskId);
  let label = null;
  if (card.status === 'done') label = `${card.name}. Done`;
  if (card.status === 'nextDay') label = `${card.name}. Tick this in the morning`;
  const el = ui.taskCard({
    icon: card.icon, name: card.name, coins: card.paid || card.coins, state, note: [cardNote(card), forGoal ? `🎯 ${forGoal}` : ''].filter(Boolean).join(' · '), label,
    id: `td-card-${card.taskId}`, dataset: { task: card.taskId, status: card.status },
    class: card.status === 'nextDay' ? 'td-card--morning' : null,
    onClick: () => openTaskSheet(app, card.taskId),
  });
  const wrap = ui.h('div.td-cardwrap', { class: mem.freshNow === card.taskId ? 'td-fresh' : null }, el);
  if (card.undo && card.undo.offered) wrap.append(undoButton(app, card));
  return wrap;
}

const PARTS = ['morning', 'afternoon', 'evening'];

/**
 * His cards in three heaps. now: still to do in this part of the day or left over from an earlier one, and a card he has
 * just ticked, for as long as it can be undone. later: for a later part of the day. finished: done, or not today.
 */
function sort(view) {
  const here = PARTS.indexOf(view.tab);
  const heaps = { now: [], later: [], finished: [] };
  for (const card of view.cards) {
    const block = card.block === 'any' ? 0 : PARTS.indexOf(card.block);
    if (card.undo && card.undo.offered) heaps.now.push(card);
    else if (card.status !== 'todo' && card.status !== 'nextDay') heaps.finished.push(card);
    else if (block <= here || (card.timer && card.timer.running)) heaps.now.push(card);
    else heaps.later.push(card);
  }
  return heaps;
}

function gridOf(app, cards, mem) {
  return ui.h('div.td-cards.grid-2', null, cards.map((card) => cardNode(app, card, mem)));
}

function foldsNode(app, heaps, mem) {
  const one = (id, title, cards) => (cards.length
    ? ui.fold({ id: `td-${id}`, title, count: cards.length, open: mem.open[id], onToggle: (on) => { mem.open[id] = on; } }, gridOf(app, cards, mem))
    : null);
  return [one('later', 'Later today', heaps.later), one('finished', 'Finished today', heaps.finished)];
}

/** What is left to do now. The rest of the day and what is finished are folded away underneath. */
function listNode(app, view, mem) {
  const heaps = sort(view);
  const tab = view.tabs.find((t) => t.id === view.tab) || view.tabs[0];
  const icons = { morning: '🌅', afternoon: view.schoolDay ? '🎒' : '☀️', evening: '🌙' };
  const sec = ui.h('section.td-list', { 'aria-label': 'To do now', dataset: { tab: view.tab } },
    ui.h('h2.td-sub', null, ui.emoji(icons[view.tab]), ` ${tab.label}`));
  if (heaps.now.length) {
    const more = heaps.now.length > MAX_CARDS && !mem.more;
    sec.append(gridOf(app, more ? heaps.now.slice(0, MAX_CARDS) : heaps.now, mem));
    if (heaps.now.length > MAX_CARDS) {
      sec.append(ui.button(more ? `More (${heaps.now.length - MAX_CARDS})` : 'Show fewer', {
        kind: 'ghost', id: 'td-more', class: 'td-more', icon: ui.icon(more ? 'down' : 'up'),
        onClick: () => {
          mem.more = more;
          app.rerender();
        },
      }));
    }
  } else {
    sec.append(ui.h('p.td-list__empty', null, 'All done for now.'));
  }
  for (const fold of foldsNode(app, heaps, mem)) if (fold) sec.append(fold);
  return sec;
}

function allDoneNode(app, view, mem) {
  const c = view.companion || {};
  const heaps = sort(view);
  const sec = ui.h('section.td-alldone', { 'aria-label': 'All done', dataset: { allDone: 'true' } });
  const markup = ui.artMarkup('hammockSvg', c.id, { stage: c.stage, hat: c.hat, paint: c.paint, extra: c.extra, wear: c.wear });
  sec.append(ui.h('div.card.td-alldone__scene', null,
    markup ? ui.h('div.td-alldone__art', { 'aria-hidden': 'true', html: markup }) : ui.monster(app, { size: 'lg' }),
    ui.h('h2.td-alldone__title', null, "That's everything. Go and play.")));

  const morning = view.cards.filter((x) => x.status === 'nextDay');
  if (morning.length) sec.append(ui.h('p.td-alldone__note', null, ui.emoji('🌙'), ' Tick these in the morning'), gridOf(app, morning, mem));
  const fresh = heaps.now.filter((x) => x.status !== 'nextDay');
  if (fresh.length) sec.append(gridOf(app, fresh, mem));
  for (const fold of foldsNode(app, { later: [], finished: heaps.finished }, mem)) if (fold) sec.append(fold);
  return sec;
}

// ---------------------------------------------------------------------------
// Last night, Fun shelf, Focus
// ---------------------------------------------------------------------------

/** What he has just answered in the strip, with a way back for 10 minutes. */
function lastNightUndo(app, strip, a) {
  const said = !a.tickId ? 'Not last night' : a.how === 'reminded' ? 'Yes, someone reminded me' : a.how === 'solo' ? 'Yes, by myself' : 'Yes';
  return ui.h('div.td-ln__said', { dataset: { lastNightSaid: a.taskId } },
    ui.h('span.td-ln__said-text', null, ui.emoji(a.icon), ` ${a.name}: ${said}`),
    ui.button('Oops, undo', {
      kind: 'link', icon: '↩️', id: `td-ln-undo-${a.taskId}`, class: 'td-ln__undo',
      onClick: () => {
        const result = app.commit((s) => (a.tickId
          ? rules.undoTick(s, { tickId: a.tickId, now: app.now() })
          : rules.unskipTask(s, { taskId: a.taskId, day: strip.day, now: app.now() })));
        ui.tapShield();
        app.toast(result.ok ? 'Undone. The question is back.' : result.message);
      },
    }));
}

function lastNightNode(app, strip) {
  if (!strip || !strip.open || !(strip.cards.length || strip.answered.length)) return null;
  const sec = ui.h('section.td-ln', { 'aria-label': 'Last night' },
    ui.h('h2.td-ln__title', null, ui.emoji('🌙'), ' Last night'));
  for (const c of strip.cards) {
    const item = ui.h('div.td-ln__item', { dataset: { lastNight: c.taskId } });
    // An answered card goes at once and the next question moves up under his finger, so a second fast tap is caught.
    const answer = (how) => {
      ui.tapShield();
      const from = item.getBoundingClientRect();
      const result = app.commit((s) => rules.completeTask(s, { taskId: c.taskId, day: strip.day, how, now: app.now() }));
      if (result.ok) app.celebrate(result.events, { from });
      else app.toast(result.message);
    };
    const no = () => {
      ui.tapShield();
      const result = app.commit((s) => rules.skipTask(s, { taskId: c.taskId, day: strip.day, reason: c.no.reason, now: app.now() }));
      if (!result.ok) app.toast(result.message);
      else if (result.events && result.events.length) app.celebrate(result.events);
    };
    item.append(ui.h('div.td-ln__q', null,
      ui.h('span.td-ln__icon.emoji', { 'aria-hidden': 'true' }, c.icon),
      ui.h('span.td-ln__text', null, c.question),
      ui.coins(c.coins, { size: 'sm', quiet: c.kind === 'fun' })));
    const row = ui.h('div.td-ln__btns');
    for (const a of c.answers) {
      const kind = a.how === 'solo' ? 'gold' : 'primary';
      const b = ui.h('button', {
        type: 'button', class: ['btn', `btn--${kind}`, 'td-ln__btn'], id: `td-ln-${c.taskId}-${a.how || 'yes'}`,
        dataset: { how: a.how || 'yes' },
      },
      a.how ? artSpan(a.how === 'solo' ? 'starSvg' : 'tickSvg', 'td-stamp td-ln__stamp') : null,
      ui.h('span.btn__label', null, a.label));
      b.addEventListener('click', () => answer(a.how));
      row.append(b);
    }
    item.append(row, ui.button(c.no.label, { kind: 'link', id: `td-ln-${c.taskId}-no`, class: 'td-ln__no', onClick: no }));
    sec.append(item);
  }
  for (const a of strip.answered) sec.append(lastNightUndo(app, strip, a));
  return sec;
}

function funNode(app, view) {
  if (!view.fun.length) return null;
  const row = ui.h('div.td-fun__row');
  for (const card of view.fun) {
    const later = card.status === 'nextDay';
    const done = card.status !== 'todo' && card.status !== 'skipped' && !later;
    const folded = card.status === 'skipped';
    const tile = ui.h('button.td-fun__tile', {
      type: 'button', id: `td-fun-${card.taskId}`, dataset: { task: card.taskId, status: card.status },
      class: [done && 'is-done', folded && 'is-folded'],
      'aria-label': `${card.name}. ${done ? 'Done' : folded ? 'Not today' : ui.coinsText(card.coins) + (later ? ' tomorrow' : '')}${goalFor(app, card.taskId) ? `. It counts for your goal: ${goalFor(app, card.taskId)}` : ''}`,
    },
    ui.h('span.td-fun__disc', { 'aria-hidden': 'true' },
      ui.h('span.emoji', null, card.icon),
      goalFor(app, card.taskId) ? ui.h('span.td-fun__goal.emoji', null, '🎯') : null,
      done ? artSpan('tickSvg', 'td-fun__stamp', { badge: true }) : null),
    ui.h('span.td-fun__name', { 'aria-hidden': 'true' }, card.name),
    done
      ? ui.h('span.td-fun__done', { 'aria-hidden': 'true' }, 'Done')
      : ui.coins(card.coins, { quiet: true, size: 'sm' }),
    later ? ui.h('span.td-fun__done', { 'aria-hidden': 'true' }, 'Tomorrow') : null);
    tile.addEventListener('click', () => openTaskSheet(app, card.taskId));
    const wrap = ui.h('div.td-fun__item', null, tile);
    if (card.undo && card.undo.offered) wrap.append(undoButton(app, card));
    row.append(wrap);
  }
  return ui.h('section.td-fun', { 'aria-label': 'Fun shelf' }, ui.h('h2.td-sub', null, 'Fun shelf'), row);
}

function focusNode(app, view) {
  const f = view.focus;
  if (!f || !f.scheduled) return null;
  const btn = ui.h('button.td-focus__btn', {
    type: 'button', id: 'td-focus', dataset: { paid: String(f.paid), extra: String(f.extra), running: f.running ? 'true' : 'false' },
    'aria-label': `Focus timer. ${f.paid} of ${f.cap} eye breaks today${f.extra ? `, and ${f.extra} more` : ''}${f.running ? '. Running' : ''}`,
  },
  ui.h('span.td-focus__disc', { 'aria-hidden': 'true' }, ui.h('span.emoji', null, f.icon || '👀')),
  ui.h('span.td-focus__label', { 'aria-hidden': 'true' }, f.running ? 'Timer running' : 'Focus timer'),
  eyeDots(f));
  btn.addEventListener('click', () => {
    if (f.running) app.go('#/timer');
    else openFocusSheet(app);
  });
  return ui.h('section.td-focus', { 'aria-label': 'Focus timer' }, btn);
}

/** What Today shows about a running timer; when this changes, Today is drawn again. */
function runningKey(t) {
  if (!t) return '';
  if (t.type === 'brush') return `brush|${t.done}`;
  if (t.type === 'music') return `music|${t.miniReached}|${t.fullReached}`;
  return `focus|${t.phase}`;
}

function runningNode(app, t) {
  if (!t) return null;
  let words = 'timer running';
  if (t.type === 'brush' && t.done) words = 'timer finished';
  if (t.type === 'focus' && t.phase !== 'focus' && t.phase !== 'look') words = 'time to look far away';
  return ui.h('a.card.card--tap.td-running', { href: '#/timer', id: 'td-running' },
    ui.h('span.td-running__icon.emoji', { 'aria-hidden': 'true' }, '⏱️'),
    ui.h('span.td-running__text', null, `${t.type === 'focus' ? 'Focus timer' : t.name}: ${words}`),
    ui.h('span.td-running__go', null, 'Open'));
}

// ---------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------

export function render(app, root) {
  const now = app.now();
  const view = rules.dayView(app.state, null, now, { open: app.parent.preview });
  const strip = rules.lastNight(app.state, now);
  const mem = app.mem.today || (app.mem.today = {});
  if (!mem.open || mem.openDay !== view.day) {
    mem.open = {};
    mem.openDay = view.day;
  }
  const timers = [];
  let alive = true;
  const later = (fn, ms) => {
    timers.push(setTimeout(() => {
      if (alive) fn();
    }, ms));
  };

  // Coins from a timer that has just been answered on the timer screen land here.
  let arriving = null;
  if (app.mem.pendingFx) {
    const pf = app.mem.pendingFx;
    app.mem.pendingFx = null;
    if (Array.isArray(pf.events) && pf.events.length && Math.abs(Date.now() - pf.at) < 20000) arriving = pf;
  }
  mem.freshNow = (arriving && arriving.taskId) || mem.fresh || null;
  mem.fresh = null;

  const body = ui.page(app, root, { title: 'Today', tab: 'today', class: 'td-page' });

  // Top: the companion and its line, then stars and the week.
  const trackers = ui.h('div.card.td-trackers', null, starsNode(view), weekNode(view));
  body.append(ui.h('div.td-top', null, heroNode(app, view, mem, now), trackers));

  if (view.clockOdd) {
    const odd = ui.h('p.td-clock', { role: 'status', id: 'td-clock' }, ui.emoji('🕰️'), ' The clock looks odd. Ask a grown-up.');
    body.append(odd);
    // The shell shows the same words in a banner: one of the two is enough.
    Promise.resolve().then(() => {
      if (document.querySelector('[data-banner="clock"]')) odd.hidden = true;
    });
  }

  // A timer can be running while he looks at Today: say so, and still chime when it is time.
  const timer = rules.timerView(app.state, now);
  const running = runningNode(app, timer);
  if (running) body.append(running);
  let watch = null;
  if (timer) {
    const key = runningKey(timer);
    watch = setInterval(() => {
      const cur = rules.timerView(app.state, app.now());
      if (runningKey(cur) === key) return;
      if (cur && cur.type === 'focus' && timer.phase === 'focus' && cur.phase === 'chime') {
        const tm = app.mem.timer || (app.mem.timer = {});
        tm.chimes = { key: cur.startedAt, n: 1 };        // the timer screen will not chime again for this one
        audio.chime();
        audio.buzz([200, 120, 200]);
      } else if (cur && ((cur.type === 'brush' && cur.done) || (cur.type === 'music' && cur.fullReached && !timer.fullReached))) {
        audio.done();
      }
      app.rerender();
    }, 1000);
  }

  // What arrived while he was away: shown once, by itself, unless a grown-up has the device.
  const waiting = rules.delivery(app.state);
  const hasDelivery = waiting.count > 0 || waiting.events.length > 0;
  const showDelivery = () => {
    const d = rules.delivery(app.state);
    if (!(d.count > 0 || d.events.length > 0)) return;
    mem.held = false;
    fx.deliver(app, d);
    app.commit((s) => rules.markDelivered(s));      // draws Today again; the moment stays on top
  };
  if (hasDelivery) {
    // Held back only for the day a grown-up handed the device over: the next morning it arrives by itself.
    if (fx.cameFromGrownups()) mem.held = view.day;
    const auto = mem.held !== view.day && !app.parent.preview;
    if (auto) {
      const attempt = () => {
        if (fx.cameFromGrownups()) {
          // A grown-up has just handed the device back: leave it as a card for him to open.
          mem.held = view.day;
          app.rerender();
        } else if (ui.hasOpenLayer()) later(attempt, 1500);
        else showDelivery();
      };
      later(attempt, 400);
    } else {
      const open = ui.h('button.card.card--tap.td-delivery', { type: 'button', id: 'td-delivery' },
        ui.h('span.td-delivery__icon.emoji', { 'aria-hidden': 'true' }, '📬'),
        ui.h('span.td-delivery__text', null, 'Something arrived while you were away'),
        ui.h('span.td-running__go', null, 'Open'));
      open.addEventListener('click', showDelivery);
      body.append(open);
    }
  } else {
    mem.held = false;
  }

  const lastNight = lastNightNode(app, strip);
  if (lastNight) body.append(lastNight);

  const goal = goalNode(view);
  if (goal) body.append(goal);

  const tip = tipNode(app, now);
  if (tip) body.append(tip);

  const goals = goalsNode(app, now);
  if (goals) body.append(goals);
  const puzzles = puzzlesNode(app, now);
  if (puzzles) body.append(puzzles);

  if (!view.cards.length) {
    body.append(ui.h('section.td-list', null, ui.empty({ icon: '🌤️', title: 'Nothing on the list today', text: 'Go and play.' })));
  } else if (view.allDone.nothingLeft) {
    body.append(allDoneNode(app, view, mem));
  } else {
    body.append(listNode(app, view, mem));
  }

  const fun = funNode(app, view);
  const focus = focusNode(app, view);
  if (fun || focus) body.append(ui.h('div.td-extras', null, fun, focus));

  if (arriving) {
    Promise.resolve().then(() => {
      if (alive) app.celebrate(arriving.events, { from: rectOfTask(arriving.taskId) });
    });
  }

  // "Oops, undo" leaves the card when its 10 minutes are up.
  let nextEnd = Infinity;
  for (const card of view.cards.concat(view.fun)) {
    if (card.undo && card.undo.offered) nextEnd = Math.min(nextEnd, new Date(card.undo.until).getTime());
  }
  for (const a of strip.answered) nextEnd = Math.min(nextEnd, new Date(a.at).getTime() + UNDO_MINUTES * 60000);
  if (Number.isFinite(nextEnd)) later(() => app.rerender(), Math.max(1000, nextEnd - now.getTime() + 1500));

  return () => {
    alive = false;
    for (const t of timers) clearTimeout(t);
    if (watch) clearInterval(watch);
  };
}
