import assert from 'node:assert/strict';
import test from 'node:test';
import { User } from './auth.model';

const makeUser = (role: 'admin' | 'superadmin') =>
  new User({
    name: 'Test User',
    email: `${role}@example.com`,
    password: 'NotARealPassword123',
    phone: '1234567890',
    imageUrl: '',
    role,
  });

test('Super Admin can be created without a profile image', async () => {
  await assert.doesNotReject(makeUser('superadmin').validate());
});

test('other user roles still require a non-empty profile image URL', async () => {
  await assert.rejects(makeUser('admin').validate(), /imageUrl/);
});
