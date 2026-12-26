// Louis Task: My Pet. His companion monster in its own room: feed it, ask for a trick, and choose how it looks and lives.
// Every rule (hunger, what fits, prices, tricks) comes from pet.js; hats keep their own rules in shop.js.

import * as ui from '../ui.js';
import * as audio from '../audio.js';
import { petView, feed, buyItem, useItem, undoItem } from '../pet.js';
import { shopView, buy, undoHat } from '../shop.js';
import { wearHat } from '../levels.js';
import { fmtCoins } from '../defaults.js';
import { roomSvg, toySvg } from '../petart.js';

const h = ui.h;
const SAID_MS = 9000;          // how long it talks about what has just happened
const TABS = [
  { value: 'paint', label: 'Colour', icon: '🎨' },
  { value: 'hat', label: 'Hats', icon: '🎩' },
  { value: 'extra', label: 'Extras', icon: '🕶️' },
  { value: 'room', label: 'Rooms', icon: '🏝️' },
  { value: 'toy', label: 'Toys', icon: '⚽' },
];
const HINTS = {
  paint: 'What colour is your monster?',
  hat: 'A hat is yours for good. Tap it to put it on or take it off.',
  extra: 'Something to wear with a hat, or without.',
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
  if (v.tummy.level === 'peckish') return 'I am getting hungry.';
  if (v.tummy.level === 'full') return 'I am full up. Thank you!';
  return 'Hello' + (child ? ', ' + child : '') + '. Do you want to play?';
}

// ---------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------

function perform(app, scene, trick) {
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
  const pet = h('button.pt-pet', { type: 'button', id: 'pt-pet', 'aria-label': v.name + '. Say hello' },
    ui.monster(app, { mood, size: 'lg', stage: v.stage, hat: v.companion.hat }));
  const bubble = h('p.pt-says', { id: 'pt-says', 'aria-live': 'polite' }, words(app, v, mem));
  const scene = h('div.pt-scene', { id: 'pt-scene', dataset: { room: v.room } },
    h('div.pt-scene__room', { html: roomSvg(v.room, { toys: v.out }) }), bubble, pet);
  pet.addEventListener('click', () => perform(app, scene, v.tummy.level === 'hungry' ? 'wobble' : 'jump'));
  if (act && act.food && !ui.reducedMotion()) scene.append(h('span.pt-fly.emoji', { 'aria-hidden': 'true' }, act.food));
  if (act && act.trick) Promise.resolve().then(() => perform(app, scene, act.trick));
  return scene;
}

function tummyNode(v) {
  const t = v.tummy;
  const pips = h('span.pt-tummy__pips', { 'aria-hidden': 'true' });
  for (let i = 0; i < t.of; i += 1) pips.append(h('span', { class: ['pt-pip', i < t.n && 'is-full'] }));
  return h('div.pt-tummy', { id: 'pt-tummy', role: 'img', 'aria-label': 'Tummy: ' + t.n + ' of ' + t.of + '. ' + t.words, dataset: { n: String(t.n), level: t.level } },
    h('span.pt-tummy__label', { 'aria-hidden': 'true' }, 'Tummy'), pips, h('span.pt-tummy__words', { 'aria-hidden': 'true' }, t.words));
}

function growNode(v) {
  const g = v.nextGrow;
  const line = g ? 'Size ' + (v.stage + 1) + ' of 6. ' + ui.plural(g.toGo, 'more star') + ' by myself and ' + v.name + ' grows.' : v.name + ' is as big as it gets.';
  return h('p.pt-grow', { id: 'pt-grow' }, ui.svg(ui.artMarkup('starSvg'), 'pt-grow__star'), h('span', null, line));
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
  if (result.trick) say(mem, 'I learned a trick! Watch me: ' + result.trick.name.toLowerCase() + '!', { food: result.food.icon, trick: result.trick.id });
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
  return ui.section('Feed ' + v.name, row,
    h('p.pt-hint', null, v.name + ' gets hungry at breakfast time and at teatime. One snack makes it happy again.'));
}

function tricksNode(app, v, mem) {
  const known = v.tricks.filter((t) => t.known);
  const hungry = v.tummy.level === 'hungry';
  const row = h('div.pt-tricks');
  for (const t of known) {
    row.append(ui.button(t.name, {
      kind: 'ghost', icon: t.icon, id: 'pt-trick-' + t.id, disabled: hungry,
      onClick: () => {
        const scene = document.getElementById('pt-scene');
        if (!scene) return;
        audio.tick();
        scene.querySelector('.pt-says').textContent = 'Ta-da!';
        scene.scrollIntoView({ block: 'nearest', behavior: ui.reducedMotion() ? 'auto' : 'smooth' });
        perform(app, scene, t.id);
      },
    }));
  }
  const next = v.nextTrick;
  const line = hungry && known.length
    ? 'Too hungry for tricks. Give ' + v.name + ' a snack first.'
    : next ? ui.plural(next.toGo, 'more bite') + ' and ' + v.name + ' learns a new trick: ' + next.name.toLowerCase() + '.'
      : v.name + ' knows every trick there is.';
  return ui.section('Tricks', known.length ? row : null, h('p.pt-hint', { id: 'pt-next-trick' }, line));
}

// ---------------------------------------------------------------------------
// Dressing up, rooms and toys
// ---------------------------------------------------------------------------

function pictureOf(app, v, tab, item) {
  if (tab === 'hat') return ui.svg(ui.artMarkup('hatSvg', item.hatId), 'pt-tile__pic');
  if (tab === 'room') return h('span.pt-tile__pic.pt-tile__pic--room', { 'aria-hidden': 'true', html: roomSvg(item.id) });
  if (tab === 'toy') return h('span.pt-tile__pic', { 'aria-hidden': 'true', html: toySvg(item.id) });
  const look = tab === 'paint' ? { paint: item.id, extra: null, hat: null } : { extra: item.id, hat: null };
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
    app.rerender();
    window.scrollTo({ top: 0, behavior: ui.reducedMotion() ? 'auto' : 'smooth' });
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
  const items = { paint: v.paints, hat: hats, extra: v.extras, room: v.rooms, toy: v.toys }[tab];
  const undo = v.undo || (shop.hatUndo ? { ledgerId: shop.hatUndo.ledgerId, hat: true, until: shop.hatUndo.until, name: (hats.find((x) => x.hatId === shop.hatUndo.hatId) || {}).name || 'hat' } : null);
  const sec = ui.section('Make it yours',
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
    h('div', { class: ['pt-tiles', tab === 'room' && 'pt-tiles--rooms'], id: 'pt-tiles', dataset: { tab } }, items.map((x) => tile(app, v, mem, tab, x))));
  if (tab === 'hat' && v.companion.captain) sec.append(h('p.pt-hint', null, 'The captain\'s hat is on today. Your own hat comes back tomorrow.'));
  sec.undoUntil = undo ? undo.until : null;
  return sec;
}

export function render(app, root) {
  const mem = app.mem.pet || (app.mem.pet = { tab: 'paint', said: null, act: null });
  const now = app.now();
  const v = petView(app.state, now);
  const body = ui.page(app, root, { title: 'My Pet', tab: 'pet', back: '#/today', class: 'pt-page' });
  if (!v) {
    body.append(ui.empty({ icon: '🥚', title: 'No monster yet', text: 'Pick your first monster in the welcome.', action: ui.button('Go to Today', { href: '#/today' }) }));
    return undefined;
  }
  const dress = wardrobe(app, v, mem);
  body.append(h('div.pt-layout', null,
    h('div.pt-left', null,
      sceneNode(app, v, mem),
      h('div.card.pt-facts', null, h('h2.pt-name', null, v.name), tummyNode(v), growNode(v))),
    h('div.pt-right', null, kitchen(app, v, mem), tricksNode(app, v, mem), dress)));

  const timers = [];
  if (mem.said && Date.now() - mem.said.at < SAID_MS) {
    // The bubble goes back to its usual words by itself, without drawing the page again.
    timers.push(setTimeout(() => {
      const el = document.getElementById('pt-says');
      const fresh = petView(app.state, app.now());
      if (el && fresh) el.textContent = words(app, fresh, {});
    }, SAID_MS - (Date.now() - mem.said.at)));
  }
  if (dress.undoUntil) timers.push(setTimeout(() => app.rerender(), Math.max(1500, new Date(dress.undoUntil).getTime() - now.getTime() + 1500)));
  return () => { for (const t of timers) clearTimeout(t); };
}
