// A new version is published while he is in the middle of something: it waits, his tap counts, and it takes over when the
// app is opened again. Works on a copy of the app, served by this script itself.
//   node tests/e2e/update.cjs
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'app-copy-'));
for (const name of fs.readdirSync(ROOT)) if (!['.git', 'node_modules'].includes(name)) fs.cpSync(path.join(ROOT, name), path.join(site, name), { recursive: true });

const server = http.createServer((req, res) => {
  const file = path.join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(site) || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(fs.readFileSync(file));
});

server.listen(0, '127.0.0.1', () => {
  process.argv[2] = `http://127.0.0.1:${server.address().port}/`;
  const L = require('./lib.cjs');
  const { check } = L;
  L.run(async (browser) => {
    try {
      const { page, problems } = await L.open(browser, Object.assign({}, L.PHONE, { time: L.at('2027-01-04', '16:00'), sw: true }));
      const inPot = () => L.read(page, 'return levels.potOf(state);');
      await L.seed(page, { sw: true, start: L.at('2027-01-04', '06:45'), build: "kit.must(rules.addCoins(state, { amount: 500, now })); rules.markDelivered(state);" });
      await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((reg) => !!(reg && reg.active)));
      await page.reload();
      await L.ready(page);
      await page.evaluate(() => window.ltApp.go('#/coins'));
      await page.click('#co-pot-in');
      await page.waitForSelector('#co-move-100');
      let loads = 0;
      page.on('load', () => { loads += 1; });

      // Published now, while the sheet is open.
      fs.appendFileSync(path.join(site, 'js', 'lines.js'), '\nexport const NEWER = true;\n');
      execFileSync('node', ['tools/stamp.mjs'], { cwd: site, stdio: 'ignore' });
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => reg.update()));
      await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((reg) => !!reg.waiting));
      await page.waitForTimeout(1500);
      check('a new version waits while a sheet is open', loads === 0 && (await page.locator('#co-move-100').count()) === 1);
      await page.click('#co-move-100');
      await page.waitForTimeout(1500);
      check('his tap counts, and nothing loads again under his finger', loads === 0 && (await inPot()) === 100);

      // He opens the app again: the new version takes over by itself, once.
      await page.reload();
      let newer = false;
      for (let i = 0; i < 40 && !newer; i += 1) {
        await page.waitForTimeout(250);
        newer = await page.evaluate(() => import('./js/lines.js').then((m) => !!m.NEWER)).catch(() => false);      // it may be loading just now
      }
      await L.ready(page);
      await page.waitForTimeout(2500);
      check('at the next opening the new version runs', newer);
      // Often once more by itself; or not at all, when it took over while the page was on its way out.
      check('it loads once more for that at most, not again and again', loads <= 2, String(loads));
      check('and his coins are as he left them', (await inPot()) === 100 && (await L.wallet(page)).balance === 400);
      await page.context().setOffline(true);
      await page.reload();
      await L.ready(page);
      check('the new version works offline too', await page.evaluate(() => import('./js/lines.js').then((m) => !!m.NEWER)));
      await L.finish(browser, problems);
    } finally {
      server.close();
      fs.rmSync(site, { recursive: true, force: true });
    }
  });
});
