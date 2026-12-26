// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = '9382ab37c92b';
const FILES = {
  'css/base.css': 'a3d5edc9b66d15d61a5d79236ceeb7bf261fcfd7acb83b6d1b2643d678ddea6a',
  'css/child.css': 'f5b9dc706f0328d64121d76913d292741eb4cd6bc19341bee35754f85e574fb6',
  'css/more.css': '060ea50ff109486f24af8882517e72ff5f1ab5ef5cbf2f3db53f79106d4c753a',
  'css/parent.css': 'd52a57493fdcb0bbcdbddb80e83b7de6c0c1030f706256bfacf756d90959437e',
  'fonts/fredoka-latin-500-normal.woff2': 'd9ca0de0aaddc3bf82221903d1d41c3eb173dff9a786dfd1d534721fae9c242e',
  'fonts/fredoka-latin-600-normal.woff2': 'd2e6ffd4b134f7ead259ab52c0bb36bb2490e3d70e52b76581ecae3f3377a78c',
  'fonts/fredoka-latin-700-normal.woff2': 'e449a8d6ae39f437b22d77a59823beb46ea6b83b10fa51bac58d036eb86dbcce',
  'icons/apple-touch-icon.png': '5cb50c776e9f8197472695e4628e0430397f2ef278fa1de7379260abfe8051a6',
  'icons/favicon.svg': 'c1b342ec5b10aacb8f3dbf2f63ba38f8a27c845b29b91198be1b24d404499a71',
  'icons/icon-192.png': '78f5a12ba40166e1a002b9476581a611f4a6602daf955769d8fa3794016e16f2',
  'icons/icon-512.png': '1530c349b22ff6450f262000e7cc9fae1165922802ff58b25a3a52a1def5a6e9',
  'icons/icon-maskable-192.png': '0ebdf78d296198db99f93e34df2baa8154c2fb743d2b8bd217dcb6aa46ae52f7',
  'icons/icon-maskable-512.png': 'b116c9a74d927872944d05fff429bd3bb7b01e7b3617bc5d7f2e84c1083a9bbf',
  'index.html': '244632383ce07aa231464f3050f99d45fd7e3e598ffa528477482875b07d3daa',
  'js/art.js': '50245fc5ced9912db711a8eadfc8cf6e18779dc51b820954ccba2832f615a8f9',
  'js/audio.js': '090a9cffb90bb114badb7f7ac995748f1036ed63ce25628665d29ac0c0c0a6df',
  'js/backup.js': '51e36e404bcb4518e471e2312c01f2ad67bc3213305d5738de7bde7933758769',
  'js/defaults.js': 'f5a14b00d4bddc94c6c2faf760b18a96a2e393bb64d9bb590483a2c2ca2f846b',
  'js/fx.js': 'cebe56cb57eb866bbb07a23261edc1c979e91fe4cdaf04ccfc14509df668ecb8',
  'js/insight.js': '75c63b116beff61f70f0c11c6842c279e9d11b242589884cde508cc52f3b0216',
  'js/install.js': 'c0982718afa5427b018a82f04a3a75c3da6d5196e16e0ce9f5028664661cdc2f',
  'js/levels.js': '41ae082e612d86cd1038d1692949073c2b4a0055dea3a3c1eaac99a098cd628d',
  'js/lines.js': 'a6a6cf27bad7c75bf0eb6524134730972a819f62cb347e58e4923c03484c4ab8',
  'js/main.js': '465aa58feb4bf4e335260d9ebe1e4ab399e5440bf6d6739c67d9f2505717c603',
  'js/pin.js': '6a376734847d42f378fd557660323292622d7d55e42777fa2381c4ad5baafb6d',
  'js/rules.js': 'd2e958eb89b6b160ed50092eeed3ba6d6082160eff43df5821791a5273c9289b',
  'js/shop.js': '84d85732470c7147a79a82cdb123910d00b72bbb5c0725aca28c37bf77dd15f0',
  'js/store.js': '7c1c9b00ac2aca5a94d538478bc4817aa5d8cc3f1707b880a73180bec369fb83',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '6187bd31b56723bd2cd559cb42a5b7c0b9521352b5bbd47723c44f18bd17bff7',
  'js/update.js': 'e58965116d300e8024c05c9fb450ba26b23cf707703aa782ee3932b74fc7d895',
  'js/views/coins.js': '464900b83e5517c613afeb422c88ba8b7fcafd538565dc139907e63a6fe842f9',
  'js/views/goodnight.js': 'bd5f96305e21663f3a9a6c5947a79637439a705bcf3351df73e339db7efc0c77',
  'js/views/parent-home.js': '74fabc38fe2d30ef34da39adeda2a07872611479598d371b654c6207af23e766',
  'js/views/parent-rewards.js': '5fe29c3b93649275619265f78b16a50df62b68a836fe7f5835db6f86178aebfb',
  'js/views/parent-settings.js': '718c3ee2908234bca0b8b8fc791710883ae20f7b09d25520d245a20ea254e1ba',
  'js/views/parent-tasks.js': '35c4e342f0512a0ed9cd8e18d2b40e33ed126823a094e361c92db2a2def962b4',
  'js/views/parent-week.js': 'adfa7799abb440cbdd4ba9ad5f6ce9341c5d6e1087aae528015a05f05f9ef60c',
  'js/views/pinpad.js': '2cdba34adb383b8ce639b1ee2018de210c7902e6e532a541cfd892d1f198811b',
  'js/views/setup.js': 'b911c3f5b77918b6930827d99f92fb406f3f0d097e3afc7dccbf08159ec29d63',
  'js/views/shop.js': '7e594cc5bc4bead1e0c67a517c3e99e1d2105cd7ed100c16b974500e0076a0a2',
  'js/views/tasksheet.js': '8486ae62a9d0a36f3b5ee3ac20e62cfad97f2fcc2448392c5159e99069d2731e',
  'js/views/timer.js': 'a75bc9a276f3e82407f395eac36960e74e59a881dfecdcc21940f0430153ad7c',
  'js/views/today.js': '986afbde734c6bb6cfc92f6ffb00c040fe32edb85cb10d69c8f6f8c26ccfc3aa',
  'js/views/tower.js': '49bb5b7df606e3964c5f13f530f3f186332a957082d792ad6d0a736c3845b3a8',
  'js/views/week.js': '70db6354281ab443bacdd03ee7d2970d3270e96bcc4b63b088af5f35e42446c4',
  'js/views/welcome.js': '1ed8500f3058f13fb81bf06b34342f2c3aa66b0d0cf5fcfb6ba8a2d71397c27b',
  'manifest.webmanifest': 'de5239653d6fa94d19168d99aae87eb94a1fd656d0adede93d199a681dacdaed',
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
