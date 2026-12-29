// Louis Task: installing to the home screen.
// Chrome on Android and Chromebook offers an install prompt, which is caught here
// so the app can show its own "Install app" button. iPad and iPhone have no prompt:
// the steps are Share, then Add to Home Screen, in Safari.

let deferred = null;
let installed = false;
const listeners = new Set();

function tell() {
  // A copy: a listener that redraws its view takes itself off and puts a new one on while we go through them.
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();          // keep it for our own button
    deferred = ev;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    tell();
  });
}

/** True when the browser has offered an install prompt that promptInstall() can show. */
export function canInstall() {
  return !!deferred;
}

/** True once the app was installed during this visit. */
export function wasInstalled() {
  return installed;
}

/**
 * Show the browser's install prompt. Call it from a tap.
 * Resolves 'accepted', 'dismissed' or 'unavailable'.
 */
export async function promptInstall() {
  const ev = deferred;
  if (!ev) return 'unavailable';
  deferred = null;
  try {
    ev.prompt();
    const choice = await ev.userChoice;
    tell();
    return choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch (err) {
    tell();
    return 'unavailable';
  }
}

/** True when the app runs from the home screen in its own window. */
export function isStandalone() {
  try {
    if (window.navigator.standalone === true) return true;       // Safari on iPad and iPhone
    if (window.matchMedia) {
      return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
        .some((mode) => window.matchMedia('(display-mode: ' + mode + ')').matches);
    }
  } catch (err) { /* treat as a browser tab */ }
  return false;
}

/** True on iPad and iPhone (an iPad may say it is a Mac, so touch points are checked too). */
export function isIos() {
  try {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  } catch (err) {
    return false;
  }
}

/**
 * True on an iPad only. It often says it is a Mac, but no Mac has a touch screen, and an iPhone that asks for the
 * desktop page is told apart by its size.
 */
export function isIpad() {
  try {
    if (/iPad/.test(navigator.userAgent || '')) return true;
    return !/iPhone|iPod/.test(navigator.userAgent || '') && isIos() && Math.min(window.screen.width, window.screen.height) >= 600;
  } catch (err) {
    return false;
  }
}

/**
 * True in a browser tab on an iPad or iPhone. The Home Screen app there keeps its own data and starts empty, so
 * setting up should wait until the app has been added and opened from its icon.
 */
export function shouldAddFirst() {
  return isIos() && !isStandalone();
}

/** 'ios' | 'android' | 'chromebook' | 'other' */
export function platform() {
  try {
    if (isIos()) return 'ios';
    const ua = navigator.userAgent || '';
    if (/CrOS/.test(ua)) return 'chromebook';
    if (/Android/.test(ua)) return 'android';
  } catch (err) { /* fall through */ }
  return 'other';
}

/** Be told when canInstall() or wasInstalled() changes. Returns a function that stops it. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const STEPS = {
  ios: {
    title: 'iPad or iPhone',
    browser: 'Safari',
    steps: [
      { icon: '🧭', text: 'Open this page in Safari.' },
      { icon: '⬆️', text: 'Tap the Share button (a square with an arrow pointing up).' },
      { icon: '➕', text: 'Tap "Add to Home Screen". If it is not there, tap "View More" first.' },
      { icon: '✅', text: 'If you see "Open as Web App", turn it on. Then tap "Add".' },
    ],
  },
  android: {
    title: 'Android phone or tablet',
    browser: 'Chrome',
    steps: [
      { icon: '🌐', text: 'Open this page in Chrome.' },
      { icon: '⋮', text: 'Tap "Install app" here, or open the Chrome menu (three dots).' },
      { icon: '📲', text: 'Tap "Install app", "Add to Home screen" or "Install and create shortcut", then "Install".' },
    ],
  },
  chromebook: {
    title: 'Chromebook',
    browser: 'Chrome',
    steps: [
      { icon: '🌐', text: 'Open this page in Chrome.' },
      { icon: '💻', text: 'Tap "Install app" here, or the install icon at the end of the address bar.' },
      { icon: '📌', text: 'Tap "Install". The app then opens from the shelf like any other.' },
    ],
  },
  other: {
    title: 'Other devices',
    browser: 'Chrome or Edge',
    steps: [
      { icon: '🌐', text: 'Open this page in Chrome or Edge.' },
      { icon: '💻', text: 'Use "Install app" in the browser menu or address bar.' },
    ],
  },
};

/**
 * Plain install steps: { title, browser, steps: [{ icon, text }] }.
 * installSteps() answers for this device; installSteps('ios' | 'android' | 'chromebook' | 'other') for a named one.
 */
export function installSteps(which) {
  const key = STEPS[which] ? which : platform();
  const s = STEPS[key];
  return { platform: key, title: s.title, browser: s.browser, steps: s.steps.map((x) => ({ icon: x.icon, text: x.text })) };
}

/** Every set of steps, for an install help page: [{ platform, title, browser, steps }]. */
export function allInstallSteps() {
  return ['android', 'chromebook', 'ios'].map((key) => installSteps(key));
}
