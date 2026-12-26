// Draws the app icon and writes every size of it into icons/. Run it after changing the drawing, then the stamp:
//   node tools/icons.cjs && node tools/stamp.mjs
// It needs Playwright with its Chromium, like the end-to-end scripts.
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '..', 'icons');
const INK = '#083F46';
const TEAL = '#17A89D';
const GOLD = '#FFCB2E';
const PURPLE = '#6A4BD6';

function rays(cx, cy, color, n, r) {
  let d = '';
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const b = a + Math.PI / n;
    const p = (t) => `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`;
    d += `M${cx} ${cy}L${p(a)}L${p(b)}Z`;
  }
  return `<path d="${d}" fill="${color}"/>`;
}

function coin(x, y, r, tick) {
  return `<g transform="translate(${x} ${y}) scale(${r / 100})">` +
    '<circle r="96" fill="#F5B301" stroke="#A86400" stroke-width="12"/><circle r="70" fill="#FFCB2E" stroke="#E09E00" stroke-width="7"/>' +
    '<path d="M-62-24A66 66 0 0 1-22-62" fill="none" stroke="#FFF0B0" stroke-width="12"/>' +
    (tick ? '<path d="M-34 8l24 24l46-52" fill="none" stroke="#A86400" stroke-width="25"/><path d="M-34 3l24 24l46-52" fill="none" stroke="#FFF6D0" stroke-width="20"/>' : '') +
    '</g>';
}

function eye(x, y, r, dx, dy) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="13"/>` +
    `<circle cx="${x + dx}" cy="${y + dy}" r="${r * 0.58}" fill="${INK}"/>` +
    `<circle cx="${x + dx + r * 0.2}" cy="${y + dy - r * 0.22}" r="${r * 0.2}" fill="#fff"/>` +
    `<circle cx="${x + dx - r * 0.18}" cy="${y + dy + r * 0.2}" r="${r * 0.09}" fill="#fff"/>`;
}

const spark = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-20Q3-3 20 0Q3 3 0 20Q-3 3-20 0Q-3-3 0-20Z" fill="#FFF6D0"/>`;

/** The treasure chest that is secretly a monster. */
const CHEST = [
  spark(62, 104, 1.6), spark(440, 84, 1.3), spark(454, 200, 0.9),
  `<path d="M84 252L104 128Q112 76 164 76H348Q400 76 408 128L428 252Z" fill="${TEAL}" stroke="${INK}" stroke-width="15"/>`,
  '<path d="M118 150Q124 104 168 100H262" fill="none" stroke="#6FE0CF" stroke-width="13"/>',
  `<path d="M84 252H428L410 300H102Z" fill="#3A1030" stroke="${INK}" stroke-width="13"/>`,
  `<rect x="84" y="226" width="344" height="32" rx="12" fill="${GOLD}" stroke="${INK}" stroke-width="12"/>`,
  `<path d="M122 258L142 292L162 258M176 258L196 292L216 258M296 258L316 292L336 258M350 258L370 292L390 258" fill="#fff" stroke="${INK}" stroke-width="9"/>`,
  coin(150, 316, 46), coin(362, 316, 46), coin(206, 304, 50), coin(308, 304, 50), coin(256, 296, 60, true),
  `<path d="M78 336H434V424Q434 456 402 456H110Q78 456 78 424Z" fill="${TEAL}" stroke="${INK}" stroke-width="15"/>`,
  `<rect x="78" y="330" width="356" height="34" rx="12" fill="${GOLD}" stroke="${INK}" stroke-width="12"/>`,
  `<path d="M226 352H286V396Q286 420 256 420Q226 420 226 396Z" fill="${GOLD}" stroke="${INK}" stroke-width="12"/>`,
  `<circle cx="256" cy="380" r="9" fill="${INK}"/><path d="M256 384V400" stroke="${INK}" stroke-width="9"/>`,
  '<path d="M112 390V424M400 390V424" stroke="#0E7F78" stroke-width="13"/>',
  eye(192, 166, 48, 6, 12), eye(320, 166, 48, -6, 12),
].join('');

/**
 * rounded: the ordinary icon, with see-through corners. Otherwise the purple runs to every edge and the device cuts
 * its own shape. scale: how large the chest is; phones may cut away all but the middle 80% of a "maskable" icon.
 */
function icon(rounded, scale) {
  const back = `<rect width="512" height="512" fill="${PURPLE}"/>${rays(256, 256, '#7859E4', 14, 520)}`;
  const shape = 'M116 0H396A116 116 0 0 1 512 116V396A116 116 0 0 1 396 512H116A116 116 0 0 1 0 396V116A116 116 0 0 1 116 0Z';
  const ground = rounded ? `<clipPath id="r"><path d="${shape}"/></clipPath><g clip-path="url(#r)">${back}</g>` : back;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" stroke-linecap="round" stroke-linejoin="round">' +
    `${ground}<g transform="translate(256 256) scale(${scale}) translate(-256 -266)">${CHEST}</g></svg>\n`;
}

(async () => {
  const plain = icon(true, 1);
  fs.writeFileSync(path.join(OUT, 'favicon.svg'), plain);
  const jobs = [
    ['chest-192.png', 192, plain, true], ['chest-512.png', 512, plain, true],
    ['apple-touch-icon.png', 180, icon(false, 0.98), false],
    ['chest-maskable-192.png', 192, icon(false, 0.76), false], ['chest-maskable-512.png', 512, icon(false, 0.76), false],
  ];
  const browser = await chromium.launch();
  for (const [name, size, markup, clear] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0;background:${clear ? 'transparent' : PURPLE}}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
    await page.screenshot({ path: path.join(OUT, name), omitBackground: clear });
    await page.close();
  }
  await browser.close();
  console.log('Wrote favicon.svg and ' + jobs.length + ' pictures into icons/.');
})();
