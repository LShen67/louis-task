// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = 'c31aeb8b0393';
const FILES = {
  'css/base.css': 'ca6eadc67afdf07d673bef42f7c798601266ddea73642b7cbb7d5ffd9eae85cd',
  'css/child.css': '9affd3f57b48bc17880f4fe723bfe9c2cb16e11e14d4dd10a964cbd36f17aeb3',
  'css/more.css': '241f9e6dd8c45c39bd826e4e6c59e0b95b1b8c4c4340e4792a68a316f9e447c8',
  'css/parent.css': '63fa3cf13129adfa0052e5de415a2cee3254e43752b7d0f23f9c93a14f48de0b',
  'css/pet.css': 'e736934029c4ce30c865c3e64e8ff9ef86b3b7d5ac8d8f3f4aff87b3aafe9123',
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
  'js/art.js': '4d13e823109a2df358ddd33b544ddff8167cd905caf77e7247bd5c9a290b1d18',
  'js/audio.js': '9964a08faada8492b45966d1599295a4e42dfa0b13c0823371ac3aeffda61a6a',
  'js/backup.js': 'aec475e120c12c2f2e1e1ba21266474bbda11ebaf15c84b7aca99f15d83fb961',
  'js/defaults.js': 'a329cd0bfe68d27fc6372465a536c183d8ec870d61f6a34d2f82787b87ec7cba',
  'js/fx.js': '66dd9b513abf660766a5f5b21c7db1a4ba992bc81e49134174b7238eeb4f90a2',
  'js/insight.js': 'ba3dc876394f0bd0218e4201e1608ddf21f7c0852604c30177faade6442ec8cb',
  'js/install.js': '2015fe31df5ed220f6d47e05a1001fbc7596515040ec87aaa931b0325e56a94a',
  'js/kids.js': '4c530413118a5466432002f076e67f00b0638da884c903165705da9f75eeb9fe',
  'js/levels.js': '6a7717ebbcb7e01b9b3ddcdf084f91a356b986f9a5bd9e70bbef7b61bf71c8dd',
  'js/lines.js': '32b9348b377a4a92cbc50d0d94d9b56c8e2c776a647607a8d35d498c56aa8671',
  'js/main.js': '91282cebfa5aaa2eafa982034e23661421fa4b88e2755e3b3323d88911e99d91',
  'js/merge.js': '106c54884f9ba4d8a745657eeb7d4f4ef4bf0a7734bbe5968e144fdd3b34c7fb',
  'js/pet.js': '1ef394b64a5285bc68728dbed444b8883f62a152f8137410bf745769f875f343',
  'js/petart.js': 'a27c00481305ada2afee5337f77fa57f367cbaed5913f448dfdba8774c984b81',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/rules.js': 'a0ae4afa175020b0ed9db468895810f8e6d053392d869d99fa82d460fb8d24fb',
  'js/shop.js': 'def91c39f73b00d25f0fcf1d3b02d4c438ed46899ad3089a1ba0d7130a35b265',
  'js/store.js': 'eff1349e231ef1d4f564ee20bc16ac79fcebcb99afd19d6924d9e9ea18a0e307',
  'js/sync.js': 'a7c0b7b94c57022c6870c6c31f8ac17732488eadc878ec9b8066ba396fb2da4f',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '20e57e71ad681539f188bd3fb930afb690280fef8bbf8d988d65c1cfa06b064a',
  'js/update.js': 'be143679ea2ea408b301bf543ee44f0693a27240ff2815e0f96a3e51c475110b',
  'js/views/coins.js': '3e178a3558bd47135a9286560f5afd968986b076dbba1322737e9a5098494fdb',
  'js/views/goodnight.js': '19ca997c248a4ba85c5a1d245c9918233ad40e2b408a39179a2fa735a38b1ccd',
  'js/views/monsters.js': '728d913eaa93563466809f0f7f94f7dd18fb5035f43e0b6a8743dd22cfbf2915',
  'js/views/parent-home.js': 'aba646808008db81b3b12f1318214f8a5f56109db3e86119f74000047466ea3f',
  'js/views/parent-kids.js': 'fbb5e7b563382387a8649cb7402a01c61c147c3460dd3bc6b58ab3d101ad0f95',
  'js/views/parent-rewards.js': 'f15067527f85734f4c66860c1be384a62e2f7aa079af690be22a65cea17a861c',
  'js/views/parent-settings.js': '4537286b3ea994e67a72cfd5cc35a0d83594e8d9d56f10d9d348f4631c8e760b',
  'js/views/parent-sync.js': '0ab87f37637e667af238e5c2b822ca813abf4b5c15d509a3ecae9050aa5a0a91',
  'js/views/parent-tasks.js': '8671154ad26d64cc8ae85ade59ec9040c093f530cc2734737b59a98c427cc05f',
  'js/views/parent-week.js': 'df5a2426f4522a36581c021de6fc83deca8c622fce40b41f103913e6afdda023',
  'js/views/pet.js': '24879bf392caa9fe0bd2aae926a7a034bbadf45b06859a60ba1c9d6534b583ab',
  'js/views/pinpad.js': 'cca2d3a2d0f1ddb40df030d59c4ae92c2a964559b1ac9156b6d8c6be86f546b4',
  'js/views/setup.js': '6d46b6ad99295be44968c723c0a9b03a2f05a0663a06dcbd54103840d4b5ee78',
  'js/views/shop.js': '474b403c49ba3268570b44fd1c1511923b28b075e539d64037c18783f7a64337',
  'js/views/tasksheet.js': '96e1b78690b853b0b984e748ad7c31de26f6a9e53827166ab9d3a67c0fecd505',
  'js/views/timer.js': '964ff5372393811f88d755884257dc9fa3baeff4b2b6876a1e63928e7693043f',
  'js/views/today.js': 'e663aca1ad8e84297ca472db7d565188aa5f805e47c259d3a3bc20f7f4860451',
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
