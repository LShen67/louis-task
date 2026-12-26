// Louis Task: fixed lists, the starting state, and the small state helpers every engine module shares.
// Pure. No clock, no storage, no page. No real names: the child's and the playmate's names are typed at setup.

import { dayKey, toDate, weekdayOf, addDays, laterDay } from './time.js';

export const SCHEMA = 1;
export const STORAGE_KEY = 'louis-task:v1';

/** Every reward for a task is at least this many coins, everywhere, always. */
export const MIN_COINS = 10;
/** The only prices the task form offers. */
export const COIN_CHOICES = [10, 15, 20, 30];
/** The most one task can pay (keeps a damaged or hand-edited backup sensible). */
export const MAX_TASK_COINS = 100;

/** Lifetime coins needed for Tower floors 1 to 11. After that, a gold flag for every further 1,000. */
export const FLOORS = [50, 200, 500, 900, 1400, 2000, 2800, 3800, 5000, 6500, 8000];
export const FLAG_STEP = 1000;
/** Lifetime solo stars that give companion stages 1 to 5. */
export const SOLO_STEPS = [10, 30, 70, 130, 210];
/** Sunny-day totals that give a medal. */
export const SUN_MEDALS = [10, 25, 50, 75, 100, 150, 200];

export const CAPTAIN_BONUS = 10;
export const ALL_DONE_BONUS = 10;
export const SUN_CHEST_BONUS = 30;
export const SUN_CHEST_EVERY = 5;
export const GRADUATION_BONUS = 100;
export const GROWNUP_BONUS_CHOICES = [10, 20, 30];
export const HAT_PRICE = 30;

/** The child's own "Oops, undo" lasts this long. */
export const UNDO_MINUTES = 10;
/** Recorded days kept one by one. Older ones are folded into totals, so the saved data stops growing. */
export const HISTORY_DAYS = 180;
/** A far-look must start within this many minutes of the chime to earn coins. */
export const LOOK_WINDOW_MINUTES = 10;
/** A grown-up can correct, change a star, or add a missed tick this many days back. */
export const PARENT_DAYS = 7;
/** A grown-up can mark a rest day this many days back. */
export const REST_DAYS_BACK = 14;
export const MAX_OPEN_WISHES = 5;
export const MAX_PER_SHELF = 4;

/** Longest text kept for things people type (the screens escape it; the engine only trims and limits it). */
export const LIMITS = {
  taskName: 40, wish: 30, reason: 60, note: 80, monsterName: 12, childName: 20, friendName: 20,
  rewardName: 60, line: 120, job: 40, stepLabel: 24, icon: 16,
};

export const MONSTERS = [
  { id: 'pawnkin', name: 'Pawnkin' },
  { id: 'rookle', name: 'Rookle' },
  { id: 'hoppit', name: 'Hoppit' },
  { id: 'slantle', name: 'Slantle' },
  { id: 'zoomra', name: 'Zoomra' },
  { id: 'kingle', name: 'Kingle' },
  { id: 'blinkle', name: 'Blinkle' },
  { id: 'fuzzbrush', name: 'Fuzzbrush' },
  { id: 'tootle', name: 'Tootle' },
  { id: 'mossle', name: 'Mossle' },
  { id: 'pagewig', name: 'Pagewig' },
  { id: 'snoozle', name: 'Snoozle' },
];

/** The three monsters to choose from at the welcome. */
export const STARTERS = ['pawnkin', 'blinkle', 'mossle'];

/** Hats for sale (30 coins each). The captain's hat is never for sale: see CAPTAIN_HAT. */
export const HATS = [
  { id: 'crown', name: 'Crown', icon: '👑', price: HAT_PRICE },
  { id: 'wizard', name: 'Wizard hat', icon: '🧙', price: HAT_PRICE },
  { id: 'knight', name: 'Knight helmet', icon: '🛡️', price: HAT_PRICE },
  { id: 'pirate', name: 'Pirate hat', icon: '🏴‍☠️', price: HAT_PRICE },
  { id: 'party', name: 'Party hat', icon: '🎉', price: HAT_PRICE },
  { id: 'scarf', name: 'Teal scarf', icon: '🧣', price: HAT_PRICE },
];
/** Worn for the rest of the day after the Captain bonus. */
export const CAPTAIN_HAT = 'captain';

export const THEMES = [
  { id: 'lagoon', name: 'Lagoon' },
  { id: 'mint', name: 'Mint' },
  { id: 'deepsea', name: 'Deep Sea' },
];

export const SKIP_REASONS = [
  { id: 'tired', label: 'Too tired', icon: '😴' },
  { id: 'tricky', label: 'Too tricky', icon: '🤔' },
  { id: 'no-time', label: 'No time', icon: '⏰' },
  { id: 'none-set', label: 'Nothing set today', icon: '📭' },
  { id: 'not-last-night', label: 'Not last night', icon: '🌙' },
];

/** Reason chips for a surprise bonus. '{friend}' is filled with the playmate's name by fillNames(). */
export const BONUS_REASONS = [
  { id: 'started', text: 'Started without being asked' },
  { id: 'kept-going', text: 'Kept going when it was hard' },
  { id: 'helped', text: 'Helped {friend}' },
  { id: 'truth', text: 'Told the truth' },
  { id: 'brushing', text: 'Brushing looked good', weekly: true },
];

export const CORRECTION_REASONS = [
  { id: 'mistake', text: 'Tapped by mistake' },
  { id: 'not-finished', text: 'Not finished yet, have another go' },
  { id: 'twice', text: 'Counted twice' },
];

/** What he can say he is doing when he starts the Focus timer (for the log only). */
export const FOCUS_ACTIVITIES = [
  { id: 'homework', label: 'Homework', icon: '✏️' },
  { id: 'reading', label: 'Reading', icon: '📖' },
  { id: 'screen', label: 'Screen', icon: '💻' },
];

export const SHELVES = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'big', label: 'Big goal' },
];

export const BLOCKS = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'After school', labelNoSchool: 'Daytime' },
  { id: 'evening', label: 'Evening' },
  { id: 'any', label: 'Any time' },
];

/** About 60 pictures for the add-task form and for wishes. */
export const EMOJI = [
  '🪥', '🦷', '🛁', '🧼', '👕', '👟', '🎒', '🛏️', '🌙', '☀️',
  '🔢', '✏️', '📖', '📚', '📝', '🧮', '🔬', '🌍', '🗣️', '💻',
  '🎹', '🎻', '🎺', '🥁', '🎸', '🎤', '🎨', '🧩', '♟️', '🎲',
  '⚽', '🏀', '🏊', '🚲', '🛹', '🤸', '🏃', '🌳', '🐕', '🐈',
  '🧹', '🍽️', '🧺', '🪴', '🗑️', '🛒', '🥕', '🍎', '💧', '🥛',
  '🤝', '💌', '📞', '👀', '🧘', '⏰', '🎁', '🎬', '🏠', '⭐',
];

// ---------------------------------------------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------------------------------------------

/**
 * Text typed by a person: kept as given, but line breaks and control characters become spaces,
 * the ends are trimmed, and it is cut to `max` characters (whole characters, never half an emoji).
 */
export function cleanText(value, max) {
  if (value === null || value === undefined) return '';
  let s = String(value).replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ').trim();
  if (max && max > 0) {
    const chars = Array.from(s);
    if (chars.length > max) s = chars.slice(0, max).join('').trim();
  }
  return s;
}

/** Whole coins, at least 10, a multiple of 5 (rounded up), never more than MAX_TASK_COINS. */
export function fixCoins(value, max = MAX_TASK_COINS) {
  let n = Number(value);
  if (!Number.isFinite(n)) n = MIN_COINS;
  n = Math.ceil(Math.round(n) / 5) * 5;
  if (n < MIN_COINS) n = MIN_COINS;
  if (max && n > max) n = max;
  return n;
}

/** 1200 -> '1,200'. */
export function fmtCoins(n) {
  const v = Math.round(Number(n) || 0);
  const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return v < 0 ? `-${s}` : s;
}

/** '1 coin', '20 coins'. */
export function coinWord(n) {
  return `${fmtCoins(n)} ${Math.abs(n) === 1 ? 'coin' : 'coins'}`;
}

/** Fills '{friend}' and '{child}' in a line with the names typed at setup. */
export function fillNames(text, settings) {
  const s = settings || {};
  const friend = cleanText(s.friendName, LIMITS.friendName);
  const child = cleanText(s.childName, LIMITS.childName);
  return String(text || '')
    .replace(/\{friend\}/g, friend || 'a friend')
    .replace(/\{child\}/g, child || 'you');
}

/** The name to show for a task. Task 9 is stored as 'Play with {friend}': "Play together" when no name is set. */
export function taskName(task, settings) {
  if (!task) return '';
  const name = String(task.name || '');
  if (!name.includes('{friend}')) return name;
  const friend = cleanText(settings && settings.friendName, LIMITS.friendName);
  if (!friend) return name.trim() === 'Play with {friend}' ? 'Play together' : name.replace(/\{friend\}/g, 'a friend');
  return name.replace(/\{friend\}/g, friend);
}

// ---------------------------------------------------------------------------------------------------------------
// The task library: 16 tasks. The ten named cards are on at first run; six extras are off.
// ---------------------------------------------------------------------------------------------------------------

const WEEKDAYS_SCHOOL = [1, 2, 3, 4, 5];
const SUN_TO_THU = [0, 1, 2, 3, 4];

function task(id, name, icon, kind, block, coins, more) {
  return {
    id, name, icon, kind, block, coins,
    coinsNext: null,
    coinsNextFrom: null,
    coinsPrev: null,       // what it paid up to coinsPrevUntil, kept for a week after a change
    coinsPrevUntil: null,
    repeat: { type: 'daily' },
    schoolOnly: false,
    schoolNext: false, // true: only on the evening before a school day ("Pack my bag")
    mode: 'trust',
    allowNoneSet: false,
    nextDayOnly: false,
    timer: { type: 'none' },
    steps: 0,
    stepLabels: [],
    jobs: [],
    doneMeans: '',
    why: '',
    ask: '', // the question in the "Last night" strip
    past: '', // "you ... " words for the grown-up's sentence, for example 'played the violin'
    note: '',
    active: false,
    activeFrom: null,
    stage: 'earning',
    graduatedOn: null,
    order: 0,
    custom: false,
    createdOn: null,
    ...more,
  };
}

/** A fresh copy of the 16 library tasks, in card order. */
export function taskLibrary() {
  const list = [
    task('brush-am', 'Brush teeth (morning)', '🪥', 'must', 'morning', 10, {
      timer: { type: 'brush', seconds: 120 },
      doneMeans: "The 2-minute timer finished. Spit, don't rinse.",
      why: 'Clean teeth stay strong and feel smooth.',
      past: 'brushed your teeth this morning',
      active: true,
    }),
    task('maths', 'Maths homework', '🔢', 'must', 'afternoon', 20, {
      repeat: { type: 'weekdays', days: [...WEEKDAYS_SCHOOL] },
      schoolOnly: true, mode: 'check', allowNoneSet: true,
      doneMeans: 'Every question set is finished and it is back in your bag.',
      why: "A little maths today makes tomorrow's lesson easier.",
      past: 'did your maths homework',
      active: true,
    }),
    task('english', 'English homework', '✏️', 'must', 'afternoon', 20, {
      repeat: { type: 'weekdays', days: [...WEEKDAYS_SCHOOL] },
      schoolOnly: true, mode: 'check', allowNoneSet: true,
      doneMeans: 'Everything set is finished and back in your bag.',
      why: 'Reading and writing help you say exactly what you mean.',
      past: 'did your English homework',
      active: true,
    }),
    task('piano', 'Play piano', '🎹', 'must', 'afternoon', 15, {
      timer: { type: 'music', fullMinutes: 10, miniMinutes: 5, miniCoins: 10 },
      doneMeans: '10 minutes of playing (5 on a busy day).',
      why: 'A little playing most days is how fingers remember.',
      past: 'played the piano',
      active: true,
    }),
    task('violin', 'Play violin', '🎻', 'must', 'afternoon', 15, {
      timer: { type: 'music', fullMinutes: 10, miniMinutes: 5, miniCoins: 10 },
      doneMeans: '10 minutes of playing (5 on a busy day).',
      why: 'Short and often beats long and rare.',
      past: 'played the violin',
      active: true,
    }),
    task('puzzles', 'Chess paper puzzles', '🧩', 'must', 'afternoon', 15, {
      repeat: { type: 'weekdays', days: [3, 6, 0] },
      steps: 3,
      doneMeans: '3 puzzles solved and the answers checked.',
      why: 'Puzzles teach you to spot tricks before they happen in a game.',
      past: 'worked through your chess puzzles',
      active: true,
    }),
    task('focus', 'Look far away', '👀', 'focus', 'any', 10, {
      timer: { type: 'focus' },
      doneMeans: '20 minutes of work, then 20 seconds looking far away.',
      why: 'Your eyes need a rest from close-up work.',
      past: 'rested your eyes',
      active: true,
    }),
    task('chess', 'Play a game of chess', '♟️', 'fun', 'any', 10, {
      doneMeans: 'One whole game, win, lose or draw.',
      why: 'You chose a game. Every game teaches you something.',
      past: 'played a game of chess',
      active: true,
    }),
    task('play', 'Play with {friend}', '🤝', 'fun', 'any', 10, {
      doneMeans: 'About 20 minutes of a game you both chose.',
      why: 'Playing together is one of the best bits of the day.',
      past: 'played with {friend}',
      active: true,
    }),
    task('brush-pm', 'Brush teeth (bedtime)', '🦷', 'must', 'evening', 10, {
      timer: { type: 'brush', seconds: 120 },
      doneMeans: "2 minutes, last thing before bed. Spit, don't rinse.",
      why: 'Night-time brushing looks after your teeth while you sleep.',
      ask: 'Brushed teeth at bedtime?',
      past: 'brushed your teeth at bedtime',
      active: true,
    }),
    task('ready', 'Get ready by myself', '👕', 'must', 'morning', 10, {
      repeat: { type: 'weekdays', days: [...WEEKDAYS_SCHOOL] },
      schoolOnly: true,
      steps: 3, stepLabels: ['Dressed', 'Shoes on', 'Bag by the door'],
      doneMeans: 'Dressed, shoes on, bag by the door.',
      why: 'When you get yourself ready, the morning is yours.',
      past: 'got yourself ready',
    }),
    task('outside', 'Outside time', '🌳', 'must', 'afternoon', 15, {
      doneMeans: '30 minutes outdoors.',
      why: 'Daylight and far-away views are good for growing eyes.',
      past: 'spent time outside',
    }),
    task('help', 'Help at home', '🧹', 'must', 'evening', 10, {
      jobs: ['Lay the table', 'Water the plants', 'Tidy the shoes', 'Sort the washing'],
      doneMeans: 'One job you picked, finished.',
      why: 'A home works because everyone does a bit.',
      ask: 'Helped at home last night?',
      past: 'helped at home',
    }),
    task('bag', 'Pack my bag', '🎒', 'must', 'evening', 10, {
      repeat: { type: 'weekdays', days: [...SUN_TO_THU] },
      schoolNext: true,
      doneMeans: 'Books, homework, kit and water bottle in the bag.',
      why: 'Packing tonight makes tomorrow morning easy.',
      ask: 'Packed your bag last night?',
      past: 'packed your bag',
    }),
    task('read', 'Read something I chose', '📖', 'fun', 'evening', 10, {
      doneMeans: 'Any reading you picked: chess books, comics, magazines.',
      why: 'Things you pick yourself are the best things to read.',
      ask: 'Read something you chose last night?',
      past: 'read something you chose',
    }),
    task('bed', 'In bed on time', '🌙', 'must', 'evening', 10, {
      repeat: { type: 'weekdays', days: [...SUN_TO_THU] },
      nextDayOnly: true,
      doneMeans: 'In bed when the grown-ups said.',
      why: "Sleep is when you grow and today's learning sticks.",
      ask: 'In bed on time last night?',
      past: 'were in bed on time',
    }),
  ];
  list.forEach((t, i) => { t.order = i + 1; });
  return list;
}

/** The ten cards that are on at first run, and the smaller "Gentle start" set. */
export const NAMED_TASKS = ['brush-am', 'maths', 'english', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'brush-pm'];
export const GENTLE_TASKS = ['brush-am', 'maths', 'english', 'brush-pm', 'chess', 'play'];
/** After a Gentle start, add one a week in this order. */
export const GENTLE_NEXT = ['piano', 'violin', 'focus', 'puzzles'];
/** Suggested order for the six extras, one a week. */
export const EXTRAS_ORDER = ['outside', 'read', 'ready', 'help', 'bag', 'bed'];

/** A blank task with every field, for the add-task form. */
export function blankTask() {
  return task('', '', '⭐', 'must', 'afternoon', 10, { active: true, custom: true });
}

// ---------------------------------------------------------------------------------------------------------------
// The starter shop
// ---------------------------------------------------------------------------------------------------------------

const REWARD_BASE = [
  ['r-music', 'Choose the music in the car', '🎵', 'today', 30],
  ['r-story', "Choose tonight's story", '📚', 'today', 40],
  ['r-game', 'Board or card game with a grown-up', '🎲', 'today', 50],
  ['r-show', '20 minutes of a show or game you pick (daytime)', '📺', 'today', 70],
  ['r-film', 'Choose the family film', '🎬', 'week', 150],
  ['r-chess-night', 'Chess night where you set the rules', '♟️', 'week', 150],
  ['r-make', 'Build or make something together', '🛠️', 'week', 200],
  ['r-friend', 'Friend over to play', '🏠', 'week', 250],
  ['r-book', 'New chess or puzzle book', '📘', 'big', 800],
  ['r-outing', 'Outing you choose (swimming, bowling, climbing)', '🎟️', 'big', 1200],
  ['r-set', 'New chess set or building set', '🎁', 'big', 1600],
];

/**
 * The default shelves, priced for a typical day of `typicalDay` coins (100 when left out).
 * Real rewards scale with the typical day and are rounded to the nearest 10; hats stay at 30.
 */
export function defaultRewards(typicalDay) {
  const t = Number.isFinite(Number(typicalDay)) && Number(typicalDay) > 0 ? Number(typicalDay) : 100;
  const real = REWARD_BASE.map(([id, name, icon, shelf, price]) => ({
    id, name, icon, shelf,
    price: Math.max(MIN_COINS, Math.round((price * t) / 100 / 10) * 10),
    active: true, hatId: null, custom: false,
  }));
  const hats = HATS.map((h) => ({
    id: `hat-${h.id}`, name: h.name, icon: h.icon, shelf: 'hat', price: h.price, active: true, hatId: h.id, custom: false,
  }));
  return [...real, ...hats];
}

// ---------------------------------------------------------------------------------------------------------------
// The state document
// ---------------------------------------------------------------------------------------------------------------

export function defaultSettings() {
  return {
    childName: '', friendName: '', wake: '07:00', lightsOut: '20:00', schoolDays: [1, 2, 3, 4, 5], schoolHoliday: false,
    sunnyThreshold: 3, autoApprove: true, goodnight: true,
    focus: { minutes: 20, lookSeconds: 20, paidPerDay: 3 }, sound: true, theme: 'lagoon', reduceMotion: false,
  };
}

/** A brand-new state document: setup not done, the ten named cards on, the default shop, no coins. */
export function createState(now) {
  const d = toDate(now);
  const day = dayKey(d);
  const tasks = taskLibrary();
  for (const t of tasks) {
    t.createdOn = day;
    t.activeFrom = t.active ? day : null;
  }
  return {
    schema: SCHEMA,
    meta: {
      createdAt: d.toISOString(), seq: 0, setupDone: false, welcomeDone: false, setupOn: null,
      lastSeenDay: day, clockOdd: false, deliveredSeq: 0, awayEvents: [], lastExportAt: null, rev: 0,
    },
    settings: defaultSettings(),
    pin: null,
    tasks,
    days: {},
    ledger: [],
    archive: null, // totals of the days that have been folded away (see foldHistory in levels.js)
    shop: { rewards: defaultRewards(100), tickets: [], wishes: [], goalRewardId: null },
    monsters: { companionId: null, owned: [], eggs: 0, floorReached: 0, flagsReached: 0, stage: 0, hats: [], wearing: null },
    records: { bestRun: 0, medals: [] },
    timer: null,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Small helpers on the state, shared by rules, shop, levels and insight
// ---------------------------------------------------------------------------------------------------------------

/** The app day: the later of the device date and the last day the app saw. It never goes backwards on its own. */
export function appDay(state, now) {
  return laterDay(dayKey(now), state && state.meta ? state.meta.lastSeenDay : null);
}

/** The next id: nextId(state, 'L', 6) -> 'L000042'. One counter (meta.seq) serves every kind of id. */
export function nextId(state, prefix, width) {
  state.meta.seq = (Number(state.meta.seq) || 0) + 1;
  return prefix + String(state.meta.seq).padStart(width, '0');
}

/** The number inside an id: seqOf('L000042') -> 42. */
export function seqOf(id) {
  const n = parseInt(String(id || '').replace(/^\D+/, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

export function findTask(state, taskId) {
  if (!taskId || !state || !Array.isArray(state.tasks)) return null;
  return state.tasks.find((t) => t.id === taskId) || null;
}

/** Tasks in card order. */
export function tasksInOrder(state) {
  return [...state.tasks].sort((a, b) => (a.order - b.order) || (a.id < b.id ? -1 : 1));
}

/** A school day: one of the chosen weekdays, and the school holiday switch is off. */
export function isSchoolDay(settings, day) {
  if (!settings || settings.schoolHoliday) return false;
  return Array.isArray(settings.schoolDays) && settings.schoolDays.includes(weekdayOf(day));
}

/** Does the repeat rule match this day? */
export function repeatMatches(task, day) {
  const r = task.repeat || { type: 'daily' };
  if (r.type === 'weekdays') return Array.isArray(r.days) && r.days.includes(weekdayOf(day));
  if (r.type === 'once') return r.date === day;
  return true;
}

/**
 * Is the task scheduled on this day? It is when it is active, in stage 'earning', created (and switched on) on or
 * before that day, its repeat rule matches, and it is not a school-only task on a non-school day or in the holiday.
 */
export function isScheduled(state, task, day) {
  if (!task || !task.active || task.stage !== 'earning') return false;
  if (task.createdOn && day < task.createdOn) return false;
  if (task.activeFrom && day < task.activeFrom) return false;
  if (!repeatMatches(task, day)) return false;
  if (task.schoolOnly && !isSchoolDay(state.settings, day)) return false;
  if (task.schoolNext && !isSchoolDay(state.settings, addDays(day, 1))) return false;
  return true;
}

/**
 * The coins a task pays on a day: coinsNext from coinsNextFrom onwards, coinsPrev up to coinsPrevUntil, otherwise
 * coins. Never under 10.
 */
export function coinsOn(task, day) {
  if (task.coinsPrevUntil && day <= task.coinsPrevUntil) return fixCoins(task.coinsPrev);
  const next = task.coinsNext !== null && task.coinsNext !== undefined && task.coinsNextFrom && day >= task.coinsNextFrom;
  return fixCoins(next ? task.coinsNext : task.coins);
}

/**
 * The price a task form should show: the price going forward (coinsNext when a change is waiting, otherwise coins).
 * saveTask() reads `coins` in a patch as this price.
 */
export function coinsForward(task) {
  return fixCoins(task.coinsNext !== null && task.coinsNext !== undefined ? task.coinsNext : task.coins);
}

/** What a mini music session pays: never under 10 and never more than the full session. */
export function miniCoinsOn(task, day) {
  const full = coinsOn(task, day);
  const mini = fixCoins(task.timer && task.timer.miniCoins);
  return Math.min(full, mini);
}

/** The record for a day; made when `create` is true. */
export function getDay(state, day, create) {
  let d = state.days[day];
  if (!d && create) {
    d = { ticks: {}, skips: {}, steps: {}, sunny: false, restDay: false };
    state.days[day] = d;
  }
  return d || null;
}

/** The ticks for a task on a day (an empty list when there are none). */
export function ticksOf(state, day, taskId) {
  const d = state.days[day];
  return (d && d.ticks && d.ticks[taskId]) || [];
}

/** Appends one ledger entry with every field present, and returns it. The ledger is append-only. */
export function addEntry(state, entry) {
  const full = {
    id: nextId(state, 'L', 6),
    at: entry.at,
    day: entry.day,
    type: entry.type,
    amount: Math.round(Number(entry.amount) || 0),
    taskId: entry.taskId || null,
    tickId: entry.tickId || null,
    sub: entry.sub || null,
    key: entry.key || null,
    cause: entry.cause || null,
    reason: entry.reason || null,
    ref: entry.ref || null,
    ticketId: entry.ticketId || null,
    by: entry.by || 'app',
    hidden: !!entry.hidden,
    away: !!entry.away, // true: it arrived while he was away, so it is shown in his next delivery
    name: entry.name || null, // the task or reward name at the time, so history never changes
  };
  if (entry.reasonId) full.reasonId = entry.reasonId;
  if (entry.hatId) full.hatId = entry.hatId;
  if (entry.rewardId) full.rewardId = entry.rewardId;
  if (entry.variant) full.variant = entry.variant;
  state.ledger.push(full);
  return full;
}

/** { ok: false, error, message } */
export function fail(error, message, extra) {
  return { ok: false, error, message: message || 'That did not work.', ...(extra || {}) };
}

/** { ok: true, events } */
export function done(events, extra) {
  return { ok: true, events: events || [], ...(extra || {}) };
}
