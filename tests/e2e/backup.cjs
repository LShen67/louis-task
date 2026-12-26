// Backup: export a file (no PIN in it), refuse wrong files, import with a summary and the engine's repairs
// (anything under 10 coins is raised and reported), undo the import once, "Start fresh" behind the PIN typed
// twice, and bring the exported file into an empty browser through setup.
// Run: node tests/e2e/backup.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const fs = require('fs');
const L = require('./lib.cjs');
const { check } = L;

const WED = '2027-01-06';
const BUILD = `
  shop.setGoal(state, { rewardId: 'r-book' });
  kit.must(rules.saveTask(state, { task: { name: 'Feed <b>the</b> cat', icon: '🐈', coins: 10, block: 'morning', repeat: { type: 'daily' } }, now }));
  kit.playDay(state, '2027-01-04');
  kit.playDay(state, '2027-01-05', { approve: false });
  kit.must(shop.buy(state, { rewardId: 'r-music', now: kit.at('2027-01-05', '17:30') }));
  kit.must(shop.buy(state, { rewardId: 'hat-party', now: kit.at('2027-01-05', '17:31') }));
  kit.must(shop.addWish(state, { icon: '🛹', text: 'A <i>skate</i> park trip', now: kit.at('2027-01-05', '17:35') }));
  kit.must(levels.pickEgg(state, { monsterId: 'rookle', name: 'Bricky', now: kit.at('2027-01-05', '17:40') }));
  rules.markDelivered(state);
`;

/** The parts of the state that a backup must carry. */
const digest = (page) => L.read(page, `
  const w = rules.wallet(state);
  return JSON.stringify({ ledger: state.ledger.length, last: state.ledger[state.ledger.length - 1].id, balance: w.balance, pending: w.pending, lifetime: w.lifetime,
    days: Object.keys(state.days).sort(), tasks: state.tasks.map((t) => [t.id, t.name, t.coins, t.active]), tickets: state.shop.tickets.map((t) => [t.id, t.state]),
    wishes: state.shop.wishes.map((x) => x.text), monsters: state.monsters.owned.map((m) => m.name), hats: state.monsters.hats, names: [state.settings.childName, state.settings.friendName],
    goal: state.shop.goalRewardId, floor: state.monsters.floorReached });
`);

async function chooseFile(page, trigger, name, text) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger()]);
  await chooser.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text, 'utf8') });
}

const sheetButton = (page, name) => page.locator('.sheet').getByRole('button', { name, exact: true }).click();

L.run(async (browser) => {
  const problems = [];
  let exported = '';
  let exportedName = '';

  // =====================================================================================================
  // The home device (phone).
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(WED, '10:00') }));
    const page = ctx.page;
    // Straight to the grown-ups' pages: on Today he would be shown what arrived, and the backup must still hold it.
    await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: BUILD, hash: '#/parent/settings?more=1' });
    await L.clearMoment(page);
    await L.unlock(page, '#/parent/settings?more=1');
    check('before any export Settings says no backup has been saved', /No backup has been saved from this device yet/.test(await L.text(page, '#set-backup-last')));
    const original = await digest(page);

    // ---- Export ----
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#set-export')]);
    exportedName = download.suggestedFilename();
    exported = fs.readFileSync(await download.path(), 'utf8');
    check('Export downloads louis-task-backup-YYYY-MM-DD.json', exportedName === 'louis-task-backup-' + WED + '.json', exportedName);
    let doc = null;
    try {
      doc = JSON.parse(exported);
    } catch (err) { /* reported below */ }
    check('the file is one JSON document with the whole history', !!doc && doc.schema === 1 && doc.ledger.length === JSON.parse(original).ledger && Object.keys(doc.days).length === 2 && !!doc.exportedAt);
    check('the PIN is not in the backup, in any form', !!doc && !doc.pin && !/"hash"|"salt"|recoveryHash/.test(exported));
    check('no running timer is in the backup', !!doc && !doc.timer);
    check('the names typed at setup are in the file (so it is to be kept private)', !!doc && doc.settings.childName === 'Sam' && doc.settings.friendName === 'Alex');
    check('exporting changes nothing but the "last backup" date', (await digest(page)) === original && /Last backup: today/.test(await L.text(page, '#set-backup-last')));
    await L.forward(page, 4000);

    // ---- Wrong files are refused, and nothing changes. ----
    for (const [name, text, what] of [
      ['empty.json', '', 'an empty file'],
      ['notes.json', 'hello there', 'a file that is not JSON'],
      ['other.json', JSON.stringify({ hello: 'world', tasks: 3 }), 'some other JSON'],
      ['newer.json', JSON.stringify(Object.assign({}, doc, { schema: 99 })), 'a backup from a newer version'],
    ]) {
      await chooseFile(page, () => page.click('#set-import'), name, text);
      await page.waitForSelector('#import-problem');
      check('import refuses ' + what + ' in plain words', (await L.text(page, '#import-problem')).length > 10 && (await digest(page)) === original, await L.text(page, '#import-problem'));
      await sheetButton(page, 'OK');
      await page.waitForFunction(() => !document.querySelector('.sheet'));
    }

    // ---- A tampered backup: coins under 10, a wallet that does not add up. ----
    const bad = JSON.parse(exported);
    bad.tasks.find((t) => t.id === 'piano').coins = 5;
    bad.tasks.find((t) => t.id === 'chess').coins = 0;
    bad.tasks.find((t) => t.id === 'maths').coins = -20;
    bad.tasks.find((t) => t.id === 'violin').timer.miniCoins = 1;
    bad.tasks.find((t) => t.custom).coins = 7;
    bad.shop.rewards.find((r) => r.id === 'r-story').price = 3;
    bad.ledger.push({ id: 'L999990', at: '2027-01-05T18:00:00.000Z', day: '2027-01-05', type: 'spend', amount: -5000, by: 'child' });
    bad.settings.childName = '<script>alert(1)</script>Sam';
    await chooseFile(page, () => page.click('#set-import'), 'tampered.json', JSON.stringify(bad));
    await page.waitForSelector('#import-holds');
    const sheet = await L.text(page, '.sheet');
    check('import shows what the file holds and what it will replace', /days/.test(await L.text(page, '#import-holds')) && /This will replace what is on this device: 2 days, [\d,]+ coins earned\./.test(sheet) && /It never merges/.test(sheet));
    const notes = await L.text(page, '#import-notes');
    check('import reports every task that was under 10 coins', /Play piano": coins changed from 5 to 10/.test(notes) && /Play a game of chess": coins changed from 0 to 10/.test(notes) && /Maths homework": coins changed from -20 to 10/.test(notes)
      && /coins changed from 7 to 10/.test(notes), notes);
    check('import reports the mini session and the reward that were under 10', /mini session changed from 1 to 10/.test(notes) && /from 3 to 10/.test(notes), notes);
    check('import says the PIN stays and the old data is kept for 7 days', /this device keeps its own/.test(sheet) && /kept for 7 days/.test(sheet));
    await L.checkLayout(page, 'import sheet');
    await L.shot(page, 'import-sheet');
    await sheetButton(page, 'Cancel');
    await page.waitForFunction(() => !document.querySelector('.sheet'));
    check('"Cancel" changes nothing', (await digest(page)) === original);

    await chooseFile(page, () => page.click('#set-import'), 'tampered.json', JSON.stringify(bad));
    await page.waitForSelector('#import-holds');
    await sheetButton(page, 'Replace what is here');
    await page.waitForFunction(() => window.ltApp.state.settings.childName.includes('script'));
    let s = await L.state(page);
    check('after import no task pays less than 10', s.tasks.every((t) => t.coins >= 10 && t.coins % 5 === 0) && s.tasks.find((t) => t.id === 'violin').timer.miniCoins >= 10);
    check('after import no reward costs less than 10', s.shop.rewards.every((r) => r.price >= 10));
    const inv = await L.invariants(page);
    check('after importing a tampered file the balance still equals the sum of the ledger', inv.balance === inv.ledgerSum, inv.balance + ' / ' + inv.ledgerSum);
    check('a coin history that added up to less than zero is repaired: the wallet starts at 0, never below', inv.balance === 0 && /added up to less than zero/.test(notes), notes);
    check('this device keeps its own PIN', !!s.pin && !!s.pin.hash && (await page.evaluate(() => window.ltApp.parent.unlocked)) === true);
    check('the grown-up area stays open on Settings after the import', (await L.route(page)) === 'parent/settings');
    await L.forward(page, 4000);

    // ---- Undo the import, once. ----
    await page.waitForSelector('#set-undo-import');
    await chooseFile(page, () => page.click('#set-import'), exportedName, exported);
    await page.waitForSelector('.pa-import-older');
    check('a second import says that the copy from the first one will go', /Only the latest import can be undone/.test(await L.text(page, '.pa-import-older')) && /will be replaced by what is here now/.test(await L.text(page, '.pa-import-older')));
    await sheetButton(page, 'Cancel');
    await page.waitForFunction(() => !document.querySelector('.sheet'));
    await page.evaluate(async () => { const pin = await import('./js/pin.js'); await window.ltApp.commit((s) => pin.setPin(s, '1357')); });
    await page.click('#set-undo-import');
    await sheetButton(page, 'Yes, bring it back');
    await page.waitForFunction(() => window.ltApp.state.settings.childName === 'Sam');
    check('the PIN in use today stays after the undo', await page.evaluate(async () => { const pin = await import('./js/pin.js'); return (await pin.checkPin(window.ltApp.state, '1357')).ok; }));
    await page.evaluate(async () => { const pin = await import('./js/pin.js'); await window.ltApp.commit((s) => pin.setPin(s, '1234')); });
    check('"Bring back what was here" restores the device exactly', (await digest(page)) === original);
    check('the undo is one step: it is gone afterwards', (await page.locator('#set-undo-import').count()) === 0);
    await L.checkInvariants(page, 'after undoing the import');
    await L.forward(page, 4000);

    // ---- The copy kept for the undo lasts 7 days. ----
    await chooseFile(page, () => page.click('#set-import'), exportedName, exported);
    await page.waitForSelector('#import-holds');
    check('a clean backup needs no repairs', (await page.locator('#import-notes').count()) === 0);
    await sheetButton(page, 'Replace what is here');
    await page.waitForSelector('#set-undo-import');
    check('a clean backup comes back the same', (await digest(page)) === original);
    await L.forward(page, 4000);
    await L.jumpTo(page, L.at('2027-01-14', '10:00'));
    await L.unlock(page, '#/parent/settings?more=1');
    check('after 7 days the undo is no longer offered', (await page.locator('#set-undo-import').count()) === 0);

    // ---- The 14-day reminder. ----
    await L.jumpTo(page, L.at('2027-01-22', '10:00'));
    await L.unlock(page, '#/parent');
    check('14 days after the last export a reminder appears for the grown-up', /backup/i.test((await L.text(page, '#home-flags')) || '')
      && (await L.read(page, "return insight.flags(state, now).some((f) => f.kind === 'backup');")) === true);
    await page.click('.key-btn[data-key="done"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await L.clearMoment(page);
    check('his own screens never mention backups', !/backup/i.test(await L.words(page)));

    // ---- Stored data changed by hand: nothing loads with fewer than 10 coins. ----
    await page.evaluate(() => {
      const doc = JSON.parse(localStorage.getItem('louis-task:v1'));
      doc.tasks.find((t) => t.id === 'piano').coins = 5;
      doc.tasks.find((t) => t.id === 'play').coins = 0;
      doc.tasks.find((t) => t.id === 'violin').coinsNext = 2;
      doc.tasks.find((t) => t.id === 'violin').coinsNextFrom = '2027-02-01';
      localStorage.setItem('louis-task:v1', JSON.stringify(doc));
    });
    await page.goto('about:blank');
    await L.goto(page, '#/today');
    s = await L.state(page);
    check('stored data with a task under 10 coins is raised to 10 when it loads', s.tasks.every((t) => t.coins >= 10 && (t.coinsNext === null || t.coinsNext >= 10)), s.tasks.map((t) => t.coins).join(' '));
    check('his cards never show fewer than 10 coins', (await L.read(page, 'const v = rules.dayView(state, null, now); return v.cards.concat(v.fun).every((c) => c.coins >= 10);')) === true);
    await L.unlock(page, '#/parent');
    check('the grown-up is told what was raised', /Play piano": coins changed from 5 to 10/.test((await L.text(page, '#home-flags')) || ''));
    await page.click('.key-btn[data-key="done"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await L.clearMoment(page);
    await page.click('#td-fun-play');
    await page.click('#td-done-fun');
    await L.clearMoment(page);
    s = await L.state(page);
    check('and the card pays 10', s.ledger[s.ledger.length - 1].taskId === 'play' && s.ledger[s.ledger.length - 1].amount === 10);
    await L.checkInvariants(page, 'after loading data changed by hand');

    // ---- Start fresh: the PIN twice. ----
    await L.unlock(page, '#/parent/settings?more=1');
    await page.click('#set-start-fresh');
    await page.waitForSelector('#fresh-go');
    check('"Start fresh" offers an export first and asks for the PIN twice', (await page.locator('#fresh-export').count()) === 1 && /type the PIN twice/.test(await L.text(page, '.sheet')));
    await page.click('#fresh-go');
    check('without the PIN nothing happens', /same 4-digit PIN/.test(await L.text(page, '.sheet')) && (await L.state(page)).meta.setupDone === true);
    await page.fill('#fresh-pin', '9999');
    await page.fill('#fresh-pin-again', '9999');
    await page.click('#fresh-go');
    await page.waitForFunction(() => /not right/i.test(document.querySelector('#fresh-error').textContent));
    check('a wrong PIN is refused', (await L.state(page)).meta.setupDone === true);
    await page.fill('#fresh-pin', '1234');
    await page.fill('#fresh-pin-again', '1234');
    await page.click('#fresh-go');
    await page.waitForFunction(() => window.ltApp.route.name === 'setup');
    s = await L.state(page);
    check('the right PIN, twice: everything is removed and setup starts again', s.meta.setupDone === false && s.ledger.length === 0 && s.pin === null && Object.keys(s.days).length === 0 && s.settings.childName === '');
    const left = await page.evaluate(() => Object.keys(localStorage).map((k) => k + ':' + localStorage.getItem(k).length));
    check('nothing of the old data is left in storage', left.every((k) => !/previous/.test(k)) && !/Sam|Alex|Bricky/.test(await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))), left.join(' '));
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // =====================================================================================================
  // A new device (tablet, empty browser): bring the file in through setup.
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at('2027-01-07', '16:00') }));
    const page = ctx.page;
    await L.goto(page, '');
    check('new device: an empty browser starts at setup, which offers "Bring in a backup file"', (await L.route(page)) === 'setup' && (await page.locator('#su-import').count()) === 1);
    await page.click('#su-import');
    check('new device: the PIN and recovery word come first, because no backup carries them', /Choose the PIN and the recovery word above first/.test(await L.text(page, '#su-error')) && (await page.locator('.sheet').count()) === 0);
    await page.fill('#su-pin-new', '2468');
    await page.fill('#su-pin-again', '2468');
    await page.fill('#su-pin-word', 'saucer');
    await chooseFile(page, () => page.click('#su-import'), exportedName, exported);
    await page.waitForSelector('#import-holds');
    check('new device: the sheet says which PIN is used, and has nothing to replace', /uses the one you have just chosen/.test(await L.text(page, '.sheet')) && !/This will replace/.test(await L.text(page, '.sheet')));
    await sheetButton(page, 'Bring it in');
    await page.waitForFunction(() => window.ltApp.route.name === 'parent');
    check('new device: there is never a moment without a PIN', (await page.evaluate(() => JSON.parse(localStorage.getItem('louis-task:v1')).pin !== null)) === true);
    const home = await L.words(page);
    check('new device: the grown-up area opens with what was waiting on the old one', /Choose the music in the car/.test(home) && /A <i>skate<\/i> park trip/.test(home));
    check('new device: typed text from the backup is plain characters', (await page.locator('#app i, #app b').count()) === 0);
    const s = await L.state(page);
    const old = JSON.parse(exported);
    check('new device: the whole history arrived', s.ledger.length >= old.ledger.length && s.monsters.owned.map((m) => m.name).join() === 'Rooky,Bricky' && s.monsters.hats.join() === 'party' && s.settings.childName === 'Sam'
      && s.shop.tickets.length === 1 && s.meta.setupDone === true && s.meta.welcomeDone === true);
    check('new device: homework that was waiting has landed by itself, a day later', (await L.wallet(page)).pending === 0);
    await page.click('.key-btn[data-key="done"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'today');
    await page.waitForSelector('#td-delivery, .fx-moment');
    if (await page.locator('#td-delivery').count()) await page.click('#td-delivery');
    await L.clearMoment(page);
    for (const id of ['td-later', 'td-finished']) await L.openFold(page, id);
    const today = await L.words(page);
    check('new device: Today carries on with his monster, his name and his tasks', /Sam/.test(today) && /Feed <b>the<\/b> cat/.test(today) && (await page.locator('#app b').count()) === 0, today.slice(0, 200));
    await L.checkLayout(page, 'Today on the new device');
    await L.shot(page, 'new-device-today', true);
    await page.click('#td-fun-chess');
    await page.click('#td-done-fun');
    await L.clearMoment(page);
    await L.checkInvariants(page, 'on the new device');
    await page.reload();
    await L.ready(page);
    check('new device: it is all still there after a reload, behind the new PIN', (await L.state(page)).monsters.owned.length === 2);
    await L.unlock(page, '#/parent', '2468');
    check('new device: the new PIN opens the grown-up area', true);
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // =====================================================================================================
  // A device that cannot save: everything stays in memory, and the grown-up is offered an export.
  // =====================================================================================================
  {
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(WED, '16:00') }));
    const page = ctx.page;
    await L.seed(page, { start: L.at(WED, '06:45') });
    await page.evaluate(() => {
      window.__setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function full() {
        const err = new Error('The quota has been exceeded.');
        err.name = 'QuotaExceededError';
        throw err;
      };
    });
    await page.click('#td-fun-chess');
    await page.click('#td-done-fun');
    await L.clearMoment(page);
    await page.waitForSelector('[data-banner="save"]');
    check('storage full: his screen says "This device cannot save right now. Ask a grown-up."', /This device cannot save right now\. Ask a grown-up\./.test(await L.text(page, '[data-banner="save"]')));
    check('storage full: the coins are kept in memory', (await L.wallet(page)).balance === 10);
    await L.checkLayout(page, 'Today with the cannot-save banner');
    await L.unlock(page, '#/parent');
    check('storage full: the grown-up gets a plain message with an Export button', /cannot save right now/.test(await L.text(page, '#home-save-problem')) && (await page.locator('#home-export').count()) === 1);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#home-export')]);
    const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    check('storage full: the export holds what is in memory', saved.ledger.length === 1 && saved.ledger[0].taskId === 'chess');
    await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
    await L.engine(page, 'return 1;');
    check('once the device can save again the message goes and the data is stored', (await page.evaluate(() => JSON.parse(localStorage.getItem('louis-task:v1')).ledger.length)) === 1
      && (await page.evaluate(() => window.ltApp.storage.saveError)) === null);
    problems.push(...ctx.problems.filter((p) => !/could not save|quota/i.test(p)));
    await ctx.context.close();
  }

  await L.finish(browser, problems);
});
