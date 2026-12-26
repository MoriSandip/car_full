export const getApiList = <T,>(response: unknown): T[] => {
  if (!response || typeof response !== "object") return [];

  const root = response as Record<string, unknown>;
  const data = root.data;
  const nested =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : undefined;
  const candidates = [
    data,
    root.result,
    root.results,
    root.docs,
    nested?.data,
    nested?.result,
    nested?.results,
    nested?.docs,
    nested?.societies,
    nested?.flats,
  ];

  return (
    candidates.find((candidate): candidate is T[] =>
      Array.isArray(candidate),
    ) ?? []
  );
};
