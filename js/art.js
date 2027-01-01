// js/art.js
// Every drawing in the app, returned as a self-contained SVG string.
// No ids, no gradients, no clip paths, no fonts, no outside files, so the same drawing can sit on a page many times.
// The monsters are data: each one is a short list of shared parts (body, eyes, mouth, ears, pattern, feet).
// Every function takes a last opts object with { size: px, label: text } and returns one <svg> with a viewBox.
// Without size the drawing has no width or height of its own: size it with CSS.

const O = '#0A4F55';      // deep teal: every outline
const TEAL = '#0B7A7A';
const MINT = '#CFF3EC';
const CREAM = '#FFF8E7';
const GOLD = '#F5B301';   // coins, stars, flags and medals
const GOLD_D = '#B87400'; // outline for gold things
const GOLD_L = '#FFDD6B';
const CORAL = '#FF9478';
const YEL = '#FFCF5C';
const WHITE = '#FFFFFF';
const NIGHT = '#0A4F55';

export const MONSTER_IDS = ['pawnkin', 'rookle', 'hoppit', 'slantle', 'zoomra', 'kingle', 'blinkle', 'fuzzbrush', 'tootle',
  'mossle', 'pagewig', 'snoozle'];
export const HAT_IDS = ['crown', 'wizard', 'knight', 'pirate', 'party', 'scarf'];
export const MOODS = ['happy', 'asleep', 'cheer', 'hungry'];
/** Other colours for a monster: [body, light, accent]. 'own' (or anything unknown) is the monster's own colour. */
const PAINTS = {
  sunny: ['#FFC83D', '#FFF3C4', '#FF8A5C'],
  flame: ['#FF8A4C', '#FFE1C9', '#FFD24D'],
  berry: ['#F06FA6', '#FFDDEB', '#FFD24D'],
  grape: ['#9A78E8', '#E7DCFF', '#FF9ECF'],
  sky: ['#4FA8F0', '#D9EDFF', '#FFD24D'],
  lime: ['#8CCB3F', '#ECF8CF', '#FF9478'],
  snow: ['#EDF5F7', '#FFFFFF', '#7CC4E8'],
};
export const PAINT_IDS = Object.keys(PAINTS);
/** The main colour of a paint, for a swatch. 'own' gives the monster's own colour. */
export function paintColour(monsterId, paint) {
  return (own(PAINTS, paint) || (own(M, monsterId) || M.pawnkin).k)[0];
}
export const EXTRA_IDS = ['glasses', 'shades', 'bow', 'cape'];
// Clothes. top: [main, trim, pattern]; a coat has long sleeves. hands, socks and shoes: [main, trim].
const CLOTHES = {
  stripes: { slot: 'top', k: ['#FFFFFF', '#E8475F'], stripes: 1 },
  startee: { slot: 'top', k: ['#4B5BC4', '#FFCF5C'], stars: 1 },
  raincoat: { slot: 'top', k: ['#FFD23F', '#D99A00'], coat: 1 },
  wintercoat: { slot: 'top', k: ['#C2455E', '#FFF8E7'], coat: 1, fluffy: 1 },
  redscarf: { slot: 'neck', k: ['#E8475F', '#FFCF5C'] },
  gloves: { slot: 'hands', k: ['#E8475F', '#FFFFFF'] },
  mittens: { slot: 'hands', k: ['#6E5CC2', '#FFCF5C'], mitten: 1 },
  socks: { slot: 'socks', k: ['#FFFFFF', '#F0476B'] },
  trainers: { slot: 'shoes', k: ['#2F7FE0', '#FFFFFF'] },
  wellies: { slot: 'shoes', k: ['#2FA84F', '#1E7A38'], boot: 1 },
};
export const WEAR_IDS = Object.keys(CLOTHES);
// The sides of each body from the shoulders down, as [y, left, right], so that a top fits every monster.
const SIDES = {
  pawnkin: [[95, 46, 74], [102, 49.5, 70.5], [110, 44.5, 75.5], [119, 38, 82]],
  rookle: [[95, 35, 85], [114, 35, 85], [122, 32.5, 87.5], [127, 31, 89]],
  hoppit: [[97, 35.5, 84.5], [106, 36, 84], [114, 38, 82], [122, 43.5, 76.5], [127, 50, 70]],
  slantle: [[96, 37.2, 83.5], [102, 37.5, 82], [110, 41.5, 77.5], [117, 47, 72]],
  zoomra: [[97, 30, 68], [102, 22, 71], [110, 18.5, 73], [118, 19.5, 73], [124, 24, 72]],
  kingle: [[98, 18.5, 101.5], [106, 17, 103], [118, 16, 104], [127, 17.5, 102.5]],
  blinkle: [[99, 32.5, 87.5], [106, 32.5, 87.5], [114, 34, 86], [122, 38.5, 81.5], [128, 47, 73]],
  fuzzbrush: [[97, 31, 89], [106, 32, 88], [114, 33, 87], [122, 36, 84], [128, 43, 77]],
  tootle: [[99, 30.5, 89.5], [106, 28.5, 91.5], [114, 28.5, 91.5], [122, 30, 90], [128, 35, 85]],
  mossle: [[102, 22.5, 100.5], [110, 19.5, 102], [118, 20, 100.5], [127, 24.5, 95.5]],
  pagewig: [[98, 36, 84], [118, 36, 84], [127, 40, 80]],
  snoozle: [[106, 18, 102], [114, 16, 104], [122, 15.5, 104.5], [128, 20, 100]],
};

// ---------- small helpers ----------

const f = (n) => Math.round(n * 10) / 10;
const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) =>
  Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
const own = (obj, key) => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined);
// a colour handed in by a view: a hex, a name or a CSS variable, never a link
const safeColour = (c, d) => (typeof c === 'string' && /^[#\w(),.%\s-]+$/.test(c) && !/url/i.test(c) ? c : d);
const clampInt = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

function svg(w, h, body, o, kind) {
  o = o || {};
  const size = typeof o.size === 'number' && o.size > 0 ? ` width="${f(o.size)}" height="${f(o.size * h / w)}"` : '';
  const a11y = o.label ? ` role="img" aria-label="${escAttr(o.label)}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="lt-art lt-art-${kind}" viewBox="0 0 ${w} ${h}"${size}${a11y}` +
    ` focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

const st = (sw, c) => (sw ? ` stroke="${c || O}" stroke-width="${sw}"` : '');
const P = (d, fill, sw = 3, c) => `<path d="${d}" fill="${fill}"${st(sw, c)}/>`;
const Ci = (x, y, r, fill, sw = 3, c) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${st(sw, c)}/>`;
const El = (x, y, rx, ry, fill, sw = 3, rot = 0, c) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"` +
  `${st(sw, c)}${rot ? ` transform="rotate(${rot} ${f(x)} ${f(y)})"` : ''}/>`;
const K = (d, w, c) => `<path d="${d}" stroke="${c || O}" stroke-width="${w}"/>`;       // a line
const T = (d, w, fill, c) => K(d, w + 6, c || O) + K(d, w, fill);                        // a tube: a line with an outline
const G = (tf, inner, extra = '') => `<g transform="${tf}"${extra}>${inner}</g>`;
const spark = (x, y, s) => `M${f(x)} ${f(y - s)}Q${f(x)} ${f(y)} ${f(x + s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + s)}` +
  `Q${f(x)} ${f(y)} ${f(x - s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - s)}Z`;

function starPath(cx, cy, R, r, n = 5, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + f(cx + q * Math.cos(a)) + ' ' + f(cy + q * Math.sin(a));
  }
  return d + 'Z';
}

// A pale rim round a drawing, so its dark outline still shows on a dark page: every outlined shape is drawn once more,
// underneath, with a wider stroke in the rim colour.
function rim(markup, colour, w = 2) {
  if (!colour) return '';
  return markup.replace(/<(path|circle|ellipse)([^>]*?)\/>/g, (all, tag, attrs) => {
    const sw = +(/ stroke-width="([\d.]+)"/.exec(attrs) || [0, 0])[1];
    if (sw < 2.2) return '';
    const filled = / fill="(?!none)/.test(attrs);
    const rest = attrs.replace(/ (fill|stroke|stroke-width|stroke-dasharray|stroke-linecap|opacity)="[^"]*"/g, '');
    return `<${tag}${rest}${filled ? ` fill="${colour}"` : ''} stroke="${colour}" stroke-width="${f(sw + w * 2)}"/>`;
  });
}
const rimColour = (o) => (o && o.halo === false ? '' : o && typeof o.halo === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(o.halo) ? o.halo : CREAM);

// A bristly outline: a rounded square with small spikes all the way round.
function fuzz(cx, cy, rx, ry, n, amp) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const t = i / (n * 2) * 2 * Math.PI, a = i % 2 ? -amp : amp, c = Math.cos(t), s = Math.sin(t);
    d += (i ? 'L' : 'M') + f(cx + Math.sign(c) * Math.abs(c) ** 0.78 * (rx + a)) + ' ' + f(cy + Math.sign(s) * Math.abs(s) ** 0.78 * (ry + a));
  }
  return d + 'Z';
}

// ---------- monsters as data ----------
// Drawn in a 120 x 140 box, feet on the line y = 133, at full size (stage 5).
// Colour numbers: 0 body, 1 light, 2 accent, 3 shade, 4 white, 5 cream, 6 coral, 7 yellow, 8 outline, 9 lighter body.
// Part lists hold nodes:
//   ['p', d, fill, strokeWidth]        path            ['c', x, y, r, fill, sw]    circle
//   ['e', x, y, rx, ry, fill, sw, rot] ellipse         ['t', d, width, fill]       tube (outlined line)
//   ['k', d, width, colour]            plain line      ['sp', x, y, size, fill]    four-point sparkle
//   ['ear', x, y, length, width, round]                ['fz', cx, cy, rx, ry, n, amp, fill]  bristly blob
//   ['R', x, y, [happy, cheer, asleep, extraUnderAHat], ...nodes]   turn the nodes about a point, by mood
//   ['H', ...nodes]  hidden under a hat       ['S', n, ...nodes]  only from stage n       ['A', ...nodes]  awake only
// eyes: [x, y, r, { iris, lid }]   mouth: [x, y, halfWidth, 'g' for a toothy grin]   arms: [x, y, side]
// hat: [x, y, width, tilt] is where a hat sits; neck: [x, y, width, tilt] is where the scarf goes.

const M = {
  pawnkin: {
    k: ['#2CB5A9', MINT, CORAL], sh: 34,
    back: [['H', ['p', 'M57 52C54 44 58 36 67 37C63 40 63 46 64 52Z', 0]],
      ['S', 2, ['H', ['p', 'M55 53C55 46 52 42 46 43C50 45 50 49 51 54Z', 0]]]],
    tail: [['t', 'M88 127C97 131 106 128 106 119', 5, 0], ['c', 106, 118, 4.5, 2]],
    arms: [[47, 102, -1], [73, 102, 1]],
    body: [['p', 'M35 119H85A6.5 6.5 0 0 1 85 132H35A6.5 6.5 0 0 1 35 119Z', 3],
      ['p', 'M52 91C52 104 42 111 37 120H83C78 111 68 104 68 91Z', 0],
      ['e', 60, 91.5, 18, 5.2, 1],
      ['c', 60, 70, 21, 0]],
    pat: [['c', 45, 60, 1.9, 3, 0], ['c', 50, 55.5, 1.6, 3, 0], ['c', 74, 58, 1.9, 3, 0]],
    mark: [['sp', 60, 109, 4.2, 7]],
    eyes: [[51.5, 69, 6.6], [68.5, 69, 6.6]], mouth: [60, 78.5, 4.8], cheeks: [[43.5, 77, 3.8], [76.5, 77, 3.8]],
    hat: [60, 55, 36, 0], neck: [60, 92.5, 32, 0], sp: [[27, 60, 5.5], [93, 46, 4.5]], z: [88, 48],
  },
  rookle: {
    k: ['#149A94', MINT, YEL], sh: 34,
    back: [['S', 2, ['k', 'M35 44V29', 2.6, 8], ['p', 'M35 28L47 32L35 37Z', 6, 2.5]]],
    tail: [['t', 'M87 126C96 130 104 127 104 118', 5, 0], ['c', 104, 117, 4.5, 2]],
    feet: [[45, 130, 9, 4.5], [75, 130, 9, 4.5]],
    arms: [[36, 97, -1], [84, 97, 1]],
    body: [['p', 'M35 62V112C35 120 31 122 31 127Q31 130 34 130H86Q89 130 89 127C89 122 85 120 85 112V62Z', 0],
      ['p', 'M50 130V117A10 10 0 0 1 70 117V130Z', 1, 2.5],
      ['p', 'M27 67V45Q27 42 30 42H40Q43 42 43 45V52H52V45Q52 42 55 42H65Q68 42 68 45V52H77V45Q77 42 80 42H90Q93 42 93 45V67' +
        'Q93 70 90 70H30Q27 70 27 67Z', 0]],
    pat: [['k', 'M39 79h7M75 112h6M39 112h5M76 79h5M33 60h6M82 60h6', 2.6, 3]],
    mark: [['c', 65.5, 122, 1.8, 7, 0]],
    eyes: [[49, 87, 7.5], [71, 87, 7.5]], mouth: [60, 100, 5.5], cheeks: [[40, 97, 4], [80, 97, 4]],
    hat: [60, 47, 36, 0], neck: [60, 110, 46, 0], sp: [[17, 54, 5.5], [102, 34, 4.5]], z: [98, 38],
  },
  hoppit: {
    k: ['#86DFCF', '#EAFBF7', CORAL], sh: 32,
    back: [['R', 50, 77, [-12, -4, -66, -22], ['ear', 50, 77, 34, 15, 0]],
      ['R', 70, 77, [12, 4, 66, 22], ['ear', 70, 77, 34, 15, 0]],
      ['H', ['p', 'M54 72L57 61L60 68L63 60L66 72Z', TEAL]],
      ['S', 2, ['H', ['p', 'M50 74L53 60L57 67L60 56L63 67L67 60L70 74Z', TEAL]]]],
    tail: [['t', 'M82 122l8 3l0 -6l8 3l0 -6l6 2', 2.4, 0], ['c', 105.5, 117.5, 4.3, 2]],
    feet: [[46, 130, 12, 5], [74, 130, 12, 5]],
    arms: [[37, 101, -1], [83, 101, 1]],
    body: [['e', 60, 100, 25, 30, 0], ['e', 60, 107, 13, 9.5, 1, 0], ['c', 56, 104, 1.3, 8, 0], ['c', 64, 104, 1.3, 8, 0]],
    pat: [['c', 42, 88, 2.3, 3, 0], ['c', 80, 114, 2.5, 3, 0], ['c', 40, 114, 1.8, 3, 0], ['c', 78, 86, 1.7, 3, 0]],
    mark: [['k', 'M56.5 124v-2.5a3.5 3.5 0 0 1 7 0v2.5', 2.4, 7]],
    eyes: [[50, 91, 7], [70, 91, 7]], mouth: [60, 108.5, 4.5], cheeks: [[40, 101, 4], [80, 101, 4]],
    hat: [60, 76, 32, 0], neck: [60, 120, 42, 0], sp: [[22, 64, 5.5], [98, 72, 4.5]], z: [93, 52],
  },
  slantle: {
    k: ['#2A9DB0', '#D6F4F5', YEL], sh: 28,
    back: [['H', ['c', 73, 47, 5.5, 2]], ['S', 2, ['H', ['c', 76, 38, 3.6, 2]]]],
    tail: [['t', 'M82 128C91 132 99 129 99 120', 5, 0], ['c', 99, 119, 4.5, 2]],
    arms: [[39, 100, -1], [82, 101, 1]],
    body: [['p', 'M36 121H80A5.5 5.5 0 0 1 80 132H36A5.5 5.5 0 0 1 36 121Z', 3],
      ['e', 58, 118, 19, 5.5, 1],
      ['p', 'M71 51C82 64 87 84 83 100C80 112 70 118 59 118C47 118 38 111 37 99C36 84 52 62 71 51Z', 0],
      ['k', 'M61 65L69 74', 2.6, 8]],
    pat: [['c', 47, 76, 1.9, 3, 0], ['c', 52, 70, 1.6, 3, 0], ['c', 77, 78, 1.9, 3, 0]],
    mark: [['sp', 59.5, 111, 3.6, 7]],
    eyes: [[52, 89, 6.5], [68, 91, 6.5]], mouth: [60.5, 101.5, 4.5], cheeks: [[44, 98, 3.5], [77, 101, 3.5]],
    hat: [71, 60, 28, 13], neck: [58, 116, 32, 0], sp: [[34, 64, 5.5], [98, 60, 4.5]], z: [93, 42],
  },
  zoomra: {
    k: ['#3CC6B4', '#DCF8F1', CORAL], sh: 44, egg: 0.53,
    back: [['A', ['k', 'M3 106h8M1 115h9M5 124h7', 2.6, '#6FD3C6']],
      ['R', 29, 105, [0, 26, -4, 0], ['p', 'M26 110C15 108 7 100 4 89C13 93 21 96 31 99Z', 0],
        ['S', 3, ['p', 'M14.5 98.5C10 96 6.5 93 4 89C9 91 13 93 18.5 95Z', 2]]],
      ['H', ['k', 'M87 77L85 67M96 74V63M105 77L107 67', 2.6, 8], ['c', 85, 66, 3, 7, 2.5], ['c', 96, 62, 3.4, 7, 2.5],
        ['c', 107, 66, 3, 7, 2.5]],
      ['S', 2, ['H', ['c', 90.5, 72, 2.3, 2, 2.2], ['c', 101.5, 72, 2.3, 2, 2.2]]]],
    feet: [[35, 129, 6.5, 4.5], [51, 130, 6.5, 4.5], [74, 130, 6.5, 4.5], [90, 129, 6.5, 4.5]],
    body: [['p', 'M18 112C18 101 28 95 42 95H68C74 81 84 73 95 74C106 75 111 88 109 101C107 115 98 125 86 125H30C22 125 18 119 18 112Z', 0],
      ['k', 'M31 118H74', 5, 1]],
    pat: [['c', 33, 103, 2.5, 3, 0], ['c', 45, 101, 2, 3, 0], ['c', 57, 103, 2.5, 3, 0]],
    mark: [['k', 'M40 108.5H62', 3, 6]],
    eyes: [[88, 90, 6], [101, 90, 6]], mouth: [94.5, 101, 4], cheeks: [[80.5, 98, 3], [106.5, 98, 2.6]],
    hat: [96, 78, 28, 5], neck: [77, 107, 24, 74], sp: [[68, 72, 5.5], [114, 60, 4.5]], z: [60, 70],
  },
  kingle: {
    k: ['#0F8A8A', MINT, YEL], sh: 46,
    back: [['H', ['c', 60, 62, 8.5, 0], ['t', 'M60 55V40M53.5 46H66.5', 3.5, 7]],
      ['S', 2, ['H', ['c', 45, 67, 4, 7], ['c', 75, 67, 4, 7]]]],
    tail: [['t', 'M99 127C106 131 112 128 112 120', 5, 0], ['c', 112, 119, 4.5, 2]],
    feet: [[42, 130, 10, 4.5], [78, 130, 10, 4.5]],
    arms: [[19, 102, -1], [101, 102, 1]],
    body: [['p', 'M16 122C14 96 28 62 60 62C92 62 106 96 104 122C104 128 100 131 95 131H25C20 131 16 128 16 122Z', 0],
      ['e', 60, 120, 21, 9, 1, 0]],
    front: [['p', 'M60 97C55 93 48 95.5 45 101C51 102.5 56 101.5 60 98.5C64 101.5 69 102.5 75 101C72 95.5 65 93 60 97Z', 1, 2.5]],
    pat: [['c', 27, 110, 2.5, 3, 0], ['c', 33, 119, 2, 3, 0], ['c', 93, 110, 2.5, 3, 0], ['c', 87, 119, 2, 3, 0]],
    mark: [['p', 'M60 114.5l4.5 5.5l-4.5 5.5l-4.5 -5.5Z', 6, 2]],
    eyes: [[45, 85, 6.5], [75, 85, 6.5]], mouth: [60, 105, 5], cheeks: [[33, 96, 4.5], [87, 96, 4.5]],
    hat: [60, 68, 42, 0], neck: [60, 115, 74, 0], sp: [[18, 64, 5.5], [102, 54, 4.5]], z: [92, 52],
  },
  blinkle: {
    k: ['#A6EBDC', '#EFFDF9', CORAL], sh: 30,
    back: [['H', ['t', 'M60 62C59 51 63 43 71 45', 2.5, 0], ['c', 73, 46, 4.6, 7]],
      ['S', 2, ['H', ['t', 'M59 62C57 54 53 50 48 53', 2.5, 0], ['c', 46.5, 54, 3.6, 7]]]],
    tail: [['t', 'M80 126C90 132 101 130 102 122', 5, 0], ['c', 102, 121, 4.5, 2]],
    feet: [[49, 130, 8, 4.5], [71, 130, 8, 4.5]],
    arms: [[33, 103, -1], [87, 103, 1]],
    body: [['p', 'M60 56C68 64 88 80 88 104C88 121 76 131 60 131C44 131 32 121 32 104C32 80 52 64 60 56Z', 0]],
    pat: [['c', 43, 84, 1.9, 3, 0], ['c', 48, 77, 1.6, 3, 0], ['c', 77, 84, 1.9, 3, 0]],
    
    eyes: [[60, 94, 15, { iris: TEAL, lash: 4 }]], mouth: [60, 115.5, 5], cheeks: [[40, 112, 4], [80, 112, 4]],
    hat: [60, 69, 30, 0], neck: [60, 124, 42, 0], sp: [[26, 74, 5.5], [95, 66, 4.5]], z: [86, 52],
  },
  fuzzbrush: {
    k: ['#58CDBD', '#E2F9F4', CORAL], sh: 33,
    back: [['S', 2, ['p', 'M33 80V62q3.5 -6 7 0V80Z', 9], ['p', 'M80 80V62q3.5 -6 7 0V80Z', 9]],
      ['p', 'M40 78V51q4 -7 8 0q4 -7 8 0q4 -7 8 0q4 -7 8 0q4 -7 8 0V78Z', 4],
      ['p', 'M48 52q4 -7 8 0V76H48ZM64 52q4 -7 8 0V76H64Z', 9, 0],
      ['k', 'M48 52V74M56 52V74M64 52V74M72 52V74', 1.8, '#5FBFB5'],
      ['p', 'M40 78V51q4 -7 8 0q4 -7 8 0q4 -7 8 0q4 -7 8 0q4 -7 8 0V78Z', 'none'],
      ['S', 4, ['k', 'M43.5 60H76.5', 3.4, 6]]],
    tail: [['t', 'M86 125C95 130 103 127 103 120', 4, 0], ['fz', 103, 117, 6.5, 6.5, 9, 1.6, 2]],
    feet: [[48, 130, 9, 4.5], [72, 130, 9, 4.5]],
    arms: [[31, 101, -1], [89, 101, 1]],
    body: [['fz', 60, 101, 29, 30, 26, 2.4, 0]],
    pat: [['c', 91, 62, 3.6, 4, 2], ['c', 97, 53, 2.3, 4, 2], ['c', 26, 68, 2.6, 4, 2]],
    eyes: [[50, 93, 7], [70, 93, 7]], mouth: [60, 104, 6.5, 'g'], cheeks: [[39, 104, 4], [81, 104, 4]],
    hat: [60, 51, 40, 0], neck: [60, 119, 52, 0], sp: [[9.5, 95, 5], [103, 38, 4.5]], z: [94, 42],
  },
  tootle: {
    k: ['#1E9AA6', MINT, YEL], sh: 34,
    back: [['c', 41, 69, 7.5, 0], ['c', 41, 69, 3.4, 6, 0], ['c', 79, 69, 7.5, 0], ['c', 79, 69, 3.4, 6, 0],
      ['S', 2, ['H', ['p', 'M56 64C54 56 58 50 65 51C62 54 62 58 63 64Z', 0]]]],
    tail: [['t', 'M33 126C24 131 16 128 16 120', 5, 0], ['c', 16, 119, 4.5, 2]],
    feet: [[46, 130, 9, 4.5], [74, 130, 9, 4.5]],
    arms: [[30, 104, -1], [90, 106, 1]],
    body: [['p', 'M60 61C77 61 86 76 85 90C92 100 94 112 90 122C88 128 82 131 74 131H46C38 131 32 128 30 122C26 112 28 100 35 90' +
      'C34 76 43 61 60 61Z', 0],
    ['e', 58, 121, 15, 7, 1, 0]],
    front: [['p', 'M57 91C71 93 84 86 90.5 71.5L107.5 88.5C94 100 76 105 57 104C51.5 103 51.5 92 57 91Z', 0],
      ['e', 55.5, 97.5, 4.2, 5.2, 0, 0], ['e', 99, 80, 12.5, 5, 7, 3, 45], ['e', 99, 80, 7.5, 2.3, '#F2884B', 0, 45],
      ['S', 1, ['c', 68, 93.5, 2.2, 1, 2], ['c', 75, 91, 2.2, 1, 2], ['c', 82, 87, 2.2, 1, 2]]],
    mark: [['c', 55.5, 123, 2.5, 8, 0], ['k', 'M57.6 123V115l5 -1.5', 2, 8]],
    eyes: [[49, 80, 6.5], [67, 78.5, 6.5]], mouth: [51, 111, 4.5], cheeks: [[38, 100, 4], [82, 111, 3.6]],
    hat: [60, 67, 34, 0], neck: [60, 121, 54, 0], sp: [[15, 71, 5.5], [112, 60, 4.5]], z: [92, 50],
  },
  mossle: {
    k: ['#52C49D', '#DDF8EA', CORAL], sh: 42,
    back: [['H', ['t', 'M63 78V61', 1.8, '#9BE8B0'], ['p', 'M63 63C71 61 80 54 82 46C73 45 65 52 63 63Z', '#9BE8B0'],
      ['k', 'M66 60L76 50', 1.8, '#2E9E7A']],
    ['S', 2, ['H', ['p', 'M63 63C56 61 50 53 49 46C57 46 63 53 63 63Z', '#9BE8B0'], ['k', 'M61 60L54 51', 1.8, '#2E9E7A']]]],
    tail: [['p', 'M95 128C100 120 109 118 116 121C113 128 104 132 95 128Z', '#9BE8B0'], ['k', 'M99 127C104 124 108 123 112 122.5', 1.8, '#2E9E7A']],
    feet: [[46, 130, 9, 4.5], [76, 130, 9, 4.5]],
    arms: [[22, 106, -1], [98, 106, 1]],
    body: [['p', 'M21 121C16 110 21 98 32 96C29 84 40 75 52 79C56 69 72 69 76 79C88 75 97 86 93 96C103 99 105 111 99 121' +
      'C98 127 93 131 87 131H33C27 131 22 127 21 121Z', 0]],
    pat: [['k', 'M29 106q2 3 4 0M84 88q2 3 4 0M38 89q2 3 4 0M89 116q2 3 4 0M61 80q2 3 4 0M30 121q2 3 4 0', 2.2, 3]],
    mark: [['c', 84, 78, 3, 6, 0], ['c', 90, 82.5, 3, 6, 0], ['c', 87.5, 89.5, 3, 6, 0], ['c', 80.5, 89.5, 3, 6, 0],
      ['c', 78, 82.5, 3, 6, 0], ['c', 84, 84.5, 2.6, 7, 0]],
    eyes: [[50, 102, 7], [72, 102, 7]], mouth: [61, 113, 5], cheeks: [[39, 110, 4], [83, 110, 4]],
    hat: [62, 77, 36, 0], neck: [60, 123, 62, 0], sp: [[17, 86, 5.5], [101, 68, 4.5]], z: [94, 58],
  },
  pagewig: {
    k: ['#3FB4B8', '#D6F5F2', CORAL], sh: 32,
    back: [['R', 39, 86, [-15, -3, -52, 0], ['p', 'M41 87V56H24L17 63V87Z', 5], ['p', 'M24 56V63H17Z', '#E9DDB9', 2.5],
      ['k', 'M35 68H25M35 74H22M35 80H22', 2, '#8CCFC8']],
    ['R', 81, 86, [15, 3, 52, 0], ['p', 'M79 87V56H96L103 63V87Z', 5], ['p', 'M96 56V63H103Z', '#E9DDB9', 2.5],
      ['k', 'M85 68H95M85 74H98M85 80H98', 2, '#8CCFC8'], ['S', 4, ['p', 'M95 86V98L98 95L101 98V86Z', 6, 2.2]]],
    ['S', 2, ['H', ['p', 'M55 67C54 59 59 54 66 56C62 58 62 62 63 67Z', 0]]]],
    tail: [['t', 'M82 126C91 132 99 129 99 121', 5, 0], ['c', 99, 120, 4.5, 2]],
    feet: [[48, 130, 9, 4.5], [72, 130, 9, 4.5]],
    arms: [[37, 103, -1], [83, 103, 1]],
    body: [['p', 'M36 82C36 71 44 65 60 65C76 65 84 71 84 82V118C84 126 78 131 70 131H50C42 131 36 126 36 118Z', 0],
      ['p', 'M49 129.5V121Q49 114 56 114H64Q71 114 71 121V129.5Z', 1, 0]],
    front: [['k', 'M40.5 90a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0 -19 0M60.5 90a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0 -19 0', 2.4, CORAL]],
    pat: [['k', 'M54 120H66M54 125H62', 2, '#8CCFC8']],
    eyes: [[50, 90, 6], [70, 90, 6]], mouth: [60, 105, 5], cheeks: [[42, 102, 3.2], [78, 102, 3.2]],
    hat: [60, 70, 40, 0], neck: [60, 113.5, 42, 0], sp: [[12, 104, 5], [108, 108, 4.5]], z: [96, 42],
  },
  snoozle: {
    k: ['#44A3B5', '#D5F1F2', '#FFE08A'], sh: 46,
    back: [['H', ['t', 'M66 84C70 71 84 70 88 80', 2.5, 0], ['c', 88.5, 82, 4.6, 2]],
      ['S', 2, ['H', ['t', 'M56 84C54 76 48 74 44 78', 2.5, 0], ['c', 43, 79.5, 3.6, 2]]]],
    tail: [['t', 'M99 127C106 131 112 128 112 121', 5, 0], ['c', 112, 120, 4.5, 2]],
    feet: [[40, 130, 10, 4.5], [80, 130, 10, 4.5]],
    arms: [],
    body: [['p', 'M15 120C15 100 33 81 60 81C87 81 105 100 105 120C105 127 99 131 91 131H29C21 131 15 127 15 120Z', 0],
      ['e', 60, 123, 20, 7.5, 1, 0]],
    pat: [['sp', 27, 104, 3.2, 2], ['sp', 93, 102, 2.8, 2], ['sp', 84, 91, 2.2, 2]],
    mark: [['p', 'M62.5 86A5 5 0 1 0 65.5 95A4 4 0 1 1 62.5 86Z', 2, 0]],
    front: [['R', 36, 89, [-152, -62, -156, 0], ['ear', 36, 89, 33, 15, 1, 9]],
      ['R', 84, 89, [152, 62, 156, 0], ['ear', 84, 89, 33, 15, 1, 9]]],
    eyes: [[48, 104, 8, { lid: 1 }], [72, 104, 8, { lid: 1 }]], mouth: [60, 114.5, 4.5], cheeks: [[38, 115, 3.6], [82, 115, 3.6]],
    hat: [60, 87, 44, 0], neck: [60, 125, 76, 0], sp: [[29, 58, 5.5], [101, 54, 4.5]], z: [100, 62],
  },
};

// ---------- hats ----------
// Drawn around (0, 0): the middle of the hat's lower edge. 40 units wide, growing upwards.
const HATS = {
  crown: [['p', 'M-17 0L-20 -18L-10 -9L0 -22L10 -9L20 -18L17 0Q0 5 -17 0Z', YEL],
    ['c', -20, -18, 2.6, CORAL, 2.2], ['c', 0, -22, 2.6, CORAL, 2.2], ['c', 20, -18, 2.6, CORAL, 2.2],
    ['k', 'M-15.5 -4.5Q0 0 15.5 -4.5', 1.8, '#E0A31A'], ['c', 0, -6.5, 2.6, CORAL, 2]],
  wizard: [['e', 0, -1, 22, 5.5, '#5B4BA8'],
    ['p', 'M-14 -3C-10 -16 -6 -30 5 -41C8 -37 5 -33 9 -29C12 -20 14 -11 15 -3Q0 3 -14 -3Z', '#6E5CC2'],
    ['k', 'M-12.5 -7.5Q0 -2.5 13.5 -7.5', 3, YEL], ['sp', 1, -18, 4.2, YEL], ['c', -5, -12, 1.4, YEL, 0], ['c', 6, -27, 1.3, YEL, 0]],
  knight: [['p', 'M2 -17C0 -30 10 -35 18 -28C13 -27 10 -22 9 -16Z', CORAL],
    ['p', 'M-18 -1C-19 -26 19 -26 18 -1Q0 4 -18 -1Z', '#C9D6DD'],
    ['k', 'M-10 -13C-6 -17 -2 -18 2 -18', 2.2, '#EEF4F6'],
    ['p', 'M-19 -6Q0 -1 19 -6V-1Q0 5 -19 -1Z', '#93A9B6'],
    ['c', -11, -1.6, 1.3, '#EEF4F6', 0], ['c', 0, 0.2, 1.3, '#EEF4F6', 0], ['c', 11, -1.6, 1.3, '#EEF4F6', 0]],
  pirate: [['p', 'M-25 -1C-17 -8 -13 -22 0 -23C13 -22 17 -8 25 -1Q0 6 -25 -1Z', '#2B3A4A'],
    ['k', 'M-17.5 -5C-12 -14 -8 -18 0 -18.5C8 -18 12 -14 17.5 -5', 1.8, CREAM],
    ['c', 0, -9, 4.4, GOLD, 2, GOLD_D], ['k', 'M-2.2 -9l1.7 1.8l2.8 -3.4', 1.5, GOLD_D]],
  party: [['p', 'M-12 -1L-1.5 -33Q0 -36 1.5 -33L12 -1Q0 4 -12 -1Z', CORAL],
    ['p', 'M-9.2 -8L7 -14L5 -20L-7 -14Z', YEL, 0], ['p', 'M-4.9 -20L2.8 -26L1.2 -31L-2.8 -26Z', YEL, 0],
    ['p', 'M-12 -1L-1.5 -33Q0 -36 1.5 -33L12 -1Q0 4 -12 -1Z', 'none'],
    ['c', 0, -36, 4.6, YEL]],
};

// The scarf follows the monster's width, so it is drawn from the neck point rather than scaled.
function scarf(x, y, w, rot, main = TEAL, trim = CREAM) {
  const h = w / 2, d = `M${f(-h)} -1Q0 5 ${f(h)} -1`, kx = f(-h * 0.45), long = Math.max(6, Math.min(15, 131 - y)), td = `M${kx} 3l${f(-long / 6)} ${f(long)}`;
  const dash = ' stroke-dasharray="3.5 6" stroke-linecap="butt"';
  return G(`translate(${x} ${y})${rot ? ` rotate(${rot})` : ''}`,
    T(td, 6.5, main) + `<path d="M${kx} 7l${f(-long / 7.5)} ${f(long - 3)}" stroke="${trim}" stroke-width="6.5"${dash}/>` +
    T(d, 7.5, main) + `<path d="${d}" stroke="${trim}" stroke-width="7.5"${dash}/>` +
    Ci(+kx, 2.6, 4.6, main));
}

// ---------- drawing a monster ----------

function makeCtx(def, stage, mood, hat, paint) {
  const [b, l, a] = own(PAINTS, paint) || def.k;
  return { k: [b, l, a, mix(b, O, 0.3), WHITE, CREAM, CORAL, YEL, O, mix(b, WHITE, 0.45)], stage, mood, hat,
    topHat: hat && hat !== 'scarf' };
}

function node(n, C) {
  const col = (v) => (typeof v === 'number' ? C.k[v] : v);
  const all = (from) => n.slice(from).map((m) => node(m, C)).join('');
  switch (n[0]) {
    case 'p': return P(n[1], col(n[2]), n[3] === undefined ? 3 : n[3]);
    case 'c': return Ci(n[1], n[2], n[3], col(n[4]), n[5] === undefined ? 3 : n[5]);
    case 'e': return El(n[1], n[2], n[3], n[4], col(n[5]), n[6] === undefined ? 3 : n[6], n[7] || 0);
    case 't': return T(n[1], n[2], col(n[3]));
    case 'k': return K(n[1], n[2], col(n[3] === undefined ? 8 : n[3]));
    case 'sp': return P(spark(n[1], n[2], n[3]), col(n[4]), 0);
    case 'fz': return P(fuzz(n[1], n[2], n[3], n[4], n[5], n[6]), col(n[7]), 3);
    case 'ear': {
      const [, x, y, L, W, round, fill] = n, h = W / 2;
      const d = round
        ? `M${x - h} ${y}C${f(x - W * 0.78)} ${f(y - L * 0.5)} ${f(x - W * 0.62)} ${y - L} ${x} ${y - L}` +
          `C${f(x + W * 0.62)} ${y - L} ${f(x + W * 0.78)} ${f(y - L * 0.5)} ${x + h} ${y}Z`
        : `M${x - h} ${y}C${f(x - W * 0.8)} ${f(y - L * 0.5)} ${f(x - W * 0.2)} ${f(y - L * 0.86)} ${x} ${y - L}` +
          `C${f(x + W * 0.2)} ${f(y - L * 0.86)} ${f(x + W * 0.8)} ${f(y - L * 0.5)} ${x + h} ${y}Z`;
      const s = 0.5, py = y - L * 0.36;
      return P(d, C.k[fill || 0]) + `<path d="${d}" fill="${round ? C.k[fill ? 0 : 9] : CORAL}" transform="translate(${f(x * (1 - s))} ${f(py * (1 - s))}) scale(${s})"/>`;
    }
    case 'R': {
      const a = n[3], deg = (C.mood === 'cheer' ? a[1] : C.mood === 'asleep' ? a[2] : a[0]) + (C.topHat ? a[3] : 0);
      return G(`rotate(${deg} ${n[1]} ${n[2]})`, all(4));
    }
    case 'H': return C.topHat ? '' : all(1);
    case 'S': return C.stage >= n[1] ? all(2) : '';
    case 'A': return C.mood === 'asleep' ? '' : all(1);
    default: return '';
  }
}

function eye(e, C, cx) {
  const [x, y, r, o = {}] = e, m = C.mood;
  const lash = o.lash && C.stage >= o.lash
    ? K([-128, -90, -52].map((a) => { const c = Math.cos(a * Math.PI / 180), q = Math.sin(a * Math.PI / 180);
      return `M${f(x + c * (r + 1.5))} ${f(y + q * (r + 1.5))}L${f(x + c * (r + 6.5))} ${f(y + q * (r + 6.5))}`; }).join(''), 2.6) : '';
  if (m === 'asleep' && o.iris) {
    return Ci(x, y, r, mix(C.k[0], O, 0.14), 2.5) + K(`M${f(x - r * 0.7)} ${f(y + r * 0.05)}Q${x} ${f(y + r * 0.8)} ${f(x + r * 0.7)} ${f(y + r * 0.05)}`, 3) +
      K(`M${f(x - r * 0.5)} ${f(y + r * 0.42)}l-2.4 3.4M${x} ${f(y + r * 0.56)}v4M${f(x + r * 0.5)} ${f(y + r * 0.42)}l2.4 3.4`, 2.2);
  }
  if (m === 'asleep') return K(`M${f(x - r * 0.85)} ${y}Q${x} ${f(y + r * 1.1)} ${f(x + r * 0.85)} ${y}`, 3);
  if (m === 'rest') return K(`M${f(x - r * 0.85)} ${f(y + r * 0.35)}Q${x} ${f(y - r * 0.9)} ${f(x + r * 0.85)} ${f(y + r * 0.35)}`, 3);
  const side = x < cx - 1 ? 1 : x > cx + 1 ? -1 : 0, px = x + side * r * 0.14, py = y + r * 0.06;
  const pr = r * (o.iris ? 0.36 : m === 'cheer' ? 0.6 : 0.54);
  let s = lash + Ci(x, y, r, WHITE, 2.5);
  if (o.iris) s += Ci(px, py, r * 0.64, o.iris, 0);
  s += Ci(px, py, pr, O, 0) + Ci(px - pr * 0.36, py - pr * 0.42, pr * (o.iris ? 0.5 : 0.34), WHITE, 0);
  if (m === 'cheer') s += Ci(px + pr * 0.42, py + pr * 0.38, pr * 0.17, WHITE, 0);
  if (o.lid && m !== 'cheer') s += P(`M${x - r} ${f(y - r * 0.08)}A${r} ${r} 0 0 1 ${x + r} ${f(y - r * 0.08)}Z`, C.k[3], 2.5);
  return s;
}

function mouth(mo, C) {
  const [x, y, w, kind] = mo, m = C.mood;
  if (m === 'asleep') return K(`M${f(x - w * 0.5)} ${f(y + 0.5)}Q${x} ${f(y + w * 0.55)} ${f(x + w * 0.5)} ${f(y + 0.5)}`, 2.6);
  if (kind === 'g' && m !== 'hungry') {
    if (m === 'cheer') {
      return P(`M${x - w} ${y - 1}Q${x} ${f(y + w * 1.9)} ${x + w} ${y - 1}Z`, '#0A3A40', 2.5) +
        P(`M${f(x - w * 0.72)} ${y}H${f(x + w * 0.72)}L${f(x + w * 0.6)} ${f(y + w * 0.36)}H${f(x - w * 0.6)}Z`, WHITE, 0) +
        El(x, y + w * 0.6, w * 0.4, w * 0.2, CORAL, 0);
    }
    return P(`M${f(x - 2.4)} ${f(y + w * 0.4)}h4.8v3.4q0 1.8 -2.4 1.8t-2.4 -1.8Z`, WHITE, 1.8) +
      K(`M${x - w} ${y}Q${x} ${f(y + w * 0.95)} ${x + w} ${y}`, 2.8);
  }
  if (m === 'hungry') {
    // a small round "ooh" with the tongue showing: hoping for a snack, not sad
    return El(x, y + w * 0.55, w * 0.62, w * 0.72, '#0A3A40', 2.5) + El(x, y + w * 0.92, w * 0.36, w * 0.26, CORAL, 0);
  }
  if (m === 'cheer') {
    return P(`M${x - w} ${y - 1}Q${x} ${f(y + w * 2)} ${x + w} ${y - 1}Z`, '#0A3A40', 2.5) + El(x, y + w * 0.6, w * 0.44, w * 0.24, CORAL, 0);
  }
  return K(`M${x - w} ${y}Q${x} ${f(y + w * 0.95)} ${x + w} ${y}`, 2.8);
}

const reach = (C) => (C.mood === 'cheer' ? [9, -13] : C.mood === 'asleep' ? [5.5, 9] : [8.5, 8]);

// ---------- clothes ----------

const FEET = [[48, 129.5, 9, 4.5], [72, 129.5, 9, 4.5]];                 // for the two that stand on a base

/** Sleeves and gloves go behind the body, with the arms. */
function sleeves(def, C, top, hands) {
  const [dx, dy] = reach(C);
  let s = '';
  for (const [x, y, side] of def.arms || []) {
    const to = top && top.coat ? 0.8 : 0.5;
    if (top) s += T(`M${x} ${y}L${f(x + side * dx * to)} ${f(y + dy * to)}`, 7.5, top.k[0]);
    if (hands) s += glove(x + side * dx * 1.25, y + dy * 1.25, side, hands);
  }
  return s;
}
function glove(x, y, side, g) {
  return Ci(x - side * 3.6, y - 1.5, 2.6, g.k[0], 2.4) + (g.mitten ? El(x, y, 5.4, 6.2, g.k[0], 2.6) + Ci(x, y + 0.5, 1.7, g.k[1], 0)
    : El(x, y, 5.2, 5.6, g.k[0], 2.6) + K(`M${f(x - 1.6)} ${f(y + 1)}v3M${f(x + 1.6)} ${f(y + 1)}v3`, 1.5, g.k[1]));
}

/** A T-shirt or a coat. The neckline dips under the face, so nothing of the face is covered. */
function topOf(def, id, t) {
  const rows = SIDES[id], [ys, l0, r0] = rows[0], hem = rows[rows.length - 1][0], [mx, my, mw] = def.mouth, grow = t.coat ? 1.4 : 0.4;
  const ch = def.cheeks, side = id === 'zoomra';
  const a = side ? 40 : Math.max(l0 + 3, ch[0][0] - 6), b = side ? 58 : Math.min(r0 - 3, ch[1][0] + 6);
  const deep = side ? ys + 4 : Math.min(hem - 4, Math.max(ys + 5, my + mw + 4)), cy = ys + (deep - ys) / 0.75;
  const left = rows.map((q) => [q[1] - grow, q[0]]), right = rows.map((q) => [q[2] + grow, q[0]]);
  const smooth = (p) => p.slice(1).map((q, i) => { const o = p[i], h = (q[1] - o[1]) / 2; return `C${f(o[0])} ${f(o[1] + h)} ${f(q[0])} ${f(q[1] - h)} ${f(q[0])} ${f(q[1])}`; }).join('');
  const neck = `M${f(a)} ${ys}C${f(a)} ${f(cy)} ${f(b)} ${f(cy)} ${f(b)} ${ys}`;
  const down = [...left].reverse(), hemL = left[left.length - 1], hemR = right[right.length - 1];
  const under = `Q${f((hemL[0] + hemR[0]) / 2)} ${f(hem + 4)} ${f(hemL[0])} ${hem}`;
  const mid = side ? 47 : mx, low = (deep + hem + 2) / 2;
  let s = P(`${neck}L${f(right[0][0])} ${ys}${smooth(right)}${under}${smooth(down)}Z`, t.k[0], 2.8);
  const at = (y) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < y) i += 1; const p = rows[i - 1], q = rows[i], u = (y - p[0]) / (q[0] - p[0]); return [p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]; };
  if (t.stripes) {
    let d = '';
    for (let y = ys + 5; y < hem - 1; y += 6.5) {
      const [l, r] = at(y), u = (y - ys) / (cy - ys);
      if (y < deep + 1.5) {
        const v = (1 - Math.sqrt(Math.max(0, 1 - 4 * u / 3))) / 2, x = (b - a) * (3 * v * v - 2 * v * v * v);
        if (a + x - l > 4) d += `M${f(l + 2)} ${f(y)}L${f(a + x - 2)} ${f(y)}`;
        if (r - b + x > 4) d += `M${f(b - x + 2)} ${f(y)}L${f(r - 2)} ${f(y)}`;
      } else d += `M${f(l + 2)} ${f(y)}Q${f((l + r) / 2)} ${f(y + 2)} ${f(r - 2)} ${f(y)}`;
    }
    s += `<path d="${d}" stroke="${t.k[1]}" stroke-width="3" stroke-linecap="butt"/>`;
  }
  if (t.stars) {
    s += P(starPath(mid, low, Math.max(3.4, Math.min(6.5, (hem - deep) / 2)), Math.max(1.5, Math.min(2.9, (hem - deep) / 4.4))), t.k[1], 0);
    for (const y of [ys + 9, ys + 19]) {
      if (y >= hem - 3) continue;
      const [l, r] = at(y);
      if (a - l > 9 && !side) s += P(starPath(l + 6, y, 3.4, 1.5) + starPath(r - 6, y, 3.4, 1.5), t.k[1], 0);
    }
  }
  if (t.coat) {
    s += K(`M${f(mid)} ${f(deep)}V${f(hem + 1.6)}`, 2.2, t.fluffy ? O : t.k[1]);
    if (hem - deep > 8) for (const y of [deep + 4, hem - 2.5]) s += Ci(mid + 4, y, 1.6, t.k[1], t.fluffy ? 1.2 : 0);
    if (t.fluffy) s += T(neck, 3.6, t.k[1]) + T(`M${f(hemL[0] + 1)} ${hem}Q${f((hemL[0] + hemR[0]) / 2)} ${f(hem + 4)} ${f(hemR[0] - 1)} ${hem}`, 2.6, t.k[1]);
    else s += K(neck, 3, t.k[1]);
  } else s += K(neck, 2.6, t.k[1]);
  return s;
}

/** Socks and shoes stand in front of the body, so they can be seen on every monster. */
function footwear(def, id, socks, shoes) {
  let s = '';
  const feet = def.feet || FEET;
  for (const [i, [x, y, rx]] of feet.entries()) {
    const w = Math.min(rx, 9), out = id === 'zoomra' ? 1 : x < 60 ? -1 : 1, h = w * 0.62;
    if (socks) {
      s += P(`M${f(x - h)} ${f(y - 11)}H${f(x + h)}V${f(y + 2)}H${f(x - h)}Z`, socks.k[0], 2.4) + (shoes ? '' : El(x + out * 1.5, y, w + 0.5, 4.8, socks.k[0], 2.6)) +
        `<path d="M${f(x - h + 1.2)} ${f(y - 7.6)}H${f(x + h - 1.2)}M${f(x - h + 1.2)} ${f(y - 3)}H${f(x + h - 1.2)}" stroke="${socks.k[1]}" stroke-width="2.4" stroke-linecap="butt"/>`;
    }
    if (shoes) {
      const heel = f(x - out * (w * 0.7)), toe = f(x + out * (w + 2.5)), top = shoes.boot ? y - 9 : y - 4.5, front = f(x + out * w * 0.45);
      s += P(`M${heel} ${f(top)}L${front} ${f(top)}L${front} ${f(y - 2.5)}Q${toe} ${f(y - 2.5)} ${toe} ${f(y + 3.4)}H${heel}Z`, shoes.k[0], 2.6) +
        (shoes.boot ? K(`M${heel} ${f(top + 2.4)}H${front}`, 2, shoes.k[1]) : K(`M${heel} ${f(y + 2.4)}H${toe}`, 2.2, shoes.k[1]) + K(`M${f(x)} ${f(y - 2.6)}l${f(out * 2.6)} 2.4`, 1.7, shoes.k[1]));
    }
    if (id === 'zoomra' && i === 1) break;                              // its front feet are its hands
  }
  return s;
}

function arm(a, C) {
  const [x, y, s] = a, [dx, dy] = reach(C);
  return T(`M${x} ${y}L${x + s * dx} ${y + dy}`, 5.5, C.k[0]);
}

// Things to wear besides a hat. Glasses follow the eyes, the bow tie sits at the neck, the cape hangs behind.
function wearExtra(def, extra) {
  if (extra === 'glasses' || extra === 'shades') {
    const dark = extra === 'shades', e = def.eyes, r = (q) => q[2] * (e.length === 1 ? 1.16 : 1.3);
    let s = '';
    if (e.length > 1) s += K(`M${f(e[0][0] + r(e[0]) - 1)} ${e[0][1]}Q${f((e[0][0] + e[1][0]) / 2)} ${f(e[0][1] - 3)} ${f(e[1][0] - r(e[1]) + 1)} ${e[1][1]}`, 2.8, dark ? '#16222B' : CORAL);
    for (const q of e) {
      s += dark
        ? P(`M${f(q[0] - r(q))} ${f(q[1] - r(q) * 0.72)}H${f(q[0] + r(q))}V${f(q[1])}Q${f(q[0] + r(q))} ${f(q[1] + r(q))} ${f(q[0])} ${f(q[1] + r(q))}Q${f(q[0] - r(q))} ${f(q[1] + r(q))} ${f(q[0] - r(q))} ${f(q[1])}Z`, '#22323D', 2.4, '#16222B') +
          K(`M${f(q[0] - r(q) * 0.5)} ${f(q[1] - r(q) * 0.3)}l${f(r(q) * 0.42)} ${f(r(q) * 0.5)}`, 2, '#8FB4C6')
        : `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(r(q))}" fill="#FFFFFF" fill-opacity=".18" stroke="${CORAL}" stroke-width="2.8"/>`;
    }
    return s;
  }
  if (extra === 'bow') {
    const [x, y, , rot] = def.neck;
    return G(`translate(${x} ${y + 1})${rot ? ` rotate(${rot})` : ''}`,
      P('M0 0L-11 -6.5Q-13 0 -11 6.5Z', '#F0476B', 2.4) + P('M0 0L11 -6.5Q13 0 11 6.5Z', '#F0476B', 2.4) + Ci(0, 0, 3.3, YEL, 2.2));
  }
  return '';
}

function cape(def) {
  const xs = def.eyes.map((q) => q[0]), y0 = def.eyes[0][1] + 6, half = Math.min(44, def.sh + 7), cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const mid = (cx + 60) / 2;
  return P(`M${f(mid - half * 0.62)} ${y0}Q${f(60 - half * 1.18)} ${f(y0 + 28)} ${f(60 - half * 1.22)} 129Q${f(60 - half * 0.8)} 122 ${f(60 - half * 0.42)} 130Q60 123 ${f(60 + half * 0.42)} 130` +
    `Q${f(60 + half * 0.8)} 122 ${f(60 + half * 1.22)} 129Q${f(60 + half * 1.18)} ${f(y0 + 28)} ${f(mid + half * 0.62)} ${y0}Z`, '#E8475F') +
    K(`M${f(60 - half * 1.02)} 116Q${f(60 - half * 0.98)} ${f(y0 + 40)} ${f(60 - half * 0.86)} ${f(y0 + 28)}M${f(60 + half * 1.02)} 116Q${f(60 + half * 0.98)} ${f(y0 + 40)} ${f(60 + half * 0.86)} ${f(y0 + 28)}`, 2.2, '#B92B45');
}

function wearHat(def, hat) {
  if (hat === 'scarf') return scarf(...def.neck);
  const h = own(HATS, hat);
  if (!h) return '';
  const [x, y, w, rot] = def.hat, C = { k: [], topHat: 0 };
  return G(`translate(${x} ${y})${rot ? ` rotate(${rot})` : ''} scale(${f(w / 40 * 100) / 100})`, h.map((n) => node(n, C)).join(''));
}

/** A short name for a piece of markup, the same every time: the ids of its light and its mask. Two equal pictures on a page share them. */
function nameOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/**
 * A drawing with light on it, so that it looks round: a soft glow where the light falls (upper left, at lx ly), a shade
 * on the side away from it, and a small glint. All of it lies only on the drawing itself: its own shape, in white, is the
 * mask. No filters, so it is quick on an old tablet too.
 */
function lit(markup, lx, ly, r) {
  const id = nameOf(markup + f(lx) + f(ly));
  const white = markup.replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="#fff"');
  return markup
    + `<defs><mask id="lm${id}" maskUnits="userSpaceOnUse" x="0" y="-20" width="120" height="180">${white}</mask>`
    + `<radialGradient id="lg${id}" gradientUnits="userSpaceOnUse" cx="${f(lx)}" cy="${f(ly)}" r="${f(r)}">`
    + '<stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".3" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>'
    + `<radialGradient id="ls${id}" gradientUnits="userSpaceOnUse" cx="${f(lx)}" cy="${f(ly)}" r="${f(r * 1.45)}">`
    + `<stop offset=".48" stop-color="${NIGHT}" stop-opacity="0"/><stop offset=".8" stop-color="${NIGHT}" stop-opacity=".15"/><stop offset="1" stop-color="${NIGHT}" stop-opacity=".28"/></radialGradient></defs>`
    + `<g mask="url(#lm${id})"><rect x="0" y="-20" width="120" height="180" fill="url(#ls${id})"/><rect x="0" y="-20" width="120" height="180" fill="url(#lg${id})"/>`
    + `<ellipse cx="${f(lx + 1)}" cy="${f(ly + 3)}" rx="${f(r * 0.1)}" ry="${f(r * 0.055)}" fill="#fff" opacity=".5" transform="rotate(-28 ${f(lx + 1)} ${f(ly + 3)})"/></g>`;
}

const SCALE = [0.78, 0.82, 0.87, 0.91, 0.96, 1];
const FOOT_Y = 133;

// The monster's markup without the <svg> wrapper, so scenes can place it.
// opts: { stage, mood, hat, paint, extra, wear: [clothes ids], plain, noShadow }
function monsterBody(id, o = {}) {
  const def = own(M, id) || M.pawnkin;
  const stage = clampInt(o.stage, 0, 5, 0), mood = ['asleep', 'cheer', 'rest', 'hungry'].includes(o.mood) ? o.mood : 'happy';
  const hat = o.hat === 'scarf' || own(HATS, o.hat) ? o.hat : null;
  const C = makeCtx(def, stage, mood, hat, o.paint), list = (a) => (a || []).map((n) => node(n, C)).join('');
  const cx = def.eyes.reduce((s, e) => s + e[0], 0) / def.eyes.length;
  const arms = (def.arms || []).map((a) => arm(a, C)).join('');
  const key = own(M, id) ? id : 'pawnkin', on = {};
  for (const w of Array.isArray(o.wear) ? o.wear : []) { const c = own(CLOTHES, w); if (c) on[c.slot] = c; }
  // Three layers: the body with its clothes, the face, and what is worn on top. The body and the top are lit (see lit()),
  // the face is drawn flat on the lit body so that the eyes stay crisp.
  let s = (o.extra === 'cape' ? cape(def) : '') + list(def.back);
  if (stage >= 3) s += `<g class="lt-tail">${list(def.tail)}</g>`;      // a group of its own: it can wag (pet.css)
  s += (def.feet || []).map((q) => El(q[0], q[1], q[2], q[3], C.k[3])).join('');
  s += arms + sleeves(def, C, on.top, on.hands) + (key === 'snoozle' && on.hands ? glove(14, 114, -1, on.hands) + glove(106, 114, 1, on.hands) : '') + list(def.body);
  if (stage >= 1) s += list(def.pat);
  if (stage >= 4) s += list(def.mark);
  if (on.top) s += topOf(def, key, on.top);
  if (on.socks || on.shoes) s += footwear(def, key, on.socks, on.shoes);
  if (key === 'zoomra' && on.hands) s += glove(74, 128, -1, on.hands) + glove(90, 127.5, -1, on.hands);
  const base = s;
  const face = (def.cheeks || []).map((q) => Ci(q[0], q[1], q[2] * 0.9, '#FFA58C', 0)).join('')
    + def.eyes.map((e) => (mood === 'asleep' || mood === 'rest' ? eye(e, C, cx) : `<g class="lt-eye">${eye(e, C, cx)}</g>`)).join('')      // open eyes can blink
    + mouth(def.mouth, C) + list(def.front);
  let top = '';
  if (o.extra && !(mood === 'asleep' && o.extra !== 'bow')) top += wearExtra(def, o.extra);
  if (on.neck) top += scarf(...def.neck, ...on.neck.k);
  if (hat && !(hat === 'scarf' && on.neck)) top += wearHat(def, hat);
  s = base + face + top;
  const k = o.scale || SCALE[stage], lift = mood === 'cheer' ? -4 : 0;
  const tf = `translate(${f(60 * (1 - k))} ${f(FOOT_Y * (1 - k) + lift)}) scale(${k})`;
  // things that float beside the monster keep their own size
  const at = (p) => [60 + (p[0] - 60) * k, FOOT_Y + (p[1] - FOOT_Y) * k + lift];
  // Every layer stands in a group that can breathe (pet.css): all of them about the same point, between its feet.
  const B = (inner) => `<g class="lt-breathe">${G(tf, inner)}</g>`;
  let out = o.rim ? B(rim(s, o.rim, 2 / k)) : '';
  if (!o.noShadow) {
    // It stands on the ground: a wide soft shadow, and a darker one right under it.
    const w = def.sh * k * (lift ? 0.86 : 1);
    out += `<g class="lt-shadow">${El(60, FOOT_Y + 2, w * 1.12, 4.4, O, 0).replace('/>', ' opacity=".08"/>')}${El(60, FOOT_Y + 1.5, w * 0.82, 2.6, O, 0).replace('/>', ' opacity=".16"/>')}</g>`;
  }
  if (o.flat) out += B(s);
  else {
    // The light comes from the upper left, a little above the eyes.
    const eyeY = def.eyes.reduce((sum, e) => sum + e[1], 0) / def.eyes.length;
    const [lx, ly] = at([cx - 13, eyeY - 16]);
    out += lit(B(base), lx, ly, 62 * k) + B(face) + (top ? lit(B(top), lx, ly, 62 * k) : '');
  }
  if (o.plain) return out;
  if (stage >= 5 && mood !== 'asleep') {
    out += def.sp.map((p) => { const [x, y] = at(p); return P(spark(x, y, p[2]), GOLD_L, 1.2, '#E0A31A'); }).join('');
  }
  if (mood === 'hungry') {
    // a rumbling tummy: two wobbly lines on each side
    const [lx, ly] = at([60 - def.sh - 4, 112]), [rx] = at([60 + def.sh + 4, 112]);
    out += K(`M${f(lx)} ${f(ly - 7)}q-4 3.5 0 7t0 7M${f(lx - 7)} ${f(ly - 4)}q-3 2.6 0 5.2t0 5.2M${f(rx)} ${f(ly - 7)}q4 3.5 0 7t0 7M${f(rx + 7)} ${f(ly - 4)}q3 2.6 0 5.2t0 5.2`, 2.6, '#E07A3F');
  }
  if (mood === 'asleep') {
    const [x, y] = at(def.z), zc = '#49BDB2';
    out += K(`M${f(x)} ${f(y)}h8l-8 8h8`, 2.8, zc) + K(`M${f(x + 11)} ${f(y - 11)}h5.5l-5.5 5.5h5.5`, 2.2, zc);
  }
  return out;
}

/**
 * A monster. opts: { stage: 0..5, hat: hat id or null, mood: 'happy' | 'asleep' | 'cheer' | 'hungry', size: px, label: text,
 * paint: one of PAINT_IDS or 'own', extra: one of EXTRA_IDS or null, wear: a list of WEAR_IDS,
 * halo: false or a hex colour }. viewBox 0 0 120 140 for every monster, stage, mood and hat, so the box never jumps.
 * The halo is a thin cream rim that keeps the dark outline readable on a dark page; it cannot be seen on cream.
 */
export function monsterSvg(id, opts = {}) {
  const o = opts || {};
  return svg(120, 140, monsterBody(id, { stage: o.stage, mood: o.mood, hat: o.hat, paint: o.paint, extra: o.extra, wear: o.wear, rim: rimColour(o) }), o, 'monster');
}

/** One hat on its own (for the shop and the hat shelf). viewBox 0 0 64 64. */
export function hatSvg(hatId, opts = {}) {
  let inner;
  if (hatId === 'scarf') inner = G('translate(32 26) scale(1.25)', scarf(0, 0, 34, 0));
  else {
    const key = own(HATS, hatId) ? hatId : 'party', h = HATS[key], C = { k: [], topHat: 0 };
    const place = { crown: [32, 47, 1.15], wizard: [31, 57, 1.25], knight: [30, 50, 1.4], pirate: [32, 47, 1.15], party: [32, 56, 1.2] }[key];
    inner = G(`translate(${place[0]} ${place[1]}) scale(${place[2]})`, h.map((n) => node(n, C)).join(''));
  }
  return svg(64, 64, rim(inner, rimColour(opts), 1.6) + inner, opts, 'hat');
}

/** An egg with the monster's shadow showing through. viewBox 0 0 100 120. */
export function eggSvg(id, opts = {}) {
  const def = own(M, id) || M.pawnkin;
  const sil = monsterBody(id, { stage: 0, scale: 1, plain: true, noShadow: true })
    .replace(/(fill|stroke)="#[0-9A-Fa-f]{6}"/g, '$1="#0A4F55"').replace(/ opacity="[.\d]+"/g, '');
  // fit the monster's own width into the egg
  const sc = def.egg || Math.min(0.62, 27 / def.sh);
  const shell = 'M50 8C70 8 88 42 88 72C88 97 71 112 50 112C29 112 12 97 12 72C12 42 30 8 50 8Z';
  return svg(100, 120,
    El(50, 113, 30, 4, O, 0).replace('/>', ' opacity=".14"/>') +
    P(shell, '#E9FAF5') +
    P('M50 13C33 16 19 45 18 70C17 86 24 99 36 105C28 96 25 84 26 70C27 48 36 24 50 13Z', WHITE, 0) +
    P('M80 78C80 92 71 103 58 107C73 108 84 96 84 80Z', '#C9EEE6', 0) +
    G(`translate(${f(50 - 60 * sc)} ${f(101 - FOOT_Y * sc)}) scale(${f(sc * 100) / 100})`, sil, ' opacity=".78"') +
    Ci(30, 38, 2.6, '#9BDDD2', 0) + Ci(70, 34, 2, '#9BDDD2', 0) + Ci(76, 52, 3, '#9BDDD2', 0) + Ci(24, 60, 2, '#9BDDD2', 0) +
    Ci(64, 20, 1.8, '#9BDDD2', 0) + K('M33 22C37 17 41 15 45 14', 3, WHITE),
    opts, 'egg');
}

// ---------- the coin ----------

function coinInner(outline) {
  if (outline) {
    return `<circle cx="24" cy="24" r="20" fill="#FFF6D6" stroke="${GOLD_D}" stroke-width="3" stroke-dasharray="5.2 4.6"/>` +
      K('M16 24.5l6 6l11 -12.5', 4.5, GOLD_D);
  }
  return Ci(24, 24, 21, GOLD, 3, GOLD_D) + Ci(24, 24, 15.5, '#FFC629', 1.6, '#DE9E00') +
    K('M9.5 19.5A15.5 15.5 0 0 1 19 9.6', 2.4, '#FFE99A') +
    K('M16.5 25l5.5 5.5l10.5 -12', 5.2, '#A86A00') + K('M16.5 24l5.5 5.5l10.5 -12', 4.2, '#FFF4C2');
}

/** A gold coin with a tick. opts: { outline: true } gives the dashed "on its way" coin. viewBox 0 0 48 48. */
export function coinSvg(opts = {}) {
  return svg(48, 48, coinInner(opts && opts.outline), opts, 'coin');
}

// ---------- small symbols ----------

function sunInner(cx, cy, r, face) {
  let rays = '';
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    rays += `M${f(cx + c * r * 1.42)} ${f(cy + s * r * 1.42)}L${f(cx + c * r * 1.82)} ${f(cy + s * r * 1.82)}`;
  }
  return K(rays, r * 0.36, '#FFB52E') + Ci(cx, cy, r, '#FFCB3D', r * 0.2, '#F09A00') +
    (face ? Ci(cx - r * 0.36, cy - r * 0.12, r * 0.12, '#9A5B00', 0) + Ci(cx + r * 0.36, cy - r * 0.12, r * 0.12, '#9A5B00', 0) +
      K(`M${f(cx - r * 0.36)} ${f(cy + r * 0.26)}Q${cx} ${f(cy + r * 0.68)} ${f(cx + r * 0.36)} ${f(cy + r * 0.26)}`, r * 0.15, '#9A5B00') : '');
}

/** A sunny-day sun. opts: { face: false } for a plain sun at very small sizes. viewBox 0 0 48 48. */
export function sunSvg(opts = {}) {
  return svg(48, 48, sunInner(24, 24, 12, !(opts && opts.face === false)), opts, 'sun');
}

/** The gold "by myself" star. opts: { empty: true } gives an empty star slot. viewBox 0 0 48 48. */
export function starSvg(opts = {}) {
  const d = starPath(24, 25.5, 20, 9.6);
  const inner = opts && opts.empty
    ? `<path d="${d}" fill="#FFFFFF" fill-opacity=".4" stroke="#7FBDB6" stroke-width="2.6" stroke-dasharray="4 4"/>`
    : P(d, GOLD, 3.2, GOLD_D) + K('M15.5 21.5L20 20.8L22 16.6', 2.4, '#FFE99A');
  return svg(48, 48, inner, opts, 'star');
}

/** The teal "with a reminder" tick. opts: { badge: true } puts it in a teal disc; { color } changes the colour. viewBox 0 0 48 48. */
export function tickSvg(opts = {}) {
  const o = opts || {}, c = safeColour(o.color, TEAL), d = 'M11.5 25.5l8.5 8.5l16.5 -19';
  const inner = o.badge ? Ci(24, 24, 21, c, 3, O) + K(d, 6, WHITE) : K(d, 9.5, O) + K(d, 5.5, c === TEAL ? '#19A9A3' : c);
  return svg(48, 48, rim(inner, rimColour(o), 1.6) + inner, opts, 'tick');
}

/** The "not today" leaf. viewBox 0 0 48 48. */
export function leafSvg(opts = {}) {
  return svg(48, 48,
    P('M9 39C7 21 19 8 40 8C41 28 29 41 9 39Z', '#7ED6A5', 3, '#1F7F66') + K('M10 38C17 30 25 22 33 15M19 29l-1 -8M26 22.5l8 1', 2.4, '#1F7F66'),
    opts, 'leaf');
}

/** The grown-ups key. Drawn in the current text colour unless opts.color is given. viewBox 0 0 48 48. */
export function keySvg(opts = {}) {
  const c = safeColour(opts && opts.color, 'currentColor');
  return svg(48, 48,
    `<circle cx="15" cy="24" r="8.5" stroke="${c}" stroke-width="5.5"/>` +
    `<path d="M23.5 24H42M35 24v8M41.5 24v6.5" stroke="${c}" stroke-width="5.5"/>`, opts, 'key');
}

/** A golden ticket. viewBox 0 0 64 44. */
export function ticketSvg(opts = {}) {
  return svg(64, 44,
    P('M7 5H57Q60 5 60 8V16A6 6 0 0 0 60 28V36Q60 39 57 39H7Q4 39 4 36V28A6 6 0 0 0 4 16V8Q4 5 7 5Z', '#FFD34F', 3, GOLD_D) +
    `<path d="M22 8.5V35.5" stroke="${GOLD_D}" stroke-width="2.2" stroke-dasharray="2.5 4"/>` +
    P(starPath(40.5, 22.5, 9.5, 4.6), '#FFF4C2', 2, GOLD_D) + K('M11 17h5M11 22h5M11 27h5', 2.2, GOLD_D),
    opts, 'ticket');
}

/**
 * A medal. kind: 'sun' (sunny days), 'star' (the default), 'task' (a tick, for "Things I just do"), 'run',
 * or a number from SUN_MEDALS (10, 25, 50 ...), which gives a sun medal with its own ribbon colours.
 * opts: { locked: true } draws the pale "not yet" version. viewBox 0 0 48 60.
 */
export function medalSvg(kind = 'star', opts = {}) {
  const o = opts || {}, isNum = (typeof kind === 'number' || (typeof kind === 'string' && kind.trim() !== '')) && Number.isFinite(Number(kind));
  const num = Number(kind);
  const name = own({ sunny: 'sun', tick: 'task', graduated: 'task', gold: 'star' }, kind) || kind;
  const what = isNum ? 'sun' : ['sun', 'task', 'run', 'star'].includes(name) ? name : 'star';
  const ribbons = [[TEAL, MINT], [CORAL, CREAM], ['#6E5CC2', '#DCD6F5'], ['#12918E', YEL], ['#2B6FB5', '#D4E6F8'], ['#D4577B', '#FBD9E2'],
    [O, GOLD_L]];
  const tier = isNum ? Math.max(0, [10, 25, 50, 75, 100, 150, 200].indexOf(num)) : what === 'task' ? 3 : what === 'run' ? 1 : 0;
  const [r1, r2] = o.locked ? ['#DDEFEA', '#EEF8F5'] : ribbons[tier % ribbons.length];
  const edge = o.locked ? '#8FC2BB' : O, gEdge = o.locked ? '#8FC2BB' : GOLD_D;
  let s = P('M10 3H24L30 26H18Z', r1, 2.6, edge) + P('M38 3H24L18 26H30Z', r1, 2.6, edge) +
    K('M15.5 6.5L21.5 23M32.5 6.5L26.5 23', 2.6, r2) +
    Ci(24, 38, 17, o.locked ? '#F1FAF7' : GOLD, 3, gEdge) + Ci(24, 38, 12.3, o.locked ? '#F1FAF7' : '#FFC629', 1.5, o.locked ? '#B9DAD5' : '#DE9E00');
  if (o.locked) s += K('M19 38h10', 3, '#8FC2BB');
  else if (what === 'sun') s += sunInner(24, 38, 5.4, false).replace(/#FFCB3D/g, '#FFF4C2').replace(/#FFB52E/g, '#FFF4C2').replace(/#F09A00/g, '#C98300');
  else if (what === 'task') s += K('M17.5 38.5l4.6 4.6l8.6 -10', 4.6, '#A86A00') + K('M17.5 37.8l4.6 4.6l8.6 -10', 3.2, '#FFF4C2');
  else if (what === 'run') s += K('M17 44L22 35L26.5 40L31 31', 3.6, '#A86A00') + K('M27 31h4.5v4.5', 3.6, '#A86A00');
  else s += P(starPath(24, 38.6, 9.2, 4.4), '#FFF4C2', 1.8, '#C98300');
  if (!o.locked) s += K('M11.5 33A13.5 13.5 0 0 1 19 26', 2, '#FFE99A');
  return svg(48, 60, rim(s, rimColour(o), 1.6) + s, opts, 'medal');
}

/** The closed shop: a little shopfront with its shutter down, under a moon. viewBox 0 0 200 150. */
export function shutterSvg(opts = {}) {
  let slats = '';
  for (let y = 62; y < 126; y += 9) slats += `M44 ${y}H156`;
  let awn = '';
  for (let i = 0; i < 8; i++) {
    const x = 30 + i * 17.5;
    awn += P(`M${x} 30H${x + 17.5}V46A8.75 8.75 0 0 1 ${x} 46Z`, i % 2 ? CREAM : '#19A9A3', 3);
  }
  const shop = P('M32 40H168V136H32Z', TEAL) + P('M32 40h9V136h-9Z', '#12918E', 0) + P('M159 40h9V136h-9Z', '#096567', 0) + P('M32 40H168V136H32Z', 'none') +
    P('M42 54H158V130H42Z', '#BDEDE4') + K(slats, 2.4, '#5FBFB5') + P('M42 126H158V132H42Z', '#0A3F45', 3) +
    P('M92 118h16v9h-16Z', '#096567', 2.4) + Ci(100, 122.5, 1.8, GOLD, 0) +
    P('M26 18H174L172 31H28Z', '#096567') + awn;
  return svg(200, 150,
    rim(shop, rimColour(opts), 2) + El(100, 138, 92, 7, '#BFE9DF', 0) + shop +
    P('M176 6A11 11 0 1 0 189 22A9 9 0 1 1 176 6Z', '#FFE08A', 2.4, '#E0A31A') +
    P(spark(160, 8, 3.6), '#FFE08A', 0) + P(spark(192, 34, 2.8), '#FFE08A', 0) +
    K('M12 62h7l-7 7h7', 2.6, '#49BDB2') + K('M22 49h5l-5 5h5', 2.2, '#49BDB2'),
    opts, 'shutter');
}

// ---------- scenes ----------

/**
 * "All done": the monster resting in a hammock in the sun. opts: { stage, hat }. viewBox 0 0 240 180.
 */
export function hammockSvg(monsterId, opts = {}) {
  const o = opts || {}, def = own(M, monsterId) || M.pawnkin;
  // sit the monster so its face is above the hammock's edge and its feet stay inside the cloth
  const chin = def.mouth[1] + 9, sc = Math.min(0.8, 35 / (FOOT_Y - chin));
  const mon = monsterBody(monsterId, { stage: o.stage, scale: 1, hat: o.hat, paint: o.paint, extra: o.extra === 'cape' ? null : o.extra, wear: o.wear, mood: 'rest', plain: true, noShadow: true });
  const cloth = 'M36 80Q120 128 204 80Q120 212 36 80Z';
  return svg(240, 180,
    El(120, 168, 108, 8, '#BFE9DF', 0) +
    sunInner(186, 27, 12, true) +
    P('M50 26a9 9 0 0 1 17 -3a7 7 0 0 1 11 6a6 6 0 0 1 -2 12H51a7.5 7.5 0 0 1 -1 -15Z', WHITE, 2.4, '#8FD3CA') +
    T('M22 168V54', 6, '#12918E') + T('M218 168V54', 6, '#12918E') + Ci(22, 52, 5.5, YEL) + Ci(218, 52, 5.5, YEL) +
    K('M22 62L37 80M218 62L203 80', 2.6) +
    P('M36 80Q120 190 204 80Q120 104 36 80Z', '#8FDDD0') +
    G(`translate(${f(120 - 60 * sc)} ${f(104 - chin * sc)}) rotate(-4 60 110) scale(${f(sc * 100) / 100})`, mon) +
    P(cloth, '#BDEDE4') +
    K('M64 103Q120 185 176 103M92 121Q120 162 148 121', 3, '#6CCFC3') + P(cloth, 'none') +
    K('M36 80l-4 9M36 80l1 10M204 80l4 9M204 80l-1 10', 2.4) +
    P('M52 168C52 158 46 153 40 152C44 158 45 162 46 168ZM58 168C59 156 66 151 72 151C66 157 65 162 64 168Z', '#7ED6A5', 2.4, '#1F7F66') +
    P('M186 168C186 159 191 154 197 153C193 159 192 163 192 168Z', '#7ED6A5', 2.4, '#1F7F66') +
    P(spark(98, 22, 4.2), GOLD_L, 1.2, '#E0A31A') + P(spark(150, 40, 3.2), GOLD_L, 1.2, '#E0A31A'),
    opts, 'hammock');
}

/**
 * Goodnight: the monster asleep under the moon. opts: { stage, hat, bg: false to leave the sky clear }. viewBox 0 0 240 200.
 * The sky is dark teal, so it sits straight on a dark-teal page.
 */
export function sleepSvg(monsterId, opts = {}) {
  const o = opts || {}, sc = 0.92;
  const mon = monsterBody(monsterId, { stage: o.stage, hat: o.hat, paint: o.paint, extra: o.extra, wear: o.wear, mood: 'asleep', noShadow: true, rim: '#BDEDE4' });
  let stars = '';
  [[30, 34, 4], [72, 20, 2.6], [112, 44, 3.2], [150, 18, 2.4], [222, 84, 3], [18, 96, 2.6], [206, 126, 2.2], [46, 70, 2]].forEach(([x, y, s2], i) => {
    stars += P(spark(x, y, s2), i % 3 ? '#FFE9A8' : '#BDEDE4', 0);
  });
  return svg(240, 200,
    (o.bg === false ? '' : P('M0 0H240V200H0Z', NIGHT, 0)) + stars +
    Ci(92, 62, 1.3, '#BDEDE4', 0) + Ci(176, 96, 1.3, '#BDEDE4', 0) + Ci(134, 26, 1.1, '#FFE9A8', 0) + Ci(26, 140, 1.2, '#FFE9A8', 0) +
    P('M193 24A22 22 0 1 0 218 56A18 18 0 1 1 193 24Z', '#FFE9A8', 0) +
    P('M0 200V168C40 150 80 144 120 144C160 144 200 150 240 168V200Z', '#0C6268', 0) +
    El(120, 150, 78, 44, '#0E6F74', 0) +
    El(120, 181, 62, 10, '#0A4A50', 0) +
    G(`translate(${f(120 - 60 * sc)} ${f(182 - FOOT_Y * sc)}) scale(${sc})`, mon),
    opts, 'sleep');
}

export const goodnightSvg = sleepSvg;
