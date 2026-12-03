import { isTwoFactorConfigured } from '@/lib/two-factor/crypto';
import { getTwoFactorAuth, getTwoFactorRequirements } from '@/queries/drizzle/twoFactor';

export async function getTwoFactorStatus(userId: string) {
  if (process.env.CLOUD_MODE) {
    return {
      isEnabled: false,
      isRequired: false,
      requiredReason: null,
      isConfigured: false,
      globalRequired: false,
    };
  }

  const [twoFactor, requirements] = await Promise.all([
    getTwoFactorAuth(userId),
    getTwoFactorRequirements(userId),
  ]);
  const isConfigured = isTwoFactorConfigured();
  const requiredReason = !isConfigured
    ? null
    : requirements.global
      ? 'global'
      : requirements.user
        ? 'user'
        : requirements.team
          ? 'team'
          : null;

  return {
    isEnabled: twoFactor?.isEnabled ?? false,
    isRequired: requiredReason !== null,
    requiredReason,
    isConfigured,
    globalRequired: requirements.global,
  };
}
