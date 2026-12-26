export type TDailyWashServiceOption = {
  _id: unknown;
  name: string;
};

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
