// Small things that are easy to break: narrow phones, the keyboard, drafts, dates, printing and words that stay true.
// Run: node tests/e2e/details.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';
const LAPTOP = { width: 1366, height: 768 };
const start = L.at(MON, '06:45');
const go = async (page, name) => {
  await page.evaluate((n) => window.ltApp.go('#/' + n), name);
  await page.waitForFunction((n) => window.ltApp.route.name === n && !!document.querySelector('.page'), name);
  await page.waitForTimeout(100);
};

async function narrowPhone(browser) {
  const { context, page, problems } = await L.open(browser, { width: 360, height: 740, time: L.at(MON, '16:00') });
  await L.seed(page, { start, build: 'for (let i = 0; i < 42; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: "started", now })); rules.markDelivered(state);' });
  for (const name of ['coins', 'pet', 'shop']) {
    await go(page, name);
    const cut = await page.$eval('.topbar__title', (el) => el.scrollWidth - el.clientWidth);
    check('360 px wide with 1,260 coins: the title "' + name + '" is not cut', cut <= 0, String(cut));
  }
  const cutNames = [];
  for (const id of await L.read(page, "return state.shop.rewards.filter((r) => r.shelf !== 'hat' && r.active).map((r) => r.id);")) {
    await L.engine(page, `return shop.setGoal(state, { rewardId: '${id}' });`);
    await go(page, 'today');
    if (await page.$eval('.td-goal__name', (el) => el.scrollHeight - el.clientHeight > 1 || el.scrollWidth - el.clientWidth > 1)) cutNames.push(id);
  }
  check('360 px wide: every reward the app starts with can be read in full as the goal on Today', cutNames.length === 0, cutNames.join(' '));
  await L.checkLayout(page, 'Today on a narrow phone');
  await context.close();
  return problems;
}

async function otherTimer(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start });
  const startAnother = async (id) => {
    await go(page, 'today');
    await page.click('#td-card-' + id);
    await page.click('.sheet #td-start');
  };
  await startAnother('piano');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  await startAnother('violin');
  await page.waitForSelector('#td-other-words');
  check('a timer that has earned nothing yet can be swapped for another', (await page.locator('#td-other-replace').count()) === 1);
  await L.closeSheets(page);
  await L.forward(page, 7 * 60000);
  await startAnother('violin');
  await page.waitForSelector('#td-other-words');
  check('a session that has earned its coins is not thrown away: "Finish that one first"', (await page.locator('#td-other-replace').count()) === 0
    && /Play piano has earned its coins\. Finish that one first\./.test(await L.text(page, '#td-other-words')));
  await page.click('#td-other-open');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  await context.close();
  return problems;
}

async function keyboard(browser, size) {
  const tag = size.width + ' px, keyboard: ';
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start, build: 'for (let i = 0; i < 9; i += 1) kit.must(rules.grownupBonus(state, { amount: 30, reason: "started", now })); rules.markDelivered(state);' });
  for (const name of ['today', 'shop']) {
    await go(page, name);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const hidden = [];
    let last = '';
    for (let i = 0; i < 45; i += 1) {
      await page.keyboard.press('Tab');
      const now = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const r = el.getBoundingClientRect();
        const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { name: el.id || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20), seen: !!over && (el.contains(over) || over.contains(el)) };
      });
      if (!now) continue;
      if (!now.seen) hidden.push(now.name);
      last = now.name;
    }
    check(tag + 'nothing on ' + name + ' takes the focus while it is hidden under a bar', hidden.length === 0 && !!last, hidden.join(', '));
  }
  const heads = [];
  for (const [name, title] of [['pet', 'My Pet'], ['shop', 'Shop'], ['today', 'Today']]) {
    await page.locator('.bottombar a[href="#/' + name + '"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction((n) => window.ltApp.route.name === n, name);
    await page.waitForTimeout(100);
    heads.push(await page.evaluate((t) => document.title === t + ' - Louis Task' && document.activeElement.tagName === 'H1' && document.activeElement.textContent === t, title));
  }
  check(tag + 'a new page has its own title, and the focus goes to its heading', heads.every(Boolean), heads.join(' '));
  await go(page, 'today');
  await page.locator('#td-card-maths').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.sheet');
  await page.locator('.sheet button:has-text("Not today")').first().click();
  await page.locator('.sheet button:has-text("tired")').first().click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await page.waitForTimeout(150);
  check(tag + 'after "Not today" the focus is on the fold the card went into', (await page.evaluate(() => document.activeElement.id)) === 'td-finished-head');
  await context.close();
  return problems;
}

async function grownUps(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start });
  await L.unlock(page, '#/parent/settings?more=1');

  // Typed and not saved yet: still there after another setting changes, or after a look at another page.
  await page.fill('#set-child', 'Sammy');
  await page.fill('#set-wake', '06:30');
  await page.click('#set-theme-mint');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'mint');
  const boxes = () => page.evaluate(() => [document.querySelector('#set-child').value, document.querySelector('#set-wake').value,
    document.querySelector('#set-names-save').disabled, document.querySelector('#set-times-save').disabled].join());
  check('Settings: a theme tap keeps a typed name and time', (await boxes()) === 'Sammy,06:30,false,false', await boxes());
  check('Settings: the theme that was tapped shows as chosen', (await page.locator('.pa-theme[aria-pressed="true"]').getAttribute('data-theme')) === 'mint' && (await page.locator('.pa-theme[aria-pressed="true"]').count()) === 1);
  await go(page, 'parent/tasks');
  await go(page, 'parent/settings');
  check('Settings: both are still there after another page', (await boxes()) === 'Sammy,06:30,false,false', await boxes());
  await page.click('#set-names-save');
  await page.click('#set-times-save');
  const s1 = await L.state(page);
  check('Settings: both can then be saved', s1.settings.childName === 'Sammy' && s1.settings.wake === '06:30');
  const notes = await page.evaluate(() => document.querySelector('#note-sure').textContent + document.querySelector('#note-never').textContent + document.querySelector('#set-day').textContent);
  check('Settings: the notes name their sources and promise only what is so', /American Academy of Sleep Medicine/.test(notes) && !/pays 15 coins/.test(notes) && !/Anything (done after it starts|from that evening)/.test(notes));

  // The task form.
  await go(page, 'parent/tasks');
  const open = async (id) => {
    await page.evaluate((x) => { for (const b of document.querySelectorAll('button')) if (b.id === 'task-edit-' + x || b.id === 'task-change-' + x) b.click(); }, id);
    await page.waitForSelector('#task-name');
  };
  const ids = await page.evaluate(() => [...document.querySelectorAll('button[id*="chess"]')].map((b) => b.id).join());
  if (!/task-(edit|change)-chess/.test(ids)) check('the Change button of a task is found', false, ids);
  await open('chess');
  await page.locator('#task-name').press('End');
  await page.locator('#task-name').pressSequentially('x');
  await page.locator('#task-name').press('Backspace');
  await page.locator('.pa-seg-coins .seg__btn', { hasText: '15' }).click();
  await page.click('#task-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  check('a built-in name that was touched and put back does not stop the save', (await L.state(page)).tasks.find((t) => t.id === 'chess').coins === 15);

  await page.locator('button:has-text("Add a task")').first().click();
  await page.waitForSelector('#task-name');
  await page.fill('#task-name', 'Show and tell');
  await page.locator('.pa-seg-repeat .seg__btn', { hasText: 'One date' }).click();
  await page.fill('#task-date', '2020-01-01');
  await page.click('#task-save');
  check('a date that has gone is refused', /That date has gone/.test(await L.text(page, '#task-error')) && !(await L.state(page)).tasks.some((t) => t.name === 'Show and tell'));
  await page.fill('#task-date', '2027-01-16');
  await page.click('#task-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  check('a date to come is named in the message', /It is on his list on .*16 Jan/.test(await L.words(page)));

  await page.locator('button:has-text("Add a task")').first().click();
  await page.waitForSelector('#task-name');
  await page.fill('#task-name', 'Tidy my room');
  await page.locator('#task-more summary').click();
  await page.fill('#task-step-labels', 'Bed, Toys, Floor');
  await page.click('#task-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const tidy = (await L.state(page)).tasks.find((t) => t.name === 'Tidy my room');
  check('step names that were typed are steps', tidy.steps === 3 && tidy.stepLabels.join() === 'Bed,Toys,Floor', JSON.stringify([tidy.steps, tidy.stepLabels]));

  await open('piano');
  await page.locator('#task-more summary').click();
  for (let i = 0; i < 5; i += 1) await page.locator('#task-length-box button').last().click();
  check('a longer session changes the usual "Done means" line with it', (await page.inputValue('#task-done-means')) === '15 minutes of playing (5 on a busy day).', await page.inputValue('#task-done-means'));
  await page.evaluate(() => { const box = document.querySelector('#task-done-means'); box.value = '15 minutes of playing (10 on a busy day).'; box.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#task-length-box button').last().click();
  check('and so does the line a new family starts with', (await page.inputValue('#task-done-means')) === '16 minutes of playing (10 on a busy day).', await page.inputValue('#task-done-means'));
  await page.fill('#task-done-means', 'Until the end of the page.');
  await page.locator('#task-length-box button').last().click();
  check('but never the family\'s own words', (await page.inputValue('#task-done-means')) === 'Until the end of the page.');
  await L.closeSheets(page);
  await L.engine(page, "return rules.saveTask(state, { task: { id: 'violin', name: 'Play recorder' }, now });");
  const said = await page.evaluate(async () => {
    const lines = await import('./js/lines.js');
    return ['a', 'b', 'c', 'd', 'e'].map((seed) => lines.doneLine({ taskId: 'violin', how: 'solo', name: 'Play recorder', seed }, window.ltApp.state.settings)).join(' ');
  });
  check('a task with a new name is not praised under its old one', /Play recorder/.test(said) && !/violin/i.test(said), said);

  // The lock after printing: a closed print dialog is over, so hiding the page locks again.
  await go(page, 'parent/week');
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('afterprint')); });
  await L.openFold(page, 'wk-chart');
  await page.click('#wk-print');
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  check('after printing, the grown-up area locks when the screen goes off', (await page.evaluate(() => window.ltApp.parent.unlocked)) === false);
  await context.close();
  return problems;
}

async function startFresh(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start });
  await page.evaluate(() => localStorage.setItem('louis-task:v1:broken', '{"settings":{"childName":"Sam"},"oops'));
  await L.unlock(page, '#/parent/settings?more=1');
  await page.locator('button:has-text("Start fresh")').first().click();
  await page.fill('#fresh-pin', '1234');
  await page.fill('#fresh-pin-again', '1234');
  await page.click('#fresh-go');
  await page.waitForFunction(() => window.ltApp.route.name === 'setup');
  const left = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)));
  check('"Start fresh" also removes a kept copy of data that could not be read', !/broken|Sam/.test(left));
  await context.close();
  return problems;
}

/** The week chart as a PDF: how many A4 pages it takes. */
async function print(browser, n) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, LAPTOP, { time: L.at(MON, '16:00') }));
  await L.seed(page, {
    start, tasksOn: null,
    build: `for (const t of state.tasks.slice()) rules.setTaskActive(state, { taskId: t.id, active: true, now });
      for (let i = state.tasks.length; i < ${n}; i += 1) kit.must(rules.saveTask(state, { task: { name: 'Something else ' + i, coins: 10 }, now }));`,
  });
  await L.unlock(page, '#/parent/week');
  await page.evaluate(() => { window.print = () => {}; });
  await L.openFold(page, 'wk-chart');
  await page.click('#wk-print');
  const rows = await page.locator('.print-area tbody tr').count();           // the chart goes once it is printed
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  check('the week chart with ' + n + ' tasks prints on one page', pages === 1 && rows === n, pages + ' page, ' + rows + ' rows');
  if (L.SHOTS) require('fs').writeFileSync(require('path').join(L.SHOTS, 'chart-' + n + '.pdf'), pdf);
  await context.close();
  return problems;
}

/** The two long forms on small screens: every row keeps the height of its words. */
async function smallForms(browser, width, height) {
  const { context, page, problems } = await L.open(browser, { width, height, time: L.at('2027-01-04', '10:00') });
  await L.seed(page, { fresh: true, start: L.at('2027-01-04', '06:45') });
  const squashed = () => page.evaluate(() => [...document.querySelectorAll('.sheet__body > *')].filter((el) => el.scrollHeight > el.clientHeight + 3 && getComputedStyle(el).overflowY === 'visible' && el.clientHeight > 0)
    .map((el) => (el.id || el.className || el.tagName) + ' ' + el.clientHeight + '/' + el.scrollHeight).join(', '));
  for (const [where, open, save] of [['rewards', '[id^="reward-add-"]:enabled', '#reward-save'], ['tasks', 'button:has-text("Add a task")', '#task-save']]) {
    if (where === 'rewards') await L.unlock(page, '#/parent/rewards');
    else await page.evaluate(() => window.ltApp.go('#/parent/tasks'));
    await page.locator(open).first().click();
    await page.waitForSelector(save);
    await page.click(save);                                  // nothing typed: the line that says so takes room too
    await page.waitForTimeout(400);
    const bad = await squashed();
    check(`${width}x${height}: no row of the ${where} form is squashed`, bad === '', bad);
    await L.shot(page, `form-${where}-${width}`);
    await L.closeSheets(page);
  }
  await context.close();
  return problems;
}

/** Text set to twice its size: the grown-ups' tabs stay apart. */
async function largeText(browser, width) {
  const { context, page, problems } = await L.open(browser, { width, height: 740, time: L.at('2027-01-04', '10:00') });
  await L.seed(page, { fresh: true, start: L.at('2027-01-04', '06:45') });
  await L.unlock(page, '#/parent');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await page.waitForTimeout(200);
  const over = await page.evaluate(() => {
    const words = [...document.querySelectorAll('.parentnav__btn')].map((el) => { const x = document.createRange(); x.selectNodeContents(el); return x.getBoundingClientRect(); });
    return words.slice(1).filter((w, i) => w.left < words[i].right).length;
  });
  check(width + ' px, text twice as large: the tabs of the grown-ups\' pages do not run into each other', over === 0, String(over));
  await L.shot(page, 'large-text-' + width);
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const jobs = [
    () => largeText(browser, 320), () => largeText(browser, 390),
    () => smallForms(browser, 320, 640), () => smallForms(browser, 390, 664),
    () => narrowPhone(browser), () => otherTimer(browser), () => keyboard(browser, L.PHONE), () => keyboard(browser, LAPTOP),
    () => grownUps(browser), () => startFresh(browser), () => print(browser, 17), () => print(browser, 22),
  ];
  const problems = [];
  const next = async () => {
    while (jobs.length) problems.push(...await jobs.shift()());
  };
  await Promise.all([next(), next(), next(), next()]);
  await L.finish(browser, problems);
});
