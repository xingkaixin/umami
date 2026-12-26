import { useQueryClient } from '@tanstack/react-query';
import { Button, Column, Dialog, Icon, Modal, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { ConfirmationForm } from '@/components/common/ConfirmationForm';
import { ControlledDialog } from '@/components/common/ControlledDialog';
import { Panel } from '@/components/common/Panel';
import { useApi, useDeleteQuery, useMessages } from '@/components/hooks';
import { Plug } from '@/components/icons';

interface Authorization {
  id: string;
  name: string;
  domain?: string;
  resource: string;
  createdAt: number;
  expiresAt?: number;
}

const QUERY_KEY = ['me-authorizations'];

export function AuthorizedAppsSection() {
  const { get, useQuery } = useApi();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const queryClient = useQueryClient();
  const { data, error } = useQuery<{ data: Authorization[] }>({
    queryKey: QUERY_KEY,
    queryFn: () => get('/me/authorizations'),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const [target, setTarget] = useState<Authorization>();
  const revoke = useDeleteQuery(`/me/authorizations/${target?.id}`);

  return (
    <Panel gap="4">
      <Row alignItems="center" gap="3">
        <Icon>
          <Plug />
        </Icon>
        <Text weight="bold">{t(labels.authorizedApps)}</Text>
        <Badge variant="gray" dot={false}>
          {t(labels.readOnly)}
        </Badge>
      </Row>
      {error && <Text role="alert">{getErrorMessage(error)}</Text>}
      {data?.data.length === 0 && (
        <Text size="sm" color="muted">
          {t(messages.oauthEmpty)}
        </Text>
      )}
      {data?.data.map(app => (
        <Row
          data-test="authorized-app"
          key={app.id}
          alignItems="center"
          justifyContent="space-between"
          gap="3"
          wrap="wrap"
        >
          <Column gap="1" style={{ overflowWrap: 'anywhere' }}>
            <Row alignItems="center" gap="2" wrap="wrap">
              <Text weight="bold">{app.name}</Text>
              <Badge variant="gray" dot={false}>
                {app.resource.endsWith('/mcp') ? 'MCP' : 'API'}
              </Badge>
              {app.domain && <Text color="muted">{app.domain}</Text>}
            </Row>
            <Row gap="4" wrap="wrap">
              <Text size="sm" color="muted">
                {t(labels.created)} · {new Date(app.createdAt).toLocaleString()}
              </Text>
              {app.expiresAt && (
                <Text size="sm" color="muted">
                  {t(labels.expires)} · {new Date(app.expiresAt).toLocaleDateString()}
                </Text>
              )}
            </Row>
          </Column>
          <Button
            variant="quiet"
            onPress={() => {
              revoke.reset();
              setTarget(app);
            }}
          >
            {t(labels.oauthRevoke)}
          </Button>
        </Row>
      ))}
      {target && (
        <ControlledDialog>
          <Modal isOpen onOpenChange={open => !open && setTarget(undefined)}>
            <Dialog
              title={t(labels.oauthRevoke)}
              style={{ width: 'min(400px, 90vw)', padding: 28, overflowWrap: 'anywhere' }}
            >
              <ConfirmationForm
                message={t.rich(messages.oauthRevokeConfirm, {
                  target: target.name,
                  b: chunks => <b>{chunks}</b>,
                })}
                isLoading={revoke.isPending}
                error={getErrorMessage(revoke.error)}
                onConfirm={() =>
                  revoke.mutate(null, {
                    onSuccess: () => {
                      setTarget(undefined);
                      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
                    },
                  })
                }
                onClose={() => setTarget(undefined)}
                buttonLabel={t(labels.oauthRevoke)}
                buttonVariant="danger"
              />
            </Dialog>
          </Modal>
        </ControlledDialog>
      )}
    </Panel>
  );
}
