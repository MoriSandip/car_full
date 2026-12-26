import { z } from "zod";
import { ADMIN_PERMISSION_MODULES } from "./settings.constants";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID.");
const dateKey = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Date must be a valid YYYY-MM-DD date.");
const modulePermission = z
  .object({ view: z.boolean(), manage: z.boolean() })
  .strict();

const permissions = z
  .object({
    dashboard: modulePermission,
    societies: modulePermission,
    flats: modulePermission,
    cars: modulePermission,
    customers: modulePermission,
    bookings: modulePermission,
    workers: modulePermission,
    attendancePayroll: modulePermission,
    services: modulePermission,
    memberships: modulePermission,
    payments: modulePermission,
    offers: modulePermission,
    announcements: modulePermission,
    reports: modulePermission,
    inventory: modulePermission,
    support: modulePermission,
    users: modulePermission,
    settings: modulePermission,
  })
  .strict();

const generalSettings = z
  .object({
    appName: z.string().trim().min(2).max(60),
    supportEmail: z
      .string()
      .trim()
      .max(254)
      .refine((value) => !value || z.email().safeParse(value).success),
    supportPhone: z.string().trim().max(30),
  })
  .strict();

const bookingSettings = z
  .object({
    allowSameDayBookings: z.boolean(),
    maxAdvanceDays: z.number().int().min(1).max(3650),
    cancellationCutoffHours: z.number().int().min(0).max(720),
    reschedulingCutoffHours: z.number().int().min(0).max(720),
  })
  .strict();

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const clockMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const shiftsOverlap = (
  first: { opensAt: string; closesAt: string },
  second: { opensAt: string; closesAt: string },
) => {
  const normalizeEnd = (shift: { opensAt: string; closesAt: string }) => {
    const start = clockMinutes(shift.opensAt);
    const end = clockMinutes(shift.closesAt);
    return end <= start ? end + 24 * 60 : end;
  };
  const firstStart = clockMinutes(first.opensAt);
  const firstEnd = normalizeEnd(first);
  const secondStart = clockMinutes(second.opensAt);
  const secondEnd = normalizeEnd(second);

  return [-24 * 60, 0, 24 * 60].some((offset) => {
    const start = secondStart + offset;
    const end = secondEnd + offset;
    return firstStart < end && start < firstEnd;
  });
};
const shiftHours = z
  .object({ opensAt: clockTime, closesAt: clockTime })
  .strict()
  .refine((hours) => hours.opensAt !== hours.closesAt, {
    message: "Opening and closing times must be different.",
    path: ["closesAt"],
  });
const businessHour = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isOpen: z.boolean(),
    opensAt: clockTime,
    closesAt: clockTime,
    secondShift: shiftHours.nullable().optional(),
  })
  .strict()
  .superRefine((hours, ctx) => {
    if (hours.isOpen && hours.opensAt === hours.closesAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Opening and closing times must be different.",
        path: ["closesAt"],
      });
    }

    const secondShift = hours.secondShift;
    if (
      hours.isOpen &&
      secondShift &&
      shiftsOverlap(
        { opensAt: hours.opensAt, closesAt: hours.closesAt },
        secondShift,
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Operating-hour shifts must not overlap.",
        path: ["secondShift"],
      });
    }
  });
const operationsSettings = z
  .object({
    businessHours: z
      .array(businessHour)
      .length(7)
      .refine(
        (hours) =>
          new Set(hours.map((day) => day.dayOfWeek)).size === 7,
        "Business hours must configure each weekday exactly once.",
      ),
    holidays: z
      .array(
        z
          .object({
            date: dateKey,
            label: z.string().trim().min(1).max(120),
          })
          .strict(),
      )
      .max(100)
      .refine(
        (holidays) =>
          new Set(holidays.map((holiday) => holiday.date)).size ===
          holidays.length,
        "Holiday dates must be unique.",
      ),
    bookingSuspended: z.boolean(),
    suspensionReason: z.string().trim().max(250),
    weatherPause: z.boolean(),
    weatherMessage: z.string().trim().max(250),
    waterAvailable: z.boolean(),
    equipmentAvailable: z.boolean(),
    servicePriceOverrides: z
      .array(
        z
          .object({
            serviceId: objectId,
            price: z.number().finite().min(0).max(10_000_000),
          })
          .strict(),
      )
      .max(100)
      .refine(
        (overrides) =>
          new Set(overrides.map((override) => override.serviceId)).size ===
          overrides.length,
        "A service can have only one location-specific price.",
      ),
  })
  .strict();

const appSettingsSchema = z
  .object({
    general: generalSettings,
    booking: bookingSettings,
    operations: operationsSettings.optional(),
  })
  .strict();

export const createRoleSchema = z.object({
  body: z.object({
    name: z.string().trim().min(3).max(60),
    description: z.string().trim().max(250).optional(),
    permissions,
  }),
});

export const updateRoleSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      name: z.string().trim().min(3).max(60).optional(),
      description: z.string().trim().max(250).optional(),
      permissions: permissions.optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0),
});

export const roleIdSchema = z.object({
  params: z.object({ id: objectId }),
});

export const adminUserRoleSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      adminRoleId: objectId,
      companyId: objectId,
    })
    .strict(),
});

export const updateAdminAccountSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().min(7).max(30).optional(),
      adminRoleId: objectId.optional(),
      companyId: objectId.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0)
    .refine(
      (body) =>
        (body.adminRoleId === undefined) === (body.companyId === undefined),
      { message: "Company and permission role must be updated together." },
    ),
});

export const adminUserStatusSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).strict(),
});

export const adminAuditLogQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    companyId: objectId.optional(),
    sortBy: z.enum([
      "createdAt", "actorEmail", "actorRole", "action", "targetType", "targetId", "companyId",
    ]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
});

export const adminUsersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(["name", "email", "companyId", "adminRoleId", "userStatus"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).strict(),
});

export const activityLogQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    role: z.enum(["ADMIN", "SUPER_ADMIN", "CUSTOMER", "WORKER", "USER"]).optional(),
    source: z.enum(["web", "mobile", "unknown"]).optional(),
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "PAGE_VIEW"]).optional(),
    statusCode: z.coerce.number().int().min(100).max(599).optional(),
    from: dateKey.optional(),
    to: dateKey.optional(),
    search: z.string().trim().max(100).optional(),
    companyId: objectId.optional(),
    sortBy: z.enum([
      "createdAt", "actorName", "actorEmail", "actorRole", "actorId", "method",
      "path", "statusCode", "source", "companyId", "ip", "durationMs", "userAgent",
    ]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).refine(
    ({ from, to }) => !from || !to || from <= to,
    { message: "Start date must not be after end date." },
  ),
});

export const activityPageViewSchema = z.object({
  body: z.object({
    path: z.string()
      .trim()
      .min(1)
      .max(300)
      .regex(/^\/[a-zA-Z0-9/_:-]*$/, "Page path must be a relative application path."),
  }).strict(),
});

export const configQuerySchema = z.object({
  query: z.object({ societyId: objectId.optional() }),
});

export const settingsSocietyQuerySchema = z.object({
  query: z.object({ companyId: objectId.optional() }),
});

export const publicSettingsQuerySchema = z.object({
  query: z.object({ societyId: objectId.optional() }),
});

export const updateConfigSchema = z.object({
  body: z
    .object({
      societyId: objectId.optional(),
      settings: appSettingsSchema,
    })
    .strict(),
});

export const resetSocietyConfigSchema = z.object({
  query: z.object({ societyId: objectId }),
});

export const permissionModules = ADMIN_PERMISSION_MODULES;
