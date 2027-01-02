// His goals for the year: the card on Today, his own page (paths, what he did, his plan, a goal of his own), a grown-up
// ticking and changing steps, the chess goal that counts by itself (from Lichess, and by hand), swimming twice a week
// (the card he ticks, this week and this year), the news he gets, an app that is updated, and two devices.
//   node tests/e2e/goals.cjs [http://127.0.0.1:9331/]
'use strict';

const L = require('./lib.cjs');
const { check, makeHub, KEY } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';
// The ready-made goals, and the card "Go swimming" that comes on with them.
const READY = "const g = await import('./js/goals.js'); g.seedGoals(state); kit.must(rules.setTaskActive(state, { taskId: 'swim', active: true, now }));";
const ours = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));     // "no connection" on purpose

const MARK = { goals: '.gl-page', 'parent/goals': '#goals-how', today: '.td-page', parent: '.pa-home' };
/** Goes to a page and waits until it is really drawn (a page that is opened for the first time is fetched first). */
const go = async (page, hash) => {
  const name = hash.replace(/^#\//, '');
  await page.evaluate((x) => window.ltApp.go(x), hash);
  await page.waitForFunction(([n, mark]) => window.ltApp.route.name === n && !!document.querySelector(mark || '.page'), [name, MARK[name]], { timeout: 15000 });
  await page.waitForTimeout(200);
};
const flat = (text) => (text || '').replace(/\s+/g, ' ').trim();
const words = async (page, sel) => flat(await L.text(page, sel));
const view = (page) => page.evaluate(async () => {
  const g = await import('./js/goals.js');
  return JSON.parse(JSON.stringify(g.goalsView(window.ltApp.state, window.ltApp.now())));
});
const goal = async (page, id) => (await view(page)).goals.find((x) => x.id === id || x.name === id);
/** Two real taps on the same spot, a moment apart. */
async function twice(page, sel, gap) {
  await page.locator(sel).scrollIntoViewIfNeeded();
  const b = await page.locator(sel).boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(gap || 120);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(500);
}

/** What he sees and does himself. */
async function child(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(TUE, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45') });
  check(tag + 'with no goals there is no card on Today', (await page.locator('#td-goals').count()) === 0);
  await go(page, '#/goals');
  check(tag + 'and his page says so, with a way to add one', /No goals yet/.test(await L.words(page)) && (await page.locator('#gl-own').count()) === 1);

  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + ' rules.markDelivered(state);' });
  await L.clearMoment(page);
  const card = await page.locator('#td-goals .td-goals__next').allInnerTexts();
  check(tag + 'Today shows the next step of each goal, and nothing else of them', card.join('|') === 'Pick my three pieces with my teacher|Play five tunes from my book|175 puzzles and 7 games this week|2 times this week'
    && /My 2027 goals/.test(await words(page, '#td-goals')) && /Violin Grade 1: step 2 of 10/.test(await words(page, '#td-goals')), card.join('|'));
  // Today's puzzles towards his pace a day, with a way to type them and a way to the puzzles.
  check(tag + 'Today shows the puzzles of today: the plan, no zero, and only a way to type them', /^♟️ ?Puzzles today ?25 puzzles is the plan ?I solved puzzles today$/.test(await words(page, '#td-puzzles'))
    && (await page.locator('#td-puzzles a, #td-puzzles button').count()) === 1 && (await page.locator('a[href*="lichess"]').count()) === 0, await words(page, '#td-puzzles'));
  // A card that counts for a goal says so, and the others do not.
  await L.showCard(page, 'piano');
  check(tag + 'a card on Today shows the goal it counts for', /🎯 Piano Grade 4/.test(await words(page, '#td-card-piano')) && /🎯 Violin Grade 1/.test(await words(page, '#td-card-violin'))
    && !/🎯/.test(await words(page, '#td-card-brush-am')) && (await page.locator('#td-fun-swim .td-fun__goal, #td-fun-chess .td-fun__goal').count()) === 2
    && (await page.locator('#td-fun-play .td-fun__goal').count()) === 0 && /It counts for your goal: Swimming: twice a week/.test(await page.getAttribute('#td-fun-swim', 'aria-label')),
    await words(page, '#td-card-piano'));
  await L.checkLayout(page, tag + 'Today with his goals');
  await L.shot(page, tag + 'goals-today', true);
  // His goals have a place of their own in the bottom bar.
  const tabs = (await page.locator('.bottombar__btn').allInnerTexts()).map(flat);
  check(tag + 'the bottom bar has a Goals tab', tabs.join('|') === 'Today|Goals|My Pet|Shop' && (await page.locator('.bottombar__btn[data-tab="goals"]').getAttribute('href')) === '#/goals');
  await page.click('.bottombar__btn[data-tab="goals"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'goals');
  await page.waitForTimeout(250);
  check(tag + 'it opens his goals and is marked as the page he is on', (await page.locator('.bottombar__btn.is-active').getAttribute('data-tab')) === 'goals'
    && (await page.locator('.bottombar__btn[aria-current="page"]').count()) === 1);
  await go(page, '#/today');
  await page.click('#td-goals');
  await page.waitForFunction(() => window.ltApp.route.name === 'goals');
  await page.waitForTimeout(250);

  // ---- His week at a glance ----
  const rows = (await page.locator('#gl-thisweek .gl-week__row').allInnerTexts()).map(flat);
  check(tag + 'the page starts with his week at a glance: every number for this week, and no zero', rows.join('|') === [
    '🎹 Play piano 5 times is the plan', '🎻 Play violin 5 times is the plan', '♟️ Puzzles solved 175 puzzles is the plan', '♟️ Games played 7 games is the plan', '🏊 Go swimming 2 times is the plan',
  ].join('|') && (await page.locator('#gl-week-all').count()) === 0 && (await page.locator('#gl-thisweek ~ .gl-goals').count()) === 1, rows.join('|'));

  // ---- The paths ----
  check(tag + 'his page has his four goals', (await page.locator('.gl-goal').count()) === 4 && (await page.locator('#gl-g-piano .gl-step').count()) === 10
    && (await page.locator('.topbar__title').innerText()) === 'My 2027 goals');
  check(tag + 'each path marks what is done and what is next', (await page.locator('#gl-g-violin .gl-step.is-done').count()) === 1
    && (await page.locator('#gl-g-violin .gl-step.is-next .gl-step__text').innerText()) === 'Play five tunes from my book'
    && (await page.locator('.gl-step.is-next').count()) === 2 && (await words(page, '#gl-g-violin .gl-goal__count')) === '1 of 10'
    && (await words(page, '#gl-g-piano .gl-goal__count')) === '10 steps');
  const did = await words(page, '#gl-did-g-piano');
  check(tag + 'with nothing done yet it shows no zero: practising has a plan for the week', did === 'Play piano: 5 times this week is the plan.' && !/\b0\b/.test(await L.words(page)), did);
  check(tag + 'the chess goal has two bars in place of steps, and says what comes first', (await page.locator('#gl-g-chess .gl-step').count()) === 0
    && /^Puzzles solved ?about 25 a day ?The first 500 puzzles come next\. ?This week: 175 puzzles is the plan\. ?I solved puzzles today ?Pick how many a day$/.test(await words(page, '#gl-meter-g-chess-puzzles'))
    && /^Games played ?about 1 a day ?The first 25 games come next\. ?This week: 7 games is the plan\.$/.test(await words(page, '#gl-meter-g-chess-games'))
    && /Type the puzzles you solved each day/.test(await words(page, '#gl-counts-g-chess')), await words(page, '#gl-g-chess'));
  const swim = await words(page, '#gl-g-swim');
  check(tag + 'swimming has one bar, named after its card, and the plan for this week', (await page.locator('#gl-g-swim .gl-step').count()) === 0
    && /^Go swimming ?about 2 a week ?Every time you tick "Go swimming", it is counted here\. ?This week: twice is the plan\.$/.test(await words(page, '#gl-meter-g-swim-times'))
    && (await page.locator('#gl-did-g-swim, #gl-counts-g-swim').count()) === 0 && /^🏊 ?Swimming: twice a week/.test(swim), swim);
  check(tag + 'no step can be ticked from his page: he can say that his next step is done, and pick his puzzles a day', (await page.locator('.gl-goal input').count()) === 0
    && (await page.locator('.gl-goal button').count()) === 6 && (await page.locator('#gl-claim-g-piano, #gl-claim-g-violin').count()) === 2 && (await page.locator('#gl-type-g-chess').count()) === 1
    && (await page.locator('#gl-weekly-g-piano, #gl-weekly-g-violin').count()) === 2 && (await page.locator('#gl-weekly-g-chess, #gl-weekly-g-swim').count()) === 0
    && (await page.locator('#gl-pace-g-chess-puzzles').innerText()) === 'Pick how many a day'
    && (await page.locator('#gl-pace-g-chess-games, #gl-pace-g-swim-times').count()) === 0);
  // ---- He picks how many puzzles a day ----
  await page.click('#gl-pace-g-chess-puzzles');
  await page.waitForTimeout(350);
  check(tag + 'three choices, each with what it makes in a year, and his is marked', (await page.locator('.gl-pace').count()) === 3
    && /^25 a day ?9,000 puzzles this year$/.test(await words(page, '#gl-pace-pick-25')) && /^35 a day ?13,000 puzzles this year$/.test(await words(page, '#gl-pace-pick-35'))
    && (await page.locator('#gl-pace-pick-25').getAttribute('aria-pressed')) === 'true' && (await page.locator('#gl-pace-pick-30').getAttribute('aria-pressed')) === 'false',
    await words(page, '.sheet'));
  await L.checkLayout(page, tag + 'picking puzzles a day');
  await L.shot(page, tag + 'goals-pace');
  await twice(page, '#gl-pace-pick-35');
  check(tag + 'two fast taps pick 35 a day and open nothing else', (await goal(page, 'g-chess')).meters[0].to === 13000 && (await page.locator('.sheet').count()) === 0 && (await L.route(page)) === 'goals'
    && /^Puzzles solved ?about 35 a day ?The first 1,000 puzzles come next\. ?This week: 245 puzzles is the plan\. ?I solved puzzles today ?Pick how many a day$/.test(await words(page, '#gl-meter-g-chess-puzzles')), await words(page, '#gl-meter-g-chess-puzzles'));
  await page.click('#gl-pace-g-chess-puzzles');
  await page.waitForTimeout(350);
  check(tag + 'the sheet shows which one is his now', (await page.locator('#gl-pace-pick-35').getAttribute('aria-pressed')) === 'true');
  await page.click('#gl-pace-no');
  await page.waitForTimeout(300);
  check(tag + '"Not now" changes nothing', (await goal(page, 'g-chess')).meters[0].to === 13000 && (await page.locator('.sheet').count()) === 0);
  await L.checkLayout(page, tag + 'his goals');
  await L.shot(page, tag + 'goals', true);

  // ---- He types how many puzzles he solved today ----
  await page.click('#gl-type-g-chess');
  await page.waitForTimeout(350);
  await L.checkLayout(page, tag + 'typing the puzzles of today');
  await L.shot(page, tag + 'goals-typed');
  await page.click('#gl-typed-save');
  await page.waitForTimeout(250);
  check(tag + 'nothing typed: the sheet stays and says why', (await page.locator('.sheet').count()) === 1 && /Type a whole number from 0 to 500/.test(await words(page, '#gl-typed-error')));
  await page.fill('#gl-typed', '20');
  await twice(page, '#gl-typed-save');
  check(tag + 'he types 20 for today: it counts for the day, the week and the year, once', (await goal(page, 'g-chess')).meters[0].have === 20 && (await page.locator('.sheet').count()) === 0
    && /^Puzzles solved ?about 35 a day ?20 of 13,000\. Next: 1,000\. ?This week: 20 of 245\. ?Today: 20\. Change it ?Pick how many a day$/.test(await words(page, '#gl-meter-g-chess-puzzles'))
    && /^♟️ ?Puzzles solved ?20 of 245$/.test(await words(page, '#gl-thisweek [data-what="puzzles"]')), await words(page, '#gl-meter-g-chess-puzzles'));
  await page.click('#gl-type-g-chess');
  await page.waitForTimeout(350);
  check(tag + 'the sheet shows his number again, to change it', (await page.inputValue('#gl-typed')) === '20');
  await page.fill('#gl-typed', '26');
  await page.click('#gl-typed-save');
  await page.waitForTimeout(350);
  check(tag + 'a new number replaces the old one: it is not added on top', (await goal(page, 'g-chess')).meters[0].have === 26 && (await goal(page, 'g-chess')).typedToday === 26);
  await go(page, '#/today');
  check(tag + 'Today shows it towards his pace for the day', /^♟️ ?Puzzles today ?26 of 35 ?Today: 26\. Change it$/.test(await words(page, '#td-puzzles')), await words(page, '#td-puzzles'));
  await page.click('#td-puzzles-type');
  await page.waitForTimeout(350);
  await page.fill('#gl-typed', '35');
  await page.click('#gl-typed-save');
  await page.waitForTimeout(400);
  check(tag + 'typed on Today too, and a full day says so', /^♟️ ?Puzzles today ?35 puzzles\. Done for today! ?Today: 35\. Change it$/.test(await words(page, '#td-puzzles')) && (await goal(page, 'g-chess')).meters[0].have === 35, await words(page, '#td-puzzles'));
  await L.checkLayout(page, tag + 'Today with the puzzles of today');
  await page.click('#td-puzzles-type');
  await page.waitForTimeout(350);
  await page.fill('#gl-typed', '26');
  await page.click('#gl-typed-save');
  await page.waitForTimeout(400);
  await go(page, '#/goals');

  // ---- "I did my next step!": he says so, and a grown-up has the last word ----
  await twice(page, '#gl-claim-g-piano');
  check(tag + 'two fast taps say once that his next step is done, and nothing is ticked', (await goal(page, 'g-piano')).asked.text === 'Pick my three pieces with my teacher' && (await goal(page, 'g-piano')).done === 0
    && /You said you did your next step\. A grown-up will look at it\./.test(await words(page, '#gl-asked-g-piano')) && (await page.locator('#gl-claim-g-piano').count()) === 0
    && (await page.locator('#gl-g-piano .gl-step.is-next').count()) === 1);
  await L.checkLayout(page, tag + 'his goals after "I did my next step"');
  await L.shot(page, tag + 'goals-claim', true);
  await page.evaluate(async () => {
    const g = await import('./js/goals.js');
    window.ltApp.commit((st) => g.unclaimStep(st, { goalId: 'g-piano', stepId: 's1' }));
  });
  await go(page, '#/today');
  await go(page, '#/goals');
  check(tag + 'after "Not yet" he can say so again', (await page.locator('#gl-claim-g-piano').count()) === 1 && (await page.locator('#gl-asked-g-piano').count()) === 0);

  // ---- What he did himself ----
  await go(page, '#/today');
  await L.showCard(page, 'piano');
  await page.click('#td-card-piano');
  await page.click('.sheet #td-already');
  await page.waitForTimeout(250);
  await page.click('.sheet #td-done-solo');
  await page.waitForTimeout(600);
  await L.clearMoment(page);
  await go(page, '#/goals');
  check(tag + 'a task he ticks is counted beside its goal, towards his number for the week', (await words(page, '#gl-did-g-piano')) === 'Play piano: 1 of 5 this week. Once this year.', await words(page, '#gl-did-g-piano'));
  // ---- He picks how often a week he practises ----
  await page.click('#gl-weekly-g-piano');
  await page.waitForTimeout(350);
  check(tag + 'three choices for the week, and his is marked', (await page.locator('.gl-weekly').count()) === 3 && (await page.locator('#gl-weekly-pick-5').getAttribute('aria-pressed')) === 'true'
    && (await page.locator('#gl-weekly-pick-4').innerText()) === '4 times a week' && /Play piano: how many times a week\?/.test(await words(page, '.sheet')));
  await L.checkLayout(page, tag + 'picking times a week');
  await L.shot(page, tag + 'goals-weekly');
  await twice(page, '#gl-weekly-pick-4');
  check(tag + 'two fast taps pick 4 times a week and open nothing else', (await goal(page, 'g-piano')).weekly === 4 && (await page.locator('.sheet').count()) === 0 && (await L.route(page)) === 'goals'
    && (await words(page, '#gl-did-g-piano')) === 'Play piano: 1 of 4 this week. Once this year.' && (await goal(page, 'g-violin')).weekly === 5, await words(page, '#gl-did-g-piano'));
  check(tag + 'and his week at a glance moves with it', /^🎹 ?Play piano ?1 of 4$/.test(await words(page, '#gl-thisweek [data-goal="g-piano"]')), await words(page, '#gl-thisweek'));
  await go(page, '#/today');
  check(tag + 'Today says where his practice is this week', /Piano Grade 4: step 1 of 10\. Practice this week: 1 of 4$/.test(await words(page, '#td-goals [data-goal="g-piano"]'))
    && /Violin Grade 1: step 2 of 10$/.test(await words(page, '#td-goals [data-goal="g-violin"]')), await words(page, '#td-goals'));
  await go(page, '#/goals');

  // ---- Swimming: each tick of the card counts, for this week and for the year ----
  const tickSwim = async () => {
    await go(page, '#/today');
    await page.click('#td-fun-swim');
    await page.click('.sheet #td-done-fun');
    await page.waitForTimeout(600);
    const said = (await page.locator('.toast').allInnerTexts()).map(flat);      // what the app says at once
    await L.clearMoment(page);
    return said;
  };
  await tickSwim();
  let today = await words(page, '#td-goals [data-goal="g-swim"]');
  check(tag + 'he ticks "Go swimming": Today says what is left of this week', /^🏊 ?1 more time this week ?So far: 1 time this year$/.test(today) && (await L.state(page)).days[TUE].ticks.swim.length === 1, today);
  await go(page, '#/goals');
  check(tag + 'and his page counts it, for the year and for the week', /^Go swimming ?about 2 a week ?1 of 100\. Next: 10\. ?This week: 1 of 2\.$/.test(await words(page, '#gl-meter-g-swim-times')), await words(page, '#gl-meter-g-swim-times'));
  await L.shot(page, tag + 'goals-swim', true);
  await L.jumpTo(page, L.at('2027-01-07', '16:00'));
  await page.waitForTimeout(600);
  await L.clearMoment(page);
  const said = await tickSwim();
  const cheer = await page.evaluate(() => ({ item: !!document.querySelector('#td-goals [data-goal="g-swim"].is-cheer'), hop: !!document.querySelector('.td-hero .monster.is-hop'),
    kept: window.ltApp.state.meta.weekCheer }));
  cheer.toast = said.includes('Go swimming: this week is done!');
  cheer.said = said;
  check(tag + 'the second swim is cheered on the spot: a few words, a sparkle on its line, and his pet hops', cheer.item && cheer.hop && cheer.toast
    && cheer.kept.keys.join() === 'g-swim:times', JSON.stringify(cheer));
  await go(page, '#/goals');
  await go(page, '#/today');
  check(tag + 'and only once', (await page.locator('.is-cheer, .is-hop').count()) === 0);
  today = await words(page, '#td-goals [data-goal="g-swim"]');
  check(tag + 'twice in one week: Today says that the week is done', /^🏊 ?2 times this week: done! ?So far: 2 times this year$/.test(today), today);
  await go(page, '#/goals');
  check(tag + 'and his week at a glance says that swimming is done', /^🏊 ?Go swimming ?2 times\. Done!$/.test(await words(page, '#gl-thisweek [data-goal="g-swim"]'))
    && (await page.locator('#gl-thisweek [data-goal="g-swim"]').getAttribute('data-done')) === 'true' && (await page.locator('#gl-week-all').count()) === 0, await words(page, '#gl-thisweek'));
  check(tag + 'and so does his page', /2 of 100\. Next: 10\. ?This week: twice\. That is this week done!$/.test(await words(page, '#gl-meter-g-swim-times')) && (await page.locator('#gl-finished-g-swim').count()) === 0,
    await words(page, '#gl-meter-g-swim-times'));
  await L.checkLayout(page, tag + 'his goals with swimming done for the week');
  await L.jumpTo(page, L.at('2027-01-11', '16:00'));
  await page.waitForTimeout(600);
  await L.clearMoment(page);
  await go(page, '#/goals');
  const swimCard = (on) => page.evaluate(async (x) => {
    const r = await import('./js/rules.js');
    window.ltApp.commit((st) => r.setTaskActive(st, { taskId: 'swim', active: x, now: window.ltApp.now() }));
  }, on);
  await swimCard(false);
  await go(page, '#/today');
  const none = (await page.locator('#td-goals [data-goal="g-swim"], #td-fun-swim').count()) === 0;
  await go(page, '#/goals');
  check(tag + 'with the card switched off nothing is asked of him, and what he did stays', none && (await page.locator('#gl-week-g-swim').count()) === 0
    && /^Go swimming ?about 2 a week ?2 of 100\. Next: 10\.$/.test(await words(page, '#gl-meter-g-swim-times')), await words(page, '#gl-meter-g-swim-times'));
  await swimCard(true);
  await go(page, '#/today');
  await go(page, '#/goals');
  check(tag + 'a new week starts afresh, with no word about the last one', /2 of 100\. Next: 10\. ?This week: twice is the plan\.$/.test(await words(page, '#gl-meter-g-swim-times')) && !/\b0\b/.test(await words(page, '#gl-g-swim')),
    await words(page, '#gl-meter-g-swim-times'));

  // ---- His plan for a hard day ----
  check(tag + 'no plan yet: it asks him to pick one', /Pick now what you will do then/.test(await words(page, '#gl-plan')) && (await page.locator('#gl-plan-words').count()) === 0);
  await page.click('#gl-plan-pick');
  await page.waitForTimeout(350);
  check(tag + 'four ready sentences, and room for his own', (await page.locator('.gl-plan').count()) === 4 && (await page.locator('#gl-plan-own').count()) === 1
    && (await page.locator('#gl-plan-mini').innerText()) === "If I don't feel like it, then I do the mini session.");
  await L.checkLayout(page, tag + 'picking a plan');
  await L.shot(page, tag + 'goals-plan');
  await twice(page, '#gl-plan-mini');
  check(tag + 'two fast taps pick one plan and open nothing else', (await words(page, '#gl-plan-words')) === "If I don't feel like it, then I do the mini session."
    && (await page.locator('.sheet').count()) === 0 && (await L.route(page)) === 'goals');
  await page.click('#gl-plan-pick');
  await page.waitForTimeout(350);
  check(tag + 'the sheet shows which one is his', (await page.locator('#gl-plan-mini').getAttribute('aria-pressed')) === 'true');
  await page.click('#gl-plan-save');
  await page.waitForTimeout(300);
  check(tag + 'no words of his own: the sheet stays and says why', (await page.locator('.sheet').count()) === 1 && /Write a few more words/.test(await L.words(page)));
  await page.fill('#gl-plan-own', 'If my fingers hurt, then I play the slow piece.');
  await page.click('#gl-plan-save');
  await page.waitForTimeout(400);
  check(tag + 'or he writes his own', (await words(page, '#gl-plan-words')) === 'If my fingers hurt, then I play the slow piece.');

  // ---- His plan is there when he needs it ----
  await go(page, '#/today');
  await L.showCard(page, 'violin');
  await page.click('#td-card-violin');
  await page.click('.sheet #td-not-today');
  await page.waitForTimeout(300);
  check(tag + '"Not today" on a task of a goal shows his own plan first', /Your plan for a hard day: If my fingers hurt, then I play the slow piece\./.test(await words(page, '#td-plan'))
    && (await page.locator('.td-face').count()) > 2);
  await L.checkLayout(page, tag + '"Not today" with his plan');
  await L.shot(page, tag + 'goals-not-today');
  await L.closeSheets(page);
  await L.showCard(page, 'brush-am');
  await page.click('#td-card-brush-am');
  await page.click('.sheet #td-not-today');
  await page.waitForTimeout(300);
  check(tag + 'and not on a task that belongs to no goal', (await page.locator('#td-plan').count()) === 0 && (await page.locator('.td-face').count()) > 2);
  await L.closeSheets(page);

  // ---- A goal of his own ----
  await go(page, '#/goals');
  await page.click('#gl-own');
  await page.waitForTimeout(350);
  await L.checkLayout(page, tag + 'a goal of my own');
  await page.click('#gl-own-save');
  await page.waitForTimeout(300);
  check(tag + 'a goal needs a name', (await page.locator('.sheet').count()) === 1 && (await view(page)).goals.length === 4);
  await page.fill('#gl-own-name', 'Swim 25 metres');
  await page.click('.sheet .pick-grid__btn[data-value="🏊"]');
  await twice(page, '#gl-own-save');
  const mine = await goal(page, 'Swim 25 metres');
  check(tag + 'two fast taps add one goal, his own, with his picture', (await view(page)).goals.length === 5 && mine.by === 'child' && mine.icon === '🏊' && mine.total === 0
    && (await page.locator('.sheet').count()) === 0);
  check(tag + 'it says that a grown-up will help with the steps', /My own goal/.test(await words(page, '#gl-' + mine.id)) && /A grown-up will help you pick the first steps/.test(await words(page, '#gl-' + mine.id)));
  await go(page, '#/today');
  check(tag + 'a goal without steps is not on Today yet', (await page.locator('#td-goals .td-goals__item').count()) === 4);
  await go(page, '#/goals');
  await page.click('#gl-off-' + mine.id);
  await page.waitForTimeout(300);
  check(tag + 'a slip of the finger he can take off himself', (await view(page)).goals.length === 4);
  await page.click('#gl-own');
  await page.fill('#gl-own-name', 'Swim 25 metres');
  await page.click('#gl-own-save');
  await page.waitForTimeout(400);

  // ---- Very large text, and the app closed and opened ----
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '30px'; });
  await page.waitForTimeout(150);
  await L.checkLayout(page, tag + 'his goals in very large text');
  const tabBoxes = await page.locator('.bottombar__btn').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), e.scrollWidth > e.clientWidth + 1]; }));
  check(tag + 'the four tabs stay big enough to tap and their words fit, also on a narrow screen with very large text', tabBoxes.length === 4 && tabBoxes.every((b) => b[0] >= 44 && b[1] >= 44 && !b[2]),
    JSON.stringify(tabBoxes));
  await go(page, '#/today');
  await L.checkLayout(page, tag + 'Today with his goals in very large text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  const kept = await view(page);
  check(tag + 'all of it is kept', kept.goals.length === 5 && kept.goals[2].meters[0].to === 13000 && kept.plan === 'If my fingers hurt, then I play the slow piece.' && kept.goals[0].times.year === 1 && kept.goals[3].meters[0].have === 2
    && (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0);
  await L.checkInvariants(page, tag + 'his goals');
  await context.close();
  return problems;
}

/** A grown-up ticks and changes steps, and he is told. */
async function grownup(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(TUE, '18:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + " g.addGoal(state, { name: 'Ride my bike', icon: '🚲', by: 'child', now }); kit.must(g.claimStep(state, { goalId: 'g-violin', stepId: 's2', now })); rules.markDelivered(state);" });
  await L.clearMoment(page);
  const coins = (await L.wallet(page)).balance;

  // ---- Home: the next step of each, one tap to tick it ----
  await L.unlock(page, '#/parent');
  await page.waitForTimeout(300);
  check(tag + 'Home shows the next step of each goal', /2027 goals for Sam/.test(await words(page, '#home-goals')) && /Next step: Pick my three pieces with my teacher/.test(await words(page, '#home-goal-g-piano'))
    && /He chose this one himself\. It has no steps yet\./.test(await words(page, '#home-goals'))
    && /This week: 0 of 175 puzzles and 0 of 7 games\. 0 of 9,000 puzzles and 0 of 350 games this year\. Add to it by hand in Goals/.test(await words(page, '#home-goal-g-chess')) && (await page.locator('#home-goal-done-g-chess').count()) === 0, await words(page, '#home-goal-g-chess'));
  check(tag + 'and how far swimming is, this week and this year', /This week: 0 of 2 times\. 0 of 100 times this year\. It counts the card "Go swimming"\./.test(await words(page, '#home-goal-g-swim'))
    && (await page.locator('#home-goal-done-g-swim').count()) === 0, await words(page, '#home-goal-g-swim'));
  // He said on his page that his next violin step is done: Home asks, and "Not yet" says nothing to him.
  check(tag + 'Home says which step he says he did, with yes and not yet', /He says he did: Play five tunes from my book/.test(await words(page, '#home-goal-g-violin'))
    && (await page.locator('#home-goal-done-g-violin').innerText()) === 'Yes, it is done' && (await page.locator('#home-goal-notyet-g-violin').count()) === 1
    && (await page.locator('#home-goal-notyet-g-piano').count()) === 0);
  await L.checkLayout(page, tag + 'Home with his goals');
  await page.click('#home-goal-notyet-g-violin');
  await page.waitForTimeout(400);
  check(tag + '"Not yet" makes it his next step again', (await goal(page, 'g-violin')).asked === null && /Next step: Play five tunes from my book/.test(await words(page, '#home-goal-g-violin'))
    && (await page.locator('#home-goal-done-g-violin').innerText()) === 'Step done' && (await goal(page, 'g-violin')).done === 1);
  await twice(page, '#home-goal-done-g-piano');
  check(tag + 'two fast taps on "Step done" tick one step, not two', (await goal(page, 'g-piano')).done === 1 && /Next step: First piece: play all the notes/.test(await words(page, '#home-goal-g-piano')));
  await page.click('#home-goal-done-g-piano');
  await page.waitForTimeout(400);
  check(tag + '"Step done" ticks it and moves on', (await goal(page, 'g-piano')).done === 2 && /Next step: Second piece: play all the notes/.test(await words(page, '#home-goal-g-piano'))
    && /Ticked: First piece: play all the notes\./.test(await words(page, '#home-goal-ticked-g-piano')));
  await L.shot(page, tag + 'goals-home', true);
  await page.click('#home-goal-undo-g-piano');
  await page.waitForTimeout(400);
  check(tag + '"Undo" takes that tick off again', (await goal(page, 'g-piano')).done === 1 && (await page.locator('#home-goal-undo-g-piano').count()) === 0);

  // ---- The goals page: ticks, a ladder, steps, goals ----
  await page.click('#home-goals-open');
  await page.waitForFunction(() => window.ltApp.route.name === 'parent/goals');
  await page.waitForTimeout(250);
  check(tag + 'the goals page lists every step with its tick', (await page.locator('.pa-goalstep[data-step]').count()) === 20 && (await page.locator('.pa-goalstep__box[aria-pressed="true"]').count()) === 2
    && /Steps pay no coins/.test(await words(page, '#goals-how')));
  await L.checkLayout(page, tag + 'the goals page');
  // A narrow phone with very large text: the long labels ("Counts: Play a game of chess") must wrap.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '30px'; });
  await page.waitForTimeout(150);
  await L.checkLayout(page, tag + 'the goals page in very large text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.waitForTimeout(150);
  await L.shot(page, tag + 'goals-parent', true);
  await twice(page, '#step-tick-g-piano-s5');
  check(tag + 'two fast taps on a box tick the step once and do not take the tick off again', (await goal(page, 'g-piano')).done === 2);
  await page.click('#step-tick-g-piano-s5');
  await page.waitForTimeout(300);
  check(tag + 'a tick can be taken off again', (await goal(page, 'g-piano')).done === 1);

  // ---- Swimming: the card it counts, a time that was not ticked, and the pace ----
  check(tag + 'swimming shows what it counts, and this week', /Go swimming: 0 of 100 this year/.test(await words(page, '#goal-g-swim')) && /That is about 2 a week\. This week: 0 of 2\. 0 from his ticks\./.test(await words(page, '#goal-g-swim'))
    && /It counts how often he ticks the card "Go swimming"/.test(await words(page, '#goal-g-swim')) && !/Lichess/.test(await words(page, '#goal-g-swim'))
    && (await page.locator('#goals-add-swim, #goals-add-count').count()) === 0, await words(page, '#goal-g-swim'));
  await page.click('#goal-edit-g-swim');
  await page.waitForTimeout(300);
  check(tag + 'twice a week is not a choice: there is no number to change, only the card it counts', (await page.locator('#goal-count-times, [id^="goal-pick-times"], .sheet .chips').count()) === 0
    && /The card it counts/.test(await L.words(page)) && (await page.inputValue('#goal-task')) === 'swim' && !/a week:/.test(await L.words(page)));
  await L.checkLayout(page, tag + 'changing the swimming goal');
  await L.shot(page, tag + 'goals-swim-numbers');
  await page.click('#goal-remove');
  await page.waitForTimeout(300);
  await page.click('.sheet .btn >> text=Take it off');
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const r = await import('./js/rules.js');
    window.ltApp.commit((s) => r.setTaskActive(s, { taskId: 'swim', active: false, now: window.ltApp.now() }));
  });
  check(tag + 'taken off, it can be put back', (await view(page)).goals.every((g) => g.id !== 'g-swim') && (await page.locator('#goals-add-swim').count()) === 1 && (await page.locator('#goals-add-count').count()) === 0);
  await page.click('#goals-add-swim');
  await page.waitForTimeout(400);
  const back = await goal(page, 'g-swim');
  check(tag + 'and comes back with its card switched on', !!back && back.taskId === 'swim' && back.meters[0].to === 100 && (await L.state(page)).tasks.find((t) => t.id === 'swim').active === true
    && (await page.locator('#goals-add-swim').count()) === 0, JSON.stringify(back && back.meters));
  await page.evaluate(async () => {
    const r = await import('./js/rules.js');
    window.ltApp.commit((s) => r.setTaskActive(s, { taskId: 'swim', active: false, now: window.ltApp.now() }));
  });
  await page.waitForTimeout(300);
  check(tag + 'when its card is switched off the goal says so', /The card "Go swimming" is switched off, so he cannot tick it\./.test(await words(page, '#goal-g-swim')));
  await page.click('#goal-edit-g-swim');
  await page.waitForTimeout(300);
  check(tag + 'and "Change" still shows which card it counts', (await page.inputValue('#goal-task')) === 'swim' && /Go swimming \(switched off\)/.test(await words(page, '#goal-task')));
  await L.closeSheets(page);
  await page.click('#goal-card-on-g-swim');
  await page.waitForTimeout(400);
  check(tag + 'one tap switches it on again', (await L.state(page)).tasks.find((t) => t.id === 'swim').active === true && (await page.locator('#goal-card-off-g-swim').count()) === 0);
  await page.click(`#count-by-${back.id}-times`);
  await page.waitForTimeout(300);
  check(tag + 'a time that was not ticked can be added by hand', /For a time that was not ticked on the day\. It counts for this week too\./.test(await L.words(page)) && /Counted now: 0 \(0 from his ticks\)/.test(await L.words(page)));
  await L.checkLayout(page, tag + 'adding a swim by hand');
  await page.click('#count-save');
  await page.waitForTimeout(300);
  check(tag + 'and then it counts for the year and for this week', /Go swimming: 1 of 100 this year/.test(await words(page, '#goal-g-swim')) && /This week: 1 of 2\. 0 from his ticks, 1 added by hand\./.test(await words(page, '#goal-g-swim')),
    await words(page, '#goal-g-swim'));

  // ---- The chess goal: no steps, two numbers, and a way to change them by hand ----
  check(tag + 'the chess goal has no steps: it shows its two numbers', /Puzzles solved: 0 of 9,000 this year/.test(await words(page, '#goal-g-chess')) && /That is about 25 a day\./.test(await words(page, '#goal-g-chess')) && /Games played: 0 of 350 this year/.test(await words(page, '#goal-g-chess'))
    && /His Lichess name is not filled in yet/.test(await words(page, '#goal-g-chess')) && (await page.locator('#goal-g-chess .pa-goalstep__box, #goal-step-g-chess').count()) === 0);
  await page.click('#count-by-g-chess-games');
  await page.waitForTimeout(300);
  await L.checkLayout(page, tag + 'changing a count by hand');
  await L.shot(page, tag + 'goals-by-hand');
  await page.fill('#count-by', '26');
  await page.click('#count-save');
  await page.waitForTimeout(300);
  check(tag + 'games he played elsewhere are added by hand', (await goal(page, 'g-chess')).meters[1].have === 26 && /Games played: 26 of 350 this year/.test(await words(page, '#goal-g-chess'))
    && /0 from Lichess, 26 added by hand/.test(await words(page, '#goal-g-chess')));
  await page.click('#count-by-g-chess-games');
  await page.waitForTimeout(300);
  await page.click('.sheet button:has-text("Take away")');
  await page.fill('#count-by', '30');
  await page.click('#count-save');
  await page.waitForTimeout(200);
  check(tag + 'more than he has cannot be taken away', /You cannot take away more than that/.test(await words(page, '#count-error')) && (await page.locator('.sheet').count()) === 1);
  await page.fill('#count-by', '1');
  await page.click('#count-save');
  await page.waitForTimeout(300);
  check(tag + 'but some can', (await goal(page, 'g-chess')).meters[1].have === 25 && /25 added by hand/.test(await words(page, '#goal-g-chess')));
  await page.click('#goal-edit-g-chess');
  await page.waitForTimeout(300);
  check(tag + 'each of its numbers for the year can be changed', (await page.inputValue('#goal-count-puzzles')) === '9000' && (await page.inputValue('#goal-count-games')) === '350'
    && (await page.locator('#goal-pick-puzzles-25').getAttribute('aria-pressed')) === 'true' && /About 30 a day: 11,000/.test(await words(page, '#goal-pick-puzzles-30'))
    && /About 35 a day: 13,000/.test(await words(page, '#goal-pick-puzzles-35')));
  await L.checkLayout(page, tag + 'changing the chess goal');
  await L.shot(page, tag + 'goals-numbers');
  await page.click('#goal-pick-puzzles-30');
  check(tag + 'a pace a day is one tap: about 30 a day is 11,000', (await page.inputValue('#goal-count-puzzles')) === '11000' && (await page.locator('#goal-pick-puzzles-30').getAttribute('aria-pressed')) === 'true'
    && (await page.locator('#goal-pick-puzzles-25').getAttribute('aria-pressed')) === 'false');
  await page.fill('#goal-count-games', '5');
  await page.click('#goal-save');
  await page.waitForTimeout(200);
  check(tag + 'a number that is too small is not taken', /from 10 to 5,000/.test(await words(page, '#goal-error')) && (await page.locator('.sheet').count()) === 1 && (await goal(page, 'g-chess')).meters[0].to === 9000);
  await page.fill('#goal-count-games', '100');
  await page.fill('#goal-count-puzzles', '500');
  await page.click('#goal-save');
  await page.waitForTimeout(300);
  check(tag + 'and then it is saved', (await goal(page, 'g-chess')).meters.map((m) => m.to).join() === '500,100' && /Puzzles solved: 0 of 500 this year/.test(await words(page, '#goal-g-chess')));
  await page.click('#step-tick-g-violin-s2');
  await page.waitForTimeout(300);
  // A few words about the work he put in.
  await page.click('#step-note-g-violin-s2');
  await page.waitForTimeout(300);
  await L.checkLayout(page, tag + 'a few words for a step');
  await L.shot(page, tag + 'goals-note');
  await page.click('#note-pick-0');
  check(tag + 'a ready sentence fills the words', (await page.inputValue('#note-text')) === 'You worked hard on this.');
  await page.fill('#note-text', 'You worked hard on the slow tune.');
  await page.click('#note-save');
  await page.waitForTimeout(300);
  check(tag + 'your words are kept with the step', (await goal(page, 'g-violin')).steps[1].note === 'You worked hard on the slow tune.' && /You wrote: You worked hard on the slow tune\./.test(await words(page, '#goal-g-violin'))
    && (await page.locator('#step-note-g-violin-s2').innerText()) === 'Change your words' && (await page.locator('#step-note-g-violin-s3').count()) === 0);

  await page.click('#step-edit-g-piano-s3');
  await page.waitForTimeout(300);
  await L.checkLayout(page, tag + 'changing a step');
  await page.fill('#step-text', '');
  await page.click('#step-save');
  await page.waitForTimeout(200);
  check(tag + 'a step needs words', /Say what the step is/.test(await words(page, '#step-error')) && (await page.locator('.sheet').count()) === 1);
  await page.fill('#step-text', 'Minuet: all the notes');
  await page.click('#step-save');
  await page.waitForTimeout(300);
  await page.click('#goal-step-g-piano');
  await page.waitForTimeout(300);
  await page.fill('#step-text', 'Play for Grandma');
  await page.click('#step-save');
  await page.waitForTimeout(300);
  let piano = await goal(page, 'g-piano');
  check(tag + 'a step gets other words, and a new step goes to the end', piano.steps[2].text === 'Minuet: all the notes' && piano.steps[10].text === 'Play for Grandma' && piano.total === 11);
  await page.click(`#step-edit-g-piano-${piano.steps[10].id}`);
  await page.waitForTimeout(300);
  await page.click('#step-up');
  await page.waitForTimeout(300);
  piano = await goal(page, 'g-piano');
  check(tag + '"Move up" brings it forward', piano.steps[9].text === 'Play for Grandma' && piano.steps[10].text === 'Pass my Grade 4 exam');
  await page.click(`#step-edit-g-piano-${piano.steps[9].id}`);
  await page.waitForTimeout(300);
  await page.click('#step-remove');
  await page.waitForTimeout(300);
  check(tag + 'and a step can go', (await goal(page, 'g-piano')).total === 10);
  await page.click('#step-edit-g-piano-s1');
  await page.waitForTimeout(300);
  check(tag + 'the first step has no "Move up"', (await page.locator('#step-up').count()) === 0);
  await L.closeSheets(page);

  const bike = await goal(page, 'Ride my bike');
  check(tag + 'his own goal is marked, and asks for steps', /He chose this one/.test(await words(page, '#goal-' + bike.id)) && /No steps yet/.test(await words(page, '#goal-' + bike.id)));
  await page.click('#goal-step-' + bike.id);
  await page.waitForTimeout(300);
  await page.fill('#step-text', 'Ride to the gate and back');
  await page.click('#step-save');
  await page.waitForTimeout(300);
  await page.click('#goal-edit-' + bike.id);
  await page.waitForTimeout(300);
  await L.checkLayout(page, tag + 'changing a goal');
  check(tag + 'a goal with steps can have a number for the week', (await page.locator('#goal-weekly').count()) === 1 && (await page.inputValue('#goal-weekly')) === '');
  await page.fill('#goal-name', 'Piano Grade 4');
  await page.click('#goal-save');
  await page.waitForTimeout(200);
  check(tag + 'two goals cannot have one name', /There is a goal with that name already/.test(await words(page, '#goal-error')));
  await page.fill('#goal-name', 'Ride without stabilisers');
  await page.selectOption('#goal-task', 'play');
  await page.click('#goal-save');
  await page.waitForTimeout(300);
  const ride = await goal(page, 'Ride without stabilisers');
  check(tag + 'a goal gets a name and a task to count', !!ride && ride.taskId === 'play' && /Counts: Play with Alex/.test(await words(page, '#goal-' + ride.id)));
  await page.click('#goals-add');
  await page.waitForTimeout(300);
  await page.fill('#goal-name', 'Read 20 books');
  await page.click('#goal-save');
  await page.waitForTimeout(300);
  check(tag + 'a grown-up adds a goal, and six are the most', (await view(page)).goals.length === 6 && (await goal(page, 'Read 20 books')).by === 'parent' && (await page.locator('#goals-add').count()) === 0
    && /Six goals are the most/.test(await L.words(page)));
  await page.click('#goal-edit-' + (await goal(page, 'Read 20 books')).id);
  await page.waitForTimeout(300);
  await page.click('#goal-remove');
  await page.waitForTimeout(300);
  check(tag + 'taking a goal off asks first', /Take "Read 20 books" off\?/.test(await L.words(page)) && (await view(page)).goals.length === 6);
  await page.click('.sheet .btn >> text=Take it off');
  await page.waitForTimeout(400);
  check(tag + 'and then it is gone, and no sheet is left open', (await view(page)).goals.length === 5 && (await page.locator('.sheet').count()) === 0);
  check(tag + 'his plan is shown to the grown-up as not picked yet', /He has not picked one yet/.test(await words(page, '#goals-plan')));

  // ---- He is told, once ----
  await go(page, '#/today');
  await page.waitForTimeout(600);
  check(tag + 'handed back, the news waits as a card', (await page.locator('#td-delivery').count()) === 1);
  await page.click('#td-delivery');
  await page.waitForTimeout(500);
  const news = (await page.locator('.fx-row__title').allInnerTexts()).map(flat);
  check(tag + 'he is told which steps are done and which count was reached, and nothing about ticks that were taken back or a swim that was added', news.join('|') === [
    'Piano Grade 4: a step is done. Pick my three pieces with my teacher', 'Chess: puzzles and games: 25 games played!', 'Violin Grade 1: a step is done. Play five tunes from my book. You worked hard on the slow tune.',
  ].join('|'), news.join('|'));
  check(tag + 'steps bring no coins', (await page.locator('.fx-row .coin, .fx-big__total').count()) === 0 && (await L.wallet(page)).balance === coins);
  await L.checkLayout(page, tag + 'the news of his steps');
  await L.shot(page, tag + 'goals-news');
  await L.clearMoment(page);
  await page.waitForTimeout(300);
  const card = await page.locator('#td-goals .td-goals__next').allInnerTexts();
  check(tag + 'and Today shows the new next steps', card.join('|') === 'First piece: play all the notes|Play a scale with a steady bow|7 puzzles this week|Ride to the gate and back|1 more time this week', card.join('|'));
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(700);
  check(tag + 'it is not told again', (await page.locator('#td-delivery, .fx-moment').count()) === 0);
  await go(page, '#/coins');
  check(tag + 'his coin history has no lines about steps', !/step is done/.test(await L.words(page)));

  await go(page, '#/today');
  check(tag + 'Today says what the chess goal has so far', /So far: 25 games/.test(await words(page, '#td-goals [data-goal="g-chess"]')), await words(page, '#td-goals'));

  // ---- The last step ----
  await page.evaluate(async () => {
    const g = await import('./js/goals.js');
    const bike = window.ltApp.state.goals.list.find((x) => x.name === 'Ride without stabilisers');
    window.ltApp.commit((s) => g.tickStep(s, { goalId: bike.id, stepId: bike.steps[0].id, now: window.ltApp.now() }));
  });
  await go(page, '#/today');
  await page.waitForTimeout(900);
  await L.clearMoment(page);
  await go(page, '#/goals');
  check(tag + 'a goal with every step done says so', /Every step is done\. You did it!/.test(await words(page, '#gl-finished-' + ride.id)) && (await words(page, `#gl-${ride.id} .gl-goal__count`)) === '1 of 1');
  check(tag + 'your words stand under the step on his page', (await words(page, '#gl-g-violin .gl-step__note')) === 'You worked hard on the slow tune.');
  check(tag + 'his page shows the chess numbers as bars', /25 of 100\. Next: 30\./.test(await words(page, '#gl-meter-g-chess-games')) && /The first 50 puzzles come next\./.test(await words(page, '#gl-meter-g-chess-puzzles')));
  await L.checkLayout(page, tag + 'his goals with the chess bars');
  await go(page, '#/today');
  check(tag + 'and is off the card on Today', (await page.locator(`#td-goals [data-goal="${ride.id}"]`).count()) === 0 && (await page.locator('#td-goals .td-goals__item').count()) === 4);
  await L.checkInvariants(page, tag + 'a grown-up and his goals');
  await context.close();
  return problems;
}

/** The chess goal counts by itself: the puzzles he solved and the games he played, as his Lichess page shows them day by day. */
async function lichess(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(TUE, '16:00') }));
  const asked = [];
  let up = true;
  const day = (d, win, games) => ({ interval: { start: Date.parse(d + 'T00:00:00Z'), end: Date.parse(d + 'T00:00:00Z') + 864e5 }, puzzles: { score: { win, loss: 2, draw: 0 } }, games });
  const one = { win: 1, loss: 0, draw: 0 };
  // Seven days, as Lichess tells them: two of this year, and one of last year that must not be counted.
  const activity = [day(TUE, 25, { rapid: one }), day(MON, 40, { rapid: { win: 1, loss: 1, draw: 0 }, blitz: { win: 5, loss: 0, draw: 0 } }), day('2026-12-30', 50, { classical: one })];
  await context.route('https://lichess.org/**', (route) => {
    asked.push(new URL(route.request().url()).pathname);
    if (!up) return route.abort();
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(activity) });
  });
  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + " rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now }); rules.markDelivered(state);" });
  await page.waitForFunction(() => !!window.ltApp.state.goals.lichess, null, { timeout: 9000 });
  await page.waitForTimeout(600);
  await L.clearMoment(page);
  await go(page, '#/goals');
  check('the chess goal counts the puzzles he solved and the games he played this year', /65 of 9,000\. Next: 500\./.test(await words(page, '#gl-meter-g-chess-puzzles'))
    && /3 of 350\. Next: 25\./.test(await words(page, '#gl-meter-g-chess-games')), await words(page, '#gl-g-chess'));
  check('and the week has its own number', (await words(page, '#gl-week-g-chess-puzzles')) === 'This week: 65 of 175.' && (await words(page, '#gl-week-g-chess-games')) === 'This week: 3 of 7.');
  check('and says where the numbers come from', /The app counts these by itself, from Lichess\. A puzzle counts when you get it right\./.test(await words(page, '#gl-counts-g-chess')));
  check('only his name was sent, to one page of Lichess', asked.length > 0 && asked.every((p) => p === '/api/user/knight_rider/activity'), asked.join(' '));
  await L.checkLayout(page, 'the chess goal with numbers');
  await L.shot(page, 'goals-chess', true);
  await go(page, '#/today');
  check('Today says what he has so far', /So far: 65 puzzles and 3 games/.test(await words(page, '#td-goals [data-goal="g-chess"]')) && (await page.locator('#td-goals [data-goal="g-chess"] .td-goals__next').innerText()) === '110 more puzzles and 4 more games this week');
  // "Check Lichess now": he does not have to wait for the next look.
  check('Today shows the puzzles of today that Lichess told, and only a way to type them', /^♟️ ?Puzzles today ?25 puzzles\. Done for today! ?I solved puzzles today$/.test(await words(page, '#td-puzzles'))
    && (await page.locator('a[href*="lichess"]').count()) === 0, await words(page, '#td-puzzles'));
  await go(page, '#/goals');
  const before = asked.length;
  await page.click('#gl-lichess-check');
  await page.waitForFunction(() => /Lichess is checked/.test((document.querySelector('.toast-stack') || {}).innerText || ''), null, { timeout: 8000 });
  check('"Check Lichess now" under the chess goal asks at once and says so', asked.length === before + 1 && /Lichess was checked just now\./.test(await words(page, '#gl-lichess-status'))
    && (await page.locator('a[href*="lichess"]').count()) === 0);
  await go(page, '#/today');
  // The test's clock jumps, and a jump is one tick of the app's minute: each jump is one chance to look.
  const n = asked.length;
  await L.forward(page, 5 * 60000, 300);
  await L.forward(page, 5 * 60000, 300);
  check('it does not ask Lichess every minute', asked.length === n, String(asked.length - n));
  await L.forward(page, 6 * 60000, 400);
  check('but again after a quarter of an hour', asked.length === n + 1, String(asked.length - n));
  // He solves more: the next look brings it in, and a tenth that is passed is news.
  activity[0] = day(TUE, 470, { rapid: one });
  await L.forward(page, 16 * 60000, 600);
  await page.waitForTimeout(600);
  const news = (await page.locator('.fx-row__title').allInnerTexts()).map(flat);
  check('a round number on the way is news', news.includes('Chess: puzzles and games: 500 puzzles solved!'), news.join('|'));
  await L.clearMoment(page);
  check('and the card moves on: the puzzles of this week are done', (await page.locator('#td-goals [data-goal="g-chess"] .td-goals__next').innerText()) === '4 more games this week');
  await L.unlock(page, '#/parent/goals');
  await page.waitForTimeout(300);
  check('a grown-up sees where the numbers come from', /Puzzles solved: 510 of 9,000 this year/.test(await words(page, '#goal-g-chess')) && /510 from Lichess/.test(await words(page, '#goal-g-chess'))
    && !/His Lichess name is not filled in yet/.test(await words(page, '#goal-g-chess')));
  // ---- A game that should not count is taken out, and stays out ----
  const balance = (await L.wallet(page)).balance;
  check('the recent games are listed one by one, and folded away at first', (await page.locator('#goal-games').getAttribute('open')) === null && (await page.locator('#goal-games .pa-games').count()) === 3);
  await L.openFold(page, 'goal-games');
  await page.waitForTimeout(200);
  const gameRows = async () => (await page.locator('#goal-games .pa-goalstep').allInnerTexts()).map(flat);
  check('each with its day, kind and result', (await gameRows()).join('|') === 'Rapid game, won Remove|Rapid game, won Remove|Rapid game, lost Remove|Classical game, won Remove'
    && (await page.locator('.pa-games').evaluateAll((els) => els.map((e) => e.dataset.day).join())) === `${TUE},${MON},2026-12-30`, (await gameRows()).join('|'));
  await L.checkLayout(page, 'the recent games');
  await L.shot(page, 'goals-games', true);
  await page.click('.pa-games[data-day="2027-01-04"] [data-game="rl"] button');
  await page.waitForTimeout(300);
  check('removing asks first; with another game on that day there is nothing to say about coins', /Rapid game, lost, Mon 4 Jan/.test(await L.words(page)) && (await page.locator('#game-paid, #game-remove-coins').count()) === 0);
  await page.click('#game-remove-no');
  await page.waitForTimeout(300);
  check('Cancel changes nothing', (await goal(page, 'g-chess')).meters[1].have === 3);
  await page.click('.pa-games[data-day="2027-01-04"] [data-game="rl"] button');
  await page.waitForTimeout(300);
  await twice(page, '#game-remove-yes');
  check('a removed game no longer counts, its line says so, and the list stays open', (await goal(page, 'g-chess')).meters[1].have === 2 && /Games played: 2 of 350 this year/.test(await words(page, '#goal-g-chess'))
    && (await gameRows()).includes('Rapid game, lost Removed: not counted Put back') && (await page.locator('#goal-games').getAttribute('open')) !== null && (await page.locator('.sheet').count()) === 0
    && (await words(page, '#goal-games-gone')) === '1 game removed.', (await gameRows()).join('|'));
  const looks = asked.length;
  await page.click('#pa-lichess-check');
  await page.waitForFunction(() => /Lichess is checked/.test((document.querySelector('.toast-stack') || {}).innerText || ''), null, { timeout: 8000 });
  await page.waitForTimeout(300);
  check('Lichess is asked again and tells it again: it stays out', asked.length === looks + 1 && (await goal(page, 'g-chess')).meters[1].have === 2 && (await gameRows()).filter((t) => /Put back/.test(t)).length === 1);
  // The only game of today ticked his chess card: then the coins can go back with it.
  await page.click('.pa-games[data-day="2027-01-05"] [data-game="rw"] button');
  await page.waitForTimeout(300);
  check('the only game of a day that ticked his card: the coins can go back too', /It is the only game of that day, and it ticked "Play a game of chess" for 10 coins/.test(await words(page, '#game-paid')), await words(page, '.sheet'));
  await L.checkLayout(page, 'removing a game that paid coins');
  await L.shot(page, 'goals-game-remove');
  await page.click('#game-remove-coins');
  await page.waitForTimeout(500);
  check('then the game and its coins are gone', (await goal(page, 'g-chess')).meters[1].have === 1 && (await L.wallet(page)).balance === balance - 10, String((await L.wallet(page)).balance - balance));
  await page.click('#pa-lichess-check');
  await page.waitForTimeout(900);
  check('and Lichess does not tick the card again', (await L.wallet(page)).balance === balance - 10 && !((await L.state(page)).days[TUE].ticks.chess || []).length);
  await twice(page, '.pa-games[data-day="2027-01-05"] [data-game="rw"] button');
  check('"Put back" counts it again, and two fast taps do not remove it once more', (await goal(page, 'g-chess')).meters[1].have === 2 && (await page.locator('.sheet').count()) === 0);
  await page.click('.pa-games[data-day="2027-01-04"] [data-game="rl"] button');
  await page.waitForTimeout(400);
  check('all put back: everything counts as before', (await goal(page, 'g-chess')).meters[1].have === 3 && (await page.evaluate(() => 'removed' in window.ltApp.state.goals)) === false);
  await page.click('#count-by-g-chess-puzzles');
  await page.waitForTimeout(300);
  await page.fill('#count-by', '15');
  await page.click('#count-save');
  await page.waitForTimeout(300);
  check('and about how many a day he really does', /Lately about 80 a day\./.test(await words(page, '#goal-g-chess')), await words(page, '#goal-g-chess'));
  check('and adds puzzles from a book on top', /Puzzles solved: 525 of 9,000 this year/.test(await words(page, '#goal-g-chess')) && /510 from Lichess, 15 added by hand/.test(await words(page, '#goal-g-chess')));
  // The month before the app began: Lichess told only its last days, so a grown-up types what he really did.
  check('the look-back at December shows what was counted', /His look-back at December: 50 puzzles and 1 game\./.test(await words(page, '#month-row')), await words(page, '#month-row'));
  await page.click('#month-by-hand');
  await page.waitForTimeout(300);
  check('its numbers can be typed', (await page.inputValue('#month-puzzles')) === '50' && (await page.inputValue('#month-games')) === '1' && (await page.locator('#month-clear').count()) === 0);
  await L.checkLayout(page, 'typing a month by hand');
  await L.shot(page, 'goals-month-by-hand');
  await page.fill('#month-puzzles', '-3');
  await page.click('#month-save');
  await page.waitForTimeout(200);
  check('a number that makes no sense is not taken', /Type whole numbers from 0 to/.test(await words(page, '#month-error')) && (await page.locator('.sheet').count()) === 1);
  await page.fill('#month-puzzles', '920');
  await page.click('#month-save');
  await page.waitForTimeout(300);
  check('920 puzzles in December are kept, and this year is not touched', /His look-back at December: 920 puzzles and 1 game, typed by hand\./.test(await words(page, '#month-row'))
    && /Puzzles solved: 525 of 9,000 this year/.test(await words(page, '#goal-g-chess')) && (await page.locator('.sheet').count()) === 0, await words(page, '#month-row'));
  // Day by day on the Week page: what he really earned and did.
  await go(page, '#/parent/week');
  await L.openFold(page, 'wk-days');
  await page.waitForTimeout(200);
  const rows = await page.locator('#wk-days-body tbody tr').count();
  check('Week shows day by day what he earned and did', rows === 2 && /^Tue 5 Jan ?\d+ ?470 ?1 ?0$/.test(flat((await page.locator('#wk-days-body tr[data-day="2027-01-05"]').innerText()).replace(/\t/g, ' ')))
    && /^About \d+ coins a day, 255 puzzles and 2 games a day, over these 2 days\.$/.test(await words(page, '#wk-days-mean')), `${rows} ${await words(page, '#wk-days-body')}`);
  await L.checkLayout(page, 'Week, day by day');
  await L.shot(page, 'week-days');
  up = false;
  await L.jumpTo(page, L.at('2027-01-06', '16:00'));
  await page.waitForTimeout(800);
  await go(page, '#/today');
  await L.clearMoment(page);
  await go(page, '#/goals');
  check('his page says what he did in December, with the typed number', /^📅 ?December ?In December: 920 puzzles solved and 1 game played\.$/.test(await words(page, '#gl-month')), await words(page, '#gl-month'));
  await page.click('#gl-lichess-check');
  await page.waitForFunction(() => /Lichess could not be reached/.test((document.querySelector('.toast-stack') || {}).innerText || ''), null, { timeout: 8000 });
  check('when Lichess cannot be reached, the button says so in plain words', /Lichess could not be reached\. Your puzzles and games will be counted later\./.test(await words(page, '#gl-lichess-status')));
  check('when Lichess does not answer, what was counted stays', /525 of 9,000\. Next: 1,000\./.test(await words(page, '#gl-meter-g-chess-puzzles')), await words(page, '#gl-meter-g-chess-puzzles'));
  // He has reached a number (a small one that a grown-up typed): he can still pick a bigger one himself.
  await page.evaluate(async () => {
    const g = await import('./js/goals.js');
    window.ltApp.commit((st) => g.saveGoal(st, { goalId: 'g-chess', patch: { count: { puzzles: 500, games: 350 } }, now: window.ltApp.now() }));
  });
  await go(page, '#/today');
  await page.waitForTimeout(700);
  await L.clearMoment(page);
  await go(page, '#/goals');
  check('a number he has reached says so, and he can still pick a bigger one', /500 puzzles solved\. You reached your number! ?I solved puzzles today ?Pick how many a day$/.test(await words(page, '#gl-meter-g-chess-puzzles')), await words(page, '#gl-meter-g-chess-puzzles'));
  await page.click('#gl-pace-g-chess-puzzles');
  await page.waitForTimeout(350);
  check('no choice is marked as his while the number is another one', (await page.locator('.gl-pace[aria-pressed="true"]').count()) === 0);
  await page.click('#gl-pace-pick-30');
  await page.waitForTimeout(400);
  check('and then the bar goes on towards it', /about 30 a day ?525 of 11,000\. Next: 1,000\./.test(await words(page, '#gl-meter-g-chess-puzzles')), await words(page, '#gl-meter-g-chess-puzzles'));
  await L.checkInvariants(page, 'the chess goal');
  await context.close();
  return ours(problems);
}

/** An app in use when the goals came in. */
async function update(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at(TUE, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45') });
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('louis-task:v1'));
    s.shop.set = 20;
    delete s.goals;
    s.tasks = s.tasks.filter((t) => t.id !== 'swim');               // that card came with the swimming goal
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(600);
  const v = await view(page);
  check('the update: the ready-made goals are there', v.goals.map((g) => `${g.name} ${g.done}/${g.total}`).join('|') === 'Piano Grade 4 0/10|Violin Grade 1 1/10|Chess: puzzles and games 0/0|Swimming: twice a week 0/0' && v.year === 2027, JSON.stringify(v.goals.map((g) => g.name)));
  check('the update: nothing had to be repaired, and nothing old is announced', (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0 && (await page.locator('#td-delivery, .fx-moment').count()) === 0);
  check('the update: they are on Today', (await page.locator('#td-goals .td-goals__item').count()) === 4);
  check('the update: and the card "Go swimming" is on, on the Fun shelf', (await page.locator('#td-fun-swim').count()) === 1 && (await L.state(page)).tasks.find((t) => t.id === 'swim').active === true);
  await page.reload();
  await L.ready(page);
  check('the update: once', (await view(page)).goals.length === 4);
  // For a few days the ready-made chess goal was a rating in steps of 50: it becomes the goal that counts.
  await page.evaluate(() => {
    const s = JSON.parse(JSON.stringify(window.ltApp.state));          // as the app has it now, with the goals
    s.shop.set = 21;
    const chess = s.goals.list.find((g) => g.id === 'g-chess');
    delete chess.count;
    Object.assign(chess, { name: 'Chess rating 1300', ladder: true, steps: [850, 900, 950, 1000, 1050, 1100, 1150, 1200, 1250, 1300].map((n, i) => ({ id: 's' + (i + 1), text: 'Reach ' + n, order: i + 1, doneOn: i < 2 ? '2027-01-04' : null })) });
    s.goals.lichess = { for: 'knight_rider', games: 4, puzzles: 9, on: '2027-01-04' };
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(500);
  const chess = await goal(page, 'g-chess');
  check('the update: the chess goal that was a rating now counts by itself', chess.name === 'Chess: puzzles and games' && chess.total === 0 && chess.meters.map((m) => m.to).join() === '9000,350'
    && (await view(page)).goals.length === 4 && (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0, JSON.stringify(chess).slice(0, 200));
  check('the update: and Today shows it', (await page.locator('#td-goals [data-goal="g-chess"] .td-goals__next').innerText()) === '175 puzzles and 7 games this week');
  // For a few hours its numbers were 1,000 puzzles and 200 games: they become the round numbers of a pace a day.
  // And there was no swimming yet: neither the goal nor its card.
  await page.evaluate(() => {
    const s = JSON.parse(JSON.stringify(window.ltApp.state));
    s.shop.set = 22;
    s.goals.list = s.goals.list.filter((g) => g.id !== 'g-swim');
    s.tasks = s.tasks.filter((t) => t.id !== 'swim');
    s.goals.list.find((g) => g.id === 'g-chess').count = { puzzles: { to: 1000, told: 0, by: 0 }, games: { to: 200, told: 0, by: 4 } };
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(500);
  const paced = await goal(page, 'g-chess');
  check('the update: 1,000 puzzles and 200 games become 9,000 and 350, and what was added by hand stays', paced.meters.map((m) => `${m.to}/${m.have}`).join() === '9000/0,350/4'
    && (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0, JSON.stringify(paced.meters));
  const joined = await view(page);
  check('the update: swimming twice a week joins the goals that are there, with its card on the Fun shelf', joined.goals.map((g) => g.id).join() === 'g-piano,g-violin,g-chess,g-swim'
    && joined.goals[3].taskId === 'swim' && joined.goals[3].meters[0].to === 100 && (await page.locator('#td-fun-swim').count()) === 1
    && (await page.locator('#td-goals [data-goal="g-swim"] .td-goals__next').innerText()) === '2 times this week' && (await page.locator('#td-delivery, .fx-moment').count()) === 0, joined.goals.map((g) => g.id).join());
  await page.reload();
  await L.ready(page);
  check('the update: and that happens once', (await view(page)).goals.length === 4 && (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0);
  await L.checkInvariants(page, 'the update');
  await context.close();
  return problems;
}

/** A new month: he is told once what he did in the month before, and his page keeps it. */
async function month(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at('2027-02-01', '16:00') }));
  await L.seed(page, {
    start: L.at(MON, '06:45'),
    build: READY + " rules.tick(state, now); kit.must(g.tickStep(state, { goalId: 'g-piano', stepId: 's1', now })); kit.must(rules.completeTask(state, { taskId: 'swim', now })); rules.markDelivered(state);",
  });
  await page.waitForTimeout(700);
  if (await page.locator('#td-delivery').count()) await page.click('#td-delivery');
  await page.waitForTimeout(500);
  const news = (await page.locator('.fx-row__title').allInnerTexts()).map(flat);
  check('a new month: he is told what he did in the month before', news.join('|') === 'In January: Go swimming once and 2 steps done.', news.join('|'));
  await L.checkLayout(page, 'the news of the month');
  await L.clearMoment(page);
  await go(page, '#/goals');
  check('and his goals page keeps it', /^📅 ?January ?In January: Go swimming once and 2 steps done\.$/.test(await words(page, '#gl-month')), await words(page, '#gl-month'));
  await L.checkLayout(page, 'his goals with last month');
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(700);
  check('it is told once', (await page.locator('#td-delivery, .fx-moment').count()) === 0);
  await L.checkInvariants(page, 'the month');
  await context.close();
  return problems;
}

/** Two weeks after his goals arrived, and then every three months: a goal talk on a grown-up's Home. */
async function talk(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at('2027-01-14', '18:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + " kit.doTask(state, 'piano', '2027-01-04', '16:00', 'solo'); rules.markDelivered(state);" });
  await L.clearMoment(page);
  await L.unlock(page, '#/parent');
  await page.waitForTimeout(300);
  check('the goal talk is not there before two weeks have gone', (await page.locator('#home-talk').count()) === 0 && (await page.locator('#home-goals').count()) === 1);
  await L.jumpTo(page, L.at('2027-01-15', '18:00'));
  await page.waitForTimeout(500);
  await L.unlock(page, '#/parent');
  await page.waitForTimeout(400);
  const lines = (await page.locator('#home-talk-lines li').allInnerTexts()).map(flat);
  check('after two weeks Home suggests a goal talk, with what he really did', lines.length === 4 && /^🎹 ?Piano Grade 4: 0 of 10 steps done\. "Play piano" 1 time in the last two weeks\. His number is 5 a week\.$/.test(lines[0])
    && /Swimming: twice a week: Not ticked in the last two weeks\. The plan is 2 a week\./.test(lines[3]) && /^🎻 ?Violin Grade 1: 1 of 10 steps done\. "Play violin" was not ticked in the last two weeks\./.test(lines[1])
    && /Chess: puzzles and games: No puzzles counted yet\. No games counted yet\.$/.test(lines[2]) && /Time for a goal talk with Sam/.test(await words(page, '#home-talk'))
    && (await page.locator('#home-talk-ask li').count()) === 3, lines.join(' | '));
  await L.checkLayout(page, 'Home with the goal talk');
  await L.shot(page, 'goal-talk', true);
  await page.click('#home-talk-later');
  await page.waitForTimeout(400);
  check('"Not now" puts it off for a week', (await page.locator('#home-talk').count()) === 0 && (await L.state(page)).goals.talk === '2027-01-22');
  await L.jumpTo(page, L.at('2027-01-22', '18:00'));
  await page.waitForTimeout(500);
  await L.unlock(page, '#/parent');
  await page.waitForTimeout(400);
  check('a week later it is back', (await page.locator('#home-talk').count()) === 1);
  await twice(page, '#home-talk-done');
  check('"We talked": the next one comes in three months, and two fast taps do nothing else', (await page.locator('#home-talk').count()) === 0 && (await L.state(page)).goals.talk === '2027-04-23'
    && (await L.route(page)) === 'parent' && (await page.locator('.sheet').count()) === 0);
  await L.checkInvariants(page, 'the goal talk');
  await context.close();
  return problems;
}

/** A week in which every number is reached. */
async function fullWeek(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at('2027-01-08', '18:00') }));
  await L.seed(page, {
    start: L.at(MON, '06:45'),
    build: READY + ` rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now });
      for (let i = 0; i < 5; i += 1) { const day = time.addDays('2027-01-04', i); rules.tick(state, kit.at(day, '07:00')); kit.doTask(state, 'piano', day, '16:00', 'solo'); kit.doTask(state, 'violin', day, '16:30', 'solo');
        if (i < 2) kit.must(rules.completeTask(state, { taskId: 'swim', now: kit.at(day, '17:00') })); }
      kit.must(g.countLichess(state, { names: ['knight_rider'], byDay: { '2027-01-04': { games: 4, solved: 100 }, '2027-01-05': { games: 3, solved: 80 } }, now: kit.at('2027-01-08', '17:30') }));
      rules.markDelivered(state);`,
  });
  await context.route('https://lichess.org/**', (route) => route.abort());
  const said = (await page.locator('.toast').allInnerTexts()).map(flat);
  check('a week in which everything is done is cheered where he first sees it: on Today', (await page.locator('#td-goals .td-goals__item.is-cheer').count()) === 4
    && said.includes('Everything is done this week. What a week!') && (await page.locator('.td-hero .monster.is-hop').count()) === 1, said.join(' | '));
  await L.clearMoment(page);
  await go(page, '#/goals');
  const rows = (await page.locator('#gl-thisweek .gl-week__row').allInnerTexts()).map(flat);
  check('and is not cheered a second time here', (await page.locator('.is-cheer').count()) === 0);
  check('a week with every number reached says so at the top of his page', /Everything is done this week\. What a week!/.test(await words(page, '#gl-week-all')) && rows.join('|') === [
    '🎹 Play piano 5 times. Done!', '🎻 Play violin 5 times. Done!', '♟️ Puzzles solved 180 puzzles. Done!', '♟️ Games played 7 games. Done!', '🏊 Go swimming 2 times. Done!',
  ].join('|'), rows.join('|'));
  await L.checkLayout(page, 'his goals with a full week');
  await L.shot(page, 'goals-full-week', true);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '30px'; });
  await page.waitForTimeout(150);
  await L.checkLayout(page, 'his week at a glance in very large text');
  await L.checkInvariants(page, 'a full week');
  await context.close();
  return ours(problems);
}

/** A grown-up's phone and his iPad. */
async function twoDevices(browser) {
  const hub = makeHub();
  const time = L.at(TUE, '18:00');
  const ipad = await L.open(browser, { ...L.TABLET, time, hub: hub.route });
  const phone = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  const syncNow = (page) => page.evaluate(() => window.ltApp.sync.now());
  await L.seed(ipad.page, { start: L.at(MON, '06:45'), build: READY + ' rules.markDelivered(state);' });
  await L.clearMoment(ipad.page);
  await L.unlock(ipad.page, '#/parent/settings');
  await ipad.page.click('#set-sync-start');
  await ipad.page.fill('#sync-key', KEY);
  await ipad.page.waitForTimeout(80);
  await ipad.page.click('#sync-connect');
  await ipad.page.waitForSelector('#sync-status', { timeout: 9000 });
  // The phone starts empty and takes everything from the shared copy.
  await L.goto(phone.page, '#/setup');
  await phone.page.fill('#su-pin-new', '1357');
  await phone.page.fill('#su-pin-again', '1357');
  await phone.page.fill('#su-pin-word', 'teapot');
  await phone.page.click('#su-connect');
  await phone.page.fill('#sync-key', KEY);
  await phone.page.click('#sync-connect');
  await phone.page.waitForFunction(() => window.ltApp.state && window.ltApp.state.meta.setupDone && window.ltApp.state.goals.list.length === 4, null, { timeout: 12000 });
  await phone.page.waitForTimeout(500);
  await L.clearMoment(phone.page);
  check('two devices: the phone gets his goals from the shared copy', (await view(phone.page)).goals.length === 4);

  await go(ipad.page, '#/goals');
  await ipad.page.click('#gl-plan-pick');
  await ipad.page.waitForTimeout(300);
  await ipad.page.click('#gl-plan-help');
  await ipad.page.waitForTimeout(300);
  if (await phone.page.evaluate(() => window.ltApp.parent.unlocked)) await go(phone.page, '#/parent');     // still open after the setup
  else await L.unlock(phone.page, '#/parent', '1357');
  await phone.page.waitForTimeout(300);
  await phone.page.click('#home-goal-done-g-violin');
  await phone.page.waitForTimeout(300);
  for (let i = 0; i < 2; i += 1) for (const d of [phone, ipad]) await syncNow(d.page);
  await ipad.page.waitForTimeout(400);
  await go(ipad.page, '#/today');
  await ipad.page.waitForTimeout(900);
  // A grown-up had this iPad in their hands today (to switch sync on), so the news waits as a card.
  if (await ipad.page.locator('#td-delivery').count()) await ipad.page.click('#td-delivery');
  await ipad.page.waitForTimeout(500);
  const news = (await ipad.page.locator('.fx-row__title').allInnerTexts()).map(flat);
  check('two devices: a step ticked on the phone is news on his iPad', news.join('|') === 'Violin Grade 1: a step is done. Play five tunes from my book', news.join('|'));
  await L.clearMoment(ipad.page);
  for (let i = 0; i < 2; i += 1) for (const d of [ipad, phone]) await syncNow(d.page);
  await go(phone.page, '#/parent/goals');
  check('two devices: the plan he picked on the iPad shows on the phone', /If it is too hard, then I ask for help with one bit\./.test(await words(phone.page, '#goals-plan')));
  const same = await Promise.all([ipad, phone].map((d) => d.page.evaluate(async () => {
    const m = await import('./js/merge.js');
    return m.stable(m.sharedOf(window.ltApp.state).goals);
  })));
  check('two devices: both have exactly the same goals', same[0] === same[1]);
  // He ticks "Go swimming" on his iPad, and a grown-up adds the swim of yesterday on the phone: both count.
  await go(ipad.page, '#/today');
  await ipad.page.click('#td-fun-swim');
  await ipad.page.click('.sheet #td-done-fun');
  await ipad.page.waitForTimeout(600);
  await L.clearMoment(ipad.page);
  await phone.page.click('#count-by-g-swim-times');
  await phone.page.waitForTimeout(300);
  await phone.page.click('#count-save');
  await phone.page.waitForTimeout(300);
  for (let i = 0; i < 2; i += 1) for (const d of [ipad, phone]) await syncNow(d.page);
  await ipad.page.waitForTimeout(400);
  const swims = await Promise.all([ipad, phone].map(async (d) => (await goal(d.page, 'g-swim')).meters.map((m) => `${m.have}=${m.auto}+${m.by} week ${m.week.have}/${m.week.to}`).join()));
  check('two devices: his tick and a swim added by hand both count, on both', swims[0] === '2=1+1 week 2/2' && swims[1] === swims[0], swims.join(' | '));
  await go(ipad.page, '#/today');
  await ipad.page.waitForTimeout(500);
  check('two devices: and his iPad says that this week is done, without any news about it', (await ipad.page.locator('#td-goals [data-goal="g-swim"] .td-goals__next').innerText()) === '2 times this week: done!'
    && (await ipad.page.locator('#td-delivery, .fx-moment').count()) === 0);
  await go(phone.page, '#/parent/goals');
  check('two devices: the phone shows the same', /Go swimming: 2 of 100 this year/.test(await words(phone.page, '#goal-g-swim')) && /This week: 2 of 2\. 1 from his ticks, 1 added by hand\./.test(await words(phone.page, '#goal-g-swim')),
    await words(phone.page, '#goal-g-swim'));
  for (const d of [ipad, phone]) await L.checkInvariants(d.page, 'two devices and his goals');
  const problems = [ipad, phone].flatMap((d) => ours(d.problems));
  for (const d of [ipad, phone]) await d.context.close();
  return problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([
    child(browser, L.PHONE, 'phone: '), child(browser, L.TABLET, 'tablet: '),
    grownup(browser, L.PHONE, 'phone: '), grownup(browser, { width: 820, height: 1180 }, 'iPad: '),
    lichess(browser), update(browser), twoDevices(browser), month(browser), talk(browser), fullWeek(browser),
  ])).flat();
  await L.finish(browser, problems);
});
