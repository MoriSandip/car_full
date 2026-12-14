import assert from 'node:assert/strict';
import { test } from 'node:test';

test('Brevo email OTP delivery uses backend credentials and text/HTML templates', async () => {
  process.env.BREVO_API_KEY = 'test-only-brevo-key';
  process.env.BREVO_SENDER_NAME = 'Deverp';
  process.env.BREVO_SENDER_EMAIL = 'verified@example.com';
  process.env.BREVO_REPLY_TO = 'support@example.com';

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
      replyTo: { email: string };
      textContent: string;
      htmlContent: string;
    };

    assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(body.sender.name, 'Deverp');
    assert.equal(body.sender.email, 'verified@example.com');
    assert.equal(body.to[0].email, 'customer@example.com');
    assert.equal(body.replyTo.email, 'support@example.com');
    assert.match(body.textContent, /482731/);
    assert.match(body.textContent, /5 minutes/);
    assert.match(body.htmlContent, /Deverp/);
    assert.match(body.htmlContent, /482731/);
    assert.equal(capturedApiKey, 'test-only-brevo-key');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
