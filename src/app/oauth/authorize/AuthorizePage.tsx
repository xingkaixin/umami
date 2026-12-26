'use client';
import { Button, Column, Heading, Icon, Loading, Row, Text } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { LoginForm } from '@/app/login/LoginForm';
import { LoginTwoFactorPage } from '@/app/login/two-factor/LoginTwoFactorPage';
import { Badge } from '@/components/common/Badge';
import { Panel } from '@/components/common/Panel';
import { useApi, useLoginQuery, useMessages, useTwoFactorStatusQuery } from '@/components/hooks';
import { TwoFactorSetupModal } from '@/components/modals/TwoFactorSetupModal';
import { Logo } from '@/components/svg';

export function AuthorizePage() {
  const [ready, setReady] = useState(false);
  const { user, isLoading } = useLoginQuery();
  const [partialToken, setPartialToken] = useState<string>();
  const { data: status, error } = useTwoFactorStatusQuery(!!user);
  const { getErrorMessage } = useMessages();

  useEffect(() => setReady(true), []);

  if (!ready || isLoading || (user && !status && !error)) return <Loading placement="absolute" />;

  return (
    <Column
      alignItems="center"
      backgroundColor="surface-raised"
      minHeight="screen"
      padding="3"
      style={{ paddingTop: 'clamp(32px, 12vh, 120px)' }}
    >
      {!user ? (
        partialToken ? (
          <LoginTwoFactorPage partialToken={partialToken} />
        ) : (
          <LoginForm onTwoFactor={setPartialToken} />
        )
      ) : error ? (
        <Text role="alert" style={{ color: 'var(--color-danger, red)' }}>
          {getErrorMessage(error)}
        </Text>
      ) : status.isRequired && !status.isEnabled ? (
        <TwoFactorSetupModal required />
      ) : (
        <Consent username={user.username} />
      )}
    </Column>
  );
}

function Consent({ username }: { username: string }) {
  const { post, useQuery, useMutation } = useApi();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { data, error } = useQuery({
    queryKey: ['oauth-consent', username, window.location.search],
    queryFn: () => post('/auth/oauth', { action: 'begin', query: window.location.search }),
    gcTime: 0,
    staleTime: Infinity,
  });
  const decision = useMutation({
    mutationFn: (action: 'approve' | 'deny') =>
      post('/auth/oauth', { action, handle: data.handle }),
    onSuccess: ({ redirectTo }) => window.location.replace(redirectTo),
  });

  useEffect(() => {
    if (data?.redirectTo) window.location.replace(data.redirectTo);
  }, [data]);

  if (error)
    return (
      <Text role="alert" style={{ color: 'var(--color-danger, red)' }}>
        {getErrorMessage(error)}
      </Text>
    );
  if (!data?.handle) return <Loading placement="absolute" />;

  const busy = decision.isPending || decision.isSuccess;
  return (
    <Panel gap="5" width="100%" style={{ maxWidth: 460, overflowWrap: 'anywhere' }}>
      <Row alignItems="center" gap="2">
        <Icon size="lg">
          <Logo />
        </Icon>
        <Text weight="bold">Umami</Text>
        <Badge variant="gray" dot={false}>
          {data.resource.endsWith('/mcp') ? 'MCP' : 'API'}
        </Badge>
        <Badge variant="gray" dot={false}>
          {t(labels.readOnly)}
        </Badge>
      </Row>
      <Heading size="xl">{t(messages.oauthTitle, { name: data.clientName })}</Heading>
      <Column gap="2">
        {data.clientDomain ? (
          <Row justifyContent="space-between" gap="2">
            <Text color="muted">{t(labels.oauthPublisher)}</Text>
            <Text weight="bold">{data.clientDomain}</Text>
          </Row>
        ) : (
          <Text color="muted">{t(messages.oauthUnverified)}</Text>
        )}
        <Row justifyContent="space-between" gap="2" wrap="wrap">
          <Text color="muted">{t(labels.oauthReturn)}</Text>
          <Text weight="bold">{data.redirectHost}</Text>
        </Row>
        {data.redirectIsLoopback && <Text size="sm">{t(messages.oauthLocal)}</Text>}
      </Column>
      <Column gap="2">
        <Text>{t(messages.oauthPermissions, { username })}</Text>
        <Text size="sm" color="muted">
          {t(messages.oauthRenew)}
        </Text>
      </Column>
      {decision.error && (
        <Text role="alert" style={{ color: 'var(--color-danger, red)' }}>
          {getErrorMessage(decision.error)}
        </Text>
      )}
      <Row gap="2" justifyContent="flex-end">
        <Button isDisabled={busy} onPress={() => decision.mutate('deny')}>
          {t(labels.oauthDeny)}
        </Button>
        <Button
          variant="primary"
          data-test="oauth-allow"
          isDisabled={busy}
          onPress={() => decision.mutate('approve')}
        >
          {t(labels.oauthAllow)}
        </Button>
      </Row>
    </Panel>
  );
}
