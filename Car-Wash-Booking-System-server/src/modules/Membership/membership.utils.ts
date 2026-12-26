export type TDailyWashServiceOption = {
  _id: unknown;
  name: string;
};

export const calculateMembershipEndDate = (
  startDate: Date,
  validityDays: number,
): Date => {
  const endDate = new Date(startDate);
  endDate.setUTCHours(0, 0, 0, 0);
  endDate.setUTCDate(
    endDate.getUTCDate() + Math.max(1, Math.floor(validityDays)) - 1,
  );
  endDate.setUTCHours(23, 59, 59, 999);
  return endDate;
};

export const calculateAvailableMembershipWashes = (
  includedWashes: number,
  completedWashes: number,
) => Math.max(0, includedWashes - completedWashes);

export const chooseDailyWashService = <T extends TDailyWashServiceOption>(
  activeServices: T[],
  planServices: string[],
): T | undefined => {
  const planServiceNames = new Set(
    planServices.map((service) => service.trim().toLowerCase()).filter(Boolean),
  );

  return (
    activeServices.find((service) =>
      planServiceNames.has(service.name.trim().toLowerCase()),
    ) ?? activeServices[0]
  );
};
