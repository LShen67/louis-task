// Fast fingers. The second tap of a double tap must never answer, spend, stop or choose something he has not seen, and
// a big moment stays until he has read it. Several screen sizes, by mouse and by touch, with and without movement.
// Run: node tests/e2e/taps.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';
const WED = '2027-01-06';

async function device(browser, o) {
  const context = await browser.newContext({
    viewport: { width: o.w, height: o.h }, serviceWorkers: 'block', reducedMotion: o.still ? 'reduce' : 'no-preference',
    timezoneId: 'Europe/London', locale: 'en-GB', hasTouch: !!o.touch,
  });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (err) => problems.push('page error: ' + err.message));
  await page.clock.install({ time: o.time });
  return { context, page, problems };
}

/** The app takes two taps further apart than this for two separate ones (TAP_SETTLE_MS in js/ui.js). */
const APART_MS = 400;
class TooSlow extends Error {}

/** Two taps on the same spot, `gap` milliseconds apart. A busy computer can stretch the gap: then the try does not count. */
async function twice(page, selector, o) {
  await page.locator(selector).scrollIntoViewIfNeeded();
  await page.waitForTimeout(o.settle === undefined ? 500 : o.settle);
  const box = await page.locator(selector).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const tap = () => (o.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await page.evaluate(() => {
    window.tapTimes = [];
    const note = (ev) => window.tapTimes.push(ev.timeStamp);
    window.addEventListener('pointerdown', note, { capture: true });
    window.stopNoting = () => window.removeEventListener('pointerdown', note, { capture: true });
  });
  await tap();
  await page.waitForTimeout(o.gap);
  await tap();
  const times = await page.evaluate(() => { window.stopNoting(); return window.tapTimes; });
  if (times.length !== 2) throw new Error('two taps were made, the page saw ' + times.length);
  if (times[1] - times[0] >= APART_MS - 20) throw new TooSlow('the taps were ' + Math.round(times[1] - times[0]) + ' ms apart');
}

const EVENING = ['brush-am', 'maths', 'english', 'piano', 'violin', 'focus', 'chess', 'play', 'brush-pm', 'read', 'help', 'bed'];
const yesterday = (page) => L.read(page, `const d = state.days['${MON}']; return { ticks: Object.keys(d.ticks), skips: Object.keys(d.skips) };`);

async function lastNight(browser, o) {
  const tag = `${o.w}x${o.h}${o.touch ? ' touch' : ''}${o.still ? ' still' : ''} ${o.gap} ms: `;
  const { context, page, problems } = await device(browser, { ...o, time: L.at(TUE, '07:30') });
  await L.seed(page, {
    start: L.at(MON, '06:45'), settle: false, tasksOn: EVENING,
    build: `kit.playDay(state, '${MON}', { skip: ['brush-pm', 'read', 'help'] }); rules.markDelivered(state);`,
  });
  await page.waitForSelector('[data-last-night]');
  await L.clearMoment(page);
  const order = await page.$$eval('[data-last-night]', (els) => els.map((e) => e.dataset.lastNight));
  await twice(page, '#td-ln-' + order[0] + '-no', o);
  await page.waitForTimeout(600);
  let y = await yesterday(page);
  check(tag + '"Not last night" twice answers one question only', y.skips.join() === order[0] && (await page.locator('[data-last-night]').count()) === order.length - 1, JSON.stringify(y));

  // "Oops, undo" brings the question back.
  await page.click('#td-ln-undo-' + order[0]);
  await page.waitForSelector('[data-last-night="' + order[0] + '"]');
  y = await yesterday(page);
  check(tag + '"Oops, undo" brings the question back', y.skips.length === 0);

  // "Yes" on a fun card pays once, for that card only, and can be undone too.
  const before = (await L.wallet(page)).balance;
  await twice(page, '#td-ln-read-yes', o);
  await page.waitForTimeout(600);
  await L.clearMoment(page);
  y = await yesterday(page);
  check(tag + '"Yes" twice pays for one card only', (await L.wallet(page)).balance === before + 10 && y.ticks.includes('read') && !y.ticks.includes('bed') && !y.ticks.includes('brush-pm'), JSON.stringify(y));
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  await page.click('#td-ln-undo-read');
  await page.waitForSelector('[data-last-night="read"]');
  check(tag + 'after a reload "Oops, undo" still takes the coins back', (await L.wallet(page)).balance === before);
  await context.close();
  return problems;
}

async function delivery(browser, o) {
  const tag = `${o.w}x${o.h}${o.touch ? ' touch' : ''}${o.still ? ' still' : ''} ${o.gap} ms: `;
  const { context, page, problems } = await device(browser, { ...o, time: L.at(WED, '07:30') });
  await L.seed(page, {
    start: L.at(MON, '06:45'), settle: false,
    build: `kit.playDay(state, '${MON}', {}); rules.markDelivered(state); kit.playDay(state, '${TUE}', { skip: ['brush-pm'], approve: false });`,
  });
  await page.waitForSelector('#fx-ok');
  await twice(page, '#fx-ok', o);
  await page.waitForTimeout(600);
  const d = await L.read(page, `const d = state.days['${TUE}']; return { tick: !!d.ticks['brush-pm'], skip: !!d.skips['brush-pm'] };`);
  check(tag + 'OK twice on the morning delivery answers nothing underneath', !d.tick && !d.skip && (await page.locator('.fx-moment').count()) === 0, JSON.stringify(d));
  await context.close();
  return problems;
}

async function bigMoment(browser, o) {
  const tag = `${o.w}x${o.h}${o.still ? ' still' : ''}: `;
  const { context, page, problems } = await device(browser, { ...o, time: L.at(MON, '16:30') });
  await L.seed(page, { start: L.at(MON, '06:45'), tasksOn: ['brush-am', 'maths', 'outside'], build: `kit.doTask(state, 'brush-am', '${MON}', '07:10'); kit.doTask(state, 'maths', '${MON}', '16:00');` });
  await page.click('#td-card-outside');
  await twice(page, '#td-done-solo', { gap: o.gap, touch: o.touch });
  await page.waitForTimeout(500);
  const big = page.locator('.fx-moment--big');
  check(tag + 'a double tap on the answer does not close the big moment unseen', (await big.count()) === 1);
  check(tag + 'it says how many coins, for a screen reader too', /Sunny day!.* 25 coins\./.test((await big.getAttribute('aria-label')) || ''), await big.getAttribute('aria-label'));
  await page.clock.fastForward(60000);
  await page.waitForTimeout(200);
  check(tag + 'it is still there a minute later', (await big.count()) === 1);
  if (o.h < 500) {
    await page.mouse.move(o.w / 2, o.h / 2);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(200);
    const seen = await page.evaluate(() => {
      const r = document.querySelector('.fx-big__total').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });
    check(tag + 'on a low screen it scrolls to the coins without closing', (await big.count()) === 1 && seen);
  }
  if (o.escape) await page.keyboard.press('Escape');
  else await page.mouse.click(20, 200);
  await page.waitForTimeout(500);
  check(tag + (o.escape ? 'Escape' : 'one tap') + ' closes it, and the app can be used', (await big.count()) === 0 && (await page.locator('.tap-shield').count()) === 0);
  await page.click('.bottombar a[href="#/pet"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'pet');
  await context.close();
  return problems;
}

async function sheets(browser, o) {
  const tag = `${o.w}x${o.h}${o.still ? ' still' : ''} ${o.gap} ms: `;
  const { context, page, problems } = await device(browser, { ...o, time: L.at(MON, '16:30') });
  await L.seed(page, {
    start: L.at(MON, '06:45'), hash: '#/pet',
    build: 'for (let i = 0; i < 3; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: "started", now })); rules.markDelivered(state);',
  });
  const companion = await L.read(page, 'return state.monsters.companionId;');
  await page.locator('.tw-egg button, button:has-text("This one")').first().click();
  await twice(page, '#tw-hatch', o);
  await page.waitForTimeout(600);
  const m = await L.read(page, 'return { companion: state.monsters.companionId, owned: state.monsters.owned.length };');
  check(tag + '"Hatch it" twice hatches one egg and does not change his companion', m.owned === 2 && m.companion === companion, JSON.stringify(m));
  await L.closeSheets(page);
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await page.click('#td-card-piano');
  await twice(page, '.sheet #td-start', o);
  await page.waitForTimeout(600);
  check(tag + '"Start the timer" twice starts it and does not press Stop', (await L.read(page, 'return !!state.timer;')) && (await L.route(page)) === 'timer' && (await page.locator('.sheet').count()) === 0);

  // Honest quick use is not held up: a PIN typed as soon as the pad shows.
  await L.unlock(page, '#/parent');
  check(tag + 'a PIN typed quickly opens the grown-up area', await page.evaluate(() => window.ltApp.parent.unlocked));
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const phone = { w: 390, h: 844 };
  const jobs = [
    () => lastNight(browser, { ...phone, gap: 150 }),
    () => lastNight(browser, { ...phone, gap: 300, still: true }),
    () => lastNight(browser, { w: 412, h: 915, gap: 120, touch: true }),
    () => lastNight(browser, { w: 1024, h: 768, gap: 200, touch: true }),
    () => delivery(browser, { ...phone, gap: 300, touch: true }),
    () => delivery(browser, { w: 412, h: 915, gap: 300 }),
    () => delivery(browser, { w: 360, h: 740, gap: 300, touch: true }),
    () => delivery(browser, { w: 375, h: 667, gap: 200, still: true, touch: true }),
    () => delivery(browser, { w: 412, h: 915, gap: 200, still: true }),
    () => bigMoment(browser, { ...phone, gap: 200 }),
    () => bigMoment(browser, { w: 844, h: 390, gap: 200, still: true, escape: true }),
    () => sheets(browser, { ...phone, gap: 200 }),
    () => sheets(browser, { w: 360, h: 640, gap: 300, still: true }),
  ];
  const problems = [];
  const next = async () => {
    while (jobs.length) {
      const job = jobs.shift();
      for (let go = 1; ; go += 1) {
        try {
          problems.push(...await job());
          break;
        } catch (err) {
          if (!(err instanceof TooSlow) || go >= 6) throw err;
          console.log('again: ' + err.message);
        }
      }
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  await L.finish(browser, problems);
});
