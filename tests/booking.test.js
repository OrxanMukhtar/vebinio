import test from 'node:test';
import assert from 'node:assert/strict';
import { nightsBetween, todayIn, validateRequest } from '../server/booking.js';
import { sites } from '../server/sites.js';

const site = sites['reclusia-demo'];
const now = new Date('2027-03-01T18:00:00Z');
const good = { unit: 'hermit', arrival: '2027-03-09', departure: '2027-03-12', guests: 2, name: ' Ann Lee ', email: 'ann@example.com', phone: '(555) 010-0199', note: '' };
const fails = (change, field) => assert.ok(validateRequest(site, { ...good, ...change }, now).errors?.[field], `${field} ${JSON.stringify(change)}`);

test('a stay covers its nights but not the departure day', () =>
  assert.deepEqual(nightsBetween('2027-02-27', '2027-03-02'), ['2027-02-27', '2027-02-28', '2027-03-01']));
test('daylight saving changes do not add or drop a night', () =>
  assert.equal(nightsBetween('2027-03-13', '2027-03-16').length, 3));
test('today follows the property time zone', () => {
  const t = new Date('2027-03-02T04:00:00Z');
  assert.equal(todayIn('America/Denver', t), '2027-03-01');
  assert.equal(todayIn('Asia/Baku', t), '2027-03-02');
});
test('a good request is trimmed and priced by the server', () => {
  const { value } = validateRequest(site, { ...good, total: 1 }, now);
  assert.equal(value.name, 'Ann Lee');
  assert.equal(value.total, 189 * 3 + 85);
});
test('bad dates are refused', () => {
  fails({ arrival: '2027-02-28' }, 'dates');
  fails({ departure: '2027-03-09' }, 'dates');
  fails({ arrival: '2027-02-30' }, 'dates');
  fails({ arrival: 'soon' }, 'dates');
  fails({ departure: '2027-04-20' }, 'dates');
  fails({ arrival: '2029-03-09', departure: '2029-03-12' }, 'dates');
});
test('guest count must fit the cabin', () => {
  fails({ guests: 3 }, 'guests'); fails({ guests: 0 }, 'guests'); fails({ guests: 1.5 }, 'guests');
});
test('contact details are required and limited', () => {
  fails({ name: ' ' }, 'name'); fails({ email: 'nope' }, 'email'); fails({ phone: '12' }, 'phone');
  fails({ note: 'x'.repeat(1001) }, 'note'); fails({ name: { a: 1 } }, 'name');
});
test('unknown or inherited unit names are refused', () => {
  fails({ unit: 'castle' }, 'unit'); fails({ unit: 'constructor' }, 'unit');
});
