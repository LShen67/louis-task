// His savings pot in My coins, from the first coins he puts aside to what grew on Monday; the way there from the Shop;
// and a device in use when the pot, outside time and reading something he chose came in.
//   node tests/e2e/pot.cjs [http://127.0.0.1:8123/]

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';

async function pot(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at(MON, '16:00') }));
  const go = async (hash) => { await page.evaluate((x) => window.ltApp.go(x), hash); await page.waitForTimeout(150); };
  const inPot = () => L.read(page, 'return levels.potOf(state);');
  const balance = async () => (await L.wallet(page)).balance;
  await L.seed(page, { start: L.at(MON, '06:45') });

  await go('#/coins');
  check(tag + 'with no coins at all there is no pot to talk about', (await page.locator('#co-pot').count()) === 0);
  await L.engine(page, "const r = rules.addCoins(state, { amount: 340, now }); rules.markDelivered(state); return r;");
  await go('#/shop');
  await page.click('#sh-to-pot');
  await page.waitForTimeout(200);
  check(tag + 'the Shop leads to it', (await L.route(page)) === 'coins' && /My savings pot/.test(await L.text(page, '#co-pot')));
  check(tag + 'an empty pot says what it is for, and shows no zero', /Put coins aside here, and more grow\./.test(await L.text(page, '#co-pot')) && !/\b0\b/.test(await L.text(page, '#co-pot'))
    && (await page.locator('#co-pot-out').count()) === 0);

  await page.click('#co-pot-in');
  await page.waitForTimeout(300);
  check(tag + 'he picks how many go in', (await page.locator('[id^="co-move-"]').allInnerTexts()).join('|') === '50|100|200|All 340|Leave them');
  await L.checkLayout(page, tag + 'how many coins');
  await L.shot(page, tag + 'pot-amounts');
  await page.click('#co-move-200');
  await page.waitForTimeout(500);
  check(tag + 'one tap moves them', (await inPot()) === 200 && (await balance()) === 140 && (await page.locator('.sheet').count()) === 0);
  const words = await L.text(page, '#co-pot');
  check(tag + 'and it says what grows, and when', /Leave them in, and 20 coins more grow on Monday 11 January\./.test(words) && /5 coins grow for every 50 that stay in for a whole week, Monday to Sunday\. 50 a week at most\./.test(words), words);
  check(tag + 'his history says where they went', /Into my savings pot/.test(await L.text(page, '.co-days')));
  check(tag + 'no zero is shown for looking', /You can open the app on the iPad just to look\. 10 times a day are free\./.test(await L.text(page, '#co-opens')));
  await L.checkLayout(page, tag + 'My coins with a pot');
  await L.shot(page, tag + 'pot', true);

  await page.click('#co-pot-out');
  await page.waitForTimeout(300);
  await page.click('#co-move-50');
  await page.waitForTimeout(500);
  check(tag + 'coins come out again', (await inPot()) === 150 && (await balance()) === 190);
  await page.click('#co-pot-out');
  await page.waitForTimeout(300);
  await page.click('#co-move-no');
  await page.waitForTimeout(300);
  check(tag + '"Leave them" changes nothing', (await inPot()) === 150);
  await go('#/shop');
  check(tag + 'the Shop says what is in it', /150 coins in it/.test(await L.text(page, '#sh-to-pot')));
  await page.click('#sh-all');
  await page.click('#sh-see-r-film, #sh-see-r-outing');
  await page.waitForTimeout(300);
  check(tag + 'a reward that is still too dear says what is in the pot', /to go\. You have 150 coins in your savings pot\./.test(await L.text(page, '#sh-after')), await L.text(page, '#sh-after'));
  await L.closeSheets(page);
  await page.click('#sh-all');
  await L.checkLayout(page, tag + 'the Shop with the pot');
  await L.shot(page, tag + 'pot-shop', true);

  // His goal: the bar, the shelf and the sheet all say the same number, with the pot counted.
  await L.engine(page, "return shop.setGoal(state, { rewardId: 'r-set' });");
  await go('#/shop');
  const said = async (sel) => (/([\d,]+) to go/.exec((await L.text(page, sel)) || '') || [])[1];
  if (!(await page.locator('#sh-see-r-set').count())) await page.click('#sh-all');
  const three = [await said('#sh-goal'), await said('#sh-see-r-set .sh-row__togo')];
  await page.click('#sh-see-r-set');
  await page.waitForTimeout(400);
  three.push(await said('#sh-after'));
  check(tag + 'his goal has one number everywhere', three.every((x) => x && x === three[0]) && /That counts the 150 coins in your savings pot\./.test(await L.text(page, '#sh-after')), three.join(' / '));
  await L.closeSheets(page);
  await L.engine(page, "state.shop.goalRewardId = null; return { ok: true };");

  await L.jumpTo(page, L.at('2027-01-11', '07:30'));
  await page.waitForTimeout(600);
  const news = await page.locator('body').innerText();
  check(tag + 'on Monday it has grown, and he is told', (await inPot()) === 165 && (await balance()) === 190 && /My savings pot grew by 15 coins/.test(news), news.slice(0, 200));
  await L.shot(page, tag + 'pot-grew');
  await L.clearMoment(page);

  await L.unlock(page, '#/parent');
  await page.waitForTimeout(300);
  check(tag + 'a grown-up sees it on Home', /In his savings pot: 165 coins\./.test(await L.text(page, '#home-pot')));
  // Very large text and a big wallet: the key stays on the screen.
  await L.engine(page, "rules.addCoins(state, { amount: 10000, now }); rules.addCoins(state, { amount: 2345, now }); rules.markDelivered(state); return { ok: true };");
  await page.setViewportSize({ width: 320, height: 568 });
  await go('#/coins');
  await page.evaluate(() => { document.documentElement.style.fontSize = '30px'; });
  await page.waitForTimeout(150);
  await L.checkLayout(page, tag + 'five digits and very large text');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.setViewportSize({ width: size.width, height: size.height });
  await L.checkInvariants(page, tag + 'the pot');
  await context.close();
  return problems;
}

/** A device in use when these came in: both cards come on from that day, homework comes off, and nothing else on it changes. */
async function cards(browser) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
  await L.seed(page, { start: L.at(MON, '06:45') });
  const list = () => L.read(page, 'return state.tasks.filter((t) => t.active).map((t) => t.id);');
  const was = await list();
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('louis-task:v1'));
    s.shop.set = 11;
    localStorage.setItem('louis-task:v1', JSON.stringify(s));
  });
  await page.reload();
  await L.ready(page);
  await L.clearMoment(page);
  const now = await list();
  check('the update: "Outside time" and "Read something I chose" are on, homework is off, and the rest is as it was', now.filter((id) => !was.includes(id)).sort().join(',') === 'outside,read'
    && was.filter((id) => !now.includes(id)).sort().join(',') === 'english,maths', now.join(','));
  check('the update: nothing had to be repaired', (await page.evaluate(() => (window.ltApp.storage.notes || []).length)) === 0);
  const today = await L.words(page);
  check('the update: no homework on Today', !/homework/i.test(today));
  check('the update: reading is on Today, outside time not yet', /Read something I chose/.test(today) && !/Outside time/.test(today));
  // Three others first: teeth, chess and play.
  await L.engine(page, "return kit.must(rules.completeTask(state, { taskId: 'brush-am', how: 'solo', already: true, now }));");
  for (const [i, id] of ['chess', 'play'].entries()) {
    check(`after ${i + 1}: outside time is not there`, (await page.locator('#td-card-outside').count()) === 0);
    await page.click('#td-fun-' + id);
    await page.click('.sheet #td-done-fun');
    await page.waitForTimeout(500);
    await L.clearMoment(page);
  }
  check('after three it shows up by itself', (await page.locator('#td-card-outside').count()) === 1);
  await L.checkLayout(page, 'Today with outside time');
  await L.shot(page, 'two-cards', true);
  await page.click('#td-card-outside');
  await page.click('#td-done-solo');
  await page.waitForTimeout(500);
  check('and he can tick it', ((await L.state(page)).days[MON].ticks.outside || []).length === 1);
  await L.clearMoment(page);
  await L.unlock(page, '#/parent/tasks');
  await page.waitForTimeout(300);
  await page.locator('#task-list').getByText('Outside time').first().scrollIntoViewIfNeeded();
  check('a grown-up sees the rule in Tasks', /Shows up after 3 other tasks/.test(await L.text(page, '#task-list')));
  await L.shot(page, 'two-cards-parent');
  await L.checkInvariants(page, 'the two cards');
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([pot(browser, L.PHONE, 'phone: '), pot(browser, L.TABLET, 'tablet: '), cards(browser)])).flat();
  await L.finish(browser, problems);
});
