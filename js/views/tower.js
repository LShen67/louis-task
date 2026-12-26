// Louis Task: the Tower (child-more).
// Lifetime coins as floors, the bar to the next floor, eggs to hatch, his monsters, the companion's size,
// hats, sunny-day medals and the "Things I just do" shelf. Every number comes from levels.levelView().

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { levelView, pickEgg, setCompanion, renameMonster, wearHat } from '../levels.js';
import { LIMITS } from '../defaults.js';

const h = ui.h;
const SIZES = 6;        // the companion has six sizes (stages 0 to 5)

function view(app) {
  return levelView(app.state, app.now());
}

/**
 * A double tap must never land on "Hatch it". The centred sheet of a tablet can put its first button right
 * where the opening tap was: then the two buttons change places, so the safe one is under the finger.
 */
function keepClear(sheet, ev) {
  if (!ev || !ev.detail || !sheet || !sheet.actions) return;      // a key press has no spot on the screen
  const first = sheet.actions.firstElementChild;
  if (!first) return;
  const r = first.getBoundingClientRect();
  const pad = 48;
  if (ev.clientX >= r.left - pad && ev.clientX <= r.right + pad && ev.clientY >= r.top - pad && ev.clientY <= r.bottom + pad) {
    sheet.actions.classList.add('tw-flip');
  }
}

/** The tower drawing in a box that keeps its shape, however many floors it has. */
function towerPic(lv) {
  const markup = ui.artMarkup('towerSvg', { floors: lv.floor, flags: lv.flags });
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(markup);
  const w = box ? Number(box[1]) : 160;
  const tall = box ? Number(box[2]) : 96;
  const el = ui.svg(markup, 'tw-tower');
  el.style.setProperty('--tw-ratio', w + ' / ' + tall);
  return el;
}

function floorWords(lv) {
  if (lv.floor <= 0) return 'Ground floor';
  if (lv.flags > 0) return 'Floor ' + lv.floor + ' and ' + ui.plural(lv.flags, 'gold flag');
  return 'Floor ' + lv.floor;
}

function towerCard(lv) {
  const next = lv.nextFloor;
  const span = Math.max(1, lv.progress.to - lv.progress.from);
  const toGo = ui.fmt(next.toGo) + (next.flag ? ' to the next gold flag' : ' to the next floor');
  const card = ui.card({ class: 'tw-top' },
    h('div.tw-top__row', null,
      h('div.tw-top__pic', { role: 'img', 'aria-label': 'Your Tower: ' + floorWords(lv) }, towerPic(lv)),
      h('div.tw-top__info', null,
        h('p.tw-top__floor', null, floorWords(lv)),
        lv.lifetime > 0
          ? h('p.tw-top__life', null, ui.coins(lv.lifetime, { size: 'sm' }), h('span', null, ' earned so far'))
          : h('p.tw-top__life', null, 'Every coin you earn builds it.'))),
    h('div.tw-top__bar', null,
      ui.progress({ value: lv.progress.have, max: span, gold: true, big: true, label: toGo }),
      h('p.tw-top__togo', { id: 'tw-togo' }, ui.svg(ui.artMarkup('coinSvg'), 'tw-top__coin'), h('span', null, toGo))));

  // The two silhouettes he can see in advance (while no egg is waiting to be opened).
  if (lv.eggs <= 0 && lv.nextOffer.length && !next.flag) {
    card.append(h('div.tw-nexteggs', null,
      h('div.tw-nexteggs__pics', { 'aria-hidden': 'true' }, lv.nextOffer.map((egg) => ui.svg(ui.artMarkup('eggSvg', egg.id), 'tw-nexteggs__egg'))),
      h('p.tw-nexteggs__words', null, 'Floor ' + next.n + ' brings an egg. ' +
        (lv.nextOffer.length > 1 ? 'You will pick one of these.' : 'This one is next.'))));
  }
  return card;
}

// ---------------------------------------------------------------------------
// Eggs
// ---------------------------------------------------------------------------

function eggCard(app, lv) {
  if (!(lv.eggs > 0) || !lv.offer.length) return null;
  const two = lv.offer.length > 1;
  const card = ui.card({ tint: true, class: 'tw-eggs', id: 'tw-eggs' },
    h('h2.card__title', null, lv.eggs === 1 ? 'An egg is ready' : lv.eggs + ' eggs are ready'),
    h('p', null, two ? 'Pick one to hatch. The other one comes back next time.' : 'Tap it to hatch.'));
  const picks = h('div.tw-eggs__picks');
  lv.offer.forEach((egg, i) => {
    picks.append(h('button.tw-egg', {
      type: 'button', id: 'tw-egg-' + egg.id, 'aria-label': 'Egg ' + (i + 1) + '. Hatch this one', dataset: { egg: egg.id },
      onclick: (ev) => openEgg(app, egg, ev),
    }, ui.svg(ui.artMarkup('eggSvg', egg.id), 'tw-egg__pic'), h('span.tw-egg__word', null, 'This one')));
  });
  card.append(picks);
  return card;
}

function nameField(label, value, id, onInput, hint) {
  const input = ui.textInput({
    value, maxLength: LIMITS.monsterName, big: true, id, autocapitalize: 'words', spellcheck: false, onInput,
  });
  input.addEventListener('focus', () => { try { input.select(); } catch (err) { /* fine */ } });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
  return ui.field(label, input, { hint, class: 'tw-namefield' });
}

function openEgg(app, egg, tap) {
  let name = egg.name;
  let made = null;
  const sheet = ui.sheet({
    title: 'Hatch this egg?',
    class: 'tw-sheet',
    body: [
      h('div.tw-sheet__pic', null, ui.svg(ui.artMarkup('eggSvg', egg.id), 'tw-sheet__egg')),
      nameField('Its name', name, 'tw-egg-name', (v) => { name = v; }, 'Keep this name or type your own.'),
    ],
    actions: [
      {
        label: 'Hatch it', icon: '🐣', id: 'tw-hatch', value: 'hatched',
        onClick: () => {
          if (made) return true;                             // one egg for one sheet, however fast he taps
          const result = app.commit((state) => pickEgg(state, { monsterId: egg.id, name, now: app.now() }));
          if (!result.ok) {
            app.toast(result.message);
            return false;
          }
          made = result.monster;
          return true;
        },
      },
      { label: 'Not yet', kind: 'ghost', id: 'tw-hatch-no' },
    ],
  });
  keepClear(sheet, tap);
  sheet.closed.then((value) => {
    if (value === 'hatched' && made) hatched(app, { id: made.id, name: made.name });
  });
}

function hatched(app, monster) {
  let chosen = false;
  audio.done();
  ui.sheet({
    title: monster.name + ' has hatched',
    class: 'tw-sheet',
    body: [
      h('div.tw-sheet__pic', null, ui.monster(app, { id: monster.id, mood: 'cheer', size: 'lg', stage: 0, hat: null })),
      h('p.center', null, monster.name + ' lives in your Tower now.'),
    ],
    actions: [
      {
        label: 'Be my companion', icon: '🤝', id: 'tw-hatched-companion',
        onClick: () => {
          if (chosen) return;
          chosen = true;
          const result = app.commit((state) => setCompanion(state, { monsterId: monster.id }));
          app.toast(result.ok ? monster.name + ' is your companion now.' : result.message);
        },
      },
      { label: 'OK', kind: 'ghost', id: 'tw-hatched-ok' },
    ],
  });
}

// ---------------------------------------------------------------------------
// The companion and the other monsters
// ---------------------------------------------------------------------------

function companionCard(app, lv) {
  const c = lv.companion;
  if (!c) return null;
  const size = Math.max(1, Math.min(SIZES, (Number(c.stage) || 0) + 1));
  const pips = h('span.tw-pips', { role: 'img', 'aria-label': 'Size ' + size + ' of ' + SIZES });
  for (let i = 1; i <= SIZES; i += 1) pips.append(h('span', { class: ['tw-pip', i <= size && 'is-on'] }));

  const stars = lv.soloStars > 0
    ? ui.plural(lv.soloStars, 'star') + ' by myself'
    : 'Stars you earn by yourself make ' + c.name + ' grow.';
  const grow = lv.nextGrow ? lv.nextGrow.text : c.name + ' is fully grown.';

  return ui.card({ class: 'tw-companion' },
    h('div.tw-companion__row', null,
      h('button.tw-companion__pic', {
        type: 'button', id: 'tw-companion', 'aria-label': c.name + ', your companion. Change name',
        onclick: () => openMonster(app, c.id),
      }, ui.monster(app, { id: c.id, stage: c.stage, hat: c.hat, size: 'lg' })),
      h('div.tw-companion__info', null,
        h('p.tw-companion__tag', null, 'My companion'),
        h('h2.tw-companion__name', null, c.name),
        h('p.tw-companion__size', null, pips, h('span', null, 'Size ' + size + ' of ' + SIZES)),
        h('p.tw-companion__stars', null, ui.svg(ui.artMarkup('starSvg'), 'tw-companion__star'), h('span', null, stars)),
        h('p.tw-companion__grow', { id: 'tw-grow' }, grow))),
    c.captain ? h('p.tw-companion__captain', null, h('span.emoji', { 'aria-hidden': 'true' }, '🧢'), ' ' + c.name + ' wears the captain\'s hat today.') : null);
}

function monstersSection(app, lv) {
  const grid = h('div.tw-monsters');
  for (const m of lv.monsters) {
    grid.append(h('button', {
      class: ['tw-monster', m.isCompanion && 'is-companion'], type: 'button', id: 'tw-monster-' + m.id, dataset: { monster: m.id },
      'aria-label': m.name + (m.isCompanion ? ', your companion' : '') + '. Open',
      onclick: () => openMonster(app, m.id),
    },
    ui.monster(app, { id: m.id, stage: m.stage, hat: m.isCompanion && lv.companion ? lv.companion.hat : null }),
    h('span.tw-monster__name', null, m.name),
    m.isCompanion ? h('span.tw-monster__tag', null, 'Companion') : null));
  }
  const words = lv.monsters.length === 1 ? 'More monsters hatch from Tower eggs.' : 'Tap one to rename it or make it your companion.';
  return ui.section('My monsters', h('p.tw-hint', null, words), grid);
}

function openMonster(app, id) {
  const lv = view(app);
  const m = lv.monsters.find((x) => x.id === id);
  if (!m) return;
  let name = m.name;
  let chosen = false;

  /** Saves a changed name. Returns false (with a message) when the name cannot be used. */
  const saveName = () => {
    if (name.trim() === m.name) return true;
    const result = app.commit((state) => renameMonster(state, { monsterId: id, name }));
    if (!result.ok) {
      app.toast(result.message);
      return false;
    }
    return true;
  };

  ui.sheet({
    title: m.name,
    class: 'tw-sheet',
    body: [
      h('div.tw-sheet__pic', null, ui.monster(app, {
        id, stage: m.stage, size: 'lg', hat: m.isCompanion && lv.companion ? lv.companion.hat : null,
      })),
      m.isCompanion ? h('p.center', null, h('span.tw-monster__tag', null, 'Your companion')) : null,
      nameField('Name', m.name, 'tw-name', (v) => { name = v; }),
    ],
    actions: [
      m.isCompanion ? null : {
        label: 'Be my companion', icon: '🤝', id: 'tw-make-companion',
        onClick: () => {
          if (chosen) return true;
          if (!saveName()) return false;
          const result = app.commit((state) => setCompanion(state, { monsterId: id }));
          if (!result.ok) {
            app.toast(result.message);
            return false;
          }
          chosen = true;
          audio.done();
          const now = view(app).companion;
          app.toast((now ? now.name : 'This one') + ' is your companion now.');
          return true;
        },
      },
      {
        label: 'Save name', kind: m.isCompanion ? 'primary' : 'ghost', id: 'tw-save-name',
        onClick: () => saveName(),
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Hats, medals, things I just do
// ---------------------------------------------------------------------------

function hatsSection(app, lv) {
  const owned = lv.hats.filter((x) => x.owned);
  if (!owned.length) {
    return ui.section('My hats', ui.card({ flat: true, class: 'tw-nohats' },
      h('p', null, 'No hats yet. Monster hats are in the Shop.'),
      h('div', null, ui.button('See the hats', { kind: 'ghost', href: '#/shop', icon: '🎩', id: 'tw-to-shop' }))));
  }
  const grid = h('div.tw-hats');
  for (const hat of owned) {
    grid.append(h('button.tw-hat', {
      type: 'button', id: 'tw-hat-' + hat.id, 'aria-pressed': hat.wearing ? 'true' : 'false', dataset: { hat: hat.id },
      'aria-label': hat.name + (hat.wearing ? '. On. Tap to take it off' : '. Tap to wear'),
      onclick: () => {
        const result = app.commit((state) => wearHat(state, { hatId: hat.wearing ? null : hat.id }));
        if (result.ok) audio.done();
        else app.toast(result.message);
      },
    },
    ui.svg(ui.artMarkup('hatSvg', hat.id), 'tw-hat__pic'),
    h('span.tw-hat__name', null, hat.name),
    h('span.tw-hat__state', null, hat.wearing ? 'On' : 'Wear')));
  }
  const captain = lv.companion && lv.companion.captain;
  return ui.section('My hats',
    h('p.tw-hint', null, captain ? 'The captain\'s hat is on today. Your own hat comes back tomorrow.' : 'Tap a hat to wear it. Tap again to take it off.'),
    grid);
}

function medalsCard(lv) {
  const card = ui.card({ class: 'tw-medals', title: 'Sunny-day medals' });
  card.append(h('p.tw-medals__count', null,
    ui.svg(ui.artMarkup('sunSvg'), 'tw-medals__sun'),
    lv.sunnyDays > 0
      ? h('span', null, 'Sunny days: ', h('b.num', null, ui.fmt(lv.sunnyDays)))
      : h('span', null, 'Your first sunny day starts the count.')));
  const row = h('div.tw-medals__row', { role: 'list' });
  for (const m of lv.medals) {
    row.append(h('div', {
      class: ['tw-medal', m.earned ? 'is-earned' : 'is-locked'], role: 'listitem',
      'aria-label': 'Medal for ' + m.n + ' sunny days: ' + (m.earned ? 'earned' : 'still to come'),
    }, ui.art('medalSvg', m.n, { locked: !m.earned }), h('span.tw-medal__n.num', { 'aria-hidden': 'true' }, String(m.n))));
  }
  card.append(row);
  if (lv.nextMedal) {
    card.append(h('p.tw-medals__next', null,
      ui.plural(lv.nextMedal.toGo, 'more sunny day') + ' to the ' + lv.nextMedal.n + ' medal.'));
  }
  return card;
}

function graduatedSection(lv) {
  if (!lv.graduated.length) return null;
  return ui.section('Things I just do',
    h('p.tw-hint', null, 'You do these without coins now. Each one earned a gold medal.'),
    ui.list(lv.graduated.map((g) => ui.row({
      icon: g.icon,
      title: g.name,
      sub: g.graduatedOn ? 'Since ' + ui.fmtDate(g.graduatedOn) : null,
      end: ui.svg(ui.artMarkup('medalSvg', 'task'), 'tw-grad__medal'),
      class: 'tw-grad',
    }))));
}

export function render(app, root) {
  const lv = view(app);
  const body = ui.page(app, root, { title: 'Tower', tab: 'tower', back: '#/today' });

  const side = h('div.tw-side', null, towerCard(lv));
  const main = h('div.tw-main', null,
    eggCard(app, lv),
    companionCard(app, lv),
    monstersSection(app, lv),
    hatsSection(app, lv),
    medalsCard(lv),
    graduatedSection(lv));
  body.append(h('div.tw-layout', null, side, main));
}
