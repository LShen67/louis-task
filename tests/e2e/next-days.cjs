// Evenings, mornings and the days after: the still Goodnight screen from one hour before lights-out, the
// Last night strip that pays full coins the next day, the morning delivery, homework landing by itself at
// wake-up time, the Sun chest on the 5th sunny day, new Tower floors and eggs, a missed day and a long gap
// that say nothing and remove nothing, and a clock put backwards.
// Run: node tests/e2e/next-days.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';
const NEGATIVE = /miss|streak|broke|lost|forgot|where were you|come back|we have not seen|\b0 (sunny|days|stars|coins)|no coins for|too late|shame|sorry/i;

const snapshot = (page) => L.read(page, `
  const lv = levels.levelView(state, now);
  const w = rules.wallet(state);
  return { ledger: state.ledger.length, balance: w.balance, lifetime: w.lifetime, floor: lv.floor, eggs: lv.eggs, sunny: lv.sunnyDays,
    best: lv.bestRun, run: lv.currentRun, showRun: lv.showRun, stage: lv.stage, monsters: lv.monsters.length, medals: state.records.medals.length };
`);

L.run(async (browser) => {
  const problems = [];

  // =====================================================================================================
  // Part 0. "Open for 5 minutes" during Goodnight: tasks, timers, coins and the shop all work.
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '20:00') }));
    const page = ctx.page;
    await L.seed(page, { start: L.at(MON, '06:45'), build: `
      rules.addCoins(state, { amount: 200, now: new Date('${MON}T15:00:00') });
      kit.playDay(state, '${MON}', { approve: false, skip: ['brush-pm', 'violin', 'piano', 'chess'] });
    ` });
    check('Part 0 starts at Goodnight', (await L.route(page)) === 'goodnight');
    const openUp = async () => {
      await L.unlock(page, '#/parent');
      await page.click('#home-preview');
      await page.waitForFunction(() => window.ltApp.route.name === 'today');
      await L.clearMoment(page);
    };
    const balance = async () => (await L.wallet(page)).balance;
    const startCard = async (id) => {
      await L.showCard(page, id);
      await page.click('#td-card-' + id);
      await page.click('.sheet #td-start');
      await page.waitForFunction(() => window.ltApp.route.name === 'timer');
    };
    await openUp();
    const before = await balance();
    await L.openFold(page, await page.$eval('#td-fun-chess', (el) => { const d = el.closest('details'); return d ? d.id : 'none'; }));
    await page.click('#td-fun-chess');
    await page.click('.sheet #td-done-fun');
    await page.waitForTimeout(400);
    const ticked = await balance();
    check('open at night: a task without a timer pays at once', ticked > before, before + ' -> ' + ticked);
    await L.clearMoment(page);

    await startCard('brush-pm');
    await L.forward(page, 121000);
    await page.click('#tm-done-solo');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await page.waitForSelector('.fx-moment');
    const brushed = await balance();
    check('open at night: the brush timer runs to its end and pays', brushed > ticked, ticked + ' -> ' + brushed);
    await L.clearMoment(page);

    const bought = await L.read(page, "return shop.shopView(state, now, { preview: true }).shelves[0].items.find((x) => x.canBuy);");
    await page.evaluate(() => window.ltApp.go('#/shop'));
    await page.waitForFunction(() => window.ltApp.route.name === 'shop');
    await page.click('.sh-row[data-reward="' + bought.id + '"]');
    await page.click('#sh-yes');
    await page.waitForFunction((n) => window.ltApp.wallet().balance === n, brushed - bought.price);
    check('open at night: coins can be spent in the shop', true);
    await L.clearMoment(page);
    await L.closeSheets(page);

    // A timer that outlasts the 5 minutes may finish; nothing else stays open.
    await page.evaluate(() => window.ltApp.go('#/today'));
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await startCard('violin');
    await page.evaluate(() => window.ltApp.go('#/pet'));
    await page.waitForFunction(() => window.ltApp.route.name === 'pet');
    await L.forward(page, 5 * 60000, 800);
    check('after 5 minutes only the running timer is left on the screen', (await L.route(page)) === 'timer' && (await page.locator('[data-banner]').count()) === 0);
    await page.evaluate(() => window.ltApp.go('#/shop'));
    await page.waitForTimeout(100);
    check('everything else is closed', (await L.route(page)) === 'goodnight');
    await page.evaluate(() => window.ltApp.go('#/parent'));
    await page.waitForFunction(() => window.ltApp.route.name === 'pin');
    await page.evaluate(() => window.ltApp.go('#/today'));
    await page.waitForFunction(() => window.ltApp.route.name === 'timer');
    check('back from the PIN pad the running timer is still there', true);
    const held = await balance();
    await L.forward(page, 5 * 60000 + 2000, 800);
    await page.click('#tm-full');
    await page.click('#tm-done-solo');
    await page.waitForFunction(() => window.ltApp.route.name === 'goodnight');
    await page.waitForTimeout(300);
    check('the timer pays in full, then Goodnight is back and still', (await balance()) >= held + 15 && (await page.locator('.fx-moment').count()) === 0);

    // The eye break too.
    await openUp();
    await page.click('#td-focus');
    await page.click('.sheet #td-start');
    await page.waitForFunction(() => window.ltApp.route.name === 'timer');
    check('open at night: the Focus timer starts', (await L.state(page)).timer.type === 'focus');
    await L.forward(page, 20 * 60000 + 2000, 800);
    const eyes = await balance();
    await page.click('#tm-look');
    await L.forward(page, 22000, 800);
    check('and pays after the far-look, without fanfare once the app is closed', (await balance()) >= eyes + 10 && (await L.route(page)) === 'goodnight' && (await page.locator('.fx-moment').count()) === 0);
    await L.checkInvariants(page, 'after opening the app at night');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // =====================================================================================================
  // Part 1 (phone). Monday: everything done except the bedtime brush; homework is still waiting.
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '18:40') }));
    const page = ctx.page;
    await L.seed(page, { start: L.at(MON, '06:45'), build: `
      shop.setGoal(state, { rewardId: 'r-book' });
      kit.playDay(state, '${MON}', { approve: false, skip: ['brush-pm'] });
    ` });
    let w = await L.wallet(page);
    check('Monday evening: 70 coins, 40 on their way, the bedtime brush still to do', w.balance === 70 && w.pending === 40 && (await page.getAttribute('#td-card-brush-pm', 'data-status')) === 'todo');

    // ---- Goodnight starts one hour before lights-out, by itself. ----
    await page.click('#td-card-brush-pm');
    await page.waitForSelector('.sheet');
    await L.forward(page, 21 * 60000, 600);
    check('at 7 pm the child view becomes the Goodnight screen, and the open sheet closes', (await L.route(page)) === 'goodnight' && (await page.locator('.sheet').count()) === 0);
    const night = await L.words(page);
    check('Goodnight is one line: "See you tomorrow, Sam. Your evening cards will wait for you."', night === 'Goodnight See you tomorrow, Sam. Your evening cards will wait for you.' && (await page.locator('h1.sr-only').textContent()) === 'Goodnight', night);
    check('no coins, numbers or countdown on it; only the grown-ups key remains', !/\d/.test(night) && (await page.locator('[data-wallet]').count()) === 0 && (await page.locator('.bottombar').count()) === 0
      && (await page.locator('.key-btn[data-key="grownups"]').count()) === 1 && !(await page.locator('.key-btn__badge').isVisible().catch(() => false)));
    const still = await page.evaluate(() => Array.from(document.querySelectorAll('#app *')).every((el) => {
      const cs = getComputedStyle(el);
      return cs.animationName === 'none' || cs.animationDuration === '0s';
    }));
    check('nothing on it moves', still);
    await L.checkLayout(page, 'Goodnight');
    await L.shot(page, 'goodnight');
    for (const hash of ['#/today', '#/pet', '#/shop', '#/coins', '#/timer', '#/welcome']) {
      await page.evaluate((h) => window.ltApp.go(h), hash);
      await page.waitForTimeout(80);
      check('during Goodnight ' + hash + ' shows only the Goodnight screen', (await L.route(page)) === 'goodnight');
    }
    await page.reload();
    await L.ready(page);
    check('a reload during Goodnight still shows it', (await L.route(page)) === 'goodnight');

    // ---- A grown-up can open the app for 5 minutes, and approves the maths in passing. ----
    await L.unlock(page, '#/parent');
    const maths = (await L.read(page, 'return rules.waitingList(state);')).find((x) => x.taskId === 'maths');
    await page.click('#home-approve-' + maths.tickId);
    await page.waitForFunction(() => window.ltApp.wallet().pending === 20);
    await page.click('#home-preview');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    check('"Open for 5 minutes": Today shows during Goodnight, with the banner', (await page.locator('[data-banner="preview"]').count()) === 1 && (await page.locator('#td-card-brush-pm').count()) === 1);
    check('the banner says until when', /^Open until \d/.test(await L.text(page, '[data-banner="preview"] .banner__text')));
    await L.checkLayout(page, 'Today opened during Goodnight');
    await L.shot(page, 'goodnight-open');
    await page.reload();
    await L.ready(page);
    check('a reload keeps the app open for the rest of the 5 minutes', (await L.route(page)) === 'today');
    await L.forward(page, 4 * 60000, 600);
    check('after 4 minutes it is still open', (await L.route(page)) === 'today');
    await page.click('#td-card-brush-pm');
    await page.waitForSelector('.sheet');
    await L.forward(page, 70000, 600);
    check('after 5 minutes it closes by itself, with any open sheet', (await L.route(page)) === 'goodnight' && (await page.locator('.sheet').count()) === 0 && (await page.locator('[data-banner]').count()) === 0);
    await page.reload();
    await L.ready(page);
    check('and it stays closed', (await L.route(page)) === 'goodnight');
    await L.unlock(page, '#/parent');
    check('during Goodnight the button to open the app is at the top of the grown-ups page', (await page.locator('.pa-home .card').first().getAttribute('id')) === 'home-screens');
    await L.checkLayout(page, 'grown-ups Home during Goodnight');
    await L.shot(page, 'goodnight-parent');
    await page.click('#home-preview');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await page.click('#preview-finish');
    await page.waitForFunction(() => window.ltApp.route.name === 'goodnight');
    check('"Finish" brings the Goodnight screen back', true);

    // ---- The next morning, before wake-up time. ----
    await L.jumpTo(page, L.at(TUE, '06:20'));
    check('Goodnight lasts until 30 minutes before wake-up', (await L.route(page)) === 'goodnight');
    await L.jumpTo(page, L.at(TUE, '06:40'));
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await page.waitForSelector('.fx-moment[data-fx="delivery"]');
    let d = await L.text(page, '.fx-moment');
    check('the morning delivery arrives by itself with plain labels', /While you were away/.test(d) && /Maths homework: checked by a grown-up/.test(d) && /\+20/.test(d), d);
    await L.shot(page, 'delivery-morning');
    await L.clearMoment(page);
    check('the delivery is shown once', (await L.read(page, 'return rules.delivery(state).count;')) === 0);
    w = await L.wallet(page);
    check('before wake-up time the English homework is still waiting', w.balance === 90 && w.pending === 20);

    // ---- The Last night strip: the evening card is claimed today, for full coins, for yesterday. ----
    const strip = await L.text(page, '.td-ln');
    check('the Last night strip asks "Brushed teeth at bedtime?" with three answers', /Last night/.test(strip) && /Brushed teeth at bedtime\?/.test(strip) && /Yes, by myself/.test(strip) && /Yes, someone reminded me/.test(strip) && /Not last night/.test(strip));
    await L.checkLayout(page, 'Today with the Last night strip');
    await L.shot(page, 'last-night', true);
    await page.click('#td-ln-brush-pm-reminded');
    await page.waitForSelector('.fx-moment');
    const m = await L.text(page, '.fx-moment');
    let s = await L.state(page);
    const brush = s.ledger.find((e) => e.taskId === 'brush-pm');
    const allDone = s.ledger.find((e) => e.key === 'allDone:' + MON);
    check('the answer pays the full 10 coins and counts for yesterday', !!brush && brush.amount === 10 && brush.day === MON && s.days[MON].ticks['brush-pm'][0].how === 'reminded');
    check('yesterday\'s All done bonus, completed this morning, is paid this morning', !!allDone && allDone.amount === 10 && /All done!/.test(m), m);
    await L.clearMoment(page);
    check('the question goes once it is answered, and "Oops, undo" is offered in its place', (await page.locator('[data-last-night]').count()) === 0
      && /Brush teeth \(bedtime\): Yes, someone reminded me/.test(await L.text(page, '.td-ln')) && (await page.locator('#td-ln-undo-brush-pm').count()) === 1);
    check('today starts fresh: no star yet, and Monday keeps its sun', (await page.getAttribute('.td-stars', 'data-filled')) === '0' && (await page.getAttribute('.td-day[data-day="' + MON + '"]', 'data-sunny')) === 'true');

    // ---- Homework lands by itself at wake-up time. ----
    await L.forward(page, 21 * 60000, 800);
    await page.waitForSelector('.fx-moment[data-fx="delivery"]');
    d = await L.text(page, '.fx-moment');
    w = await L.wallet(page);
    check('at wake-up time the English coins land by themselves', w.pending === 0 && w.balance === 130 && /English homework: your coins have landed/.test(d), JSON.stringify(w) + ' ' + d);
    await L.clearMoment(page);
    check('the strip goes when the 10 minutes for "Oops, undo" are over', (await page.locator('.td-ln').count()) === 0);
    s = await L.state(page);
    check('the automatic approval is in the ledger once', s.ledger.filter((e) => e.sub === 'auto').length === 1 && s.ledger.filter((e) => e.taskId === 'english').length === 1);
    await L.checkInvariants(page, 'Tuesday morning');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // =====================================================================================================
  // Part 2 (tablet). Evening cards of every kind; the strip closes at tonight's Goodnight; auto-approval off.
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at(TUE, '07:30') }));
    const page = ctx.page;
    await L.seed(page, {
      start: L.at(MON, '06:45'), settle: false,
      tasksOn: ['brush-am', 'maths', 'english', 'piano', 'violin', 'focus', 'chess', 'play', 'brush-pm', 'read', 'bed'],
      build: `
        kit.must(rules.saveSettings(state, { patch: { autoApprove: false }, now }));
        kit.playDay(state, '${MON}', { approve: false, skip: ['brush-pm', 'read'] });
      `,
    });
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    check('with automatic approval switched off, homework waits for a grown-up', (await L.wallet(page)).pending === 40 && (await page.locator('.fx-moment').count()) === 0);
    const cards = await page.$$eval('[data-last-night]', (els) => els.map((e) => e.dataset.lastNight));
    check('the strip holds each evening card not answered yesterday, and the bedtime card', cards.join(',') === 'brush-pm,read,bed', cards.join(','));
    await L.checkLayout(page, 'the Last night strip with three cards');
    await L.shot(page, 'last-night-three', true);
    const before = (await L.wallet(page)).balance;
    await page.click('#td-ln-read-yes');
    await page.waitForFunction(() => !document.querySelector('[data-last-night="read"]'));
    await L.clearMoment(page);
    await page.click('#td-ln-bed-yes');
    await page.waitForFunction(() => !document.querySelector('[data-last-night="bed"]'));
    await L.clearMoment(page);
    check('a fun card and the bedtime card each pay their full 10 coins', (await L.wallet(page)).balance === before + 20);
    const tile = await L.text(page, '#td-fun-bed');
    check('tonight\'s bedtime card says its coins come tomorrow', /In bed by 8:00/.test(tile) && /Tomorrow/.test(tile) && !/Done/.test(tile), tile);
    await L.shot(page, 'bed-tile', true);
    await page.click('#td-fun-bed');
    check('and cannot be collected today', /You can collect this one tomorrow/.test(await L.words(page)) && (await page.locator('#td-done-fun').count()) === 0);
    await L.closeSheets(page);
    const ledgerBefore = (await L.state(page)).ledger.length;
    await page.click('#td-ln-brush-pm-no');
    await page.waitForFunction(() => !document.querySelector('[data-last-night]'));
    let s = await L.state(page);
    check('"Not last night" costs nothing and leaves no mark against him', s.ledger.length === ledgerBefore && s.days[MON].skips['brush-pm'].reason === 'not-last-night' && !NEGATIVE.test(await L.words(page)));

    // Tonight's Goodnight closes yesterday for good.
    await L.engine(page, `kit.must(rules.unskipTask(state, { taskId: 'brush-pm', day: '${MON}', now })); return 1;`);
    check('an unanswered card is back in the strip', (await page.locator('[data-last-night="brush-pm"]').count()) === 1);
    await L.jumpTo(page, L.at(TUE, '19:05'));
    check('at tonight\'s Goodnight the strip closes', (await L.read(page, 'return rules.lastNight(state, now).open;')) === false
      && (await L.engine(page, `return rules.completeTask(state, { taskId: 'brush-pm', day: '${MON}', how: 'solo', now });`)).error === 'too-late');
    check('the bedtime card cannot be ticked at night', (await L.engine(page, "return rules.completeTask(state, { taskId: 'bed', how: 'solo', now });")).error === 'next-day-only');
    s = await L.state(page);
    check('nothing was taken away for the card left unanswered', s.ledger.every((e) => e.amount >= 0));
    await L.checkInvariants(page, 'Tuesday night');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // =====================================================================================================
  // Part 3 (phone). More days: the Sun chest, floors and eggs, a missed day, a long gap, the clock.
  // =====================================================================================================
  {
    const FRI = '2027-01-08';
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(FRI, '16:00') }));
    const page = ctx.page;
    await L.seed(page, { start: L.at(MON, '06:45'), hash: '#/today', build: `
      shop.setGoal(state, { rewardId: 'r-book' });
      for (const d of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']) kit.playDay(state, d);
      rules.markDelivered(state);
      kit.must(rules.tick(state, kit.at('${FRI}', '06:50')));
      kit.doTask(state, 'brush-am', '${FRI}', '07:10');
      kit.doTask(state, 'piano', '${FRI}', '15:30', 'reminded');
    ` });
    let snap = await snapshot(page);
    check('four sunny days: 4 suns, and two eggs waiting', snap.sunny === 4 && snap.floor === 2 && snap.eggs === 2 && snap.run === 4, JSON.stringify(snap));
    check('the first egg came on day one (50 coins earned)', (await L.read(page, "return state.ledger.filter((e) => e.day === '2027-01-04' && (e.type === 'earn' || e.type === 'bonus')).reduce((n, e) => n + e.amount, 0);")) >= 50);

    // The third star on Friday is the 5th sunny day: the Sun chest pays 30, once.
    await page.click('#td-card-maths');
    await page.click('#td-done-solo');
    await page.waitForSelector('.fx-moment[data-fx="big"]');
    const chest = await page.evaluate(() => ({
      title: document.querySelector('[data-fx-title]').textContent, rows: Array.from(document.querySelectorAll('[data-fx-row]')).map((r) => r.dataset.fxRow),
      total: Number(document.querySelector('[data-fx-total]').dataset.fxTotal), text: document.querySelector('.fx-moment').textContent,
    }));
    check('the 5th sunny day opens the Sun chest: +30', chest.title === 'Sun chest!' && chest.rows.includes('sunChest') && chest.total === 30 && /5 sunny days/.test(chest.text), JSON.stringify(chest));
    await L.checkLayout(page, 'the Sun chest moment');
    await L.shot(page, 'sun-chest');
    await L.clearMoment(page);
    let s = await L.state(page);
    check('the Sun chest is in the ledger once, keyed by the count', s.ledger.filter((e) => e.key === 'sunChest:5').length === 1 && s.ledger.filter((e) => e.sub === 'sunChest').length === 1);
    snap = await snapshot(page);
    check('nothing resets: 5 sunny days, a run of 5, best run 5', snap.sunny === 5 && snap.run === 5 && snap.best === 5);
    await page.click('#td-undo-maths');
    await page.waitForFunction(() => document.querySelector('#td-card-maths').dataset.status === 'todo');
    s = await L.state(page);
    check('"Oops, undo" takes the chest back with the tap that caused it, and the sun with it', (await snapshot(page)).sunny === 4 && s.days[FRI].sunny === false && (await L.wallet(page)).balance === snap.balance - 30);
    await L.forward(page, 4000);
    await page.click('#td-card-maths');
    await page.click('#td-done-solo');
    await page.waitForSelector('.fx-moment');
    await L.clearMoment(page);
    s = await L.state(page);
    check('ticking again pays the chest again, still only once', s.ledger.filter((e) => e.key === 'sunChest:5' && e.type === 'bonus').length - s.ledger.filter((e) => e.type === 'undo' && e.key === 'sunChest:5').length === 1, String(s.ledger.filter((e) => e.key === 'sunChest:5').length));

    // A new floor and its egg arrive with the coins that cross the line (floor 3 at 1,500 coins earned).
    const toGo = await L.read(page, 'return levels.levelView(state, now).nextFloor.toGo;');
    const gifts = Math.ceil(toGo / 30);
    const floorEvents = await L.engine(page, `let ev = []; for (let i = 0; i < ${gifts}; i += 1) ev = ev.concat(rules.grownupBonus(state, { amount: 30, reason: 'kept-going', now }).events); rules.markDelivered(state); return ev.filter((e) => e.type === 'floor' || e.type === 'egg');`);
    snap = await snapshot(page);
    check('crossing 1,500 coins earned: one more egg', snap.floor === 3 && snap.eggs === 3 && floorEvents.some((e) => e.type === 'floor' && e.floor === 3) && floorEvents.some((e) => e.type === 'egg'), JSON.stringify(floorEvents));

    // ---- A missed day: Saturday is not opened at all. ----
    await page.evaluate(() => window.ltApp.go('#/shop'));
    await page.waitForFunction(() => window.ltApp.route.name === 'shop');
    const before = await snapshot(page);
    const pendingBefore = (await L.wallet(page)).pending;
    await L.jumpTo(page, L.at('2027-01-10', '10:00'));
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    check('a new day opens on Today, whichever screen was left open', page.url().endsWith('#/today'));
    await page.waitForSelector('.fx-moment[data-fx="delivery"]');
    const landed = await L.text(page, '.fx-moment');
    check('the only thing that arrives is his homework coins landing', /Maths homework: your coins have landed/.test(landed) && !NEGATIVE.test(landed), landed);
    await L.clearMoment(page);
    let after = await snapshot(page);
    check('a missed day removes nothing', after.ledger === before.ledger + 1 && after.balance === before.balance + pendingBefore && after.lifetime === before.lifetime + pendingBefore && after.floor === before.floor
      && after.eggs === before.eggs && after.sunny === before.sunny && after.best === before.best && after.monsters === before.monsters, JSON.stringify(before) + ' ' + JSON.stringify(after));
    let words = await L.words(page);
    check('a missed day produces no message', !NEGATIVE.test(words), words);
    check('the run skips one day a week silently', after.run === 5 && after.showRun === true);
    check('the week strip shows the missed day as a plain circle', (await page.getAttribute('.td-day[data-day="2027-01-09"]', 'data-sunny')) === 'false' && /5 sunny days this week/.test(words));
    s = await L.state(page);
    check('no entry of any kind was written for the missed day', !s.ledger.some((e) => e.day === '2027-01-09') && s.ledger.every((e) => e.amount >= 0 || e.type === 'undo' || e.type === 'spend'));
    await L.unlock(page, '#/parent/week');
    words = await L.words(page);
    const sat = await page.$$eval('#wk-grid [data-status]', (els) => els.filter((e, i) => i % 7 === 5).map((e) => e.dataset.status));
    check('the week grid shows the missed day as blanks: no crosses, no red, no zero', sat.every((x) => x === 'blank' || x === 'off') && !NEGATIVE.test(words) && !/[✗✘❌×]/.test(words), sat.join(' '));
    await L.checkLayout(page, 'Week after a missed day');
    await L.shot(page, 'week-missed-day', true);

    await page.click('.key-btn[data-key="done"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');

    // ---- A long gap: three weeks away. ----
    const gapBefore = await snapshot(page);
    await L.jumpTo(page, L.at('2027-02-01', '16:10'));
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await page.waitForTimeout(700);
    words = await L.words(page);
    after = await snapshot(page);
    check('after a long gap the app opens on Today as usual, with no "we missed you"', (await page.locator('.fx-moment').count()) === 0 && !NEGATIVE.test(words), words);
    check('a long gap removes nothing: coins, floor, eggs, suns, best run and monsters all stay', after.ledger === gapBefore.ledger && after.balance === gapBefore.balance && after.floor === gapBefore.floor && after.eggs === gapBefore.eggs
      && after.sunny === gapBefore.sunny && after.best === gapBefore.best && after.stage === gapBefore.stage && after.monsters === gapBefore.monsters);
    check('the run that ended is simply not shown: no zero anywhere', after.showRun === false);
    await page.click('.bottombar__btn[data-tab="pet"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'pet');
    words = await L.words(page);
    check('his pet and his eggs are still there', /Rooky/.test(words) && /3 eggs are ready/.test(words) && !NEGATIVE.test(words), words.slice(0, 300));
    await page.click('.bottombar__btn[data-tab="today"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');

    // ---- The clock put back: the app day never goes backwards on its own. ----
    await page.click('#td-fun-chess');
    await page.click('#td-done-fun');
    await L.clearMoment(page);
    const balance = (await L.wallet(page)).balance;
    await L.jumpTo(page, L.at('2027-01-20', '16:00'));
    await page.waitForSelector('[data-banner="clock"]');
    check('clock moved backwards: "The clock looks odd. Ask a grown-up."', /The clock looks odd\. Ask a grown-up\./.test(await L.text(page, '[data-banner="clock"]')));
    check('the app stays on the latest day seen, so a past day cannot be reopened', (await L.read(page, 'return rules.today(state, now);')) === '2027-02-01'
      && (await L.engine(page, "return rules.completeTask(state, { taskId: 'chess', now });")).error === 'already-done' && (await L.wallet(page)).balance === balance);
    await L.shot(page, 'clock-odd');
    await L.unlock(page, '#/parent/settings');
    check('the grown-up area flags the clock', /clock/i.test(await L.text(page, '#set-clock')));
    await page.click('#set-device-date');
    await page.locator('.sheet').getByRole('button', { name: 'Yes, use it' }).click();
    await page.waitForFunction(() => window.ltApp.state.meta.clockOdd === false);
    check('"Use the device date" accepts it, behind the PIN', (await L.read(page, 'return rules.today(state, now);')) === '2027-01-20');
    await L.checkInvariants(page, 'after the gap and the clock');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  await L.finish(browser, problems);
});
