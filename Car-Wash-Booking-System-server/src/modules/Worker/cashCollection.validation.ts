import AppError from '../../app/errors/AppError';

export const assertCashCollectedBeforeCompletion = (
  action: string,
  isUnpaidCashBooking: boolean,
  cashReceived?: boolean,
) => {
  if (
    action === 'done' &&
    isUnpaidCashBooking &&
    cashReceived !== true
  ) {
    throw new AppError(
      400,
      'Confirm cash collection before completing this booking',
    );
  }
};
