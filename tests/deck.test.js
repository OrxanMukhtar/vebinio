import test from 'node:test';
import assert from 'node:assert/strict';
import { wrap, pose, settle, nearest } from '../public/us/demo/deck.js';

test('the deck loops, so the last card sits left of the first', () => {
  assert.equal(wrap(4, 5), -1); assert.equal(wrap(-4, 5), 1); assert.equal(wrap(12, 5), 2); assert.equal(wrap(0, 5), 0);
});
test('the middle card is full size and cards shrink, mirror and fade outward', () => {
  assert.deepEqual(pose(0), { x: 0, scale: 1, shade: 0, alpha: 1 });
  assert.equal(pose(1).x, -pose(-1).x);
  assert.ok(pose(1).scale < 1 && pose(2).scale < pose(1).scale && pose(2).x > pose(1).x);
  assert.equal(pose(2).alpha, 1); assert.equal(pose(2.5).alpha, 0);
});
test('a slow release snaps to the closest card and a flick carries on, at most one more card', () => {
  assert.equal(settle(1.4, 0), 1); assert.equal(settle(1.3, 3), 2); assert.equal(settle(1.3, 60), 2); assert.equal(settle(1, -60), 0);
});
test('the nearest free cabin is found in either direction', () => {
  assert.equal(nearest(0, [false, false, true, false, true]), 4);
  assert.equal(nearest(1, [false, true, true, false, false]), 1);
  assert.equal(nearest(1, [false, false, false, false, false]), 1);
});
