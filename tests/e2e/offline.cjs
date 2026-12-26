// Installable and offline. First the files: the service worker's list against what is in the repository, the
// manifest, the icons' real pixel sizes, and what index.html needs for "Add to Home Screen". Then the browser:
// load once with the service worker, cut the network, reload, and use every screen (fonts and icons included).
// Run: node tests/e2e/offline.cjs [base address]     (default http://127.0.0.1:9331/)
'use strict';

const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');
const { check } = L;

const ROOT = path.join(__dirname, '..', '..');
const MON = '2027-01-04';

function walk(dir, out) {
  for (const name of fs.readdirSync(path.join(ROOT, dir))) {
    const rel = dir + '/' + name;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

/** Width and height from a PNG file's header. */
function pngSize(file) {
  const b = fs.readFileSync(path.join(ROOT, file));
  const isPng = b.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && b.slice(12, 16).toString('latin1') === 'IHDR';
  return isPng ? { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 } : null;
}

function staticChecks() {
  // ---- sw.js: everything the app is made of, and nothing that is not there. ----
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const block = sw.slice(sw.indexOf('const FILES = ['), sw.indexOf('];', sw.indexOf('const FILES = [')));
  const listed = Array.from(block.matchAll(/'([^']+)'/g)).map((m) => m[1]);
  const files = listed.filter((f) => f !== './');
  const missing = files.filter((f) => !fs.existsSync(path.join(ROOT, f)));
  check('sw.js lists no file that does not exist', missing.length === 0, missing.join(' '));
  check('sw.js lists the start address "./" and no file twice', listed.includes('./') && new Set(listed).size === listed.length);
  const appFiles = ['index.html', 'manifest.webmanifest']
    .concat(walk('css', []), walk('js', []), walk('icons', []), walk('fonts', []).filter((f) => /\.woff2$/.test(f)));
  const unlisted = appFiles.filter((f) => !files.includes(f));
  check('sw.js precaches every file of the app that is in the repository (' + appFiles.length + ' files)', unlisted.length === 0, unlisted.join(' '));
  const imported = new Set();
  for (const f of walk('js', [])) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)'(\.{1,2}\/[^']+\.js)'/g)) imported.add(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));
  }
  const notCached = Array.from(imported).filter((f) => !files.includes(f));
  check('every module the code imports is on the list', notCached.length === 0, notCached.join(' '));
  check('the worker answers from the network first and falls back to the cache', /NETWORK_WAIT_MS = 3000/.test(sw) && /caches\.open/.test(sw));

  // ---- manifest.webmanifest ----
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  } catch (err) { /* reported below */ }
  check('the manifest is valid JSON', !!manifest);
  if (manifest) {
    check('the manifest names the app "Louis Task"', manifest.name === 'Louis Task' && manifest.short_name === 'Louis Task');
    check('start_url and scope are "./", display is standalone', manifest.start_url === './' && manifest.scope === './' && manifest.display === 'standalone');
    check('theme and background colours are set', /^#[0-9A-Fa-f]{6}$/.test(manifest.theme_color) && /^#[0-9A-Fa-f]{6}$/.test(manifest.background_color));
    const icons = manifest.icons || [];
    const sizesOk = icons.every((icon) => {
      const size = fs.existsSync(path.join(ROOT, icon.src)) ? pngSize(icon.src) : null;
      return size && icon.type === 'image/png' && icon.sizes === size.width + 'x' + size.height;
    });
    check('every icon in the manifest exists and has the pixel size it claims', icons.length >= 3 && sizesOk, icons.map((i) => i.src + ' ' + i.sizes).join(', '));
    const has = (size, purpose) => icons.some((i) => i.sizes === size && (i.purpose || 'any').split(' ').includes(purpose));
    check('there is a 192 and a 512 icon, and a maskable 512', has('192x192', 'any') && has('512x512', 'any') && has('512x512', 'maskable'));
    check('the maskable icons have no see-through corners', icons.filter((i) => /maskable/.test(i.purpose || '')).every((i) => pngSize(i.src).alpha === false));
    check('every address in the manifest is relative', icons.every((i) => !/^(\/|https?:)/.test(i.src)));
  }
  const apple = pngSize('icons/apple-touch-icon.png');
  check('the apple-touch-icon is 180 x 180 with no transparency', !!apple && apple.width === 180 && apple.height === 180 && apple.alpha === false, JSON.stringify(apple));

  // ---- index.html: what "Add to Home Screen" on an iPad needs. ----
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const has = (re) => re.test(html);
  check('index.html: the title and home-screen name are "Louis Task"', has(/<title>Louis Task<\/title>/) && has(/<meta name="apple-mobile-web-app-title" content="Louis Task">/));
  check('index.html: manifest link, apple-touch-icon and favicon', has(/<link rel="manifest" href="manifest\.webmanifest">/) && has(/<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/) && has(/<link rel="icon" href="icons\/favicon\.svg"/));
  check('index.html: opens full screen from the home screen', has(/<meta name="apple-mobile-web-app-capable" content="yes">/) && has(/<meta name="mobile-web-app-capable" content="yes">/) && has(/apple-mobile-web-app-status-bar-style/));
  check('index.html: viewport fits the whole screen, with a theme colour', has(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/) && has(/<meta name="theme-color" content="#[0-9A-Fa-f]{6}">/));
  check('index.html: search engines are asked to stay away', has(/<meta name="robots" content="noindex, nofollow">/));
  const addresses = Array.from(html.matchAll(/(?:href|src)="([^"]+)"/g)).map((m) => m[1]);
  check('index.html: every address is relative, so it works under any path', addresses.length >= 8 && addresses.every((a) => !/^(\/|https?:|\/\/)/.test(a)), addresses.join(' '));
  check('index.html: a plain message is ready if the app cannot start', has(/could not start/) && has(/<noscript>/));
  check('.nojekyll is there for GitHub Pages', fs.existsSync(path.join(ROOT, '.nojekyll')));
  return { files, listed };
}

L.run(async (browser) => {
  const problems = [];
  const { files } = staticChecks();

  const ctx = await L.open(browser, Object.assign({}, L.TABLET, { time: L.at(MON, '16:00'), sw: true }));
  const { page, context } = ctx;

  // ---- First visit, online: the worker installs and fills its cache. ----
  await L.goto(page, '#/today', true);
  const reg = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    return { scope: r.scope, active: !!r.active };
  });
  check('the service worker registers for the app\'s own folder', reg.active && reg.scope === L.BASE, reg.scope);
  await L.seed(page, { sw: true, build: "shop.setGoal(state, { rewardId: 'r-book' }); rules.grownupBonus(state, { amount: 30, reason: 'started', now }); rules.markDelivered(state);" });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  check('after the first visit the page is under the worker\'s control', true);
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls = [];
    for (const n of names) for (const r of await (await caches.open(n)).keys()) urls.push(new URL(r.url).pathname);
    return { names, urls };
  });
  const basePath = new URL(L.BASE).pathname;
  const notInCache = files.filter((f) => !cached.urls.includes(basePath + f));
  check('one cache, holding every file on the list', cached.names.length === 1 && notInCache.length === 0, cached.names.join(' ') + ' ' + notInCache.join(' '));

  // ---- Cut the network. ----
  await context.setOffline(true);
  const worker = context.serviceWorkers()[0];
  const reallyOff = worker ? await worker.evaluate(() => fetch('index.html?probe=' + Date.now(), { cache: 'no-store' }).then(() => 'reached', () => 'offline')) : 'no worker';
  check('the network really is off (the worker cannot reach the server)', reallyOff === 'offline', reallyOff);

  await page.reload();
  await L.ready(page);
  check('offline: a reload starts the app on Today', (await L.route(page)) === 'today' && (await page.locator('.boot__fail:not([hidden])').count()) === 0);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  const fonts = await page.evaluate(async () => {
    const out = {};
    for (const weight of [500, 600, 700]) {
      const loaded = await document.fonts.load(weight + ' 20px Fredoka', 'Today 123');
      out[weight] = loaded.length > 0 && loaded.every((f) => f.status === 'loaded');
    }
    return out;
  });
  check('offline: Fredoka loads in all three weights', fonts[500] && fonts[600] && fonts[700], JSON.stringify(fonts));
  const assets = await page.evaluate(async (list) => {
    const out = [];
    for (const f of list) {
      try {
        const r = await fetch(f, { cache: 'reload' });
        if (!r.ok || (await r.blob()).size === 0) out.push(f + ' ' + r.status);
      } catch (err) {
        out.push(f + ' failed');
      }
    }
    return out;
  }, files);
  check('offline: every file of the app can still be fetched (icons, fonts, manifest, code)', assets.length === 0, assets.join(', '));

  // ---- Every screen, offline. ----
  const noProblem = async () => (await page.locator('.problem, .boot__fail:not([hidden])').count()) === 0 && !/having a rest|could not start|Try again/.test(await L.words(page));
  for (const [hash, name, must] of [
    ['#/today', 'today', /Fun shelf/], ['#/tower', 'tower', /Sunny-day medals/], ['#/shop', 'shop', /Monster hats/],
    ['#/week', 'week', /This week/], ['#/coins', 'coins', /coins in your wallet/], ['#/timer', 'timer', /No timer is running/],
  ]) {
    await page.evaluate((h) => window.ltApp.go(h), hash);
    await page.waitForFunction((n) => window.ltApp.route.name === n, name);
    await page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), must.source);
    check('offline: ' + hash + ' draws its screen', await noProblem());
  }
  await L.checkLayout(page, 'offline Today');
  await L.shot(page, 'offline-coins');

  // Coins are credited offline, and stay after another offline reload.
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.click('#td-fun-chess');
  await page.click('#td-done-fun');
  await page.waitForSelector('.fx-moment');
  await L.clearMoment(page);
  check('offline: a tick pays its coins at once', (await L.wallet(page)).balance === 40);
  await page.click('#td-card-piano');
  await page.click('.sheet #td-start');
  await page.waitForFunction(() => window.ltApp.route.name === 'timer');
  await L.forward(page, 10 * 60000 + 1000);
  await page.click('#tm-full');
  await page.click('#tm-done-solo');
  await page.waitForFunction(() => window.ltApp.route.name === 'today');
  await L.clearMoment(page);
  check('offline: a timer runs to the end and pays', (await L.wallet(page)).balance === 55);
  await page.evaluate(() => window.ltApp.go('#/shop'));
  await page.click('#sh-get-r-music');
  await page.click('#sh-yes');
  await page.waitForSelector('#sh-ticket-ok');
  await page.click('#sh-ticket-ok');
  check('offline: the shop swaps coins for a ticket', (await L.wallet(page)).balance === 25);
  await page.reload();
  await L.ready(page);
  check('offline: everything is still there after another reload', (await L.wallet(page)).balance === 25 && (await L.state(page)).shop.tickets.length === 1);

  // The grown-up area, offline.
  await L.unlock(page, '#/parent');
  for (const [tab, name, must] of [
    ['home', 'parent', /Tickets to honour/], ['week', 'parent/week', /Fix a day/], ['tasks', 'parent/tasks', /His tasks/],
    ['rewards', 'parent/rewards', /What he can earn/], ['settings', 'parent/settings', /Three plain notes/],
  ]) {
    await page.click('.parentnav__btn[data-tab="' + tab + '"]');
    await page.waitForFunction((n) => window.ltApp.route.name === n, name);
    await page.waitForFunction((src) => new RegExp(src).test(document.body.innerText), must.source);
    check('offline: the grown-up page "' + tab + '" draws', await noProblem());
  }
  const others = await page.evaluate(async () => {
    const out = [];
    for (const v of ['setup', 'welcome', 'goodnight', 'pinpad', 'tasksheet']) {
      try {
        const mod = await import('./js/views/' + v + '.js');
        if (typeof mod.render !== 'function' && v !== 'tasksheet') out.push(v + ' has no render');
      } catch (err) {
        out.push(v + ' ' + err.message);
      }
    }
    return out;
  });
  check('offline: the setup, welcome, Goodnight and PIN screens load too', others.length === 0, others.join(', '));

  // Goodnight offline.
  await L.jumpTo(page, L.at(MON, '19:30'));
  await page.evaluate(() => window.ltApp.go('#/today'));
  await page.waitForFunction(() => window.ltApp.route.name === 'goodnight');
  check('offline: Goodnight shows its picture', (await page.locator('.gn-pic svg').count()) === 1 && await noProblem());
  await L.checkInvariants(page, 'offline');

  // ---- Back online: the app still starts, and "?nosw" runs without the worker. ----
  await context.setOffline(false);
  await page.reload();
  await L.ready(page);
  check('back online: the app starts as before', (await L.route(page)) === 'goodnight');
  problems.push(...ctx.problems);
  await ctx.context.close();

  const c2 = await L.open(browser, Object.assign({}, L.PHONE, { sw: true }));
  await L.goto(c2.page, '#/today');
  await c2.page.waitForTimeout(400);
  check('"?nosw" starts the app without registering the worker', (await c2.page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0);
  problems.push(...c2.problems);
  await c2.context.close();

  await L.finish(browser, problems);
});
