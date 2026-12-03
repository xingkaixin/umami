import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import RouteError from './error';

vi.mock('@umami/react-zen', () => ({
  Button: ({ children, onPress }: any) => (
    <button type="button" onClick={onPress}>
      {children}
    </button>
  ),
  Column: ({ children, role }: any) => <div role={role}>{children}</div>,
  Text: ({ children }: any) => <span>{children}</span>,
}));

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (msg: { defaultMessage: string }) => msg.defaultMessage,
    messages: { error: { defaultMessage: 'Something went wrong.' } },
    labels: { refresh: { defaultMessage: 'Refresh' } },
  }),
}));

test('renders an alert with digest and triggers reset when clicking refresh', () => {
  const reset = vi.fn();
  const error = Object.assign(new Error('Boom'), { digest: 'digest-123' });

  render(<RouteError error={error} reset={reset} />);

  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getByText('Something went wrong.')).toBeTruthy();
  expect(screen.getByText('digest-123')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(reset).toHaveBeenCalledTimes(1);
});

test('reloads the page when vinext renders error.tsx without a reset prop', () => {
  const reload = vi.fn();
  const originalLocation = window.location;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, reload },
  });

  try {
    render(<RouteError error={new Error('Server failure')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(reload).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  }
});
