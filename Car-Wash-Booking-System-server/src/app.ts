import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';

import notFound from './app/middlewares/notFound';
import globalErrorHandler from './app/middlewares/globalErrorhandler';
import apiRateLimiter from './app/middlewares/apiRateLimiter';
import auth from './app/middlewares/auth';
import './app/tenancy/tenantContext';
import router from './app/routes';
import { StripePaymentController } from './modules/payment/stripe.controller';
import { activityLogger } from './app/middlewares/activityLogger';
import { IMAGE_UPLOAD_DIRECTORY } from './app/utils/imageStorage';

const app: Application = express();
const isProduction = process.env.NODE_ENV === 'production';
const supportAuthExemptPaths = new Set([
  '/auth/login',
  '/auth/super-admin/bootstrap-status',
  '/auth/super-admin/login',
  '/auth/super-admin/register',
  '/auth/super-admin/logout',
  '/auth/otp/request',
  '/auth/otp/verify',
  '/auth/email/send-otp',
  '/auth/email/resend-otp',
  '/auth/email/verify-otp',
  '/auth/password/forgot',
  '/auth/password/forgot-otp',
  '/auth/password/verify-otp',
  '/auth/password/resend-otp',
  '/auth/password/reset',
  '/workers/login',
  '/customers/login',
]);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': isProduction ? [] : null,
      },
    },
    strictTransportSecurity: isProduction ? undefined : false,
  }),
);

if (process.env.VERCEL) {
  app.set('trust proxy', 1);
}

const allowedOrigins = (
  process.env.CORS_ALLOWED_ORIGINS ??
  'https://car-washing-booking-system-client.vercel.app'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const localDevelopmentOrigin =
        process.env.NODE_ENV !== 'production' &&
        origin !== undefined &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        localDevelopmentOrigin
      ) {
        callback(null, true);
        return;
      }

      callback(new Error('Origin is not allowed by CORS'));
    },
  }),
);

app.use('/api/v1', apiRateLimiter);

app.post(
  '/api/v1/payment/stripe/webhook',
  express.raw({ type: 'application/json' }),
  StripePaymentController.stripeWebhook,
);

app.use(express.json({ limit: '45mb' }));

const imageStaticOptions = {
  dotfiles: 'deny' as const,
  index: false,
  immutable: true,
  maxAge: '1y',
};

app.use(
  '/uploads/images',
  express.static(IMAGE_UPLOAD_DIRECTORY, imageStaticOptions),
);
app.use(
  '/api/v1/uploads/images',
  express.static(IMAGE_UPLOAD_DIRECTORY, imageStaticOptions),
);

app.use('/api/v1', (req, res, next) => {
  const requestPath = req.originalUrl
    .split('?')[0]
    .replace(/^\/api\/v\d+/, '');
  if (
    !req.get('x-support-session') ||
    supportAuthExemptPaths.has(requestPath)
  ) {
    next();
    return;
  }
  return auth('admin')(req, res, next);
});

app.use('/api/v1', activityLogger);
app.use('/api/v1', router);

app.get('/', (req, res) => {
  res.send('Server is running');
});

app.use(globalErrorHandler);
app.use(notFound);

export default app;