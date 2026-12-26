// Louis Task: service worker (shell).
// On install the app's files are put in a cache, one by one, so a missing file
// never stops the install. Requests are answered from the network first and fall
// back to the cache when offline, or when the network takes more than 3 seconds.
// Every address is relative to this file, so the app works under any sub-path.

const VERSION = 'v1';
const CACHE = 'louis-task-' + VERSION;
const NETWORK_WAIT_MS = 3000;

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',

  'css/base.css',
  'css/child.css',
  'css/more.css',
  'css/parent.css',

  'js/main.js',
  'js/ui.js',
  'js/audio.js',
  'js/install.js',
  'js/art.js',
  'js/fx.js',
  'js/lines.js',

  'js/time.js',
  'js/defaults.js',
  'js/rules.js',
  'js/shop.js',
  'js/levels.js',
  'js/insight.js',
  'js/store.js',
  'js/backup.js',
  'js/pin.js',

  'js/views/today.js',
  'js/views/tasksheet.js',
  'js/views/timer.js',
  'js/views/goodnight.js',
  'js/views/tower.js',
  'js/views/shop.js',
  'js/views/week.js',
  'js/views/coins.js',
  'js/views/welcome.js',
  'js/views/pinpad.js',
  'js/views/setup.js',
  'js/views/parent-home.js',
  'js/views/parent-week.js',
  'js/views/parent-tasks.js',
  'js/views/parent-rewards.js',
  'js/views/parent-settings.js',

  'fonts/fredoka-latin-500-normal.woff2',
  'fonts/fredoka-latin-600-normal.woff2',
  'fonts/fredoka-latin-700-normal.woff2',

  'icons/favicon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
];

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (file) => {
    try {
      const response = await fetch(new Request(file, { cache: 'reload' }));
      if (response && response.ok) await cache.put(file, response);
    } catch (err) {
      // A file that is missing or out of reach is skipped; it is cached later when it is first used.
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('louis-task-') && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  let hit = await cache.match(request, { ignoreSearch: true });
  if (!hit && request.mode === 'navigate') {
    hit = (await cache.match('./')) || (await cache.match('index.html'));
  }
  return hit || null;
}

async function networkFirst(event) {
  const request = event.request;

  const network = (async () => {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
    }
    return response;
  })();

  let timer = null;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve('slow'), NETWORK_WAIT_MS);
  });

  let first;
  try {
    first = await Promise.race([network, slow]);
  } catch (err) {
    first = 'failed';
  }
  if (timer) clearTimeout(timer);

  if (first !== 'slow' && first !== 'failed') return first;

  const cached = await fromCache(request);
  if (first === 'slow') {
    network.catch(() => {});                   // let it finish and refresh the cache
    event.waitUntil(network.catch(() => {}));
    if (cached) return cached;
    try {
      return await network;                    // nothing cached yet: keep waiting
    } catch (err) {
      return offlineAnswer(request);
    }
  }
  return cached || offlineAnswer(request);
}

function offlineAnswer(request) {
  if (request.mode === 'navigate') {
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Louis Task</title><body style="font-family: sans-serif; padding: 2rem; text-align: center">' +
      '<h1>Louis Task</h1><p>The app needs the internet the first time it opens. Please go online and try again.</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
  return new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;                       // the app only ever asks for its own files
  if (!url.pathname.startsWith(new URL('./', self.location.href).pathname)) return;
  event.respondWith(networkFirst(event));
});
