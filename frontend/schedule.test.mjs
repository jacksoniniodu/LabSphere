import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overlaps, requiredThrough, suggestedSlot } from './src/schedule.ts';

const slot = (start, end, equipmentId = 1) => ({
  equipmentId,
  startsAt: new Date(2030, 4, 2, start).toISOString(),
  endsAt: new Date(2030, 4, 2, end).toISOString(),
});

test('adjacent slots and other instruments stay available', () => {
  const start = new Date(2030, 4, 2, 10).getTime();
  const end = start + 3600000;
  assert.equal(overlaps([slot(9, 10), slot(11, 12), slot(10, 11, 2)], 1, start, end), false);
  assert.equal(overlaps([slot(9, 11)], 1, start, end), true);
});

test('training covers the last occupied day in UTC', () => {
  assert.equal(requiredThrough(Date.parse('2030-05-02T00:00:00Z')), '2030-05-01');
  assert.equal(requiredThrough(Date.parse('2030-05-02T00:00:01Z')), '2030-05-02');
});

test('the next free hour skips consecutive bookings regardless of order', () => {
  const now = new Date(2030, 4, 1, 14);
  const result = suggestedSlot([slot(10, 12), slot(9, 10), slot(12, 15, 2)], 1, now);
  assert.deepEqual(result, { start: '2030-05-02T12:00', end: '2030-05-02T13:00' });
});
