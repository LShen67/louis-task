// Louis Task: eggs and monsters, a part of My Pet. The eggs that are ready, how far the next one is, and his monsters:
// tap one to rename it or to make it his pet. Every number comes from levels.levelView().

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { levelView, pickEgg, setCompanion, renameMonster } from '../levels.js';
import { LIMITS } from '../defaults.js';

const h = ui.h;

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

// ---------------------------------------------------------------------------
// Eggs
// ---------------------------------------------------------------------------

/** The eggs that are ready to hatch, or null. */
export function eggCard(app, lv) {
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
      h('p.center', null, 'Say hello to ' + monster.name + '.'),
    ],
    actions: [
      {
        label: 'Make this my pet', icon: '🤝', id: 'tw-hatched-companion',
        onClick: () => {
          if (chosen) return;
          chosen = true;
          const result = app.commit((state) => setCompanion(state, { monsterId: monster.id }));
          app.toast(result.ok ? monster.name + ' is your pet now.' : result.message);
        },
      },
      { label: 'OK', kind: 'ghost', id: 'tw-hatched-ok' },
    ],
  });
}

/** How far the next egg is. Coins he earns bring it, and spending them never sets it back. */
function nextEgg(lv) {
  const n = lv.nextEgg;
  if (!n) return null;
  const words = 'Earn ' + ui.coinsText(n.toGo) + ' more for the next egg.';
  return ui.card({ class: 'tw-next', id: 'tw-next' },
    ui.svg(ui.artMarkup('eggSvg', (lv.nextOffer[0] || {}).id), 'tw-next__egg'),
    h('div.tw-next__main', null, ui.progress({ value: n.have, max: n.span, gold: true, label: words }), h('p', null, words)));
}

/** All his monsters once there is more than one, and the way to the next egg. */
export function monstersSection(app, lv) {
  const grid = h('div.tw-monsters');
  for (const m of lv.monsters) {
    grid.append(h('button', {
      class: ['tw-monster', m.isCompanion && 'is-companion'], type: 'button', id: 'tw-monster-' + m.id, dataset: { monster: m.id },
      'aria-label': m.name + (m.isCompanion ? ', your pet' : '') + '. Open',
      onclick: () => openMonster(app, m.id),
    },
    ui.monster(app, { id: m.id, stage: m.stage, hat: m.isCompanion && lv.companion ? lv.companion.hat : null }),
    h('span.tw-monster__name', null, m.name),
    m.isCompanion ? h('span.tw-monster__tag', null, 'My pet') : null));
  }
  const next = nextEgg(lv);
  const many = lv.monsters.length > 1;
  if (!many && !next) return null;
  return ui.section(many ? 'My monsters' : 'The next egg',
    many ? h('p.tw-hint', null, 'Tap one to rename it or make it your pet.') : null, many ? grid : null, next);
}

/** One monster: its name, and "Make this my pet". */
export function openMonster(app, id) {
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
      m.isCompanion ? h('p.center', null, h('span.tw-monster__tag', null, 'Your pet')) : null,
      nameField('Name', m.name, 'tw-name', (v) => { name = v; }),
    ],
    actions: [
      m.isCompanion ? null : {
        label: 'Make this my pet', icon: '🤝', id: 'tw-make-companion',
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
          app.toast((now ? now.name : 'This one') + ' is your pet now.');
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
