// The grown-up area, as the daily minute and the weekly look: the PIN pad (wrong tries, the one-minute rest,
// the recovery word), approve and "not yet", tickets, wishes, a surprise bonus with its reason, the week with
// day repair and corrections, tasks (the 10-coin floor, coin changes that wait for tomorrow), rewards (the
// frozen goal price), settings, and the locks.
// Run: node tests/e2e/grown-ups.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const L = require('./lib.cjs');
const { check } = L;

const TUE = '2027-01-05';
const MARKUP = '<img src=x onerror=alert(1)>';
// Monday played in full. Tuesday: homework ticked and waiting, violin folded away as "Too tricky",
// one ticket bought and two wishes made.
const BUILD = `
  shop.setGoal(state, { rewardId: 'r-book' });
  kit.playDay(state, '2027-01-04');
  kit.playDay(state, '2027-01-05', { approve: false, skip: ['violin'] });
  kit.must(rules.skipTask(state, { taskId: 'violin', reason: 'tricky', now: kit.at('2027-01-05', '17:00') }));
  kit.must(shop.buy(state, { rewardId: 'r-film', now: kit.at('2027-01-05', '17:30') }));
  kit.must(shop.addWish(state, { icon: '🛹', text: '<i>Skate</i> park trip', now: kit.at('2027-01-05', '17:35') }));
  kit.must(shop.addWish(state, { icon: '🍦', text: 'Ice cream for breakfast', now: kit.at('2027-01-05', '17:36') }));
  rules.markDelivered(state);
`;

const tab = async (page, name, route) => {
  await page.click('.parentnav__btn[data-tab="' + name + '"]');
  await page.waitForFunction((r) => window.ltApp.route.name === r, route);
  await page.waitForTimeout(100);
};
const toastGone = (page) => L.forward(page, 7000, 100);
const sw = (page, id) => page.locator('#' + id).evaluate((el) => el.click());

async function pinPad(page, tag) {
  await page.click('.key-btn[data-key="grownups"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'pin');
  check(tag + 'the key opens the PIN pad', /Type the PIN/.test(await L.words(page)) && (await page.locator('.pin-key[data-digit]').count()) === 10);
  await L.checkLayout(page, tag + 'PIN pad');
  await L.shot(page, tag + 'pinpad');
  await L.typePin(page, '1111');
  await page.waitForFunction(() => /not right/.test(document.querySelector('#pin-msg').textContent));
  check(tag + 'a wrong PIN: plain words and the tries left', /That is not right\. 4 tries left\./.test(await L.text(page, '#pin-msg')) && (await L.route(page)) === 'pin');
  for (let i = 0; i < 4; i += 1) {
    await L.typePin(page, '2222');
    await page.waitForTimeout(350);
  }
  await page.waitForSelector('#pin-pause');
  check(tag + 'five wrong tries: a calm one-minute rest with no clock', /Too many wrong tries/.test(await L.text(page, '#pin-pause')) && !/\d+ ?s|seconds|:\d\d/.test(await L.text(page, '#pin-pause'))
    && await page.locator('#pin-key-1').isDisabled());
  check(tag + 'the right PIN does nothing during the rest', (await L.engine(page, 'return 1;')) === 1 && (await page.evaluate(() => window.ltApp.parent.unlocked)) === false);
  await L.forward(page, 62000, 500);
  await page.waitForSelector('#pin-key-1:not([disabled])');
  check(tag + 'after a minute the keys work again', true);

  // Forgot the PIN: the recovery word sets a new one.
  await page.click('#pin-forgot');
  await page.waitForSelector('#pin-reset-word');
  await page.fill('#pin-reset-word', 'kettle');
  await page.fill('#pin-reset-new', '4321');
  await page.fill('#pin-reset-again', '4321');
  await page.click('#pin-reset-save');
  await page.waitForFunction(() => !document.querySelector('#pin-reset-error').hidden);
  check(tag + 'a wrong recovery word is refused', (await L.route(page)) === 'pin');
  await page.fill('#pin-reset-word', '  TeaPot ');
  await page.click('#pin-reset-save');
  await page.waitForFunction(() => window.ltApp.route.name === 'parent');
  check(tag + 'the recovery word (any capitals) sets a new PIN and opens the area', await page.evaluate(() => window.ltApp.parent.unlocked === true));
  await toastGone(page);
}

async function home(page, tag) {
  const words = await L.words(page);
  check(tag + 'Home lists the homework waiting, with what he said', /Waiting for a grown-up/.test(words) && /Maths homework/.test(words) && /He said: by myself/.test(words) && /Approve all \(2\)/.test(words));
  check(tag + 'Home shows the ticket to honour and the wishes, typed text as plain characters', /Choose the family film/.test(await L.text(page, '#home-tickets')) && /<i>Skate<\/i> park trip/.test(await L.text(page, '#home-wishes')) && (await page.locator('#home-wishes i').count()) === 0);
  check(tag + 'the digest has one sentence to say out loud and the "not today" reason', /One thing to say out loud/i.test(await L.text(page, '#home-sentence')) && /Play violin: Too tricky/.test(await L.text(page, '#home-skipped')));
  await L.checkLayout(page, tag + 'grown-ups Home');
  await L.shot(page, tag + 'home', true);

  // "Not yet" with a note: back to to-do, no fine.
  const waiting = await L.read(page, 'return rules.waitingList(state);');
  const english = waiting.find((x) => x.taskId === 'english');
  const before = await L.wallet(page);
  await page.click('#home-notyet-' + english.tickId);
  await page.fill('#notyet-note', 'Two questions left ' + MARKUP);
  await page.click('#notyet-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  let s = await L.state(page);
  check(tag + '"Not yet" puts the card back to to-do and takes nothing away', !s.days[TUE].ticks.english && (await L.wallet(page)).balance === before.balance && (await L.wallet(page)).pending === 20);
  check(tag + '"Not yet" keeps a sun already given', s.days[TUE].sunny === true);
  await toastGone(page);

  // Approve: the coins are his, and they reach him as a delivery, not as a party on this screen.
  await page.click('#home-approve-all');
  await page.waitForSelector('#home-waiting-none');
  check(tag + '"Approve" pays the homework coins', (await L.wallet(page)).balance === before.balance + 20 && (await L.wallet(page)).pending === 0 && (await page.locator('.fx-moment').count()) === 0);
  await toastGone(page);

  // The ticket: hand back needs a reason; "Given" stamps it.
  const ticket = (await L.state(page)).shop.tickets[0];
  await page.click('#ticket-back-' + ticket.id);
  await page.click('#handback-save');
  check(tag + 'a grown-up hand-back needs a reason he can read', /Say why first/.test(await L.text(page, '.sheet')));
  await page.click('#handback-cancelled');
  await page.click('#handback-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  s = await L.state(page);
  check(tag + 'handing back refunds the ticket in full', s.shop.tickets[0].state === 'returned' && (await L.wallet(page)).balance === before.balance + 20 + 150);
  await toastGone(page);
  const second = await L.engine(page, "return shop.buy(state, { rewardId: 'r-music', now, preview: true }).ticket.id;");
  await page.click('#ticket-given-' + second);
  check(tag + '"Given" asks first: nothing has happened yet', /can no longer be handed back/.test(await L.text(page, '.sheet')) && (await L.state(page)).shop.tickets.find((t) => t.id === second).state === 'waiting');
  await page.click('.sheet .btn:has-text("Yes, given")');
  await page.waitForFunction((id) => window.ltApp.state.shop.tickets.find((t) => t.id === id).state === 'enjoyed', second);
  check(tag + '"Given" stamps the ticket "Enjoyed" and keeps it', (await L.engine(page, `return shop.handBack(state, { ticketId: '${second}', by: 'child', now });`)).error === 'ticket-closed');
  await toastGone(page);

  // Wishes: decline with a reason; price the other onto a shelf with room.
  s = await L.state(page);
  const [w1, w2] = s.shop.wishes;
  await page.click('#wish-no-' + w2.id);
  await page.fill('#decline-typed', 'Not for breakfast ' + MARKUP);
  await page.click('#decline-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  check(tag + '"Not this one" keeps the reason for him to read', (await L.state(page)).shop.wishes[1].state === 'declined' && /Not for breakfast/.test((await L.state(page)).shop.wishes[1].reply));
  await toastGone(page);
  await page.click('#wish-price-' + w1.id);
  await page.waitForSelector('#wish-save');
  check(tag + 'pricing a wish: full shelves are marked, and the estimate is shown', /Small \(full\)/.test(await L.text(page, '.sheet')) && /At about 100 coins a day/.test(await L.text(page, '#wish-estimate')));
  await L.checkLayout(page, tag + 'price-a-wish sheet');
  await page.click('#wish-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  s = await L.state(page);
  const granted = s.shop.rewards.find((r) => r.name === '<i>Skate</i> park trip');
  check(tag + 'the wish becomes a reward on the Big goal shelf', s.shop.wishes[0].state === 'granted' && !!granted && granted.shelf === 'big' && granted.price >= 10);
  await toastGone(page);

  // Coins straight into his wallet: any amount, no reason needed, and a slip can be taken back.
  const purse = async () => (await L.read(page, 'return rules.wallet(state).balance;'));
  const had = await purse();
  await page.click('#home-add-open');
  await page.waitForSelector('#add-save');
  await page.click('#add-quick-100');
  check(tag + 'adding coins says what his wallet goes to', (await L.text(page, '#add-sum')).includes('to ' + (had + 100).toLocaleString('en-GB') + ' coins') && /Add 100 coins/.test(await L.text(page, '#add-save')), await L.text(page, '#add-sum'));
  await L.checkLayout(page, tag + 'add-coins sheet');
  await L.shot(page, tag + 'add-coins');
  await page.fill('#add-amount', '250');
  await page.fill('#add-reason', 'Old <b>star</b> chart');
  check(tag + 'any amount can be typed', /Add 250 coins/.test(await L.text(page, '#add-save')));
  await page.click('#add-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const gifts = (await L.state(page)).ledger.filter((e) => e.type === 'gift');
  check(tag + 'the coins are in his wallet, once', gifts.length === 1 && gifts[0].amount === 250 && (await purse()) === had + 250);
  check(tag + 'the card shows what was added last, as plain text', /Last added: 250 coins \(Old <b>star<\/b> chart\)/.test(await L.text(page, '#home-added')));
  await toastGone(page);
  await page.click('#home-take-back');
  await page.click('.sheet .btn >> text=Take them back');
  await page.waitForFunction(() => !document.querySelector('#home-added'));
  check(tag + 'coins added by mistake can be taken back', (await purse()) === had);
  await toastGone(page);

  // A surprise bonus needs a reason; "Brushing looked good" is offered once a week.
  await page.click('#home-bonus-open');
  await page.waitForSelector('#bonus-save');
  check(tag + 'the bonus offers 10, 20 or 30 and the reason chips with the playmate\'s name', /Started without being asked/.test(await L.text(page, '.sheet')) && /Helped Alex/.test(await L.text(page, '.sheet')) && (await page.locator('.pa-seg-bonus .seg__btn').count()) === 3);
  await L.shot(page, tag + 'bonus-sheet');
  await page.click('#bonus-save');
  check(tag + 'a bonus without a reason is refused', /Say why first/.test(await L.text(page, '#bonus-error')));
  await page.click('.pa-seg-bonus .seg__btn[data-value="20"]');
  await page.click('#bonus-brushing');
  await page.click('#bonus-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const bonus = (await L.state(page)).ledger.filter((e) => e.type === 'bonus' && e.sub === 'grownup');
  check(tag + 'the bonus lands with its reason', bonus.length === 1 && bonus[0].amount === 20 && /Brushing looked good/.test(bonus[0].reason) && bonus[0].away === true);
  await toastGone(page);
  await page.click('#home-bonus-open');
  await page.waitForSelector('#bonus-save');
  check(tag + '"Brushing looked good" is offered once a week', await page.locator('#bonus-brushing').isDisabled());
  await L.closeSheets(page);
}

async function week(page, tag) {
  await tab(page, 'week', 'parent/week');
  const view = await L.read(page, 'return insight.weekView(state, null, now);');
  const cells = await page.$$eval('#wk-grid [data-status]', (els) => els.map((e) => e.dataset.status));
  const wanted = view.rows.flatMap((r) => r.cells.map((c) => c.status));
  check(tag + 'the week grid is the engine\'s, cell for cell', cells.length === wanted.length && cells.every((c, i) => c === wanted[i]), cells.length + ' / ' + wanted.length);
  check(tag + 'the week shows coins earned, one line on how it is going, and the "not today" reasons', /coins earned/.test(await L.words(page)) && /going well|Worth a look|too early/.test(await L.text(page, '#wk-line')) && /Play violin \(Too tricky\)/.test(await L.text(page, '#wk-skips')));
  await L.checkLayout(page, tag + 'grown-ups Week');
  await L.shot(page, tag + 'week', true);

  // The printable week chart: one table of his tasks and the seven days, with typed names as text.
  const printed = await page.evaluate(() => new Promise((resolve) => {
    window.print = () => {
      const area = document.querySelector('body > .print-area');
      resolve(area ? { rows: area.querySelectorAll('tbody tr').length, cols: area.querySelectorAll('thead th').length, text: area.textContent.slice(0, 200) } : null);
      window.dispatchEvent(new Event('afterprint'));
    };
    document.querySelector('#wk-print').click();
    setTimeout(() => resolve(null), 3000);
  }));
  check(tag + '"Print week chart" hands the browser one grid: his tasks by the seven days', !!printed && printed.rows === 10 && printed.cols === 8, JSON.stringify(printed));
  check(tag + 'the chart is tidied away after printing', (await page.locator('body > .print-area').count()) === 0);

  // The numbers for one task, only when they are asked for.
  check(tag + 'no percentages until a task is tapped', !/%/.test(await L.words(page)));
  await page.click('#wk-task-piano');
  await page.waitForSelector('#wk-numbers');
  check(tag + 'tapping a task shows its numbers', /of the last/.test(await L.text(page, '#wk-numbers')) && /% done, 4 weeks/.test(await L.text(page, '#wk-numbers')) && /% by himself/.test(await L.text(page, '#wk-numbers')));
  await L.checkLayout(page, tag + 'numbers for a task');
  await page.locator('.sheet').getByRole('button', { name: 'OK' }).click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));

  // Day repair: add yesterday's missed tick. Full coins, shown to him as "Added by a grown-up".
  let before = await L.wallet(page);
  await L.openFold(page, 'wk-fix');
  await page.click('#wk-add-reminded-violin');
  await page.waitForFunction(() => !!window.ltApp.state.days['2027-01-05'].ticks.violin);
  let s = await L.state(page);
  let added = s.ledger[s.ledger.length - 1];
  check(tag + 'a tick added by a grown-up pays full coins', added.amount === 15 && added.sub === 'added' && added.by === 'parent' && (await L.wallet(page)).balance === before.balance + 15);
  await toastGone(page);

  // Star to tick: coins never move.
  before = await L.wallet(page);
  await page.click('#wk-how-piano');
  await page.waitForSelector('.sheet');
  check(tag + 'changing a star asks first, and says: ask about it, do not fine it', /Coins never move/.test(await L.text(page, '.sheet')) && /ask about it\. Do not fine it\./.test(await L.text(page, '.sheet')));
  await page.locator('.sheet').getByRole('button', { name: 'Change to a tick' }).click();
  await page.waitForFunction(() => window.ltApp.state.days['2027-01-05'].ticks.piano[0].how === 'reminded');
  check(tag + 'a star changed to a tick moves no coins and leaves a line in his history', (await L.wallet(page)).balance === before.balance
    && /Play piano: Changed to 'with a reminder' by a grown-up/.test(JSON.stringify(await L.read(page, 'return rules.history(state, { limit: 5 });'))));
  await toastGone(page);

  // "Undo this entry": only that task's coins, with a reason, and bonuses stay.
  const bonusesBefore = (await L.state(page)).ledger.filter((e) => e.type === 'bonus').length;
  const lifetimeBefore = (await L.wallet(page)).lifetime;
  await page.click('#wk-undo-brush-am');
  await page.waitForSelector('#undo-save');
  check(tag + '"Tapped by mistake" is picked already', (await page.getAttribute('#undo-mistake', 'aria-pressed')) === 'true');
  await page.click('#undo-mistake');
  await page.click('#undo-save');
  check(tag + 'a correction needs a reason', /Pick one of the reasons/.test(await L.text(page, '.sheet')));
  await page.click('#undo-mistake');
  await page.click('#undo-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  s = await L.state(page);
  const corr = s.ledger[s.ledger.length - 1];
  check(tag + '"Undo this entry" takes back that task\'s coins only', corr.type === 'correction' && corr.amount === -10 && (await L.wallet(page)).balance === before.balance - 10 && !s.days[TUE].ticks['brush-am']);
  check(tag + 'bonuses, suns and coins earned are untouched by a correction', s.ledger.filter((e) => e.type === 'bonus').length === bonusesBefore && s.days[TUE].sunny === true && (await L.wallet(page)).lifetime === lifetimeBefore);
  check(tag + 'the correction shows in his history with its reason', /Grown-up correction: Brush teeth \(morning\)\. Tapped by mistake/.test(JSON.stringify(await L.read(page, 'return rules.history(state, { limit: 3 });'))));
  await toastGone(page);

  // A rest day.
  await page.selectOption('#wk-fix-day', '2027-01-04');
  await page.waitForTimeout(150);
  await sw(page, 'wk-rest');
  await page.waitForFunction(() => window.ltApp.state.days['2027-01-04'].restDay === true);
  check(tag + 'a day can be marked as a rest day', true);
  await sw(page, 'wk-rest');
  await page.waitForFunction(() => window.ltApp.state.days['2027-01-04'].restDay === false);
  await toastGone(page);
  await L.checkInvariants(page, tag + 'after day repair');
}

async function tasks(page, tag) {
  await tab(page, 'tasks', 'parent/tasks');
  check(tag + 'Tasks lists the library: 10 on, 7 off', /10 on, 7 off/.test(await L.words(page)) && (await page.locator('[id^="task-on-"]').count()) === 17);
  await L.checkLayout(page, tag + 'grown-ups Tasks');
  await L.shot(page, tag + 'tasks', true);

  // Add a task: the coin picker has no value under 10.
  await page.click('#task-add');
  await page.waitForSelector('#task-name');
  const choices = await page.$$eval('.pa-seg-coins .seg__btn', (els) => els.map((e) => e.dataset.value));
  check(tag + 'the coin picker offers 10, 15, 20 and 30 only', choices.join(',') === '10,15,20,30', choices.join(','));
  await L.checkLayout(page, tag + 'add-task form');
  await L.shot(page, tag + 'task-form', true);
  await page.click('#task-save');
  check(tag + 'a task needs a name', /Give it a name first/.test(await L.text(page, '.sheet')));
  await page.fill('#task-name', 'one two three four five');
  await page.click('#task-save');
  check(tag + 'more than 4 words is refused', /4 words or fewer/.test(await L.text(page, '.sheet')));
  await page.fill('#task-name', 'Feed ' + MARKUP);
  await page.click('.pa-seg-coins .seg__btn[data-value="30"]');
  await page.click('.pa-seg-when .seg__btn[data-value="evening"]');
  await page.click('#task-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  let s = await L.state(page);
  const made = s.tasks.find((t) => t.custom);
  check(tag + 'the new task is on his list at once', !!made && made.active && made.coins === 30 && made.block === 'evening' && made.name === 'Feed ' + MARKUP);
  check(tag + 'its typed name shows as plain characters here', (await page.locator('#task-list img').count()) === 0 && (await L.text(page, '#task-list')).includes(MARKUP));
  await toastGone(page);

  // The engine raises anything lower than 10, however it is asked.
  const low = await L.engine(page, "return rules.saveTask(state, { task: { name: 'Cheap one', coins: 3, block: 'morning', repeat: { type: 'daily' } }, now });");
  check(tag + 'the engine raises a 3-coin task to 10 and says so', low.ok && low.task.coins === 10 && low.notes.length === 1, JSON.stringify(low.notes));
  const lowEdit = await L.engine(page, "return rules.saveTask(state, { task: { id: 'chess', coins: 0 }, now });");
  check(tag + 'and a 0-coin change to an existing task', lowEdit.ok && (await L.state(page)).tasks.find((t) => t.id === 'chess').coins >= 10 && ((await L.state(page)).tasks.find((t) => t.id === 'chess').coinsNext || 10) >= 10);

  // A coin change to an existing task waits for tomorrow.
  await page.click('#task-edit-piano');
  await page.waitForSelector('#task-name');
  await page.click('.pa-seg-coins .seg__btn[data-value="20"]');
  check(tag + 'the form says the new coins start tomorrow', /Today it still pays 15\. The new coins start tomorrow/.test(await L.text(page, '#task-coin-note')));
  await page.click('#task-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  s = await L.state(page);
  const piano = s.tasks.find((t) => t.id === 'piano');
  check(tag + 'a coin change is kept for tomorrow: a price is never raised on the day', piano.coins === 15 && piano.coinsNext === 20 && piano.coinsNextFrom === '2027-01-06');
  await toastGone(page);

  // Switch a task off and on; move one.
  await sw(page, 'task-on-violin');
  await page.waitForFunction(() => window.ltApp.state.tasks.find((t) => t.id === 'violin').active === false);
  check(tag + 'a task can be switched off (it is never deleted)', (await L.state(page)).tasks.some((t) => t.id === 'violin'));
  await sw(page, 'task-on-violin');
  await page.waitForFunction(() => window.ltApp.state.tasks.find((t) => t.id === 'violin').active === true);
  const orderBefore = (await L.read(page, 'return defaults.tasksInOrder(state).map((t) => t.id);')).indexOf('english');
  await page.click('#task-up-english');
  await page.waitForTimeout(150);
  check(tag + 'the arrows change the card order', (await L.read(page, 'return defaults.tasksInOrder(state).map((t) => t.id);')).indexOf('english') === orderBefore - 1);

  // Graduate a task: a medal, 100 coins once, and it leaves the paid list. Never automatic.
  const beforeGrad = await L.wallet(page);
  await page.click('#task-edit-play');
  await page.waitForSelector('#task-name');
  await page.locator('#task-more > summary').click();
  await page.click('#task-graduate');
  await page.waitForSelector('.pa-graduate-sheet');
  check(tag + 'graduating asks first and says what it means', /no longer pays coins/.test(await L.text(page, '.pa-graduate-sheet')) && /Do this together/.test(await L.text(page, '.pa-graduate-sheet')));
  await page.locator('.pa-graduate-sheet').getByRole('button', { name: 'Yes, graduate it' }).click();
  await page.waitForFunction(() => window.ltApp.state.tasks.find((t) => t.id === 'play').stage === 'graduated');
  s = await L.state(page);
  check(tag + 'graduation pays 100 coins, once', (await L.wallet(page)).balance === beforeGrad.balance + 100 && s.ledger.filter((e) => e.key === 'graduation:play').length === 1
    && (await L.engine(page, "return rules.graduateTask(state, { taskId: 'play', now });")).error === 'graduated');
  check(tag + 'a graduated task leaves his paid list from then on', (await L.read(page, "return defaults.isScheduled(state, defaults.findTask(state, 'play'), time.addDays(rules.today(state, now), 1));")) === false);
  await toastGone(page);
  await L.checkInvariants(page, tag + 'after editing tasks');
}

async function rewards(page, tag) {
  await tab(page, 'rewards', 'parent/rewards');
  const words = await L.words(page);
  check(tag + 'Rewards shows the typical day and an estimate beside each price', /A typical day is about \d+ coins/.test(words) && (words.match(/about \d+ days?/g) || []).length >= 11);
  check(tag + 'the pinned goal says its price is frozen', /His goal: price frozen at 800/.test(words));
  await L.checkLayout(page, tag + 'grown-ups Rewards');
  await L.shot(page, tag + 'rewards', true);
  check(tag + 'the engine refuses a new price for the pinned goal', (await L.engine(page, "return shop.saveReward(state, { reward: { id: 'r-book', price: 900 } });")).error === 'goal-frozen');
  await page.click('#reward-edit-r-story');
  await page.waitForSelector('#reward-name');
  await page.fill('#reward-name', 'Choose the pudding ' + MARKUP);
  await page.click('#reward-price-more');
  await page.click('#reward-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const story = (await L.state(page)).shop.rewards.find((r) => r.id === 'r-story');
  check(tag + 'a reward can be renamed and repriced at once', story.price === 50 && story.name.startsWith('Choose the pudding'));
  check(tag + 'typed reward names are plain characters', (await page.locator('.page img').count()) === 0);
  await toastGone(page);
}

async function settings(page, tag) {
  await tab(page, 'settings', 'parent/settings');
  check(tag + 'Settings starts with times, names and sync only', (await page.isVisible('#set-times')) && (await page.isVisible('#set-names')) && (await page.isVisible('#set-sync')) && !(await page.isVisible('#set-day')));
  await L.shot(page, tag + 'settings-first', true);
  await L.openFold(page, 'set-more');
  await L.checkLayout(page, tag + 'grown-ups Settings');
  await L.shot(page, tag + 'settings', true);
  await sw(page, 'set-holiday');
  await page.waitForFunction(() => window.ltApp.state.settings.schoolHoliday === true);
  check(tag + 'the school holiday switch hides homework still to do, at once', (await L.read(page, "return rules.dayView(state, null, now).cards.some((c) => c.taskId === 'english');")) === false);
  await sw(page, 'set-holiday');
  await page.waitForFunction(() => window.ltApp.state.settings.schoolHoliday === false);
  await page.click('#set-theme-deepsea');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'deepsea');
  await L.checkLayout(page, tag + 'Settings in Deep Sea');
  await L.shot(page, tag + 'settings-deepsea');
  await page.click('#set-theme-lagoon');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'lagoon');
  check(tag + 'themes change at once', true);

  // Times: the engine checks them, and Goodnight and shop hours follow.
  await page.fill('#set-lights', '21:00');
  await page.click('#set-times-save');
  await page.waitForFunction(() => window.ltApp.state.settings.lightsOut === '21:00');
  check(tag + 'a later lights-out moves Goodnight and shop hours with it', /Goodnight mode runs from 8 pm/.test(await L.text(page, '#set-times')) && /6:30 am to 7 pm/.test(await L.text(page, '#set-times')));
  check(tag + 'the engine refuses a lights-out outside 6 pm to 11 pm', (await L.engine(page, "return rules.saveSettings(state, { patch: { lightsOut: '15:00' }, now });")).error === 'bad-setting');
  await page.fill('#set-lights', '20:00');
  await page.click('#set-times-save');
  await page.waitForFunction(() => window.ltApp.state.settings.lightsOut === '20:00');

  // Names typed here are text everywhere.
  await page.fill('#set-child', MARKUP.slice(0, 20));
  await page.click('#set-names-save');
  await page.waitForFunction(() => window.ltApp.state.settings.childName.startsWith('<img'));
  await toastGone(page);

  // The three notes: plain words, and only links that leave politely.
  const notes = await L.text(page, '#set-notes');
  check(tag + 'the three notes are there', /How to use this well/.test(notes) && /How sure are we\?/.test(notes) && /What this app will never do/.test(notes));
  const links = await page.$$eval('#set-notes a[href^="http"]', (els) => els.map((a) => ({ rel: a.rel, target: a.target })));
  check(tag + 'outside links open in a new tab with no referrer', links.every((a) => a.target === '_blank' && /noopener/.test(a.rel) && /noreferrer/.test(a.rel)), String(links.length));
}

async function locks(page, tag) {
  // Two minutes without a tap locks the area.
  await L.forward(page, 2 * 60000 + 6000, 300);
  check(tag + 'two minutes idle locks the grown-up area', (await L.route(page)) === 'pin' && (await page.evaluate(() => window.ltApp.parent.unlocked)) === false);
  await L.typePin(page, '4321');
  await page.waitForFunction(() => window.ltApp.route.name === 'parent/settings');
  check(tag + 'the new PIN opens the page that was asked for', true);

  // "Done" leaves and locks; his screens show the typed name as text.
  await page.click('.key-btn[data-key="done"]');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  check(tag + '"Done" goes back to his screens and locks', (await page.evaluate(() => window.ltApp.parent.unlocked)) === false);
  await page.waitForSelector('#td-delivery');
  check(tag + 'what a grown-up did waits as a card, not as a pop-up over their shoulder', (await page.locator('.fx-moment').count()) === 0);
  check(tag + 'a name typed with markup is plain characters on Today', (await page.locator('#app img, #app b, #app i').count()) === 0 && (await L.words(page)).includes('<img src=x'));
  await page.click('#td-delivery');
  await page.waitForSelector('.fx-moment[data-fx="delivery"]');
  const d = await L.text(page, '.fx-moment');
  check(tag + 'the delivery names each thing plainly, with its reason', /checked by a grown-up/.test(d) && /Surprise from a grown-up: Brushing looked good/.test(d) && /English homework: not yet\./.test(d) && /Added by a grown-up/.test(d) && /Grown-up correction/.test(d), d);
  check(tag + 'the delivery brings the graduation gift', /Graduation gift: Play with Alex is now something you just do/.test(d));
  check(tag + 'typed notes in the delivery are plain characters', (await page.locator('.fx-moment img').count()) === 0 && d.includes('Two questions left <img'));
  await L.checkLayout(page, tag + 'the delivery');
  await L.shot(page, tag + 'delivery');
  await L.clearMoment(page);
  check(tag + 'the delivery is shown once', (await page.locator('#td-delivery').count()) === 0 && (await L.read(page, 'return rules.delivery(state).count;')) === 0);

  // The Shop shows the answered wishes and the returned ticket's coins.
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.waitForFunction(() => window.ltApp.route.name === 'shop');
  check(tag + 'his Shop shows the grown-up\'s answers to his wishes', /Not for breakfast/.test(await L.words(page)) && /It is on a shelf now/.test(await L.words(page)) && (await page.locator('#app img').count()) === 0);
  await page.evaluate(() => window.ltApp.go('#/coins'));
  await page.waitForFunction(() => window.ltApp.route.name === 'coins');
  check(tag + 'My coins shows the graduated task under "Things I just do"', /Things I just do/.test(await L.words(page)) && /Play with Alex/.test((await L.text(page, '.tw-grad')) || ''));
  await L.checkLayout(page, tag + 'My coins with a graduated task');
  await L.shot(page, tag + 'coins-graduated', true);
  await L.checkInvariants(page, tag + 'at the end');
}

/** Undo on Home, next to each task he ticked: paid, waiting for a check, an eye break, and yesterday's. */
async function undoOnHome(browser, size, tag) {
  const { context, page, problems } = await L.open(browser, Object.assign({}, size, { time: L.at('2027-01-05', '16:30') }));
  await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: `kit.doTask(state, 'chess', '2027-01-04', '15:00'); rules.tick(state, kit.at('2027-01-05', '07:00'));
    kit.doTask(state, 'brush-am', '2027-01-05', '07:10', 'reminded'); kit.doTask(state, 'piano', '2027-01-05', '15:30'); kit.doTask(state, 'maths', '2027-01-05', '16:00');
    kit.focus(state, kit.at('2027-01-05', '16:02')); rules.markDelivered(state);` });
  await L.unlock(page, '#/parent');
  const balance = async () => (await L.wallet(page)).balance;
  const undo = async (id, save) => {
    await page.click('#home-undo-' + id);
    await page.waitForSelector(save);
    await page.waitForTimeout(350);
    await page.click(save);
    await page.waitForFunction(() => !document.querySelector('.sheet'));
  };
  check(tag + 'each task he ticked today has an Undo', (await page.locator('.pa-did__undo').count()) === 4);
  await L.checkLayout(page, tag + 'Home with Undo');
  await L.shot(page, tag + 'home-undo', true);
  const was = await balance();
  await undo('piano', '#undo-save');
  let s = await L.state(page);
  const last = s.ledger[s.ledger.length - 1];
  check(tag + 'two taps undo a task: its coins go back, with the reason in his history', !s.days['2027-01-05'].ticks.piano && last.type === 'correction' && last.reason === 'Tapped by mistake' && (await balance()) === was + last.amount && last.amount < 0);
  check(tag + 'and it is off the list', (await page.locator('#home-undo-piano').count()) === 0);
  await undo('focus', '#undo-save');
  await page.click('#home-undo-maths');
  await page.waitForTimeout(350);
  check(tag + 'one that waits for a check is sent back', /not yet/i.test(await L.text(page, '.sheet')));
  await page.click('#notyet-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  s = await L.state(page);
  check(tag + 'nothing of it waits any more, and the eye break is gone', !s.days['2027-01-05'].ticks.maths && !s.days['2027-01-05'].ticks.focus && (await L.wallet(page)).pending === 0);
  await page.locator('.pa-seg-day [data-value="yesterday"]').click();
  await undo('chess', '#undo-save');
  check(tag + "yesterday's can be undone too", !(await L.state(page)).days['2027-01-04'].ticks.chess && (await balance()) === 10);
  await L.checkInvariants(page, tag + 'undo on Home');
  await context.close();
  return problems;
}

L.run(async (browser) => {
  const problems = (await Promise.all([
    undoOnHome(browser, L.PHONE, 'phone: '), undoOnHome(browser, { width: 820, height: 1180 }, 'iPad: '), undoOnHome(browser, { width: 320, height: 600 }, 'small phone: '),
  ])).flat();
  for (const size of [['phone: ', L.PHONE], ['tablet: ', L.TABLET]]) {
    const tag = size[0];
    const ctx = await L.open(browser, Object.assign({}, size[1], { time: L.at(TUE, '17:45') }));
    const page = ctx.page;
    await L.seed(page, { start: L.at('2027-01-04', '06:45'), build: BUILD });
    await pinPad(page, tag);
    await home(page, tag);
    await week(page, tag);
    await tasks(page, tag);
    await rewards(page, tag);
    await settings(page, tag);
    await locks(page, tag);
    problems.push(...ctx.problems);
    await ctx.context.close();
  }
  await L.finish(browser, problems);
});
