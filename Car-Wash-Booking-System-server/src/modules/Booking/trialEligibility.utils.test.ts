import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createTrialIdentityKey,
  isTrialDateEligible,
  minimumTrialBookingDateKey,
  normalizeTrialPhone,
  normalizeTrialVehicleRegistration,
} from './trialEligibility.utils';

test('trial booking lead time starts four India calendar days ahead', () => {
  const beforeIndiaMidnight = new Date('2030-07-12T18:29:00.000Z');
  const afterIndiaMidnight = new Date('2030-07-12T18:31:00.000Z');

  assert.equal(minimumTrialBookingDateKey(beforeIndiaMidnight), '2030-07-16');
  assert.equal(minimumTrialBookingDateKey(afterIndiaMidnight), '2030-07-17');
  assert.equal(
    isTrialDateEligible(new Date('2030-07-16T00:00:00.000Z'), beforeIndiaMidnight),
    true,
  );
  assert.equal(
    isTrialDateEligible(new Date('2030-07-15T00:00:00.000Z'), beforeIndiaMidnight),
    false,
  );
});

test('trial identity keys normalize Indian phone and vehicle registration', () => {
  assert.equal(normalizeTrialPhone('+91 98765-43210'), '9876543210');
  assert.equal(
    normalizeTrialVehicleRegistration('ka 05-mj 1234'),
    'KA05MJ1234',
  );
  assert.throws(() => normalizeTrialPhone('12345'));
  assert.throws(() => normalizeTrialVehicleRegistration('---'));
  assert.equal(
    createTrialIdentityKey('9876543210', 'secret'),
    createTrialIdentityKey('9876543210', 'secret'),
  );
  assert.notEqual(
    createTrialIdentityKey('9876543210', 'secret'),
    createTrialIdentityKey('9876543210', 'other-secret'),
  );
});
