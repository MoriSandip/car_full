import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import config from '../../app/config';

type TOtpPurpose = 'login' | 'password_reset';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });

const sanitizeProviderMessage = (message: string) =>
  message
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\bxkeysib-[A-Z0-9_-]+\b/gi, '[redacted-credential]')
    .replace(/\b\d{6}\b/g, '[redacted-code]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 300);

const getOtpEmail = (purpose: TOtpPurpose, code: string) => {
  const login = purpose === 'login';
  const title = login
    ? 'Your Deverp Login Verification Code'
    : 'Deverp Password Reset Verification Code';
  const action = login
    ? 'sign in to your Deverp account'
    : 'reset your Deverp password';
  const text = `Your Deverp verification code is ${code}. It expires in 5 minutes. If you did not request this code, you can safely ignore this email. Never share this code with anyone.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#17212b"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:28px 32px;background:#132b3a;color:#fff;font-size:22px;font-weight:700">Deverp</td></tr><tr><td style="padding:32px"><h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(title)}</h1><p style="font-size:15px;line-height:1.6">Use this code to ${escapeHtml(action)}:</p><p style="margin:24px 0;padding:16px;text-align:center;background:#f1f5f7;border-radius:10px;font-size:32px;font-weight:700;letter-spacing:8px">${escapeHtml(code)}</p><p style="font-size:14px;line-height:1.6">This code expires in <strong>5 minutes</strong>. For your security, never share it with anyone. If you did not request this, ignore this email.</p></td></tr><tr><td style="padding:18px 32px;background:#f7f9fa;color:#66737d;font-size:12px">This is an automated security message from Deverp.</td></tr></table></td></tr></table></body></html>`;
  return { subject: title, text, html };
};

const send = async (
  to: string,
  subject: string,
  text: string,
  html: string,
) => {
  if (!config.brevo_api_key || !config.brevo_sender_email) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Email verification is not configured. Contact support.',
    );
  }
  const senderEmail = config.brevo_sender_email.trim();
  const senderName = config.brevo_sender_name.trim();
  const body = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to }],
    subject,
    textContent: text,
    htmlContent: html,
  };
  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': config.brevo_api_key,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      'The email service is unavailable. Please try again later.',
    );
  }
  if (!response.ok) {
    let providerCode: string | undefined;
    let providerMessage: string | undefined;
    try {
      const providerError: unknown = await response.json();
      if (typeof providerError === 'object' && providerError !== null) {
        const details = providerError as Record<string, unknown>;
        if (typeof details.code === 'string') {
          providerCode = details.code
            .replace(/[^A-Za-z0-9_.-]/g, '')
            .slice(0, 100);
        }
        if (typeof details.message === 'string') {
          providerMessage = sanitizeProviderMessage(details.message);
        }
      }
    } catch {
      console.error('Could not parse Brevo email rejection details.', {
        status: response.status,
      });
    }
    console.error('Brevo rejected verification email delivery.', {
      status: response.status,
      ...(providerCode ? { code: providerCode } : {}),
      ...(providerMessage ? { message: providerMessage } : {}),
    });
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      'The verification email could not be sent. Please try again later.',
    );
  }
};

const sendOtp = async (to: string, purpose: TOtpPurpose, code: string) => {
  const email = getOtpEmail(purpose, code);
  return send(to, email.subject, email.text, email.html);
};

const sendPasswordChanged = async (to: string) => {
  const text =
    'Your Deverp account password was changed. If you did not make this change, contact support immediately.';
  const html =
    '<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#17212b"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:28px 32px;background:#132b3a;color:#fff;font-size:22px;font-weight:700">Deverp</td></tr><tr><td style="padding:32px"><h1 style="margin-top:0;font-size:22px">Password changed</h1><p style="font-size:15px;line-height:1.6">Your Deverp account password was changed successfully. If you did not make this change, contact support immediately.</p></td></tr></table></td></tr></table></body></html>';
  return send(to, 'Your Deverp password has been changed', text, html);
};

export const EmailService = { sendOtp, sendPasswordChanged };
