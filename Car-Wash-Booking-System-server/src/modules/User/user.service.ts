/* eslint-disable @typescript-eslint/no-explicit-any */
import { UserSearchableFields } from './user.constant';
import QueryBuilder from '../../app/builder/QueryBuilder';
import { User } from '../Auth/auth.model';
import type { TUserUpdate } from './user.validation';

const getAllUsersFromDB = async (query: Record<string, unknown>) => {
  const paginated =
    query.page !== undefined ||
    query.limit !== undefined ||
    query.sortBy !== undefined ||
    query.sortOrder !== undefined;
  const sortFields: Record<string, string> = {
    email: "email",
    role: "role",
    userStatus: "userStatus",
    createdAt: "createdAt",
  };
  const sortBy =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "createdAt";
  const sortOrder = query.sortOrder === "asc" ? "" : "-";
  const tableQuery = paginated
    ? {
        ...Object.fromEntries(
          Object.entries(query).filter(
            ([key]) => key !== "sortBy" && key !== "sortOrder",
          ),
        ),
        sort: `${sortOrder}${sortBy}`,
        limit: Math.min(100, Math.max(1, Number(query.limit) || 25)),
      }
    : query;
  const users = new QueryBuilder(User.find(), tableQuery)
    .fields()
    .paginate()
    .sort()
    .filter()
    .search(UserSearchableFields);

  const meta = paginated ? await users.countTotal() : undefined;
  const result = await users.modelQuery;

  return paginated ? { result, meta } : result;
};

const getSingleUserFromDB = async (id: string) => {
  const user = await User.findById(id);

  return user;
};
const updateSingleUserDB = async (updateData: TUserUpdate, id: string) => {
  const existingUser = await User.findById(id).select('role');
  const update =
    (existingUser?.role === 'admin' || existingUser?.role === 'superadmin') &&
    ('role' in updateData || 'userStatus' in updateData)
      ? {
          $set: updateData,
          $inc: { sessionVersion: 1 },
        }
      : updateData;
  const updatedUser = await User.findByIdAndUpdate({ _id: id }, update, {
    new: true,
    runValidators: true,
  });
  return updatedUser;
};
export const UserServices = {
  getAllUsersFromDB,
  getSingleUserFromDB,
  updateSingleUserDB,
};
