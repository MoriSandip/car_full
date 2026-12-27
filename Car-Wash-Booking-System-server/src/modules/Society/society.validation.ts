import { z } from "zod";

const societyFields = {
  name: z.string().trim().min(1, "Society name is required"),
  address: z.string().trim().min(1, "Address is required"),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().optional(),
  pincode: z.string().optional(),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  email: z.union([z.string().email("Invalid email"), z.literal("")]).optional(),
  description: z.string().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
};

const createSocietySchema = z.object({
  body: z.object(societyFields).refine(
    ({ latitude, longitude }) =>
      (latitude == null && longitude == null) ||
      (latitude != null && longitude != null),
    { message: "Latitude and longitude must be provided together." },
  ),
});

const updateSocietySchema = z.object({
  body: z.object({
    name: societyFields.name.optional(),
    address: societyFields.address.optional(),
    city: societyFields.city.optional(),
    state: societyFields.state,
    pincode: societyFields.pincode,
    contactPerson: societyFields.contactPerson,
    phone: societyFields.phone,
    email: societyFields.email,
    description: societyFields.description,
    latitude: societyFields.latitude,
    longitude: societyFields.longitude,
    trialTravelFee: z.number().finite().min(0).nullable().optional(),
    trialWashServiceId: z
      .string()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid trial wash service ID")
      .nullable()
      .optional(),
  }),
});

export const SocietyValidation = {
  createSocietySchema,
  updateSocietySchema,
};