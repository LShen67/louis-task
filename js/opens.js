// Louis Task: whose opening is it? Counts the times he opens the app himself (rules.countOpen keeps the number).
// An opening begins when the app starts, or comes back after two minutes out of sight. It is his once one of his screens
// has been on for 15 seconds, or is left after a few. A grown-up's PIN typed at any time during it makes it theirs: then it
// does not count, and a coin it cost goes back. Loading the page again is still the same opening, and so is coming back to a
// child after a short turn of another one.

const KEY = 'louis-task:opening';          // for as long as the app stays open
const AWAY_MS = 2 * 60 * 1000;
const WAIT_MS = 15 * 1000;
const GLANCE_MS = 3 * 1000;

/**
 * host: { kid(): whose page this is, now(): ms, his(): is one of his screens showing, busy(): is a timer of his running,
 *         here(): is a grown-up at it now, count() -> what rules.countOpen returned, back(counted, kid): it was a grown-up after all }
 */
export function createOpens(host) {
  let marks = {};                          // the last opening of each child: kid -> mark
  let mark = null;                         // { kid, at, grown, counted }   counted: { day, ledgerId } once it has been
  let since = 0;                           // when one of his screens came on

  const save = () => {
    try { sessionStorage.setItem(KEY, JSON.stringify(marks)); } catch (err) { /* only for this page, then */ }
  };
  const fresh = () => {
    const now = host.now();
    // Back to a timer he started: that is the same visit, however long he played.
    return { kid: host.kid(), at: now, grown: host.here(), counted: host.busy() ? {} : null };
  };
  const recent = (m) => !!m && Math.abs(host.now() - m.at) < AWAY_MS;

  function count() {
    const result = host.count();
    if (!result || !result.ok) return;
    mark.counted = { day: result.day, ledgerId: result.ledgerId };
    save();
  }

  return {
    /** The page has loaded. */
    start() {
      try { marks = JSON.parse(sessionStorage.getItem(KEY)); } catch (err) { marks = null; }
      if (!marks || typeof marks !== 'object') marks = {};
      const others = Object.values(marks).filter((m) => m.kid !== host.kid() && recent(m));
      mark = recent(marks[host.kid()]) ? marks[host.kid()] : fresh();
      if (others.some((m) => m.grown) && !mark.counted) mark.grown = true;       // the PIN was typed on another child's page
      marks[mark.kid] = mark;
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
      if (!recent(mark)) mark = fresh();
      marks[mark.kid] = mark;
      mark.at = host.now();
      since = 0;
      save();
    },
    /** The PIN was right: a grown-up opened the app, or has it now. */
    grownup() {
      if (!mark) return;
      // Also for a child whose turn was a moment ago: it is one and the same opening.
      for (const m of [mark, ...Object.values(marks).filter((x) => x !== mark && recent(x))]) {
        const { counted } = m;
        if (m.grown) continue;
        m.grown = true;
        m.counted = null;
        if (counted && counted.day) host.back(counted, m.kid);
      }
      save();
    },
  };
}
