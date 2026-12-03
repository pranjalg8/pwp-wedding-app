import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import { ActionIcon, Badge, Card, Group, Menu, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import { DOMAIN_LABEL, KIND_META, ageLabel, dueLabel, groupCards, type FeedAction, type FeedCard, type FeedKind } from '../lib/feed';

type KindFilter = 'todo' | 'all';
const KIND_FILTER: Record<KindFilter, FeedKind[] | null> = { todo: ['todo'], all: null };

function Row({ card, onAct }: { card: FeedCard; onAct: (a: FeedAction) => void }) {
  const due = dueLabel(card.due_date);
  return (
    <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs" py={6}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <Text size="sm" lh={1.35}>
          {card.title}
        </Text>
        <Group gap={6} mt={2}>
          {card.kind !== 'todo' && (
            <Badge size="xs" variant="light" color={KIND_META[card.kind].color}>
              {KIND_META[card.kind].label}
            </Badge>
          )}
          {due && (
            <Badge size="xs" variant="light" color={due.color}>
              {due.text}
            </Badge>
          )}
          {card.source_ts && (
            <Text size="xs" c="dimmed">
              {ageLabel(card.source_ts)}
            </Text>
          )}
        </Group>
      </div>
      <Group gap={2} wrap="nowrap">
        <ActionIcon variant="light" color="teal" radius="xl" aria-label={`Done: ${card.title}`} onClick={() => onAct('done')}>
          ✓
        </ActionIcon>
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray" radius="xl" aria-label={`More for: ${card.title}`}>
              ⋯
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => onAct('snooze')}><Icon name="alarm" size={16} /> Later</Menu.Item>
            <Menu.Item onClick={() => onAct('focus')}><Icon name="target" size={16} /> Focus time</Menu.Item>
            <Menu.Item onClick={() => onAct('waiting')}><Icon name="wait" size={16} /> Waiting on someone</Menu.Item>
            <Menu.Item color="red" onClick={() => onAct('drop')}>
              <Icon name="trash" size={16} /> Drop, not a task
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
    </Group>
  );
}

// Every live card at once, grouped by domain and chat, for a sweep instead of one-at-a-time swiping.
export function FeedList({ cards, onAct }: { cards: FeedCard[]; onAct: (card: FeedCard, a: FeedAction) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('todo');
  const groups = useMemo(() => groupCards(cards, query, KIND_FILTER[kind]), [cards, query, kind]);
  const shown = groups.reduce((n, g) => n + g.count, 0);

  return (
    <Stack gap="sm">
      <Group gap="xs" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }}
          size="xs"
          placeholder="Search to-dos"
          aria-label="Search to-dos"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        <SegmentedControl aria-label="Kind"
          size="xs"
          value={kind}
          onChange={(v) => setKind(v as KindFilter)}
          data={[
            { value: 'todo', label: 'To-dos' },
            { value: 'all', label: 'Everything' },
          ]}
        />
      </Group>
      <Text size="xs" c="dimmed">
        {shown} shown
      </Text>
      {groups.length === 0 && (
        <Text size="sm" c="dimmed" ta="center" py="lg">
          Nothing matches.
        </Text>
      )}
      {groups.map((g) => (
        <Stack key={g.domain} gap="xs">
          <Group gap={8} mt="xs">
            <Title order={2} size="h4">{DOMAIN_LABEL[g.domain] ?? g.domain}</Title>
            <Badge variant="light" color="gray">
              {g.count}
            </Badge>
          </Group>
          {g.chats.map((c) => (
            <Card key={c.chat} withBorder p="sm" radius="md">
              <Text size="xs" fw={600} c="dimmed" mb={2}>
                {c.chat} · {c.cards.length}
              </Text>
              {c.cards.map((card) => (
                <Row key={card.id} card={card} onAct={(a) => onAct(card, a)} />
              ))}
            </Card>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}
