import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { httpGet } from '@/lib/fetch';
import { useLocale } from './useLocale';

vi.mock('@/lib/fetch', () => ({
  httpGet: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(httpGet).mockReset();
});

test('falls back to English for missing nested translation keys', async () => {
  vi.mocked(httpGet).mockResolvedValue({
    data: {
      label: {
        dashboard: 'Tableau de bord',
      },
      message: {},
    },
  } as any);

  const { result } = renderHook(() => useLocale());

  await act(async () => {
    await result.current.saveLocale('fr-FR');
  });

  const frMessages = result.current.messages['fr-FR'];
  const enMessages = result.current.messages['en-US'];

  expect(frMessages.label.dashboard).toBe('Tableau de bord');
  expect(frMessages.label.websites).toBe(enMessages.label.websites);
  expect(frMessages.message.error).toBe(enMessages.message.error);
});
