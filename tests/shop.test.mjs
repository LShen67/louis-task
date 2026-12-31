import test from 'node:test';
import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as shop from '../js/shop.js';
import * as levels from '../js/levels.js';
import { addDays } from '../js/time.js';
import {
  MON, TUE, WED, at, plus, ok, bad, setup, checkInvariants,
} from './kit.test.mjs';

/** A state with `coins` in the wallet (surprise bonuses), early on Monday. */
function rich(coins, opts) {
  const state = setup(opts);
  let left = coins;
  let i = 0;
  while (left > 0) {
    const amount = left >= 30 ? 30 : left >= 20 ? 20 : 10;
    ok(rules.grownupBonus(state, { amount, reason: 'kept-going', now: plus(at(MON, '06:50'), i) }));
    left -= amount;
    i += 1;
  }
  ok(rules.markDelivered(state));
  return state;
}
const item = (view, id) => view.shelves.flatMap((s) => s.items).find((x) => x.id === id);

test('shop: the three shelves, the hats and what he can afford', () => {
  const state = rich(160);
  const v = shop.shopView(state, at(MON, '10:00'));
  assert.equal(v.open, true);
  assert.equal(v.opensAt, '06:30');
  assert.equal(v.closesAt, '18:00');
  assert.equal(v.balance, 160);
  assert.deepEqual(v.shelves.map((s) => [s.id, s.label, s.items.length]), [['today', 'Screen time and small treats', 4], ['week', 'Save up', 4], ['big', 'Big goal', 3]]);
  const film = item(v, 'r-film');
  assert.deepEqual([film.price, film.canAfford, film.toGo, film.canBuy], [150, true, 0, true]);
  assert.equal(film.after.left, 10);
  assert.equal(film.after.text, 'You will have 10 left.');
  const outing = item(v, 'r-outing');
  assert.deepEqual([outing.price, outing.canAfford, outing.toGo, outing.canBuy, outing.after], [1200, false, 1040, false, null]);
  assert.equal(v.hats.length, 6);
  assert.ok(v.hats.every((h) => h.price === 30 && h.canBuy && !h.owned));
  assert.deepEqual(v.tickets, { waiting: [], enjoyed: [], returned: [] });
  assert.equal(v.goal, null);
  assert.equal(v.canWish, true);
  assert.equal(v.typical, 100);
  assert.match(item(v, 'r-outing').estimate.text, /about 12 days if he saves everything, about 5 weeks if he saves a third/);
});

test('shop: coins swap for a golden ticket at once', () => {
  const state = rich(340);
  const now = at(MON, '10:00');
  const r = ok(shop.buy(state, { rewardId: 'r-film', now }));
  assert.deepEqual(r.events, []);
  assert.match(r.ticket.id, /^T\d{4}$/);
  assert.deepEqual(
    { ...r.ticket, id: 'T' },
    { id: 'T', rewardId: 'r-film', name: 'Choose the family film', icon: '🎬', price: 150, boughtAt: now.toISOString(), state: 'waiting', closedAt: null, note: '' },
  );
  assert.deepEqual(rules.wallet(state), { balance: 190, pending: 0, lifetime: 340 });
  const spend = state.ledger[state.ledger.length - 1];
  assert.deepEqual([spend.type, spend.amount, spend.ticketId, spend.by, spend.day], ['spend', -150, r.ticket.id, 'child', MON]);
  const v = shop.shopView(state, plus(now, 60));
  assert.equal(v.tickets.waiting.length, 1);
  assert.equal(v.tickets.waiting[0].name, 'Choose the family film');
  assert.equal(v.tickets.waiting[0].waitingDays, 0);
  const line = rules.history(state, {})[0];
  assert.deepEqual([line.amount, line.icon, line.text], [-150, '🎟️', 'Ticket: Choose the family film']);
  // The same reward can be bought again: there are no per-reward limits.
  ok(shop.buy(state, { rewardId: 'r-film', now: plus(now, 120) }));
  assert.equal(rules.wallet(state).balance, 40);
  checkInvariants(state, plus(now, 120), []);
});

test('shop: a reward he cannot afford yet shows "X to go" and cannot be bought', () => {
  const state = rich(100);
  const r = bad(shop.buy(state, { rewardId: 'r-film', now: at(MON, '10:00') }), 'not-enough');
  assert.equal(r.toGo, 50);
  assert.equal(r.message, '50 to go.');
  assert.equal(rules.wallet(state).balance, 100);
  assert.equal(state.shop.tickets.length, 0);
  bad(shop.buy(state, { rewardId: 'r-unknown', now: at(MON, '10:00') }), 'no-reward');
  ok(shop.setRewardActive(state, { rewardId: 'r-music', active: false }));
  bad(shop.buy(state, { rewardId: 'r-music', now: at(MON, '10:00') }), 'no-reward');
  const empty = setup();
  bad(shop.buy(empty, { rewardId: 'r-music', now: at(MON, '10:00') }), 'not-enough');
  assert.equal(empty.ledger.length, 0, 'the balance can never go below zero');
});

test('shop: open from the morning until 2 hours before lights-out; closed means no buying', () => {
  const state = rich(100);
  for (const time of ['00:30', '06:29', '18:00', '18:30', '19:30', '23:00']) {
    const v = shop.shopView(state, at(MON, time));
    assert.equal(v.open, false, time);
    assert.equal(v.closedText, time < '06:30' ? 'Open in the morning' : 'Open tomorrow', time);
    assert.ok(v.shelves.every((s) => s.items.every((i) => !i.canBuy)));
    bad(shop.buy(state, { rewardId: 'r-music', now: at(MON, time) }), 'shop-closed');
    bad(shop.buy(state, { rewardId: 'hat-crown', now: at(MON, time) }), 'shop-closed');
  }
  assert.equal(rules.wallet(state).balance, 100);
  for (const time of ['06:30', '12:00', '17:59']) {
    assert.equal(shop.shopView(state, at(MON, time)).open, true, time);
  }
  ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '17:59') }));
  // The hours follow lights-out.
  ok(rules.saveSettings(state, { patch: { lightsOut: '21:00' }, now: at(MON, '18:00') }));
  assert.equal(shop.shopView(state, at(MON, '18:30')).closesAt, '19:00');
  ok(shop.buy(state, { rewardId: 'r-story', now: at(MON, '18:30') }));
});

test('shop: with "Grown-up is here" (preview) the shop works outside its hours', () => {
  const state = rich(100);
  const night = at(MON, '19:30');
  bad(shop.buy(state, { rewardId: 'r-music', now: night }), 'shop-closed');
  const v = shop.shopView(state, night, { preview: true });
  assert.equal(v.open, true);
  assert.equal(v.preview, true);
  assert.equal(item(v, 'r-music').canBuy, true);
  const r = ok(shop.buy(state, { rewardId: 'r-music', preview: true, now: night }));
  assert.equal(r.ticket.state, 'waiting');
  assert.equal(rules.wallet(state).balance, 70);
});

test('shop: hats are his at once, go straight on, and can be undone for 10 minutes', () => {
  const state = rich(70);
  const now = at(MON, '10:00');
  const r = ok(shop.buy(state, { rewardId: 'hat-wizard', now }));
  assert.equal(r.hatId, 'wizard');
  assert.equal(r.undoUntil, plus(now, 600).toISOString());
  assert.equal(r.ticket, undefined, 'no ticket and no grown-up step for a hat');
  assert.deepEqual(state.monsters.hats, ['wizard']);
  assert.equal(state.monsters.wearing, 'wizard');
  assert.equal(rules.wallet(state).balance, 40);
  assert.equal(state.shop.tickets.length, 0);
  let v = shop.shopView(state, plus(now, 30));
  const hat = v.hats.find((h) => h.hatId === 'wizard');
  assert.deepEqual([hat.owned, hat.wearing, hat.canBuy], [true, true, false]);
  assert.deepEqual(v.hatUndo, { ledgerId: r.ledgerId, hatId: 'wizard', until: plus(now, 600).toISOString() });
  bad(shop.buy(state, { rewardId: 'hat-wizard', now: plus(now, 40) }), 'owned');
  assert.match(rules.history(state, {})[0].text, /^Hat: Wizard hat$/);

  const u = ok(shop.undoHat(state, { ledgerId: r.ledgerId, now: plus(now, 599) }));
  assert.equal(u.amount, 30);
  assert.deepEqual(state.monsters.hats, []);
  assert.equal(state.monsters.wearing, null);
  assert.equal(rules.wallet(state).balance, 70);
  assert.equal(rules.wallet(state).lifetime, 70, 'a hat undo is not an earning');
  assert.ok(!rules.history(state, {}).some((l) => /Hat/.test(l.text)), 'the pair is hidden from his history');
  bad(shop.undoHat(state, { ledgerId: r.ledgerId, now: plus(now, 600) }), 'already-undone');
  assert.equal(shop.shopView(state, plus(now, 601)).hatUndo, null);

  // After 10 minutes it is his for good.
  const again = ok(shop.buy(state, { rewardId: 'hat-wizard', now: plus(now, 700) }));
  bad(shop.undoHat(state, { ledgerId: again.ledgerId, now: plus(now, 700 + 601) }), 'too-late');
  assert.deepEqual(state.monsters.hats, ['wizard']);
  bad(shop.undoHat(state, { ledgerId: 'L000000', now }), 'no-entry');
  v = shop.shopView(state, plus(now, 5000));
  assert.equal(v.hatUndo, null);
  checkInvariants(state, plus(now, 5000), []);
});

test('shop: a grown-up marks a ticket "Given": it is stamped Enjoyed and kept', () => {
  const state = rich(200);
  const t = ok(shop.buy(state, { rewardId: 'r-game', now: at(MON, '10:00') })).ticket;
  const given = at(MON, '17:00');
  const r = ok(shop.markGiven(state, { ticketId: t.id, now: given }));
  assert.equal(r.ticket.state, 'enjoyed');
  assert.equal(r.ticket.closedAt, given.toISOString());
  assert.equal(state.shop.tickets.length, 1, 'kept');
  assert.equal(rules.wallet(state).balance, 150, 'no coins move when it is given');
  const v = shop.shopView(state, at(MON, '17:01'));
  assert.deepEqual([v.tickets.waiting.length, v.tickets.enjoyed.length], [0, 1]);
  bad(shop.markGiven(state, { ticketId: t.id, now: given }), 'ticket-closed');
  bad(shop.handBack(state, { ticketId: t.id, by: 'child', now: given }), 'ticket-closed');
  bad(shop.markGiven(state, { ticketId: 'T9999', now: given }), 'no-ticket');
  assert.equal(rules.wallet(state).balance, 150);
});

test('shop: a waiting ticket can be handed back for a full refund, by him or by a grown-up with a reason', () => {
  const state = rich(400);
  const a = ok(shop.buy(state, { rewardId: 'r-film', now: at(MON, '10:00') })).ticket;
  const b = ok(shop.buy(state, { rewardId: 'r-friend', now: at(MON, '10:01') })).ticket;
  assert.equal(rules.wallet(state).balance, 0);

  const mine = ok(shop.handBack(state, { ticketId: a.id, by: 'child', now: at(MON, '10:05') }));
  assert.equal(mine.amount, 150);
  assert.equal(mine.ticket.state, 'returned');
  assert.equal(rules.wallet(state).balance, 150);
  let line = rules.history(state, {})[0];
  assert.deepEqual([line.amount, line.text], [150, 'Handed back: Choose the family film']);
  assert.equal(rules.delivery(state).count, 0, 'his own hand-back is not news to him');

  ok(rules.tick(state, at(WED, '07:00')));
  const theirs = ok(shop.handBack(state, { ticketId: b.id, by: 'parent', reason: `The friend is away this week ${'!'.repeat(80)}`, now: at(WED, '20:00') }));
  assert.equal(theirs.amount, 250);
  assert.equal(Array.from(theirs.ticket.note).length, 60);
  assert.equal(rules.wallet(state).balance, 400, 'refunded in full');
  assert.equal(rules.wallet(state).lifetime, 400, 'a refund is not an earning');
  line = rules.history(state, {})[0];
  assert.equal(line.amount, 250);
  assert.match(line.text, /^Handed back by a grown-up: Friend over to play \(The friend is away this week/);
  const d = rules.delivery(state);
  assert.equal(d.count, 1);
  assert.equal(d.coins, 250);
  bad(shop.handBack(state, { ticketId: b.id, by: 'parent', now: at(WED, '20:01') }), 'ticket-closed');
  bad(shop.handBack(state, { ticketId: 'T0000', now: at(WED, '20:01') }), 'no-ticket');
  assert.equal(shop.shopView(state, at(WED, '20:02')).tickets.returned.length, 2);
  checkInvariants(state, at(WED, '20:02'), []);
});

test('shop: a ticket keeps its own name and price when the reward is changed or retired', () => {
  const state = rich(200);
  const t = ok(shop.buy(state, { rewardId: 'r-game', now: at(MON, '10:00') })).ticket;
  ok(shop.saveReward(state, { reward: { id: 'r-game', name: 'Card game', price: 90 } }));
  ok(shop.setRewardActive(state, { rewardId: 'r-game', active: false }));
  assert.ok(!shop.shopView(state, at(MON, '10:05')).shelves[0].items.some((i) => i.id === 'r-game'));
  assert.equal(state.shop.rewards.find((r) => r.id === 'r-game').name, 'Card game', 'archived, never deleted');
  const waiting = shop.shopView(state, at(MON, '10:05')).tickets.waiting[0];
  assert.deepEqual([waiting.name, waiting.price], ['Board or card game with a grown-up', 50]);
  const back = ok(shop.handBack(state, { ticketId: t.id, by: 'child', now: at(MON, '10:06') }));
  assert.equal(back.amount, 50, 'he gets back what he paid');
  assert.equal(rules.wallet(state).balance, 200);
});

test('shop: he pins one goal; the bar measures the wallet against its price', () => {
  const state = rich(320);
  const g = ok(shop.setGoal(state, { rewardId: 'r-outing' }));
  assert.equal(state.shop.goalRewardId, 'r-outing');
  assert.deepEqual(g.goal, {
    rewardId: 'r-outing', name: 'Outing you choose (swimming, bowling, climbing)', icon: '🎟️', price: 1200,
    have: 320, toGo: 880, ready: false, percent: 27, text: '320 of 1,200. 880 to go.',
  });
  assert.deepEqual(rules.dayView(state, MON, at(MON, '10:00')).goal, g.goal, 'Today shows the same bar');
  const v = shop.shopView(state, at(MON, '10:00'));
  assert.equal(item(v, 'r-outing').isGoal, true);
  // The swap sheet says what the bar will read afterwards.
  const film = item(v, 'r-film');
  assert.equal(film.after.left, 170);
  assert.deepEqual(film.after.goal, { have: 170, price: 1200 });
  assert.equal(film.after.text, 'You will have 170 left. Your goal bar will show 170 of 1,200.');
  ok(shop.buy(state, { rewardId: 'r-film', now: at(MON, '10:01') }));
  assert.equal(shop.goalView(state).text, '170 of 1,200. 1,030 to go.');
  assert.equal(state.shop.goalRewardId, 'r-outing', 'buying something else leaves the goal pinned');

  bad(shop.setGoal(state, { rewardId: 'hat-crown' }), 'no-reward');
  bad(shop.setGoal(state, { rewardId: 'r-nothing' }), 'no-reward');
  ok(shop.setGoal(state, { rewardId: 'r-book' })); // he can pick another
  assert.equal(shop.goalView(state).price, 800);
  ok(shop.setGoal(state, { rewardId: null }));
  assert.equal(shop.goalView(state), null);
  assert.equal(rules.dayView(state, MON, at(MON, '10:02')).goal, null);
});

test('shop: a hat has the same swap-sheet words, and the sentence never shows more than the goal bar can', () => {
  const state = rich(900);
  ok(shop.setGoal(state, { rewardId: 'r-book' })); // 800 coins
  let v = shop.shopView(state, at(MON, '10:00'));
  const crown = v.hats.find((h) => h.hatId === 'crown');
  assert.deepEqual(crown.after, {
    left: 870, goal: { have: 800, price: 800 }, text: 'You will have 870 left. Your goal bar will show 800 of 800.',
  });
  assert.equal(item(v, 'r-music').after.text, 'You will have 870 left. Your goal bar will show 800 of 800.');
  assert.equal(item(v, 'r-book').after.text, 'You will have 100 left.', 'buying the goal itself: no goal sentence');
  ok(shop.buy(state, { rewardId: 'hat-crown', now: at(MON, '10:01') }));
  assert.equal(shop.goalView(state).text, '800 of 800. You can get it now.', 'the bar reads what the sheet said');
  v = shop.shopView(state, at(MON, '10:02'));
  assert.equal(v.hats.find((h) => h.hatId === 'crown').after, null, 'a hat he owns has no swap sheet');
  assert.equal(v.hats.find((h) => h.hatId === 'wizard').after.text, 'You will have 840 left. Your goal bar will show 800 of 800.');

  // Not enough coins: no sheet. No goal pinned: only the first sentence.
  assert.equal(shop.shopView(rich(20), at(MON, '10:00')).hats[0].after, null);
  assert.equal(shop.shopView(rich(100), at(MON, '10:00')).hats[0].after.text, 'You will have 70 left.');
});

test('shop: the pinned goal\'s price is frozen until he buys it or picks another', () => {
  const state = rich(900);
  ok(shop.setGoal(state, { rewardId: 'r-book' }));
  bad(shop.saveReward(state, { reward: { id: 'r-book', price: 1000 } }), 'goal-frozen');
  bad(shop.saveReward(state, { reward: { id: 'r-book', price: 500 } }), 'goal-frozen');
  assert.equal(state.shop.rewards.find((r) => r.id === 'r-book').price, 800);
  // Other things about it can still change, and other rewards change at once.
  ok(shop.saveReward(state, { reward: { id: 'r-book', name: 'New puzzle book', price: 800 } }));
  assert.equal(shop.goalView(state).name, 'New puzzle book');
  ok(shop.saveReward(state, { reward: { id: 'r-set', price: 1500 } }));
  assert.equal(shop.shopView(state, at(MON, '10:00')).shelves[2].items.find((i) => i.id === 'r-set').price, 1500);

  let g = shop.goalView(state);
  assert.deepEqual([g.have, g.toGo, g.ready, g.percent, g.text], [800, 0, true, 100, '800 of 800. You can get it now.']);
  ok(shop.buy(state, { rewardId: 'r-book', now: at(MON, '10:05') }));
  assert.equal(state.shop.goalRewardId, null, 'bought: the goal is done');
  g = shop.goalView(state);
  assert.equal(g, null);
  ok(shop.saveReward(state, { reward: { id: 'r-book', price: 1000 } }));
  assert.equal(state.shop.rewards.find((r) => r.id === 'r-book').price, 1000, 'and its price is free again');

  // Picking another goal unfreezes the first one; retiring the goal clears it.
  ok(shop.setGoal(state, { rewardId: 'r-outing' }));
  ok(shop.setGoal(state, { rewardId: 'r-set' }));
  ok(shop.saveReward(state, { reward: { id: 'r-outing', price: 1100 } }));
  ok(shop.setRewardActive(state, { rewardId: 'r-set', active: false }));
  assert.equal(state.shop.goalRewardId, null);
});

test('shop: the shelf editor: add, change, at most 4 real rewards on a shelf and 10 big goals, prices of 10 or more', () => {
  const state = setup();
  bad(shop.saveReward(state, { reward: { name: 'Fifth treat', shelf: 'today', price: 20 } }), 'shelf-full');
  ok(shop.setRewardActive(state, { rewardId: 'r-show', active: false }));
  const made = ok(shop.saveReward(state, { reward: { name: '  Pick the pudding  ', icon: '🍮', shelf: 'today', price: 20 } }));
  assert.match(made.reward.id, /^R\d{4}$/);
  assert.deepEqual({ ...made.reward, id: 'R' }, { id: 'R', name: 'Pick the pudding', icon: '🍮', shelf: 'today', price: 20, active: true, hatId: null, custom: true, perDay: null });
  bad(shop.setRewardActive(state, { rewardId: 'r-show', active: true }), 'shelf-full');
  bad(shop.saveReward(state, { reward: { id: 'r-film', shelf: 'today' } }), 'shelf-full');
  // The Big goal shelf has three: seven more fit, an eleventh does not.
  for (let i = 0; i < 7; i += 1) ok(shop.saveReward(state, { reward: { name: `Day out ${i}`, shelf: 'big', price: 1000 + i * 10 } }));
  bad(shop.saveReward(state, { reward: { name: 'One too many', shelf: 'big', price: 1000 } }), 'shelf-full');
  const prices = shop.shopView(state, at(MON, '09:00')).shelves[2].items.map((x) => x.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), 'cheapest first');

  for (const [asked, want] of [[0, 10], [3, 10], [-5, 10], [12, 15], ['x', 10], [10, 10], [1200, 1200]]) {
    const r = ok(shop.saveReward(state, { reward: { id: made.reward.id, price: asked } }));
    assert.equal(r.reward.price, want, `asked ${asked}`);
  }
  assert.equal(ok(shop.saveReward(state, { reward: { id: made.reward.id, price: 7 } })).notes.length, 1);
  assert.deepEqual(ok(shop.saveReward(state, { reward: { id: made.reward.id, price: 25 } })).notes, []);
  bad(shop.saveReward(state, { reward: { name: '   ', shelf: 'week', price: 100 } }), 'need-name');
  bad(shop.saveReward(state, { reward: { name: 'Odd shelf', shelf: 'attic', price: 100 } }), 'bad-shelf');
  bad(shop.saveReward(state, { reward: { name: 'A new hat', shelf: 'hat', price: 30 } }), 'bad-shelf');
  bad(shop.saveReward(state, { reward: null }), 'bad-reward');
  bad(shop.setRewardActive(state, { rewardId: 'r-none', active: true }), 'no-reward');
  const long = ok(shop.saveReward(state, { reward: { id: made.reward.id, name: 'x'.repeat(200) } }));
  assert.equal(long.reward.name.length, 60);
  // Hats keep their name and price; they can only be put on or off the shelf.
  const hat = ok(shop.saveReward(state, { reward: { id: 'hat-crown', name: 'Golden crown', price: 500, active: false } }));
  assert.deepEqual([hat.reward.name, hat.reward.price, hat.reward.active], ['Crown', 30, false]);
  assert.equal(shop.shopView(state, at(MON, '10:00')).hats.length, 5);
  for (const r of state.shop.rewards) assert.ok(r.price >= 10 && r.price % 5 === 0);
  checkInvariants(state, at(MON, '10:00'), []);
});

test('shop: wishes: one picture, up to 30 characters, at most 5 open', () => {
  const state = setup();
  const now = at(MON, '16:00');
  const w = ok(shop.addWish(state, { icon: '🛹', text: `  Trip to the skate park ${'!'.repeat(40)}`, now }));
  assert.match(w.wish.id, /^W\d{4}$/);
  assert.equal(Array.from(w.wish.text).length, 30);
  assert.deepEqual([w.wish.icon, w.wish.state, w.wish.reply, w.wish.at], ['🛹', 'open', '', now.toISOString()]);
  bad(shop.addWish(state, { icon: '🛹', text: '   ', now }), 'need-text');
  for (let i = 0; i < 4; i += 1) ok(shop.addWish(state, { icon: '⭐', text: `Wish ${i}`, now }));
  bad(shop.addWish(state, { icon: '⭐', text: 'A sixth wish', now }), 'too-many-wishes');
  let v = shop.shopView(state, now);
  assert.deepEqual([v.wishes.length, v.openWishes, v.canWish], [5, 5, false]);
  assert.equal(ok(shop.addWish(setup(), { text: 'No picture', now })).wish.icon, '⭐');

  // "Not this one", with a short reason he can read.
  const no = ok(shop.declineWish(state, { wishId: state.shop.wishes[1].id, reply: 'Maybe when you are older' }));
  assert.deepEqual([no.wish.state, no.wish.reply], ['declined', 'Maybe when you are older']);
  v = shop.shopView(state, now);
  assert.deepEqual([v.openWishes, v.canWish], [4, true]);
  bad(shop.declineWish(state, { wishId: state.shop.wishes[1].id, reply: 'again' }), 'wish-closed');

  // Priced onto a shelf: it becomes a reward he can buy.
  ok(shop.setRewardActive(state, { rewardId: 'r-friend', active: false }));
  const yes = ok(shop.priceWish(state, { wishId: w.wish.id, shelf: 'week', price: 180, now }));
  assert.deepEqual([yes.wish.state, yes.wish.rewardId], ['granted', yes.reward.id]);
  assert.deepEqual([yes.reward.shelf, yes.reward.price, yes.reward.icon, yes.reward.custom], ['week', 180, '🛹', true]);
  assert.ok(shop.shopView(state, now).shelves[1].items.some((i) => i.id === yes.reward.id));
  bad(shop.priceWish(state, { wishId: w.wish.id, shelf: 'week', price: 180, now }), 'wish-closed');
  bad(shop.priceWish(state, { wishId: state.shop.wishes[2].id, shelf: 'week', price: 100, now }), 'shelf-full');
  bad(shop.priceWish(state, { wishId: state.shop.wishes[2].id, shelf: 'hat', price: 100, now }), 'bad-shelf');
  bad(shop.priceWish(state, { wishId: 'W0000', shelf: 'week', price: 100, now }), 'no-wish');
  ok(shop.setRewardActive(state, { rewardId: 'r-show', active: false }));
  const cheap = ok(shop.priceWish(state, { wishId: state.shop.wishes[2].id, shelf: 'today', price: 1, now }));
  assert.equal(cheap.reward.price, 10, 'never under 10');
  checkInvariants(state, now, []);
});

test('shop: a ticket waiting more than 3 days is flagged for the grown-ups only', async () => {
  const insight = await import('../js/insight.js');
  const state = rich(100);
  const t = ok(shop.buy(state, { rewardId: 'r-music', now: at(MON, '10:00') })).ticket;
  ok(rules.tick(state, at(addDays(MON, 3), '09:00')));
  assert.ok(!insight.flags(state, at(addDays(MON, 3), '09:59')).some((f) => f.kind === 'ticket'));
  ok(rules.tick(state, at(addDays(MON, 4), '10:00')));
  const flag = insight.flags(state, at(addDays(MON, 4), '10:00')).find((f) => f.kind === 'ticket');
  assert.equal(flag.ticketId, t.id);
  assert.match(flag.text, /Choose the music in the car/);
  assert.equal(shop.shopView(state, at(addDays(MON, 4), '10:00')).tickets.waiting[0].waitingDays, 4);
  assert.equal(rules.delivery(state).count, 0, 'nothing is said to him');
  ok(shop.markGiven(state, { ticketId: t.id, now: at(addDays(MON, 4), '10:01') }));
  assert.ok(!insight.flags(state, at(addDays(MON, 4), '10:02')).some((f) => f.kind === 'ticket'));
});

test('shop: monsters are never for sale', () => {
  const state = rich(100);
  const v = shop.shopView(state, at(MON, '10:00'));
  const names = [...v.shelves.flatMap((s) => s.items), ...v.hats].map((i) => i.name).join(' ');
  for (const id of ['Pawnkin', 'Rookle', 'Blinkle', 'egg', 'monster']) assert.ok(!names.includes(id));
  assert.equal(levels.levelView(state, at(MON, '10:00')).monsters.length, 1);
  assert.equal(TUE > MON, true);
});

test('shop: a day with his watch: 100 coins, on Saturday and Sunday only, once on each day', () => {
  const state = setup({ fresh: true });
  ok(rules.addCoins(state, { amount: 500, now: at(MON, '08:00') }));
  const item = (now) => shop.shopView(state, now).shelves.flatMap((s) => s.items).find((x) => x.id === 'r-watch');
  const buy = (now) => shop.buy(state, { rewardId: 'r-watch', now });
  const day = (n) => addDays(MON, n);
  for (let i = 0; i < 5; i += 1) {
    ok(rules.tick(state, at(day(i), '09:00')));
    bad(buy(at(day(i), '09:00')), 'weekend');
    assert.deepEqual([item(at(day(i), '09:00')).canBuy, item(at(day(i), '09:00')).limitText], [false, 'Only on Saturday and Sunday.']);
  }
  ok(rules.tick(state, at(day(5), '09:00')));
  const before = rules.wallet(state).balance;
  assert.equal(item(at(day(5), '09:00')).canBuy, true);
  ok(buy(at(day(5), '09:00')));
  bad(buy(at(day(5), '10:00')), 'day-limit');
  ok(rules.tick(state, at(day(6), '09:00')));
  ok(buy(at(day(6), '09:00')));                            // Saturday's ticket still waits: that is no reason to refuse
  assert.equal(rules.wallet(state).balance, before - 200);
  ok(rules.tick(state, at(day(7), '09:00')));
  bad(buy(at(day(7), '09:00')), 'weekend');
  checkInvariants(state, at(day(7), '09:00'));
});

test('older data: the watch comes to the shop once, on a shelf that has room', () => {
  const load = (set, change) => {
    const d = JSON.parse(JSON.stringify(setup({ fresh: true })));
    d.shop.rewards = d.shop.rewards.filter((r) => r.id !== 'r-watch');
    d.shop.set = set;
    if (change) change(d);
    const { state, notes } = rules.sanitize(d, at(MON, '09:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(MON, '09:00'));
    return state.shop.rewards.find((r) => r.id === 'r-watch');
  };
  const w = load(16);
  assert.deepEqual([w.price, w.shelf, w.active, w.perDay, w.weekend], [100, 'today', true, 1, true]);
  const full = load(16, (d) => { for (let i = 1; i <= 3; i += 1) ok(shop.saveReward(d, { reward: { name: `Treat ${i}`, shelf: 'today', price: 30 } })); });
  assert.deepEqual([full.active, full.shelf], [true, 'big'], 'the shelves of small things and of saving up are full');
  assert.equal(load(20), undefined, 'after that a grown-up decides');
});

test('older data: Peppa Pig World costs 8,000 coins and is a big goal, once, and nothing else changes', () => {
  const load = (name, price, set = 18, goal = false, shelf = 'big') => {
    const d = JSON.parse(JSON.stringify(setup({ fresh: true })));
    ok(shop.setRewardActive(d, { rewardId: 'r-walk', active: false }));       // room for it on that shelf
    const { reward } = ok(shop.saveReward(d, { reward: { name, shelf, price } }));
    if (goal) ok(shop.setGoal(d, { rewardId: reward.id }));
    d.shop.set = set;
    const others = d.shop.rewards.filter((r) => r.id !== reward.id).map((r) => r.price);
    const { state, notes } = rules.sanitize(d, at(MON, '09:00'));
    assert.deepEqual(notes, []);
    checkInvariants(state, at(MON, '09:00'));
    assert.deepEqual(state.shop.rewards.filter((r) => r.id !== reward.id).map((r) => r.price), others);
    assert.equal(state.shop.goalRewardId, goal ? reward.id : null);
    const now = state.shop.rewards.find((r) => r.id === reward.id);
    assert.equal(now.shelf, set < 20 && !/guinea/i.test(name) ? 'big' : shelf);
    if (now.shelf === 'big') ok(shop.setGoal(state, { rewardId: now.id }));                 // so he can save for it
    return now.price;
  };
  for (const name of ['Go to Peppa Pig World', 'peppa pig world', 'Papa Pig World', 'PeppaPig World!', 'Pepper pig world', 'Pepa Pig', 'go to papa-pig world']) {
    for (const shelf of ['today', 'week', 'big']) for (const set of [16, 17, 18]) assert.equal(load(name, 800, set, false, shelf), 8000, `${name}, ${shelf}, ${set}`);
  }
  assert.equal(load('Go to Peppa Pig World', 800, 18, true), 8000, 'also when he is saving for it');
  assert.equal(load('Go to Peppa Pig World', 9000), 9000, 'never cheaper');
  assert.equal(load('Go to Peppa Pig World', 700, 19, false, 'today'), 700, 'a price a grown-up chose since then stays, and it moves');
  assert.equal(load('Go to Peppa Pig World', 800, 20, false, 'today'), 800, 'once: after that a grown-up decides');
  assert.equal(load('Guinea pig world', 800), 800);
});
