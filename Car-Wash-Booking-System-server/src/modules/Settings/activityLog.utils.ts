import type { ActivitySource } from "./activityLog.model";

export const getActivitySource = (header: string | undefined): ActivitySource =>
  header === "web" || header === "mobile" ? header : "unknown";

export const sanitizeActivityPagePath = (path: string) =>
  path
    .replace(/\/[a-f\d]{24}(?=\/|$)/gi, "/:id")
    .slice(0, 300);

export const getActivityPath = (originalUrl: string) =>
  originalUrl
    .split("?")[0]
    .replace(/^\/api\/v\d+/, "")
    .replace(/\/[a-f\d]{24}(?=\/|$)/gi, "/:id")
    .slice(0, 500);

export const escapeActivitySearch = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
