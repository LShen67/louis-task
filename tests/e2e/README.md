# End-to-end checks

These scripts drive the real app in Chromium with [Playwright](https://playwright.dev/), the way a family would
use it: from an empty browser, tap by tap, with the clock moved on for timers, evenings and the days after.
They use made-up names ("Sam" and "Alex") and never touch real data.

## Running them

They need Node 20 or newer, Playwright with its Chromium, and the app served from the repository root:

```sh
python3 -m http.server 9331 --bind 127.0.0.1 &
node tests/e2e/first-run.cjs
```

Each script takes the app's address as its first argument (default `http://127.0.0.1:9331/`), prints one
`PASS` or `FAIL` line for every check, and exits with a non-zero code if anything failed. Each takes well under
a minute. To run them all:

```sh
for t in first-run school-day timers shop grown-ups next-days offline updates taps long-use details pet sync backup family opens; do
  node tests/e2e/$t.cjs http://127.0.0.1:9331/ || echo "$t failed"
done
```

Set `LT_SHOTS` to a folder to keep screenshots of the screens as the scripts pass them:

```sh
LT_SHOTS=/tmp/shots node tests/e2e/school-day.cjs
```

## What each one covers

| Script | What it walks through |
|---|---|
| `first-run.cjs` | Setup's four steps with their refusals, the PIN kept only as a hash, the hand-over, the child's welcome; first opened during Goodnight; a name typed with markup |
| `school-day.cjs` | A whole school day on Today: the brush timer, homework on its way, the third star, a mini session, the Fun shelf, a focus session, "Not today", "Oops, undo", All done and the hammock |
| `timers.cjs` | Brush, music and focus timers to the end and stopped early, across a reload, the 10-minute rule and the daily cap, "I have already done it", and what Goodnight does to a running timer |
| `shop.cjs` | The goal bar, the swap sheet, "See all", a ticket and its refund, wishes, a new goal, hatching an egg, changing the pet, shop hours and "A grown-up is here" |
| `grown-ups.cjs` | The PIN pad and recovery word, approve and "not yet", tickets, wishes, bonus coins, day repair and corrections, tasks (the 10-coin floor), rewards, settings, the locks and the delivery he sees afterwards |
| `next-days.cjs` | Goodnight, opening the app for 5 minutes with everything in it, the Last night strip, the morning delivery, automatic approval, the Sun chest on the 5th sunny day, floors and eggs, a missed day, a long gap, the clock put back |
| `offline.cjs` | The service worker's file list against the repository, the manifest and icon sizes, `index.html`, then every screen with the network cut |
| `updates.cjs` | A new version reaching an open page and a closed app, a download cut short or spoiled, a host that hangs or fails (it runs its own host) |
| `taps.cjs` | Double taps on the Last night strip, the morning delivery, the answer buttons, eggs and timers, at several sizes by mouse and touch; the big moment staying until it is tapped |
| `long-use.cjs` | "Not yet" in the afternoon and after bedtime, eleven months of history folding away, setting up on an iPad |
| `details.cjs` | Narrow phones, the keyboard, two timers, unsaved drafts in Settings, the task form, the printed chart on one page, the lock after printing, "Start fresh" |
| `pet.cjs` | The pet: hungry, fed, a first trick, colours, hats, rooms and toys; clothes and trips from the Shop; happiness from Size 2 on; a device in use when eggs became slower; screen time's daily limit; the hunger switch; a device in use before there was a pet |
| `sync.cjs` | Two and three devices with a pretend GitHub: setting up, joining from setup, playing on both, no internet, choosing between two lots of progress, a key that has run out, stopping |
| `family.cjs` | Several children: adding one, "Who is here?", keeping them apart, one PIN, taking one off; two devices that began with different children, or with the same two, sharing them all (its three parts can be run alone: add `oneDevice`, `twoHomes` or `sameTwice` after the address) |
| `goals.cjs` | His goals for the year: the card on Today, his page (paths, what he did, his plan for a hard day, a goal of his own), a grown-up ticking and changing steps, the chess goal that counts puzzles and games (from Lichess, and by hand), swimming twice a week (the card he ticks, this week and this year), the week of the chess numbers, "I did my next step", a grown-up's words for a step, the goal marks on Today, the look back at a month, Week day by day, his number for practising each week, the goal talk on Home, the news he gets, an app that is updated, and two devices |
| `pot.cjs` | His savings pot: coins in and out, what grows on Monday, the way there from the Shop, what a grown-up sees; the weekly reminder on Today; a device in use when the pot, outside time and reading came in; outside time shows up after three others |
| `update.cjs` | A new version published while a sheet is open: it waits, his tap counts, and it takes over at the next opening. Serves a copy of the app itself |
| `bedtime.cjs` | The bedtime card says 8:30 whatever lights-out is, on an iPad and a phone that sync and update one after the other |
| `opens.cjs` | How often he opens the app: his openings and a grown-up's, ten free, then a coin, and where the number shows; on a phone or a laptop nothing is counted |
| `chess-report.cjs` | A game on Lichess (a pretend one) that ticks its card; a name that nobody has; the week in words with its bars |
| `guards.cjs` | The PIN when a second child's setup was left half way, double taps in the grown-ups' area, the task sheet on a phone held sideways |
| `backup.cjs` | Export (no PIN in the file), wrong files, import with repairs reported, undo, "Start fresh", and import into an empty browser |

Every script also checks that nothing is wider than the screen at phone size (390 x 844) and tablet size
(1024 x 768), that the balance equals the sum of the ledger, that no task pays under 10 coins, and that the page
logs no errors and asks for nothing outside its own address.

## How they are written

`lib.cjs` holds the shared helpers: opening a page with outside requests blocked, building a finished-setup
state with the real engine (`seed`), playing days through the engine (`kit`), moving the clock (`forward`,
`jumpTo`), and the checks. The scripts block the service worker except `offline.cjs`, which is there to test it.
The rules themselves are tested without a browser in `tests/*.test.mjs` (`node --test tests/`).
