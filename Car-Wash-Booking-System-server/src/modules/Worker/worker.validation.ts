
import { z } from 'zod';
import {
  isValidImageReference,
  MAX_IMAGE_DATA_URL_LENGTH,
  MAX_IMAGE_SIZE_BYTES,
} from '../../app/utils/imageStorage';
import { WORKER_STATUS } from './worker.constant';
 
const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Invalid date');

const societyIds = z
  .array(z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid society ID'))
  .min(1, 'Assign the worker to at least one society')
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, 'Society IDs must be unique');

const cleaningPhoto = (label: string) =>
  z
    .string()
    .max(MAX_IMAGE_DATA_URL_LENGTH, `${label} must be 5 MB or smaller`)
    .regex(
      /^data:image\/(jpeg|png|webp);base64,/,
      `${label} must be a supported image`,
    )
    .refine(
      (value) =>
        Math.floor(((value.length - value.indexOf(',') - 1) * 3) / 4) <=
        MAX_IMAGE_SIZE_BYTES,
      `${label} must be 5 MB or smaller`,
    );

const vehicleInspectionSchema = z
  .object({
    vehicleCategoryMatches: z.enum(['Yes', 'No']),
    heavyDirt: z.enum(['Yes', 'No']),
    petHairOrStains: z.enum(['Yes', 'No']),
    preExistingDamage: z.enum(['Yes', 'No']),
    serviceApplicable: z.enum(['Yes', 'No']),
    waterAvailable: z.enum(['Yes', 'No']),
    electricityAvailable: z.enum(['Yes', 'No']),
    additionalServiceRequested: z.enum(['Yes', 'No']),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((inspection, context) => {
    const observationsNeedNotes =
      inspection.vehicleCategoryMatches === 'No' ||
      inspection.heavyDirt === 'Yes' ||
      inspection.petHairOrStains === 'Yes' ||
      inspection.preExistingDamage === 'Yes' ||
      inspection.serviceApplicable === 'No' ||
      inspection.waterAvailable === 'No' ||
      inspection.electricityAvailable === 'No' ||
      inspection.additionalServiceRequested === 'Yes';

    if (observationsNeedNotes && !inspection.notes?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message: 'Add inspection notes for any vehicle or service concern',
      });
    }
  });

const createWorkerValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Invalid email'),
    phone: z.string().min(1, 'Phone is required'),
    societyIds,
    password: z.string().min(8, 'Password must be at least 8 characters'),
    status: z.nativeEnum(WORKER_STATUS).optional(),
    address: z.string().optional(),
    imageUrl: z
      .string()
      .trim()
      .max(2048)
      .refine(isValidImageReference, 'Invalid image URL or local image path')
      .optional()
      .or(z.literal('')),
    monthlySalary: z.coerce.number().finite().positive(),
    isExperienced: z.boolean().optional(),
    isTrialWorker: z.boolean().optional(),
  }),
});

const updateWorkerValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    email: z.string().email().optional(),
    phone: z.string().min(1).optional(),
    societyIds: societyIds.optional(),
    password: z.string().min(8).optional(),
    status: z.nativeEnum(WORKER_STATUS).optional(),
    address: z.string().optional(),
    imageUrl: z
      .string()
      .trim()
      .max(2048)
      .refine(isValidImageReference, 'Invalid image URL or local image path')
      .optional()
      .or(z.literal('')),
    monthlySalary: z.coerce.number().finite().positive().optional(),
    isExperienced: z.boolean().optional(),
    isTrialWorker: z.boolean().optional(),
  }).refine(
    (data) => Object.keys(data).length > 0,
    'At least one field is required',
  ),
});

const verifyWorkerIdentityValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid worker ID'),
  }),
  body: z.object({
    confirm: z.literal(true),
  }),
});

const updateMyProfileValidationSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).optional(),
      email: z.string().trim().email().optional(),
      phone: z.string().trim().min(1).optional(),
      address: z.string().trim().optional(),
      currentPassword: z.string().optional(),
      newPassword: z.string().min(8).optional(),
      confirmPassword: z.string().min(8).optional(),
      imageUrl: z
        .string()
        .trim()
        .max(2048)
        .refine(isValidImageReference, 'Invalid image URL or local image path')
        .optional()
        .or(z.literal('')),
    })
    .superRefine((data, ctx) => {
      if (data.newPassword || data.confirmPassword || data.currentPassword) {
        if (!data.currentPassword || !data.newPassword || !data.confirmPassword) {
          ctx.addIssue({code: z.ZodIssueCode.custom, message: 'Current password, new password and confirm password are required'});
        } else if (data.newPassword !== data.confirmPassword) {
          ctx.addIssue({code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Confirm password must match new password'});
        }
      }
    })
    .refine(
      (data) => Object.keys(data).length > 0,
      'At least one profile field is required',
    ),
});

const workerLoginValidationSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email'),
    password: z.string().min(1, 'Password is required'),
  }),
});

const cleaningProgressValidationSchema = z.object({
  body: z
    .object({
      beforePhoto: cleaningPhoto('Before photo').optional().or(z.literal('')),
      afterPhoto: cleaningPhoto('After photo').optional().or(z.literal('')),
      cleaningChecklist: z
        .object({
          exteriorWash: z.boolean(),
          interiorCleaning: z.boolean(),
          dashboard: z.boolean(),
          tyreDressing: z.boolean(),
          vacuumCleaning: z.boolean(),
        })
        .optional(),
      vehicleInspection: vehicleInspectionSchema.optional(),
      workerNotes: z.string().trim().max(1000).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one progress field is required'),
});

const verifyAssignedVehicleQrValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking ID'),
  }),
  body: z.object({
    qrToken: z.string().regex(/^[a-f\d]{64}$/i, 'Invalid car QR code'),
  }).strict(),
});

const assignmentResponseValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking ID'),
  }),
  body: z.object({
    response: z.enum(['accept', 'decline']),
  }).strict(),
});

const workActionValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking ID'),
  }),
  body: z
    .object({
      action: z.enum(['start', 'stop', 'resume', 'done']),
      cashReceived: z.boolean().optional(),
      completionOtp: z.string().regex(/^\d{6}$/).optional(),
      latitude: z.number().finite().min(-90).max(90).optional(),
      longitude: z.number().finite().min(-180).max(180).optional(),
    })
    .strict()
    .superRefine((body, ctx) => {
      if (body.action === 'done' && !body.completionOtp) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['completionOtp'],
          message: 'A 6-digit customer completion OTP is required.',
        });
      }
      if (body.action !== 'done' && (body.cashReceived !== undefined || body.completionOtp)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['action'],
          message: 'Cash status and completion OTP are only allowed when completing work.',
        });
      }
    }),
});

const reportCustomerNoShowValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking ID'),
  }),
  body: z.object({}).strict().optional(),
});

const updateAssignedBookingEtaValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid booking ID'),
  }),
  body: z
    .object({
      etaMinutes: z.coerce.number().int().min(1).max(360),
    })
    .strict(),
});

const cashTransactionListValidationSchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      status: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
      from: dateKey.optional(),
      to: dateKey.optional(),
      sortBy: z.enum([
        'createdAt',
        'receivedAt',
        'customerName',
        'customerPhone',
        'customerEmail',
        'serviceName',
        'bookingDate',
        'bookingTime',
        'registrationNumber',
        'carMake',
        'carModel',
        'recordedBy',
        'amount',
        'status',
        'reference',
      ]).optional(),
      sortOrder: z.enum(['asc', 'desc']).optional(),
    })
    .refine(
      ({from, to}) => !from || !to || from <= to,
      {message: 'The start date must be on or before the end date'},
    ),
});

export const WorkerValidation = {
  createWorkerValidationSchema,
  updateWorkerValidationSchema,
  verifyWorkerIdentityValidationSchema,
  updateMyProfileValidationSchema,
  workerLoginValidationSchema,
  cleaningProgressValidationSchema,
  verifyAssignedVehicleQrValidationSchema,
  assignmentResponseValidationSchema,
  workActionValidationSchema,
  reportCustomerNoShowValidationSchema,
  updateAssignedBookingEtaValidationSchema,
  cashTransactionListValidationSchema,
};
