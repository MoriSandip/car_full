import { Types } from "mongoose";
import { UserActivityLog } from "./activityLog.model";
import { escapeActivitySearch } from "./activityLog.utils";

type ActivityLogFilters = {
  page: number;
  limit: number;
  role?: string;
  source?: string;
  method?: string;
  statusCode?: number;
  from?: string;
  to?: string;
  search?: string;
  companyId?: string;
};

const getActivityLogs = async (filters: ActivityLogFilters) => {
  const query: Record<string, unknown> = {};
  if (filters.role) query.actorRole = filters.role;
  if (filters.source) query.source = filters.source;
  if (filters.method) query.method = filters.method;
  if (filters.statusCode) query.statusCode = filters.statusCode;
  if (filters.companyId) query.companyId = new Types.ObjectId(filters.companyId);
  if (filters.from || filters.to) {
    const createdAt: Record<string, Date> = {};
    if (filters.from) createdAt.$gte = new Date(`${filters.from}T00:00:00.000Z`);
    if (filters.to) {
      const endExclusive = new Date(`${filters.to}T00:00:00.000Z`);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      createdAt.$lt = endExclusive;
    }
    query.createdAt = createdAt;
  }
  if (filters.search) {
    const expression = new RegExp(escapeActivitySearch(filters.search), "i");
    query.$or = [
      { actorName: expression },
      { actorEmail: expression },
      { path: expression },
      { method: expression },
    ];
  }

  const [items, total] = await Promise.all([
    UserActivityLog.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .populate("companyId", "name")
      .lean(),
    UserActivityLog.countDocuments(query),
  ]);
  return {
    items,
    total,
    page: filters.page,
    limit: filters.limit,
    pages: Math.max(1, Math.ceil(total / filters.limit)),
  };
};

export const ActivityLogService = { getActivityLogs };
