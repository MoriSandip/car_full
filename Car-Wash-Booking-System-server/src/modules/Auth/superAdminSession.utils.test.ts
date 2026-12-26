import assert from 'node:assert/strict';
import test from 'node:test';
import { isSuperAdminSessionActive } from './superAdminSession.utils';

const now = new Date('2026-01-01T00:00:00.000Z');

test('active Super Admin sessions must be unrevoked and unexpired', () => {
  assert.equal(
    isSuperAdminSessionActive(
      { expiresAt: new Date('2026-01-01T00:01:00.000Z'), revokedAt: null },
      now,
    ),
    true,
  );
  assert.equal(
    isSuperAdminSessionActive(
      { expiresAt: new Date('2026-01-01T00:01:00.000Z'), revokedAt: now },
      now,
    ),
    false,
  );
  assert.equal(
    isSuperAdminSessionActive(
      { expiresAt: now, revokedAt: null },
      now,
    ),
    false,
  );
  assert.equal(isSuperAdminSessionActive(null, now), false);
});
