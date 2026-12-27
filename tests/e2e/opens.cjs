// How often he opens the app: counted when he does it, not when a grown-up types the PIN; ten free, then a coin;
// what he and the grown-ups see of it.
// Run: node tests/e2e/opens.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';

async function flow(browser, size, tag) {
  const ctx = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '10:00') }));
  const { page } = ctx;
  await L.seed(page, { start: L.at(MON, '06:45'), build: "kit.must(rules.addCoins(state, { amount: 20, now })); rules.markDelivered(state); for (let i = 0; i < 8; i += 1) kit.must(rules.countOpen(state, { now }));" });
  const n = async () => ((await L.state(page)).opens[MON] || 0);
  const balance = async () => (await L.wallet(page)).balance;
  let hour = 10;
  /** Away for a while, then back: a new opening. */
  const again = async () => {
    hour += 0.25;
    await L.jumpTo(page, L.at(MON, `${String(Math.floor(hour)).padStart(2, '0')}:${String((hour % 1) * 60).padStart(2, '0')}`));
  };
  const stay = async () => {
    await page.waitForTimeout(1200);                     // the first look at the clock
    await L.forward(page, 16000, 1300);
  };

  check(tag + 'nothing is counted at once', (await n()) === 8);
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'after a little while it is his 9th', (await n()) === 9 && (await balance()) === 20, String(await n()));

  await again();
  await L.unlock(page, '#/parent');
  await page.evaluate(() => window.ltApp.go('#/today'));
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'an opening with the PIN does not count', (await n()) === 9);

  await again();
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'the 10th is the last free one, and he is told', (await n()) === 10 && (await balance()) === 20 && /last free opening today/.test(await page.locator('body').innerText()));

  await again();
  await stay();
  await L.forward(page, 1100, 300);
  check(tag + 'the 11th costs a coin, and he is told', (await n()) === 11 && (await balance()) === 19 && /This time cost 1 coin/.test(await page.locator('body').innerText()));
  check(tag + 'the wallet on the page follows', (await L.text(page, '[data-wallet-n]')).trim() === '19', await L.text(page, '[data-wallet-n]'));
  await L.shot(page, tag + 'opens-toast');
  await page.reload();
  await L.ready(page);
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'loading the page again is the same opening', (await n()) === 11 && (await balance()) === 19);

  await page.evaluate(() => window.ltApp.go('#/coins'));
  await page.waitForFunction(() => window.ltApp.route.name === 'coins');
  const coins = await L.words(page);
  check(tag + 'My coins says how often, and what it costs', /You opened the app 11 times today\. The first 10 times each day are free\. After that each time costs 1 coin\./.test(coins) && /Opened the app \(number 11 that day\)/.test(coins));
  await L.checkLayout(page, tag + 'My coins');
  await L.shot(page, tag + 'opens-coins', true);

  await L.unlock(page, '#/parent');
  check(tag + 'a grown-up who comes in then makes it theirs: the coin is back', (await n()) === 10 && (await balance()) === 20);
  check(tag + 'Home says how often he opened it today', /he opened the app 10 times/.test(await L.text(page, '#home-digest-sum')));
  await page.evaluate(() => window.ltApp.go('#/parent/week'));
  await page.waitForSelector('#wk-opens');
  check(tag + 'and Week adds it up', /10/.test(await L.text(page, '#wk-opens')));
  await L.checkLayout(page, tag + 'Week');
  await L.shot(page, tag + 'opens-week');

  await L.jumpTo(page, L.at(MON, '19:30'));
  await page.evaluate(() => window.ltApp.go('#/today'));
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'looking at the Goodnight picture is not an opening', (await L.route(page)) === 'goodnight' && (await n()) === 10);
  await L.checkInvariants(page, tag + 'after all that');
  await ctx.context.close();
  return ctx.problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([flow(browser, L.PHONE, 'phone: '), flow(browser, L.TABLET, 'tablet: ')])).flat();
  await L.finish(browser, problems);
});
