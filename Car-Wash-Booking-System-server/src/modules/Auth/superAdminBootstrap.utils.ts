import { createHash, timingSafeEqual } from "crypto";

export const isSuperAdminSetupSecretConfigured = (secret?: string) =>
  Boolean(secret && secret.length >= 32 && secret.length <= 256);

export const isSuperAdminSetupSecretValid = (
  configuredSecret: string | undefined,
  providedSecret: string,
) => {
  if (
    !configuredSecret ||
    !isSuperAdminSetupSecretConfigured(configuredSecret)
  ) {
    return false;
  }
  const expected = createHash("sha256").update(configuredSecret).digest();
  const provided = createHash("sha256").update(providedSecret).digest();
  return timingSafeEqual(expected, provided);
};
