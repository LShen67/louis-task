// Louis Task: fixed lists, the starting state, and the small state helpers every engine module shares.
// Pure. No clock, no storage, no page. No real names: the child's and the playmate's names are typed at setup.

import { dayKey, toDate, weekdayOf, addDays, diffDays, laterDay } from './time.js';

export const SCHEMA = 1;
export const STORAGE_KEY = 'louis-task:v1';

/** Every reward for a task is at least this many coins, everywhere, always. */
export const MIN_COINS = 10;
/** The only prices the task form offers. */
export const COIN_CHOICES = [10, 15, 20, 30];
/** The most one task can pay (keeps a damaged or hand-edited backup sensible). */
export const MAX_TASK_COINS = 100;

/** Lifetime coins that bring an egg each (kept as floors 1 to 11, with a flag for every further 1,000). */
// Coins earned that bring an egg. The first comes on day one; each one after that takes 500 coins more than the one before,
// so a new monster is an event: about every two weeks at first, about one a month later, and the twelfth after more than half a year.
export const FLOORS = [50, 500, 1500, 3000, 5000, 7500, 10500, 14000, 18000, 22500, 27500];
/** Where the eggs were before, when all twelve monsters came in about two months. */
export const FLOORS_BEFORE = [50, 200, 500, 900, 1400, 2000, 2800, 3800, 5000, 6500, 8000];
export const FLAG_STEP = 1000;
/** What makes his pet grow, stage 1 to 5: stars he earned by himself and bites he fed it, counted together. */
export const SOLO_STEPS = [10, 30, 70, 130, 210];
/** Sunny-day totals that are kept as medals (they are no longer shown). */
export const SUN_MEDALS = [10, 25, 50, 75, 100, 150, 200];

/** He can open the app just to look this many times a day for nothing; after that it costs OPEN_PRICE, while he has coins. */
export const FREE_OPENS = 10;
export const OPEN_PRICE = 1;
export const OPEN_DAYS = 400;         // how many days the numbers are kept: longer than the days in Week
/** His savings pot: for every `each` coins that stay in for a whole week `grow` more, and never more than `most` a week. */
export const POT = { each: 50, grow: 5, most: 50 };
export const ALL_DONE_BONUS = 10;
export const SUN_CHEST_BONUS = 30;
export const SUN_CHEST_EVERY = 5;
export const GRADUATION_BONUS = 100;
export const GROWNUP_BONUS_CHOICES = [10, 20, 30];
/** The most a grown-up can add to his wallet at once: enough for anything, and a slip of the finger is caught. */
export const MAX_GIFT = 10000;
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
/** The most rewards that can be on a shelf at once. The Big goal shelf holds more: near ones and far-off dreams. */
export const shelfRoom = (shelf) => (shelf === 'big' ? 10 : MAX_PER_SHELF);

/** Longest text kept for things people type (the screens escape it; the engine only trims and limits it). */
export const LIMITS = {
  taskName: 40, wish: 30, reason: 60, note: 80, monsterName: 12, childName: 20, friendName: 20,
  rewardName: 60, line: 120, job: 40, stepLabel: 24, icon: 16, goalName: 40, goalStep: 60, goalNote: 80, plan: 80,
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

/** Hats for sale (30 coins each). */
export const HATS = [
  { id: 'crown', name: 'Crown', icon: '👑', price: HAT_PRICE },
  { id: 'wizard', name: 'Wizard hat', icon: '🧙', price: HAT_PRICE },
  { id: 'knight', name: 'Knight helmet', icon: '🛡️', price: HAT_PRICE },
  { id: 'pirate', name: 'Pirate hat', icon: '🏴‍☠️', price: HAT_PRICE },
  { id: 'party', name: 'Party hat', icon: '🎉', price: HAT_PRICE },
  { id: 'scarf', name: 'Teal scarf', icon: '🧣', price: HAT_PRICE },
];
// ---- his pet: the companion monster. The rules are in pet.js, the drawings in art.js and petart.js. ----

/** A full tummy, in bites. It gets one bite emptier at breakfast time, one at lunchtime and one at teatime. */
export const TUMMY = 5;
/** With "gets hungry" switched off the tummy never goes below this. */
export const TUMMY_FLOOR = 2;
export const FOODS = [
  { id: 'apple', name: 'Crunchy apple', icon: '🍎', price: 10, bites: 1 },
  { id: 'sandwich', name: 'Monster sandwich', icon: '🥪', price: 20, bites: 2 },
  { id: 'pizza', name: 'Stinky cheese pizza', icon: '🍕', price: 30, bites: 3 },
  { id: 'cake', name: 'Giant cake', icon: '🎂', price: 50, bites: 5 },
];
/** Places to send the pet. It is there for TRIP_MINUTES and then comes home by itself. */
export const TRIP_MINUTES = 60;
/**
 * How happy the pet is, in hearts. It shows from Size 2 on and begins with JOY_START; a trip adds hearts (`joy`), and every
 * morning one goes. JOY_FLOOR: as TUMMY_FLOOR.
 */
export const JOY = 5;
export const JOY_START = 3;
export const JOY_FLOOR = 2;
export const TRIPS = [
  { id: 'playground', name: 'Playground', icon: '🎠', price: 20, joy: 2 },
  { id: 'school', name: 'Nursery', icon: '🧸', price: 30, joy: 3 },              // the id is from when it was called School
];
/** Tricks it learns at the nursery, one at each visit, in this order. They come on top of the ones it learns by growing. */
export const LESSONS = [
  { id: 'bow', name: 'Take a bow', icon: '🎩' },
  { id: 'hop', name: 'Bunny hop', icon: '🐇' },
  { id: 'roll', name: 'Roll over', icon: '🔄' },
  { id: 'peek', name: 'Peekaboo', icon: '🙈' },
  { id: 'robot', name: 'Robot dance', icon: '🤖' },
  { id: 'puff', name: 'Puff up', icon: '🎈' },
];
/**
 * Things for the pet. They are his for good. kind: paint (its colour), extra (glasses, a bow tie or a cape: one at a time),
 * wear (clothes: one for each slot, all at once if he likes), room, toy.
 */
export const PET_ITEMS = [
  { id: 'sunny', kind: 'paint', name: 'Sunny yellow', price: 30 },
  { id: 'flame', kind: 'paint', name: 'Flame orange', price: 30 },
  { id: 'berry', kind: 'paint', name: 'Berry pink', price: 30 },
  { id: 'grape', kind: 'paint', name: 'Grape purple', price: 30 },
  { id: 'sky', kind: 'paint', name: 'Sky blue', price: 30 },
  { id: 'lime', kind: 'paint', name: 'Slime green', price: 30 },
  { id: 'snow', kind: 'paint', name: 'Snow white', price: 30 },
  { id: 'glasses', kind: 'extra', name: 'Clever glasses', price: 40 },
  { id: 'shades', kind: 'extra', name: 'Cool shades', price: 40 },
  { id: 'bow', kind: 'extra', name: 'Bow tie', price: 40 },
  { id: 'cape', kind: 'extra', name: 'Hero cape', price: 60 },
  { id: 'stripes', kind: 'wear', slot: 'top', name: 'Stripy T-shirt', price: 40 },
  { id: 'startee', kind: 'wear', slot: 'top', name: 'Star T-shirt', price: 40 },
  { id: 'raincoat', kind: 'wear', slot: 'top', name: 'Yellow raincoat', price: 60 },
  { id: 'wintercoat', kind: 'wear', slot: 'top', name: 'Winter coat', price: 60 },
  { id: 'redscarf', kind: 'wear', slot: 'neck', name: 'Cosy red scarf', price: 30 },
  { id: 'gloves', kind: 'wear', slot: 'hands', name: 'Red gloves', price: 30 },
  { id: 'mittens', kind: 'wear', slot: 'hands', name: 'Woolly mittens', price: 30 },
  { id: 'socks', kind: 'wear', slot: 'socks', name: 'Stripy socks', price: 30 },
  { id: 'trainers', kind: 'wear', slot: 'shoes', name: 'Running shoes', price: 40 },
  { id: 'wellies', kind: 'wear', slot: 'shoes', name: 'Wellies', price: 40 },
  { id: 'beach', kind: 'room', name: 'Beach', price: 80 },
  { id: 'castle', kind: 'room', name: 'Castle', price: 100 },
  { id: 'undersea', kind: 'room', name: 'Under the sea', price: 120 },
  { id: 'space', kind: 'room', name: 'Space', price: 150 },
  { id: 'ball', kind: 'toy', name: 'Bouncy ball', price: 40 },
  { id: 'balloon', kind: 'toy', name: 'Balloon', price: 40 },
  { id: 'cushion', kind: 'toy', name: 'Comfy cushion', price: 60 },
  { id: 'chess', kind: 'toy', name: 'Chess table', price: 60 },
  { id: 'piano', kind: 'toy', name: 'Tiny piano', price: 100 },
];
/** Free from the start: the monster's own colour and the first room. */
export const OWN_PAINT = 'own';
export const FIRST_ROOM = 'meadow';
/** The pet's tricks. It knows the first one from the start and learns another with every size it grows. */
export const TRICKS = [
  { id: 'wave', name: 'Wave', icon: '👋' },
  { id: 'jump', name: 'Jump', icon: '⬆️' },
  { id: 'spin', name: 'Spin', icon: '🌀' },
  { id: 'dance', name: 'Dance', icon: '🕺' },
  { id: 'flip', name: 'Backflip', icon: '🤸' },
  { id: 'moonwalk', name: 'Moonwalk', icon: '🌙' },
];
/** Earlier versions taught them by bites alone. What a pet had learned then, it keeps. */
export const TRICKS_BY_BITES = [3, 10, 20, 35, 60, 100];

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
  { id: 'today', label: 'Screen time and small treats', short: 'Small' },
  { id: 'week', label: 'Save up', short: 'Save up' },
  { id: 'big', label: 'Big goal', short: 'Big goal' },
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
// The task library: 17 tasks. The twelve named cards are on at first run; five extras are off.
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
    after: 0, // the card shows up once he has done this many other tasks that day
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

/** A fresh copy of the 17 library tasks, in card order. */
export function taskLibrary() {
  const list = [
    task('brush-am', 'Brush teeth (morning)', '🪥', 'must', 'morning', 10, {
      timer: { type: 'brush', seconds: 120 },
      doneMeans: "The 2-minute timer finished. Spit, don't rinse.",
      why: 'Clean teeth stay strong and feel smooth.',
      past: 'brushed your teeth this morning',
      active: true,
    }),
    // Homework is off, and not suggested: a family that wants it on his list can switch it on.
    task('maths', 'Maths homework', '🔢', 'must', 'afternoon', 20, {
      repeat: { type: 'weekdays', days: [...WEEKDAYS_SCHOOL] },
      schoolOnly: true, mode: 'check', allowNoneSet: true,
      doneMeans: 'Every question set is finished and it is back in your bag.',
      why: "A little maths today makes tomorrow's lesson easier.",
      past: 'did your maths homework',
    }),
    task('english', 'English homework', '✏️', 'must', 'afternoon', 20, {
      repeat: { type: 'weekdays', days: [...WEEKDAYS_SCHOOL] },
      schoolOnly: true, mode: 'check', allowNoneSet: true,
      doneMeans: 'Everything set is finished and back in your bag.',
      why: 'Reading and writing help you say exactly what you mean.',
      past: 'did your English homework',
    }),
    task('piano', 'Play piano', '🎹', 'must', 'afternoon', 15, {
      timer: { type: 'music', fullMinutes: 15, miniMinutes: 10, miniCoins: 10 },
      doneMeans: '15 minutes of playing (10 on a busy day).',
      why: 'A little playing most days is how fingers remember.',
      past: 'played the piano',
      active: true,
    }),
    task('violin', 'Play violin', '🎻', 'must', 'afternoon', 15, {
      timer: { type: 'music', fullMinutes: 15, miniMinutes: 10, miniCoins: 10 },
      doneMeans: '15 minutes of playing (10 on a busy day).',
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
    task('chess', 'Play a game of chess', '♟️', 'fun', 'any', 25, {
      doneMeans: 'One whole game, win, lose or draw.',
      why: 'You chose a game. Every game teaches you something.',
      past: 'played a game of chess',
      active: true,
    }),
    task('play', 'Play with {friend}', '🤝', 'fun', 'any', 15, {
      doneMeans: 'About 20 minutes of a game you both chose.',
      why: 'Playing together is one of the best bits of the day.',
      past: 'played with {friend}',
      active: true,
    }),
    task('cutlery', 'Eat without using hands', '🍴', 'must', 'evening', 15, {
      doneMeans: 'Knife, fork or spoon for the whole meal. Hands only for things like bread.',
      why: 'Eating neatly makes the table nicer for everyone.',
      ask: 'Ate dinner without using your hands?',
      past: 'ate dinner without using your hands',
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
      after: 3,
      active: true,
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
    // Off for a new family. His goal "Swimming: twice a week" counts how often this one is ticked (goals.js).
    task('swim', 'Go swimming', '🏊', 'fun', 'any', 15, {
      doneMeans: 'A swim in the pool: a lesson, or a swim for fun.',
      why: 'Swimming makes you strong, and it is good to be safe in the water.',
      past: 'went swimming',
    }),
    task('read', 'Read something I chose', '📖', 'fun', 'evening', 10, {
      doneMeans: 'Any reading you picked: chess books, comics, magazines.',
      why: 'Things you pick yourself are the best things to read.',
      ask: 'Read something you chose last night?',
      past: 'read something you chose',
      active: true,
    }),
    // On the Fun shelf, so a late night costs no star and no "All done": there are only coins to collect the next day.
    task('bed', 'In bed by 8:30', '🌙', 'fun', 'evening', 10, {
      nextDayOnly: true,
      doneMeans: 'In bed on time. Collect the coins the next day.',
      why: "Sleep is when you grow and today's learning sticks.",
      ask: 'In bed by 8:30 last night?',
      past: 'were in bed on time',
      active: true,
    }),
  ];
  list.forEach((t, i) => { t.order = i + 1; });
  return list;
}

/** What the card "Eat without using hands" said before. A saved one that still has this name gets the present words. */
export const CUTLERY_BEFORE = 'Use knife and fork';
/** What these paid before. A saved card that still pays this gets the present coins. */
export const COINS_BEFORE = { chess: 10, play: 10 };
/** And for some days in December 2026 a game of chess paid this. */
export const CHESS_BEFORE = 50;
/** What the bedtime card was called before, when it was off at first. One with this name gets the present card, switched on. */
export const BED_BEFORE = 'In bed on time';
/** For a short time the bedtime card said the lights-out time from Settings, whatever that was. */
export const BED_TIMED = /\{bedtime\}|^In bed by \d{1,2}[:.]\d\d$/;
/** How long piano and violin were before. A saved card that still has these times gets the present ones. */
export const MUSIC_BEFORE = { fullMinutes: 10, miniMinutes: 5, doneMeans: '10 minutes of playing (5 on a busy day).' };

/** The twelve cards that are on at first run, and the smaller "Gentle start" set. */
export const NAMED_TASKS = ['brush-am', 'piano', 'violin', 'puzzles', 'focus', 'chess', 'play', 'cutlery', 'brush-pm', 'outside', 'read', 'bed'];
export const GENTLE_TASKS = ['brush-am', 'piano', 'chess', 'play', 'cutlery', 'brush-pm'];
/** After a Gentle start, add one a week in this order. */
export const GENTLE_NEXT = ['violin', 'outside', 'read', 'focus', 'puzzles', 'bed'];
/** Suggested order for the five extras, one a week. */
export const EXTRAS_ORDER = ['ready', 'help', 'bag'];

/** A blank task with every field, for the add-task form. */
export function blankTask() {
  return task('', '', '⭐', 'must', 'afternoon', 10, { active: true, custom: true });
}

// ---------------------------------------------------------------------------------------------------------------
// The starter shop
// ---------------------------------------------------------------------------------------------------------------

// Small coins go to his pet, which needs no grown-up. Real treats are few and mostly later: short screen time, then
// time together, most of it on the move, a meal he picks and a day out. Nothing here is a toy or a thing to keep.
//  [id, name, icon, shelf, price, the most he can get in a day, off: true for one that starts switched off]
const REWARD_BASE = [
  ['r-screen', '10 minutes of screen time', '📺', 'today', 50, 2],
  ['r-walk', 'Outdoor walk together', '🥾', 'week', 200],
  ['r-run', 'Go for a run together', '🏃', 'week', 200],
  ['r-film', 'Choose the family film', '🎬', 'week', 400],
  ['r-chess-night', 'Chess night where you set the rules', '♟️', 'week', 400],
  ['r-food', 'Food you choose (KFC, hot chocolate or your own idea)', '🍗', 'big', 600],        // about a week of saving
  ['r-swim', 'Go swimming together', '🏊', 'big', 800],
  ['r-parkrun', 'Junior parkrun together', '👟', 'big', 1000],
  ['r-outing', 'Family outing you choose', '🎟️', 'big', 1800],
  ['r-museum', 'Museum you choose (Natural History, Science, Transport)', '🦖', 'big', 1800],    // about three weeks
  ['r-logo', 'Design your own logo for this app', '🎨', 'big', 2500],
  ['r-day', 'A whole day for just us two, planned by you', '🗺️', 'big', 4000],
  ['r-seaside', 'A trip to the seaside', '🏖️', 'big', 7500],                                     // about three months
  ['r-friend', 'Friend over to play', '🏠', 'big', 800, null, true],
];
/** Which list of rewards a saved shop was made with (shop.set). An older one is brought up to date: see newerShop(). */
export const REWARD_SET = 26;
// The first list, with its prices for a typical day of 100: what each became.
const FIRST_LIST = {
  'r-film': 150, 'r-chess-night': 150, 'r-friend': 250, 'r-outing': 1200,        // kept, for later
  'r-music': 0, 'r-story': 0, 'r-game': 0, 'r-show': 0, 'r-make': 0, 'r-book': 0, 'r-set': 0,      // off the shelves
};

// Prices in the lists before the fifth that are different now.
const EARLIER_PRICES = { 'r-parkrun': 1250, 'r-day': 5000, 'r-outing': 1500 };

/** How a saved shop's prices compare with the usual ones: 1.1 for a family with a typical day of 110. The middle one counts. */
function shopScale(shop, fresh) {
  const usual = fresh.filter((x) => x.shelf !== 'hat' && !EARLIER_PRICES[x.id] && !['r-screen', 'r-watch'].includes(x.id));
  const all = usual.map((x) => [shop.rewards.find((r) => r.id === x.id), x.price]).filter(([r]) => r).map(([r, price]) => r.price / price).sort((a, b) => a - b);
  return all.length ? all[Math.floor(all.length / 2)] : 1;
}

/**
 * Brings a shop made with an earlier list of rewards up to date, in place. Rewards the family added or renamed are left
 * alone, tickets he already has stay good, and a goal he is saving for keeps its price.
 */
export function newerShop(shop, setupDone) {
  const fresh = defaultRewards(100);
  const from = Number(shop.set) || 1;
  const put = (id, front) => {
    // Joins its shelf at a price in step with the rest of the shop, or waits switched off when the shelf is full.
    if (shop.rewards.some((r) => r.id === id)) return;
    const made = { ...fresh.find((x) => x.id === id) };
    const film = shop.rewards.find((r) => r.id === 'r-film');
    const scale = film ? film.price / fresh.find((x) => x.id === 'r-film').price : 1;
    if (scale >= 0.5 && scale <= 2) made.price = Math.max(MIN_COINS, Math.round((made.price * scale) / 10) * 10);
    made.active = shop.rewards.filter((r) => r.active && r.shelf === made.shelf).length < shelfRoom(made.shelf);
    if (front) shop.rewards.unshift(made);
    else shop.rewards.push(made);
  };
  if (!setupDone) {
    shop.rewards = fresh;
    shop.set = REWARD_SET;
    return;
  }
  if (from < 2) {
    for (const r of shop.rewards) {
      const was = FIRST_LIST[r.id];
      if (was === undefined || r.custom) continue;
      if (was === 0) {
        r.active = false;
        if (shop.goalRewardId === r.id) shop.goalRewardId = null;
        continue;
      }
      const now = fresh.find((x) => x.id === r.id);
      const scale = r.price / was;                       // the first setup priced the shop for his own typical day
      if (shop.goalRewardId === r.id || !(scale >= 0.5 && scale <= 2)) continue;
      r.price = Math.max(MIN_COINS, Math.round((now.price * scale) / 10) * 10);
      r.shelf = now.shelf;
      if (r.id === 'r-outing') r.name = now.name;
    }
    put('r-screen', true);
  }
  if (from < 3) {
    // Being active together takes the place of a friend coming over, unless he is already saving for that.
    const friend = shop.rewards.find((r) => r.id === 'r-friend');
    if (friend && !friend.custom && shop.goalRewardId !== friend.id) friend.active = false;
    for (const id of ['r-walk', 'r-run', 'r-swim']) put(id, false);
  }
  if (from < 4) for (const id of ['r-food', 'r-parkrun', 'r-museum', 'r-day', 'r-seaside']) put(id, false);
  if (from < 5) {
    const scale = shopScale(shop, fresh);
    for (const r of shop.rewards) {
      const was = EARLIER_PRICES[r.id];
      if (!was || r.custom || Math.abs(r.price / was / scale - 1) > 0.05) continue;       // a grown-up chose this price
      const price = Math.max(MIN_COINS, Math.round((fresh.find((x) => x.id === r.id).price * scale) / 10) * 10);
      if (price > r.price && shop.goalRewardId === r.id) continue;                          // never dearer while he saves for it
      r.price = price;
    }
    put('r-logo', false);
  }
  if (from < 17 && !shop.rewards.some((r) => r.id === WATCH.id)) {
    // On the shelf of small things, or on the next one that has room.
    const room = SHELVES.find((x) => shop.rewards.filter((r) => r.active && r.shelf === x.id).length < shelfRoom(x.id));
    shop.rewards.push({ ...WATCH, shelf: room ? room.id : WATCH.shelf, active: !!room });
  }
  if (from < 20) {
    // Asked for by the family that added it: a whole day out is a big goal, not a small treat. Found on any shelf, however
    // it is spelled (Pepper, Papa, Pepa). Its price went up first, from whatever smaller one it had, and only once.
    for (const r of shop.rewards) {
      if (!/\bp[aeiou]p+(a|ar|er|y)?[\s-]*pig/i.test(String(r.name))) continue;
      if (from < 19 && r.price < 8000) r.price = 8000;
      r.shelf = 'big';
    }
  }
  shop.set = REWARD_SET;
}

/**
 * The default shelves, priced for a typical day of `typicalDay` coins (100 when left out).
 * Real rewards scale with the typical day and are rounded to the nearest 10; hats stay at 30.
 */
/** A day with his watch on. Its price is what the family said, whatever a typical day brings. weekend: on Saturday and Sunday only. */
const WATCH = { id: 'r-watch', name: 'Wear my watch for the day', icon: '⌚', shelf: 'today', perDay: 1, price: 100, active: true, hatId: null, custom: false, weekend: true };
export function defaultRewards(typicalDay) {
  const t = Number.isFinite(Number(typicalDay)) && Number(typicalDay) > 0 ? Number(typicalDay) : 100;
  const real = REWARD_BASE.map(([id, name, icon, shelf, price, perDay, off]) => ({
    id, name, icon, shelf, perDay: perDay || null,
    price: Math.max(MIN_COINS, Math.round((price * t) / 100 / 10) * 10),
    active: !off, hatId: null, custom: false,
  }));
  const hats = HATS.map((h) => ({
    id: `hat-${h.id}`, name: h.name, icon: h.icon, shelf: 'hat', price: h.price, active: true, hatId: h.id, custom: false, perDay: null,
  }));
  return [real[0], { ...WATCH }, ...real.slice(1), ...hats];
}

// ---------------------------------------------------------------------------------------------------------------
// The state document
// ---------------------------------------------------------------------------------------------------------------

export function defaultSettings() {
  return {
    childName: '', friendName: '', wake: '07:00', lightsOut: '20:00', schoolDays: [1, 2, 3, 4, 5], schoolHoliday: false,
    sunnyThreshold: 3, autoApprove: true, goodnight: true,
    focus: { minutes: 20, lookSeconds: 20, paidPerDay: 5 }, sound: true, theme: 'lagoon', reduceMotion: false,
    petHunger: true,
  };
}

/** A new pet: a tummy that is not quite full, its own colour and the first room. One colour is free to pick. */
export function newPet(now) {
  return { food: 3, at: toDate(now).toISOString(), bites: 0, room: FIRST_ROOM, extra: null, wear: [], items: [], out: [], freePaint: true, tricks: 0, lessons: 0, trip: null };
}

/** There is one neck: the teal scarf (a hat) comes off for another scarf, and the other way round. */
export function oneScarf(state, on) {
  if (on === 'hat') state.pet.wear = (state.pet.wear || []).filter((id) => !PET_ITEMS.some((x) => x.id === id && x.slot === 'neck'));
  else if (state.monsters.wearing === 'scarf') state.monsters.wearing = null;
}

/** Clothes that go together: one for each slot, and the one put on last stays. */
export function oneEach(ids) {
  const slots = new Map();
  for (const id of ids || []) {
    const item = PET_ITEMS.find((x) => x.id === id && x.kind === 'wear');
    if (item) slots.set(item.slot, id);
  }
  return [...slots.values()];
}

/** A brand-new state document: setup not done, the twelve named cards on, the default shop, no coins. */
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
    shop: { set: REWARD_SET, rewards: defaultRewards(100), tickets: [], wishes: [], goalRewardId: null },
    monsters: { companionId: null, owned: [], eggs: 0, floorReached: 0, flagsReached: 0, stage: 0, hats: [], wearing: null },
    pet: newPet(d),
    records: { bestRun: 0, medals: [] },
    goals: { year: null, list: [], plan: null, lichess: null, month: null },          // his goals for the year (goals.js)
    opens: {},                 // day -> how many times he opened the app himself just to look (opens.js)
    useful: {},                // day -> how many times he opened it and did something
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

/**
 * The next id: nextId(state, 'L', 6) -> 'L000042'. One counter (meta.seq) serves every kind of id. A device that syncs
 * has its own short tag, which goes on the end ('L000042k7f'), so two devices never give the same id to two things.
 */
export function nextId(state, prefix, width) {
  state.meta.seq = (Number(state.meta.seq) || 0) + 1;
  return prefix + String(state.meta.seq).padStart(width, '0') + (state.meta.tag || '');
}

/** The trip an entry paid for, or null. For a short time trips were saved with their name only. */
export function tripOf(e) {
  if (!e || e.type !== 'spend') return null;
  if (e.tripId) return e.tripId;
  if (e.rewardId || e.ticketId || e.itemId || e.hatId || e.foodId) return null;
  return { School: 'school', Playground: 'playground' }[e.name] || null;
}

/** Does this entry count when his earnings are added up? A correction does when it takes back a task, not coins that were a gift. */
export function countsAsEarned(e) {
  return e.type === 'earn' || e.type === 'bonus' || e.type === 'undo' || (e.type === 'correction' && !!e.taskId);
}

/** Is this an id of that kind? */
export function isId(prefix, id) {
  return typeof id === 'string' && id.startsWith(prefix) && /^\d+(?:[a-z][a-z0-9]{2,5})?$/.test(id.slice(prefix.length));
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
  if (!settings) return false;
  // The holiday that is on now, from the day it was switched on, and those that are over: past days stay what they were.
  if (settings.schoolHoliday && !(settings.holidaySince && day < settings.holidaySince)) return false;
  if ((settings.holidays || []).some(([from, to]) => day >= from && day <= to)) return false;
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
 * What the calendar does to a card's coins by itself, for the first of these that is due: a change that waited for its day
 * comes in (yesterday's evening cards still pay what they said yesterday), and after a week the old coins are forgotten.
 * -> did anything change?
 */
export function turnCoins(task, day) {
  if (task.coinsNext !== null && task.coinsNext !== undefined && task.coinsNextFrom && task.coinsNextFrom <= day) {
    task.coinsPrev = task.coins;
    task.coinsPrevUntil = addDays(task.coinsNextFrom, -1);
    task.coins = fixCoins(task.coinsNext);
    task.coinsNext = null;
    task.coinsNextFrom = null;
    return true;
  }
  if (task.coinsPrevUntil && diffDays(day, task.coinsPrevUntil) > PARENT_DAYS) {
    task.coinsPrev = null;
    task.coinsPrevUntil = null;
    return true;
  }
  return false;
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
  if (entry.foodId) full.foodId = entry.foodId;
  if (entry.itemId) full.itemId = entry.itemId;
  if (entry.tripId) full.tripId = entry.tripId;
  if (entry.rewardId) full.rewardId = entry.rewardId;
  if (entry.variant) full.variant = entry.variant;
  if (entry.pot) full.pot = entry.pot;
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
