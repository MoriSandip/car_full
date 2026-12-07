export const normalizeBatchBookingDate = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  return {
    date,
    dateKey: Number.isNaN(date.getTime())
      ? String(value)
      : date.toISOString().slice(0, 10),
  };
};
