import type { ReactNode } from 'react';
import { Box, Paper, Stack, Text } from '@mantine/core';
import { Icon, type IconName } from './Icon';

export type EmptyStateProps = {
  /** A quiet line icon above the title. */
  icon?: IconName;
  /** A short line, e.g. "No tasks yet". */
  title: ReactNode;
  /** One sentence on what to do next. */
  hint?: ReactNode;
  /** Optional button (or any node) under the hint. */
  action?: ReactNode;
  /** Less padding, for use inside cards. */
  compact?: boolean;
};

// What a list or section shows when there is nothing in it yet.
export function EmptyState({ icon = 'flower', title, hint, action, compact }: EmptyStateProps) {
  return (
    <Paper className="empty-state" p={compact ? 'md' : 'xl'} ta="center">
      <Stack gap={4} align="center">
        <Box c="dimmed" lh={1} mb={4}>
          <Icon name={icon} size={compact ? 20 : 28} />
        </Box>
        <Text fw={600}>{title}</Text>
        {hint && (
          <Text size="sm" c="dimmed" maw={420}>
            {hint}
          </Text>
        )}
        {action && <Box mt="xs">{action}</Box>}
      </Stack>
    </Paper>
  );
}
