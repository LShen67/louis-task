// Louis Task: where his pet lives. Five rooms and five toys, drawn as SVG strings like everything in art.js.
// A room is one picture, 360 x 260, with the toys that are out standing in their places. The pet itself is a separate
// drawing that the page puts in the middle, so it can move.

const INK = '#0A4F55';
const p = (d, fill, sw = 3, c = INK) => `<path d="${d}" fill="${fill}"${sw ? ` stroke="${c}" stroke-width="${sw}"` : ''}/>`;
const c = (x, y, r, fill, sw = 0, k = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${sw ? ` stroke="${k}" stroke-width="${sw}"` : ''}/>`;
const e = (x, y, rx, ry, fill, sw = 0, k = INK) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${sw ? ` stroke="${k}" stroke-width="${sw}"` : ''}/>`;
const r = (x, y, w, h, fill, rx = 0, sw = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${sw ? ` stroke="${INK}" stroke-width="${sw}"` : ''}/>`;
const line = (d, w, k) => `<path d="${d}" fill="none" stroke="${k}" stroke-width="${w}"/>`;
const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
const twinkle = (x, y, s, k) => p(`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`, k, 0);

function flower(x, y, k) {
  return line(`M${x} ${y}V${y + 13}`, 2.4, '#3E9B5F') + [0, 72, 144, 216, 288].map((a) => {
    const t = (a - 90) * Math.PI / 180;
    return c((x + Math.cos(t) * 4.6).toFixed(1), (y + Math.sin(t) * 4.6).toFixed(1), 3.7, k);
  }).join('') + c(x, y, 2.8, '#FFD24D');
}
const cloud = (x, y, s, k = '#FFFFFF') => at(x, y, s, p('M0 20a13 13 0 0 1 4 -25a17 17 0 0 1 32 -3a13 13 0 0 1 15 15a8 8 0 0 1 -3 13Z', k, 0));

const ROOMS = {
  meadow: () => r(0, 0, 360, 260, '#BFE9FF') + c(300, 48, 24, '#FFD24D') + c(300, 48, 33, '#FFD24D44') + cloud(38, 40, 1.05) + cloud(176, 26, 0.75) +
    p('M0 150Q80 104 178 142T360 128V260H0Z', '#9FDDA2', 0) + p('M0 184Q110 146 220 176T360 170V260H0Z', '#7CCB86', 0) +
    p('M0 214Q180 186 360 212V260H0Z', '#62B974', 0) +
    p('M40 178V146', '#8A5A3A', 7, '#8A5A3A') + c(40, 126, 24, '#4FAE6B', 3) + c(24, 140, 15, '#4FAE6B', 0) + c(56, 140, 15, '#4FAE6B', 0) + c(34, 120, 4, '#FF7F63') + c(48, 130, 4, '#FF7F63') + c(28, 138, 4, '#FF7F63') +
    flower(96, 206, '#FF9ECF') + flower(262, 200, '#FFFFFF') + flower(326, 218, '#FF9478') + flower(20, 224, '#FFFFFF'),
  beach: () => r(0, 0, 360, 260, '#AEE6FF') + c(62, 46, 22, '#FFD24D') + cloud(210, 30, 0.95) + r(0, 112, 360, 70, '#38B6D6') +
    line('M20 130q10 -7 20 0t20 0M150 142q10 -7 20 0t20 0M270 126q10 -7 20 0t20 0', 3, '#BDF0FF') +
    p('M196 120h50l-9 15h-33Z', '#FF7F63') + p('M220 118V78l24 34Z', '#FFFFFF') +
    p('M0 178Q90 160 190 176T360 168V260H0Z', '#FFE2A0', 0) + p('M0 212Q180 196 360 216V260H0Z', '#F7CF7C', 0) +
    line('M318 212Q306 160 320 118', 9, '#A9744A') +
    ['M320 118Q286 96 262 116Q292 112 320 122Z', 'M320 118Q352 92 372 112Q346 108 320 122Z', 'M320 116Q302 82 276 82Q306 92 318 120Z', 'M320 116Q338 78 366 82Q334 92 322 120Z'].map((d) => p(d, '#43B37A', 2.6)).join('') +
    c(316, 124, 5, '#8A5A3A') + c(326, 126, 5, '#8A5A3A') + p('M40 232l5 -11l5 11l12 1l-9 8l3 11l-11 -6l-11 6l3 -11l-9 -8Z', '#FF9478', 2.4),
  castle: () => r(0, 0, 360, 260, '#8E86B8') +
    line('M0 40H360M0 84H360M0 128H360M0 168H360M60 0V40M160 0V40M260 0V40M20 40V84M110 40V84M250 40V84M340 40V84M60 84V128M300 84V128M20 128V168M340 128V168', 3, '#7A72A6') +
    p('M142 118V62A38 38 0 0 1 218 62V118Z', '#2D2A5C') + c(196, 58, 10, '#FFE9A8') + twinkle(164, 62, 5, '#FFE9A8') + twinkle(178, 92, 4, '#FFFFFF') + line('M180 26V118M142 78H218', 3.4, INK) +
    [[58, '#E8475F'], [302, '#17A89D']].map(([x, k]) => line(`M${x - 24} 20H${x + 24}`, 5, '#FFCB2E') + p(`M${x - 18} 22H${x + 18}V102L${x} 88L${x - 18} 102Z`, k) + p(`M${x - 8} 66h16M${x - 6} 62v-8h3v3h2v-3h2v3h2v-3h3v8Z`, '#FFF6D0', 2, '#FFF6D0')).join('') +
    r(0, 172, 360, 88, '#5D4E8C') + [0, 1, 2].map((row) => [0, 1, 2, 3, 4, 5].map((i) => ((i + row) % 2 ? '' : `<path d="M${i * 60} ${172 + row * 30}h60v30h-60Z" fill="#E9E0FF"/>`)).join('')).join('') + line('M0 172H360', 4, INK),
  undersea: () => r(0, 0, 360, 260, '#1597B8') + r(0, 0, 360, 90, '#29AECB') + p('M40 0L4 170H52L88 0ZM196 0L176 150H214L236 0Z', '#FFFFFF22', 0) +
    p('M0 208Q90 186 180 204T360 200V260H0Z', '#F1D48C', 0) + p('M0 232Q180 216 360 236V260H0Z', '#E4BF6C', 0) +
    line('M34 224Q22 196 36 170T32 118M54 226Q66 200 54 178T58 144', 8, '#37B07A') +
    p('M318 222V186M318 204Q300 198 300 178M318 198Q336 192 336 168', 'none', 11, '#FF7F8F') +
    [[250, 66, '#FFCB2E'], [88, 84, '#FF8D5C']].map(([x, y, k]) => p(`M${x} ${y}q14 -15 32 0q-18 15 -32 0ZM${x + 2} ${y}l-13 -9v18Z`, k, 2.6) + c(x + 23, y - 2, 2.2, INK)).join('') +
    c(150, 40, 6, '#FFFFFF55', 2, '#FFFFFF') + c(164, 22, 4, '#FFFFFF55', 2, '#FFFFFF') + c(300, 120, 5, '#FFFFFF55', 2, '#FFFFFF') + c(312, 104, 3, '#FFFFFF55', 1.6, '#FFFFFF') + e(120, 230, 11, 7, '#FFB3C1', 2.4),
  space: () => r(0, 0, 360, 260, '#1B1B4B') + p('M0 120Q120 60 240 110T360 90V0H0Z', '#25246299', 0) +
    [[30, 30, 4], [78, 92, 3], [128, 26, 5], [196, 62, 3], [238, 22, 4], [330, 100, 4], [16, 140, 3], [346, 24, 3]].map(([x, y, s]) => twinkle(x, y, s, '#FFF3C4')).join('') +
    c(292, 58, 26, '#FF9A5C', 3) + line('M270 50q22 9 44 0M268 64q24 9 48 0', 4, '#FFC79A') + `<ellipse cx="292" cy="58" rx="44" ry="10" fill="none" stroke="#FFE1A8" stroke-width="5" transform="rotate(-18 292 58)"/>` +
    c(64, 62, 17, '#7FE0D0', 3) + c(58, 56, 4, '#53BDB0') + c(71, 68, 3, '#53BDB0') +
    p('M150 96l13 -34q7 -11 14 0l13 34Z', '#F3F6FF') + p('M150 96l-9 15l15 -7ZM190 96l9 15l-15 -7Z', '#E8475F') + c(170, 76, 5.4, '#4FA8F0', 2.6) + p('M162 100q8 20 16 0Z', '#FFCB2E', 2.4) +
    p('M0 196Q180 150 360 196V260H0Z', '#B9B8D6', 0) + e(70, 212, 20, 7, '#9A99BE') + e(292, 222, 26, 8, '#9A99BE') + e(180, 246, 18, 5, '#9A99BE') + e(226, 196, 10, 4, '#9A99BE'),
};

// Where it goes for an hour: each is one picture like a room, with the middle left free for the pet.
const PLACES = {
  playground: () => r(0, 0, 360, 260, '#BFE9FF') + c(48, 44, 22, '#FFD24D') + cloud(120, 26, 0.9) + cloud(262, 34, 0.8) +
    p('M0 160Q90 128 190 152T360 142V260H0Z', '#8FD694', 0) + p('M0 206Q180 186 360 204V260H0Z', '#F3D9A0', 0) +
    line('M22 214V92M62 214V92M22 120H62M22 146H62M22 172H62', 6, '#8A5A3A') + p('M14 92L42 62L70 92Z', '#E8475F') +
    line('M62 104Q92 112 104 160T136 212', 17, INK) + line('M62 104Q92 112 104 160T136 212', 11, '#FFCB2E') +
    line('M244 214L262 82L280 214M326 214L344 82L356 170M258 84H348', 6, '#17898C') + line('M284 86L278 172M322 86L316 172', 3, INK) + r(270, 170, 54, 9, '#E8475F', 4, 3) +
    p('M168 214q0 -9 9 -9h20q9 0 9 9Z', '#E4BF6C', 0) + flower(20, 226, '#FF9ECF') + flower(336, 230, '#FFFFFF'),
  school: () => r(0, 0, 360, 260, '#FFF0CC') + r(0, 188, 360, 72, '#D9A066') + line('M0 188H360', 4, INK) + line('M0 212H360M0 238H360', 2, '#BF8650') +
    r(84, 26, 192, 82, '#2C7A5A', 6, 5) + r(84, 26, 192, 82, 'none', 6, 0) +
    line('M106 84L118 50L130 84M111 72H125M146 50V84M146 50Q166 52 146 66Q170 70 146 84M198 56Q178 46 178 67T198 78', 4, '#FFFFFF') +
    line('M216 58V76M207 67H225M234 60L240 54V80', 4, '#FFE28A') + r(196, 104, 26, 6, '#FFFFFF', 2, 2) +
    r(12, 34, 52, 62, '#BFE9FF', 4, 4) + line('M38 34V96M12 65H64', 3, INK) +
    c(320, 56, 24, '#FFFFFF', 4) + line('M320 42V56L330 62', 3.4, INK) +
    line('M34 220V250M88 220V250', 6, '#8A5A3A') + r(22, 206, 78, 12, '#F2B36B', 4, 3) + r(34, 192, 30, 7, '#4FA8F0', 2, 2.4) + r(36, 185, 27, 7, '#E8475F', 2, 2.4) + r(32, 199, 34, 7, '#2FA84F', 2, 2.4) +
    c(312, 186, 21, '#4FA8F0', 3) + p('M300 176q8 -8 14 0t-4 12q-10 0 -10 -12ZM318 192q8 -4 8 4q-6 6 -8 -4Z', '#7CCB86', 0) + line('M312 207V218M296 220H328', 5, '#8A5A3A'),
};

// Each toy is drawn around the middle of its foot, then stood in its own place in the room.
const TOYS = {
  cushion: { x: 180, y: 240, s: 1, art: () => e(0, 0, 78, 15, '#E8475F', 3) + e(0, -4, 60, 8, '#FF7F93') + c(-78, 0, 5, '#FFCB2E', 2.4) + c(78, 0, 5, '#FFCB2E', 2.4) },
  piano: { x: 62, y: 208, s: 1, art: () => p('M-38 0V-52Q-38 -58 -32 -58H32Q38 -58 38 -52V0H28V-14H-28V0Z', '#A9593B') + r(-32, -34, 64, 13, '#FFFFFF', 2, 2.4) + line('M-20 -34v8M-12 -34v8M2 -34v8M10 -34v8M22 -34v8', 4, INK) + line('M-26 -46H26', 3, '#7D3D27') + p('M10 -58v-18l12 -3v16', 'none', 3) + c(7, -59, 4, INK) + c(19, -62, 4, INK) },
  chess: { x: 304, y: 212, s: 1, art: () => p('M-9 0L-5 -28H5L9 0Z', '#A9593B') + p('M-34 -28H34L28 -42H-28Z', '#FFF6D0') + [0, 1, 2, 3].map((i) => p(`M${-28 + i * 16} -${i % 2 ? 35 : 28}h9l-1.5 -7h-8Z`, '#5A3A8C', 0)).join('') +
    p('M-20 -40q0 -7 3 -9a5 5 0 1 1 6 0q3 2 3 9Z', '#17A89D', 2.4) + p('M10 -40v-15h3v3h3v-3h4v3h3v-3h3v15Z', '#FF8D5C', 2.4) },
  ball: { x: 104, y: 246, s: 1, art: () => c(0, -16, 16, '#FFCB2E', 3) + p('M-15 -20Q0 -10 15 -20M-9 -29Q-3 -16 -8 -2M9 -29Q3 -16 8 -2', 'none', 3, '#E8475F') },
  balloon: { x: 262, y: 176, s: 1, art: () => line('M0 0Q10 -24 -2 -46T2 -78', 2, INK) + p('M2 -78C-22 -92 -20 -128 2 -128S26 -92 2 -78Z', '#4FA8F0') + line('M-9 -108q2 -9 9 -11', 3.4, '#D9EDFF') + p('M-2 -76h8l-4 -6Z', '#4FA8F0', 2) },
};
const ORDER = ['balloon', 'piano', 'chess', 'cushion', 'ball'];

export const ROOM_IDS = Object.keys(ROOMS);
export const TOY_IDS = Object.keys(TOYS);

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const wrap = (box, inner, kind) => `<svg xmlns="http://www.w3.org/2000/svg" class="lt-art lt-art-${kind}" viewBox="${box}" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

/** A room with the toys that are out. Unknown rooms draw the meadow. viewBox 0 0 360 260. */
export function roomSvg(id, opts) {
  const out = (opts && opts.toys) || [];
  const toys = ORDER.filter((t) => out.includes(t)).map((t) => at(TOYS[t].x, TOYS[t].y, TOYS[t].s, TOYS[t].art())).join('');
  return wrap('0 0 360 260', (has(ROOMS, id) ? ROOMS[id] : ROOMS.meadow)() + toys, 'room');
}

export const PLACE_IDS = Object.keys(PLACES);
/** A place the pet can be sent to. Unknown places draw the playground. viewBox 0 0 360 260. */
export function placeSvg(id) {
  return wrap('0 0 360 260', (has(PLACES, id) ? PLACES[id] : PLACES.playground)(), 'room');
}

/** One toy on its own, for its tile. viewBox 0 0 100 100. */
export function toySvg(id) {
  const place = { cushion: [50, 58, 0.55], piano: [50, 84, 1.05], chess: [50, 82, 1.15], ball: [50, 90, 2.4], balloon: [48, 96, 0.72] }[id] || [50, 90, 2.4];
  return wrap('0 0 100 100', at(place[0], place[1], place[2], (has(TOYS, id) ? TOYS[id] : TOYS.ball).art()), 'toy');
}
