import httpStatus from 'http-status';
import { Types } from 'mongoose';
import AppError from '../../app/errors/AppError';
import { SuperAdminSession } from './superAdminSession.model';

const createSession = async ({
  sessionId,
  userId,
  sessionVersion,
  ip,
  userAgent,
  expiresAt,
}: {
  sessionId: string;
  userId: Types.ObjectId;
  sessionVersion: number;
  ip?: string;
  userAgent?: string;
  expiresAt: Date;
}) => {
  const now = new Date();
  await SuperAdminSession.create({
    _id: sessionId,
    userId,
    sessionVersion,
    ip: ip?.slice(0, 100),
    userAgent: userAgent?.slice(0, 500),
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  });
};

const getActiveSessions = async (
  userId: string,
  sessionVersion: number,
  currentSessionId: string,
) => {
  const items = await SuperAdminSession.find({
    userId,
    sessionVersion,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastSeenAt: -1 })
    .select('_id ip userAgent createdAt lastSeenAt expiresAt')
    .lean();

  return items.map((session) => ({
    sessionId: session._id,
    ip: session.ip ?? '',
    userAgent: session.userAgent ?? '',
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    expiresAt: session.expiresAt,
    isCurrent: session._id === currentSessionId,
  }));
};

const revokeSession = async (
  userId: string,
  sessionVersion: number,
  sessionId: string,
  currentSessionId: string,
) => {
  const revoked = await SuperAdminSession.findOneAndUpdate(
    {
      _id: sessionId,
      userId,
      sessionVersion,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { revokedAt: new Date() } },
    { new: true },
  ).select('_id');

  if (!revoked) {
    throw new AppError(httpStatus.NOT_FOUND, 'Active session was not found.');
  }

  return {
    sessionId,
    currentSessionRevoked: sessionId === currentSessionId,
  };
};

const revokeOtherSessions = async (
  userId: string,
  sessionVersion: number,
  currentSessionId: string,
) => {
  const result = await SuperAdminSession.updateMany(
    {
      userId,
      sessionVersion,
      _id: { $ne: currentSessionId },
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { revokedAt: new Date() } },
  );

  return { revokedCount: result.modifiedCount };
};

export const SuperAdminSessionService = {
  createSession,
  getActiveSessions,
  revokeSession,
  revokeOtherSessions,
};
