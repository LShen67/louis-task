// The bedtime card says 8:30, whenever the lights go out, on every device: an iPad and a phone that sync (with a pretend
// GitHub), both still with the version that made the card follow lights-out, update one after the other.
// Run: node tests/e2e/bedtime.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check, makeHub, KEY } = L;

const TUE = '2027-01-05';
const WED = '2027-01-06';

const syncNow = async (page) => { await page.waitForFunction(() => !!window.ltApp.sync); await page.evaluate(() => window.ltApp.sync.now()); };
const settle = async (...pages) => { for (let i = 0; i < 2; i += 1) for (const p of pages) await syncNow(p); await pages[0].waitForTimeout(200); };
const bed = (page) => L.read(page, "const t = state.tasks.find((x) => x.id === 'bed'); return [t.name, t.ask, state.settings.lightsOut];");
const go = async (page, hash) => { await page.evaluate((h) => window.ltApp.go(h), hash); await page.waitForTimeout(200); };

/** Turns everything a device keeps, and the shared copy, back into what the version before wrote. */
const older = (doc) => {
  doc.shop.set = 14;
  Object.assign(doc.tasks.find((t) => t.id === 'bed'), { name: 'In bed by {bedtime}', ask: 'In bed by {bedtime} last night?' });
  return doc;
};
const olderDevice = (page) => page.evaluate((src) => {
  const back = new Function('return ' + src)();
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x.tasks) && x.shop) back(x);
    else Object.values(x).forEach(walk);
  };
  let n = 0;
  for (const k of Object.keys(localStorage)) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(k)); } catch (err) { continue; }
    const was = JSON.stringify(v);
    walk(v);
    if (JSON.stringify(v) !== was) { localStorage.setItem(k, JSON.stringify(v)); n += 1; }
  }
  return n;
}, older.toString());

L.run(async (browser) => {
  const hub = makeHub();
  const time = L.at(TUE, '16:00');
  const a = await L.open(browser, { width: 820, height: 1180, ipad: true, time, hub: hub.route });
  await L.seed(a.page, { fresh: true, start: L.at('2027-01-04', '06:45'), build: "state.settings.lightsOut = '21:00'; kit.must(rules.addCoins(state, { amount: 100, now })); rules.markDelivered(state);" });
  await L.unlock(a.page, '#/parent/settings');
  await a.page.click('#set-sync-start');
  await a.page.fill('#sync-key', KEY);
  await a.page.waitForTimeout(80);
  await a.page.click('#sync-connect');
  await a.page.waitForSelector('#sync-status');

  const b = await L.open(browser, { ...L.PHONE, time, hub: hub.route });
  await L.goto(b.page, '#/today');
  await b.page.click('#su-connect');
  for (const [id, words] of [['new', '2468'], ['again', '2468'], ['word', 'lantern']]) await b.page.fill('#su-pin-' + id, words);
  await b.page.click('#su-connect');
  await b.page.fill('#sync-key', KEY);
  await b.page.click('#sync-connect');
  await b.page.waitForFunction(() => window.ltApp.route.name === 'parent');
  await settle(a.page, b.page);

  // Back to the version before, everywhere: both devices, and the shared copy.
  const changed = [await olderDevice(a.page), await olderDevice(b.page)];
  const box = JSON.parse(hub.files['progress.json'].text);
  older(box.doc);
  box.format[1] = 14;
  hub.files['progress.json'].text = JSON.stringify(box);
  check('(both devices and the shared copy are as the version before left them)', changed.every((n) => n >= 1), changed.join());

  // The iPad updates first and shares; the phone updates later.
  await a.page.reload();
  await L.ready(a.page);
  await a.page.waitForTimeout(300);
  check('the iPad: the card says 8:30, and lights-out stays 9:00', JSON.stringify(await bed(a.page)) === JSON.stringify(['In bed by 8:30', 'In bed by 8:30 last night?', '21:00']), JSON.stringify(await bed(a.page)));
  await syncNow(a.page);
  await b.page.reload();
  await L.ready(b.page);
  await settle(b.page, a.page);
  check('the phone: the same', JSON.stringify(await bed(b.page)) === JSON.stringify(await bed(a.page)));
  check('and the shared copy', hub.doc().tasks.find((t) => t.id === 'bed').name === 'In bed by 8:30' && hub.doc().settings.lightsOut === '21:00');
  await go(a.page, '#/today');
  check('Today shows it, with its coins tomorrow', /In bed by 8:30/.test(await L.text(a.page, '#td-fun-bed')) && /Tomorrow/.test(await L.text(a.page, '#td-fun-bed')));

  // A grown-up changes lights-out on the phone: it arrives, and the card stays.
  await L.unlock(b.page, '#/parent/settings', '2468');
  await b.page.waitForSelector('#set-sync');
  const lights = b.page.locator('input[type="time"]').nth(1);
  await lights.fill('20:45');
  await b.page.getByRole('button', { name: 'Save times' }).click();
  await settle(b.page, a.page);
  check('lights-out changed on the phone is changed on the iPad, and the card still says 8:30', JSON.stringify(await bed(a.page)) === JSON.stringify(['In bed by 8:30', 'In bed by 8:30 last night?', '20:45']), JSON.stringify(await bed(a.page)));

  // The next morning he answers on the iPad: 10 coins, on both.
  const was = (await L.wallet(a.page)).balance;
  for (const p of [a.page, b.page]) await L.jumpTo(p, L.at(WED, '07:30'));
  await L.clearMoment(a.page);
  await go(a.page, '#/today');
  check('the question is about 8:30', /In bed by 8:30 last night\?/.test(await L.words(a.page)));
  await a.page.click('#td-ln-bed-yes');
  await a.page.waitForTimeout(500);
  await settle(a.page, b.page);
  const now = [(await L.wallet(a.page)).balance, (await L.wallet(b.page)).balance];
  check('"Yes" pays 10 coins once, and both devices show them', now[0] === was + 10 && now[1] === was + 10, JSON.stringify([was, now]));
  await L.checkInvariants(a.page, 'the iPad');
  await L.checkInvariants(b.page, 'the phone');
  await L.finish(browser, [...a.problems, ...b.problems]);
});
