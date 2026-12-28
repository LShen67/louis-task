// First run, from an empty browser: the four setup steps, the hand-over and the child's welcome.
// Phone: "My list", then "Start his welcome now". Tablet: opened during Goodnight with a "Gentle start",
// left for the morning, and the welcome waits until then.
// Run: node tests/e2e/first-run.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

async function setupSteps(page, o) {
  await L.goto(page, o.hash || '');
  check(o.tag + 'an empty browser opens on setup, whatever address was asked for', (await L.route(page)) === 'setup' && page.url().endsWith('#/setup'));
  await L.checkLayout(page, o.tag + 'setup step 1');
  await L.shot(page, o.tag + 'setup-1', true);

  // Step 1: refusals in plain words, then names, PIN twice and the recovery word.
  await page.click('#su-next');
  check(o.tag + 'no name: refused in plain words', /first name/i.test((await L.text(page, '#su-error')) || ''));
  await page.fill('#su-child', o.child);
  await page.fill('#su-friend', 'Alex');
  await page.fill('#su-pin-new', '1234');
  await page.fill('#su-pin-again', '4321');
  await page.fill('#su-pin-word', 'teapot');
  await page.click('#su-next');
  check(o.tag + 'two different PINs: refused', /not the same/i.test((await L.text(page, '#su-error')) || ''));
  await page.fill('#su-pin-again', '1234');
  await page.click('#su-next');
  await page.waitForSelector('#su-back');
  const kept = await page.evaluate(() => {
    const raw = localStorage.getItem('louis-task:v1') || '';
    const s = JSON.parse(raw);
    return { hasPin: !!(s.pin && s.pin.hash && s.pin.salt && s.pin.recoveryHash), plain: /1234|teapot/.test(JSON.stringify(s.pin)) };
  });
  check(o.tag + 'the PIN is kept only as a salted hash', kept.hasPin && !kept.plain);

  // Step 2: times and school days, with the sleep line.
  const two = await L.words(page);
  check(o.tag + 'step 2 shows the sleep window', /Sleep window: 11 hours, inside the 9 to 12 advised/.test(two));
  check(o.tag + 'step 2 says when Goodnight and the shop run', /Goodnight mode runs from 7 pm to 6:30 am/.test(two) && /shop is open from 6:30 am to 6 pm/.test(two));
  await L.checkLayout(page, o.tag + 'setup step 2');
  await L.shot(page, o.tag + 'setup-2', true);
  await page.click('#su-next');

  // Step 3: the list.
  await page.waitForSelector('#su-list-mine');
  check(o.tag + '"My list" is preselected', (await page.getAttribute('#su-list-mine', 'aria-pressed')) === 'true');
  const three = await L.words(page);
  check(o.tag + 'step 3 names both lists with their typical day', /About 140 coins on a typical day/.test(three) && /About 100 coins on a typical day/.test(three));
  if (o.gentle) {
    await page.click('#su-list-gentle');
    await page.waitForFunction(() => document.querySelector('#su-list-gentle').getAttribute('aria-pressed') === 'true');
    check(o.tag + 'Gentle start: six cards on, typical day about 100', /On from day one \(6\)/.test(await L.words(page)) && /about 100 coins/.test((await L.text(page, '#su-typical')) || ''));
  } else {
    check(o.tag + 'My list: twelve cards on, three extras off', /On from day one \(12\)/.test(three) && /Extras, off for now \(3\)/.test(three));
  }
  await L.checkLayout(page, o.tag + 'setup step 3');
  await L.shot(page, o.tag + 'setup-3', true);
  await page.click('#su-next');

  // Step 4: the starter shop with its time-to-earn lines.
  await page.waitForSelector('#su-finish');
  const four = await L.words(page);
  check(o.tag + 'step 4 shows the starter shop with estimates', new RegExp('At about ' + (o.gentle ? 100 : 140) + ' coins a day').test(four) && /if he saves a third/.test(four) && /His pet: food, colours, hats, rooms and toys/.test(four));
  await L.checkLayout(page, o.tag + 'setup step 4');
  await L.shot(page, o.tag + 'setup-4', true);
  await page.click('#su-finish');
  await page.waitForSelector('#su-handover');
  await page.waitForTimeout(200);

  const s = await L.state(page);
  const on = s.tasks.filter((t) => t.active).map((t) => t.id);
  check(o.tag + 'setup is finished and saved', s.meta.setupDone === true && s.meta.welcomeDone === false && s.settings.childName === o.child && s.settings.friendName === 'Alex');
  check(o.tag + 'the right cards are on', on.length === (o.gentle ? 6 : 12), on.join(' '));
  check(o.tag + 'every task pays 10 coins or more', s.tasks.every((t) => t.coins >= 10 && t.coins % 5 === 0));
  check(o.tag + 'screen time comes in 10 minutes, at most twice a day, and nothing is a thing to buy', s.shop.rewards.some((r) => r.id === 'r-screen' && r.active && r.perDay === 2 && /^10 minutes/.test(r.name)) && !s.shop.rewards.some((r) => /new |book|\bset$/i.test(r.name)));
  const done = await L.words(page);
  check(o.tag + 'the last page offers the hand-over and install help', /Hand over to/.test(done) && /Start his welcome now/.test(done) && /Leave it for the morning/.test(done) && /home screen/.test(done) && /recovery word/.test(done));
  check(o.tag + 'the grown-up area is open for the person who finished setup', await page.evaluate(() => window.ltApp.parent.unlocked === true));
  await L.checkLayout(page, o.tag + 'hand-over page');
  await L.shot(page, o.tag + 'handover', true);
}

async function welcome(page, o) {
  await page.waitForFunction(() => window.ltApp.route.name === 'welcome');
  check(o.tag + 'the welcome greets him by name, as plain characters', (await L.text(page, '.we-title')) === 'Hello, ' + o.child + '!' && (await page.locator('.we-title b').count()) === 0);
  check(o.tag + 'the three starter monsters are offered', (await page.locator('.we-monster').count()) === 3);
  check(o.tag + 'nothing can be confirmed before a monster is picked', await page.locator('#we-next').isDisabled());
  await L.checkLayout(page, o.tag + 'welcome: monster');
  await L.shot(page, o.tag + 'welcome-1');
  await page.click('#we-pick-blinkle');
  await page.click('#we-next');
  await page.waitForSelector('#we-name');
  await page.click('#we-paint-berry');
  check(o.tag + 'he picks a colour for his pet', (await page.getAttribute('#we-paint-berry', 'aria-pressed')) === 'true' && (await page.locator('.we-hero .monster').innerHTML()).includes('#F06FA6'));
  check(o.tag + 'its own name is offered', (await page.inputValue('#we-name')) === 'Blinkle');

  // A double tap must not run on into the next step.
  await page.fill('#we-name', 'Winky the Very Long Name');
  check(o.tag + 'a monster name is cut to 12 characters', (await page.inputValue('#we-name')).length === 12);
  await page.fill('#we-name', 'Winky');
  await page.waitForTimeout(450);
  await page.dblclick('#we-next');
  await page.waitForSelector('#we-theme-mint');
  await page.waitForTimeout(100);
  check(o.tag + 'a double tap stays on the next step', (await page.getAttribute('.we-step', 'data-step')) === 'theme');
  await L.checkLayout(page, o.tag + 'welcome: theme');
  await page.click('#we-theme-deepsea');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'deepsea');
  await L.shot(page, o.tag + 'welcome-theme-deepsea');
  await page.click('#we-theme-' + o.theme);
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, o.theme);
  check(o.tag + 'the theme changes as he taps', true);
  await page.waitForTimeout(450);
  await page.click('#we-next');
  await page.waitForSelector('.we-goal');
  check(o.tag + 'the goal cannot be confirmed before one is picked', await page.locator('#we-next').isDisabled());
  await L.checkLayout(page, o.tag + 'welcome: goal');
  await L.shot(page, o.tag + 'welcome-goal');
  const goals = await page.$$eval('.we-goal', (els) => els.map((e) => e.dataset.reward));
  const shop = await L.read(page, "return shop.shopView(state, now, { preview: true }).shelves.find((x) => x.id === 'big').items.map((x) => x.id);");
  check(o.tag + 'the goals are the big rewards of the Shop, without the outing', goals.length >= 5 && goals.join() === shop.filter((id) => id !== 'r-outing').join(), goals.join(' '));
  await page.click('#we-goal-r-seaside');
  await page.waitForFunction(() => !document.querySelector('#we-next').disabled);
  await page.waitForTimeout(450);
  await page.click('#we-next');
  await page.waitForSelector('.we-how');
  check(o.tag + 'three pictures: do it, tap it, look after your pet', (await page.locator('.we-how__card').count()) === 3 && /Do it.*Tap it.*Look after your pet/.test(await L.words(page)));
  await L.checkLayout(page, o.tag + 'welcome: how it works');
  await L.shot(page, o.tag + 'welcome-how');
  await page.waitForTimeout(450);
  await page.click('#we-next');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await page.waitForTimeout(300);

  const s = await L.state(page);
  check(o.tag + 'the welcome is finished and saved', s.meta.welcomeDone === true && s.monsters.companionId === 'blinkle' && s.monsters.owned[0].name === 'Winky'
    && s.monsters.owned[0].paint === 'berry' && s.pet.freePaint === false && s.ledger.length === 0
    && s.settings.theme === o.theme && s.shop.goalRewardId === 'r-seaside');
  const today = await L.words(page);
  check(o.tag + 'Today opens with his monster, an empty wallet and his goal', /Winky/.test(today) && /0 of [\d,]+\. [\d,]+ to go\./.test(today) && (await L.text(page, '[data-wallet-n]')) === '0');
  await L.checkLayout(page, o.tag + 'the first Today');
  await L.shot(page, o.tag + 'today-first', true);
}

L.run(async (browser) => {
  const problems = [];

  // ---- Phone, a Monday afternoon: My list, start the welcome now. ----
  {
    const o = { tag: 'phone: ', child: 'Sam', gentle: false, theme: 'lagoon' };
    const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at('2027-01-04', '16:00') }));
    const page = ctx.page;
    await setupSteps(page, Object.assign({ hash: '#/today' }, o));
    await page.click('#su-start');
    await welcome(page, o);
    check(o.tag + '"A grown-up is here" is showing during the hand-over', (await page.locator('[data-banner="preview"]').count()) === 1);
    await page.click('#preview-finish');
    await page.waitForTimeout(200);
    check(o.tag + 'Finish ends it and Today stays', (await page.locator('[data-banner="preview"]').count()) === 0 && (await L.route(page)) === 'today');
    check(o.tag + 'the grown-up area is locked again', await page.evaluate(() => window.ltApp.parent.unlocked === false));

    // A reload keeps everything, and setup cannot be run twice.
    await page.reload();
    await L.ready(page);
    check(o.tag + 'after a reload the app opens on Today', (await L.route(page)) === 'today');
    await page.evaluate(() => window.ltApp.go('#/setup'));
    await page.waitForFunction(() => window.ltApp.route.name !== 'today', null, { timeout: 5000 }).catch(() => {});
    check(o.tag + 'setup now sits behind the PIN', (await L.route(page)) === 'pin');
    await L.checkInvariants(page, o.tag + 'after the first run');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  // ---- Tablet, first opened in the evening: typed markup as a name, Gentle start, left for the morning. ----
  {
    const o = { tag: 'tablet: ', child: '<b>Sam</b>', gentle: true, theme: 'mint' };
    const ctx = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at('2027-01-04', '19:30') }));
    const page = ctx.page;
    await setupSteps(page, Object.assign({ hash: '#/parent/tasks' }, o));
    check(o.tag + 'setup works during Goodnight, and says so', /It is Goodnight time now/.test(await L.words(page)));
    check(o.tag + 'a typed name with markup shows as plain characters', /Hand over to <b>Sam<\/b>/.test(await L.words(page)) && (await page.locator('#su-handover b').count()) === 0);
    await page.click('#su-later');
    await page.waitForFunction(() => window.ltApp.route.name === 'parent');
    check(o.tag + '"Leave it for the morning" goes to the grown-up area', true);
    await L.checkLayout(page, o.tag + 'grown-ups home on day one');
    await page.click('.key-btn[data-key="done"]');
    await page.waitForFunction(() => window.ltApp.route.name === 'goodnight');
    check(o.tag + 'his screens show Goodnight: the welcome waits until morning', (await L.state(page)).meta.welcomeDone === false);
    await L.shot(page, o.tag + 'goodnight-before-welcome');

    await L.jumpTo(page, L.at('2027-01-05', '07:10'));
    await page.waitForFunction(() => window.ltApp.route.name === 'welcome');
    check(o.tag + 'in the morning the welcome is waiting', true);
    await welcome(page, o);
    const s = await L.state(page);
    check(o.tag + 'Gentle start prices the shop for a typical day of 100', s.shop.rewards.find((r) => r.id === 'r-outing').price === 1800 && s.shop.rewards.filter((r) => r.shelf === 'hat').every((r) => r.price === 30));
    check(o.tag + 'the companion greets him by his typed name, as text', /<b>Sam<\/b>/.test((await L.text(page, '[data-td-bubble]')) || '') && (await page.locator('[data-td-bubble] b').count()) === 0);
    await L.checkInvariants(page, o.tag + 'after the first run');
    problems.push(...ctx.problems);
    await ctx.context.close();
  }

  await L.finish(browser, problems);
});
