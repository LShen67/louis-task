// Louis Task: the Welcome. First run only, about a minute, at #/welcome.
// He picks one of the three starter monsters, its colour and its name, picks a theme,
// pins a Big goal (or "Later"), and sees three pictures: do it, tap it, watch your Tower grow.
// It ends by setting meta.welcomeDone through the engine and going to Today.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { STARTERS, MONSTERS, THEMES, LIMITS, PET_ITEMS, OWN_PAINT, tasksInOrder } from '../defaults.js';
import { paintColour } from '../art.js';
import { buyItem } from '../pet.js';
import { pickStarter } from '../levels.js';
import { saveSettings, finishWelcome } from '../rules.js';
import { shopView, setGoal } from '../shop.js';

const h = ui.h;
const NOT_HERE = ['r-outing'];      // too open to picture on day one: it can be picked in the Shop
const STEPS = ['monster', 'name', 'theme', 'goal', 'how'];
const BACK = { name: 'monster', goal: 'theme', how: 'goal' };

function monsterDef(id) {
  return MONSTERS.find((m) => m.id === id) || { id, name: 'Monster' };
}

function companionName(app) {
  const m = app.state.monsters || {};
  const mine = (m.owned || []).find((o) => o.id === m.companionId) || (m.owned || [])[0];
  return mine ? mine.name : 'Your monster';
}

// A double tap on a step's big button must not land on the next step's button, which sits in the same place:
// for a moment after a new step is shown, its buttons do nothing.
const SETTLE_MS = 400;
let stepShownAt = 0;

function settled(fn) {
  return (ev) => {
    if (Date.now() - stepShownAt < SETTLE_MS) return undefined;
    return fn(ev);
  };
}

function nextButton(label, opts) {
  const o = Object.assign({ big: true, id: 'we-next' }, opts);
  if (typeof o.onClick === 'function') o.onClick = settled(o.onClick);
  return h('div.we-next', null, ui.button(label, o));
}

function dots(step) {
  const at = STEPS.indexOf(step);
  return h('div.we-dots', { role: 'img', 'aria-label': 'Step ' + (at + 1) + ' of ' + STEPS.length },
    STEPS.map((s, i) => h('span', { class: ['we-dot', i < at && 'is-done', i === at && 'is-now'] })));
}

// ---------------------------------------------------------------------------
// The five steps
// ---------------------------------------------------------------------------

function stepMonster(app, mem, body, goTo) {
  const child = app.state.settings.childName;
  body.append(
    h('h2.we-title', null, child ? 'Hello, ' + child + '!' : 'Hello!'),
    h('p.we-lead', null, 'Pick a monster. It will be your very own pet.'));
  const row = h('div.we-monsters', { role: 'group', 'aria-label': 'Pick a monster' });
  for (const id of STARTERS) {
    const def = monsterDef(id);
    const on = mem.pick === id;
    row.append(h('button.we-monster', {
      type: 'button', id: 'we-pick-' + id, 'aria-pressed': on ? 'true' : 'false', dataset: { monster: id },
      'aria-label': def.name,
      onclick: () => {
        mem.pick = id;
        if (!mem.nameTouched) mem.name = def.name;
        audio.tick();
        app.rerender();
      },
    },
    ui.monster(app, { id, stage: 0, hat: null, mood: on ? 'cheer' : 'happy' }),
    h('span.we-monster__name', { 'aria-hidden': 'true' }, def.name)));
  }
  body.append(row);
  body.append(nextButton('This one', { disabled: !mem.pick, onClick: () => goTo('name') }));
}

function stepName(app, mem, body, goTo) {
  const def = monsterDef(mem.pick);
  const save = () => {
    const result = app.commit((state) => {
      const picked = pickStarter(state, { monsterId: mem.pick, name: mem.name });
      if (picked.ok && mem.paint && mem.paint !== OWN_PAINT) buyItem(state, { itemId: mem.paint, now: app.now() });      // the first colour is free
      return picked;
    }, { silent: true });
    if (!result.ok) {
      app.toast(result.message);
      return;
    }
    audio.done();
    goTo('theme');
  };
  const input = ui.textInput({
    value: mem.name || def.name, maxLength: LIMITS.monsterName, big: true, id: 'we-name', label: 'Its name',
    autocapitalize: 'words', spellcheck: false,
    onInput: (v) => {
      mem.name = v;
      mem.nameTouched = true;
    },
  });
  const paints = h('div.we-paints', { role: 'group', 'aria-label': 'Pick its colour' },
    [{ id: OWN_PAINT, name: 'Its own colour' }, ...PET_ITEMS.filter((x) => x.kind === 'paint')].map((x) => h('button.we-paint', {
      type: 'button', id: 'we-paint-' + x.id, 'aria-label': x.name, 'aria-pressed': (mem.paint || OWN_PAINT) === x.id ? 'true' : 'false',
      style: { background: paintColour(mem.pick, x.id) },
      onclick: () => {
        mem.paint = x.id;
        audio.tick();
        app.rerender();
      },
    })));
  input.addEventListener('focus', () => { try { input.select(); } catch (err) { /* fine */ } });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  body.append(
    h('div.we-hero', null, ui.monster(app, { id: mem.pick, stage: 0, hat: null, paint: mem.paint, mood: 'cheer', size: 'lg' })),
    paints,
    h('h2.we-title', null, 'What is its name?'),
    h('p.we-lead', null, 'Keep ' + def.name + ', or type a name you like.'),
    h('div.we-namebox', null, input),
    nextButton('That is its name', { onClick: save }));
}

function stepTheme(app, mem, body, goTo) {
  const current = app.state.settings.theme;
  body.append(
    h('div.we-hero', null, ui.monster(app, { mood: 'happy', size: 'lg' })),
    h('h2.we-title', null, 'Pick your colours'),
    h('p.we-lead', null, companionName(app) + ' likes them all. Tap one to try it.'));
  const row = h('div.we-themes', { role: 'group', 'aria-label': 'Pick your colours' });
  for (const t of THEMES) {
    const on = t.id === current;
    row.append(h('button.we-theme', {
      type: 'button', id: 'we-theme-' + t.id, 'aria-pressed': on ? 'true' : 'false', 'aria-label': t.name, dataset: { theme: t.id },
      onclick: () => {
        const result = app.commit((state) => saveSettings(state, { patch: { theme: t.id }, now: app.now() }));
        if (!result.ok) app.toast(result.message);
      },
    },
    h('span.we-theme__mock', { 'aria-hidden': 'true' },
      h('span.we-theme__bar'),
      h('span.we-theme__card', null, h('span.we-theme__line'), h('span.we-theme__btn'))),
    h('span.we-theme__name', { 'aria-hidden': 'true' }, t.name)));
  }
  body.append(row);
  body.append(nextButton('Next', { onClick: () => goTo('goal') }));
}

function stepGoal(app, mem, body, goTo) {
  const v = shopView(app.state, app.now(), { preview: true });
  const shelf = v.shelves.find((s) => s.id === 'big');
  const all = shelf ? shelf.items : [];
  const some = all.filter((x) => x.isGoal || !NOT_HERE.includes(x.id));
  const items = some.length ? some : all;
  const later = () => {
    app.commit((state) => setGoal(state, { rewardId: null }), { silent: true });
    goTo('how');
  };

  body.append(h('h2.we-title', null, 'Pick a big goal'));
  if (!items.length) {
    body.append(
      h('p.we-lead', null, 'There are no big goals on the shelf yet. You can pick one in the Shop later.'),
      nextButton('Next', { onClick: () => goTo('how') }));
    return;
  }
  body.append(h('p.we-lead', null, 'Save your coins for one of these from the Shop. You can change it later.'));
  const list = h('div.we-goals', { role: 'group', 'aria-label': 'Pick a big goal' });
  for (const item of items) {
    list.append(h('button.we-goal', {
      type: 'button', id: 'we-goal-' + item.id, 'aria-pressed': item.isGoal ? 'true' : 'false', dataset: { reward: item.id },
      onclick: () => {
        const result = app.commit((state) => setGoal(state, { rewardId: item.id }));
        if (result.ok) audio.tick();
        else app.toast(result.message);
      },
    },
    h('span.we-goal__icon.emoji', { 'aria-hidden': 'true' }, item.icon || '🎁'),
    h('span.we-goal__name', null, item.name),
    ui.coins(item.price)));
  }
  body.append(list);
  body.append(h('div.we-next', null,
    ui.button('This is my goal', { big: true, id: 'we-next', disabled: !v.goal, onClick: settled(() => goTo('how')) }),
    ui.button('Later', { kind: 'link', id: 'we-later', onClick: settled(later) })));
}

function stepHow(app, mem, body) {
  const icons = tasksInOrder(app.state).filter((t) => t.active && t.kind === 'must' && t.icon).slice(0, 3).map((t) => t.icon);
  const tower = ui.svg(ui.artMarkup('towerSvg', { floors: 2 }), 'we-how__tower');
  const cards = [
    {
      n: 1, title: 'Do it', text: 'Do a task for real.',
      pic: h('span.we-how__emoji', null, (icons.length ? icons : ['🪥', '📖', '🎒']).map((e) => h('span.emoji', null, e))),
    },
    {
      n: 2, title: 'Tap it', text: 'Tap its card. Gold coins land in your wallet.',
      pic: h('span.we-how__tap', null, ui.svg(ui.artMarkup('starSvg'), 'we-how__star'), ui.coins(10, { plus: true, size: 'lg' })),
    },
    {
      n: 3, title: 'Look after your pet', text: 'Coins buy its food and its things. They build your Tower too.',
      pic: h('span.we-how__grow', null, tower, h('span.emoji.we-how__food', null, '🍎')),
    },
  ];
  body.append(h('h2.we-title', null, 'How it works'));
  body.append(h('ol.we-how', null, cards.map((c) => h('li.we-how__card', null,
    h('span.we-how__n', { 'aria-hidden': 'true' }, String(c.n)),
    h('div.we-how__pic', { 'aria-hidden': 'true' }, c.pic),
    h('h3.we-how__title', null, c.title),
    h('p.we-how__text', null, c.text)))));
  body.append(nextButton('Let\'s go', {
    onClick: () => {
      const result = app.commit((state) => finishWelcome(state), { silent: true });
      if (result && result.ok === false) {
        app.toast(result.message);
        return;
      }
      app.mem.welcome = null;
      audio.done();
      app.go('#/today');
    },
  }));
}

export function render(app, root) {
  const state = app.state;

  // Already done (someone came back to this address): there is nothing to do here.
  if (state.meta.welcomeDone) {
    const body = ui.page(app, root, { kind: 'bare', center: true });
    body.append(h('p.we-lead', null, 'You are all set.'), ui.button('Go to Today', { href: '#/today', id: 'we-today' }));
    let stale = false;
    Promise.resolve().then(() => { if (!stale) app.go('#/today', { replace: true }); });
    return () => { stale = true; };
  }

  const mem = app.mem.welcome || (app.mem.welcome = { step: 'monster', pick: null, paint: null, name: '', nameTouched: false });
  const owned = ((state.monsters && state.monsters.owned) || []).length > 0;
  if (!STEPS.includes(mem.step)) mem.step = 'monster';
  if (owned && (mem.step === 'monster' || mem.step === 'name')) mem.step = 'theme';
  if (!owned && mem.step !== 'monster' && mem.step !== 'name') mem.step = 'monster';
  if (mem.step === 'name' && !STARTERS.includes(mem.pick)) mem.step = 'monster';

  const goTo = (step) => {
    mem.step = step;
    stepShownAt = Date.now();
    app.rerender();
    window.scrollTo(0, 0);
  };
  const before = BACK[mem.step];

  const body = ui.page(app, root, {
    kind: 'bare', center: true, title: 'Welcome', key: false, wallet: false,
    back: before ? () => goTo(before) : null,
    actions: dots(mem.step),
    class: 'we-page',
  });
  const box = h('div.we-step', { dataset: { step: mem.step } });
  body.append(box);

  if (mem.step === 'monster') stepMonster(app, mem, box, goTo);
  else if (mem.step === 'name') stepName(app, mem, box, goTo);
  else if (mem.step === 'theme') stepTheme(app, mem, box, goTo);
  else if (mem.step === 'goal') stepGoal(app, mem, box, goTo);
  else stepHow(app, mem, box);
  return undefined;
}
