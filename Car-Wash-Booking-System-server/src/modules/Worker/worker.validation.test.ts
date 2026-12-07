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

test('assignment response only accepts explicit accept or decline actions', () => {
  const schema = WorkerValidation.assignmentResponseValidationSchema;
  assert.equal(
    schema.safeParse({
      params: {id: '507f1f77bcf86cd799439011'},
      body: {response: 'accept'},
    }).success,
    true,
  );
  assert.equal(
    schema.safeParse({
      params: {id: '507f1f77bcf86cd799439011'},
      body: {response: 'ignore'},
    }).success,
    false,
  );
});

test('customer no-show report validates the assigned booking ID', () => {
  const schema = WorkerValidation.reportCustomerNoShowValidationSchema;
  assert.equal(
    schema.safeParse({
      params: {id: '507f1f77bcf86cd799439011'},
      body: {},
    }).success,
    true,
  );
  assert.equal(
    schema.safeParse({
      params: {id: 'not-an-id'},
      body: {},
    }).success,
    false,
  );
});
