// His goals for the year: the card on Today, his own page (paths, what he did, his plan, a goal of his own), a grown-up
// ticking and changing steps, the news he gets, the totals from Lichess, an app that is updated, and two devices.
//   node tests/e2e/goals.cjs [http://127.0.0.1:9331/]
'use strict';

const L = require('./lib.cjs');
const { check, makeHub, KEY } = L;

const MON = '2027-01-04';
const TUE = '2027-01-05';
const READY = "const g = await import('./js/goals.js'); g.seedGoals(state);";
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
  check(tag + 'Today shows the next step of each goal, and nothing else of them', card.join('|') === 'Pick my three pieces with my teacher|Play five tunes from my book|Reach 850'
    && /My 2027 goals/.test(await words(page, '#td-goals')) && /Violin Grade 1: step 2 of 10/.test(await words(page, '#td-goals')), card.join('|'));
  await L.checkLayout(page, tag + 'Today with his goals');
  await L.shot(page, tag + 'goals-today', true);
  await page.click('#td-goals');
  await page.waitForFunction(() => window.ltApp.route.name === 'goals');
  await page.waitForTimeout(250);

  // ---- The paths ----
  check(tag + 'his page has the three paths', (await page.locator('.gl-goal').count()) === 3 && (await page.locator('#gl-g-piano .gl-step').count()) === 10
    && (await page.locator('.topbar__title').innerText()) === 'My 2027 goals');
  check(tag + 'each path marks what is done and what is next', (await page.locator('#gl-g-violin .gl-step.is-done').count()) === 1
    && (await page.locator('#gl-g-violin .gl-step.is-next .gl-step__text').innerText()) === 'Play five tunes from my book'
    && (await page.locator('.gl-step.is-next').count()) === 3 && (await words(page, '#gl-g-violin .gl-goal__count')) === '1 of 10'
    && (await words(page, '#gl-g-piano .gl-goal__count')) === '10 steps');
  const did = await words(page, '#gl-did-g-piano');
  check(tag + 'with nothing done yet it shows no zero', /Every time you tick "Play piano", it is counted here\./.test(did) && !/\b0\b/.test(await L.words(page)), did);
  check(tag + 'no step can be ticked from his page', (await page.locator('.gl-goal button, .gl-goal input').count()) === 0);
  await L.checkLayout(page, tag + 'his goals');
  await L.shot(page, tag + 'goals', true);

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
  check(tag + 'a task he ticks is counted beside its goal', (await words(page, '#gl-did-g-piano')) === 'Play piano: once this year, once this week.', await words(page, '#gl-did-g-piano'));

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
  check(tag + 'a goal needs a name', (await page.locator('.sheet').count()) === 1 && (await view(page)).goals.length === 3);
  await page.fill('#gl-own-name', 'Swim 25 metres');
  await page.click('.sheet .pick-grid__btn[data-value="🏊"]');
  await twice(page, '#gl-own-save');
  const mine = await goal(page, 'Swim 25 metres');
  check(tag + 'two fast taps add one goal, his own, with his picture', (await view(page)).goals.length === 4 && mine.by === 'child' && mine.icon === '🏊' && mine.total === 0
    && (await page.locator('.sheet').count()) === 0);
  check(tag + 'it says that a grown-up will help with the steps', /My own goal/.test(await words(page, '#gl-' + mine.id)) && /A grown-up will help you pick the first steps/.test(await words(page, '#gl-' + mine.id)));
  await go(page, '#/today');
  check(tag + 'a goal without steps is not on Today yet', (await page.locator('#td-goals .td-goals__item').count()) === 3);
  await go(page, '#/goals');
  await page.click('#gl-off-' + mine.id);
  await page.waitForTimeout(300);
  check(tag + 'a slip of the finger he can take off himself', (await view(page)).goals.length === 3);
  await page.click('#gl-own');
  await page.fill('#gl-own-name', 'Swim 25 metres');
  await page.click('#gl-own-save');
  await page.waitForTimeout(400);

  // ---- Very large text, and the app closed and opened ----
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '30px'; });
  await page.waitForTimeout(150);
  await L.checkLayout(page, tag + 'his goals in very large text');
  await go(page, '#/today');
  await L.checkLayout(page, tag + 'Today with his goals in very large text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  const kept = await view(page);
  check(tag + 'all of it is kept', kept.goals.length === 4 && kept.plan === 'If my fingers hurt, then I play the slow piece.' && kept.goals[0].times.year === 1
    && (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0);
  await L.checkInvariants(page, tag + 'his goals');
  await context.close();
  return problems;
}

/** A grown-up ticks and changes steps, and he is told. */
async function grownup(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(TUE, '18:00') }));
  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + " g.addGoal(state, { name: 'Ride my bike', icon: '🚲', by: 'child', now }); rules.markDelivered(state);" });
  await L.clearMoment(page);
  const coins = (await L.wallet(page)).balance;

  // ---- Home: the next step of each, one tap to tick it ----
  await L.unlock(page, '#/parent');
  await page.waitForTimeout(300);
  check(tag + 'Home shows the next step of each goal', /2027 goals for Sam/.test(await words(page, '#home-goals')) && /Next step: Pick my three pieces with my teacher/.test(await words(page, '#home-goal-g-piano'))
    && /He chose this one himself\. It has no steps yet\./.test(await words(page, '#home-goals')));
  await L.checkLayout(page, tag + 'Home with his goals');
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
  check(tag + 'the goals page lists every step with its tick', (await page.locator('.pa-goalstep').count()) === 30 && (await page.locator('.pa-goalstep__box[aria-pressed="true"]').count()) === 2
    && /Steps pay no coins/.test(await words(page, '#goals-how')));
  await L.checkLayout(page, tag + 'the goals page');
  await L.shot(page, tag + 'goals-parent', true);
  await twice(page, '#step-tick-g-chess-s4');
  check(tag + 'a rating ticks the ones before it too, and a second fast tap does not undo it', (await goal(page, 'g-chess')).done === 4 && /also ticks the ones before it/.test(await words(page, '#goal-g-chess')));
  await page.click('#step-tick-g-chess-s2');
  await page.waitForTimeout(300);
  check(tag + 'and a tick taken off takes the later ones with it', (await goal(page, 'g-chess')).done === 1);
  await page.click('#step-tick-g-violin-s2');
  await page.waitForTimeout(300);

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
  check(tag + 'a grown-up adds a goal', (await view(page)).goals.length === 5 && (await goal(page, 'Read 20 books')).by === 'parent');
  await page.click('#goal-edit-' + (await goal(page, 'Read 20 books')).id);
  await page.waitForTimeout(300);
  await page.click('#goal-remove');
  await page.waitForTimeout(300);
  check(tag + 'taking a goal off asks first', /Take "Read 20 books" off\?/.test(await L.words(page)) && (await view(page)).goals.length === 5);
  await page.click('.sheet .btn >> text=Take it off');
  await page.waitForTimeout(400);
  check(tag + 'and then it is gone, and no sheet is left open', (await view(page)).goals.length === 4 && (await page.locator('.sheet').count()) === 0);
  check(tag + 'his plan is shown to the grown-up as not picked yet', /He has not picked one yet/.test(await words(page, '#goals-plan')));

  // ---- He is told, once ----
  await go(page, '#/today');
  await page.waitForTimeout(600);
  check(tag + 'handed back, the news waits as a card', (await page.locator('#td-delivery').count()) === 1);
  await page.click('#td-delivery');
  await page.waitForTimeout(500);
  const news = (await page.locator('.fx-row__title').allInnerTexts()).map(flat);
  check(tag + 'he is told which steps are done, and of a rating put right only the one that is true', news.join('|') === [
    'Piano Grade 4: a step is done. Pick my three pieces with my teacher', 'Chess rating 1300: a step is done. Reach 850', 'Violin Grade 1: a step is done. Play five tunes from my book',
  ].join('|'), news.join('|'));
  check(tag + 'steps bring no coins', (await page.locator('.fx-row .coin, .fx-big__total').count()) === 0 && (await L.wallet(page)).balance === coins);
  await L.checkLayout(page, tag + 'the news of his steps');
  await L.shot(page, tag + 'goals-news');
  await L.clearMoment(page);
  await page.waitForTimeout(300);
  const card = await page.locator('#td-goals .td-goals__next').allInnerTexts();
  check(tag + 'and Today shows the new next steps', card.join('|') === 'First piece: play all the notes|Play a scale with a steady bow|Reach 900|Ride to the gate and back', card.join('|'));
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(700);
  check(tag + 'it is not told again', (await page.locator('#td-delivery, .fx-moment').count()) === 0);
  await go(page, '#/coins');
  check(tag + 'his coin history has no lines about steps', !/step is done/.test(await L.words(page)));

  // ---- The last step ----
  await page.evaluate(async () => {
    const g = await import('./js/goals.js');
    window.ltApp.commit((s) => g.tickStep(s, { goalId: 'g-chess', stepId: 's10', now: window.ltApp.now() }));
  });
  await go(page, '#/today');
  await page.waitForTimeout(900);
  await L.clearMoment(page);
  await go(page, '#/goals');
  check(tag + 'a goal with every step done says so, and leaves Today', /Every step is done\. You did it!/.test(await words(page, '#gl-finished-g-chess')) && (await words(page, '#gl-g-chess .gl-goal__count')) === '10 of 10');
  await go(page, '#/today');
  check(tag + 'and is off the card on Today', (await page.locator('#td-goals [data-goal="g-chess"]').count()) === 0 && (await page.locator('#td-goals .td-goals__item').count()) === 3);
  await L.checkInvariants(page, tag + 'a grown-up and his goals');
  await context.close();
  return problems;
}

/** The games and puzzles on his Lichess page, beside the chess goal. */
async function lichess(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(TUE, '16:00') }));
  const asked = [];
  let up = true;
  await context.route('https://lichess.org/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    asked.push(path);
    if (!up) return route.abort();
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (/\/activity$/.test(path)) return json([]);
    return json({ id: 'knight_rider', perfs: { rapid: { games: 41 }, classical: { games: 2 }, blitz: { games: 500 }, puzzle: { games: 1460 } } });
  });
  await L.seed(page, { start: L.at(MON, '06:45'), build: READY + " rules.saveSettings(state, { patch: { chess: 'knight_rider' }, now }); rules.markDelivered(state);" });
  await L.clearMoment(page);
  await page.waitForFunction(() => !!window.ltApp.state.goals.lichess, null, { timeout: 9000 });
  await go(page, '#/goals');
  check('the chess goal shows the games and puzzles of his Lichess page', /On Lichess so far: 43 games and 1,460 puzzles\./.test(await words(page, '#gl-did-g-chess')), await words(page, '#gl-did-g-chess'));
  check('only his name was sent, to two pages of Lichess', asked.every((p) => /^\/api\/user\/knight_rider(\/activity)?$/.test(p)) && asked.includes('/api/user/knight_rider'), asked.join(' '));
  const n = asked.filter((p) => !/activity/.test(p)).length;
  await L.forward(page, 3 * 60 * 60000, 400);
  check('it is asked once a day, not every minute', asked.filter((p) => !/activity/.test(p)).length === n, String(asked.length));
  up = false;
  await L.jumpTo(page, L.at('2027-01-06', '16:00'));
  await page.waitForTimeout(800);
  await go(page, '#/goals');
  check('when Lichess does not answer, the numbers of yesterday stay', /On Lichess so far: 43 games and 1,460 puzzles\./.test(await words(page, '#gl-did-g-chess')));
  await L.checkInvariants(page, 'Lichess totals');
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
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await page.waitForTimeout(600);
  const v = await view(page);
  check('the update: the three ready-made goals are there', v.goals.map((g) => `${g.name} ${g.done}/${g.total}`).join('|') === 'Piano Grade 4 0/10|Violin Grade 1 1/10|Chess rating 1300 0/10' && v.year === 2027, JSON.stringify(v.goals.map((g) => g.name)));
  check('the update: nothing had to be repaired, and nothing old is announced', (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0 && (await page.locator('#td-delivery, .fx-moment').count()) === 0);
  check('the update: they are on Today', (await page.locator('#td-goals .td-goals__item').count()) === 3);
  await page.reload();
  await L.ready(page);
  check('the update: once', (await view(page)).goals.length === 3);
  await L.checkInvariants(page, 'the update');
  await context.close();
  return problems;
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
  await phone.page.waitForFunction(() => window.ltApp.state && window.ltApp.state.meta.setupDone && window.ltApp.state.goals.list.length === 3, null, { timeout: 12000 });
  await phone.page.waitForTimeout(500);
  await L.clearMoment(phone.page);
  check('two devices: the phone gets his goals from the shared copy', (await view(phone.page)).goals.length === 3);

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
  for (const d of [ipad, phone]) await L.checkInvariants(d.page, 'two devices and his goals');
  const problems = [ipad, phone].flatMap((d) => ours(d.problems));
  for (const d of [ipad, phone]) await d.context.close();
  return problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([
    child(browser, L.PHONE, 'phone: '), child(browser, L.TABLET, 'tablet: '),
    grownup(browser, L.PHONE, 'phone: '), grownup(browser, { width: 820, height: 1180 }, 'iPad: '),
    lichess(browser), update(browser), twoDevices(browser),
  ])).flat();
  await L.finish(browser, problems);
});
