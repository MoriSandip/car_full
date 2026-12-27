import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const normalizeFcmPrivateKey = (value?: string) => {
  if (!value) return undefined;

  let privateKey = value.trim();
  const firstCharacter = privateKey[0];
  if (
    (firstCharacter === '"' || firstCharacter === "'") &&
    privateKey[privateKey.length - 1] === firstCharacter
  ) {
    privateKey = privateKey.slice(1, -1).trim();
  }

  return privateKey
    .replace(/\\+r\\+n/g, '\n')
    .replace(/\\+n/g, '\n')
    .replace(/\r\n?/g, '\n')
    .trim();
};

export default {
  port: process.env.PORT,
  database_url: process.env.DATABASE_URL,
  NODE_ENV: process.env.NODE_ENV,
  bcrypt_salt_rounds: process.env.BCRYPT_SALT_ROUNDS,
  jwt_access_secret: process.env.JWT_ACCESS_SECRET,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET,
  jwt_access_expires_in: process.env.JWT_ACCESS_EXPIRES_IN,
  jwt_refresh_expires_in: process.env.JWT_REFRESH_EXPIRES_IN,
  amr_pay_url: process.env.AMRPAYURL,
  amr_pay_id: process.env.AMRPAYID,
  amr_pay_key: process.env.AMRPAYKey,
  amr_pay_verify_url: process.env.AMRPAYVERIFYURL,
  stripe_secret_key: process.env.STRIPE_SECRET_KEY,
  stripe_webhook_secret: process.env.STRIPE_WEBHOOK_SECRET,
  app_base_url: process.env.APP_BASE_URL,
  api_public_url: process.env.API_PUBLIC_URL,
  smtp_host: process.env.SMTP_HOST,
  smtp_port: Number(process.env.SMTP_PORT || 587),
  smtp_user: process.env.SMTP_USER,
  smtp_password: process.env.SMTP_PASSWORD,
  smtp_from: process.env.SMTP_FROM,
  brevo_api_key: process.env.BREVO_API_KEY,
  brevo_sender_name: process.env.BREVO_SENDER_NAME || 'Deverp',
  brevo_sender_email: process.env.BREVO_SENDER_EMAIL,
  cron_secret: process.env.CRON_SECRET,
  super_admin_setup_secret: process.env.SUPER_ADMIN_SETUP_SECRET,
  fcm_project_id: process.env.FCM_PROJECT_ID,
  fcm_client_email: process.env.FCM_CLIENT_EMAIL,
  fcm_private_key: normalizeFcmPrivateKey(process.env.FCM_PRIVATE_KEY),
};
