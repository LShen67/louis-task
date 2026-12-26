// Louis Task: "Who is here?" Only with several children on one device. One big card each: the pet and the name.
// No coins and no stars: nobody is compared with anybody.

import * as ui from '../ui.js';

const { h } = ui;

export function render(app, root) {
  const kids = app.kids.list();
  const body = ui.page(app, root, { kind: 'bare', key: true, wide: true, center: true, class: 'who-page' });
  body.append(
    h('h1.who-title', null, 'Who is here?'),
    h('div.who-kids', { role: 'group', 'aria-label': 'Who is here?' }, kids.map((kid) => {
      const card = h('button.who-card', { type: 'button', dataset: { kid: kid.id } },
        h('span.who-card__pic', null, ui.kidFace(kid)), h('span.who-card__name', null, kid.name));
      card.addEventListener('click', () => { app.kids.choose(kid.id); });
      return card;
    })));
}
