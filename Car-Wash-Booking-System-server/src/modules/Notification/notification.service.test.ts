import assert from 'node:assert/strict';
import test from 'node:test';
import { getBookingNotificationRoles } from './notification.service';

test('customer booking actions notify operational roles, not the actor', () => {
  assert.deepEqual(
    getBookingNotificationRoles('booking.created', 'CUSTOMER'),
    ['WORKER', 'ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.cancelled', 'CUSTOMER'),
    ['WORKER', 'ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.rescheduled', 'CUSTOMER'),
    ['WORKER', 'ADMIN'],
  );
});

test('worker progress actions notify the customer and administration', () => {
  assert.deepEqual(
    getBookingNotificationRoles('booking.assignment_accepted', 'WORKER'),
    ['CUSTOMER', 'ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.started', 'WORKER'),
    ['CUSTOMER', 'ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.completed', 'WORKER'),
    ['CUSTOMER', 'ADMIN'],
  );
});

test('admin changes notify both affected booking parties', () => {
  for (const action of [
    'booking.assigned',
    'booking.status_changed',
    'booking.cancelled',
  ]) {
    assert.deepEqual(
      getBookingNotificationRoles(action, 'ADMIN'),
      ['CUSTOMER', 'WORKER'],
    );
    assert.deepEqual(
      getBookingNotificationRoles(action, 'SUPER_ADMIN'),
      ['CUSTOMER', 'WORKER'],
    );
  }
  assert.deepEqual(
    getBookingNotificationRoles('booking.schedule_offer_created', 'ADMIN'),
    ['CUSTOMER'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.schedule_offer_accepted', 'CUSTOMER'),
    ['ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('booking.schedule_offer_declined', 'CUSTOMER'),
    ['ADMIN'],
  );
});

test('unknown actions produce no recipients', () => {
  assert.deepEqual(getBookingNotificationRoles('unsupported.action', 'ADMIN'), []);
});

test('payment status events notify the affected booking roles', () => {
  assert.deepEqual(
    getBookingNotificationRoles('payment.succeeded', 'ADMIN'),
    ['CUSTOMER', 'WORKER'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('payment.failed', 'SYSTEM'),
    ['CUSTOMER', 'WORKER', 'ADMIN'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('payment.refunded', 'ADMIN'),
    ['CUSTOMER', 'WORKER'],
  );
  assert.deepEqual(
    getBookingNotificationRoles('payment.refund_rejected', 'ADMIN'),
    ['CUSTOMER'],
  );
});
