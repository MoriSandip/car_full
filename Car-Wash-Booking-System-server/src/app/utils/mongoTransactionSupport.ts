export const supportsMongoTransactions = (hello: unknown) => {
  if (!hello || typeof hello !== "object") return false;
  const response = hello as { setName?: unknown; msg?: unknown };
  return (
    (typeof response.setName === "string" && response.setName.length > 0) ||
    response.msg === "isdbgrid"
  );
};
