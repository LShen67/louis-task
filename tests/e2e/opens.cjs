// How often he opens the app: counted when he does it, not when a grown-up types the PIN; ten free, then a coin;
// what he and the grown-ups see of it.
// Run: node tests/e2e/opens.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';

async function flow(browser, size, tag) {
  const ctx = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '10:00'), ipad: true }));
  const { page } = ctx;
  await L.seed(page, { start: L.at(MON, '06:45'), build: "kit.must(rules.addCoins(state, { amount: 20, now })); rules.markDelivered(state); for (let i = 0; i < 8; i += 1) kit.must(rules.countOpen(state, { now }));" });
  const n = async () => ((await L.state(page)).opens[MON] || 0);
  const balance = async () => (await L.wallet(page)).balance;
  let hour = 10;
  /** Away for a while, then back: a new opening. */
  const again = async (minutes) => {
    hour += (minutes || 15) / 60;
    await L.jumpTo(page, L.at(MON, `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`));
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
  check(tag + 'the 10th is the last free one, and he is told', (await n()) === 10 && (await balance()) === 20 && /last free look today/.test(await page.locator('body').innerText()));

  await again();
  await stay();
  await L.forward(page, 1100, 300);
  check(tag + 'the 11th costs a coin, and he is told', (await n()) === 11 && (await balance()) === 19 && /times today just to look\. That was 1 coin/.test(await page.locator('body').innerText()));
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
  check(tag + 'My coins says how often, and what it costs', /You opened the app on the iPad 11 times today just to look\. 10 times a day are free\. After that each time costs 1 coin\./.test(coins) && /Opened the app \(number 11 that day\)/.test(coins));
  await L.checkLayout(page, tag + 'My coins');
  await L.shot(page, tag + 'opens-coins', true);

  await L.unlock(page, '#/parent');
  check(tag + 'a grown-up who comes in then makes it theirs: the coin is back', (await n()) === 10 && (await balance()) === 20);
  check(tag + 'Home says how often he opened it today', /he opened the app on the iPad 10 times \(10 just to look\)/.test(await L.text(page, '#home-digest-sum')));
  await page.evaluate(() => window.ltApp.go('#/parent/week'));
  await page.waitForSelector('#wk-opens');
  check(tag + 'and Week adds it up', /10/.test(await L.text(page, '#wk-opens')));
  await L.checkLayout(page, tag + 'Week');
  await L.shot(page, tag + 'opens-week');

  // Still a grown-up's when the 10 minutes of "A grown-up is here" go on after a while away.
  await page.evaluate(() => window.ltApp.go('#/parent'));
  await page.waitForSelector('#home-preview');
  await page.click('#home-preview');
  await again(3);
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'away for a while with "A grown-up is here" on: not his', (await n()) === 10 && (await page.locator('[data-banner="preview"]').count()) === 1, String(await n()));

  // A short look costs a coin too, and he is told when he is back.
  await again();
  await page.waitForTimeout(1200);
  await L.forward(page, 5000, 1200);
  const look = async (v) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  const had = [await n(), await balance()];
  await look('hidden');
  await look('visible');
  await page.waitForTimeout(300);
  check(tag + 'a short look: counted as he leaves, told and shown when he is back', (await n()) === had[0] + 1 && (await balance()) === had[1] - 1
    && /That was 1 coin/.test(await page.locator('body').innerText()) && Number(await L.text(page, '[data-wallet-n]')) === had[1] - 1, JSON.stringify([had, await n(), await balance(), await L.text(page, '[data-wallet-n]')]));

  // The next look costs a coin; then he ticks a task: the coin is back, and it is a useful opening.
  await again();
  await stay();
  await L.forward(page, 1100, 300);
  const look2 = [await n(), await balance()];
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.click('#td-fun-chess');
  await page.click('.sheet #td-done-fun');
  await page.waitForTimeout(500);
  const s = await L.state(page);
  check(tag + 'a tick makes it a useful opening: the coin is back', (await n()) === look2[0] - 1 && s.useful[MON] === 1 && (await balance()) === look2[1] + 10 + 1
    && /Your coin is back/.test(await page.locator('body').innerText()), JSON.stringify([look2, await n(), await balance(), s.useful]));
  await L.clearMoment(page);

  const last = await n();
  await L.jumpTo(page, L.at(MON, '19:30'));
  await page.evaluate(() => window.ltApp.go('#/today'));
  await stay();
  await L.forward(page, 1100, 200);
  check(tag + 'looking at the Goodnight picture is not an opening', (await L.route(page)) === 'goodnight' && (await n()) === last);
  await L.checkInvariants(page, tag + 'after all that');
  await ctx.context.close();
  return ctx.problems;
}

/** Any other device, here one the size of a phone and one the size of a laptop: nothing is counted and nothing costs a coin. */
async function elsewhere(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '10:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: "kit.must(rules.addCoins(state, { amount: 20, now })); rules.markDelivered(state); for (let i = 0; i < 10; i += 1) kit.must(rules.countOpen(state, { now }));" });
  for (let i = 1; i <= 3; i += 1) {
    await page.waitForTimeout(1200);
    await L.forward(page, 20000, 1300);
    await L.jumpTo(page, L.at(MON, `${10 + i}:00`));
  }
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.click('#td-fun-chess');
  await page.click('.sheet #td-done-fun');
  await page.waitForTimeout(500);
  const s = await L.state(page);
  check(tag + 'nothing is counted, and nothing costs a coin', s.opens[MON] === 10 && !Object.keys(s.useful).length && (await L.wallet(page)).balance === 30, JSON.stringify([s.opens, s.useful]));
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([flow(browser, L.PHONE, 'phone: '), flow(browser, L.TABLET, 'tablet: '),
    elsewhere(browser, L.PHONE, 'a phone: '), elsewhere(browser, { width: 1440, height: 900 }, 'a laptop: ')])).flat();
  await L.finish(browser, problems);
});
