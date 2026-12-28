// Louis Task: the words the companion monster says.
// Every line names what he did and the effort. Nothing here compares him with anyone,
// and no line orders him about. Names typed at setup are filled in with {friend};
// a custom task's own name is filled in with {task}. Lines are picked from a seed
// (the tick id), so the same tick always gets the same words.

import { taskLibrary, taskName } from './defaults.js';

const TASKS = {
  'brush-am': {
    solo: [
      'You brushed your teeth this morning on your own.',
      'Two whole minutes of brushing, and you remembered by yourself.',
      'Morning teeth done. You started that yourself.',
      'You looked after your teeth without anyone asking.',
    ],
    reminded: [
      'Two whole minutes of brushing. All four corners.',
      'You kept brushing for the whole two minutes.',
      'Morning teeth done, right to the very end.',
      'You brushed your teeth this morning. Smooth and clean.',
    ],
  },
  maths: {
    solo: [
      'You sat down to your maths by yourself.',
      'Maths homework finished, and you got it started on your own.',
      'You worked through every maths question today.',
      'You remembered your maths without anyone asking.',
    ],
    reminded: [
      'You worked through your maths homework today.',
      'Maths done. You stuck with it to the last question.',
      'Every maths question finished and back in your bag.',
      'You gave your maths a proper go today.',
    ],
  },
  english: {
    solo: [
      'You started your English homework on your own.',
      'English finished. You remembered it by yourself.',
      'You got your English done without anyone asking.',
      'Reading and writing done, and you chose when to start.',
    ],
    reminded: [
      'You finished your English homework today.',
      'English done. You kept going to the end.',
      'Everything set for English is finished and back in your bag.',
      'You put real effort into your English today.',
    ],
  },
  piano: {
    solo: [
      'You played piano on your own today.',
      'You sat down at the piano without anyone asking.',
      'Piano done. You started it yourself.',
      'Your fingers got their practice, and you remembered by yourself.',
    ],
    reminded: [
      'You played piano today. That is how fingers remember.',
      'Piano done. You kept playing right to the end.',
      'A proper piano session today.',
      'You gave the piano your time today.',
    ],
    mini: {
      solo: [
        'A mini piano session, started by you.',
        'A short go at the piano on your own. Short still counts.',
      ],
      reminded: [
        'A mini piano session. Short still counts.',
        'You fitted some piano into a busy day.',
      ],
    },
  },
  violin: {
    solo: [
      'You played violin on your own today.',
      'You picked up your violin without being asked.',
      'Violin done. You started it yourself.',
      'You remembered your violin by yourself today.',
    ],
    reminded: [
      'You played violin today. Short and often works.',
      'Violin done. You kept going to the end.',
      'A proper violin session today.',
      'You gave your violin your time today.',
    ],
    mini: {
      solo: [
        'A mini violin session, started by you.',
        'A short go on the violin on your own. Short still counts.',
      ],
      reminded: [
        'A mini violin session. Short still counts.',
        'You fitted some violin into a busy day.',
      ],
    },
  },
  puzzles: {
    solo: [
      'You solved your chess puzzles on your own.',
      'Puzzles cracked, and you got started by yourself.',
      'You worked the puzzles out and checked your answers.',
      'You remembered your puzzles without anyone asking.',
    ],
    reminded: [
      'You worked through your chess puzzles today.',
      'Puzzles solved and answers checked.',
      'You kept thinking until each puzzle was solved.',
      'Chess puzzles done. That took careful looking.',
    ],
  },
  cutlery: {
    solo: [
      'No hands, all by yourself. Smart eating.',
      'You remembered not to use your hands, on your own.',
      'Nobody had to ask. You ate like a king.',
      'Tidy fingers, tidy plate. All your own work.',
    ],
    reminded: [
      'No hands at dinner. Well done.',
      'You kept going without using your hands.',
      'A whole meal without using your hands.',
      'Neat eating today.',
    ],
  },
  'brush-pm': {
    solo: [
      'You brushed your teeth at bedtime on your own.',
      'Bedtime teeth done. You remembered by yourself.',
      'Brushing before bed, started by you.',
      'You looked after your teeth at bedtime without anyone asking.',
    ],
    reminded: [
      'Bedtime teeth brushed, all four corners.',
      'You brushed before bed, right to the end.',
      'Night-time brushing done. Your teeth are looked after.',
      'You brushed your teeth at bedtime.',
    ],
  },
  ready: {
    solo: [
      'You got yourself ready on your own this morning.',
      'Dressed, shoes on, bag by the door. All your own work.',
      'You got ready without anyone asking.',
      'You ran your own morning today.',
    ],
    reminded: [
      'Dressed, shoes on, bag by the door.',
      'You got yourself ready this morning.',
      'Every step done. Ready to go.',
      'You got ready for the day.',
    ],
  },
  outside: {
    solo: [
      'You took yourself outside today.',
      'Outside time done. That was your own idea.',
      'You got out into the daylight by yourself.',
      'Fresh air and far-away views, and you chose to go.',
    ],
    reminded: [
      'You spent time outside today.',
      'Outside time done. Good for growing eyes.',
      'You got out into the daylight today.',
      'A good stretch of time outdoors.',
    ],
  },
  help: {
    solo: [
      'You helped at home without being asked.',
      'You picked a job and finished it on your own.',
      'A job done at home, and you remembered by yourself.',
      'You did your bit at home, and it was your own idea.',
    ],
    reminded: [
      'You helped at home today.',
      'You picked a job and finished it.',
      'A job done at home. Everyone doing a bit is how it works.',
      'You did your bit at home.',
    ],
  },
  bag: {
    solo: [
      'You packed your bag on your own.',
      'Bag packed for tomorrow. You remembered by yourself.',
      'You got tomorrow ready without anyone asking.',
      'Books, kit and water bottle packed, all your own work.',
    ],
    reminded: [
      'Bag packed for tomorrow.',
      'You packed your bag. The morning will be easy.',
      'Everything is in your bag.',
      'You got your bag ready.',
    ],
  },
  bed: {
    fun: [
      'You were in bed on time last night.',
      "In bed on time. Sleep is when the day's learning sticks.",
      'You got to bed in good time.',
      'Bed on time. That is a good night.',
    ],
  },
  chess: {
    fun: [
      'One whole game of chess.',
      'You played a game of chess. Every game teaches something.',
      'A game of chess, win, lose or draw.',
      'You chose chess today.',
    ],
  },
  play: {
    fun: [
      'You played with {friend} today.',
      'A game you both chose with {friend}.',
      'Time together with {friend}.',
      'You and {friend} played together.',
    ],
  },
  read: {
    fun: [
      'You read something you chose.',
      'Reading you picked yourself.',
      'You gave yourself some reading time.',
      'A good read, chosen by you.',
    ],
  },
  focus: {
    fun: [
      'Eyes rested.',
      'You looked far away and rested your eyes.',
      'A stretch of work, then a far-look.',
      'Your eyes had their rest.',
    ],
  },
};

// For tasks a grown-up added. {task} is the task's own name.
const GENERIC = {
  solo: [
    '{task}: done on your own.',
    '{task}: you remembered by yourself.',
    '{task}: started and finished by you.',
    '{task}: all your own work today.',
  ],
  reminded: [
    '{task}: done.',
    '{task}: finished today.',
    '{task}: you saw it through.',
    '{task}: ticked off.',
  ],
  fun: [
    '{task}: done.',
    '{task}. You chose that.',
    '{task}: time well spent.',
    '{task}: ticked.',
  ],
};

// Telling the truth is free: shown with every "Someone reminded me".
const HONEST = [
  'Thanks for telling it straight. The coins are yours.',
  'Honest answer. Same coins.',
  'Thanks for saying how it really went.',
  'You told it how it was. That matters.',
  'A reminder is fine. Thanks for being honest.',
];

const GREET = {
  morning: [
    'Morning, {name}. Ready for {things}?',
    'Good morning, {name}. {Things} when you are ready.',
    'Hello, {name}. Ready for {things}?',
  ],
  afternoon: [
    'Hello, {name}. Ready for {things}?',
    'Welcome back, {name}. {Things} here for you.',
    'Hi, {name}. {Things} when you are ready.',
  ],
  evening: [
    'Evening, {name}. Ready for {things}?',
    'Hello, {name}. {Things} left for this evening.',
    'Hello again, {name}. Ready for {things}?',
  ],
  elsewhere: [
    'All done for now, {name}. {Things} later today.',
    'Nothing to do right now, {name}. {Things} later today.',
  ],
  between: [
    'All done for now, {name}.',
    'Nothing to do right now, {name}.',
  ],
  nothing: [
    "That's everything, {name}. Go and play.",
    'All ticked, {name}. The rest of the day is yours.',
  ],
  empty: [
    'Hello, {name}. Nothing on the list today.',
  ],
};

const SPOT = ['a tree', 'a roof', 'a cloud', 'a bird'];

export const LINES = { tasks: TASKS, generic: GENERIC, honest: HONEST, greet: GREET, spot: SPOT };
export default LINES;

// What each default task is called to begin with: its own lines only fit while it is still called that.
const USUAL = new Map(taskLibrary().map((t) => [t.id, t]));

function hash(text) {
  let h = 2166136261;
  const s = String(text === null || text === undefined ? '' : text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** One of a list, chosen by a seed: the same seed always gives the same line. */
export function pick(list, seed) {
  if (!Array.isArray(list) || !list.length) return '';
  return list[hash(seed) % list.length];
}

function fill(template, settings, taskName) {
  const s = settings || {};
  const friend = String(s.friendName || '').trim() || 'a friend';
  // Names go in last and are never looked at again, so a name with braces in it stays as typed.
  return String(template || '').split(/(\{friend\}|\{task\})/).map((part) => {
    if (part === '{friend}') return friend;
    if (part === '{task}') return String(taskName || 'That');
    return part;
  }).join('');
}

/**
 * The line for something he just did.
 *   doneLine({ taskId, how: 'solo' | 'reminded' | null, variant: 'mini' | 'full' | null, fun, name, seed }, settings)
 * A task that is not in the default list, or that a grown-up has given another name, gets a line with its own name in it.
 */
export function doneLine(what, settings) {
  const w = what || {};
  const seed = w.seed || `${w.taskId}|${w.how}|${w.day || ''}`;
  const usual = USUAL.get(w.taskId);
  const renamed = !!usual && !!w.name && w.name !== taskName(usual, settings);
  const entry = renamed ? null : TASKS[w.taskId] || null;
  let pool = null;
  if (entry) {
    if (entry.fun) pool = entry.fun;
    else {
      const side = w.how === 'solo' ? 'solo' : 'reminded';
      pool = w.variant === 'mini' && entry.mini ? entry.mini[side] : entry[side];
    }
  } else if (w.fun) pool = GENERIC.fun;
  else pool = w.how === 'solo' ? GENERIC.solo : GENERIC.reminded;
  return fill(pick(pool, seed), settings, w.name);
}

/** The warm line that goes with "Someone reminded me". */
export function honestLine(seed) {
  return pick(HONEST, `honest|${seed}`);
}

/** "20 coins on their way. A grown-up will take a look." */
export function pendingLine(amount) {
  const n = Math.round(Number(amount) || 0);
  const coins = n.toLocaleString('en-GB');
  return `${coins} ${n === 1 ? 'coin' : 'coins'} on their way. A grown-up will take a look.`;
}

function ordinal(n) {
  const v = Math.round(Number(n) || 0);
  const tens = v % 100;
  if (tens >= 11 && tens <= 13) return `${v}th`;
  return v + (['th', 'st', 'nd', 'rd'][v % 10] || 'th');
}

/** "Eyes rested. That was your 2nd far-look today." With a seed, the first few words vary. */
export function focusLine(n, seed) {
  const start = seed ? pick(TASKS.focus.fun, `focus|${seed}`) : TASKS.focus.fun[0];
  return `${start} That was your ${ordinal(Math.max(1, n || 1))} far-look today.`;
}

// What the pet says while it is out. What it learns at the nursery is true.
const OUT = {
  playground: ['Wheee! The slide is so fast!', 'Look how high I can swing!', 'I made a sandcastle!', 'Push me again, please!', 'I made a new friend here!'],
  school: [
    'I learned that an octopus has three hearts!', 'I learned that bees dance to show where flowers are!', 'I learned that butterflies taste with their feet!',
    'I learned that Venus takes longer to turn once than to go round the Sun!', 'I learned that a chessboard has 64 squares!', 'I learned that a violin has four strings!',
    'I learned that a group of lions is called a pride!', 'I learned that 9 times 9 is 81!',
  ],
};
/** One line for a place, the same one for the whole trip. */
export function outLine(place, seed) {
  return pick(OUT[place] || OUT.playground, `out|${seed}`);
}

/** One thing to spot out of the window: a tree, a roof, a cloud, a bird. */
export function spot(seed) {
  return pick(SPOT, `spot|${seed}`);
}

function things(n) {
  return n === 1 ? '1 thing' : `${n} things`;
}

/**
 * The companion's one line at the top of Today.
 *   greeting({ part: 'morning' | 'afternoon' | 'evening', name, left, leftAll, cards, nothingLeft, seed })
 * left: must-dos still to do in the current part of the day. leftAll: in the whole day.
 */
export function greeting(g) {
  const o = g || {};
  const name = String(o.name || '').trim();
  let pool;
  let n = Number(o.left) || 0;
  if (!o.cards) pool = GREET.empty;
  else if (o.nothingLeft) pool = GREET.nothing;
  else if (n <= 0) {
    n = Number(o.leftAll) || 0;
    pool = n > 0 ? GREET.elsewhere : GREET.between;
  } else pool = GREET[o.part] || GREET.morning;
  const words = things(n);
  let text = pick(pool, `greet|${o.seed || ''}|${o.part || ''}`)
    .replace('{Things}', words.charAt(0).toUpperCase() + words.slice(1))
    .replace('{things}', words);
  // The name is typed by a person: it goes in last, as plain text.
  const at = text.indexOf(', {name}');
  if (at >= 0) text = text.slice(0, at) + (name ? `, ${name}` : '') + text.slice(at + ', {name}'.length);
  return text;
}

/** The Goodnight line. */
export function goodnightLine(name) {
  const n = String(name || '').trim();
  return `See you tomorrow${n ? `, ${n}` : ''}. Your evening cards will wait for you.`;
}
