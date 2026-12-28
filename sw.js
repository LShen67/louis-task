// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = '6100ded1f862';
const FILES = {
  'css/base.css': '03995769e4a62f75f5eacfd49dcafc157962b9e838d16ea4cae3468e94995cd9',
  'css/child.css': '6bea12876981daac2894decb7fff51db6db2b9baf01e0ee0fccbc465c61dbd39',
  'css/more.css': '477e469709cd679bf6279c89af00bb1426b030eaf49f3d52ec16dfd43d027551',
  'css/parent.css': 'a97485531b30a7f4d6913c8c058814c6de57f5af918998b17fc054406817ccf9',
  'css/pet.css': 'a73c5f6b697df200f1a88085069efd6d230c0bb168031e776dba49564554bf4a',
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
  'js/chess.js': '7b469ebff4fdc4c0735111c820577494ca92c24702d4770509670a5a75606c21',
  'js/defaults.js': '8c872969f82e113248b986ed4edab578ce049ebe13c064d11a0632b23d5f7dd1',
  'js/fx.js': '83a8aec0c4ded1f00a5222d921d21d62a16370232443f44aea6091609b2791c8',
  'js/insight.js': 'de3c874a5bafce581bc0b614f5f3708bda3d7c4b0a99f4a4c10b25759d91afea',
  'js/install.js': '2015fe31df5ed220f6d47e05a1001fbc7596515040ec87aaa931b0325e56a94a',
  'js/kids.js': '913869f93745e754fd1bc32d9d178343f1b2898e31bd1729b41b1dc6a000c420',
  'js/levels.js': '71568c27f8298b04c8633c60f36fa7688277c52edd5c014900b5939144348486',
  'js/lines.js': '204fcca62ba3ca076246d18b37b514da40b11be68c7462f5c9a6721bd96eafaf',
  'js/main.js': '3738054c360fa12b7685c39915fe4e082cb1d459fa03448defdfa3e49caf72ab',
  'js/merge.js': '0addc2b26a3f6724aac3d9a057a5ef0d48abb705d5343ccfff8a8e6e31d9de07',
  'js/opens.js': '960a608ca7dbf9eafe45f4a93c809e3860575d55d693b66572612327547c202a',
  'js/pet.js': '60032134009367f0ac4655490c1b20a391d8c727568c26fde88308f6dbb357b3',
  'js/petart.js': 'a27c00481305ada2afee5337f77fa57f367cbaed5913f448dfdba8774c984b81',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/pot.js': '897c36f20cf66ae3b72b394d750b24d30f2b5eda554984a2d2d7907050abf1d2',
  'js/rules.js': '4a122c39bdae2e58de97cbe72c8362b48d68de30a3d6ea849f6e9f865357612f',
  'js/shop.js': '6247a63fe53055b739ef890290e1c6e157ea1cc22e64f74abe934f5c82ecf48e',
  'js/store.js': '73db8d86360bd793f4b9b7dd2ddd2b1e601e3a30863a53b03bf9b1fa108c088c',
  'js/sync.js': '6f76e76061e55b08fd82bd404e86f675517664a71ae958005a8af341f533e81b',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '61cba260ab7c9a97097dda3e54c9bcfd0ab69f9843278223a9b36de53882b67e',
  'js/update.js': 'be143679ea2ea408b301bf543ee44f0693a27240ff2815e0f96a3e51c475110b',
  'js/views/coins.js': 'ff2328afcc54d861b5a96994a2b306f9d230d6637560989a01370bd192e6fbda',
  'js/views/goodnight.js': '19ca997c248a4ba85c5a1d245c9918233ad40e2b408a39179a2fa735a38b1ccd',
  'js/views/monsters.js': '728d913eaa93563466809f0f7f94f7dd18fb5035f43e0b6a8743dd22cfbf2915',
  'js/views/parent-home.js': '9e0c2f31a45d32a3558dc59a7c61331a32c2aaaaa2068a353c5040315975fa11',
  'js/views/parent-kids.js': 'fbb5e7b563382387a8649cb7402a01c61c147c3460dd3bc6b58ab3d101ad0f95',
  'js/views/parent-rewards.js': '484d88d6dcd8317f064688917e5b086dd3a4119c99f36d0c0b5c78bc9877b965',
  'js/views/parent-settings.js': '266ed6c5ea48a9b4e01484f0a5d0a33556da0d5787afb05891b793d4f7283f0f',
  'js/views/parent-sync.js': '0ab87f37637e667af238e5c2b822ca813abf4b5c15d509a3ecae9050aa5a0a91',
  'js/views/parent-tasks.js': '3fdf4925d1a88db026b54b442b18d1bf106336848a56a67904507566be236568',
  'js/views/parent-week.js': '21a3a01e04cfbd321de1c82b79955e59039a69ca5063f4613ef1ce2f75dc3ee5',
  'js/views/pet.js': '86f6ddeebf7a1e2340f78b8fd23846ebce642ee57f5651ac1a021248ff52ed6d',
  'js/views/pinpad.js': '52de07afc81647e31e1b893d6e7b765c6da6c101edf022673528d44f4ce3ae21',
  'js/views/setup.js': '801f6c3d8556c4510a572a69b067ca702295a4055332554957357adcfc44795e',
  'js/views/shop.js': '9120c87dc1eba302ac53d0f17324c409b83011bf493bc086819eda6187f4bf86',
  'js/views/tasksheet.js': '1d65bbfc77e473d61b3f26836c6a4963fe98129e10c154b45cd4c3138e0ea205',
  'js/views/timer.js': '964ff5372393811f88d755884257dc9fa3baeff4b2b6876a1e63928e7693043f',
  'js/views/today.js': '02811807c75236e76b00dc9552e3067c6fcd407d156671bb84da79e7791d897e',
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
