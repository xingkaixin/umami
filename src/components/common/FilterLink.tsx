import { Icon, Row, Text } from '@umami/react-zen';
import type { HTMLAttributes, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useMessages, useNavigation } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';
import { joinFilterValues } from '@/lib/params';
import styles from './FilterLink.module.css';

export interface FilterLinkProps extends HTMLAttributes<HTMLDivElement> {
  type: string;
  value: string;
  label?: string;
  icon?: ReactNode;
  externalUrl?: string;
}

export function FilterLink({ type, value, label, externalUrl, icon }: FilterLinkProps) {
  const { t, labels } = useMessages();
  const { updateParams, query } = useNavigation();
  const active = query[type] !== undefined;
  const filterValue = `eq.${joinFilterValues([value])}`;
  const selected = query[type] === value || query[type] === filterValue;

  return (
    <Row
      alignItems="center"
      gap
      color={active && !selected ? 'muted' : undefined}
      className={styles.row}
    >
      {icon}
      {!value && (
        <Text weight={active && selected ? 'bold' : undefined}>({label || t(labels.unknown)})</Text>
      )}
      {value && (
        <Text title={label || value} truncate weight={active && selected ? 'bold' : undefined}>
          <Link href={updateParams({ [type]: filterValue })} replace>
            {label || value}
          </Link>
        </Text>
      )}
      {externalUrl && (
        <a
          aria-label={`Open ${label || value || externalUrl}`}
          className={styles.externalLink}
          href={externalUrl}
          target="_blank"
          rel="noreferrer noopener"
        >
          <Icon color="muted">
            <ExternalLink />
          </Icon>
        </a>
      )}
    </Row>
  );
}
