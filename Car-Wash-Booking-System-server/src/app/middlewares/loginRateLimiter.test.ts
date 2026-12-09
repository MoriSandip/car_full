import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import loginRateLimiter from './loginRateLimiter';

test('allows 15 failed attempts and does not count successful attempts', async () => {
  const app = express();
  app.use(loginRateLimiter);
  app.post('/login', (req, res) => {
    res.sendStatus(req.query.valid === 'true' ? 200 : 401);
  });

  const server = app.listen(0);
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const loginUrl = `http://127.0.0.1:${address.port}/login`;
  const sendLogin = async (deviceId: string, valid = false) => {
    const response = await fetch(`${loginUrl}?valid=${valid}`, {
      method: 'POST',
      headers: { 'x-client-device-id': deviceId },
    });
    await response.text();
    return response.status;
  };

  try {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      assert.equal(
        await sendLogin('11111111-1111-4111-8111-111111111111', true),
        200,
      );
    }

    for (let attempt = 0; attempt < 15; attempt += 1) {
      assert.equal(
        await sendLogin('11111111-1111-4111-8111-111111111111'),
        401,
      );
    }

    assert.equal(await sendLogin('11111111-1111-4111-8111-111111111111'), 429);

    for (let attempt = 0; attempt < 15; attempt += 1) {
      assert.equal(
        await sendLogin('22222222-2222-4222-8222-222222222222'),
        401,
      );
    }

    assert.equal(await sendLogin('22222222-2222-4222-8222-222222222222'), 429);
  } finally {
    server.close();
    await once(server, 'close');
  }
});
