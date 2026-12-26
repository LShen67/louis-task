// Louis Task: offline use and new versions.
// The service worker (sw.js) keeps a complete copy of the app on the device. A newer version is fetched in the
// background and waits. It takes over when nobody is in the middle of anything: as the app opens, or while it is out
// of sight. The page then loads again. Everything is saved at every tap, so nothing is lost.

const OPENING_MS = 4000;                  // "as the app opens"
const CHECK_EVERY_MS = 60 * 60000;
const RELOAD_GAP_MS = 60000;              // never load again and again, whatever goes wrong
const RELOAD_KEY = 'louis-task:reloaded';

/**
 * Starts it all. `isQuiet()` says whether the page may be loaded again right now without spoiling anything
 * (no timer running, no sheet open, no grown-up at work).
 */
export function initUpdates(isQuiet) {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  if (new URLSearchParams(location.search).has('nosw')) return;
  const workers = navigator.serviceWorker;
  let registration = null;
  let shownAt = Date.now();
  let checkedAt = Date.now();
  let controlled = !!workers.controller;
  let stale = false;                      // a newer version is in charge, but this page still runs the old one

  const goodMoment = () => (document.visibilityState === 'hidden' || Date.now() - shownAt < OPENING_MS) && isQuiet();

  function reload() {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
      if (Math.abs(Date.now() - last) < RELOAD_GAP_MS) return;
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch (err) {
      return;                             // without a mark there is no telling how often: wait for the next opening
    }
    location.reload();
  }

  function moveOn() {
    if (!goodMoment()) return;
    if (stale) reload();
    else if (registration && registration.waiting && controlled) registration.waiting.postMessage('take-over');
  }

  workers.addEventListener('controllerchange', () => {
    if (!controlled) {                    // the first visit: the page and the worker are the same version
      controlled = true;
      return;
    }
    stale = true;
    moveOn();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      shownAt = Date.now();
      if (registration && Date.now() - checkedAt >= CHECK_EVERY_MS) {
        checkedAt = Date.now();
        registration.update().catch(() => { /* offline: another time */ });
      }
    }
    setTimeout(moveOn, 0);                // after the app's own listeners, which lock the grown-up area
  });

  workers.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    registration = reg;
    const watch = (worker) => {
      if (worker) worker.addEventListener('statechange', () => { if (worker.state === 'installed') moveOn(); });
    };
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    moveOn();
  }).catch((err) => {
    console.warn('[app] the app could not be kept for offline use', err);
  });
}
