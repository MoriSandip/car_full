export const isDecimalInput = (value: string) =>
  /^\d*(?:\.\d{0,2})?$/.test(value);

export const parsePriceInput = (value: string): number | null => {
  const normalized = value.trim();
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
