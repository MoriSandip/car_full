export const testRunId =
  process.env.E2E_TEST_RUN_ID?.trim() || "not-configured";

export const uniqueName = (prefix: string) =>
  `${prefix} E2E ${testRunId} ${Date.now()}`;

export const uniqueEmail = (prefix: string) =>
  `${prefix}.e2e.${testRunId}.${Date.now()}@example.test`
    .replace(/[^a-z0-9.@]/gi, "")
    .toLowerCase();

export const uniquePhone = () =>
  `9${String(Date.now()).slice(-9)}`;

export const futureDate = (daysAhead = 1) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
};
