// What a child must not get at, and what a quick finger must not do: a second child's setup left half way, double taps
// where the next button comes up under the finger, and the task sheet on a phone held sideways.
// Run: node tests/e2e/guards.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;
const TUE = '2027-01-05';
const BUILD = `
  kit.playDay(state, '2027-01-04');
  for (const id of ['maths', 'english', 'puzzles']) { const t = state.tasks.find((x) => x.id === id); t.mode = 'check'; if (id === 'puzzles') t.repeat = { type: 'daily' }; }
  kit.must(rules.tick(state, kit.at('${TUE}', '15:00')));
  for (const id of ['maths', 'english', 'puzzles']) kit.must(rules.completeTask(state, { taskId: id, how: 'solo', now: kit.at('${TUE}', '15:30') }));
  rules.markDelivered(state);
`;

async function halfWay(browser) {
  const { page, problems } = await L.open(browser, { ...L.PHONE, time: L.at(TUE, '16:05') });
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: BUILD });
  await L.clearMoment(page);
  await L.unlock(page, '#/parent/settings', '1234');
  await page.click('#set-kids-add');
  await page.waitForSelector('#su-child');
  await page.fill('#su-child', 'Pat');
  await L.jumpTo(page, L.at(TUE, '17:30'));
  await page.reload();
  await page.waitForSelector('.page');
  await page.waitForTimeout(400);
  const route = await L.route(page);
  check('a second child half added, and the device put away: the PIN comes first', route === 'pin' && !(await page.locator('#su-next').count()), route);
  await L.typePin(page, '1234');
  await page.waitForSelector('#su-child', { timeout: 8000 });
  check('with the PIN the setup goes on', (await L.route(page)) === 'setup');
  return problems;
}

async function doubleTap(browser) {
  const { page, problems } = await L.open(browser, { ...L.PHONE, time: L.at(TUE, '16:05') });
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: BUILD });
  await L.clearMoment(page);
  await L.unlock(page, '#/parent', '1234');
  const left = () => page.locator('[id^="home-approve-K"]').count();
  const n = await left();
  const box = await page.locator('[id^="home-approve-K"]').first().boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(400);
  check('a double tap on "Approve" approves one', n === 3 && (await left()) === 2, `${n} -> ${await left()}`);
  return problems;
}

async function sideways(browser) {
  const { page, problems } = await L.open(browser, { width: 740, height: 360, time: L.at(TUE, '16:05') });
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: "kit.playDay(state, '2027-01-04'); rules.markDelivered(state);" });
  await L.clearMoment(page);
  for (const id of ['violin', 'maths']) {
    await page.evaluate((x) => document.querySelector(`#app [data-task="${x}"] button, #app [data-task="${x}"]`).click(), id);
    await page.waitForSelector('.sheet');
    await page.waitForTimeout(700);
    const hidden = await page.evaluate(async () => {
      const out = [];
      for (const b of document.querySelectorAll('.sheet button')) {
        if (b.disabled || !b.offsetParent) continue;
        b.scrollIntoView({ block: 'center' });
        await new Promise((ok) => setTimeout(ok, 30));
        const r = b.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!on || !(b === on || b.contains(on))) out.push(b.textContent.trim() || b.ariaLabel);
      }
      return out;
    });
    check(`${id}: every button of the sheet can be reached with the phone sideways`, hidden.length === 0, hidden.join(', '));
    await L.closeSheets(page);
  }
  return problems;
}

L.run(async (browser) => {
  const problems = [];
  for (const part of await Promise.all([halfWay(browser), doubleTap(browser), sideways(browser)])) problems.push(...part);
  await L.finish(browser, problems);
});
