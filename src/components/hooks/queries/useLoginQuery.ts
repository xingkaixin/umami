import { useQueryClient } from '@tanstack/react-query';
import { getClientAuthToken } from '@/lib/client';
import { setUser, useApp } from '@/store/app';
import { useApi } from '../useApi';

const selector = (state: { user: any }) => state.user;

export function useLoginQuery() {
  const { post, useQuery } = useApi();
  const queryClient = useQueryClient();
  const user = useApp(selector);
  const hasToken = Boolean(getClientAuthToken());

  const query = useQuery({
    queryKey: ['login'],
    queryFn: async () => {
      const { twoFactorStatus, ...userData } = await post('/auth/verify');

      if (twoFactorStatus) {
        queryClient.setQueryData(['2fa-status'], twoFactorStatus);
      }
      setUser(userData);

      return userData;
    },
    enabled: !user && hasToken,
  });

  return { user, setUser, hasToken, ...query };
}
