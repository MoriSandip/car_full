
export type TWashServiceStatus = "Active" | "Inactive";

export interface IWashService {
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  requiresWater?: boolean;
  status: TWashServiceStatus;
  isDeleted?: boolean;
}
