// Louis Task: the service worker. It keeps one complete copy of the app on the device.
//  - Installing is all or nothing: every file on the list is fetched and checked against its fingerprint before any
//    of them is used. When one is missing or does not match, the version already on the device stays in charge and
//    the browser tries again another time. So the app never runs on a mix of old and new files.
//  - The app is always opened from that copy, so it starts at once on a slow line or with no internet at all.
//  - A new version waits until the page says it may take over (see js/update.js).
// Every address is relative to this file, so the app works under any sub-path.

// ---- written by tools/stamp.mjs, do not edit by hand ----
const VERSION = 'ea1bcf5d1a8f';
const FILES = {
  'css/base.css': 'ca6eadc67afdf07d673bef42f7c798601266ddea73642b7cbb7d5ffd9eae85cd',
  'css/child.css': '9affd3f57b48bc17880f4fe723bfe9c2cb16e11e14d4dd10a964cbd36f17aeb3',
  'css/more.css': '241f9e6dd8c45c39bd826e4e6c59e0b95b1b8c4c4340e4792a68a316f9e447c8',
  'css/parent.css': '9b1f0ffc197424855d0045aeb462c1243d177052c73ba431156bba9286a9499b',
  'css/pet.css': '65c53bb604f3b27ea8c4c2bdbbd6b346b6a86257aef517884b4482d0d1901a2a',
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
  'js/art.js': 'd6d9aed47f3b6ff1ea10a9a9b566439b6ea49198d3127200d26c802993df48c2',
  'js/audio.js': '9964a08faada8492b45966d1599295a4e42dfa0b13c0823371ac3aeffda61a6a',
  'js/backup.js': 'aec475e120c12c2f2e1e1ba21266474bbda11ebaf15c84b7aca99f15d83fb961',
  'js/defaults.js': '216cdfbb4aad02f9fe7ef850195ea13d22fdd17e3e879e64d8c11d492a2a1eb4',
  'js/fx.js': '5af0243ffb1a827835c2bef8d4520ff737c2afe5c6800811ab0f9311debb2704',
  'js/insight.js': '28fbfc10813b87b85297a52e7441ddcd0a98de7394ccf9c7bcbf31986d38f953',
  'js/install.js': '2015fe31df5ed220f6d47e05a1001fbc7596515040ec87aaa931b0325e56a94a',
  'js/kids.js': '4c530413118a5466432002f076e67f00b0638da884c903165705da9f75eeb9fe',
  'js/levels.js': '374525b6238c121e37b3c8acd25d663adc0e2ed51aad3191b85084e7a81c697f',
  'js/lines.js': '77ebd20e415133572ecdb4702c8e23edfe58c4edba130796d45f55ddc0ac8d9b',
  'js/main.js': 'abf016012854bbdd6eb9522f5a300d572adca6e38ffb33a936f2ded1232ad95d',
  'js/merge.js': '7fa28c07849622821a0599fa7b3d6864994e85624eeb2ade9244d33ca21f8689',
  'js/pet.js': 'a04e9d29cbcd99dd6fa0cadcab84b2f732442dfac68ef063d8d92d11cbbd22e4',
  'js/petart.js': '360819d596a9c23283d8f3ff5fd10f51bb5270367843329762e1db0bf51768b4',
  'js/pin.js': 'bbd326ec8b615e4fb693d390bbf6d6c9bcad5da5028891cba339f48544ea89d1',
  'js/rules.js': '24fd98c2903de1ecb684f34e11a7d7c5acb1f78f922792e201235ad30e80187b',
  'js/shop.js': 'a6a546b6be97c12b38194a78099316ae9d4f1903b57eeb76dcc52413222bacbf',
  'js/store.js': 'eff1349e231ef1d4f564ee20bc16ac79fcebcb99afd19d6924d9e9ea18a0e307',
  'js/sync.js': 'a093d456f7f2d418a81afde4544c0706120097882147f85b6cf1301866847d42',
  'js/time.js': '1efb4cafacd3e8798bcbb1120985030a6c9e61ea5e50de6f0f7a92d71e3224e0',
  'js/ui.js': '39959fb00fe04d10e554a969d3604ce50f2c63e9aa6fab7e6a69be039f0421dc',
  'js/update.js': 'be143679ea2ea408b301bf543ee44f0693a27240ff2815e0f96a3e51c475110b',
  'js/views/coins.js': '3e178a3558bd47135a9286560f5afd968986b076dbba1322737e9a5098494fdb',
  'js/views/goodnight.js': '38549c97c35a779225d656233aacf043718174567ec79efa87fa7aa3987945c9',
  'js/views/monsters.js': '728d913eaa93563466809f0f7f94f7dd18fb5035f43e0b6a8743dd22cfbf2915',
  'js/views/parent-home.js': '672e51cfbd520d5d38599c931030e886242a355721f617e57487bc1e599b7b09',
  'js/views/parent-kids.js': 'fbb5e7b563382387a8649cb7402a01c61c147c3460dd3bc6b58ab3d101ad0f95',
  'js/views/parent-rewards.js': 'f15067527f85734f4c66860c1be384a62e2f7aa079af690be22a65cea17a861c',
  'js/views/parent-settings.js': 'f2a9d1c4087b43ab77bf75cc3ead66c5e8517237281e1143059410e2ebf395af',
  'js/views/parent-sync.js': '0ab87f37637e667af238e5c2b822ca813abf4b5c15d509a3ecae9050aa5a0a91',
  'js/views/parent-tasks.js': '98b1e2ab10f11604f28878ee29f5ff0afe578a50638f75af9f8d83ed652c80bf',
  'js/views/parent-week.js': 'df5a2426f4522a36581c021de6fc83deca8c622fce40b41f103913e6afdda023',
  'js/views/pet.js': 'ecb9414151296edb9812fe41f076ee15a584fcc06b60c51070cb33d2a1fce187',
  'js/views/pinpad.js': 'cca2d3a2d0f1ddb40df030d59c4ae92c2a964559b1ac9156b6d8c6be86f546b4',
  'js/views/setup.js': '8931e4727a9496089b77a6d7e4b925aeb624d8a117395673bad5d16ebd270713',
  'js/views/shop.js': 'ebfb65bc8f57b9926fe6d05921930ae2ee36a1e324b8466d988f64cbf2ef1619',
  'js/views/tasksheet.js': 'e29e23f4fe579c77a8c3616d93037e009cae3da518efed9a58eeed7e258f2bea',
  'js/views/timer.js': '4dcd079e9333988e81bf2ef258d2730f355d19a2534dff4be4d0127fce79f6a9',
  'js/views/today.js': '678244a0defdaa3128544afe81cd963fc495e347d3b17a6eff8706c3461cf87e',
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
