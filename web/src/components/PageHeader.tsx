import { useEffect, type ReactNode } from 'react';
import { Box, Group, Text, Title, type MantineSpacing, type StyleProp } from '@mantine/core';
import { Icon, type IconName } from './Icon';

export type PageHeaderProps = {
  title: ReactNode;
  /** One short dimmed line under the title. */
  subtitle?: ReactNode;
  /** Buttons or controls on the right (they wrap under the title on narrow screens). */
  action?: ReactNode;
  icon?: IconName;
  /** Space below the header. Defaults to 0 because pages already space their children with a Stack. */
  mb?: StyleProp<MantineSpacing>;
};

// The same title block at the top of every page.
export function PageHeader({ title, subtitle, action, icon, mb = 0 }: PageHeaderProps) {
  useEffect(() => {
    document.title = typeof title === 'string' ? `${title} | PwP Wedding Planner` : 'PwP Wedding Planner';
    return () => {
      document.title = 'PwP Wedding Planner';
    };
  }, [title]);
  return (
    <Group justify="space-between" align="flex-end" gap="sm" mb={mb} wrap="wrap">
      <Box style={{ minWidth: 0, flex: '1 1 260px' }}>
        <Group gap="sm" wrap="nowrap" align="center">
          {icon && (
            <Box c="dimmed" lh={1}>
              <Icon name={icon} size={24} />
            </Box>
          )}
          <Title order={1} fz={36} lh={1.1} style={{ overflowWrap: 'anywhere' }}>
            {title}
          </Title>
        </Group>
        {subtitle && (
          <Text size="sm" c="dimmed" mt={4} maw={680}>
            {subtitle}
          </Text>
        )}
      </Box>
      {action && <Box style={{ flexShrink: 1, maxWidth: "100%" }}>{action}</Box>}
    </Group>
  );
}
