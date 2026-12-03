import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkerValidation } from './worker.validation';

const progressSchema = WorkerValidation.cleaningProgressValidationSchema;

test('cleaning progress accepts empty photo values to remove attachments', () => {
  assert.equal(
    progressSchema.safeParse({body: {beforePhoto: ''}}).success,
    true,
  );
  assert.equal(
    progressSchema.safeParse({body: {afterPhoto: ''}}).success,
    true,
  );
});

test('cleaning progress still rejects unsupported photo values', () => {
  assert.equal(
    progressSchema.safeParse({body: {beforePhoto: 'not-an-image'}}).success,
    false,
  );
});
