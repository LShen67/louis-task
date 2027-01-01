// The three timers, run to the end with the clock: brush (four corners, cannot be skipped), music (nothing
// before 5:00, a mini from 5:00, the full session at its length, never both) and focus (the far-look, a proper
// break, a late look without coins, the daily cap). Timers keep their time across a reload, do not start during
// Goodnight, and what Goodnight does to a running timer.
// Run: node tests/e2e/timers.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const MON = '2027-01-04';

async function start(page, taskId) {
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  await L.showCard(page, taskId);
  await page.click('#td-card-' + taskId);
  await page.click('.sheet #td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
}

async function startFocus(page) {
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  await page.click('#td-focus');
  await page.click('.sheet #td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
}

const ledgerSize = async (page) => (await L.state(page)).ledger.length;

L.run(async (browser) => {
  const problems = [];
  const ctx = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '07:05') }));
  const page = ctx.page;
  await L.seed(page);

  // Count the notes the app plays, to see that the corners tick and the timers chime.
  const countSounds = () => page.evaluate(() => {
    if (window.__notes === undefined) {
      window.__notes = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && AC.prototype.createOscillator) {
        const orig = AC.prototype.createOscillator;
        AC.prototype.createOscillator = function patched() {
          window.__notes += 1;
          return orig.apply(this, arguments);
        };
      }
    }
    return window.__notes;
  });
  await countSounds();

  // ------------------------------------------------------------------ Brush
  check('brush: the engine refuses a tick with no timer', (await L.engine(page, "return rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now });")).error === 'need-timer');
  await start(page, 'brush-am');
  check('brush: starts at 2:00 on the top left', (await L.text(page, '#tm-time')) === '2:00' && /top left/i.test((await L.text(page, '#tm-corner')) || ''));
  check('brush: no done button while it runs', (await page.locator('#tm-done-solo').count()) === 0);
  check('brush: the engine refuses a tick before the two minutes are up', (await L.engine(page, "return rules.completeTask(state, { taskId: 'brush-am', how: 'solo', now });")).error === 'timer-short');
  await L.checkLayout(page, 'brush timer');
  await L.shot(page, 'timer-brush');
  const corners = [await L.text(page, '#tm-corner')];
  const notesBefore = await countSounds();
  for (let i = 0; i < 3; i += 1) {
    await L.forward(page, 30000);
    corners.push(await L.text(page, '#tm-corner'));
  }
  check('brush: the lit corner moves every 30 seconds through all four', new Set(corners).size === 4, corners.join(' | '));
  check('brush: a soft tick sounds as the corner moves', (await countSounds()) > notesBefore);
  check('brush: 1 minute 30 in, the clock reads 0:30', (await L.text(page, '#tm-time')) === '0:30');

  // A reload in the middle keeps the time (it runs on the stored start time).
  await page.reload();
  await L.ready(page);
  await page.evaluate(() => window.ltApp.go('#/timer'));
  await page.waitForSelector('#tm-time');
  check('brush: a reload keeps the time and the corner', /^0:(2\d|30)$/.test(await L.text(page, '#tm-time')) && (await L.text(page, '#tm-corner')) === corners[3], await L.text(page, '#tm-time'));

  // Stop early: nothing is saved, and it says so neutrally.
  await page.click('#tm-stop');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check('brush: stopping early saves nothing and says so kindly', /Stopped early\. Nothing was saved, and that's fine\./.test(await L.words(page)) && (await ledgerSize(page)) === 0 && (await L.state(page)).timer === null);
  await L.forward(page, 4000);

  // To the end.
  await start(page, 'brush-am');
  await L.forward(page, 121000);
  check('brush: at the end "Spit, don\'t rinse." and the same question as any must-do', /Spit, don't rinse\./.test(await L.words(page)) && (await page.locator('#tm-done-solo').count()) === 1 && (await page.locator('#tm-done-reminded').count()) === 1);
  await L.shot(page, 'timer-brush-end');
  await page.click('#tm-done-reminded');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  let w = await L.wallet(page);
  check('brush: "Someone reminded me" pays the full 10 coins', w.balance === 10 && (await page.getAttribute('#td-card-brush-am', 'data-status')) === 'reminded');
  check('brush: it cannot be started twice in a day', (await L.engine(page, "return rules.startTimer(state, { taskId: 'brush-am', now });")).error === 'already-done');

  // ------------------------------------------------------------------ Music
  await L.jumpTo(page, L.at(MON, '16:00'));
  await start(page, 'piano');
  check('music: counts up from 0:00 with marks at 5:00 and 10:00', (await L.text(page, '#tm-time')) === '0:00' && /Mini at 5:00/.test(await L.words(page)) && /Full at 10:00/.test(await L.words(page)));
  await L.forward(page, 3 * 60000);
  check('music: before 5:00 nothing can be finished', (await page.locator('#tm-mini').count()) === 0 && (await page.locator('#tm-full').count()) === 0);
  check('music: the engine refuses a tick before 5:00', (await L.engine(page, "return rules.completeTask(state, { taskId: 'piano', how: 'solo', now });")).ok === false);
  await page.click('#tm-stop');
  await page.waitForSelector('#tm-stop-yes');
  check('music: stopping before 5:00 asks "Want to carry on later?" and saves nothing', /Want to carry on later\?/.test(await L.words(page)));
  await L.shot(page, 'timer-music-stop');
  await page.click('#tm-stop-no');
  await page.waitForTimeout(150);
  check('music: "Keep playing" keeps the time', /^3:0\d$/.test(await L.text(page, '#tm-time')), await L.text(page, '#tm-time'));
  await page.click('#tm-stop');
  await page.click('#tm-stop-yes');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check('music: stopped early, no coins and no tick', (await ledgerSize(page)) === 1 && (await page.getAttribute('#td-card-piano', 'data-status')) === 'todo');
  await L.forward(page, 4000);

  // A mini from 5:00.
  await start(page, 'piano');
  await L.forward(page, 5 * 60000 + 1000);
  check('music: from 5:00 "Finish as a mini (10 coins)" appears and the ring keeps going', /Finish as a mini \(10 coins\)/.test((await L.text(page, '#tm-mini')) || ''));
  await L.checkLayout(page, 'music timer');
  await page.click('#tm-mini');
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  w = await L.wallet(page);
  check('music: the mini pays 10', w.balance === 20);
  check('music: mini or full, not both', (await L.engine(page, "return rules.startTimer(state, { taskId: 'piano', now });")).error === 'already-done');

  // The full session, with a reload on the way.
  await start(page, 'violin');
  await L.forward(page, 6 * 60000);
  await page.reload();
  await L.ready(page);
  await page.evaluate(() => window.ltApp.go('#/timer'));
  await page.waitForSelector('#tm-time');
  check('music: a reload keeps the session going', /^6:0\d$/.test(await L.text(page, '#tm-time')), await L.text(page, '#tm-time'));
  await L.forward(page, 4 * 60000 + 1000);
  check('music: at the full length "Full session done (15 coins)"', /Full session done \(15 coins\)/.test((await L.text(page, '#tm-full')) || '') && (await page.locator('#tm-mini').count()) === 0);
  await page.click('#tm-full');
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  w = await L.wallet(page);
  const violin = (await L.state(page)).ledger.filter((e) => e.taskId === 'violin');
  check('music: the full session pays 15 as one entry', w.balance === 35 && violin.length === 1 && violin[0].amount === 15);

  // ------------------------------------------------------------------ Focus
  await startFocus(page);
  check('focus: a 20:00 ring and the promise about the chime', (await L.text(page, '#tm-time')) === '20:00' && /When it chimes, look far away within 10 minutes\./.test(await L.words(page)));
  await L.checkLayout(page, 'focus timer');
  await L.shot(page, 'timer-focus');
  check('focus: there is no pause, only Stop', (await page.locator('#tm-stop').count()) === 1 && !/pause/i.test(await L.words(page)));
  await L.forward(page, 10 * 60000);
  check('focus: the far-look cannot start before the chime', (await page.locator('#tm-look').count()) === 0 && (await L.engine(page, "return rules.focusLook(state, { mode: 'look', now });")).error === 'too-early');
  const notesAtTen = await countSounds();
  await L.forward(page, 10 * 60000 + 1000);
  check('focus: it chimes at zero', (await countSounds()) > notesAtTen);
  check('focus: "Look far away." with one thing to spot and two ways to rest', /Look far away\./.test(await L.words(page)) && /Can you spot (a|an) \w+\?/.test(await L.words(page))
    && (await page.locator('#tm-look').count()) === 1 && (await page.locator('#tm-break').count()) === 1);
  const notesAtChime = await countSounds();
  await L.forward(page, 61000);
  check('focus: the chime repeats once after a minute', (await countSounds()) > notesAtChime);
  await page.click('#tm-look');
  await page.waitForTimeout(150);
  check('focus: "I\'m looking" runs a 20-second ring', /Keep looking far away\./.test(await L.words(page)));
  check('focus: the engine will not finish before the 20 seconds are up', (await L.engine(page, 'return rules.focusFinish(state, { now });')).error === 'too-early');
  await L.forward(page, 21000);
  check('focus: "Eyes rested. That was your 1st far-look today." with 10 coins', /Eyes rested\./.test(await L.words(page)) && /1st far-look today/.test(await L.words(page)) && (await L.wallet(page)).balance === 45);
  await L.clearMoment(page);
  check('focus: then "Another 20 minutes" or "I\'ve finished"', (await page.locator('#tm-again').count()) === 1 && (await page.locator('#tm-finished').count()) === 1);

  // Second session: a proper break counts the same, once 20 seconds have passed.
  await page.click('#tm-again');
  await page.waitForFunction(() => window.ltApp.state.timer && window.ltApp.state.timer.phase === 'focus');
  await L.forward(page, 20 * 60000 + 1000);
  await page.click('#tm-break');
  await page.waitForSelector('#tm-back');
  check('focus: "Proper break": "I\'m back" waits for 20 seconds', await page.locator('#tm-back').isDisabled());
  await L.forward(page, 25000);
  await page.click('#tm-back');
  await page.waitForTimeout(300);
  check('focus: a proper break pays the same 10 coins', (await L.wallet(page)).balance === 55 && /2nd far-look today/.test(await L.words(page)));
  await L.clearMoment(page);

  // Third session: he comes back more than 10 minutes after the chime. Still offered, a dot, no coins.
  await page.click('#tm-again');
  await page.waitForFunction(() => window.ltApp.state.timer && window.ltApp.state.timer.phase === 'focus');
  await L.forward(page, 20 * 60000 + 1000);
  await L.forward(page, 11 * 60000);
  check('focus: after 10 minutes the far-look is still offered, in neutral words, with a fresh timer', /No coins for this one/.test(await L.words(page)) && (await page.locator('#tm-look').count()) === 1 && (await page.locator('#tm-fresh').count()) === 1);
  await L.shot(page, 'timer-focus-late');
  await page.click('#tm-look');
  await L.forward(page, 21000);
  check('focus: a late far-look is logged without coins', (await L.wallet(page)).balance === 55 && (await L.state(page)).days[MON].ticks.focus.length === 3 && (await L.state(page)).days[MON].ticks.focus[2].paid === false);
  await L.clearMoment(page);

  // Stop ends a session early with no coins.
  await page.click('#tm-again');
  await page.waitForFunction(() => window.ltApp.state.timer && window.ltApp.state.timer.phase === 'focus');
  await L.forward(page, 5 * 60000);
  await page.click('#tm-stop');
  await page.click('#tm-stop-yes');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check('focus: Stop ends it with no coins: "Stopped early. That\'s fine."', /Stopped early\. That's fine\./.test(await L.words(page)) && (await L.wallet(page)).balance === 55);
  await L.forward(page, 4000);

  // The cap: 5 paid sessions a day. The engine plays three more paid sessions (as if in the morning), then the next says coins are done.
  await L.engine(page, "for (const t of ['08:00', '09:00', '10:00']) kit.focus(state, kit.at('2027-01-04', t)); return 1;");
  await L.jumpTo(page, L.at(MON, '18:10'));
  check('focus: five paid sessions and five filled eye dots', (await L.wallet(page)).balance === 85 && (await page.getAttribute('#td-focus', 'data-paid')) === '5'
    && (await L.read(page, 'return rules.dayView(state, null, now).focus.dots.length;')) === 5);
  await L.checkLayout(page, 'Today with five eye dots');
  await L.shot(page, 'five-dots', true);
  await page.click('#td-focus');
  await page.waitForSelector('.sheet #td-start');
  check('focus: before a sixth paid session: "Coins for this are done for today"', /Coins for this are done for today/.test(await L.text(page, '.sheet')));
  await page.click('.sheet #td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  await L.forward(page, 20 * 60000 + 1000);
  await page.click('#tm-look');
  await L.forward(page, 21000);
  check('focus: a later session still runs and adds a small dot, without coins', (await L.wallet(page)).balance === 85 && (await L.read(page, 'return rules.dayView(state, null, now).focus.extra;')) === 2);
  await L.clearMoment(page);
  check('focus: sessions never give solo stars', (await L.state(page)).days[MON].ticks.focus.every((t) => t.how === null));

  // ------------------------------------------------------------------ Goodnight and timers
  // A chime while another child screen is open (18:31): the shell chimes and says where the timer is.
  await page.click('#tm-again');
  await page.waitForFunction(() => window.ltApp.state.timer && window.ltApp.state.timer.phase === 'focus');
  await page.evaluate(() => window.ltApp.go('#/pet'));
  await page.waitForFunction(() => window.ltApp.route.name === 'pet');
  const notesOnPet = await countSounds();
  await L.forward(page, 20 * 60000 + 2000);
  check('focus: on the My Pet screen the timer still chimes and says where it is', (await countSounds()) > notesOnPet && /Time to look far away/.test(await L.words(page)));

  // A focus session still running when Goodnight starts ends quietly.
  await L.jumpTo(page, L.at(MON, '19:00'));
  await L.forward(page, 61000, 500);
  check('goodnight: a focus session still running ends quietly', (await L.route(page)) === 'goodnight' && (await L.state(page)).timer === null && (await L.wallet(page)).balance === 85);
  check('goodnight: no timer starts during Goodnight', (await L.engine(page, "return rules.startTimer(state, { taskId: 'brush-pm', now });")).error === 'goodnight');

  await L.checkInvariants(page, 'after the timers');
  problems.push(...ctx.problems);
  await ctx.context.close();

  // "I have already done it": coins at once, without the timer.
  {
    const c4 = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '16:00') }));
    const p4 = c4.page;
    await L.seed(p4, { start: L.at(MON, '06:45') });
    const openCard = async (id) => {
      await L.clearMoment(p4);
      await L.showCard(p4, id);
      await p4.click('#td-card-' + id);
      await p4.waitForSelector('.sheet #td-start');
    };
    const balance = async () => (await L.wallet(p4)).balance;

    await openCard('violin');
    await L.checkLayout(p4, 'violin sheet');
    await L.shot(p4, 'already-violin');
    await p4.click('#td-already');
    check('already: violin counts the whole time, and a mini is one tap more', (await p4.locator('#td-done-solo').isEnabled()) && /The whole time/.test(await L.text(p4, '.sheet')) && /It was a mini \(5 minutes: 10 coins\)/.test(await L.text(p4, '#td-length-mini')));
    await p4.click('#td-already-back');
    check('already: "Back" shows the timer again', (await p4.locator('.sheet #td-start').count()) === 1);
    await p4.click('#td-already');
    await p4.click('#td-length-mini');
    check('already: a slip there can be put right', /A mini/.test(await L.text(p4, '.sheet')) && (await p4.locator('#td-length-full').count()) === 1);
    await p4.click('#td-length-full');
    await L.checkLayout(p4, 'already, how long');
    await L.shot(p4, 'already-length');
    await p4.click('#td-done-solo');
    await p4.waitForFunction(() => window.ltApp.wallet().balance === 15);
    check('already: the full session pays 15 at once', (await p4.getAttribute('#td-card-violin', 'data-status')) === 'solo');

    // The timer is already running: the way out is on its screen too.
    await start(p4, 'piano');
    await L.forward(p4, 60000);
    await L.checkLayout(p4, 'music timer with "already"');
    await L.shot(p4, 'already-timer');
    await p4.click('#td-already');
    await p4.click('#td-length-mini');
    await L.forward(p4, 2000);
    await p4.click('#td-done-reminded');
    await p4.waitForFunction(() => window.ltApp.route.name === 'today');
    await p4.waitForSelector('.fx-moment');
    let s4 = await L.state(p4);
    check('already: from the running timer the mini pays 10 and the timer goes', (await balance()) === 25 && s4.timer === null && s4.days[MON].ticks.piano[0].variant === 'mini');

    await openCard('brush-am');
    await p4.click('#td-already');
    check('already: teeth know no mini', (await p4.locator('#td-length-mini').count()) === 0);
    await p4.click('#td-done-reminded');
    await p4.waitForFunction(() => window.ltApp.wallet().balance === 35);
    check('already: teeth pay their 10', true);

    await L.clearMoment(p4);
    await p4.click('#td-focus');
    await p4.click('.sheet #td-already');
    await p4.waitForFunction(() => window.ltApp.wallet().balance === 45);
    check('already: an eye break pays its 10', (await L.state(p4)).days[MON].ticks.focus.length === 1);
    await L.clearMoment(p4);
    await p4.click('#td-focus');
    await p4.click('.sheet #td-already');
    await p4.waitForTimeout(200);
    check('already: the next eye break waits until there was time for one', (await balance()) === 45 && /just had an eye break/.test(await p4.locator('body').innerText()));
    await L.closeSheets(p4);
    await L.checkInvariants(p4, 'after "I have already done it"');
    problems.push(...c4.problems);
    await c4.context.close();
  }

  // A Fun task with a timer and steps; a full session as short as the mini; a card that is not on tomorrow.
  {
    const FRI = '2027-01-08';
    const c5 = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(FRI, '16:00') }));
    const p5 = c5.page;
    await L.seed(p5, { start: L.at(FRI, '06:45'), build: `
      kit.must(rules.saveTask(state, { task: { name: 'Drums', kind: 'fun', coins: 20, timer: { type: 'music', fullMinutes: 10, miniMinutes: 5, miniCoins: 10 } }, now }));
      kit.must(rules.saveTask(state, { task: { name: 'Puzzle', kind: 'fun', coins: 20, steps: 2 }, now }));
      kit.must(rules.saveTask(state, { task: { id: 'piano', timer: { type: 'music', fullMinutes: 5, miniMinutes: 5, miniCoins: 10 } }, now }));
      kit.must(rules.addCoins(state, { amount: 10, reason: 'x'.repeat(60), now }));
    ` });
    await L.clearMoment(p5);
    const ids = await L.read(p5, "return Object.fromEntries(state.tasks.filter((t) => t.custom).map((t) => [t.name, t.id]));");
    await p5.click('#td-fun-' + ids.Puzzle);
    check('a Fun task waits for its steps', await p5.locator('#td-done-fun').isDisabled());
    await p5.click('#td-step-1');
    await p5.click('#td-step-2');
    check('and can then be done', await p5.locator('#td-done-fun').isEnabled());
    await L.closeSheets(p5);
    await p5.click('#td-fun-' + ids.Drums);
    await p5.click('.sheet #td-start');
    await p5.waitForFunction(() => window.ltApp.route.name === 'timer');
    await L.forward(p5, 10 * 60000 + 1000);
    await p5.click('#tm-full');
    check('a Fun task has one Done at the end of its timer', (await p5.locator('#tm-done-fun').count()) === 1 && (await p5.locator('#tm-done-solo').count()) === 0);
    await p5.click('#tm-done-fun');
    await p5.waitForFunction(() => window.ltApp.route.name === 'today');
    await L.clearMoment(p5);
    await L.showCard(p5, 'piano');
    await p5.click('#td-card-piano');
    check('a session as short as its mini says one length', /5 minutes in all/.test(await L.words(p5)) && !/mini/.test(await L.text(p5, '.sheet')));
    await p5.click('#td-already');
    check('and offers no mini', (await p5.locator('#td-length-mini').count()) === 0);
    await L.closeSheets(p5);
    await L.showCard(p5, 'maths');
    await p5.click('#td-card-maths');
    await p5.click('#td-not-today');
    await p5.click('#td-face-tired');
    await p5.waitForTimeout(150);
    check('on Friday homework is not promised for tomorrow', !/will be here tomorrow/.test(await p5.locator('body').innerText()));
    await L.unlock(p5, '#/parent');
    await L.checkLayout(p5, 'grown-ups Home with one very long word');
    problems.push(...c5.problems);
    await c5.context.close();
  }

  // A brush timer already running at Goodnight may finish; a music session past 5:00 is saved as a mini.
  {
    const c2 = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at(MON, '18:59') }));
    const p2 = c2.page;
    await L.seed(p2, { start: L.at(MON, '06:45') });
    await start(p2, 'brush-pm');
    await L.forward(p2, 61000, 500);
    check('goodnight: a brush timer that was running may finish', (await L.route(p2)) === 'timer' && (await L.state(p2)).timer !== null);
    await L.checkLayout(p2, 'brush timer on a tablet');
    await L.forward(p2, 61000, 500);
    await p2.click('#tm-done-solo');
    await p2.waitForFunction(() => window.ltApp.route.name === 'goodnight');
    check('goodnight: it pays its 10 coins and then the Goodnight screen shows', (await L.wallet(p2)).balance === 10 && (await p2.locator('.fx-moment').count()) === 0);
    problems.push(...c2.problems);
    await c2.context.close();

    const c3 = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at(MON, '18:53') }));
    const p3 = c3.page;
    await L.seed(p3, { start: L.at(MON, '06:45') });
    await start(p3, 'piano');
    await L.forward(p3, 8 * 60000, 600);
    const s3 = await L.state(p3);
    const tick = (s3.days[MON].ticks.piano || [])[0];
    check('goodnight: a music session past 5:00 is saved as a mini, without fanfare', (await L.route(p3)) === 'goodnight' && !!tick && tick.variant === 'mini' && tick.coins === 10 && tick.auto === true
      && (await p3.locator('.fx-moment').count()) === 0);
    await L.jumpTo(p3, L.at('2027-01-05', '07:05'));
    await p3.waitForSelector('.fx-moment[data-fx="delivery"]', { timeout: 5000 });
    check('goodnight: the saved mini is in the morning delivery', /Play piano \(mini\): saved at Goodnight/.test(await L.text(p3, '.fx-moment')));
    await L.clearMoment(p3);
    await L.checkInvariants(p3, 'after a session saved at Goodnight');
    problems.push(...c3.problems);
    await c3.context.close();
  }

  await L.finish(browser, problems);
});
