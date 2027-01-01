// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = '8aa19cf0969d';
const FILES = {
  'css/base.css': '03995769e4a62f75f5eacfd49dcafc157962b9e838d16ea4cae3468e94995cd9',
  'css/child.css': 'cea980bcd53e25f1aee63a4397acaff66f587460670c90cb92709afd113df477',
  'css/more.css': 'ff26c74ce064d97511a2d808eff30d45826211b5810165f73449ced663bbbc09',
  'css/parent.css': '655a1d2d4bfe09d8dc216c164ba14a80815e4b19c4ed57bf122c0e48c70bd088',
  'css/pet.css': '7146f8c07d851225ec47f9e6eebc5fa8701e79a3422fa7d9e646f881979ab332',
  'fonts/fredoka-latin-500-normal.woff2': 'd9ca0de0aaddc3bf82221903d1d41c3eb173dff9a786dfd1d534721fae9c242e',
  'fonts/fredoka-latin-600-normal.woff2': 'd2e6ffd4b134f7ead259ab52c0bb36bb2490e3d70e52b76581ecae3f3377a78c',
  'fonts/fredoka-latin-700-normal.woff2': 'e449a8d6ae39f437b22d77a59823beb46ea6b83b10fa51bac58d036eb86dbcce',
  'icons/apple-touch-icon.png': 'ddb29d39d4c78d427b9449b9ce8128fa9b67d5becd654851d8e5d0d1de2de138',
  'icons/chest-192.png': '9150f8f0d2d17b90b67cb1e66a126ec53b3ab114b0016117b81c4b4a384291af',
  'icons/chest-512.png': '989d5e97a1a6bedb2c873fa13daf804671f1c5553cb964f0bee249a73836f984',
  'icons/chest-maskable-192.png': '91b92e17013651bac3942764f9fe40f6bf3c845169ce71c617dabb30c1cffa1f',
  'icons/chest-maskable-512.png': 'cc6a7899069306145fc308a7001b3db88181bf1d6ef9b56e766fb87dcba4e06d',
  'icons/favicon.svg': 'e3ff0248b305be2c8c8770d56813850a43500cc11155444014736cf519203570',
  'index.html': '16e597a105fb4de350c46bacf2d3229e4d2393289a219ba1a9014c984b4b86e4',
  'js/art.js': 'c8e315c3c04249916554fcfe8446599ad5cec502a03311159d68f7bcd69b10b5',
  'js/audio.js': 'bbe09ddbfedf1fa5654ce722aa7b48788a7510c694e880967ff59b1433f04bd4',
  'js/backup.js': 'c8c0a871b0cacf3cac5b73abbb1edb4a6d4f728d9a9704257361edf335910a98',
  'js/chess.js': '26f45c5cbc19df24fba63e5c588ae436af60e9ca3b9e11491bd14ec01ee43bde',
  'js/defaults.js': '63692f1778478f7ed018b92f5b2ad79def1213c28b4cbe2e8693c7516487acc0',
  'js/fx.js': '83a8aec0c4ded1f00a5222d921d21d62a16370232443f44aea6091609b2791c8',
  'js/goals.js': '48859ce80e5a564810ce854983340a87842d914912adc9434d4db55965853c3a',
  'js/insight.js': 'ca12b51b9e750bff4b17bcd88c0a9ad8ab709350b6a9ae7ca1bb5bda3c95eefb',
  'js/install.js': '3ae655a2669d70f2f24e03b287f51e8f5ff92f236da817c5e385ab0f2cbe7f86',
  'js/kids.js': '913869f93745e754fd1bc32d9d178343f1b2898e31bd1729b41b1dc6a000c420',
  'js/levels.js': 'ee104fe268355e2c91792f4140c82f894ff14982deacdc4ceaf11d17dfdec06d',
  'js/lines.js': '204fcca62ba3ca076246d18b37b514da40b11be68c7462f5c9a6721bd96eafaf',
  'js/main.js': 'f5109173992f80d500a1d610732646d1d3a1764594d3326fcedcae109f6995d8',
  'js/merge.js': '54b4fbee94e3814a33f2753380ef3d50f3b2a22a5502702286f2a9d7eef6d13a',
  'js/opens.js': '8f00f20e5bde0ead0a30831522cbc6270de06b1ea936c8896903a60765f5352b',
  'js/pet.js': '9495fde410c7a8d05a7f19ff59f0bd23065b1c703d1b1a10993d2a3888ebdfd9',
  'js/petart.js': 'a27c00481305ada2afee5337f77fa57f367cbaed5913f448dfdba8774c984b81',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/pot.js': '8b88349d3dbc4f8f6346381efc4277aaa3d1d17b33b75d6af48f5381bbdab8c6',
  'js/rules.js': '860595d069e21ce6cf967e3ade2d5486d1413c55fe5b63a55ec5dfdeaa8b055e',
  'js/shop.js': '96a010ef4bef5c92dc82d3d23db64689c36a51e000fd1ffca0cf1c3e0e309933',
  'js/store.js': '73db8d86360bd793f4b9b7dd2ddd2b1e601e3a30863a53b03bf9b1fa108c088c',
  'js/sync.js': '6f76e76061e55b08fd82bd404e86f675517664a71ae958005a8af341f533e81b',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '61cba260ab7c9a97097dda3e54c9bcfd0ab69f9843278223a9b36de53882b67e',
  'js/update.js': 'be143679ea2ea408b301bf543ee44f0693a27240ff2815e0f96a3e51c475110b',
  'js/views/coins.js': 'b305a0f3271ce9453011b49f4490ec7619cb6ee6be966f61bbbafec509696f67',
  'js/views/goals.js': '91a3b3acde09175876e6b49b29d52d3f8abc5b86d5e60d7b80a7c6e067a94faf',
  'js/views/goodnight.js': '19ca997c248a4ba85c5a1d245c9918233ad40e2b408a39179a2fa735a38b1ccd',
  'js/views/monsters.js': '728d913eaa93563466809f0f7f94f7dd18fb5035f43e0b6a8743dd22cfbf2915',
  'js/views/parent-goals.js': 'be1b6e9302c4a15bf8a674f242ea6b5b7e3d0abc9e50aa4e134b4a4a73a3e5ac',
  'js/views/parent-home.js': '63e14b9c69477e3e5c702fbc78f86138673b4b19da9b79b20b59c873b3a200ab',
  'js/views/parent-kids.js': 'fbb5e7b563382387a8649cb7402a01c61c147c3460dd3bc6b58ab3d101ad0f95',
  'js/views/parent-rewards.js': '48036b40064d69cf0cc415fb37eed93832b29f8dc0c772c0a20460c2d18f05b6',
  'js/views/parent-settings.js': '479632f6b9189d8f3dc99e2fb7a01590f504c944f9bcef1f478944e1c3f5f850',
  'js/views/parent-sync.js': '0ab87f37637e667af238e5c2b822ca813abf4b5c15d509a3ecae9050aa5a0a91',
  'js/views/parent-tasks.js': '3fdf4925d1a88db026b54b442b18d1bf106336848a56a67904507566be236568',
  'js/views/parent-week.js': 'b633c44bd3cd6e6d82f17bdcc92fdc3d9e01b08dfc005411d5322f1d3d2d0882',
  'js/views/pet.js': '5b422e00360004057b36d98d9708a7584443acf43742f93c79bd3c4d12f8f2ee',
  'js/views/pinpad.js': '077bacc0dbc162325f9df6979c52d894a2efa211166de726d8f283b859cd0e86',
  'js/views/setup.js': '801f6c3d8556c4510a572a69b067ca702295a4055332554957357adcfc44795e',
  'js/views/shop.js': '2524bf716083e774c6b49272d0864807387e7ef108431e1824591d48c24e3b21',
  'js/views/tasksheet.js': 'd897a438247fcb9c103213e12e3b5ea7459411d3ab0fea47ef34344256a70d23',
  'js/views/timer.js': '964ff5372393811f88d755884257dc9fa3baeff4b2b6876a1e63928e7693043f',
  'js/views/today.js': 'acf9076a22d66d6629bf99beea49d2cc6e2c1c528f70c0d777c6a251b523dc48',
  'js/views/welcome.js': '72a6e39cd3f37b0919c23dcab89d4d4cfcaf64d4ba2c0f5162e1705c1b1ede26',
  'js/views/who.js': '61c6e4cc7a89184c3bb73526f215fbbcce7eb238381d1b3ed267ce0f089ff610',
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
