/* eslint-disable @typescript-eslint/no-explicit-any */
import { UserSearchableFields } from './user.constant';
import QueryBuilder from '../../app/builder/QueryBuilder';
import { User } from '../Auth/auth.model';
import type { TUserUpdate } from './user.validation';

const getAllUsersFromDB = async (query: Record<string, unknown>) => {
  const users = new QueryBuilder(User.find(), query)
    .fields()
    .paginate()
    .sort()
    .filter()
    .search(UserSearchableFields);

  const result = await users.modelQuery;

  return result;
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
