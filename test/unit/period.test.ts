import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPeriod, previousPeriod, granularityOf, bucketKeys } from '../../src/domain/period.ts';
import { ValidationError } from '../../src/domain/errors.ts';

test('createPeriod counts both ends and validates the range', () => {
  assert.deepEqual(createPeriod('2026-12-01', '2026-12-31'), { from: '2026-12-01', to: '2026-12-31', days: 31 });
  assert.equal(createPeriod('2026-12-06', '2026-12-06').days, 1);
  assert.throws(() => createPeriod('2026-12-10', '2026-12-01'), ValidationError);
  assert.throws(() => createPeriod('2026-02-30', '2026-03-01'), ValidationError);
  assert.throws(() => createPeriod(undefined, '2026-03-01'), ValidationError);
  assert.throws(() => createPeriod('2000-01-01', '2026-01-01'), ValidationError);
});

test('previousPeriod is the same length, right before', () => {
  assert.deepEqual(previousPeriod(createPeriod('2026-03-01', '2026-03-31')), { from: '2026-01-29', to: '2026-02-28', days: 31 });
  assert.deepEqual(previousPeriod(createPeriod('2026-01-01', '2026-01-07')), { from: '2025-12-25', to: '2025-12-31', days: 7 });
});

test('bucketKeys zero-fills days or months', () => {
  const short = createPeriod('2026-02-27', '2026-03-02');
  assert.equal(granularityOf(short), 'day');
  assert.deepEqual(bucketKeys(short, 'day'), ['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);

  const long = createPeriod('2025-11-15', '2026-02-10');
  assert.equal(granularityOf(long), 'month');
  assert.deepEqual(bucketKeys(long, 'month'), ['2025-11', '2025-12', '2026-01', '2026-02']);
});
