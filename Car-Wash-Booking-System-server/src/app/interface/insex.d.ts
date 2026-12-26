import { JwtPayload } from 'jsonwebtoken';

declare global {
  namespace Express {
    interface Request {
      user: JwtPayload;
      activityActor?: {
        id?: string;
        name?: string;
        email?: string;
        role: "ADMIN" | "SUPER_ADMIN" | "CUSTOMER" | "WORKER" | "USER";
        companyId?: string;
      };
    }
  }
}
