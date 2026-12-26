// Louis Task: grown-ups' Settings, the card about the children on this device: add one, take one off, and whether the
// app asks who is here. What a child has is in a document of its own (kids.js).

import * as ui from '../ui.js';
import { exportBackup } from './parent-settings.js';
import { item } from './pinpad.js';

const { h } = ui;

function add(app) {
  const made = app.kids.add();
  if (!made.ok && made.message) app.toast(made.message);
}

async function takeOff(app, kid) {
  const synced = app.kids.syncOf(kid.id);
  const shared = !!(synced && synced.isOn());
  const who = kid.name || 'this child';
  const yes = await ui.confirmBox({
    title: 'Take ' + who + ' off this device?', parent: true, class: 'pa-kid-off',
    body: h('div.stack', null,
      ui.note((kid.name ? kid.name + "'s" : 'Their') + ' coins, pet, tasks and history are removed from this device. '
        + (shared ? 'The shared copy and the other devices keep them, and you can bring them back from there.' : 'Sync is off here, so only a backup file can bring them back.'), { warn: true, icon: '⚠️' }),
      shared || !kid.here ? null : h('div', null, ui.button('Export a backup first', { kind: 'ghost', icon: ui.icon('download'), id: 'kid-export', onClick: () => exportBackup(app) })),
      shared || kid.here ? null : h('p.muted.small', null, 'To save a backup first, choose ' + who + ' at the top of the page, then Backup.')),
    yes: 'Take ' + who + ' off', no: 'Keep', danger: true,
  });
  if (!yes) return;
  const done = app.kids.remove(kid.id);
  if (!done.ok) app.toast(done.message || 'That did not work.');
  else if (!kid.here) {
    app.toast(who + ' is off this device.');
    app.rerender();
  }
}

export function kidsCard(app) {
  const kids = app.kids.all();
  const several = kids.length > 1;
  const key = app.kids.syncKey();
  const card = ui.card({ title: 'Children', id: 'set-kids' });
  if (!several) {
    card.append(h('p', null, 'Add another child to this device. Each one has their own coins, pet, tasks, shop and history. The PIN is the same for all.'));
  } else {
    card.append(ui.list(kids.map((kid) => item({
      id: 'kid-' + kid.id, icon: h('span.pa-kid', null, ui.kidFace(kid)), title: kid.name || 'No name yet',
      sub: !kid.ready ? 'Setup is not finished' : kid.here ? 'You are looking at these pages now' : kid.waiting ? ui.plural(kid.waiting, 'thing') + ' waiting for you' : 'Nothing waiting',
      actions: [
        kid.here ? null : ui.button(kid.ready ? 'Open' : 'Set up', {
          kind: 'ghost', small: true, id: 'kid-open-' + kid.id,
          onClick: () => { app.kids.choose(kid.id, { grownup: true, to: kid.ready ? '#/parent' : '#/setup' }); },
        }),
        ui.button('Take off', { kind: 'link', id: 'kid-off-' + kid.id, label: 'Take ' + (kid.name || 'this child') + ' off this device', onClick: () => { takeOff(app, kid); } }),
      ].filter(Boolean),
    }))),
    ui.toggle({
      id: 'set-kids-ask', label: 'Ask "Who is here?" when the app opens', checked: app.kids.asks(),
      hint: 'Switch it off on a device that only one of them uses. The face at the top left always leads there.',
      onChange: (on) => { app.kids.setAsk(on); },
    }));
  }
  card.append(h('div.btn-row', null,
    ui.button('Add a child', { kind: several ? 'ghost' : 'primary', icon: ui.icon('plus'), id: 'set-kids-add', onClick: () => add(app) }),
    key && app.kids.removed() ? ui.button('Bring back a child from the shared copy', {
      kind: 'ghost', icon: '🔄', id: 'set-kids-back',
      onClick: async () => { if (!(await app.kids.bringBack())) app.toast('That did not work just now. It will try again when the app syncs.'); app.rerender(); },
    }) : null));
  if (key) card.append(h('p.muted.small', null, 'With sync on, a child added here comes to your other devices by itself.'));
  return card;
}
