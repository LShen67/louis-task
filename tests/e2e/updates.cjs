// New versions and bad connections, under a sub-path as on GitHub Pages. The script runs its own small host, so it can
// publish a second version, cut a download short, hang, or answer with errors.
// Run: node tests/e2e/updates.cjs     (it needs no server and takes no address)
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const L = require('./lib.cjs');
const { check } = L;

const ROOT = path.join(__dirname, '..', '..');
const APP = '/louis-task/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'louis-task-'));

/** A copy of the app with changes, stamped as a release of its own. */
function release(name, change) {
  const dir = path.join(temp, name);
  fs.mkdirSync(dir);
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'fonts', 'icons']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  const edit = (file, fn) => fs.writeFileSync(path.join(dir, file), fn(fs.readFileSync(path.join(dir, file), 'utf8')));
  if (change) change(edit);
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'stamp.mjs'), dir]);
  return dir;
}

/** Version `n` marks the page, the styles and two modules, and one screen needs something only the new rules have. */
function numbered(n) {
  return release('v' + n, (edit) => {
    edit('index.html', (t) => t.replace('<html ', '<html data-html="' + n + '" '));
    edit('css/base.css', (t) => t + '\n:root { --release: ' + n + '; }\n');
    edit('js/rules.js', (t) => t + '\nexport const RELEASE' + n + ' = ' + n + ';\n');
    edit('js/views/tower.js', (t) => "import { RELEASE" + n + " as RELEASE } from '../rules.js';\ndocument.documentElement.dataset.tower = RELEASE;\n" + t);
  });
}

/** The host. host.dir is what is published; host.mode is 'ok', 'hang' or 'errors'; host.spoil(path) may return other bytes. */
async function startHost(dir) {
  const host = { dir, mode: 'ok', spoil: null, hits: 0 };
  const server = http.createServer((req, res) => {
    host.hits += 1;
    if (host.mode === 'hang') return;                                   // never answers
    if (host.mode === 'errors') { res.writeHead(503); res.end('Service unavailable'); return; }
    const url = new URL(req.url, 'http://x');
    const rel = url.pathname.startsWith(APP) ? (url.pathname.slice(APP.length) || 'index.html') : null;
    const file = rel && path.join(host.dir, rel);
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    const other = host.spoil ? host.spoil(rel) : null;
    if (other === 'cut') { req.socket.destroy(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    res.end(other || fs.readFileSync(file));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  host.base = 'http://127.0.0.1:' + server.address().port + APP;
  host.stop = () => { server.closeAllConnections(); server.close(); };
  return host;
}

async function device(browser) {
  const context = await browser.newContext({ viewport: L.PHONE, reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'Europe/London' });
  const page = await context.newPage();
  return { context, page };
}

/** The first visit: set up, with 30 coins, and the copy for offline use complete. */
async function firstVisit(page, base) {
  await page.goto(base);
  await L.ready(page);
  await page.evaluate(async () => {
    const [d, rules, levels, store] = await Promise.all(['defaults', 'rules', 'levels', 'store'].map((m) => import('./js/' + m + '.js')));
    const now = new Date();
    const state = d.createState(now);
    rules.finishSetup(state, { childName: 'Sam', friendName: 'Alex', gentle: false, now });
    levels.pickStarter(state, { monsterId: 'pawnkin', name: 'Rooky' });
    rules.finishWelcome(state);
    state.settings.goodnight = false;                 // the script runs at whatever time it is
    rules.grownupBonus(state, { amount: 30, reason: 'started', now });
    rules.markDelivered(state);
    rules.tick(state, now);
    store.save(state);
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await L.ready(page);
}

const look = (page) => page.evaluate(async () => ({
  html: document.documentElement.dataset.html || '',
  css: getComputedStyle(document.documentElement).getPropertyValue('--release').trim(),
  tower: document.documentElement.dataset.tower || '',
  coins: window.ltApp ? window.ltApp.wallet().balance : null,
  caches: await caches.keys(),
}));
const go = async (page, name) => {
  await page.evaluate((n) => window.ltApp.go('#/' + n), name);
  await page.waitForFunction((n) => window.ltApp.route.name === n && !!document.querySelector('.page'), name);
  await page.waitForTimeout(150);
};
const broken = (page) => page.locator('.problem').count();
const visible = (page, on) => page.evaluate((v) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
}, on ? 'visible' : 'hidden');
const waiting = (page) => page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(reg && reg.waiting);
});
/** Ask for an update as the browser does from time to time, and wait until the download has ended one way or the other. */
const askForUpdate = (page) => page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  try { await reg.update(); } catch (err) { return; }
  const w = reg.installing;
  if (w) await new Promise((r) => { w.addEventListener('statechange', () => { if (w.state !== 'installing') r(); }); setTimeout(r, 15000); });
});

async function openPage(browser, host) {
  // An open page, the child in the middle of something, while a new version is published.
  const { context, page } = await device(browser);
  host.dir = numbered(1);
  await firstVisit(page, host.base);
  let v = await look(page);
  check('first visit: version 1, with one complete copy on the device', v.html === '1' && v.css === '1' && v.caches.length === 1 && v.coins === 30, JSON.stringify(v));
  const old = v.caches[0];
  await page.evaluate(() => caches.open('another-app-v1').then((c) => c.put('x', new Response('x'))));

  await page.waitForTimeout(5300);                        // the app has been open for a while
  host.dir = numbered(2);
  await askForUpdate(page);
  check('a new version waits while he is looking at the app', await waiting(page) && (await look(page)).html === '1');
  await go(page, 'tower');
  v = await look(page);
  check('a screen he had not opened yet still opens, from the version he started with', (await broken(page)) === 0 && v.tower === '1' && v.html === '1', JSON.stringify(v));

  // With a timer running, or a grown-up at work, nothing is loaded again even when the app is out of sight.
  await page.evaluate(async () => { const rules = await import('./js/rules.js'); window.ltApp.commit((s) => rules.startTimer(s, { taskId: 'piano', now: window.ltApp.now() })); });
  await visible(page, false);
  await page.waitForTimeout(700);
  check('it does not take over while a timer is running', (await look(page)).html === '1' && await waiting(page));
  await visible(page, true);
  await page.evaluate(async () => { const rules = await import('./js/rules.js'); window.ltApp.commit((s) => rules.stopTimer(s, { now: window.ltApp.now() })); });

  await page.waitForTimeout(5300);
  const loaded = page.waitForEvent('load', { timeout: 15000 });
  await visible(page, false);
  await loaded;
  await L.ready(page);
  await go(page, 'tower');
  v = await look(page);
  check('once the app is out of sight the new version takes over, whole', v.html === '2' && v.css === '2' && v.tower === '2' && (await broken(page)) === 0, JSON.stringify(v));
  check('his coins are still there', v.coins === 30);
  check('the old copy is gone, and another app\'s cache is left alone', v.caches.length === 2 && !v.caches.includes(old) && v.caches.includes('another-app-v1'), v.caches.join(' '));
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.waitForTimeout(1500);
  check('it does not load again and again', loads === 0, String(loads));

  // The app opened again after a release (the usual way): the new version is there within moments.
  await page.close();
  host.dir = numbered(3);
  const p2 = await context.newPage();
  await p2.goto(host.base);
  await p2.waitForFunction(() => document.documentElement.dataset.html === '3' && document.documentElement.dataset.started === '1', null, { timeout: 20000 });
  await go(p2, 'tower');
  v = await look(p2);
  check('a release published while the app was closed is in use soon after it opens', v.html === '3' && v.css === '3' && v.tower === '3' && v.coins === 30, JSON.stringify(v));
  await context.close();
}

async function badDownloads(browser, host) {
  const { context, page } = await device(browser);
  host.dir = numbered(4);
  await firstVisit(page, host.base);
  const start = await look(page);
  for (const [what, spoil] of [
    ['the connection drops halfway through a new version', (f) => (f.startsWith('js/views/') ? 'cut' : null)],
    ['one file of a new version is not the right one', (f) => (f === 'js/rules.js' ? '<h1>Welcome to the hotel wifi</h1>' : null)],
  ]) {
    host.dir = numbered(what.startsWith('the') ? 5 : 6);
    host.spoil = spoil;
    await askForUpdate(page);
    check(what + ': it is not used', !(await waiting(page)));
    await context.setOffline(true);
    await page.reload();
    await L.ready(page);
    await go(page, 'tower');
    const v = await look(page);
    check(what + ': the version on the device still works with no internet', v.html === '4' && v.tower === '4' && v.coins === 30 && (await broken(page)) === 0 && v.caches.join() === start.caches.join(), JSON.stringify(v));
    await context.setOffline(false);
    host.spoil = null;
  }
  // The next good download works again.
  await page.goto(host.base);
  await page.waitForFunction(() => document.documentElement.dataset.html === '6', null, { timeout: 20000 });
  await L.ready(page);
  check('after that a good download is used', (await look(page)).css === '6');

  // A host that is slow, or in trouble.
  await page.close();
  for (const mode of ['hang', 'errors']) {
    host.mode = mode;
    const p = await context.newPage();
    const t = Date.now();
    await p.goto(host.base, { waitUntil: 'commit' });
    await L.ready(p);
    const ms = Date.now() - t;
    await go(p, 'tower');
    check('the host ' + (mode === 'hang' ? 'never answers' : 'answers only with errors') + ': the app opens all the same, at once', ms < 2500 && (await broken(p)) === 0 && (await look(p)).coins === 30, ms + ' ms');
    await p.close();
  }
  await context.close();
  host.mode = 'ok';
}

async function firstTimeOffline(browser, host) {
  const { context, page } = await device(browser);
  host.mode = 'errors';
  const answer = await page.goto(host.base).catch(() => null);
  check('a first visit to a host in trouble leaves nothing half-done behind', !!answer && answer.status() === 503);
  host.mode = 'ok';
  host.spoil = (f) => (f === 'fonts/fredoka-latin-500-normal.woff2' ? 'cut' : null);
  await page.goto(host.base);
  await L.ready(page);
  await page.waitForTimeout(1500);
  check('a first visit where a file will not arrive still shows the app', (await page.locator('.page').count()) === 1);
  check('and keeps no half copy', (await page.evaluate(() => caches.keys())).length === 0);
  host.spoil = null;
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  check('the next visit completes the copy', (await page.evaluate(() => caches.keys())).length === 1);
  await context.close();
}

async function refreshed(browser, host) {
  // Somebody refreshes the page to look for something new, instead of closing the app.
  const { context, page } = await device(browser);
  host.dir = numbered(9);
  await firstVisit(page, host.base);
  await page.waitForTimeout(5300);
  host.dir = numbered(10);
  await askForUpdate(page);
  check('the new version is waiting', await waiting(page) && (await look(page)).html === '9');
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.html === '10' && document.documentElement.dataset.started === '1', null, { timeout: 15000 });
  check('a refresh is enough to get it, with his coins', (await look(page)).coins === 30);
  // Somebody who starts tapping straight away is not interrupted.
  await page.waitForTimeout(5300);
  host.dir = numbered(11);
  await askForUpdate(page);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await L.ready(page);
  await page.mouse.click(5, 300);
  await page.waitForTimeout(3500);
  check('but not under the finger of somebody who is already tapping', (await look(page)).html === '10' && await waiting(page));
  await visible(page, false);
  await page.waitForFunction(() => document.documentElement.dataset.html === '11', null, { timeout: 15000 });
  check('it follows once the app is out of sight', true);
  await context.close();
}

async function duringSetup(browser, host) {
  // A device that is still on the first page of setup must not keep an old version for ever.
  const { context, page } = await device(browser);
  host.dir = numbered(7);
  await page.goto(host.base);
  await L.ready(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await page.waitForTimeout(5300);
  host.dir = numbered(8);
  await askForUpdate(page);
  await page.fill('#su-child', 'Sam');
  await visible(page, false);
  await page.waitForTimeout(700);
  await visible(page, true);
  check('setup: what somebody has begun to type is not lost to a new version', (await look(page)).html === '7' && (await page.inputValue('#su-child')) === 'Sam');
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.html === '8', null, { timeout: 15000 });
  await L.ready(page);
  check('setup: opened again and not touched yet, the new version takes over', (await look(page)).css === '8' && (await page.locator('#su-child').count()) === 1);
  await context.close();
}

L.run(async (browser) => {
  const hosts = [];
  try {
    for (let i = 0; i < 5; i += 1) hosts.push(await startHost(ROOT));
    await Promise.all([openPage(browser, hosts[0]), badDownloads(browser, hosts[1]), firstTimeOffline(browser, hosts[2]), duringSetup(browser, hosts[3]), refreshed(browser, hosts[4])]);
  } finally {
    for (const h of hosts) h.stop();
    fs.rmSync(temp, { recursive: true, force: true });
  }
  await L.finish(browser, []);
});
