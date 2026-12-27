// Several children: adding one, choosing who is here, and keeping them apart, on one device and across several.
// Run: node tests/e2e/family.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check, makeHub, KEY } = L;

const TUE = '2027-01-05';
const MAIN = 'louis-task:v1';
const played = "kit.playDay(state, '2027-01-04'); rules.markDelivered(state); state.meta.lastSeenDay = '2027-01-05';";
const ours = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));     // "no connection" on purpose

const names = (page) => page.evaluate(() => window.ltApp.kids.list().map((k) => k.name).sort().join(','));
const me = (page) => page.evaluate(() => window.ltApp.state.settings.childName);
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const balances = (page) => page.evaluate(async () => {
  const rules = await import('./js/rules.js');
  return Object.fromEntries(window.ltApp.kids.list().map((k) => [k.name, rules.wallet(k.here ? window.ltApp.state : window.ltApp.kids.stateOf(k.id)).balance]));
});

/** Does something that loads the page again, and waits for the app. */
async function loads(page, act) {
  await page.evaluate(() => { window.__old = true; });
  await act();
  await page.waitForFunction(() => !window.__old && document.documentElement.dataset.started === '1' && !!document.querySelector('.page'), null, { timeout: 15000 });
  await page.waitForTimeout(120);
}
const pick = (page, name) => loads(page, () => page.click('.who-card >> text=' + name));
const swap = (page, name) => loads(page, () => page.click('.kidbar__btn >> text=' + name));
const go = async (page, hash) => {
  await page.evaluate((x) => window.ltApp.go(x), hash);
  await page.waitForTimeout(150);
};

/** The app is closed and opened again: the browser forgets what it kept only for that visit. */
async function reopen(ctx, page, hash) {
  await page.evaluate(() => { for (const k of ['louis-task:here', 'louis-task:pass', 'louis-task:preview']) sessionStorage.removeItem(k); });
  await page.goto('about:blank');
  await L.goto(page, hash || '#/');
}

/** Into the grown-up area, typing the PIN only when it is asked for. */
async function enter(page, hash, pin) {
  if (await page.evaluate(() => window.ltApp.parent.unlocked)) await go(page, hash);
  else await L.unlock(page, hash, pin);
}

async function addChild(page, name) {
  await enter(page, '#/parent/settings');
  await page.waitForSelector('#set-kids-add');
  await loads(page, () => page.click('#set-kids-add'));
  await page.fill('#su-child', name);
  for (const next of ['#su-wake', '#su-list-mine', '#su-finish']) {
    await page.click('#su-next');
    await page.waitForSelector(next);
  }
  await page.click('#su-finish');
  await page.waitForSelector('#su-done');
}

async function oneDevice(browser) {
  const ctx = await L.open(browser, { ...L.PHONE, time: L.at(TUE, '16:05') });
  const { page } = ctx;
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: played });
  await L.clearMoment(page);
  check('with one child nothing is different: no face, no row, no question', (await page.locator('.who-btn, .kidbar, .who-card').count()) === 0 && (await stored(page, MAIN + ':kids')) === null);
  await go(page, '#/who');
  check('and "Who is here?" leads to Today', (await L.route(page)) === 'today');
  const before = await stored(page, MAIN);

  // ---- Adding a child, giving up first ----
  await enter(page, '#/parent/settings');
  await loads(page, () => page.click('#set-kids-add'));
  check('the setup for one more asks for no PIN, and knows the playmate', (await page.locator('#su-pin-new').count()) === 0 && (await page.inputValue('#su-friend')) === 'Sam' && /Add a child/.test(await L.words(page)));
  await L.checkLayout(page, 'setup of one more child');
  await loads(page, () => page.click('#su-cancel'));
  check('"Cancel" goes back to the settings, with nobody added', (await L.route(page)) === 'parent/settings' && (await names(page)) === 'Sam' && (await page.evaluate(() => Object.keys(localStorage).length)) === 2);

  await addChild(page, 'Alex');
  check('the second child is ready', /Alex is ready/.test(await L.text(page, '#su-done')) && (await page.locator('#su-install').count()) === 0);
  await page.click('#su-later');
  await page.waitForSelector('.kidbar');
  check('the grown-up pages show both, and whose they are', (await names(page)) === 'Alex,Sam' && (await L.text(page, '.kidbar [aria-pressed="true"]')).trim() === 'Alex');
  await L.checkLayout(page, 'grown-ups Home with two children');
  const after = await stored(page, MAIN);
  check('the first child\'s days, coins and pet were not touched', ['days', 'ledger', 'tasks', 'shop', 'monsters', 'pet', 'settings', 'records'].every((k) => JSON.stringify(after[k]) === JSON.stringify(before[k])));

  await enter(page, '#/parent/settings');
  await loads(page, () => page.click('#set-kids-add'));
  await loads(page, () => page.click('#su-cancel'));
  check('"Cancel" goes back to the child who was open, not to the first', (await me(page)) === 'Alex' && (await L.route(page)) === 'parent/settings');
  await go(page, '#/parent');

  // ---- Grown-ups go from one to the other ----
  await page.waitForTimeout(100);
  await page.click('#home-add-open');
  await page.click('#add-quick-50');
  await page.click('#add-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const sam = (await balances(page)).Sam;
  check('coins added on Alex\'s page are Alex\'s only', (await balances(page)).Alex === 50 && sam === (await L.read(page, 'return rules.wallet(app.kids.stateOf("main")).balance;')));
  await go(page, '#/parent/week');
  await swap(page, 'Sam');
  check('going to the other child keeps the page and asks for no PIN', (await L.route(page)) === 'parent/week' && (await me(page)) === 'Sam');
  await go(page, '#/today');
  await go(page, '#/parent');
  check('but leaving for a child\'s screen locks as always', (await L.route(page)) === 'pin');

  // ---- The children's side ----
  await go(page, '#/today');
  await L.clearMoment(page);
  check('the face on Today says who it is', (await L.text(page, '.who-btn')).trim() === 'Sam');
  for (const tab of ['today', 'pet', 'shop']) {
    await go(page, '#/' + tab);
    await L.checkLayout(page, tab + ' with a face in the bar');
  }
  await go(page, '#/today');
  await page.click('.who-btn');
  await page.waitForSelector('.who-card');
  check('"Who is here?" shows both, and no coins to compare', (await page.locator('.who-card').count()) === 2 && !/\d/.test((await page.$$eval('.who-card', (els) => els.map((e) => e.textContent).join(' ')))));
  await L.checkLayout(page, 'Who is here?');
  await L.shot(page, 'who');
  await page.click('.who-card >> text=Sam');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check('choosing the same child just goes on', (await me(page)) === 'Sam');
  await page.click('.who-btn');
  await pick(page, 'Alex');
  check('choosing the other one opens their welcome', (await me(page)) === 'Alex' && (await L.route(page)) === 'welcome');

  // ---- Opened anew ----
  await reopen(ctx, page);
  check('opened anew, the app asks first', (await L.route(page)) === 'who');
  await go(page, '#/shop');
  check('and there is no way round it', (await L.route(page)) === 'who');
  await pick(page, 'Sam');
  await L.clearMoment(page);
  check('Sam is Sam again, with the same coins', (await me(page)) === 'Sam' && (await L.wallet(page)).balance === sam);
  await loads(page, () => page.reload());
  check('loading the page again does not ask again', (await L.route(page)) === 'today' && (await me(page)) === 'Sam');
  const away = async (minutes) => {
    const seen = (v) => page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await seen('hidden');
    await page.clock.fastForward(minutes * 60000);
    await seen('visible');
    await page.waitForTimeout(150);
  };
  await away(2);
  check('two minutes away: still Sam', (await L.route(page)) === 'today');
  await away(11);
  check('eleven minutes away: it asks', (await L.route(page)) === 'who');
  await page.click('.who-card >> text=Sam');
  await page.waitForFunction(() => window.ltApp.route.name !== 'who');

  await page.evaluate(() => window.ltApp.go('#/parent'));
  await page.waitForFunction(() => window.ltApp.route.name === 'pin');
  await away(11);
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForTimeout(150);
  check('it also asks when a grown-ups\' page was left open', (await L.route(page)) === 'who');
  await page.click('.who-card >> text=Sam');
  await page.waitForFunction(() => window.ltApp.route.name !== 'who');

  // ---- Goodnight ----
  await page.clock.setSystemTime(L.at(TUE, '19:30'));
  await loads(page, () => page.reload());
  check('at Goodnight the other child can still be chosen', (await L.route(page)) === 'goodnight' && (await page.locator('.who-btn').count()) === 1);
  await page.click('.who-btn');
  await page.waitForSelector('.who-card');
  check('the face leads there at night too', (await L.route(page)) === 'who');
  await page.clock.setSystemTime(L.at(TUE, '19:40'));

  // ---- One PIN ----
  await enter(page, '#/parent/settings?more=1');
  await page.click('#set-pin');
  await page.fill('#newpin-new', '8642');
  await page.fill('#newpin-again', '8642');
  await page.click('#newpin-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const kid = (await stored(page, MAIN + ':kids')).list[1].id;
  check('a new PIN is everybody\'s PIN', JSON.stringify((await stored(page, MAIN)).pin) === JSON.stringify((await stored(page, MAIN + ':kid:' + kid)).pin));

  // ---- The card, the question, a backup ----
  await L.shot(page, 'kids-card', true);
  await L.checkLayout(page, 'Settings with two children');
  await page.click('label:has(#set-kids-ask)');
  await L.openFold(page, 'set-more');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#set-export')]);
  check('a backup says whose it is', /^louis-task-backup-sam-2027-01-05\.json$/.test(file.suggestedFilename()), file.suggestedFilename());
  await reopen(ctx, page);
  check('with the question switched off it opens on the last child', (await L.route(page)) !== 'who' && (await me(page)) === 'Sam');

  // ---- Start fresh for one of them ----
  const pinNow = JSON.stringify((await stored(page, MAIN)).pin);
  await enter(page, '#/parent/settings?more=1', '8642');
  await page.click('#set-start-fresh');
  check('"Start fresh" says that the others stay', /Everything of Sam's/.test(await L.text(page, '.sheet')) && /other children stay/.test(await L.text(page, '.sheet')));
  await page.fill('#fresh-pin', '8642');
  await page.fill('#fresh-pin-again', '8642');
  await page.click('#fresh-go');
  await page.waitForFunction(() => window.ltApp.route.name === 'setup');
  const alex = await stored(page, MAIN + ':kid:' + kid);
  check('Alex is still there, and the PIN still guards everybody', alex.settings.childName === 'Alex' && JSON.stringify(alex.pin) === pinNow && JSON.stringify((await stored(page, MAIN)).pin) === pinNow);
  await reopen(ctx, page);
  check('a setup left half way does not stand in Alex\'s way', (await me(page)) === 'Alex');

  // ---- Taking a child off ----
  await enter(page, '#/parent/settings', '8642');
  await page.click('#kid-off-main');
  await page.waitForSelector('.pa-kid-off');
  await L.checkLayout(page, 'taking a child off');
  await page.click('.sheet .btn >> text=/^Take .* off$/');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await page.waitForTimeout(200);
  check('taken off: only Alex is left, and the app is as with one child', (await page.evaluate(() => window.ltApp.kids.all().length)) === 1 && (await stored(page, MAIN)) === null);
  await go(page, '#/today');
  check('no face and no row any more', (await page.locator('.who-btn, .kidbar').count()) === 0);
  await reopen(ctx, page);
  check('and Alex opens from then on', (await me(page)) === 'Alex' && (await balances(page)).Alex === 50);
  await L.checkInvariants(page, 'one device, at the end');
  await ctx.context.close();
  return ctx.problems;
}

const syncNow = (page) => page.evaluate(() => window.ltApp.sync.now());
async function connect(page, more) {
  await enter(page, '#/parent/settings');
  await page.waitForSelector('#set-sync-start, #set-sync-again');
  await page.click('#set-sync-start');
  await page.fill('#sync-key', KEY);
  await page.click('#sync-connect');
  if (more) await more();
  await page.waitForSelector('#sync-status', { timeout: 8000 });
}

/** Two devices, each with one child: a different one. */
async function twoHomes(browser) {
  const hub = makeHub();
  const time = L.at(TUE, '16:05');
  const a = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  const b = await L.open(browser, { ...L.TABLET, time, hub: hub.route });
  await Promise.all([a, b].map(async (d, i) => {
    await L.seed(d.page, { start: L.at('2027-01-04', '06:45'), build: played + (i ? " state.settings.childName = 'Alex'; state.settings.friendName = 'Sam'; rules.addCoins(state, { amount: 200, now }); rules.markDelivered(state);" : '') });
    await L.clearMoment(d.page);
  }));
  const samHas = (await L.wallet(a.page)).balance;
  const alexHas = (await L.wallet(b.page)).balance;
  await connect(a.page);
  check('the first child has the first file', Object.keys(hub.files).filter((f) => /^progress/.test(f)).join() === 'progress.json');

  await connect(b.page, async () => {
    await b.page.waitForSelector('.pa-who-sheet');
    check('a device with another child is asked who is who', /Alex and Sam are the same child/.test(await L.text(b.page, '.pa-who-sheet')) && /No, Alex is not there yet/.test(await L.text(b.page, '.pa-who-sheet')));
    await L.checkLayout(b.page, 'who is who');
    await L.shot(b.page, 'who-is-who');
    await b.page.click('#sync-other-child');
  });
  await b.page.waitForFunction(() => window.ltApp.kids.list().length === 2, null, { timeout: 8000 });
  check('both children are on the second device now', (await names(b.page)) === 'Alex,Sam' && JSON.stringify(await balances(b.page)) === JSON.stringify({ Alex: alexHas, Sam: samHas }), JSON.stringify(await balances(b.page)));
  check('Alex has a file of their own, without a name in its name', Object.keys(hub.files).filter((f) => /^progress-[a-z0-9]+\.json$/.test(f)).length === 1 && hub.doc().settings.childName === 'Sam');
  await syncNow(a.page);
  await a.page.waitForFunction(() => window.ltApp.kids.list().length === 2, null, { timeout: 8000 });
  check('and on the first one, by itself', JSON.stringify(await balances(a.page)) === JSON.stringify({ Sam: samHas, Alex: alexHas }));
  check('the PIN and the key never reach the store', Object.values(hub.files).every((f) => !/github_pat|"pin"|recovery/.test(f.text)));
  check('the grown-up on each device keeps their own PIN for both', await a.page.evaluate(() => JSON.stringify(window.ltApp.state.pin) === JSON.stringify(window.ltApp.kids.stateOf(window.ltApp.kids.list().find((k) => !k.here).id).pin)));

  // ---- Homework by one child on one device; the grown-up looks at the other child on the other ----
  await b.page.evaluate(async () => {
    const rules = await import('./js/rules.js');
    window.ltApp.commit((s) => rules.completeTask(s, { taskId: 'maths', how: 'solo', now: window.ltApp.now() }));
  });
  await syncNow(b.page);
  await enter(a.page, '#/parent');
  await a.page.clock.fastForward(6 * 60000);
  await a.page.waitForTimeout(700);
  await enter(a.page, '#/parent');
  check('what waits for the grown-up shows next to the other child\'s name', /1/.test((await L.text(a.page, '.kidbar__btn:not([aria-pressed="true"])')) || ''), await L.text(a.page, '.kidbar'));
  await swap(a.page, 'Alex');
  await a.page.click('#home-waiting button >> text=/Approve/ >> nth=0').catch(() => {});
  await a.page.waitForTimeout(100);
  await syncNow(a.page);
  await syncNow(b.page);
  check('approved there, paid here', (await balances(b.page)).Alex === (await balances(a.page)).Alex && (await balances(b.page)).Alex > alexHas, JSON.stringify(await balances(b.page)));

  // ---- One more child while there is no internet ----
  hub.offline = true;
  await addChild(b.page, 'Robin');
  await b.page.waitForTimeout(300);
  check('a child can be added without the internet', (await names(b.page)) === 'Alex,Robin,Sam');
  hub.offline = false;
  await b.page.clock.fastForward(6 * 60000);
  await b.page.waitForTimeout(900);
  check('and is shared later', Object.keys(hub.files).filter((f) => /^progress/.test(f)).length === 3);
  await syncNow(a.page);
  await a.page.waitForFunction(() => window.ltApp.kids.list().length === 3, null, { timeout: 8000 });
  check('Robin comes to the other device', (await names(a.page)) === 'Alex,Robin,Sam');

  // ---- Off one device, and back ----
  await enter(a.page, '#/parent/settings');
  const robin = await a.page.evaluate(() => window.ltApp.kids.list().find((k) => k.name === 'Robin').id);
  await a.page.click('#kid-off-' + robin);
  check('it says that the shared copy keeps everything', /shared copy and the other devices keep them/.test(await L.text(a.page, '.pa-kid-off')));
  await a.page.click('.sheet .btn >> text=Take Robin off');
  await a.page.waitForFunction(() => window.ltApp.kids.list().length === 2);
  await syncNow(a.page);
  await a.page.waitForTimeout(400);
  check('taken off this device, Robin does not come back unasked, and stays everywhere else', (await names(a.page)) === 'Alex,Sam' && (await names(b.page)) === 'Alex,Robin,Sam' && Object.keys(hub.files).filter((f) => /^progress/.test(f)).length === 3);
  await a.page.click('#set-kids-back');
  await a.page.waitForFunction(() => window.ltApp.kids.list().length === 3, null, { timeout: 8000 });
  check('but can be brought back', (await names(a.page)) === 'Alex,Robin,Sam');

  // ---- A new key, and stopping, go for all ----
  hub.key = KEY.replace('Ab1', 'Zz9');
  await syncNow(a.page);
  await enter(a.page, '#/parent/settings');
  await a.page.click('#set-sync-renew');
  await a.page.fill('#sync-key', hub.key);
  await a.page.click('#sync-connect');
  await a.page.waitForFunction(() => !document.querySelector('.sheet'), null, { timeout: 8000 });
  const keys = () => a.page.evaluate(() => Object.keys(localStorage).filter((k) => /:sync$/.test(k)).map((k) => JSON.parse(localStorage.getItem(k))));
  check('a new key serves every child', (await keys()).length === 3 && (await keys()).every((k) => k.key === hub.key && k.on));
  await a.page.click('#set-sync-stop');
  await a.page.click('.sheet .btn >> text=Stop syncing');
  await a.page.waitForSelector('#set-sync-again');
  check('stopping stops it for every child', (await keys()).every((k) => !k.on));

  // ---- An empty third device ----
  hub.key = KEY;
  const c = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  await L.goto(c.page, '#/setup');
  await c.page.fill('#su-pin-new', '1357');
  await c.page.fill('#su-pin-again', '1357');
  await c.page.fill('#su-pin-word', 'teapot');
  await c.page.click('#su-connect');
  await c.page.fill('#sync-key', KEY);
  await c.page.click('#sync-connect');
  await c.page.waitForFunction(() => window.ltApp.kids.list().length === 3, null, { timeout: 12000 });
  check('an empty device gets all the children at once', (await names(c.page)) === 'Alex,Robin,Sam' && (await balances(c.page)).Alex === (await balances(b.page)).Alex);
  for (const d of [b, c]) await L.checkInvariants(d.page, 'after all that');
  const problems = [a, b, c].flatMap((d) => ours(d.problems));
  for (const d of [a, b, c]) await d.context.close();
  return problems;
}

/** The same two children were set up separately on two devices before sync was switched on. */
async function sameTwice(browser) {
  const hub = makeHub();
  const time = L.at(TUE, '16:05');
  const a = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  const b = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  await Promise.all([[a, 'Sam', 'Alex'], [b, 'Alex', 'Sam']].map(async ([d, first, second]) => {
    await L.seed(d.page, { start: L.at('2027-01-04', '06:45'), build: played + ` state.settings.childName = '${first}';` });
    await L.clearMoment(d.page);
    await addChild(d.page, second);
    await d.page.click('#su-later');
  }));
  await connect(a.page);
  const shared = () => Object.keys(hub.files).filter((f) => /^progress/.test(f)).length;
  for (let i = 0; i < 40 && shared() < 2; i += 1) await new Promise((done) => { setTimeout(done, 200); });     // the second one follows
  check('both of the first device\'s children are shared', shared() === 2);
  await connect(b.page, async () => {
    for (const name of ['Sam', 'Alex']) {                    // the child on the screen first; the names match, so nobody asks who is who
      await b.page.waitForFunction((n) => [...document.querySelectorAll('.sheet__title')].some((x) => x.textContent.includes('should ' + n + ' keep')), name);
      await b.page.click('#sync-use-theirs');
      await b.page.waitForTimeout(150);
    }
  });
  await b.page.waitForTimeout(500);
  check('matched by name, nobody is there twice', (await names(b.page)) === 'Alex,Sam' && Object.keys(hub.files).filter((f) => /^progress/.test(f)).length === 2);
  check('and each has the shared progress', JSON.stringify(Object.entries(await balances(b.page)).sort()) === JSON.stringify(Object.entries(await balances(a.page)).sort()), JSON.stringify(await balances(b.page)));
  const problems = [a, b].flatMap((d) => ours(d.problems));
  for (const d of [a, b]) await d.context.close();
  return problems;
}

L.run(async (browser) => {
  const parts = { oneDevice, twoHomes, sameTwice };          // one part only: ... family.cjs <address> twoHomes
  const wanted = parts[process.argv[3]] ? [process.argv[3]] : Object.keys(parts);
  const problems = (await Promise.all(wanted.map((name) => parts[name](browser)))).flat();
  await L.finish(browser, problems);
});
