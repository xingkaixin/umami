import { cleanup } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, expect, test, vi } from 'vitest';
import { type Config, useConfig } from '@/components/hooks';
import { setConfig, setUser, useApp } from '@/store/app';
import { server } from '@/test/msw/server';
import { render, screen } from '@/test/render';
import { App } from './App';

vi.mock('@/app/(main)/MobileNav', () => ({ MobileNav: () => null }));
vi.mock('@/app/(main)/SideNav', () => ({ SideNav: () => null }));
vi.mock('@/app/(main)/TopNav', () => ({ TopNav: () => null }));
vi.mock('./UpdateNotice', () => ({ UpdateNotice: () => null }));

const initialConfig: Config = {
  cloudMode: false,
  privateMode: false,
  sessionDeletionEnabled: true,
  telemetryDisabled: true,
  updatesDisabled: true,
};

function ConfigConsumer() {
  const { cloudMode } = useConfig();
  return <div>{cloudMode ? 'cloud' : 'self-hosted'}</div>;
}

afterEach(() => {
  cleanup();
  setUser(null);
  setConfig(null);
});

test('provides initialConfig to descendants on the first render after client login', () => {
  const configRequests = vi.fn();
  server.use(
    http.get('*/api/2fa/status', () =>
      HttpResponse.json({
        isEnabled: false,
        isRequired: false,
        requiredReason: null,
        isConfigured: false,
        globalRequired: false,
      }),
    ),
    http.get('*/api/config', () => {
      configRequests();
      return HttpResponse.json(initialConfig);
    }),
  );

  setUser({ id: 'user-1', username: 'admin', role: 'admin' });
  setConfig(null);

  render(
    <App initialConfig={initialConfig}>
      <ConfigConsumer />
    </App>,
    { route: '/websites' },
  );

  expect(screen.getByText('self-hosted')).toBeInTheDocument();
  expect(useApp.getState().config).toEqual(initialConfig);
  expect(configRequests).not.toHaveBeenCalled();
});
