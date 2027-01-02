// Shared helpers for the end-to-end scripts in this folder.
// Each script drives the real app in Chromium with Playwright. The base address is the first
// argument (default http://127.0.0.1:9331/). Names used here are made up: "Sam" and "Alex".
'use strict';

const { chromium } = require('playwright');
const path = require('path');

const BASE = (process.argv[2] || 'http://127.0.0.1:9331/').replace(/[?#].*$/, '').replace(/\/?$/, '/');
const ORIGIN = new URL(BASE).origin;
const SHOTS = process.env.LT_SHOTS || '';          // set to a folder to keep screenshots while exploring
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 1024, height: 768 };

let failures = 0;
let count = 0;

/** One PASS or FAIL line. */
function check(name, ok, extra) {
  count += 1;
  if (!ok) failures += 1;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra !== undefined && extra !== '' ? '   [' + extra + ']' : ''));
  return !!ok;
}

/**
 * A date and time for the page's clock: at('2027-01-04', '07:30') is 7:30 in the morning in the browser.
 * The pages run in the Europe/London time zone and the scripts use winter dates, when London time is UTC,
 * so the same moment is meant whatever time zone this computer is in.
 */
function at(day, hm) {
  return new Date(day + 'T' + (hm || '12:00') + ':00Z');
}

/**
 * A new browser context and page.
 * opts: width, height, time (Date or local ISO string), sw (true lets the service worker run), motion ('reduce').
 * Returns { context, page, problems }: problems collects page errors, console errors and requests to other hosts.
 */
async function open(browser, opts) {
  const o = Object.assign({ width: PHONE.width, height: PHONE.height, time: null, sw: false, motion: 'reduce' }, opts || {});
  const context = await browser.newContext({
    viewport: { width: o.width, height: o.height }, deviceScaleFactor: 1,
    serviceWorkers: o.sw ? 'allow' : 'block', reducedMotion: o.motion,
    timezoneId: 'Europe/London', locale: 'en-GB', acceptDownloads: true,
    ...(o.ipad ? { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', screen: { width: 820, height: 1180 } } : {}),
  });
  // An iPad says it is a Mac, one with a touch screen.
  if (o.ipad) {
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    });
  }
  const problems = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN + '/') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    if (o.hub && url.startsWith('https://api.github.com/')) return o.hub(route);      // a pretend GitHub (sync.cjs)
    problems.push('request to another host: ' + url);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => problems.push('page error: ' + err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push('console error: ' + msg.text());
  });
  if (o.time) await page.clock.install({ time: new Date(o.time) });
  return { context, page, problems };
}

/** The address of a screen: url('#/today'), url('#/today', true) with the service worker allowed. */
function url(hash, withSw) {
  return BASE + (withSw ? '' : '?nosw') + (hash || '');
}

async function ready(page) {
  await page.waitForFunction(
    () => document.documentElement.dataset.started === '1' && !!document.querySelector('.page'), null, { timeout: 15000 });
}

async function goto(page, hash, withSw) {
  await page.goto(url(hash, withSw));
  await ready(page);
}

/**
 * Runs in the page: loads the engine modules and builds `kit`, small helpers for playing days through the engine.
 * kit.at(day, 'HH:MM'), kit.plus(date, seconds), kit.must(result), kit.doTask(state, taskId, day, 'HH:MM', how, variant),
 * kit.focus(state, startDate), kit.playDay(state, day, { skip: [ids], how, focus: n, approve: false, fun: false }).
 */
async function pageKit() {
  const defaults = await import('./js/defaults.js');
  const rules = await import('./js/rules.js');
  const levels = await import('./js/levels.js');
  const shop = await import('./js/shop.js');
  const time = await import('./js/time.js');
  const store = await import('./js/store.js');
  const backup = await import('./js/backup.js');
  const pin = await import('./js/pin.js');
  const insight = await import('./js/insight.js');
  const pet = await import('./js/pet.js');

  const kit = {
    pet,
    at: (day, hm) => time.atTime(day, time.hm(hm || '12:00')),
    plus: (date, seconds) => new Date(date.getTime() + seconds * 1000),
    must(r) {
      if (!r || r.ok !== true) throw new Error('the engine refused: ' + (r && r.error) + ' ' + (r && r.message));
      return r;
    },
    doTask(state, taskId, day, hm, how, variant) {
      const task = state.tasks.find((t) => t.id === taskId);
      const start = kit.at(day, hm);
      const answer = task.kind === 'must' ? (how || 'solo') : undefined;
      if (task.timer.type === 'brush') {
        kit.must(rules.startTimer(state, { taskId, now: start }));
        return kit.must(rules.completeTask(state, { taskId, how: answer, now: kit.plus(start, 121) }));
      }
      if (task.timer.type === 'music') {
        const minutes = variant === 'mini' ? task.timer.miniMinutes : task.timer.fullMinutes;
        kit.must(rules.startTimer(state, { taskId, now: start }));
        return kit.must(rules.completeTask(state, { taskId, how: answer, variant, now: kit.plus(start, minutes * 60 + 1) }));
      }
      return kit.must(rules.completeTask(state, { taskId, how: answer, now: start }));
    },
    focus(state, start) {
      kit.must(rules.startTimer(state, { taskId: 'focus', activity: 'homework', now: start }));
      const chime = kit.plus(start, state.settings.focus.minutes * 60);
      kit.must(rules.focusLook(state, { mode: 'look', now: kit.plus(chime, 5) }));
      const end = kit.plus(chime, 5 + state.settings.focus.lookSeconds);
      kit.must(rules.focusFinish(state, { now: end }));
      return end;
    },
    playDay(state, day, opts) {
      const p = Object.assign({ skip: [], how: 'solo', focus: 1, approve: true, fun: true }, opts || {});
      const times = {
        'brush-am': '07:10', ready: '07:20', outside: '17:00', maths: '16:00', english: '16:15', piano: '16:30',
        violin: '16:45', puzzles: '17:00', chess: '15:00', play: '15:10', help: '18:00', bag: '18:10', read: '18:20',
        'brush-pm': '18:30',
      };
      kit.must(rules.tick(state, kit.at(day, '06:50')));
      if (p.focus > 0 && state.tasks.some((t) => t.id === 'focus' && defaults.isScheduled(state, t, day))) {
        let start = kit.at(day, '12:30');
        for (let i = 0; i < p.focus; i += 1) start = kit.plus(kit.focus(state, start), 60);
      }
      for (const task of state.tasks) {
        if (task.kind === 'focus' || task.nextDayOnly || p.skip.includes(task.id)) continue;
        if (task.kind === 'fun' && !p.fun) continue;
        if (!defaults.isScheduled(state, task, day)) continue;
        kit.doTask(state, task.id, day, times[task.id] || '15:45', p.how);
      }
      if (p.approve) kit.must(rules.approveAll(state, { now: kit.at(day, '18:45') }));
    },
  };
  // The ten cards and the rewards most scripts play with, whatever the app starts a new family with.
  const ten = ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'brush-pm'];
  const exampleRewards = () => [
    ['r-music', 'Choose the music in the car', '🎵', 'today', 30], ['r-story', "Choose tonight's story", '📚', 'today', 40],
    ['r-game', 'Board or card game with a grown-up', '🎲', 'today', 50], ['r-show', '20 minutes of a show or game you pick (daytime)', '📺', 'today', 70],
    ['r-film', 'Choose the family film', '🎬', 'week', 150], ['r-chess-night', 'Chess night where you set the rules', '♟️', 'week', 150],
    ['r-make', 'Build or make something together', '🛠️', 'week', 200], ['r-friend', 'Friend over to play', '🏠', 'week', 250],
    ['r-book', 'New chess or puzzle book', '📘', 'big', 800], ['r-outing', 'Outing you choose (swimming, bowling, climbing)', '🎟️', 'big', 1200],
    ['r-set', 'New chess set or building set', '🎁', 'big', 1600],
  ].map(([id, name, icon, shelf, price]) => ({ id, name, icon, shelf, perDay: null, price, active: true, hatId: null, custom: false }))
    .concat(defaults.defaultRewards(100).filter((x) => x.shelf === 'hat'));
  return { defaults, rules, levels, shop, time, store, backup, pin, insight, kit, ten, exampleRewards };
}

/**
 * Puts a finished-setup state in storage (built with the real engine in the page) and loads the app.
 * It plays with ten cards and the example rewards of pageKit; fresh: true gives exactly what a new family gets.
 * opts: gentle, tasksOn, fresh, welcome (false leaves the welcome to do), pin ('1234' by default, false for none),
 *       start (a Date or local ISO string: when setup happened; the page's own time by default),
 *       settle (false leaves the state on its last played day, so the page loads as the first open of a new day),
 *       hash, sw, build (the body of an async function run before the state is saved, with
 *       (state, rules, levels, shop, defaults, time, backup, kit, now); what it returns is returned).
 */
async function seed(page, opts) {
  const o = Object.assign({ gentle: false, tasksOn: null, fresh: false, welcome: true, pin: '1234', hash: '#/today', sw: false, build: '', start: null, settle: true }, opts || {});
  if (o.start) o.start = new Date(o.start).getTime();
  if (!page.url().startsWith(ORIGIN)) await goto(page, '#/today', o.sw);
  const result = await page.evaluate(async ({ a, kitSrc }) => {
    const m = await (new Function('return (' + kitSrc + ')')())();
    const { defaults, rules, levels, shop, time, store, backup, pin, kit } = m;
    const now = a.start ? new Date(a.start) : new Date();
    const state = defaults.createState(now);
    const setup = { childName: 'Sam', friendName: 'Alex', now };
    if (!a.fresh) {
      state.shop.rewards = m.exampleRewards();
      for (const t of state.tasks) if (['chess', 'play'].includes(t.id)) t.coins = 10;
      for (const t of state.tasks) if (t.timer.type === 'music') {
        Object.assign(t.timer, { fullMinutes: 10, miniMinutes: 5 });
        t.doneMeans = '10 minutes of playing (5 on a busy day).';
      }
    }
    if (a.tasksOn) setup.tasksOn = a.tasksOn;
    else if (a.gentle && !a.fresh) setup.tasksOn = ['brush-am', 'maths', 'english', 'brush-pm', 'chess', 'play'];
    else if (a.fresh) setup.gentle = !!a.gentle;
    else setup.tasksOn = m.ten;
    kit.must(rules.finishSetup(state, setup));
    if (a.welcome) {
      kit.must(levels.pickStarter(state, { monsterId: 'pawnkin', name: 'Rooky' }));
      rules.finishWelcome(state);
    }
    if (a.pin) kit.must(await pin.setPin(state, a.pin, 'teapot'));
    let out = null;
    if (a.build) {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const fn = new AsyncFunction('state', 'rules', 'levels', 'shop', 'defaults', 'time', 'backup', 'kit', 'now', a.build);
      out = await fn(state, rules, levels, shop, defaults, time, backup, kit, now);
    }
    // As if the app had been open a moment ago: the state is brought to the page's own time before it is saved,
    // so the page then opens on the address asked for (a new day would open on Today).
    if (a.settle) rules.tick(state, new Date());
    const saved = store.save(state);
    if (!saved.ok) throw new Error('save failed: ' + saved.error);
    return out === undefined ? null : out;
  }, { a: o, kitSrc: pageKit.toString() });
  await page.goto('about:blank');
  await goto(page, o.hash, o.sw);
  return result;
}

/**
 * Runs engine calls on the live state through app.commit, so the result is saved and the screen is drawn again.
 * `body` is a function body with (state, rules, shop, levels, kit, now, app); what it returns is returned.
 */
async function engine(page, body) {
  return page.evaluate(async ({ src, kitSrc }) => {
    const m = await (new Function('return (' + kitSrc + ')')())();
    const fn = new Function('state', 'rules', 'shop', 'levels', 'kit', 'now', 'app', 'insight', 'defaults', 'time', src);
    const app = window.ltApp;
    const out = app.commit((state) => fn(state, m.rules, m.shop, m.levels, m.kit, app.now(), app, m.insight, m.defaults, m.time));
    return JSON.parse(JSON.stringify(out === undefined ? null : out));
  }, { src: body, kitSrc: pageKit.toString() });
}

/** Reads something from the live state with the engine, changing nothing. Same arguments as engine(). */
async function read(page, body) {
  return page.evaluate(async ({ src, kitSrc }) => {
    const m = await (new Function('return (' + kitSrc + ')')())();
    const fn = new Function('state', 'rules', 'shop', 'levels', 'kit', 'now', 'app', 'insight', 'defaults', 'time', src);
    const app = window.ltApp;
    const out = fn(app.state, m.rules, m.shop, m.levels, m.kit, app.now(), app, m.insight, m.defaults, m.time);
    return JSON.parse(JSON.stringify(out === undefined ? null : out));
  }, { src: body, kitSrc: pageKit.toString() });
}

async function state(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.ltApp.state)));
}

async function wallet(page) {
  return page.evaluate(() => window.ltApp.wallet());
}

async function route(page) {
  return page.evaluate(() => window.ltApp.route.name);
}

async function text(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : null;
  }, selector);
}

/** All the words on the page and in open sheets, on one line. */
async function words(page) {
  return page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' ').trim());
}

/** Move the clock on (timers that are due fire), then let the page settle. */
async function forward(page, ms, settle) {
  await page.clock.fastForward(ms);
  await page.waitForTimeout(settle === undefined ? 250 : settle);
}

/**
 * Jump the clock to a local date and time, as a device that slept and woke up would: the page is told it is
 * hidden, the time moves, and the page is told it is showing again.
 */
async function jumpTo(page, when) {
  const tell = (state) => page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await tell('hidden');
  await page.clock.setSystemTime(new Date(when));
  await tell('visible');
  await page.waitForTimeout(250);
}

/** Close the coin moment or the delivery, whichever is showing. */
async function clearMoment(page) {
  for (let i = 0; i < 8; i += 1) {
    const there = await page.evaluate(() => !!document.querySelector('.fx-moment, .overlay'));
    if (!there) return;
    const ok = await page.$('#fx-ok');
    if (ok) await ok.click().catch(() => {});
    else {
      await page.clock.fastForward(6000).catch(() => {});
      await page.waitForTimeout(150);
      if (await page.$('.fx-moment, .overlay')) await page.mouse.click(6, 6);
    }
    await page.waitForTimeout(200);
  }
}

/** Close every sheet that is open. */
async function closeSheets(page) {
  await page.evaluate(async () => {
    const ui = await import('./js/ui.js');
    ui.closeAll();
  });
  await page.waitForTimeout(100);
}

async function typePin(page, digits) {
  for (const d of String(digits)) await page.locator('#pin-key-' + d).click();
}

/** Go to a grown-up page through the PIN pad. */
async function unlock(page, hash, pin) {
  await page.evaluate((h) => window.ltApp.go(h), hash || '#/parent');
  await page.waitForFunction(() => window.ltApp.route.name === 'pin');
  await typePin(page, pin || '1234');
  await page.waitForFunction(() => window.ltApp.parent.unlocked === true && window.ltApp.route.name !== 'pin');
  await page.waitForTimeout(100);
}

/** Opens something that is folded away, unless it is open already: openFold(page, 'td-later'). */
async function openFold(page, id) {
  if (!(await page.locator('#' + id).count()) || await page.$eval('#' + id, (el) => el.open)) return;
  await page.click('#' + id + '-head');
  await page.waitForFunction((x) => document.getElementById(x).open, id);
  await page.waitForTimeout(60);
}

/** Makes a card on Today reachable: opens the fold it is in, if it is in one. */
async function showCard(page, taskId) {
  const fold = await page.evaluate((id) => {
    const el = document.getElementById('td-card-' + id);
    const d = el && el.closest('details:not([open])');
    return d ? d.id : null;
  }, taskId);
  if (fold) await openFold(page, fold);
}

/** What breaks the layout: sideways scrolling, and things poking out of the sides of the screen. */
async function layout(page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [];
    for (const el of document.querySelectorAll('#app *, #layers *, #app-banners *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= w + 1 && r.left >= -1) continue;
      const cs0 = getComputedStyle(el);
      if (cs0.position === 'fixed' && cs0.visibility === 'hidden') continue;
      if (el.closest('.sr-only')) continue;
      let p = el.parentElement;
      let hidden = false;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) { hidden = true; break; }
        p = p.parentElement;
      }
      if (!hidden) bad.push(String(el.className || el.tagName).slice(0, 40) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    }
    // A part that is missing must not be written out: a piece of text that is only "null" or "undefined".
    const stray = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const t = texts.currentNode;
      if (/^\s*(null|undefined|NaN|false|true|\[object \w+\])\s*$/.test(t.data) && !t.parentElement.closest('script, style')) stray.push(t.data.trim() + ' in ' + String(t.parentElement.className || t.parentElement.tagName).slice(0, 40));
    }
    return { scroll: document.documentElement.scrollWidth - w, bad: bad.slice(0, 6), stray: stray.slice(0, 6) };
  });
}

async function checkLayout(page, what) {
  const l = await layout(page);
  if (l.stray.length) check(what + ': no stray word like "null"', false, l.stray.join(', '));
  return check(what + ': nothing wider than the screen', l.scroll <= 1 && l.bad.length === 0, l.scroll > 1 || l.bad.length ? JSON.stringify(l) : '');
}

/** The rules that must always hold, read from the live state. */
async function invariants(page) {
  return page.evaluate(async () => {
    const rules = await import('./js/rules.js');
    const s = window.ltApp.state;
    const folded = s.archive ? s.archive.balance : 0;      // what the days before the kept ones add up to
    const sum = s.ledger.reduce((n, e) => n + e.amount, folded);
    let low = 0;
    let running = folded;
    for (const e of s.ledger) {
      running += e.amount;
      if (running < low) low = running;
    }
    const tasksUnderTen = s.tasks.filter((t) => !(t.coins >= 10) || t.coins % 5 !== 0 || (t.coinsNext !== null && !(t.coinsNext >= 10)));
    const w = rules.wallet(s);
    return {
      balance: w.balance, ledgerSum: sum, lowest: low, tasksUnderTen: tasksUnderTen.map((t) => t.id + ':' + t.coins),
      shown: (() => {
        const el = document.querySelector('[data-wallet-n]');
        return el ? Number(el.textContent.replace(/[^\d-]/g, '')) : null;
      })(),
    };
  });
}

async function checkInvariants(page, what) {
  let v = await invariants(page);
  // The wallet on screen counts up to the balance: give it a moment before comparing.
  for (let i = 0; i < 4 && v.shown !== null && v.shown !== v.balance; i += 1) {
    await page.waitForTimeout(400);
    v = await invariants(page);
  }
  check(what + ': the balance equals the sum of the ledger', v.balance === v.ledgerSum, v.balance + ' / ' + v.ledgerSum);
  check(what + ': the balance never went below zero', v.lowest >= 0, v.lowest);
  check(what + ': every task pays 10 coins or more', v.tasksUnderTen.length === 0, v.tasksUnderTen.join(' '));
  if (v.shown !== null) check(what + ': the wallet on screen shows the balance', v.shown === v.balance, v.shown + ' / ' + v.balance);
  return v;
}

async function shot(page, name, full) {
  if (!SHOTS) return null;
  const file = path.join(SHOTS, String(name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png');
  await page.screenshot({ path: file, fullPage: !!full });
  return file;
}

/** Print the summary, close the browser and set the exit code. Call it once at the end of a script. */
async function finish(browser, problems) {
  const list = (problems || []).filter(Boolean);
  check('no page errors, console errors or requests to other hosts', list.length === 0, list.slice(0, 5).join(' | '));
  if (browser) await browser.close().catch(() => {});
  console.log(failures ? '\nFAIL: ' + failures + ' of ' + count + ' checks failed' : '\nPASS: all ' + count + ' checks passed');
  process.exitCode = failures ? 1 : 0;
}

/** Runs a script's main function so that a crash is a FAIL line and a non-zero exit, never a hang. */
function run(main) {
  const guard = setTimeout(() => {
    console.log('FAIL  the script took too long');
    process.exit(1);
  }, 110000);
  let browser = null;
  (async () => {
    browser = await chromium.launch();
    await main(browser);
  })().catch(async (err) => {
    failures += 1;
    console.log('FAIL  the script stopped: ' + ((err && err.stack) || err));
    try {
      // Say where the app was, to make the failure easier to read.
      for (const context of browser ? browser.contexts() : []) {
        for (const page of context.pages()) {
          const where = await page.evaluate(() => ({
            route: window.ltApp && window.ltApp.route && window.ltApp.route.name, hash: location.hash,
            unlocked: !!(window.ltApp && window.ltApp.parent.unlocked),
            layers: (document.getElementById('layers') || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 300),
          })).catch(() => null);
          if (where) console.log('      the app was at: ' + JSON.stringify(where));
        }
      }
    } catch (err2) { /* the browser has gone */ }
    if (browser) await browser.close().catch(() => {});
    console.log('\nFAIL: the script did not finish');
    process.exitCode = 1;
  }).finally(() => clearTimeout(guard));
}

// A key for the pretend GitHub below. It opens nothing.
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

module.exports = {
  makeHub, KEY,
  openFold, showCard,
  chromium, BASE, ORIGIN, PHONE, TABLET, SHOTS,
  check, at, open, url, ready, goto, seed, engine, read, state, wallet, route, text, words, forward, jumpTo, clearMoment, closeSheets,
  typePin, unlock, layout, checkLayout, invariants, checkInvariants, shot, finish, run,
};
