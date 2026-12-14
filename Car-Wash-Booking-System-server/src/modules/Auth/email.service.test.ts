import assert from 'node:assert/strict';
import { test } from 'node:test';
import AppError from '../../app/errors/AppError';

test('Brevo email OTP delivery uses backend credentials and text/HTML templates', async () => {
  process.env.BREVO_API_KEY = 'test-only-brevo-key';
  process.env.BREVO_SENDER_NAME = 'Deverp';
  process.env.BREVO_SENDER_EMAIL = 'verified@example.com';

  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedBody = '';
  let capturedApiKey = '';
  globalThis.fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedBody = String(init?.body);
    capturedApiKey = (
      init?.headers as Record<string, string>
    )['api-key'];
    return new Response(JSON.stringify({ messageId: 'mocked-message' }), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const { EmailService } = await import('./email.service');
    await EmailService.sendOtp('customer@example.com', 'login', '482731');
    const body = JSON.parse(capturedBody) as {
      sender: { name: string; email: string };
      to: Array<{ email: string }>;
      textContent: string;
      htmlContent: string;
    };

    assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(body.sender.name, 'Deverp');
    assert.equal(body.sender.email, 'verified@example.com');
    assert.equal(body.to[0].email, 'customer@example.com');
    assert.equal('replyTo' in body, false);
    assert.match(body.textContent, /482731/);
    assert.match(body.textContent, /5 minutes/);
    assert.match(body.htmlContent, /Deverp/);
    assert.match(body.htmlContent, /482731/);
    assert.equal(capturedApiKey, 'test-only-brevo-key');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Brevo rejection logs sanitized diagnostics and returns a generic error', async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  let loggedDetails: unknown;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        code: 'invalid_parameter',
        message: 'Sender sender@example.com is not authorized.',
      }),
      {
        status: 400,
        headers: { 'content-type': 'application/json' },
      },
    );
  console.error = (_message?: unknown, details?: unknown) => {
    loggedDetails = details;
  };

  try {
    const { EmailService } = await import('./email.service');
    await assert.rejects(
      EmailService.sendOtp('customer@example.com', 'login', '482731'),
      (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 502);
        assert.equal(
          error.message,
          'The verification email could not be sent. Please try again later.',
        );
        return true;
      },
    );

    assert.deepEqual(loggedDetails, {
      status: 400,
      code: 'invalid_parameter',
      message: 'Sender [redacted-email] is not authorized.',
    });
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});
