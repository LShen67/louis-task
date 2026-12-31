// His pet: hungry and fed, a first trick, a free colour, hats, rooms and toys with their undo, screen time's daily
// limit, the grown-ups' switch, and a device that was in use before there was a pet.
// Run: node tests/e2e/pet.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';
const COINS = (n) => `for (let i = 0; i < ${n / 30}; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: 'started', now })); rules.markDelivered(state);`;
const go = async (page, name) => {
  await page.evaluate((n) => window.ltApp.go('#/' + n), name);
  await page.waitForFunction((n) => window.ltApp.route.name === n && !!document.querySelector('.page'), name);
  await page.waitForTimeout(150);
};
const tummy = async (page) => Number(await page.getAttribute('#pt-tummy', 'data-n'));

async function feeding(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(TUE, '08:00'), motion: 'no-preference' }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: COINS(300) + ' state.pet.bites = 7;' });
  check(tag + 'after a day and a breakfast his pet says it is hungry on Today', /My tummy is rumbling, Sam/.test(await L.text(page, '[data-td-bubble]')) && !/sad|sorry|cry|die|sick/i.test(await L.words(page)));
  await L.checkLayout(page, tag + 'Today with a hungry pet');
  await page.click('#td-feed');
  await page.waitForFunction(() => window.ltApp.route.name === 'pet');
  check(tag + 'My Pet shows an empty tummy', (await tummy(page)) === 0 && /Very hungry/.test(await L.text(page, '#pt-tummy')));
  await L.checkLayout(page, tag + 'My Pet');
  await L.shot(page, tag + 'pet-hungry');

  // A double tap is one snack.
  check(tag + 'the food is there without looking for it', await page.locator('#pt-food-sandwich').evaluate((el) => el.getBoundingClientRect().top < window.innerHeight - 90));
  await page.locator('#pt-food-sandwich').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const box = await page.locator('#pt-food-sandwich').boundingBox();
  await page.mouse.click(box.x + 40, box.y + 40);
  await page.waitForTimeout(160);
  await page.mouse.click(box.x + 40, box.y + 40);
  await page.waitForTimeout(600);
  check(tag + 'a sandwich fills two bites and costs 20 coins, once', (await tummy(page)) === 2 && (await L.wallet(page)).balance === 280 && /Yum!/.test(await L.text(page, '#pt-says')));
  check(tag + 'one bar says how far it is from growing, and which trick comes with it', /Size 1 of 6\. 1 more and Rooky grows and learns a trick: jump\./.test(await L.text(page, '#pt-grow')));
  await page.click('#pt-food-apple');
  await page.waitForTimeout(500);
  check(tag + 'one more bite and it grows, learns a trick and shows it', /I grew! And I can do a new trick: jump!/.test(await L.text(page, '#pt-says')) && (await page.locator('.pt-do--jump').count()) === 1 && (await page.locator('#pt-trick-jump').count()) === 1 && /Size 2 of 6/.test(await L.text(page, '#pt-grow')));
  check(tag + 'food that does not fit cannot be bought', (await page.locator('#pt-food-pizza').isDisabled()) && /Too big now/.test(await L.text(page, '#pt-food-pizza')));
  await page.waitForTimeout(1400);
  await page.click('#pt-trick-wave');
  check(tag + 'it does the trick when he asks', (await page.locator('.pt-do--wave').count()) === 1 && (await L.text(page, '#pt-says')) === 'Ta-da!');
  await page.click('#pt-food-sandwich');
  await page.waitForTimeout(400);
  check(tag + 'a full tummy wants nothing more', (await tummy(page)) === 5 && (await page.locator('.pt-food:not(:disabled)').count()) === 0 && /Full up/.test(await L.text(page, '#pt-tummy')));
  await go(page, 'today');
  check(tag + 'on Today it no longer asks', (await page.locator('#td-feed').count()) === 0 && !/rumbling/.test(await L.text(page, '[data-td-bubble]')));
  await go(page, 'coins');
  check(tag + 'My coins shows what the food cost', /Food: Crunchy apple/.test(await L.words(page)));

  // Nothing is lost by a long time away.
  const before = await L.state(page);
  await L.jumpTo(page, L.at('2027-02-20', '10:00'));
  await go(page, 'pet');
  const after = await L.state(page);
  check(tag + 'weeks later it is hungry, and everything he has is still there', (await tummy(page)) === 0 && JSON.stringify(after.monsters) === JSON.stringify(before.monsters)
    && JSON.stringify(after.pet) === JSON.stringify(before.pet) && (await L.wallet(page)).balance === 250);
  check(tag + 'a hungry pet does no tricks until it has eaten', await page.locator('#pt-trick-wave').isDisabled());
  await page.click('#pt-food-apple');
  await page.waitForTimeout(400);
  check(tag + 'one snack puts it right', !(await page.locator('#pt-trick-wave').isDisabled()));
  await L.checkInvariants(page, tag + 'feeding');
  await context.close();
  return problems;
}

async function looks(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), hash: '#/pet', build: COINS(600) });
  const tab = async (name) => { await page.click('.pt-tabs [data-value="' + name + '"]'); await page.waitForSelector('#pt-tiles[data-tab="' + name + '"]'); };
  await L.openFold(page, 'pt-dress');
  const get = async (id) => { await page.click('#pt-item-' + id); await page.waitForSelector('#pt-yes'); await page.waitForTimeout(100); await page.click('#pt-yes'); await page.waitForTimeout(650); };

  check(tag + 'the first new colour is free', (await page.locator('.pt-tile__state.is-free').count()) === 7);
  await get('grape');
  check(tag + 'it turns purple and costs nothing', (await page.locator('.pt-pet').innerHTML()).includes('#9A78E8') && (await L.wallet(page)).balance === 600);
  check(tag + 'after that a colour costs 30', /30/.test(await L.text(page, '#pt-item-sky')) && (await page.locator('.pt-tile__state.is-free').count()) === 0);
  await go(page, 'today');
  check(tag + 'Today shows it in its new colour', (await page.locator('.td-hero .monster').innerHTML()).includes('#9A78E8'));
  await go(page, 'pet');

  await tab('hat');
  await get('wizard');
  check(tag + 'a hat goes straight on', (await L.state(page)).monsters.wearing === 'wizard' && (await L.wallet(page)).balance === 570);
  await page.click('#pt-undo-go');
  await page.waitForTimeout(200);
  check(tag + '"Oops, undo" gives the coins back', (await L.state(page)).monsters.wearing === null && (await L.wallet(page)).balance === 600);
  await tab('extra');
  await L.checkLayout(page, tag + 'the clothes');
  await L.shot(page, tag + 'pet-clothes', true);
  check(tag + 'six clothes to begin with', (await page.locator('#pt-tiles .pt-tile').count()) === 6 && /See all 14 clothes/.test(await L.text(page, '#pt-allclothes')));
  await page.click('#pt-allclothes');
  check(tag + 'and all of them behind "See all"', (await page.locator('#pt-tiles .pt-tile').count()) === 14);
  await get('cape');
  await tab('toy');
  await get('ball');
  await get('chess');
  await tab('room');
  await L.checkLayout(page, tag + 'the rooms');
  await get('space');
  let s = await L.state(page);
  check(tag + 'a cape, two toys and a new home', s.pet.extra === 'cape' && s.pet.out.join() === 'ball,chess' && s.pet.room === 'space' && (await L.wallet(page)).balance === 600 - 60 - 40 - 60 - 150
    && (await page.getAttribute('#pt-scene', 'data-room')) === 'space');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await L.shot(page, tag + 'pet-space');
  check(tag + 'something just bought can go back, with no countdown', /You got: Space/.test(await L.text(page, '#pt-undo')) && !/\d+\s*(min|sec|:)/i.test(await L.text(page, '#pt-undo')));
  await page.click('#pt-item-meadow');
  await tab('toy');
  await page.click('#pt-item-ball');
  await page.waitForTimeout(150);
  s = await L.state(page);
  check(tag + 'things go on and off for free', s.pet.room === 'meadow' && s.pet.out.join() === 'chess' && (await L.wallet(page)).balance === 290);
  check(tag + 'what he cannot afford says how far he is', /to go/.test(await (async () => { await L.engine(page, "for (const id of ['piano', 'cushion', 'balloon']) kit.must(kit.pet.buyItem(state, { itemId: id, now })); return 1;"); await tab('room'); return L.text(page, '#pt-item-undersea'); })()));
  await L.forward(page, 11 * 60000, 400);
  check(tag + 'after 10 minutes the undo has gone', (await page.locator('#pt-undo').count()) === 0);
  await page.reload();
  await L.ready(page);
  check(tag + 'it is all there after a reload', (await L.state(page)).pet.items.length === 8);
  await L.jumpTo(page, L.at(MON, '19:10'));
  await go(page, 'pet').catch(() => {});
  await page.waitForFunction(() => window.ltApp.route.name === 'goodnight');
  check(tag + 'at Goodnight it sleeps, in its own colour, and is never hungry', (await page.locator('.gn-pic').innerHTML()).includes('#9A78E8') && !/hungry|rumbling/i.test(await L.words(page)));
  await L.checkInvariants(page, tag + 'dressing up');
  await context.close();
  return problems;
}

async function screenTime(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), fresh: true, hash: '#/shop', build: COINS(600) });
  await page.click('#sh-all');
  const names = await page.$$eval('.sh-card__name', (els) => els.map((e) => e.textContent));
  check('the shop for a new family: short screen time, and things to do together later', names.join('|') === '10 minutes of screen time|Wear my watch for the day|Outdoor walk together|Go for a run together|Choose the family film|Chess night where you set the rules|Food you choose (KFC, hot chocolate or your own idea)|Go swimming together|Junior parkrun together|Family outing you choose|Museum you choose (Natural History, Science, Transport)|Design your own logo for this app|A whole day for just us two, planned by you|A trip to the seaside', names.join('|'));
  check('it says how often', /Up to 2 a day/.test(await L.text(page, '[data-reward="r-screen"]')));
  for (let i = 0; i < 2; i += 1) {
    await page.click('#sh-get-r-screen');
    await page.click('#sh-yes');
    await page.waitForSelector('#sh-ticket-ok');
    await page.click('#sh-ticket-ok');
    await page.waitForTimeout(150);
  }
  check('after two it rests until tomorrow', (await page.locator('#sh-get-r-screen').count()) === 0 && /That is all for today\. More tomorrow\./.test(await L.text(page, '[data-reward="r-screen"]')));
  await L.shot(page, 'shop-new');

  // The grown-up side: the limit, and the hunger switch.
  await L.unlock(page, '#/parent/rewards');
  check('Rewards explains the pet and the limit', /His pet, in the app/.test(await L.words(page)) && /At most 2 a day/.test(await L.words(page)));
  await L.checkLayout(page, 'grown-ups Rewards');
  await L.shot(page, 'rewards-new');
  await page.click('#reward-edit-r-screen');
  await page.locator('#reward-limit button').first().click();
  await page.click('#reward-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  check('a grown-up can change the limit', (await L.state(page)).shop.rewards.find((r) => r.id === 'r-screen').perDay === 1);
  await go(page, 'parent/settings');
  await page.locator('#set-pet-hunger').evaluate((el) => el.click());
  await page.waitForTimeout(150);
  check('and switch hunger off', (await L.state(page)).settings.petHunger === false);
  await L.jumpTo(page, L.at('2027-01-20', '16:00'));
  await page.evaluate(() => { if (window.ltApp.parent.unlocked) window.ltApp.parent.lock(); });
  await go(page, 'pet');
  check('then it is never hungry', (await tummy(page)) === 2 && !/rumbling|hungry\./i.test(await L.text(page, '#pt-says')));
  await context.close();
  return problems;
}

/** Clothes and trips from the Shop. */
/** A day with his watch: seen in the Shop all week, to be had on Saturday and Sunday. */
async function watchDay(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at('2027-01-08', '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), fresh: true, hash: '#/shop', build: COINS(300) });
  await L.clearMoment(page);
  const row = () => L.text(page, '[data-reward="r-watch"]');
  const open = async () => { if (!(await page.locator('[data-reward="r-watch"]').count())) await page.click('#sh-all'); };
  await open();
  check(tag + 'on a Friday it says when', /Wear my watch for the day/.test(await row()) && /Only on Saturday and Sunday\./.test(await row()) && (await page.locator('#sh-get-r-watch').count()) === 0, await row());
  await L.jumpTo(page, L.at('2027-01-09', '09:00'));
  await L.clearMoment(page);
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.waitForTimeout(300);
  await open();
  check(tag + 'on Saturday he can get it', (await page.locator('#sh-get-r-watch').count()) === 1 && /Saturday and Sunday, once a day/.test(await row()), await row());
  await L.checkLayout(page, tag + 'the Shop with the watch');
  await L.shot(page, tag + 'watch', true);
  const before = (await L.wallet(page)).balance;
  await page.click('#sh-get-r-watch');
  await page.waitForTimeout(400);
  await page.click('#sh-yes');
  await page.waitForTimeout(500);
  check(tag + 'for 100 coins', (await L.wallet(page)).balance === before - 100 && (await L.state(page)).shop.tickets.some((t) => t.rewardId === 'r-watch' && t.state === 'waiting'));
  await L.closeSheets(page);
  await L.unlock(page, '#/parent/rewards');
  check(tag + 'a grown-up sees the days in Rewards', /Wear my watch for the day[^]*Saturday and Sunday/.test(await L.words(page)));
  await L.checkInvariants(page, tag + 'the watch');
  await context.close();
  return problems;
}

async function shopping(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '16:00'), motion: 'no-preference' }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: "kit.must(rules.addCoins(state, { amount: 300, now }));" });
  await L.clearMoment(page);
  const balance = async () => (await L.wallet(page)).balance;
  await go(page, 'shop');
  await L.openFold(page, 'sh-wear');
  await L.checkLayout(page, tag + 'the Shop with clothes and trips');
  await L.shot(page, tag + 'shop-monster', true);
  check(tag + 'the Shop begins with six', (await page.locator('#sh-clothes .pt-tile').count()) === 6 && /See all 20 clothes/.test(await L.text(page, '#pt-allshop')));
  await page.click('#pt-allshop');
  const names = await page.$$eval('#sh-clothes .pt-tile__name', (els) => els.map((e) => e.textContent).join('|'));
  check(tag + 'the Shop has hats, glasses, scarf, socks, shoes, gloves, coats and T-shirts', ['Crown', 'glasses', 'scarf', 'socks', 'shoes', 'gloves', 'coat', 'T-shirt'].every((x) => names.includes(x)), names);
  for (const id of ['wintercoat', 'trainers', 'gloves']) {
    await go(page, 'shop');
    await L.openFold(page, 'sh-wear');
    await page.click('#sh-clothes #pt-item-' + id);
    await page.click('#pt-yes');
    await page.waitForFunction(() => window.ltApp.route.name === 'pet');
  }
  let s = await L.state(page);
  check(tag + 'three things go on together', s.pet.wear.join() === 'wintercoat,trainers,gloves' && (await balance()) === 170);
  check(tag + 'and the last can go back', (await page.locator('#pt-undo').count()) === 1);
  await go(page, 'shop');
  await page.click('#pt-trip-playground');
  await page.click('#pt-yes');
  await page.waitForFunction(() => window.ltApp.route.name === 'pet');
  await page.waitForTimeout(1200);
  check(tag + 'at the playground', (await page.getAttribute('#pt-scene', 'data-room')) === 'playground' && (await balance()) === 150 && (await page.locator('#pt-trips').count()) === 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await L.shot(page, tag + 'pet-playground');
  await L.checkLayout(page, tag + 'the playground');
  await go(page, 'shop');
  check(tag + 'the Shop says where it is', /is at the playground until/.test(await L.text(page, '#pt-out')));
  await L.forward(page, 61 * 60000, 400);
  check(tag + 'the Shop offers the trips again after an hour', (await page.locator('#pt-trips').count()) === 1);
  await go(page, 'pet');
  check(tag + 'home again after an hour, by itself', (await page.getAttribute('#pt-scene', 'data-room')) === 'meadow');
  check(tag + 'the nursery says which trick comes next', /Nursery/.test(await L.text(page, '#pt-trip-school')) && /Learn: Take a bow/.test(await L.text(page, '#pt-trip-school')) && !/school/i.test(await L.text(page, '#pt-trips')));
  await page.click('#pt-trip-school');
  check(tag + 'and so does the question', /to nursery for 30 coins\?/.test(await L.text(page, '.sheet')) && /take a bow/.test(await L.text(page, '.sheet')));
  await L.shot(page, tag + 'nursery-ask');
  await page.click('#pt-yes');
  await page.waitForFunction(() => document.querySelector('#pt-scene').dataset.room === 'school');
  check(tag + 'at the nursery it learns the trick at once', /new trick: take a bow/.test(await L.text(page, '#pt-says')) && (await page.locator('#pt-trick-bow').count()) === 1);
  await page.waitForTimeout(1600);
  await L.shot(page, tag + 'pet-nursery');
  await L.checkLayout(page, tag + 'the nursery');
  await page.click('#pt-trick-bow');
  check(tag + 'and does it when asked', (await page.locator('.pt-pet.pt-do--bow').count()) === 1);
  await page.reload();
  await L.ready(page);
  check(tag + 'later it says what else it learned', /I learned that/.test(await L.text(page, '#pt-says')), await L.text(page, '#pt-says'));
  await page.click('#pt-home');
  await page.waitForTimeout(200);
  check(tag + '"Come home now" brings it home', (await page.getAttribute('#pt-scene', 'data-room')) === 'meadow' && (await balance()) === 120);
  await L.checkInvariants(page, tag + 'shopping for the pet');
  await context.close();
  return problems;
}

/** Eggs come more slowly now: a device in use keeps its eggs, and is as far on the way to the next one as it was. */
async function slowerEggs(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: "for (let i = 0; i < 20; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: 'started', now })); rules.markDelivered(state);" });
  // As the version before saved it: three eggs by 500 coins earned, and 600 earned so far.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('louis-task:v1'));
    s.shop.set = 10;
    Object.assign(s.monsters, { floorReached: 3, eggs: 3 });
    delete s.monsters.eggShift;
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  await go(page, 'pet');
  const words = await L.words(page);
  check('slower eggs: a device in use keeps the eggs it has', /3 eggs are ready/.test(words) && (await L.state(page)).monsters.eggs === 3);
  check('slower eggs: and is a quarter of the way to the next one, as it was', /Earn 1,125 coins more for the next egg\./.test(await L.text(page, '#tw-next')), await L.text(page, '#tw-next'));
  await L.shot(page, 'slower-eggs', true);
  await L.checkInvariants(page, 'slower eggs');
  await context.close();
  return problems;
}

/** The hearts: nothing of them at Size 1, there from Size 2 on; a trip fills them, and each morning one goes. */
async function happy(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), hash: '#/pet', build: "kit.must(rules.addCoins(state, { amount: 400, now })); state.pet.bites = 9; rules.markDelivered(state);" });
  const n = () => page.getAttribute('#pt-happy', 'data-n');
  check(tag + 'at Size 1 there are no hearts', (await page.locator('#pt-happy, .pt-heart').count()) === 0 && (await page.locator('#pt-trips').count()) === 1);
  await page.click('#pt-food-apple');
  await page.waitForTimeout(500);
  check(tag + 'at Size 2 they show, and it begins happy', (await n()) === '3' && /Happiness.*Happy/s.test(await L.text(page, '#pt-happy')), await L.text(page, '#pt-happy'));
  await L.checkLayout(page, tag + 'My Pet with hearts');
  await L.shot(page, tag + 'happy', true);

  await page.click('#pt-trip-playground');
  await page.waitForTimeout(400);
  check(tag + 'the question says what a trip does', /It will be happier: 2 more hearts\./.test(await L.text(page, '#pt-joy')));
  await L.checkLayout(page, tag + 'the trip question');
  await page.click('#pt-yes');
  await page.waitForTimeout(600);
  check(tag + 'the trip makes it as happy as can be, at once', (await n()) === '5' && /Super happy/.test(await L.text(page, '#pt-happy')));
  await L.shot(page, tag + 'happy-out', true);

  // Four mornings later it wants to play. It has eaten, so that is its only wish.
  await L.jumpTo(page, L.at('2027-01-08', '16:05'));
  await L.clearMoment(page);
  await L.engine(page, "return kit.must(kit.pet.feed(state, { foodId: 'pizza', now }));");
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForTimeout(300);
  check(tag + 'after four mornings Today offers to take it out', /Take Rooky out/.test(await L.text(page, '#td-out')), await L.text(page, '.td-hero'));
  await L.checkLayout(page, tag + 'Today with a pet that wants to play');
  await L.shot(page, tag + 'happy-today');
  await page.click('#td-out');
  await page.waitForTimeout(400);
  check(tag + 'one heart is left, and it says what it would love', (await n()) === '1' && /I would love to go out and play, Sam\./.test(await L.text(page, '#pt-says')) && /Would like to play/.test(await L.text(page, '#pt-happy')), await L.text(page, '#pt-says'));
  check(tag + 'nothing sad or scary is said', !/\b(sad|sorry|cry|die|sick|ill|lonely|bored|miss(es|ed)?)\b/i.test(await L.words(page)));

  // The Shop has the same trips, with the hearts.
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.waitForTimeout(300);
  check(tag + 'the Shop shows the hearts with the trips', (await n()) === '1' && /\+3/.test(await L.text(page, '#pt-trip-school')));
  await page.click('#pt-trip-school');
  await page.click('#pt-yes');
  await page.waitForTimeout(600);
  check(tag + 'the nursery brings three', (await L.route(page)) === 'pet' && (await n()) === '4');
  await L.checkInvariants(page, tag + 'the hearts');
  await context.close();
  return problems;
}

async function olderDevice(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(TUE, '16:00') }));
  await L.seed(page, {
    start: L.at(MON, '06:45'),
    build: `kit.playDay(state, '${MON}'); kit.must(shop.buy(state, { rewardId: 'r-music', now: kit.at('${MON}', '17:30') })); kit.must(shop.buy(state, { rewardId: 'hat-crown', now: kit.at('${MON}', '17:31') })); rules.markDelivered(state); return rules.wallet(state);`,
  });
  const before = await L.wallet(page);
  // Turn the saved data into what the app wrote before there was a pet.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('louis-task:v1'));
    delete s.pet; delete s.shop.set; delete s.settings.petHunger;
    s.shop.rewards.forEach((r) => { delete r.perDay; });
    s.monsters.owned.forEach((o) => { delete o.paint; });
    s.tasks = s.tasks.filter((t) => t.id !== 'cutlery').map((t, i) => Object.assign(t, { order: i + 1 }));
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  const s = await L.state(page);
  check('a device already in use keeps its coins, hat, ticket and monster', (await L.wallet(page)).balance === before.balance && s.monsters.hats.join() === 'crown' && s.shop.tickets[0].state === 'waiting' && s.monsters.owned[0].name === 'Rooky');
  check('the card "Eat without using hands" is on, in the evening', s.tasks.find((t) => t.id === 'cutlery').active === true && s.tasks.find((t) => t.id === 'cutlery').name === 'Eat without using hands');
  await page.waitForSelector('#td-card-cutlery', { state: 'attached' });
  await L.showCard(page, 'cutlery');
  check('it pays 15 coins', /15/.test(await L.text(page, '#td-card-cutlery')));
  await page.click('#td-card-cutlery');
  await page.click('#td-done-solo');
  await page.waitForTimeout(400);
  await L.clearMoment(page);
  check('and can be ticked', (await L.wallet(page)).balance >= before.balance + 15);
  await go(page, 'shop');
  await page.click('#sh-all');
  const names = await page.$$eval('.sh-card__name', (els) => els.map((e) => e.textContent));
  check('the shelves hold the present rewards', names.includes('10 minutes of screen time') && names.includes('Go swimming together') && names.includes('A trip to the seaside') && !names.some((n) => /friend|music|tonight|book|20 minutes|set$/i.test(n)), names.join('|'));
  await go(page, 'pet');
  check('the pet is there, wearing the crown he had', (await page.locator('.pt-pet .monster').count()) === 1 && (await page.locator('.pt-tile__state.is-free').count()) === 7);
  await L.checkInvariants(page, 'a device already in use');
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const jobs = [
    () => watchDay(browser, L.PHONE, 'phone: '), () => watchDay(browser, { width: 820, height: 1180 }, 'iPad: '),
    () => happy(browser, L.PHONE, 'phone: '), () => happy(browser, { width: 820, height: 1180 }, 'iPad: '), () => happy(browser, { width: 320, height: 600 }, 'small phone: '),
    () => feeding(browser, L.PHONE, 'phone: '), () => looks(browser, { width: 360, height: 740 }, 'narrow phone: '),
    () => feeding(browser, L.TABLET, 'tablet: '), () => looks(browser, { width: 820, height: 1180 }, 'iPad: '),
    () => screenTime(browser), () => olderDevice(browser), () => slowerEggs(browser),
    () => shopping(browser, L.PHONE, 'shop, phone: '), () => shopping(browser, L.TABLET, 'shop, tablet: '),
  ];
  const problems = [];
  const next = async () => { while (jobs.length) problems.push(...await jobs.shift()()); };
  await Promise.all([next(), next(), next(), next()]);
  await L.finish(browser, problems);
});
