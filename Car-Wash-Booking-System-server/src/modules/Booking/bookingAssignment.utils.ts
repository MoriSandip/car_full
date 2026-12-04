type WorkerCandidate = {
  _id: unknown;
};

type WorkerBookingLoad = {
  _id: unknown;
  count: number;
};

export const selectLeastLoadedWorker = <T extends WorkerCandidate>(
  workers: T[],
  loads: WorkerBookingLoad[],
): T | null => {
  if (workers.length === 0) return null;

  const loadByWorker = new Map(
    loads.map((row) => [String(row._id), Number(row.count)]),
  );
  return [...workers].sort(
    (left, right) =>
      (loadByWorker.get(String(left._id)) ?? 0) -
        (loadByWorker.get(String(right._id)) ?? 0) ||
      String(left._id).localeCompare(String(right._id)),
  )[0];
};
