// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = 'b58157e64746';
const FILES = {
  'css/base.css': 'e8dd11e32b66c06d35998180f67bb45f32616aad4729396973522bd2485579ea',
  'css/child.css': 'fd1e6fdd81a65d0862259615546b1b8909898541f53bb455e0e53902bedc6cb5',
  'css/more.css': '75539ba52863bc8fbf8924e662c54b184364fa07114d9cabd02de657b89cb4af',
  'css/parent.css': 'f599e85f2a3b1302e882af10b747880a4049be943659cafe1b71cfba9f382bb9',
  'css/pet.css': 'cedb4433c731b6adffb172bc0319b118e85d46f9a5fd03b172b003ccc3f01d13',
  'fonts/fredoka-latin-500-normal.woff2': 'd9ca0de0aaddc3bf82221903d1d41c3eb173dff9a786dfd1d534721fae9c242e',
  'fonts/fredoka-latin-600-normal.woff2': 'd2e6ffd4b134f7ead259ab52c0bb36bb2490e3d70e52b76581ecae3f3377a78c',
  'fonts/fredoka-latin-700-normal.woff2': 'e449a8d6ae39f437b22d77a59823beb46ea6b83b10fa51bac58d036eb86dbcce',
  'icons/apple-touch-icon.png': 'ddb29d39d4c78d427b9449b9ce8128fa9b67d5becd654851d8e5d0d1de2de138',
  'icons/chest-192.png': '9150f8f0d2d17b90b67cb1e66a126ec53b3ab114b0016117b81c4b4a384291af',
  'icons/chest-512.png': '989d5e97a1a6bedb2c873fa13daf804671f1c5553cb964f0bee249a73836f984',
  'icons/chest-maskable-192.png': '91b92e17013651bac3942764f9fe40f6bf3c845169ce71c617dabb30c1cffa1f',
  'icons/chest-maskable-512.png': 'cc6a7899069306145fc308a7001b3db88181bf1d6ef9b56e766fb87dcba4e06d',
  'icons/favicon.svg': 'e3ff0248b305be2c8c8770d56813850a43500cc11155444014736cf519203570',
  'index.html': 'ac3c70e4cb48f2b0161d0ea757653d2ad39ba2624e45822d6ebd3c14e6a8057d',
  'js/art.js': 'fe85563f2124adb76d1ca07eac6f00a2480f315d4d7a45aac8b8ffe9828f22b7',
  'js/audio.js': '9964a08faada8492b45966d1599295a4e42dfa0b13c0823371ac3aeffda61a6a',
  'js/backup.js': 'fb92be3cbc64ccef39147f65a67438af14be62cd13ad73796e6d7648555407f2',
  'js/defaults.js': '7fc64aa8737b979ae2a571a9199cd1454650ee7843bb18862d23157cdb2186b0',
  'js/fx.js': '1c0b35405f5c13dd9c7175af67f7fe08bc4c344281785fec1b9c253ed5fc491d',
  'js/insight.js': '4683c40e0db66a22ee4781fe109793e3751301f996860080fe4ab96d9b0e6c99',
  'js/install.js': '2015fe31df5ed220f6d47e05a1001fbc7596515040ec87aaa931b0325e56a94a',
  'js/levels.js': 'a0ce0847f630c1c48538ff4670123c9ada80ce2766942b6cca4c5f3a1a51c41f',
  'js/lines.js': '75cea5235503235f0057a4fa35cc268e34ca61dd0d5ea315bd2f35742f4c5bdf',
  'js/main.js': '9c395f5354b17b840e0def4b611b03357b35252335cc438307469b5d8aa2d57f',
  'js/merge.js': '1c49307cb53c65291dd34f8e3c5ee9af790f630a28d4b31921f47b99b9065052',
  'js/pet.js': 'e2fc24f9c43737ef810e235ebf8f43674fa9d9037f032fe9a0f918389a8301a3',
  'js/petart.js': '360819d596a9c23283d8f3ff5fd10f51bb5270367843329762e1db0bf51768b4',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/rules.js': '5ca37d228b02cb936c6f2360e399fae739be431a4e25f004a016ce1fd3a31ced',
  'js/shop.js': 'a6a546b6be97c12b38194a78099316ae9d4f1903b57eeb76dcc52413222bacbf',
  'js/store.js': '81e5aaff6d0e4a2a72b55d797f71faf59f9c6be0e229db756f8faa05b3e6181b',
  'js/sync.js': 'b8da73961624f28170823918f4ed42aaad3c0ddbd26efb9d2fe2b17d825e1ca1',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '91da4a94a552aa17aa2d19a3928742a60d9fbde5cc6d460e8eeee24453a8891b',
  'js/update.js': 'e58965116d300e8024c05c9fb450ba26b23cf707703aa782ee3932b74fc7d895',
  'js/views/coins.js': 'ed0083c984216455890b198b85c69cb5216b4b7000909dffa43cb741253d9743',
  'js/views/goodnight.js': '38549c97c35a779225d656233aacf043718174567ec79efa87fa7aa3987945c9',
  'js/views/parent-home.js': 'fdf0a302dfeea6bf4ac70fbe0f6de8a60d8d2e94284aea3e312ad3c91d2e8c88',
  'js/views/parent-rewards.js': '888eed0bbdb537382275b875403ce9065dcca06890ce085a99b6875b885b869a',
  'js/views/parent-settings.js': 'de9f668b85484887d229b542c22dde9794954a003c440a6526643893e734e2c3',
  'js/views/parent-sync.js': '9cbf304496a84c96ceee9c5be11c29e101bccd66d259b03f28628e0b61624bfc',
  'js/views/parent-tasks.js': '8db2f852a0f47aa45ac6c6248538ffc2a27ea02ded7101515f67611969cf609f',
  'js/views/parent-week.js': '066905152c6b0da19ebd6b5714227fb4bf493de5284371fed225a9a3de273948',
  'js/views/pet.js': '009f7d1c0abb735628b9877c2ceb1c0e8159cf87e44839a8ccff180fe696dbde',
  'js/views/pinpad.js': 'cca2d3a2d0f1ddb40df030d59c4ae92c2a964559b1ac9156b6d8c6be86f546b4',
  'js/views/setup.js': '7c84e6bb8e6edd847311df0b1e26b2d6e1b8cbd1784ffcfd6cac30a53924a0e7',
  'js/views/shop.js': '713fa1ad551cfd80ff35d9cca3ac9f9ed9c52fb7fd29cdf213eb3ec6d60fea3e',
  'js/views/tasksheet.js': 'c5318adc9527ff75e77d352eabc68a7cb45857f6cc28495b46cbf5bd86235d53',
  'js/views/timer.js': '4dcd079e9333988e81bf2ef258d2730f355d19a2534dff4be4d0127fce79f6a9',
  'js/views/today.js': '1d8fbb6d565572c32d175a7bd67c1ec27ac77a66d1de39be267212f44ed87e8b',
  'js/views/tower.js': '010d5e10db40d1667ffa82678edf02be06f1bd6721b147eafec217c1bf00d75a',
  'js/views/week.js': '53c0a111727c204acbed51cda2f7e85894b562fa7d3b971064664f0e158b9dc7',
  'js/views/welcome.js': 'b709aa80064f96eb9a500412219b3e3a9d65198e26a87647bfa15a0a7af649a1',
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
