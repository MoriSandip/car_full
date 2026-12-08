import httpStatus from 'http-status';
import { UserServices } from './user.service';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { AdminAuditLogService } from '../Settings/auditLog.service';

const getAllUsers = catchAsync(async (req, res) => {
  const listed = await UserServices.getAllUsersFromDB(req.query);
  const paginated = !Array.isArray(listed);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Users Retrieved Successfully',
    data: paginated ? listed.result : listed,
    ...(paginated ? { meta: listed.meta } : {}),
  });
});

const getSingleUser = catchAsync(async (req, res) => {
  const user = await UserServices.getSingleUserFromDB(req.params.id);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'User Retrieved Successfully',
    data: user,
  });
});
const updateSingleUser = catchAsync(async (req, res) => {
  const updateData = req.body;
  const { id } = req.params;
  const previousUser = await UserServices.getSingleUserFromDB(id);
  const user = await UserServices.updateSingleUserDB(updateData, id);
  if (previousUser?.role === 'admin' || previousUser?.role === 'superadmin') {
    await AdminAuditLogService.recordAdminAuditEvent({
      actorId: String(req.user?.userId ?? ''),
      actorEmail: req.user?.email,
      actorRole: req.activityActor?.role ?? 'ADMIN',
      action: 'ADMIN_ACCOUNT_UPDATED',
      targetType: 'Admin',
      targetId: id,
      companyId: String(previousUser.companyId ?? ''),
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: {
        changedFields: Object.keys(updateData),
        ...(typeof updateData.userStatus === 'string'
          ? { status: updateData.userStatus }
          : {}),
        ...(typeof updateData.role === 'string'
          ? { role: updateData.role }
          : {}),
      },
    });
  }

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Update Successfully',
    data: user,
  });
});

export const UserControllers = {
  getSingleUser,
  updateSingleUser,
  getAllUsers,
};
