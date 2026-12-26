export type TComplimentaryWashServiceStatus = "Active" | "Inactive";

export interface IComplimentaryWashService {
  name: string;
  description?: string;
  durationMinutes: number;
  requiresWater?: boolean;
  status: TComplimentaryWashServiceStatus;
  isDeleted?: boolean;
}
