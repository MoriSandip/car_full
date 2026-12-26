export const GLOBAL_ERROR_EVENT = "carwash:global-error";

export const dispatchGlobalError = (messages: string | string[]) => {
  if (typeof window === "undefined") return;
  const normalized = (Array.isArray(messages) ? messages : [messages])
    .map((message) => message.trim())
    .filter(Boolean);
  if (!normalized.length) return;
  window.dispatchEvent(
    new CustomEvent(GLOBAL_ERROR_EVENT, { detail: normalized }),
  );
};
