// Things that only show later: "Not yet" after bedtime, a year of history, and setting up on an iPad.
// Run: node tests/e2e/long-use.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';

async function notYet(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '17:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: `kit.doTask(state, 'maths', '${MON}', '16:00'); kit.doTask(state, 'english', '${MON}', '16:15');` });
  const tick = (id) => L.read(page, `return rules.waitingList(state).find((x) => x.taskId === '${id}').tickId;`);
  await L.unlock(page, '#/parent');
  await page.click('#home-notyet-' + await tick('maths'));
  check(tag + 'in the afternoon "Not yet" says he can tick it again', /he can tick it again when it is finished/.test(await L.text(page, '#notyet-words')));
  await page.click('#notyet-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));

  await L.jumpTo(page, L.at(MON, '20:30'));
  await L.unlock(page, '#/parent');
  await page.click('#home-notyet-' + await tick('english'));
  const late = await L.text(page, '#notyet-words');
  check(tag + 'after bedtime it says that he cannot, and where a grown-up adds it', /too late now for him/.test(late) && /Week, under "Fix a day", within 7 days/.test(late) && !/he can tick it again/.test(late), late);
  await L.checkLayout(page, tag + 'the "Not yet" sheet after bedtime');
  await L.shot(page, tag + 'not-yet-late');
  await page.waitForTimeout(450);
  await page.click('#notyet-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));

  // And what it promises works: the next day, in Week.
  await L.jumpTo(page, L.at(TUE, '18:00'));
  await L.unlock(page, '#/parent/week');
  const before = (await L.wallet(page)).balance;
  await page.selectOption('#wk-fix-day', MON);
  await page.click('#wk-add-solo-english');
  await page.waitForTimeout(200);
  check(tag + 'the tick added in Week pays the full 20 coins', (await L.wallet(page)).balance === before + 20);
  await page.click('#wk-undo-english');
  const undo = await L.text(page, '.sheet');
  check(tag + 'undoing an older entry does not offer "have another go"', !/have another go/i.test(undo) && /He cannot tick that day again himself/.test(undo));
  await L.checkInvariants(page, tag + '"Not yet"');
  await context.close();
  return problems;
}

async function yearOfUse(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: new Date('2027-12-01T16:00:00Z') }));
  const was = await L.seed(page, {
    start: L.at(MON, '06:45'),
    build: `
      let day = '${MON}';
      let i = 0;
      while (day < '2027-12-01') {
        kit.must(rules.tick(state, kit.at(day, '06:50')));
        for (const id of ['brush-am', 'maths', 'english', 'puzzles', 'chess']) {
          if (i % 9 === 4 || !defaults.isScheduled(state, defaults.findTask(state, id), day)) continue;
          kit.doTask(state, id, day, '16:00');
        }
        kit.must(rules.approveAll(state, { now: kit.at(day, '17:00') }));
        rules.markDelivered(state);
        i += 1;
        day = time.addDays(day, 1);
      }
      return { days: i, archive: state.archive, size: JSON.stringify(state).length };`,
  });
  check('eleven months of days: the older ones are folded and the saved data stays small', was.days === 331 && !!was.archive && was.size < 700000, JSON.stringify(was));
  const total = await L.wallet(page);
  await page.evaluate(() => window.ltApp.go('#/coins'));
  await page.waitForFunction(() => window.ltApp.route.name === 'coins');
  check('My coins does not mention older days before the end of the list', (await page.locator('#co-earlier').count()) === 0);
  await page.evaluate(() => { window.ltApp.mem.coins.limit = 100000; window.ltApp.rerender(); });
  const line = await L.text(page, '#co-earlier');
  check('at the end of the list My coins says what came before', /^Before \d+ \w{3} 2027: [\d,]+ coins earned$/.test(line), line);
  check('the wallet and the Tower count every coin ever earned', total.lifetime > was.archive.lifetime && total.balance === total.lifetime);
  await page.evaluate(() => window.ltApp.go('#/week'));
  await page.waitForFunction(() => window.ltApp.route.name === 'week');
  let back = 0;
  while (back < 60 && await page.locator('#wk-prev').isEnabled()) {
    await page.click('#wk-prev');
    back += 1;
  }
  check('My Week goes back about six months and stops', back >= 25 && back <= 30, String(back));
  await L.checkLayout(page, 'the oldest week');
  await page.evaluate(() => window.ltApp.go('#/tower'));
  await page.waitForFunction(() => window.ltApp.route.name === 'tower');
  await L.checkInvariants(page, 'after a year');
  await context.close();
  return problems;
}

async function ipad(browser) {
  const context = await browser.newContext({
    viewport: { width: 820, height: 1180 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'Europe/London', hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  await L.goto(page, '');
  const first = await page.locator('#su-ios-first').boundingBox();
  const form = await page.locator('#su-child').boundingBox();
  const text = await L.text(page, '#su-ios-first');
  check('on an iPad in Safari, setup says "add it to the Home Screen first", above the form', !!first && first.y < form.y && /does not move across/.test(text) && /Add to Home Screen/.test(text), text);
  await L.checkLayout(page, 'iPad setup step 1');
  await L.shot(page, 'ipad-setup-1');
  await page.close();
  const app = await context.newPage();
  await app.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); });
  await L.goto(app, '');
  check('opened from the Home Screen, setup starts straight away', (await app.locator('#su-ios-first').count()) === 0 && (await app.locator('#su-child').count()) === 1);
  await context.close();

  const other = await L.open(browser, Object.assign({}, L.PHONE));
  await L.goto(other.page, '');
  check('other devices do not see the iPad words', (await other.page.locator('#su-ios-first').count()) === 0);
  await other.context.close();
  return other.problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([
    notYet(browser, L.PHONE, 'phone: '), notYet(browser, L.TABLET, 'tablet: '), yearOfUse(browser), ipad(browser),
  ])).flat();
  await L.finish(browser, problems);
});
