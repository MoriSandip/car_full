import assert from 'node:assert/strict';
import test from 'node:test';
import { User } from './auth.model';

const makeUser = (role: 'admin' | 'superadmin' | 'user' | 'worker') =>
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

test('company Admin can be created without a profile image', async () => {
  await assert.doesNotReject(makeUser('admin').validate());
});

test('regular users and workers still require a non-empty profile image URL', async () => {
  await assert.rejects(makeUser('user').validate(), /imageUrl/);
  await assert.rejects(makeUser('worker').validate(), /imageUrl/);
});
