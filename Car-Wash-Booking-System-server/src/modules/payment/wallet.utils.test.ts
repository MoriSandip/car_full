import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidRechargeAmount,
  loyaltyPointsForPayment,
  WALLET_RECHARGE_MAXIMUM,
  WALLET_RECHARGE_MINIMUM,
} from './wallet.utils';

test('wallet recharges enforce minimum and maximum amounts', () => {
  assert.equal(isValidRechargeAmount(WALLET_RECHARGE_MINIMUM), true);
  assert.equal(isValidRechargeAmount(WALLET_RECHARGE_MAXIMUM), true);
  assert.equal(isValidRechargeAmount(WALLET_RECHARGE_MINIMUM - 0.01), false);
  assert.equal(isValidRechargeAmount(WALLET_RECHARGE_MAXIMUM + 0.01), false);
});

test('wallet recharge amounts must use whole paise', () => {
  assert.equal(isValidRechargeAmount(100.29), true);
  assert.equal(isValidRechargeAmount(100.001), false);
});

test('loyalty points accrue only for each complete hundred rupees paid', () => {
  assert.equal(loyaltyPointsForPayment(99.99), 0);
  assert.equal(loyaltyPointsForPayment(100), 1);
  assert.equal(loyaltyPointsForPayment(299.99), 2);
  assert.equal(loyaltyPointsForPayment(300), 3);
});
