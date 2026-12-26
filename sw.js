// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = 'e01210a7a833';
const FILES = {
  'css/base.css': '2df3ea5d6fc5d9bfcf2b3ef4d9fd0649e52cd069ef62f065d3c3eac10e0bd6ed',
  'css/child.css': 'fd1e6fdd81a65d0862259615546b1b8909898541f53bb455e0e53902bedc6cb5',
  'css/more.css': '060ea50ff109486f24af8882517e72ff5f1ab5ef5cbf2f3db53f79106d4c753a',
  'css/parent.css': '4c58e9518b8fae1443271609414a0a1deaed6c331ac4f7412d893d66ace554ff',
  'fonts/fredoka-latin-500-normal.woff2': 'd9ca0de0aaddc3bf82221903d1d41c3eb173dff9a786dfd1d534721fae9c242e',
  'fonts/fredoka-latin-600-normal.woff2': 'd2e6ffd4b134f7ead259ab52c0bb36bb2490e3d70e52b76581ecae3f3377a78c',
  'fonts/fredoka-latin-700-normal.woff2': 'e449a8d6ae39f437b22d77a59823beb46ea6b83b10fa51bac58d036eb86dbcce',
  'icons/apple-touch-icon.png': 'ddb29d39d4c78d427b9449b9ce8128fa9b67d5becd654851d8e5d0d1de2de138',
  'icons/chest-192.png': '9150f8f0d2d17b90b67cb1e66a126ec53b3ab114b0016117b81c4b4a384291af',
  'icons/chest-512.png': '989d5e97a1a6bedb2c873fa13daf804671f1c5553cb964f0bee249a73836f984',
  'icons/chest-maskable-192.png': '91b92e17013651bac3942764f9fe40f6bf3c845169ce71c617dabb30c1cffa1f',
  'icons/chest-maskable-512.png': 'cc6a7899069306145fc308a7001b3db88181bf1d6ef9b56e766fb87dcba4e06d',
  'icons/favicon.svg': 'e3ff0248b305be2c8c8770d56813850a43500cc11155444014736cf519203570',
  'index.html': '60c3badb6ec66cc7d14e2e1d6c7b6683537f177d05c82ffb5e68c14be8c964df',
  'js/art.js': '50245fc5ced9912db711a8eadfc8cf6e18779dc51b820954ccba2832f615a8f9',
  'js/audio.js': '9964a08faada8492b45966d1599295a4e42dfa0b13c0823371ac3aeffda61a6a',
  'js/backup.js': '51e36e404bcb4518e471e2312c01f2ad67bc3213305d5738de7bde7933758769',
  'js/defaults.js': '95f1f22050fbd6cc859bc50470cda5bb478665c43014814e164966f4a8770f37',
  'js/fx.js': '232275664e74b9c6360e63c81b2c5cdb497912dd99fb081408abe372d0f11256',
  'js/insight.js': '75c63b116beff61f70f0c11c6842c279e9d11b242589884cde508cc52f3b0216',
  'js/install.js': '2015fe31df5ed220f6d47e05a1001fbc7596515040ec87aaa931b0325e56a94a',
  'js/levels.js': '41ae082e612d86cd1038d1692949073c2b4a0055dea3a3c1eaac99a098cd628d',
  'js/lines.js': '0cb9c24add6fcc9088770eda95dab15fe54d3d3b50d8926d6f0f3e667c7eecf5',
  'js/main.js': 'd6629a58c8bdbecd4cd58c9edbd20dc6f98401858b973521bd57b3a3895b7c59',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/rules.js': '5bd084ca916c211067495bf88508ab40bad22f8f19f8b55197e191793a7cc8a1',
  'js/shop.js': '84d85732470c7147a79a82cdb123910d00b72bbb5c0725aca28c37bf77dd15f0',
  'js/store.js': '81e5aaff6d0e4a2a72b55d797f71faf59f9c6be0e229db756f8faa05b3e6181b',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '49f2b94537082d2827ae31b0807b84b85bacf9ebee229fedb65da4eca57e6835',
  'js/update.js': 'e58965116d300e8024c05c9fb450ba26b23cf707703aa782ee3932b74fc7d895',
  'js/views/coins.js': 'ed0083c984216455890b198b85c69cb5216b4b7000909dffa43cb741253d9743',
  'js/views/goodnight.js': 'cfd0d3236fb424c75b6ae38d1d852c59531a9f942f6c4928c792bd30f85e9d06',
  'js/views/parent-home.js': '98c0b175867e6e1f82c0cbd11145aa3cd3df7865d6cce14e5e9f0f28fc3c06ba',
  'js/views/parent-rewards.js': '4977946bfafb9218e4f567f15c20d17a4724254626452a92e9ad91dd62cd660b',
  'js/views/parent-settings.js': '873cd99c30b338b9f9b8bd88810a1f3c884598ba82e16ed2db830d0924a26189',
  'js/views/parent-tasks.js': '8db2f852a0f47aa45ac6c6248538ffc2a27ea02ded7101515f67611969cf609f',
  'js/views/parent-week.js': '066905152c6b0da19ebd6b5714227fb4bf493de5284371fed225a9a3de273948',
  'js/views/pinpad.js': 'cca2d3a2d0f1ddb40df030d59c4ae92c2a964559b1ac9156b6d8c6be86f546b4',
  'js/views/setup.js': '6c8dc8c0e4aebc27a2f9eee0a2f68356b528c75ec2bec924944878451eeb11fb',
  'js/views/shop.js': '3d49793935171848f4be4d1f0d490aa4b57938a3005f6f2d4db06cc907d4e26c',
  'js/views/tasksheet.js': 'c5318adc9527ff75e77d352eabc68a7cb45857f6cc28495b46cbf5bd86235d53',
  'js/views/timer.js': '4dcd079e9333988e81bf2ef258d2730f355d19a2534dff4be4d0127fce79f6a9',
  'js/views/today.js': '2251569caa496f034709242ad247e0485ff2902245ec954e9fe438401a89565e',
  'js/views/tower.js': 'c512446dbe0df4d637673dff020f7e42f92000335675ab7432ce6a2763f04ee9',
  'js/views/week.js': '53c0a111727c204acbed51cda2f7e85894b562fa7d3b971064664f0e158b9dc7',
  'js/views/welcome.js': 'c73b5f951aa82ae2505dcf37180ceaba010f3168dd9454b049a417d3bb291cb5',
  'manifest.webmanifest': 'db1a570c62374c15c938c3a79d9892b020947f2a70d8f458f2ca9d2907afa5f3',
};
// ---- end of the written part ----

const PREFIX = 'louis-task-';          // other apps can share this web address: only our own caches are ever touched
const CACHE = PREFIX + VERSION;
const TRIES = 3;

async function fingerprint(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** One file from the host, past the browser's own cache, and only when it is exactly the file on the list. */
async function fetchFile(path) {
  let problem = null;
  for (let i = 0; i < TRIES; i += 1) {
    try {
      const response = await fetch(path + '?v=' + VERSION, { cache: 'reload' });
      if (!response.ok) throw new Error('status ' + response.status);
      const bytes = await response.arrayBuffer();
      if (await fingerprint(bytes) !== FILES[path]) throw new Error('not the expected file');
      return new Response(bytes, { headers: { 'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream' } });
    } catch (err) {
      problem = err;
    }
  }
  throw new Error('Louis Task ' + VERSION + ': ' + path + ' did not arrive (' + problem.message + ')');
}

async function installAll() {
  const paths = Object.keys(FILES);
  const files = await Promise.all(paths.map(fetchFile));       // nothing is kept until every file is here
  try {
    const cache = await caches.open(CACHE);
    await Promise.all(files.map((file, i) => cache.put(paths[i], file)));
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(installAll().then(() => {
    // The very first version starts at once. Later ones wait for the page.
    if (!self.registration.active) return self.skipWaiting();
    return undefined;
  }));
});

self.addEventListener('message', (event) => {
  if (event.data === 'take-over') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

function offlinePage() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Louis Task</title><body style="font-family: sans-serif; padding: 2rem; text-align: center">' +
    '<h1>Louis Task</h1><p>The app needs the internet for this. Please go online and try again.</p>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function answer(request, path) {
  const cached = await caches.match(path, { cacheName: CACHE });
  if (cached) return cached;
  try {
    return await fetch(request);           // the copy is gone (the browser cleared it): the host still has the app
  } catch (err) {
    return request.mode === 'navigate' ? offlinePage() : new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = decodeURIComponent(new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length)) || 'index.html';
  if (!Object.prototype.hasOwnProperty.call(FILES, path)) return;      // not a file of the app: the browser asks the host
  event.respondWith(answer(request, path));
});
