// Louis Task: Goodnight.
// One still, dark-teal picture of his monster asleep and one line of words.
// No coins, no numbers, no sound, no animation, no countdown. Only the grown-ups key stays.

import * as ui from '../ui.js';
import { levelView } from '../levels.js';
import { goodnightLine } from '../lines.js';

/** A still night sky for the time before he has chosen a monster. An original drawing. */
function skyMarkup() {
  const star = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF8E7"/>`;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" aria-hidden="true" focusable="false">' +
    '<rect width="240" height="200" rx="24" fill="#0A4F55"/>' +
    '<circle cx="176" cy="58" r="30" fill="#FFF8E7"/><circle cx="190" cy="50" r="27" fill="#0A4F55"/>' +
    star(40, 40, 3) + star(84, 26, 2) + star(112, 66, 2.5) + star(58, 92, 2) + star(210, 112, 2.5) + star(138, 30, 2) +
    '<path d="M0 176C40 150 90 150 124 166s80 12 116 -10v44H0z" fill="#083B42"/>' +
    '</svg>';
}

export function render(app, root) {
  // Anything that was waiting to be celebrated waits no longer: nothing moves at night.
  app.mem.pendingFx = null;

  let companion = null;
  try {
    companion = levelView(app.state, app.now()).companion || null;
  } catch (err) {
    companion = null;
  }
  const settings = (app.state && app.state.settings) || {};
  const body = ui.page(app, root, { kind: 'night', center: true, class: 'gn-page' });

  let markup = '';
  if (companion) {
    const hat = companion.wearing === undefined ? companion.hat : companion.wearing;
    markup = ui.artMarkup('sleepSvg', companion.id, { stage: companion.stage, hat: hat || null, paint: companion.paint, extra: companion.extra, wear: companion.wear });
  }
  if (!markup) markup = skyMarkup();
  const who = companion && companion.name ? `${companion.name} is asleep` : 'A quiet night sky';
  body.append(
    ui.h('h1.sr-only', null, 'Goodnight'),
    ui.h('div.gn-pic', { role: 'img', 'aria-label': who, html: markup }),
    ui.h('p.gn-line', { id: 'gn-line' }, goodnightLine(settings.childName)));
}
