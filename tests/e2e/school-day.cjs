// A full school day, tapped through as he would: morning brush with its timer, homework on its way,
// the third star and the sunny day, Captain, a mini music session, a focus session, the Fun shelf,
// "Not today", "Oops, undo", and the bedtime brush that brings All done and the hammock.
// Run: node tests/e2e/school-day.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';

/** What the coin moment on screen says, then close it. */
async function moment(page) {
  await page.waitForSelector('.fx-moment', { timeout: 5000 });
  const m = await page.evaluate(() => {
    const el = document.querySelector('.fx-moment');
    const total = el.querySelector('[data-fx-total]');
    const title = el.querySelector('[data-fx-title]');
    return {
      kind: el.dataset.fx,
      total: total ? Number(total.dataset.fxTotal) : 0,
      title: title ? title.textContent.trim() : '',
      rows: Array.from(el.querySelectorAll('[data-fx-row]')).map((r) => r.dataset.fxRow),
      honest: ((el.querySelector('[data-fx-honest]') || {}).textContent || '').trim(),
      text: el.textContent.replace(/\s+/g, ' ').trim(),
    };
  });
  await L.clearMoment(page);
  return m;
}

async function walletShown(page) {
  return Number(((await L.text(page, '[data-wallet-n]')) || '').replace(/[^\d]/g, ''));
}

async function openCard(page, taskId) {
  await L.showCard(page, taskId);
  await page.click('#td-card-' + taskId);
  await page.waitForSelector('.sheet[data-sheet-task="' + taskId + '"]');
}

async function runTimerFor(page, taskId, ms) {
  await openCard(page, taskId);
  await page.click('#td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  await L.forward(page, ms);
}

async function fullDay(page, tag) {
  // ---- Morning ----
  let view = await L.words(page);
  check(tag + 'Today opens on the morning with one card and a greeting', /Morning, Sam\. Ready for 1 thing\?/.test(view) && (await page.getAttribute('.td-list', 'data-tab')) === 'morning');
  check(tag + 'three empty star slots, the week strip and the goal bar are there', (await page.locator('.td-slot').count()) === 3 && (await page.locator('.td-day').count()) === 7 && (await page.locator('#td-goal').count()) === 1);
  await L.checkLayout(page, tag + 'Today in the morning');
  await L.shot(page, tag + 'today-morning', true);

  await openCard(page, 'brush-am');
  const sheet = await L.text(page, '.sheet');
  check(tag + 'the task sheet shows "Done means", "Why" and a Start button', /Done means/.test(sheet) && /Spit, don't rinse/.test(sheet) && /Why/.test(sheet) && /Start the 2-minute timer/.test(sheet));
  check(tag + 'a timer task cannot be ticked before its timer', (await page.locator('#td-done-solo').count()) === 0);
  await L.checkLayout(page, tag + 'task sheet');
  await page.click('#td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  check(tag + 'the brush timer starts at 2:00', (await L.text(page, '#tm-time')) === '2:00');
  await L.forward(page, 121000);
  check(tag + 'at the end it says "Spit, don\'t rinse." and asks how it went', /Spit, don't rinse\./.test(await L.words(page)) && (await page.locator('#tm-done-solo').count()) === 1);
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  let m = await moment(page);
  check(tag + 'brushing pays 10 coins at once, with a line about what he did', m.total === 10 && /brush/i.test(m.text), m.text);
  check(tag + 'the wallet counts up to 10', (await walletShown(page)) === 10 && (await L.wallet(page)).balance === 10);
  check(tag + 'the card carries a gold star and "Oops, undo"', (await page.getAttribute('#td-card-brush-am', 'data-status')) === 'solo' && (await page.locator('#td-undo-brush-am').count()) === 1);
  check(tag + 'one star slot is filled', (await page.getAttribute('.td-stars', 'data-filled')) === '1');

  // ---- After school ----
  await L.jumpTo(page, L.at(MON, '16:00'));
  await page.waitForFunction(() => document.querySelector('.td-list') && document.querySelector('.td-list').dataset.tab === 'afternoon');
  check(tag + 'at 4 pm it is After school: what is finished and what comes later are folded away', /After school/.test(await L.text(page, '.td-list .td-sub')) && /Finished today\s*1/.test(await L.text(page, '#td-finished-head')) && /Later today/.test(await L.text(page, '#td-later-head')) && !(await page.locator('#td-card-brush-am').isVisible()));
  check(tag + '"Oops, undo" has gone after its 10 minutes', (await page.locator('#td-undo-brush-am').count()) === 0);
  await L.checkLayout(page, tag + 'Today after school');
  await L.shot(page, tag + 'today-afternoon', true);

  // Homework: two equal buttons, coins on their way.
  await openCard(page, 'maths');
  const sizes = await page.evaluate(() => ['#td-done-solo', '#td-done-reminded'].map((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return [Math.round(r.width), Math.round(r.height)];
  }));
  check(tag + '"I did it by myself" and "Someone reminded me" are the same size, 56 px or taller', Math.abs(sizes[0][0] - sizes[1][0]) <= 2 && Math.abs(sizes[0][1] - sizes[1][1]) <= 2 && sizes[0][1] >= 56, JSON.stringify(sizes));
  await page.click('#td-help');
  await page.waitForSelector('#td-rule-ok');
  check(tag + '"?" shows the three-picture rule', /"By myself" means I remembered, or I looked at my list\. "Reminder" means a grown-up told me to\./.test(await L.words(page)));
  await page.click('#td-rule-ok');
  await page.click('#td-done-solo');
  m = await moment(page);
  check(tag + 'homework: "20 coins on their way. A grown-up will take a look."', m.kind === 'pending' && /20 coins on their way\. A grown-up will take a look\./.test(m.text), m.kind + ' ' + m.text);
  let w = await L.wallet(page);
  check(tag + 'the wallet keeps 10 and shows +20 on their way', w.balance === 10 && w.pending === 20 && /\+20/.test((await L.text(page, '.wallet-chip__pending')) || ''));
  check(tag + 'the homework card is "on its way" and fills a star slot', (await page.getAttribute('#td-card-maths', 'data-status')) === 'pending' && (await page.getAttribute('.td-stars', 'data-filled')) === '2');
  check(tag + 'the key shows 1 waiting', /1/.test((await L.text(page, '.key-btn__badge')) || ''));

  // "Oops, undo" rewinds the tap completely; then tick it again.
  await page.click('#td-undo-maths');
  await page.waitForFunction(() => document.querySelector('#td-card-maths').dataset.status === 'todo');
  w = await L.wallet(page);
  check(tag + '"Oops, undo" puts the card back and takes the coins on their way away', w.pending === 0 && (await page.getAttribute('.td-stars', 'data-filled')) === '1');
  await L.forward(page, 4000);
  await openCard(page, 'maths');
  await page.click('#td-done-solo');
  await moment(page);

  // The third star makes the day sunny. "Someone reminded me" pays the same.
  await openCard(page, 'english');
  await page.click('#td-done-reminded');
  m = await moment(page);
  check(tag + 'the third star: "Sunny day!" with a warm line for telling the truth', m.kind === 'big' && m.title === 'Sunny day!' && /on their way/.test(m.text), m.title + ' | ' + m.text);
  check(tag + 'a sun is on today\'s circle and the strip counts up', (await page.getAttribute('.td-day.is-today', 'data-sunny')) === 'true' && /1 sunny day this week/.test(await L.words(page)));
  check(tag + 'the reminded tick is waiting with the same 20 coins', (await L.wallet(page)).pending === 40);

  // "Not today" costs nothing and can be unfolded.
  await openCard(page, 'violin');
  await page.click('#td-not-today');
  await page.waitForSelector('#td-face-tired');
  check(tag + '"Not today" offers the faces (and no "Nothing set today" for an instrument)', (await page.locator('#td-face-tricky').count()) === 1 && (await page.locator('#td-face-no-time').count()) === 1 && (await page.locator('#td-face-none-set').count()) === 0);
  await page.click('#td-face-tired');
  await page.waitForFunction(() => document.querySelector('#td-card-violin').dataset.status === 'skipped');
  check(tag + 'the card folds away: "OK. It will be here tomorrow."', /OK\. It will be here tomorrow\./.test(await L.words(page)));
  check(tag + '"Not today" moves no coins', (await L.wallet(page)).balance === 10 && (await L.state(page)).ledger.length === 1);
  await L.forward(page, 4000);
  await openCard(page, 'violin');
  await page.click('#td-unfold');
  await page.waitForFunction(() => document.querySelector('#td-card-violin').dataset.status === 'todo');
  await L.closeSheets(page);

  // Piano, the full session: the third "by myself" star brings Captain.
  await runTimerFor(page, 'piano', 5 * 60000 + 2000);
  check(tag + 'from 5:00 the mini is offered while the ring keeps going', (await page.locator('#tm-mini').count()) === 1 && (await page.locator('#tm-full').count()) === 0);
  await L.forward(page, 5 * 60000);
  check(tag + 'at 10:00: "Full session done (15 coins)"', /Full session done \(15 coins\)/.test((await L.text(page, '#tm-full')) || ''));
  await L.shot(page, tag + 'music-full');
  await page.click('#tm-full');
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  m = await moment(page);
  check(tag + 'Captain: 15 for the piano and +10 for the third star by himself', m.title === 'Captain!' && m.total === 25 && m.rows.includes('captain'), m.title + ' ' + m.total + ' ' + m.rows);
  check(tag + 'his monster wears the captain\'s hat', (await L.read(page, 'return rules.dayView(state, null, now).companion.hat;')) === 'captain');
  check(tag + 'the wallet shows 35', (await walletShown(page)) === 35);

  // Violin, a mini.
  await runTimerFor(page, 'violin', 5 * 60000 + 2000);
  await page.click('#tm-mini');
  await page.click('#tm-done-reminded');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  m = await moment(page);
  check(tag + 'a mini session pays 10, with a warm line for the honest answer', m.total === 10 && m.kind === 'small' && m.honest.length > 5, m.text);
  check(tag + 'the violin card says "Mini session" and cannot be done again today', /Mini session/.test(await L.text(page, '#td-card-violin')) && (await L.read(page, "return rules.dayView(state, null, now).cards.find((c) => c.taskId === 'violin').canTick;")) === false);

  // The Fun shelf: one button, no star. This first fun tick takes the coins earned past 50: the first egg.
  await page.click('#td-fun-chess');
  await page.waitForSelector('#td-done-fun');
  check(tag + 'a fun tile has one Done button and no "Not today"', (await page.locator('#td-done-solo').count()) === 0 && (await page.locator('.sheet #td-not-today').count()) === 0);
  const starsBefore = await page.getAttribute('.td-stars', 'data-filled');
  await page.click('#td-done-fun');
  m = await moment(page);
  check(tag + 'passing 50 coins earned: a new egg', m.title === 'A new egg!' && /waiting in My Pet/.test(m.text), m.title + ' ' + m.rows);
  check(tag + 'a fun tick fills no star slot', (await page.getAttribute('.td-stars', 'data-filled')) === starsBefore);
  await page.click('#td-fun-play');
  await page.waitForSelector('#td-done-fun');
  check(tag + 'the playmate\'s name from setup is on the card', /Play with Alex/.test(await L.text(page, '.sheet')));
  await page.click('#td-done-fun');
  m = await moment(page);
  check(tag + 'a fun tick is a small quiet +10', m.kind === 'quiet' && m.total === 10, m.kind + ' ' + m.total);

  // A focus session from the round button.
  await page.click('#td-focus');
  await page.waitForSelector('.sheet #td-start');
  await page.click('#td-activity-reading');
  await page.click('#td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  check(tag + 'the focus timer says what to do when it chimes', /When it chimes, look far away within 10 minutes\./.test(await L.words(page)) && (await L.text(page, '#tm-time')) === '20:00');
  await L.forward(page, 20 * 60000 + 1000);
  check(tag + 'at zero: "Look far away." with something to spot', /Look far away\./.test(await L.words(page)) && /Can you spot/.test(await L.words(page)));
  await page.click('#tm-look');
  await L.forward(page, 21000);
  m = await moment(page);
  check(tag + 'the far-look pays 10: "That was your 1st far-look today."', m.total === 10 && /1st far-look today/.test(await L.words(page)), m.text);
  await page.click('#tm-finished');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check(tag + 'one eye dot is filled', (await page.getAttribute('#td-focus', 'data-paid')) === '1');
  await L.checkLayout(page, tag + 'Today late in the afternoon');
  await L.shot(page, tag + 'today-late-afternoon', true);

  // ---- Evening: the bedtime brush finishes the day. ----
  await L.jumpTo(page, L.at(MON, '17:40'));
  await page.waitForFunction(() => document.querySelector('.td-list') && document.querySelector('.td-list').dataset.tab === 'evening');
  await runTimerFor(page, 'brush-pm', 121000);
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  m = await moment(page);
  check(tag + 'the last must-do: "All done!" with +10', m.title === 'All done!' && m.total === 20 && m.rows.includes('allDone'), m.title + ' ' + m.total);
  view = await L.words(page);
  check(tag + 'the cards make way for the hammock: "That\'s everything. Go and play."', (await page.locator('[data-all-done]').count()) === 1 && /That's everything\. Go and play\./.test(view));
  check(tag + 'the app does not ask him to stay or come back', !/come back|keep going|one more|don't stop|streak/i.test(view));
  await L.checkLayout(page, tag + 'the hammock');
  await L.shot(page, tag + 'hammock', true);

  // The sums: 10 + 15 + 10 (Captain) + 10 + 10 + 10 + 10 + 10 + 10 (All done) = 95, with 40 on their way.
  w = await L.wallet(page);
  check(tag + 'the day adds up: 95 coins, 40 on their way, 95 earned so far', w.balance === 95 && w.pending === 40 && w.lifetime === 95, JSON.stringify(w));
  check(tag + 'the wallet on screen shows the balance', (await walletShown(page)) === 95);
  const s = await L.state(page);
  const keys = s.ledger.filter((e) => e.type === 'bonus').map((e) => e.key);
  check(tag + 'Captain and All done were each paid once', keys.filter((k) => k === 'captain:' + MON).length === 1 && keys.filter((k) => k === 'allDone:' + MON).length === 1, keys.join(' '));
  check(tag + 'one tick per task for the day', Object.values(s.days[MON].ticks).every((list) => list.length === 1));
  check(tag + 'every coin entry is 10 or more', s.ledger.every((e) => e.amount >= 10));
  await L.checkInvariants(page, tag + 'at the end of the day');

  // My coins: the plain history, newest first.
  await page.click('[data-wallet]');
  await page.waitForFunction(() => window.ltApp.route.name === 'coins');
  const coins = await L.words(page);
  check(tag + 'My coins lists what he earned, with the bonuses and their reasons', /All done bonus: every must-do ticked/.test(coins) && /Captain bonus: 3 stars by myself/.test(coins) && /Play piano/.test(coins) && /Play violin \(mini\)/.test(coins));
  check(tag + 'My coins shows what is on its way', /40/.test((await L.text(page, '.co-top__pending')) || ''));
  await L.checkLayout(page, tag + 'My coins');
  await L.shot(page, tag + 'coins', true);
}

L.run(async (browser) => {
  const problems = [];

  // ---- Phone: the whole day, tap by tap. ----
  {
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '07:05') }));
    await L.seed(ctx.page, { build: "shop.setGoal(state, { rewardId: 'r-outing' });" });
    await fullDay(ctx.page, 'phone: ');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // ---- Tablet: the same day, with movement on, to see the layout in two columns. ----
  {
    const ctx = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at(MON, '07:05'), motion: 'no-preference' }));
    await L.seed(ctx.page, { build: "shop.setGoal(state, { rewardId: 'r-outing' });" });
    await fullDay(ctx.page, 'tablet: ');
    const cols = await ctx.page.evaluate(async () => {
      window.ltApp.go('#/today');
      await new Promise((r) => setTimeout(r, 300));
      const btn = document.querySelector('#td-finished-head');
      if (btn) btn.click();
      await new Promise((r) => setTimeout(r, 300));
      const grid = Array.from(document.querySelectorAll('.td-cards')).find((g) => g.offsetParent && g.children.length > 1);
      const cards = Array.from(grid ? grid.children : []).slice(0, 2).map((el) => el.getBoundingClientRect());
      return cards.length === 2 ? Math.abs(cards[0].top - cards[1].top) < 4 && cards[1].left > cards[0].right - 4 : false;
    });
    check('tablet: task cards sit in two columns', cols);
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  await L.finish(browser, problems);
});
