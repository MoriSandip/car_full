import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const deviceId = req.get('x-client-device-id')?.trim();
    if (deviceId && DEVICE_ID_PATTERN.test(deviceId)) {
      return `device:${deviceId.toLowerCase()}`;
    }

    return `ip:${ipKeyGenerator(req.ip)}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please try again after 15 minutes.',
    });
  },
});

export default loginRateLimiter;
