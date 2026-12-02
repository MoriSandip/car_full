export const WALLET_RECHARGE_MINIMUM = 100;
export const WALLET_RECHARGE_MAXIMUM = 50_000;
export const LOYALTY_RUPEES_PER_POINT = 100;

export const isValidRechargeAmount = (amount: number) =>
  Number.isFinite(amount) &&
  amount >= WALLET_RECHARGE_MINIMUM &&
  amount <= WALLET_RECHARGE_MAXIMUM &&
  Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-8;

export const loyaltyPointsForPayment = (amount: number) =>
  Math.floor((amount + Number.EPSILON) / LOYALTY_RUPEES_PER_POINT);
