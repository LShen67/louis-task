// Sync between devices, with a pretend GitHub that all the devices of this script share.
// Run: node tests/e2e/sync.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const TUE = '2027-01-05';
const KEY = 'github_pat_' + 'Ab1'.repeat(20);

/** One private repository. hub.route goes to L.open; hub.offline and hub.key can be changed at any time. */
function makeHub() {
  const hub = { files: { 'README.md': { sha: 'r', text: 'hello' } }, n: 0, key: KEY, offline: false, private: true, asked: [] };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  hub.route = async (route) => {
    const req = route.request();
    const answer = (status, body) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return answer(200, {});
    const path = new URL(req.url()).pathname;
    hub.asked.push(req.method() + ' ' + path);
    if (hub.offline) return route.abort('internetdisconnected');
    if (req.headers().authorization !== 'Bearer ' + hub.key) return answer(401, {});
    const rest = path.replace('/repos/example/louis-task-data', '');
    if (rest === '') return answer(200, { private: hub.private });
    if (rest === '/contents') return answer(200, Object.keys(hub.files).map((name) => ({ name, sha: hub.files[name].sha })));
    const name = rest.replace('/contents/', '');
    const have = hub.files[name];
    if (req.method() !== 'PUT') return have ? answer(200, have.text) : answer(404, {});
    const body = JSON.parse(req.postData());
    if ((have ? have.sha : undefined) !== body.sha) return answer(409, {});
    hub.n += 1;
    hub.files[name] = { sha: 'v' + hub.n, text: Buffer.from(body.content, 'base64').toString('utf8') };
    return answer(200, { content: { sha: 'v' + hub.n } });
  };
  hub.doc = () => JSON.parse(hub.files['progress.json'].text).doc;
  return hub;
}

// The answers "401" and "no connection" make the browser itself write to its console: that is expected here.
const ours = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));
const syncNow = (page) => page.evaluate(() => window.ltApp.sync.now());
const settle = async (...pages) => { for (let i = 0; i < 2; i += 1) for (const p of pages) await syncNow(p); await pages[0].waitForTimeout(150); };
const go = async (page, name) => {
  await page.evaluate((n) => window.ltApp.go('#/' + n), name);
  await page.waitForFunction((n) => window.ltApp.route.name === n && !!document.querySelector('.page'), name);
  await page.waitForTimeout(120);
};

async function setUpSync(page, key) {
  await page.click('#set-sync-start');
  await page.waitForSelector('#sync-key');
  await page.fill('#sync-key', key || KEY);
  await page.waitForTimeout(80);
  await page.click('#sync-connect');
}

async function twoDevices(browser) {
  const hub = makeHub();
  const time = L.at(TUE, '16:00');
  const a = await L.open(browser, { ...L.TABLET, time, hub: hub.route });
  await L.seed(a.page, { start: L.at('2027-01-04', '06:45'), build: "kit.playDay(state, '2027-01-04'); rules.markDelivered(state); state.meta.lastSeenDay = '2027-01-05';" });
  await L.clearMoment(a.page);
  check('nothing is sent anywhere before a grown-up switches sync on', hub.asked.length === 0);

  // ---- Switching it on ----
  await L.unlock(a.page, '#/parent/settings');
  await a.page.waitForSelector('#set-sync-start');
  await a.page.click('#set-sync-start');
  await a.page.waitForSelector('#sync-key');
  await a.page.click('#sync-how summary');
  const link = await a.page.getAttribute('#sync-make-key', 'href');
  check('the page for the key is GitHub\'s own, with the permission filled in', /^https:\/\/github\.com\/settings\/personal-access-tokens\/new\?/.test(link) && /contents=write/.test(link));
  await L.checkLayout(a.page, 'the sync sheet');
  await L.shot(a.page, 'sync-sheet');
  await a.page.click('#sync-connect');
  check('an empty box is refused in plain words', /Paste the key first/.test(await L.text(a.page, '#sync-error')));
  await a.page.fill('#sync-key', 'my password');
  await a.page.click('#sync-connect');
  await a.page.waitForTimeout(100);
  check('so is something that is not a key', /does not look like a GitHub key/.test(await L.text(a.page, '#sync-error')));
  await a.page.fill('#sync-key', KEY);
  // Off to GitHub and back: the grown-up area must still be open.
  await a.page.click('.pa-sync-sheet .sheet__title');
  await a.page.evaluate(() => {
    for (const state of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  check('a trip to GitHub does not lock the area or lose what was typed', (await a.page.inputValue('#sync-key')) === KEY);
  await a.page.click('#sync-connect');
  await a.page.waitForSelector('#sync-status');
  check('sync is on, and says so', /Sync is on\./.test(await L.text(a.page, '#sync-status')) && !!hub.files['progress.json'] && !/null|undefined/.test(await L.text(a.page, '#set-sync')));
  check('neither the key nor the PIN is in the shared copy', !/github_pat|"pin"|recovery/.test(hub.files['progress.json'].text));
  await L.checkLayout(a.page, 'Settings with sync on');
  await a.page.locator('#set-sync').scrollIntoViewIfNeeded();
  await L.shot(a.page, 'sync-on');
  const before = await L.wallet(a.page);

  // ---- A second device joins from the first page of setup ----
  const b = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  await L.goto(b.page, '#/today');
  await b.page.waitForSelector('#su-connect');
  await b.page.click('#su-connect');
  await b.page.waitForTimeout(80);
  check('the new device chooses its own PIN first', /never shared/.test(await L.text(b.page, '#su-error')));
  await b.page.fill('#su-pin-new', '2468');
  await b.page.fill('#su-pin-again', '2468');
  await b.page.fill('#su-pin-word', 'lantern');
  await b.page.click('#su-connect');
  await b.page.waitForSelector('#sync-key');
  await L.checkLayout(b.page, 'connecting from setup');
  await b.page.fill('#sync-key', KEY);
  await b.page.click('#sync-connect');
  await b.page.waitForFunction(() => window.ltApp.route.name === 'parent');
  await b.page.waitForTimeout(300);
  check('the new device has all his coins, his pet and his name', JSON.stringify(await L.wallet(b.page)) === JSON.stringify(before) && (await L.state(b.page)).monsters.owned[0].name === 'Rooky' && (await L.state(b.page)).settings.childName === 'Sam');
  check('and its own PIN', JSON.stringify((await L.state(b.page)).pin) !== JSON.stringify((await L.state(a.page)).pin) && !!(await L.state(b.page)).pin);

  // ---- Both carry on ----
  await go(a.page, 'today');
  await L.engine(a.page, "return kit.doTask(state, 'maths', '2027-01-05', '16:01');");
  await b.page.evaluate(() => window.ltApp.go('#/parent'));
  await L.engine(b.page, "return rules.grownupBonus(state, { amount: 20, reason: 'started', now });");
  await settle(a.page, b.page);
  check('homework he ticks on the tablet waits on the grown-up\'s phone', (await L.state(b.page)).days[TUE].ticks.maths[0].state === 'pending' && /Maths/.test(await L.words(b.page)));
  await L.shot(b.page, 'sync-phone-home');
  await L.engine(b.page, 'return rules.approveAll(state, { now });');
  await settle(b.page, a.page);
  check('approved on the phone, paid on the tablet', (await L.wallet(a.page)).balance === before.balance + 40 && (await L.state(a.page)).days[TUE].ticks.maths[0].state === 'done');
  await L.clearMoment(a.page);
  check('both show the same', JSON.stringify(await L.wallet(a.page)) === JSON.stringify(await L.wallet(b.page)));

  // A change is sent by itself, and an open app finds it by itself.
  await L.engine(a.page, "return kit.doTask(state, 'piano', '2027-01-05', '16:20');");
  await a.page.evaluate(() => window.ltApp.commit(() => ({ ok: true })));
  const n = hub.n;
  await L.forward(a.page, 20000, 300);
  check('a change is sent by itself a few seconds later', hub.n === n + 1);
  await L.forward(b.page, 70000, 300);
  check('and an open app finds it by itself', !!((await L.state(b.page)).days[TUE].ticks.piano));

  // ---- No internet ----
  hub.offline = true;
  await L.engine(a.page, "return kit.doTask(state, 'violin', '2027-01-05', '17:00');");
  await syncNow(a.page);
  check('without the internet he can carry on', !!((await L.state(a.page)).days[TUE].ticks.violin) && (await a.page.evaluate(() => window.ltApp.sync.status().status)) === 'waiting');
  hub.offline = false;
  await settle(a.page, b.page);
  check('and it catches up later', !!((await L.state(b.page)).days[TUE].ticks.violin));

  // ---- The key runs out ----
  hub.key = KEY + 'New';
  await syncNow(b.page);
  await go(b.page, 'pin').catch(() => {});
  await L.unlock(b.page, '#/parent', '2468');
  check('a key that has run out is mentioned on Home', /Sync has stopped/.test((await L.text(b.page, '#home-sync')) || ''));
  await go(b.page, 'parent/settings');
  await b.page.click('#set-sync-renew');
  await b.page.fill('#sync-key', KEY + 'New');
  await b.page.click('#sync-connect');
  await b.page.waitForSelector('#sync-status');
  check('a new key carries on', (await b.page.evaluate(() => window.ltApp.sync.status().status)) !== 'trouble');

  // ---- Stopping ----
  await b.page.click('#set-sync-stop');
  await b.page.getByRole('button', { name: 'Stop syncing' }).click();
  await b.page.waitForSelector('#set-sync-again');
  const asked = hub.asked.length;
  await L.engine(b.page, "return rules.grownupBonus(state, { amount: 10, reason: 'started', now });");
  await L.forward(b.page, 60000, 200);
  check('after stopping, nothing more is sent and the progress stays', hub.asked.length === asked && (await L.wallet(b.page)).balance > before.balance);
  await L.checkInvariants(a.page, 'after the sync');
  await a.context.close();
  await b.context.close();
  return ours(a.problems.concat(b.problems));
}

async function twoLots(browser) {
  const hub = makeHub();
  const time = L.at(TUE, '16:00');
  const build = (coins) => "for (let i = 0; i < " + coins / 30 + "; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: 'started', now })); rules.markDelivered(state); state.meta.lastSeenDay = '2027-01-05';";
  const make = async (coins) => {
    const d = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
    await L.seed(d.page, { start: L.at('2027-01-04', '06:45'), build: build(coins) });
    await L.clearMoment(d.page);
    await L.unlock(d.page, '#/parent/settings');
    await d.page.waitForSelector('#set-sync-start');
    return d;
  };
  const a = await make(300);
  hub.private = false;
  await setUpSync(a.page);
  await a.page.waitForFunction(() => /not private/.test(document.querySelector('#sync-error').textContent));
  check('a public store is refused', !hub.files['progress.json']);
  hub.private = true;
  await a.page.click('#sync-connect');
  await a.page.waitForSelector('#sync-status');

  const b = await make(60);
  await setUpSync(b.page);
  await b.page.waitForSelector('#sync-use-theirs');
  check('two lots of progress: he is asked for once, with both in plain numbers', /300 coins earned/.test(await L.text(b.page, '#sync-there')) && /60 coins earned/.test(await L.text(b.page, '#sync-here')));
  await L.checkLayout(b.page, 'which progress');
  await L.shot(b.page, 'sync-which');
  await b.page.click('#sync-use-none');
  await b.page.waitForTimeout(400);
  check('"Cancel" changes nothing', (await L.wallet(b.page)).balance === 60 && !(await b.page.evaluate(() => window.ltApp.sync.isOn())));
  await b.page.click('#sync-connect');
  await b.page.waitForSelector('#sync-use-theirs');
  await b.page.click('#sync-use-theirs');
  await b.page.waitForSelector('#sync-status');
  check('the shared copy is on this device now', (await L.wallet(b.page)).balance === 300);
  await go(b.page, 'parent');
  await go(b.page, 'parent/settings');
  check('and what was here can be brought back for 7 days', /60 coins earned/.test(await L.text(b.page, '#set-undo')));
  await b.page.click('#set-undo-import');
  await b.page.getByRole('button', { name: 'Yes, bring it back' }).click();
  await b.page.waitForTimeout(500);
  check('bringing it back switches sync off here, so the other device is not touched', (await L.wallet(b.page)).balance === 60 && !(await b.page.evaluate(() => window.ltApp.sync.isOn())));
  await syncNow(a.page);
  check('the other device still has its coins', (await L.wallet(a.page)).balance === 300);

  // This device's progress for everyone.
  await b.page.click('#set-sync-again');
  await b.page.waitForSelector('#sync-use-mine');
  await b.page.click('#sync-use-mine');
  await b.page.waitForSelector('#sync-status');
  await syncNow(a.page);
  check('"Use this device\'s" moves the others over', (await L.wallet(a.page)).balance === 60);
  await go(a.page, 'parent');
  await go(a.page, 'parent/settings');
  check('and they say so', /was chosen for all his devices/.test(await L.text(a.page, '#set-sync')) && /300 coins earned/.test(await L.text(a.page, '#set-undo')));
  await a.context.close();
  await b.context.close();
  return ours(a.problems.concat(b.problems));
}

L.run(async (browser) => {
  const problems = await Promise.all([twoDevices(browser), twoLots(browser)]);
  await L.finish(browser, problems.flat());
});
