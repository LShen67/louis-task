// Louis Task: My Pet. His companion monster in its own room: feed it, ask for a trick, watch it grow, choose how it
// looks and lives, and hatch eggs for more monsters (monsters.js).
// Every rule (hunger, what fits, prices, tricks) comes from pet.js; hats keep their own rules in shop.js.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { petView, feed, buyItem, useItem, undoItem, goTrip, comeHome } from '../pet.js';
import { shopView, buy, undoHat } from '../shop.js';
import { wearHat, levelView } from '../levels.js';
import { fmtCoins } from '../defaults.js';
import { roomSvg, toySvg, placeSvg } from '../petart.js';
import { outLine } from '../lines.js';
import { eggCard, monstersSection, openMonster } from './monsters.js';

const h = ui.h;
const SAID_MS = 9000;          // how long it talks about what has just happened
const TABS = [
  { value: 'paint', label: 'Colour', icon: '🎨' },
  { value: 'hat', label: 'Hats', icon: '🎩' },
  { value: 'extra', label: 'Clothes', icon: '👕' },
  { value: 'room', label: 'Rooms', icon: '🏝️' },
  { value: 'toy', label: 'Toys', icon: '⚽' },
];
const HINTS = {
  paint: 'What colour is your monster?',
  hat: 'A hat is yours for good. Tap it to put it on or take it off.',
  extra: 'Mix and match: a top, gloves, socks and shoes can all go on together.',
  room: 'Where does your monster live?',
  toy: 'Toys stand in the room. Tap one to put it out or away.',
};

function shopOf(app) {
  return shopView(app.state, app.now(), { preview: true });
}

function say(mem, text, act) {
  mem.said = { text, at: Date.now() };
  mem.act = act || null;
}

/** What the pet says: what has just happened, or how its tummy feels. */
function words(app, v, mem) {
  if (mem.said && Date.now() - mem.said.at < SAID_MS) return mem.said.text;
  const child = (app.state.settings.childName || '').trim();
  if (v.tummy.level === 'hungry') return 'My tummy is rumbling' + (child ? ', ' + child : '') + '. Can I have a snack?';
  if (v.trip) return outLine(v.trip.id, v.trip.at);
  if (v.happiness && v.happiness.level === 'low') return 'I would love to go out and play' + (child ? ', ' + child : '') + '.';
  if (v.tummy.level === 'peckish') return 'I am getting hungry.';
  if (v.tummy.level === 'full') return 'I am full up. Thank you!';
  return 'Hello' + (child ? ', ' + child : '') + '. Do you want to play?';
}

// ---------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------

function perform(scene, trick) {
  const pet = scene.querySelector('.pt-pet');
  if (!pet) return;
  if (ui.reducedMotion()) return;
  pet.className = 'pt-pet';
  void pet.offsetWidth;                                    // start the same trick again from the beginning
  pet.classList.add('pt-do', 'pt-do--' + trick);
}

function sceneNode(app, v, mem) {
  const act = mem.act;
  mem.act = null;
  const mood = v.tummy.level === 'hungry' ? 'hungry' : act ? 'cheer' : 'happy';
  // Three layers, so that it can do several things at once: the button stays put and holds its shadow on the floor, the
  // span does the tricks, and the picture inside breathes, blinks and fidgets by itself (pet.css).
  const pet = h('button.pt-pet', { type: 'button', id: 'pt-pet', 'aria-label': v.name + '. Say hello', dataset: { mood } },
    h('span.pt-shadow', { 'aria-hidden': 'true' }),
    h('span.pt-pet__act', null, ui.monster(app, { mood, size: 'lg', stage: v.stage, hat: v.companion.hat })));
  const bubble = h('p.pt-says', { id: 'pt-says', 'aria-live': 'polite' }, words(app, v, mem));
  const scene = h('div.pt-scene', { id: 'pt-scene', dataset: { room: v.trip ? v.trip.id : v.room } },
    h('div.pt-scene__room', { html: v.trip ? placeSvg(v.trip.id) : roomSvg(v.room, { toys: v.out }) }), bubble, pet);
  pet.addEventListener('click', () => perform(scene, v.tummy.level === 'hungry' ? 'wobble' : 'jump'));
  if (act && act.food && !ui.reducedMotion()) scene.append(h('span.pt-fly.emoji', { 'aria-hidden': 'true' }, act.food));
  if (act && act.trick) Promise.resolve().then(() => perform(scene, act.trick));
  return scene;
}

function tummyNode(v) {
  const t = v.tummy;
  const pips = h('span.pt-tummy__pips', { 'aria-hidden': 'true' });
  for (let i = 0; i < t.of; i += 1) pips.append(h('span', { class: ['pt-pip', i < t.n && 'is-full'] }));
  return h('div.pt-tummy', { id: 'pt-tummy', role: 'img', 'aria-label': 'Tummy: ' + t.n + ' of ' + t.of + '. ' + t.words, dataset: { n: String(t.n), level: t.level } },
    h('span.pt-tummy__label', { 'aria-hidden': 'true' }, 'Tummy'), pips, h('span.pt-tummy__words', { 'aria-hidden': 'true' }, t.words));
}

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.2 12.9a4.9 4.9 0 0 1 0-7 5 5 0 0 1 7 0l.8.8.8-.8a5 5 0 0 1 7 0 4.9 4.9 0 0 1 0 7z"/></svg>';

/** The hearts, from Size 2 on. They look like the tummy's row on purpose. */
function happyNode(v) {
  const t = v.happiness;
  if (!t) return null;
  const row = h('span.pt-tummy__pips', { 'aria-hidden': 'true' });
  for (let i = 0; i < t.of; i += 1) row.append(h('span', { class: ['pt-heart', i < t.n && 'is-full'], html: HEART }));
  return h('div.pt-tummy', { id: 'pt-happy', role: 'img', 'aria-label': 'Happiness: ' + t.n + ' of ' + t.of + '. ' + t.words, dataset: { n: String(t.n), level: t.level } },
    h('span.pt-tummy__label', { 'aria-hidden': 'true' }, 'Happiness'), row, h('span.pt-tummy__words', { 'aria-hidden': 'true' }, t.words));
}

/** How big it is, and how far it is from growing. Stars by himself and food both count, on one bar. */
function growNode(v) {
  const g = v.nextGrow;
  const size = 'Size ' + (v.stage + 1) + ' of 6';
  if (!g) return h('p.pt-grow', { id: 'pt-grow' }, h('b', null, size + '. '), v.name + ' is as big as it gets.');
  const trick = v.nextTrick ? ' and learns a trick: ' + v.nextTrick.name.toLowerCase() : '';
  return h('div.pt-grow', { id: 'pt-grow' },
    ui.progress({ value: g.have, max: g.span, gold: true, label: size + '. ' + g.text }),
    h('p', null, h('b', null, size + '. '), ui.fmt(g.toGo) + ' more and ' + v.name + ' grows' + trick + '.'),
    h('p.pt-hint', null, 'Stars by yourself and food both make it grow.'));
}

// ---------------------------------------------------------------------------
// The kitchen and the tricks
// ---------------------------------------------------------------------------

function giveFood(app, mem, foodId) {
  ui.tapShield();                                          // a double tap is one snack
  const result = app.commit((state) => feed(state, { foodId, now: app.now() }), { silent: true });
  if (!result.ok) {
    app.toast(result.message);
    return;
  }
  audio.done();
  if (result.trick) say(mem, 'I grew! And I can do a new trick: ' + result.trick.name.toLowerCase() + '!', { food: result.food.icon, trick: result.trick.id });
  else if (result.grew) say(mem, 'Look, I grew!', { food: result.food.icon, trick: 'jump' });
  else say(mem, 'Yum! ' + result.food.name + ', my favourite!', { food: result.food.icon });
  app.rerender();
}

function kitchen(app, v, mem) {
  const row = h('div.pt-foods');
  for (const f of v.foods) {
    const why = !f.fits ? (v.tummy.level === 'full' ? 'Full up' : 'Too big now') : f.toGo ? fmtCoins(f.toGo) + ' to go' : '';
    row.append(h('button', {
      class: ['pt-food', !f.canBuy && 'is-off'], type: 'button', id: 'pt-food-' + f.id, disabled: !f.canBuy, dataset: { food: f.id },
      'aria-label': f.name + ', ' + ui.coinsText(f.price) + (why ? '. ' + why : ''),
      onclick: () => giveFood(app, mem, f.id),
    },
    h('span.pt-food__icon.emoji', { 'aria-hidden': 'true' }, f.icon),
    h('span.pt-food__name', null, f.name),
    ui.coins(f.price, { size: 'sm' }),
    why ? h('span.pt-food__why', null, why) : null));
  }
  return ui.section('Feed ' + v.name, tummyNode(v), row,
    h('p.pt-hint', null, v.name + ' gets hungry at breakfast time, at lunchtime and at teatime.'));
}

/** The tricks it knows, right under its room. */
function tricksNode(v) {
  const hungry = v.tummy.level === 'hungry';
  const row = h('div.pt-tricks', { role: 'group', 'aria-label': 'Tricks' });
  for (const t of v.tricks.filter((x) => x.known)) {
    row.append(ui.button(t.name, {
      kind: 'ghost', small: true, icon: t.icon, id: 'pt-trick-' + t.id, disabled: hungry,
      onClick: () => {
        const scene = document.getElementById('pt-scene');
        if (!scene) return;
        audio.tick();
        scene.querySelector('.pt-says').textContent = 'Ta-da!';
        scene.scrollIntoView({ block: 'nearest', behavior: ui.reducedMotion() ? 'auto' : 'smooth' });
        perform(scene, t.id);
      },
    }));
  }
  return h('div', null, row, hungry ? h('p.pt-hint', null, 'Too hungry for tricks. Give ' + v.name + ' a snack first.') : null);
}

// ---------------------------------------------------------------------------
// Trips: an hour at the playground or at the nursery, where it learns a trick
// ---------------------------------------------------------------------------

function askTrip(app, v, trip) {
  let gone = null;
  const lesson = trip.id === 'school' ? v.lesson : null;
  const sheet = ui.sheet({
    title: 'Swap coins?', class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', { 'aria-hidden': 'true' }, h('span.pt-tile__pic.pt-tile__pic--room', { html: placeSvg(trip.id) })),
      h('p.sh-sheet__ask', { id: 'pt-ask' }, 'Send ' + v.name + ' to ' + (trip.id === 'school' ? 'nursery' : 'the playground') + ' for ' + ui.fmt(trip.price) + ' coins?'),
      lesson ? h('p.sh-sheet__ask', { id: 'pt-lesson' }, 'It will learn a new trick: ' + lesson.name.toLowerCase() + '!') : null,
      trip.joy ? h('p.sh-sheet__ask', { id: 'pt-joy' }, 'It will be happier: ' + ui.plural(trip.joy, 'more heart') + '.') : null,
      h('p.sh-sheet__after', null, 'It stays for an hour. ' + afterWords(app, trip.price)),
    ],
    actions: [
      {
        label: 'Yes, off you go', kind: 'gold', id: 'pt-yes',
        onClick: () => {
          if (gone) return;
          const result = app.commit((state) => goTrip(state, { tripId: trip.id, now: app.now() }), { silent: true });
          if (result.ok) gone = result;
          else app.toast(result.message);
        },
      },
      { label: 'Keep my coins', kind: 'ghost', id: 'pt-no' },
    ],
  });
  sheet.closed.then(() => {
    if (!gone) return;
    audio.done();
    const mem = petMem(app);
    mem.said = null;
    if (gone.trick) say(mem, 'I can do a new trick: ' + gone.trick.name.toLowerCase() + '!', { trick: gone.trick.id });
    else mem.act = { trick: 'jump' };
    show(app);
  });
}

/** The two places, as tiles. While the pet is out: where it is, and the way home. */
export function tripsNode(app, v) {
  const where = v.trip && (v.trip.id === 'school' ? 'at nursery' : 'at the playground');
  if (v.trip) {
    return ui.section('Trips', happyNode(v), h('p.pt-hint', { id: 'pt-out' }, v.name + ' is ' + where + ' until ' + ui.fmtTime(new Date(v.trip.until)) + '.'),
      h('div', null, ui.button('Come home now', { kind: 'ghost', id: 'pt-home', icon: '🏠', onClick: () => { app.commit((state) => comeHome(state)); } })));
  }
  return ui.section('Trips for ' + v.name, happyNode(v), h('div.pt-tiles.pt-tiles--rooms', { id: 'pt-trips' }, v.trips.map((t) => h('button', {
    class: ['pt-tile', 'pt-tile--room', !t.canBuy && 'is-far'], type: 'button', disabled: !t.canBuy, id: 'pt-trip-' + t.id,
    'aria-label': t.name + ', ' + ui.coinsText(t.price) + (t.id === 'school' && v.lesson ? '. A new trick: ' + v.lesson.name : '') + (t.joy ? '. ' + ui.plural(t.joy, 'more heart') : '') + (t.toGo ? '. ' + ui.fmt(t.toGo) + ' to go' : ''),
    onclick: () => askTrip(app, v, t),
  },
  h('span.pt-tile__pic.pt-tile__pic--room', { 'aria-hidden': 'true', html: placeSvg(t.id) }),
  h('span.pt-tile__name', null, t.name),
  t.id === 'school' && v.lesson ? h('span.pt-tile__far', null, 'Learn: ' + v.lesson.name) : null,
  t.joy ? h('span.pt-tile__joy', { 'aria-hidden': 'true' }, '+' + t.joy, h('span.pt-heart.is-full', { html: HEART })) : null,
  t.canBuy ? ui.coins(t.price, { size: 'sm' }) : h('span.pt-tile__far', null, ui.fmt(t.toGo) + ' to go')))),
  v.happiness ? h('p.pt-hint', null, 'Each morning one heart goes. A trip makes ' + v.name + ' happy again.') : null);
}

function petMem(app) {
  return app.mem.pet || (app.mem.pet = { tab: 'paint', said: null, act: null });
}

/** Shows the pet and what has just changed, also when he was in the Shop. */
function show(app) {
  if (app.route.name === 'pet') {
    app.rerender();
    window.scrollTo({ top: 0, behavior: ui.reducedMotion() ? 'auto' : 'smooth' });
  } else app.go('#/pet');
}

/** Hats, glasses and clothes for the Shop. What he gets there goes on at once, and he sees it on My Pet. */
export function clothesNode(app, v) {
  const mem = petMem(app);
  const hats = shopOf(app).hats.map((x) => ({ ...x, on: x.wearing }));
  const all = [...v.clothes, ...v.extras, ...hats.map((x) => ({ ...x, slot: 'hat' }))];
  const some = firstSix(all);
  return {
    count: all.length,
    el: h('div.stack', null,
      h('div.pt-tiles', { id: 'sh-clothes' }, (mem.allShop ? all : some).map((x) => tile(app, v, mem, x.slot === 'hat' ? 'hat' : 'extra', x))),
      seeAll(app, mem, 'allShop', all.length, some.length)),
  };
}

const FIRST = 6;
const KINDS = ['hat', 'top', 'shoes', 'hands', 'extra', 'neck', 'socks'];

/** Six things to begin with: one of each kind, and what he does not have yet before what he has. */
function firstSix(all) {
  const left = [...all].sort((a, b) => Number(a.owned) - Number(b.owned));
  const out = [];
  while (left.length && out.length < FIRST) {
    for (const kind of KINDS) {
      const i = left.findIndex((x) => x.slot === kind);
      if (i >= 0 && out.length < FIRST) out.push(...left.splice(i, 1));
    }
  }
  return out;
}

/** "See all 20 clothes" and "Show less". Nothing when all of them are on the page anyway. */
function seeAll(app, mem, key, total, shown) {
  if (total <= shown) return null;
  return ui.button(mem[key] ? 'Show less' : 'See all ' + total + ' clothes', {
    kind: 'ghost', block: true, id: 'pt-' + key.toLowerCase(), icon: ui.icon(mem[key] ? 'up' : 'down'),
    onClick: () => {
      mem[key] = !mem[key];
      app.rerender();
    },
  });
}

// ---------------------------------------------------------------------------
// Dressing up, rooms and toys
// ---------------------------------------------------------------------------

function pictureOf(app, v, tab, item) {
  if (tab === 'hat') return ui.svg(ui.artMarkup('hatSvg', item.hatId), 'pt-tile__pic');
  if (tab === 'room') return h('span.pt-tile__pic.pt-tile__pic--room', { 'aria-hidden': 'true', html: roomSvg(item.id) });
  if (tab === 'toy') return h('span.pt-tile__pic', { 'aria-hidden': 'true', html: toySvg(item.id) });
  const look = tab === 'paint' ? { paint: item.id, extra: null, hat: null } : item.kind === 'wear' ? { wear: [item.id], hat: null } : { extra: item.id, hat: null };
  return ui.svg(ui.artMarkup('monsterSvg', v.companion.id, Object.assign({ stage: 5, paint: v.companion.paint }, look)), 'pt-tile__pic');
}

function afterWords(app, price) {
  return 'You will have ' + ui.fmt(app.wallet().balance - price) + ' left.';
}

/** Asks once, gets it, and puts it on. */
function askFor(app, v, mem, tab, item) {
  let got = null;
  const free = !!item.free;
  const sheet = ui.sheet({
    title: free ? 'Your first colour is free' : 'Swap coins?',
    class: 'sh-sheet',
    body: [
      h('div.sh-sheet__pic', { 'aria-hidden': 'true' }, pictureOf(app, v, tab, item)),
      h('p.sh-sheet__ask', { id: 'pt-ask' }, free ? 'Make ' + v.name + ' ' + item.name.toLowerCase() + '?' : 'Swap ' + ui.fmt(item.price) + ' coins for: ' + item.name + '?'),
      h('p.sh-sheet__after', null, free ? 'You can change back whenever you like.' : afterWords(app, item.price)),
    ],
    actions: [
      {
        label: free ? 'Yes, this one' : 'Yes, get it', kind: 'gold', id: 'pt-yes',
        onClick: () => {
          if (got) return;
          const result = app.commit((state) => (tab === 'hat'
            ? buy(state, { rewardId: item.id, now: app.now(), preview: true })
            : buyItem(state, { itemId: item.id, now: app.now() })), { silent: true });
          if (result.ok) got = result;
          else app.toast(result.message);
        },
      },
      { label: free ? 'Not yet' : 'Keep my coins', kind: 'ghost', id: 'pt-no' },
    ],
  });
  sheet.closed.then(() => {
    if (!got) return;
    audio.done();
    say(mem, tab === 'room' ? 'Wow, a new home!' : tab === 'toy' ? 'Hooray, a new toy!' : 'I love it. How do I look?', { trick: 'jump' });
    mem.tab = tab;
    if (app.route.name !== 'pet') mem.dress = true;          // so that "Oops, undo" is there to see
    show(app);
  });
}

function tile(app, v, mem, tab, item) {
  const state = item.on ? 'On' : item.owned ? (tab === 'room' ? 'Move in' : tab === 'toy' ? 'Put out' : 'Put on') : null;
  const can = item.owned || item.canBuy;
  const el = h('button', {
    class: ['pt-tile', item.on && 'is-on', !can && 'is-far', tab === 'room' && 'pt-tile--room'], type: 'button', disabled: !can,
    id: 'pt-item-' + (item.hatId || item.id), dataset: { item: item.hatId || item.id }, 'aria-pressed': item.owned ? (item.on ? 'true' : 'false') : null,
    'aria-label': item.name + (item.owned ? (item.on ? ', on' : '. ' + state) : item.free ? ', free' : ', ' + ui.coinsText(item.price) + (item.toGo ? '. ' + ui.fmt(item.toGo) + ' to go' : '')),
    onclick: () => {
      if (!item.owned) {
        askFor(app, v, mem, tab, item);
        return;
      }
      const result = app.commit((s) => (tab === 'hat' ? wearHat(s, { hatId: item.on ? null : item.hatId }) : useItem(s, { itemId: item.id })));
      if (result.ok) audio.tick();
      else app.toast(result.message);
    },
  },
  pictureOf(app, v, tab, item),
  h('span.pt-tile__name', null, item.name),
  item.owned ? h('span', { class: ['pt-tile__state', item.on && 'is-on'] }, item.on ? ui.icon('check') : null, h('span', null, state))
    : item.free ? h('span.pt-tile__state.is-free', null, 'Free')
      : item.canBuy ? ui.coins(item.price, { size: 'sm' }) : h('span.pt-tile__far', null, ui.fmt(item.toGo) + ' to go'));
  return el;
}

function wardrobe(app, v, mem) {
  const shop = shopOf(app);
  const tab = TABS.some((t) => t.value === mem.tab) ? mem.tab : 'paint';
  const hats = shop.hats.map((x) => ({ ...x, on: x.wearing }));
  // Clothes: everything he has, and a few that he does not have yet.
  const clothes = [...v.clothes, ...v.extras].sort((a, b) => Number(b.owned) - Number(a.owned));
  const his = clothes.filter((x) => x.owned);
  const few = [...his, ...firstSix(clothes.filter((x) => !x.owned)).slice(0, Math.max(0, FIRST - his.length))];
  const items = { paint: v.paints, hat: hats, extra: mem.allClothes ? clothes : few, room: v.rooms, toy: v.toys }[tab];
  const undo = v.undo || (shop.hatUndo ? { ledgerId: shop.hatUndo.ledgerId, hat: true, until: shop.hatUndo.until, name: (hats.find((x) => x.hatId === shop.hatUndo.hatId) || {}).name || 'hat' } : null);
  const sec = h('div.stack', null,
    ui.segmented({ label: 'What to change', value: tab, class: 'pt-tabs', options: TABS, onChange: (value) => { mem.tab = value; app.rerender(); } }),
    h('p.pt-hint', null, tab === 'paint' && v.freePaint ? 'Your first new colour is free. Pick one!' : HINTS[tab]),
    undo ? h('div.sh-undo', { id: 'pt-undo' },
      h('p', null, 'You got: ' + undo.name + '. Changed your mind?'),
      ui.button('Oops, undo', {
        kind: 'ghost', id: 'pt-undo-go',
        onClick: () => {
          const result = app.commit((s) => (undo.hat ? undoHat : undoItem)(s, { ledgerId: undo.ledgerId, now: app.now() }));
          app.toast(result.ok ? ui.coinsText(result.amount) + ' are back in your wallet.' : result.message);
        },
      })) : null,
    h('div', { class: ['pt-tiles', tab === 'room' && 'pt-tiles--rooms'], id: 'pt-tiles', dataset: { tab } }, items.map((x) => tile(app, v, mem, tab, x))),
    tab === 'extra' ? seeAll(app, mem, 'allClothes', clothes.length, few.length) : null);
  const el = ui.fold({
    id: 'pt-dress', title: 'Make it yours', count: v.freePaint ? 'Free colour' : 0, open: mem.dress, class: 'pt-dress',
    onToggle: (on) => { mem.dress = on; },
  }, sec);
  el.undoUntil = undo ? undo.until : null;
  return el;
}

export function render(app, root) {
  const mem = petMem(app);
  const now = app.now();
  const v = petView(app.state, now);
  const body = ui.page(app, root, { title: 'My Pet', tab: 'pet', back: '#/today', class: 'pt-page' });
  if (!v) {
    body.append(ui.empty({ icon: '🥚', title: 'No monster yet', text: 'Pick your first monster in the welcome.', action: ui.button('Go to Today', { href: '#/today' }) }));
    return undefined;
  }
  const lv = levelView(app.state, now);
  const dress = wardrobe(app, v, mem);
  body.append(h('div.pt-layout', null,
    h('div.pt-left', null, sceneNode(app, v, mem), tricksNode(v), kitchen(app, v, mem), tripsNode(app, v)),
    h('div.pt-right', null,
      eggCard(app, lv),
      h('div.card.pt-facts', null,
        h('div.pt-facts__head', null, h('h2.pt-name', null, v.name),
          ui.button('Change name', { kind: 'link', id: 'pt-rename', onClick: () => openMonster(app, v.companion.id) })),
        growNode(v)),
      dress, monstersSection(app, lv))));

  const timers = [];
  if (mem.said && Date.now() - mem.said.at < SAID_MS) {
    // The bubble goes back to its usual words by itself, without drawing the page again.
    timers.push(setTimeout(() => {
      const el = document.getElementById('pt-says');
      const fresh = petView(app.state, app.now());
      if (el && fresh) el.textContent = words(app, fresh, {});
    }, SAID_MS - (Date.now() - mem.said.at)));
  }
  if (v.trip) timers.push(setTimeout(() => app.rerender(), Math.max(1000, new Date(v.trip.until).getTime() - now.getTime() + 500)));
  if (dress.undoUntil) timers.push(setTimeout(() => app.rerender(), Math.max(1500, new Date(dress.undoUntil).getTime() - now.getTime() + 1500)));
  return () => { for (const t of timers) clearTimeout(t); };
}
