// Louis Task: whose opening is it? Counts the times he opens the app himself (rules.countOpen keeps the number).
// An opening begins when the app starts, or comes back after two minutes out of sight. It is his once one of his screens
// has been on for 15 seconds, or is left after a few. A grown-up's PIN typed at any time during it makes it theirs: then it
// does not count, and a coin it cost goes back. Loading the page again is still the same opening, and so is coming back to a
// child after a short turn of another one. When he does something in it (ticks, a timer, food for his pet) it is a useful one,
// which is counted apart and never costs anything. Only his own device, the iPad, counts: on a phone or a laptop nothing happens.

const KEY = 'louis-task:opening';          // for as long as the app stays open
const AWAY_MS = 2 * 60 * 1000;
const WAIT_MS = 15 * 1000;
const GLANCE_MS = 3 * 1000;

/**
 * host: { counts: is this the device that counts, kid(): whose page this is, now(): ms, his(): is one of his screens showing, busy(): is a timer of his running,
 *         here(): is a grown-up at it now, count(useful) -> what rules.countOpen returned, back(counted, kid): that count was wrong }
 */
export function createOpens(host) {
  const nothing = () => {};
  if (!host.counts) return { start: nothing, beat: nothing, hidden: nothing, visible: nothing, did: nothing, grownup: nothing };
  let marks = {};                          // the last opening of each child: kid -> mark
  let mark = null;                         // { kid, at, grown, counted, did }   counted: { day, ledgerId, useful } once it has been
  let since = 0;                           // when one of his screens came on

  const save = () => {
    try { sessionStorage.setItem(KEY, JSON.stringify(marks)); } catch (err) { /* only for this page, then */ }
  };
  const fresh = () => {
    const now = host.now();
    // Back to a timer he started: that is the same visit, however long he played.
    return { kid: host.kid(), at: now, grown: host.here(), counted: host.busy() ? {} : null, did: 0 };
  };
  const recent = (m) => !!m && Math.abs(host.now() - m.at) < AWAY_MS;

  function count(useful) {
    const result = host.count(!!useful);
    if (!result || !result.ok) return;
    mark.counted = { day: result.day, ledgerId: result.ledgerId, useful: !!useful };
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
    /** He did something (n: 1), or took it back (-1). */
    did(n) {
      if (!mark || mark.grown) return;
      mark.did = Math.max(0, (mark.did || 0) + n);           // what he takes back may be from an earlier opening
      const { counted } = mark;
      const useful = mark.did > 0;
      if (counted && (!counted.day || !!counted.useful === useful)) save();
      else {
        mark.counted = null;
        if (counted) host.back(counted, mark.kid);
        if (useful) count(true);                          // otherwise it is only a look again, and counted as one in a moment
        else save();
      }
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
