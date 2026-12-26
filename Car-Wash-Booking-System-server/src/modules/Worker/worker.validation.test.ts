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

test('vehicle inspection requires every answer and notes for flagged conditions', () => {
  const inspection = {
    vehicleCategoryMatches: 'Yes',
    heavyDirt: 'No',
    petHairOrStains: 'No',
    preExistingDamage: 'No',
    serviceApplicable: 'Yes',
    waterAvailable: 'Yes',
    electricityAvailable: 'Yes',
    additionalServiceRequested: 'No',
  };
  assert.equal(
    progressSchema.safeParse({body: {vehicleInspection: inspection}}).success,
    true,
  );
  assert.equal(
    progressSchema.safeParse({
      body: {
        vehicleInspection: {...inspection, preExistingDamage: 'Yes'},
      },
    }).success,
    false,
  );
  assert.equal(
    progressSchema.safeParse({
      body: {
        vehicleInspection: {...inspection, waterAvailable: 'Maybe'},
      },
    }).success,
    false,
  );
});

test('vehicle inspection requires a note when the selected service is inapplicable', () => {
  const inspection = {
    vehicleCategoryMatches: 'Yes',
    heavyDirt: 'No',
    petHairOrStains: 'No',
    preExistingDamage: 'No',
    serviceApplicable: 'No',
    waterAvailable: 'Yes',
    electricityAvailable: 'Yes',
    additionalServiceRequested: 'No',
  };
  assert.equal(
    progressSchema.safeParse({body: {vehicleInspection: inspection}}).success,
    false,
  );
  assert.equal(
    progressSchema.safeParse({
      body: {vehicleInspection: {...inspection, notes: 'Service is unsuitable'}},
    }).success,
    true,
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

test('work completion requires a six-digit customer OTP', () => {
  const schema = WorkerValidation.workActionValidationSchema;
  const params = {id: '507f1f77bcf86cd799439011'};
  assert.equal(
    schema.safeParse({params, body: {action: 'done', completionOtp: '012345'}})
      .success,
    true,
  );
  assert.equal(
    schema.safeParse({params, body: {action: 'done'}}).success,
    false,
  );
  assert.equal(
    schema.safeParse({
      params,
      body: {action: 'done', completionOtp: '12345'},
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({
      params,
      body: {action: 'start', completionOtp: '012345'},
    }).success,
    false,
  );
});

test('worker ETA updates accept bounded positive minute estimates', () => {
  const schema = WorkerValidation.updateAssignedBookingEtaValidationSchema;
  const params = {id: '507f1f77bcf86cd799439011'};
  assert.equal(
    schema.safeParse({params, body: {etaMinutes: 30}}).success,
    true,
  );
  assert.equal(
    schema.safeParse({params, body: {etaMinutes: 0}}).success,
    false,
  );
  assert.equal(
    schema.safeParse({params, body: {etaMinutes: 361}}).success,
    false,
  );
});

test('worker verification requires an explicit admin confirmation and valid ID', () => {
  const schema = WorkerValidation.verifyWorkerIdentityValidationSchema;
  const params = {id: '507f1f77bcf86cd799439011'};
  assert.equal(schema.safeParse({params, body: {confirm: true}}).success, true);
  assert.equal(schema.safeParse({params, body: {confirm: false}}).success, false);
  assert.equal(
    schema.safeParse({params: {id: 'not-an-id'}, body: {confirm: true}})
      .success,
    false,
  );
});
