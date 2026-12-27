// Louis Task: whose opening is it? Counts the times he opens the app himself (rules.countOpen keeps the number).
// An opening begins when the app starts, or comes back after two minutes out of sight. It is his once one of his screens
// has been on for 15 seconds, or is left after a few. A grown-up's PIN typed at any time during it makes it theirs: then it
// does not count, and a coin it cost goes back. Loading the page again is still the same opening.

const KEY = 'louis-task:opening';          // for as long as the app stays open
const AWAY_MS = 2 * 60 * 1000;
const WAIT_MS = 15 * 1000;
const GLANCE_MS = 3 * 1000;

/**
 * host: { kid(): whose page this is, now(): ms, his(): is one of his screens showing, busy(): is a timer of his running,
 *         count() -> what rules.countOpen returned, back(counted): it was a grown-up after all }
 */
export function createOpens(host) {
  let mark = null;                         // { kid, at, grown, counted }   counted: { day, ledgerId } once it has been
  let since = 0;                           // when one of his screens came on

  const save = () => {
    try { sessionStorage.setItem(KEY, JSON.stringify(mark)); } catch (err) { /* only for this page, then */ }
  };
  const fresh = () => {
    const now = host.now();
    // Back to a timer he started: that is the same visit, however long he played.
    return { kid: host.kid(), at: now, grown: false, counted: host.busy() ? {} : null };
  };
  const goesOn = (m) => !!m && m.kid === host.kid() && Math.abs(host.now() - m.at) < AWAY_MS;

  function count() {
    const result = host.count();
    if (!result || !result.ok) return;
    mark.counted = { day: result.day, ledgerId: result.ledgerId };
    save();
  }

  return {
    /** The page has loaded. */
    start() {
      let kept = null;
      try { kept = JSON.parse(sessionStorage.getItem(KEY)); } catch (err) { kept = null; }
      mark = goesOn(kept) ? kept : fresh();
      mark.at = host.now();
      save();
    },
    /** Once a second. */
    beat() {
      if (!mark || mark.grown || mark.counted) return;
      if (!host.his()) {
        since = 0;
        return;
      }
      if (!since) since = host.now();
      if (host.now() - since >= WAIT_MS) count();
    },
    hidden() {
      if (!mark) return;
      if (!mark.grown && !mark.counted && since && host.his() && host.now() - since >= GLANCE_MS) count();
      since = 0;
      mark.at = host.now();
      save();
    },
    visible() {
      if (!mark) return;
      if (!goesOn(mark)) mark = fresh();
      mark.at = host.now();
      since = 0;
      save();
    },
    /** The PIN was right: a grown-up opened the app, or has it now. */
    grownup() {
      if (!mark || mark.grown) return;
      const { counted } = mark;
      mark.grown = true;
      mark.counted = null;
      save();
      if (counted && counted.day) host.back(counted);
    },
  };
}
