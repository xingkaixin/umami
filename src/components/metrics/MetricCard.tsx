import { Button, Column, Icon, Row, Text, Tooltip, TooltipTrigger } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { AnimatedNumber } from '@/components/common/AnimatedNumber';
import { useReducedMotion } from '@/components/hooks/useReducedMotion';
import { Info } from '@/components/icons';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { formatNumber } from '@/lib/format';

export interface MetricCardProps {
  value: number;
  previousValue?: number;
  change?: number;
  label?: string;
  tooltip?: ReactNode;
  reverseColors?: boolean;
  formatValue?: (n: any) => string;
  showLabel?: boolean;
  showChange?: boolean;
}

const formatPercent = (n: number) => `${Math.abs(~~n)}%`;

export const MetricCard = ({
  value = 0,
  change = 0,
  label,
  tooltip,
  reverseColors = false,
  formatValue = formatNumber,
  showLabel = true,
  showChange = false,
}: MetricCardProps) => {
  const reducedMotion = useReducedMotion();
  const diff = value - change;
  const pct = diff !== 0 ? ((value - diff) / diff) * 100 : value !== 0 ? 100 : 0;
  const x = Number(value) || 0;
  const p = Number(pct) || 0;

  return (
    <Column
      justifyContent="center"
      paddingX="6"
      paddingY="4"
      borderRadius
      backgroundColor="surface"
      border
      gap="4"
    >
      {showLabel && (
        <Row justifyContent="space-between" alignItems="center">
          <Text weight="bold" wrap="nowrap">
            {label}
          </Text>
          {tooltip && (
            // Zero height keeps the info button from making this row taller than cards without one.
            <span style={{ display: 'flex', alignItems: 'center', height: 0 }}>
              <TooltipTrigger delay={0}>
                <Button size="sm" variant="quiet">
                  <Icon size="sm">
                    <Info />
                  </Icon>
                </Button>
                <Tooltip placement="top">{tooltip}</Tooltip>
              </TooltipTrigger>
            </span>
          )}
        </Row>
      )}
      <Text size="4xl" weight="bold" wrap="nowrap">
        <AnimatedNumber
          value={x}
          format={formatValue}
          animate={!reducedMotion}
          title={value?.toString()}
        />
      </Text>
      {showChange && (
        <ChangeLabel value={change} title={formatValue(change)} reverseColors={reverseColors}>
          <AnimatedNumber value={p} format={formatPercent} animate={!reducedMotion} />
        </ChangeLabel>
      )}
    </Column>
  );
};
