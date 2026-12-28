// A game on Lichess that ticks its card (with a pretend Lichess), and the week in words.
// Run: node tests/e2e/chess-report.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const { chromium } = require('playwright');
const L = require('./lib.cjs');
const { check } = L;
const MON = '2027-01-11';
const BUILD = `
  for (const [i, day] of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'].entries()) {
    rules.tick(state, kit.at(day, '06:50'));
    for (const id of ['maths', 'english']) kit.must(rules.completeTask(state, { taskId: id, how: i > 1 || id === 'maths' ? 'solo' : 'reminded', now: kit.at(day, '16:00') }));
    rules.approveAll(state, { now: kit.at(day, '18:00') });
  }
  rules.tick(state, kit.at('${MON}', '06:50'));
  rules.markDelivered(state);
`;

(async () => {
  const browser = await chromium.launch();
  const { page, problems, context } = await L.open(browser, { time: L.at(MON, '15:00') });
  const lichess = { asked: [], activity: [], up: true };
  await context.route('https://lichess.org/**', (route) => {
    const u = new URL(route.request().url());
    lichess.asked.push(u.pathname);
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (!lichess.up) return route.abort();
    if (/\/activity$/.test(u.pathname)) return json(lichess.activity);
    return /sam_plays$/i.test(u.pathname) ? json({ id: 'sam_plays' }) : json({ error: 'Not found' }, 404);
  });
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: BUILD, hash: '#/today' });
  await page.waitForTimeout(400);
  check('nothing is asked of Lichess until a name is filled in', lichess.asked.length === 0);

  // the grown-up fills it in
  await page.click('.key-btn[data-key="grownups"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'pin');
  await L.typePin(page, '1234');
  await page.waitForFunction(() => window.ltApp.route.name === 'parent');
  check('Home says that last week is ready to read', /Last week in words is ready/.test(await L.text(page, '#home-report')));
  await L.shot(page, 'home-report');
  await page.click('#home-report-open');
  const words = await L.text(page, '#wk-report-text');
  check('the week in words', /Sam did 8 of \d+ tasks, 6 of them by himself \(75%\)/.test(words) && /With a reminder: English homework \(twice\)/.test(words), words);
  await L.shot(page, 'report');
  await L.checkLayout(page, 'report ');
  await page.click('.sheet__close');
  await page.waitForTimeout(400);
  await page.click('.parentnav__btn[data-tab="settings"]');
  await page.waitForSelector('#set-chess');
  await page.fill('#set-chess', 'https://lichess.org/@/x');
  await page.click('#set-chess-save');
  check('an address is not a name', /Type his name/.test(await L.text(page, '#set-chess-error')));
  await page.fill('#set-chess', 'nobody_here');
  await page.click('#set-chess-save');
  await page.waitForFunction(() => /Nobody on Lichess/.test(document.querySelector('#set-chess-error').textContent));
  check('a name that nobody has is refused', !(await L.state(page)).settings.chess);
  await page.fill('#set-chess', 'Sam_plays');
  await page.click('#set-chess-save');
  await page.waitForFunction(() => /No game yet today/.test(document.querySelector('#set-chess-say').textContent));
  check('a real name is saved', (await L.state(page)).settings.chess.names.join() === 'Sam_plays');
  await page.locator('#set-chess-card').scrollIntoViewIfNeeded();
  await L.shot(page, 'chess-setting');
  await L.checkLayout(page, 'settings ');

  // he plays, and opens the app
  await page.goto(L.url('#/today'));
  await L.ready(page);
  const before = await L.wallet(page);
  const at = Date.parse(MON + 'T00:00:00Z');
  lichess.activity = [{ interval: { start: at, end: at + 864e5 }, games: { rapid: { win: 0, loss: 1, draw: 0, rp: { before: 1000, after: 990 } } } }, { interval: { start: at - 5 * 864e5, end: at - 4 * 864e5 }, games: { rapid: { win: 3, loss: 0, draw: 0 } } }];
  await page.clock.runFor(6 * 60000);
  await page.waitForFunction(() => (window.ltApp.state.days['2027-01-11'].ticks.chess || []).length === 1, null, { timeout: 8000 });
  await page.clock.runFor(6000);
  const after = await L.wallet(page);
  check('the game is ticked and paid by itself, a lost one too', after.balance - before.balance === 10, after.balance - before.balance);
  check('games from before it was switched on are not paid', !(await L.state(page)).days['2027-01-06'].ticks.chess);
  await L.shot(page, 'chess-arrived');
  const n = lichess.asked.length;
  await page.clock.runFor(20 * 60000);
  check('once today is done it asks no more', lichess.asked.length === n);
  // Lichess is down the next day: nothing happens, and nothing is said to him
  await L.clearMoment(page);
  lichess.up = false;
  await L.jumpTo(page, L.at('2027-01-12', '15:00'));
  await page.clock.runFor(7 * 60000);
  check('when Lichess is down he notices nothing', !((await L.state(page)).days['2027-01-12'] || { ticks: {} }).ticks.chess && !/Lichess/.test(await L.words(page)));
  // six weeks: the bars
  await L.jumpTo(page, L.at('2027-02-15', '09:00'));
  await L.engine(page, `
    for (let w = 0; w < 5; w += 1) for (let i = 0; i < 4; i += 1) {
      const day = time.addDays('2027-01-12', w * 7 + i);
      state.days[day] = { ticks: { maths: [{ id: 'K9' + w + i, state: 'done', how: i < w ? 'solo' : 'reminded', coins: 10, at: day + 'T16:00:00.000Z', by: 'child', ledgerId: null, variant: null, job: null }] }, skips: {}, steps: {}, sunny: false, restDay: false };
    }
    return 1;`);
  await L.clearMoment(page);
  await L.unlock(page, '#/parent/week', '1234');
  await page.click('#wk-prev');
  await page.click('#wk-report');
  const bars = await page.locator('.pa-trend__n').allTextContents();
  check('the bars show the weeks before', bars.length === 6 && bars.slice(1).join() === '0%,25%,50%,75%,100%', bars.join());
  await L.shot(page, 'trend');
  await L.checkLayout(page, 'trend ');
  await L.finish(browser, problems.filter((p) => !/404|ERR_FAILED|AudioContext encountered/.test(p)));
})().catch((err) => { console.error(err); process.exit(1); });
