// Several devices and the shared copy between them, for the sync tests. No network: sync() does what js/sync.js does.

import assert from 'node:assert/strict';

import * as rules from '../js/rules.js';
import * as levels from '../js/levels.js';
import { mergeInto, adopt, sharedOf, stable } from '../js/merge.js';
import { MON, at, ok, checkInvariants } from './kit.test.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v));
export const balance = (s) => rules.wallet(s).balance;

/** A shared copy and `n` devices that have all taken it, each with its own tag. */
export function family(state, n = 2) {
  const cloud = { doc: sharedOf(state) };
  const devices = Array.from({ length: n }, (_, i) => {
    const d = { state: adopt(clone(state), cloud.doc, at(MON, '07:00')).state, base: clone(cloud.doc) };
    d.state.meta.tag = `d${i}x`;
    return d;
  });
  return { cloud, devices };
}

/** What sync.js does, without a network. -> true when it had something to send. */
export function sync(cloud, d, now) {
  const fixed = mergeInto(d.state, d.base, cloud.doc, now);
  assert.deepEqual(fixed.notes, [], 'nothing had to be repaired after putting two devices together');
  d.state = fixed.state;
  levels.foldHistory(d.state);
  const mine = sharedOf(d.state);
  const sent = stable(mine) !== stable(cloud.doc);
  if (sent) cloud.doc = mine;
  d.base = clone(mine);
  checkInvariants(d.state, now, null, { shared: true });
  return sent;
}

export function settle(cloud, devices, now) {
  for (let round = 0; round < 6; round += 1) {
    let sent = false;
    for (const d of devices) sent = sync(cloud, d, now) || sent;
    if (!sent) {
      for (const d of devices) assert.equal(stable(sharedOf(d.state)), stable(cloud.doc), 'every device shows the same');
      return;
    }
  }
  assert.fail('the devices keep sending each other changes');
}

/** Gives him `n` coins (30 at a time). */
export function coins(state, n) {
  for (let i = 0; i < n / 30; i += 1) ok(rules.grownupBonus(state, { amount: 30, reason: 'started', now: at(MON, '06:50') }));
  return state;
}
