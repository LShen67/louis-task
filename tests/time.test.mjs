import test from 'node:test';
import assert from 'node:assert/strict';

import {
  dayKey, isDayKey, addDays, diffDays, weekdayOf, mondayOf, hm, fmtHm, atTime, minutesOf, parts, partAt,
  isGoodnight, shopIsOpen, goodnightStart, lastGoodnightStart, weekdayName, dayLabel, laterDay, toDate, sleepWindow,
} from '../js/time.js';
import { defaultSettings } from '../js/defaults.js';
import { at } from './kit.test.mjs';

test('time: dayKey is the local calendar date', () => {
  assert.equal(dayKey(new Date(2027, 0, 4, 0, 0, 0)), '2027-01-04');
  assert.equal(dayKey(new Date(2027, 0, 4, 23, 59, 59)), '2027-01-04');
  assert.equal(dayKey(new Date(2027, 11, 31, 12, 0, 0)), '2027-12-31');
  assert.equal(dayKey(new Date(2027, 0, 4, 12).toISOString()), '2027-01-04');
  assert.throws(() => dayKey(undefined), TypeError);
  assert.throws(() => dayKey('not a date'), TypeError);
  assert.throws(() => toDate(null), TypeError);
});

test('time: isDayKey accepts only real dates', () => {
  assert.equal(isDayKey('2027-01-04'), true);
  assert.equal(isDayKey('2028-02-29'), true);
  assert.equal(isDayKey('2027-02-29'), false);
  assert.equal(isDayKey('2027-13-01'), false);
  assert.equal(isDayKey('2027-1-4'), false);
  assert.equal(isDayKey(20270104), false);
  assert.equal(isDayKey(null), false);
});

test('time: addDays and diffDays cross months, years, leap days and clock changes', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2027-01-04', 0), '2027-01-04');
  // The last Sundays of March and October (clock changes in many places) are ordinary days here.
  assert.equal(addDays('2027-03-27', 1), '2027-03-28');
  assert.equal(addDays('2027-03-28', 1), '2027-03-29');
  assert.equal(addDays('2027-10-30', 1), '2027-10-31');
  assert.equal(addDays('2027-10-31', 1), '2027-11-01');
  assert.equal(diffDays('2027-01-10', '2027-01-04'), 6);
  assert.equal(diffDays('2027-01-04', '2027-01-10'), -6);
  assert.equal(diffDays('2027-04-01', '2027-03-01'), 31);
  let d = '2027-01-01';
  for (let i = 0; i < 400; i += 1) d = addDays(d, 1);
  assert.equal(diffDays(d, '2027-01-01'), 400);
});

test('time: weekdays follow JavaScript and weeks start on Monday', () => {
  assert.equal(weekdayOf('2027-01-03'), 0); // Sunday
  assert.equal(weekdayOf('2027-01-04'), 1); // Monday
  assert.equal(weekdayOf('2027-01-09'), 6); // Saturday
  assert.equal(mondayOf('2027-01-04'), '2027-01-04');
  assert.equal(mondayOf('2027-01-06'), '2027-01-04');
  assert.equal(mondayOf('2027-01-10'), '2027-01-04'); // Sunday belongs to the week that began on Monday
  assert.equal(mondayOf('2027-01-11'), '2027-01-11');
  assert.equal(weekdayName('2027-01-04'), 'Mon');
  assert.equal(weekdayName('2027-01-10', true), 'Sunday');
  assert.equal(dayLabel('2027-01-04'), '4 Jan');
});

test('time: hm, fmtHm, atTime and minutesOf', () => {
  assert.equal(hm('07:30'), 450);
  assert.equal(hm('00:00'), 0);
  assert.equal(hm('23:59'), 1439);
  assert.equal(hm('7:05'), 425);
  assert.ok(Number.isNaN(hm('24:00')));
  assert.ok(Number.isNaN(hm('12:60')));
  assert.ok(Number.isNaN(hm('noon')));
  assert.ok(Number.isNaN(hm(730)));
  assert.equal(fmtHm(450), '07:30');
  assert.equal(fmtHm(0), '00:00');
  assert.equal(fmtHm(1080), '18:00');
  const d = atTime('2027-01-04', 450);
  assert.equal(d.getFullYear(), 2027);
  assert.equal(d.getMonth(), 0);
  assert.equal(d.getDate(), 4);
  assert.equal(d.getHours(), 7);
  assert.equal(d.getMinutes(), 30);
  assert.equal(minutesOf(d), 450);
  assert.equal(dayKey(atTime('2027-01-04', 1439)), '2027-01-04');
});

test('time: laterDay', () => {
  assert.equal(laterDay('2027-01-04', '2027-01-05'), '2027-01-05');
  assert.equal(laterDay('2027-01-06', '2027-01-05'), '2027-01-06');
  assert.equal(laterDay(null, '2027-01-05'), '2027-01-05');
  assert.equal(laterDay('2027-01-05', undefined), '2027-01-05');
});

test('time: the parts of the day with the default times (wake 07:00, lights-out 20:00)', () => {
  const p = parts(defaultSettings());
  assert.equal(fmtHm(p.morning), '06:30'); // 30 minutes before wake-up
  assert.equal(fmtHm(p.afternoon), '12:00');
  assert.equal(fmtHm(p.evening), '17:30');
  assert.equal(fmtHm(p.goodnight), '19:00'); // 1 hour before lights-out
  assert.equal(fmtHm(p.shopOpen), '06:30');
  assert.equal(fmtHm(p.shopClose), '18:00'); // 2 hours before lights-out
});

test('time: the parts follow the two times a grown-up sets', () => {
  const p = parts({ wake: '06:15', lightsOut: '21:00' });
  assert.equal(fmtHm(p.morning), '05:45');
  assert.equal(fmtHm(p.goodnight), '20:00');
  assert.equal(fmtHm(p.shopOpen), '05:45');
  assert.equal(fmtHm(p.shopClose), '19:00');
  assert.equal(fmtHm(p.evening), '17:30');
  // An early lights-out pulls the evening forward so it still ends when Goodnight starts.
  const early = parts({ wake: '07:00', lightsOut: '18:30' });
  assert.equal(fmtHm(early.goodnight), '17:30');
  assert.ok(early.evening < early.goodnight);
  assert.ok(early.afternoon < early.evening);
  // Nonsense falls back to the defaults.
  assert.deepEqual(parts({ wake: 'x', lightsOut: 12 }), parts(defaultSettings()));
  assert.deepEqual(parts(undefined), parts(defaultSettings()));
});

test('time: partAt names the part of the day', () => {
  const s = defaultSettings();
  const day = '2027-01-04';
  assert.equal(partAt(s, at(day, '06:29')), 'goodnight');
  assert.equal(partAt(s, at(day, '06:30')), 'morning');
  assert.equal(partAt(s, at(day, '11:59')), 'morning');
  assert.equal(partAt(s, at(day, '12:00')), 'afternoon');
  assert.equal(partAt(s, at(day, '17:29')), 'afternoon');
  assert.equal(partAt(s, at(day, '17:30')), 'evening');
  assert.equal(partAt(s, at(day, '18:59')), 'evening');
  assert.equal(partAt(s, at(day, '19:00')), 'goodnight');
  assert.equal(partAt(s, at(day, '23:30')), 'goodnight');
  assert.equal(partAt(s, at(day, '00:10')), 'goodnight');
});

test('time: Goodnight only exists while the setting is on', () => {
  const on = defaultSettings();
  const off = { ...defaultSettings(), goodnight: false };
  const day = '2027-01-04';
  assert.equal(isGoodnight(on, at(day, '19:00')), true);
  assert.equal(isGoodnight(on, at(day, '18:59')), false);
  assert.equal(isGoodnight(on, at(day, '03:00')), true);
  assert.equal(isGoodnight(on, at(day, '06:30')), false);
  assert.equal(isGoodnight(off, at(day, '19:00')), false);
  assert.equal(isGoodnight(off, at(day, '03:00')), false);
  assert.equal(partAt(off, at(day, '21:00')), 'evening');
  assert.equal(partAt(off, at(day, '03:00')), 'morning');
});

test('time: the shop is open from the morning until 2 hours before lights-out', () => {
  const s = defaultSettings();
  const day = '2027-01-04';
  assert.equal(shopIsOpen(s, at(day, '06:29')), false);
  assert.equal(shopIsOpen(s, at(day, '06:30')), true);
  assert.equal(shopIsOpen(s, at(day, '17:59')), true);
  assert.equal(shopIsOpen(s, at(day, '18:00')), false);
  assert.equal(shopIsOpen(s, at(day, '22:00')), false);
  const late = { ...s, lightsOut: '21:30' };
  assert.equal(shopIsOpen(late, at(day, '19:00')), true);
  assert.equal(shopIsOpen(late, at(day, '19:30')), false);
});

test('time: goodnightStart and lastGoodnightStart', () => {
  const s = defaultSettings();
  assert.equal(goodnightStart(s, '2027-01-04').getTime(), at('2027-01-04', '19:00').getTime());
  assert.equal(lastGoodnightStart(s, at('2027-01-04', '19:05')).getTime(), at('2027-01-04', '19:00').getTime());
  assert.equal(lastGoodnightStart(s, at('2027-01-04', '19:00')).getTime(), at('2027-01-04', '19:00').getTime());
  assert.equal(lastGoodnightStart(s, at('2027-01-04', '10:00')).getTime(), at('2027-01-03', '19:00').getTime());
  assert.equal(lastGoodnightStart(s, at('2027-01-05', '02:00')).getTime(), at('2027-01-04', '19:00').getTime());
});

test('time: the sleep window line for the setup wizard', () => {
  assert.deepEqual(sleepWindow(defaultSettings()), { hours: 11, ok: true, text: '11 hours, inside the 9 to 12 advised for ages 6 to 12' });
  assert.deepEqual(sleepWindow({ wake: '06:30', lightsOut: '20:00' }), { hours: 10.5, ok: true, text: '10.5 hours, inside the 9 to 12 advised for ages 6 to 12' });
  assert.equal(sleepWindow({ wake: '06:00', lightsOut: '22:00' }).ok, false);
  assert.equal(sleepWindow({ wake: '06:00', lightsOut: '22:00' }).text, '8 hours: less than the 9 to 12 advised for ages 6 to 12');
  assert.equal(sleepWindow({ wake: '09:00', lightsOut: '19:00' }).text, '14 hours: more than the 9 to 12 advised for ages 6 to 12');
  assert.equal(sleepWindow({ wake: '07:00', lightsOut: '22:00' }).ok, true); // 9 hours
  assert.equal(sleepWindow({ wake: '07:00', lightsOut: '19:00' }).ok, true); // 12 hours
});

test('time: for every pair of times a grown-up can set, the parts of the day stay in order', () => {
  for (let wake = 5 * 60; wake <= 10 * 60; wake += 15) {
    for (let lights = 18 * 60; lights <= 23 * 60; lights += 15) {
      const settings = { wake: fmtHm(wake), lightsOut: fmtHm(lights), goodnight: true };
      const p = parts(settings);
      const label = `${settings.wake} / ${settings.lightsOut}`;
      assert.ok(p.morning < p.afternoon && p.afternoon < p.evening && p.evening < p.goodnight, label);
      assert.ok(p.goodnight < 24 * 60 && p.shopOpen < p.shopClose && p.shopClose <= p.goodnight, label);
      assert.equal(p.morning, wake - 30, label);
      assert.equal(p.goodnight, lights - 60, label);
      // Every minute of the day belongs to exactly one part, and the parts come in order.
      const order = ['goodnight', 'morning', 'afternoon', 'evening', 'goodnight'];
      let step = 0;
      for (let m = 0; m < 24 * 60; m += 5) {
        const part = partAt(settings, atTime('2027-01-04', m));
        while (order[step] !== part) {
          step += 1;
          assert.ok(step < order.length, `${label} at ${fmtHm(m)}: ${part}`);
        }
      }
      assert.equal(step, 4, label);
    }
  }
});
