import { ISuperAdminSession } from './superAdminSession.model';

export const isSuperAdminSessionActive = (
  session: Pick<ISuperAdminSession, 'expiresAt' | 'revokedAt'> | null | undefined,
  now = new Date(),
) =>
  Boolean(
    session &&
      !session.revokedAt &&
      session.expiresAt.getTime() > now.getTime(),
  );
