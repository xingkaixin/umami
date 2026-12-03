'use client';
import { Column, Grid, Loading, Row } from '@umami/react-zen';
import Script from 'next/script';
import { lazy, Suspense, useEffect } from 'react';
import { MobileNav } from '@/app/(main)/MobileNav';
import { SideNav } from '@/app/(main)/SideNav';
import { TopNav } from '@/app/(main)/TopNav';
import {
  type Config,
  ConfigContext,
  useConfig,
  useLoginQuery,
  useNavigation,
  useTeamQuery,
  useTwoFactorStatusQuery,
  useWebsiteQuery,
} from '@/components/hooks';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { removeItem, setItem } from '@/lib/storage';
import { UpdateNotice } from './UpdateNotice';

const TwoFactorSetupModal = lazy(() =>
  import('@/components/modals/TwoFactorSetupModal').then(m => ({
    default: m.TwoFactorSetupModal,
  })),
);

export function App({
  children,
  initialConfig,
}: {
  children: React.ReactNode;
  initialConfig?: Config;
}) {
  const { user, hasToken, isLoading, error } = useLoginQuery();
  const config = useConfig(initialConfig);
  const { pathname, router, teamId, websiteId } = useNavigation();
  const { isLoading: isTeamLoading, error: teamError } = useTeamQuery(teamId);
  // Warm the website record in parallel with /auth/verify so WebsiteProvider does not waterfall.
  useWebsiteQuery(websiteId, { enabled: Boolean(websiteId && (user || hasToken)) });
  const { data: twoFactorStatus } = useTwoFactorStatusQuery(!!user && !config?.cloudMode);
  const needsTwoFactorSetup = !!(twoFactorStatus?.isRequired && !twoFactorStatus?.isEnabled);

  useEffect(() => {
    if (teamId) {
      setItem(LAST_TEAM_CONFIG, teamId);
    } else {
      removeItem(LAST_TEAM_CONFIG);
    }
  }, [teamId]);

  useEffect(() => {
    if (teamId && teamError) {
      removeItem(LAST_TEAM_CONFIG);
      router.replace('/');
    }
  }, [teamId, teamError, router]);

  const shouldRedirectToLogin = Boolean(config && (error || (!isLoading && !user && !hasToken)));

  useEffect(() => {
    if (shouldRedirectToLogin) {
      window.location.href = config.cloudMode
        ? `${process.env.cloudUrl}/login`
        : `${process.env.basePath || ''}/login`;
    }
  }, [shouldRedirectToLogin, config]);

  if (isLoading || !config || !user || (teamId && isTeamLoading)) {
    return <Loading placement="absolute" />;
  }

  if (teamId && teamError) {
    return null;
  }

  return (
    <ConfigContext.Provider value={config}>
      <Grid
        columns={{ base: '1fr', lg: 'auto 1fr' }}
        rows={{ base: 'auto 1fr', lg: '1fr' }}
        height="screen"
      >
        <Row display={{ base: 'flex', lg: 'none' }} alignItems="center" gap padding="3">
          <MobileNav />
        </Row>
        <Column display={{ base: 'none', lg: 'flex' }} minHeight="0" style={{ overflow: 'hidden' }}>
          <SideNav />
        </Column>
        <Column overflowX="hidden" minHeight="0" position="relative">
          <TopNav />
          <Column
            alignItems="center"
            aria-hidden={needsTwoFactorSetup || undefined}
            style={needsTwoFactorSetup ? { pointerEvents: 'none' } : undefined}
          >
            {children}
          </Column>
        </Column>
        {needsTwoFactorSetup && (
          <Suspense fallback={null}>
            <TwoFactorSetupModal required={true} />
          </Suspense>
        )}
        <UpdateNotice user={user} config={config} />
        {process.env.NODE_ENV === 'production' &&
          !pathname.includes('/share/') &&
          !config.telemetryDisabled &&
          !config.privateMode && <Script src={`${process.env.basePath || ''}/telemetry.js`} />}
        {process.env.selfTrack && (
          <Script
            async
            data-website-id={process.env.selfTrack}
            src={`${process.env.basePath || ''}/script.js`}
            data-cache="true"
            data-performance="true"
          />
        )}
        {process.env.selfRecord && (
          <Script
            async
            data-website-id={process.env.selfRecord}
            data-sample-rate="1"
            src={`${process.env.basePath || ''}/recorder.js`}
          />
        )}
      </Grid>
    </ConfigContext.Provider>
  );
}
