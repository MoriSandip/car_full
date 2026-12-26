import assert from 'node:assert/strict';
import test from 'node:test';
import { assertCashCollectedBeforeCompletion } from './cashCollection.validation';

test('unpaid cash bookings cannot complete without confirmed collection', () => {
  assert.throws(
    () => assertCashCollectedBeforeCompletion('done', true, false),
    /Confirm cash collection/,
  );
  assert.throws(
    () => assertCashCollectedBeforeCompletion('done', true),
    /Confirm cash collection/,
  );
});

test('cash confirmation is required only for unpaid cash completion', () => {
  assert.doesNotThrow(() =>
    assertCashCollectedBeforeCompletion('done', true, true),
  );
  assert.doesNotThrow(() =>
    assertCashCollectedBeforeCompletion('done', false, undefined),
  );
  assert.doesNotThrow(() =>
    assertCashCollectedBeforeCompletion('start', true, undefined),
  );
});
