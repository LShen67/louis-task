// The Shop and the Tower as he uses them: the goal bar, "N to go", the swap sheet in the engine's own words,
// a golden ticket and its full refund, a hat with its "Oops, undo", a wish typed with markup, pinning a goal,
// hatching an egg, the closed shutter outside shop hours, and "A grown-up is here" opening it.
// Run: node tests/e2e/shop.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const FRI = '2027-01-08';
// Four played school days (Monday to Thursday), then Friday morning: 575 coins in the wallet, floor 3, three eggs.
const BUILD = `
  shop.setGoal(state, { rewardId: 'r-book' });
  for (const d of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']) kit.playDay(state, d);
  rules.markDelivered(state);
  return rules.wallet(state);
`;

async function shopFlow(page, tag) {
  const start = await L.wallet(page);
  check(tag + 'four played days leave 575 coins', start.balance === 575 && start.lifetime === 575, JSON.stringify(start));

  // ---- The page ----
  let words = await L.words(page);
  check(tag + 'the goal bar shows the wallet against the price: "575 of 800. 225 to go."', /575 of 800\. 225 to go\./.test((await L.text(page, '#sh-goal')) || ''));
  check(tag + 'three shelves with four, four and three rewards', (await page.locator('[data-shelf="today"] [data-reward]').count()) === 4
    && (await page.locator('[data-shelf="week"] [data-reward]').count()) === 4 && (await page.locator('[data-shelf="big"] [data-reward]').count()) === 3);
  check(tag + 'a reward he cannot afford shows "N to go" and no button', /225 to go/.test(await L.text(page, '[data-reward="r-book"]')) && (await page.locator('#sh-get-r-book').count()) === 0
    && /625 to go/.test(await L.text(page, '[data-reward="r-outing"]')));
  check(tag + 'six hats at 30 coins, and monsters are not for sale', (await page.locator('[data-hat]').count()) === 6 && !/Pawnkin|Rookle|Hoppit/.test(words));
  check(tag + 'no sales, offers or countdowns', !/sale|offer|only today|hurry|limited|% off|ends in|left!/i.test(words));
  await L.checkLayout(page, tag + 'Shop');
  await L.shot(page, tag + 'shop', true);

  // ---- Buy a reward: the sheet's sums are the engine's. ----
  const after = await L.read(page, "return shop.shopView(state, now).shelves[1].items.find((i) => i.id === 'r-film').after.text;");
  await page.click('#sh-get-r-film');
  await page.waitForSelector('#sh-yes');
  check(tag + 'the swap sheet asks "Swap 150 coins for Choose the family film?"', (await L.text(page, '#sh-ask')) === 'Swap 150 coins for Choose the family film?');
  check(tag + 'and says what will be left, in the engine\'s words', (await L.text(page, '#sh-after')) === after && after === 'You will have 425 left. Your goal bar will show 425 of 800.', after);
  check(tag + 'two buttons: "Yes, get my ticket" and "Keep my coins"', /Yes, get my ticket/.test(await L.text(page, '#sh-yes')) && /Keep my coins/.test(await L.text(page, '#sh-keep')));
  await L.checkLayout(page, tag + 'swap sheet');
  await L.shot(page, tag + 'swap-sheet');
  await page.click('#sh-keep');
  await page.waitForTimeout(150);
  check(tag + '"Keep my coins" changes nothing', (await L.wallet(page)).balance === 575 && (await L.state(page)).shop.tickets.length === 0);

  await page.click('#sh-get-r-film');
  await page.waitForSelector('#sh-yes');
  await page.click('#sh-yes');
  await page.waitForSelector('#sh-ticket-ok');
  check(tag + 'a golden ticket appears: "Show this to a grown-up."', /Here is your ticket/.test(await L.words(page)) && /Show this to a grown-up/.test(await L.words(page)));
  await page.click('#sh-ticket-ok');
  await page.waitForTimeout(150);
  let s = await L.state(page);
  const ticket = s.shop.tickets[0];
  check(tag + 'the coins leave the wallet at once and the ticket waits in the pocket', (await L.wallet(page)).balance === 425 && ticket.state === 'waiting' && ticket.price === 150
    && (await page.locator('.sh-ticket--waiting[data-ticket="' + ticket.id + '"]').count()) === 1);
  check(tag + 'the wallet chip and the goal bar follow', (await L.text(page, '[data-wallet-n]')) === '425' && /425 of 800\. 375 to go\./.test((await L.text(page, '#sh-goal')) || ''));
  check(tag + 'earned-so-far does not fall when he spends', (await L.wallet(page)).lifetime === 575);
  check(tag + 'the key shows a ticket waiting', /1/.test((await L.text(page, '.key-btn__badge')) || ''));

  // ---- Hand it back: all the coins return. ----
  await page.click('#sh-back-' + ticket.id);
  await page.getByRole('button', { name: 'Keep my ticket' }).click();
  await page.waitForTimeout(150);
  check(tag + '"Keep my ticket" keeps it', (await L.state(page)).shop.tickets[0].state === 'waiting');
  await page.click('#sh-back-' + ticket.id);
  check(tag + 'handing back says he gets all 150 coins back', /You get all 150 coins back\./.test(await L.words(page)));
  await page.getByRole('button', { name: 'Yes, hand it back' }).click();
  await page.waitForTimeout(200);
  s = await L.state(page);
  check(tag + 'a ticket handed back is refunded in full', (await L.wallet(page)).balance === 575 && s.shop.tickets[0].state === 'returned' && (await page.locator('.sh-ticket--waiting').count()) === 0);
  await L.forward(page, 4000);

  // ---- A hat: his at once, with a 10-minute "Oops, undo" and no countdown. ----
  await page.click('#sh-hat-wizard');
  await page.waitForSelector('#sh-yes');
  check(tag + 'a hat asks "Swap 30 coins for the Wizard hat?"', (await L.text(page, '#sh-ask')) === 'Swap 30 coins for the Wizard hat?' && /Yes, get my hat/.test(await L.text(page, '#sh-yes')));
  await page.click('#sh-yes');
  await page.waitForSelector('#sh-hat-ok');
  check(tag + 'the hat is his at once and his monster wears it', (await L.state(page)).monsters.wearing === 'wizard' && (await L.wallet(page)).balance === 545);
  await L.shot(page, tag + 'hat-yours');
  await page.click('#sh-hat-oops');
  await page.waitForTimeout(200);
  s = await L.state(page);
  check(tag + '"Oops, undo" gives the 30 coins back and takes the hat off', (await L.wallet(page)).balance === 575 && !s.monsters.hats.includes('wizard') && s.monsters.wearing === null);
  await L.forward(page, 4000);
  await page.click('#sh-hat-crown');
  await page.waitForSelector('#sh-yes');
  await page.click('#sh-yes');
  await page.waitForSelector('#sh-hat-ok');
  await page.click('#sh-hat-ok');
  await page.waitForSelector('#sh-undo');
  check(tag + 'the Shop keeps an "Oops, undo" for the hat, with no countdown', !/\d+\s*(min|sec|:)/i.test(await L.text(page, '#sh-undo')));
  await L.forward(page, 11 * 60000, 400);
  check(tag + 'after 10 minutes the undo has gone, and the hat stays', (await page.locator('#sh-undo').count()) === 0 && (await L.state(page)).monsters.hats.includes('crown'));
  check(tag + 'a hat he owns cannot be bought twice', (await page.locator('#sh-hat-crown').count()) === 0 && (await L.engine(page, "return shop.buy(state, { rewardId: 'hat-crown', now });")).error === 'owned');

  // ---- A wish: typed text is always plain characters. ----
  await page.click('#sh-wish');
  await page.waitForSelector('#sh-wish-text');
  await page.click('#sh-wish-send');
  await page.waitForTimeout(150);
  check(tag + 'an empty wish is refused kindly', (await L.state(page)).shop.wishes.length === 0 && /Type your wish first/.test(await L.words(page)));
  await page.fill('#sh-wish-text', '<img src=x onerror=alert(1)> and a very long wish indeed');
  check(tag + 'a wish is cut to 30 characters', (await page.inputValue('#sh-wish-text')).length === 30);
  await page.fill('#sh-wish-text', '<b>Skate park</b> trip');
  await L.shot(page, tag + 'wish-sheet');
  await page.click('#sh-wish-send');
  await page.waitForSelector('.sh-wishrow--open');
  check(tag + 'the wish shows exactly as typed, as text and not as markup', (await L.text(page, '.sh-wishrow--open .sh-wishrow__text')) === '<b>Skate park</b> trip' && (await page.locator('.sh-wishrow b, .sh-wishrow img').count()) === 0);
  await L.engine(page, "for (let i = 0; i < 4; i += 1) shop.addWish(state, { icon: '🎁', text: 'Wish ' + i, now }); return 1;");
  check(tag + 'with 5 wishes open the button rests', await page.locator('#sh-wish').isDisabled());
  check(tag + 'the engine refuses a sixth', (await L.engine(page, "return shop.addWish(state, { icon: '🎁', text: 'One more', now });")).error === 'too-many-wishes');

  // ---- Pin another goal. ----
  await page.click('#sh-goal-r-outing');
  await page.waitForTimeout(200);
  check(tag + '"Make this my goal" moves the goal bar', /Outing you choose/.test(await L.text(page, '#sh-goal')) && /545 of 1,200\. 655 to go\./.test(await L.text(page, '#sh-goal')));
  await L.forward(page, 4000);

  // ---- The Tower: floors from coins earned, eggs to hatch, hats to wear. ----
  await page.click('.bottombar__btn[data-tab="tower"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'tower');
  words = await L.words(page);
  check(tag + 'the Tower shows the floor, coins earned so far and how far to the next', /Floor 3/.test(words) && /575 earned so far/.test(words) && /325 to the next floor/.test(await L.text(page, '#tw-togo')));
  check(tag + 'three eggs are ready, with two silhouettes to choose from', /3 eggs are ready/.test(words) && (await page.locator('[id^="tw-egg-"]').count()) === 2);
  check(tag + 'the companion line counts solo stars up to the next size', /more stars? and Rooky grows/.test((await L.text(page, '#tw-grow')) || ''));
  await L.checkLayout(page, tag + 'Tower');
  await L.shot(page, tag + 'tower', true);
  await page.click('#tw-egg-rookle');
  await page.waitForSelector('#tw-hatch');
  check(tag + 'the hatch sheet offers the monster\'s own name', (await page.inputValue('#tw-egg-name')) === 'Rookle');
  await page.fill('#tw-egg-name', '<i>Bri</i>');
  await page.click('#tw-hatch');
  await page.waitForSelector('#tw-hatched-ok');
  await page.click('#tw-hatched-ok');
  await page.waitForTimeout(200);
  s = await L.state(page);
  check(tag + 'the egg hatches: a second monster with the typed name, shown as text', s.monsters.owned.length === 2 && s.monsters.owned[1].id === 'rookle' && s.monsters.owned[1].name === '<i>Bri</i>' && s.monsters.eggs === 2
    && (await page.locator('#tw-monster-rookle i').count()) === 0 && /<i>Bri<\/i>/.test(await L.text(page, '#tw-monster-rookle')));
  check(tag + 'the other egg comes back next time', (await L.read(page, 'return levels.levelView(state, now).offer.map((m) => m.id);')).includes('hoppit'));
  await page.click('#tw-hat-crown');
  await page.waitForTimeout(150);
  check(tag + 'tapping a hat takes it off, tapping again puts it on', (await L.state(page)).monsters.wearing === null);
  await page.click('#tw-hat-crown');
  await page.waitForTimeout(150);
  check(tag + 'the hat is back on', (await L.state(page)).monsters.wearing === 'crown');

  // ---- My Week: his own numbers, no crosses, no red. ----
  await page.click('.bottombar__btn[data-tab="week"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'week');
  words = await L.words(page);
  check(tag + 'My Week counts sunny days, solo stars and coins', /4 Sunny days/.test(words) && /575 Coins earned/.test(words) && /Sunny days: 4/.test(words) && /Best run: 4 sunny days/.test(words));
  const statuses = await page.$$eval('.wk-cell[data-status]', (els) => Array.from(new Set(els.map((e) => e.dataset.status))));
  check(tag + 'the grid uses stars, ticks, dots, blanks and hatching only', statuses.every((x) => ['solo', 'reminded', 'dot', 'pending', 'skipped', 'blank', 'off'].includes(x)) && statuses.includes('solo') && statuses.includes('off'), statuses.join(' '));
  check(tag + 'no crosses and no zeros to feel bad about', !/[✗✘❌×]|missed|\b0 (sunny|stars|coins)/i.test(words));
  await L.checkLayout(page, tag + 'My Week');
  await L.shot(page, tag + 'week', true);

  // ---- Shop hours: closed from 2 hours before lights-out. ----
  await L.jumpTo(page, L.at(FRI, '18:05'));
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.waitForSelector('#sh-closed');
  check(tag + 'outside shop hours: a closed shutter and "Open tomorrow"', /Open tomorrow/.test(await L.text(page, '#sh-closed')) && (await page.locator('[data-shelf]').count()) === 0);
  check(tag + 'the engine refuses to sell while the shop is closed', (await L.engine(page, "return shop.buy(state, { rewardId: 'r-music', now });")).error === 'shop-closed');
  await L.checkLayout(page, tag + 'closed shop');
  await L.shot(page, tag + 'shop-closed');

  // "A grown-up is here" opens it for 10 minutes.
  await L.unlock(page, '#/parent');
  await page.click('#home-preview');
  await page.waitForFunction(() => window.ltApp.route.name === 'today' && window.ltApp.parent.preview === true);
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.waitForSelector('#sh-get-r-music');
  check(tag + 'with a grown-up here the shop is open and the banner says so', (await page.locator('[data-banner="preview"]').count()) === 1);
  await page.click('#sh-get-r-music');
  await page.click('#sh-yes');
  await page.waitForSelector('#sh-ticket-ok');
  await page.click('#sh-ticket-ok');
  check(tag + 'a swap made then is an ordinary swap', (await L.wallet(page)).balance === 515);
  await L.forward(page, 10 * 60000 + 6000, 400);
  check(tag + 'after 10 minutes it ends by itself and the shutter is back', (await page.locator('[data-banner="preview"]').count()) === 0 && (await page.locator('#sh-closed').count()) === 1);
  check(tag + 'a ticket can still be shown while the shop is closed', (await page.locator('.sh-ticket--waiting').count()) === 1);

  s = await L.state(page);
  check(tag + 'the history holds every swap, hand-back and hat', s.ledger.filter((e) => e.type === 'spend').length === 4 && s.ledger.filter((e) => e.type === 'refund').length >= 1);
  await L.checkInvariants(page, tag + 'after shopping');
}

L.run(async (browser) => {
  const problems = [];
  for (const size of [['phone: ', L.PHONE], ['tablet: ', L.TABLET]]) {
    const ctx = await L.open(browser, Object.assign({}, size[1], { time: L.at(FRI, '10:00') }));
    await L.seed(ctx.page, { start: L.at('2027-01-04', '06:45'), hash: '#/shop', build: BUILD });
    await shopFlow(ctx.page, size[0]);
    problems.push(...ctx.problems);
    await ctx.context.close();
  }
  await L.finish(browser, problems);
});
