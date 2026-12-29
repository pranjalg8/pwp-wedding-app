import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import { ActionIcon, Badge, Card, Group, Menu, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import { DOMAIN_LABEL, KIND_META, ageLabel, dueLabel, groupCards, type FeedAction, type FeedCard, type FeedKind } from '../lib/feed';

type KindFilter = 'todo' | 'all';
const KIND_FILTER: Record<KindFilter, FeedKind[] | null> = { todo: ['todo'], all: null };

function Row({ card, onAct }: { card: FeedCard; onAct: (a: FeedAction) => void }) {
  const h = useHinglish();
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
              {plannerTerm(h, KIND_META[card.kind].label)}
            </Badge>
          )}
          {due && (
            <Badge size="xs" variant="light" color={due.color}>
              {plannerTerm(h, due.text)}
            </Badge>
          )}
          {card.source_ts && (
            <Text size="xs" c="dimmed">
              {plannerTerm(h, ageLabel(card.source_ts))}
            </Text>
          )}
        </Group>
      </div>
      <Group gap={2} wrap="nowrap">
        <ActionIcon
          size="xl"
          variant="light"
          color="teal"
          radius="xl"
          aria-label={h(`Done: ${card.title}`, `Ho gaya · ${card.title}`)}
          onClick={() => onAct('done')}
        >
          ✓
        </ActionIcon>
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon
              size="xl"
              variant="subtle"
              color="gray"
              radius="xl"
              aria-label={h(`More for: ${card.title}`, `Aur dekhein · ${card.title}`)}
            >
              ⋯
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => onAct('snooze')}>
              <Icon name="alarm" size={16} /> {h('Later', 'Baad mein')}
            </Menu.Item>
            <Menu.Item onClick={() => onAct('focus')}>
              <Icon name="target" size={16} /> {h('Focus time', 'Dhyaan dein')}
            </Menu.Item>
            <Menu.Item onClick={() => onAct('waiting')}>
              <Icon name="wait" size={16} /> {h('Waiting on someone', 'Kisi ke jawaab ka intezaar')}
            </Menu.Item>
            <Menu.Item color="red" onClick={() => onAct('drop')}>
              <Icon name="trash" size={16} /> {h('Drop, not a task', 'Hataayein, kaam nahi hai')}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
    </Group>
  );
}

// Every live card at once, grouped by domain and chat, for a sweep instead of one-at-a-time swiping.
export function FeedList({ cards, onAct }: { cards: FeedCard[]; onAct: (card: FeedCard, a: FeedAction) => void }) {
  const h = useHinglish();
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
          placeholder={h('Search to-dos', 'Kaam dhoondhein')}
          aria-label={h('Search to-dos', 'Kaam dhoondhein')}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        <SegmentedControl
          aria-label={h('Kind', 'Kis tarah ka')}
          size="xs"
          value={kind}
          onChange={(v) => setKind(v as KindFilter)}
          data={[
            { value: 'todo', label: h('To-dos', 'Kaam') },
            { value: 'all', label: h('Everything', 'Sab kuch') },
          ]}
        />
      </Group>
      <Text size="xs" c="dimmed">
        {shown} {h('shown', 'dikh rahe hain')}
      </Text>
      {groups.length === 0 && (
        <Text size="sm" c="dimmed" ta="center" py="lg">
          {h('Nothing matches.', 'Kuch nahi mila.')}
        </Text>
      )}
      {groups.map((g) => (
        <Stack key={g.domain} gap="xs">
          <Group gap={8} mt="xs">
            <Title order={2} size="h4">
              {plannerTerm(h, DOMAIN_LABEL[g.domain] ?? g.domain)}
            </Title>
            <Badge variant="light" color="gray">
              {g.count}
            </Badge>
          </Group>
          {g.chats.map((c) => (
            <Card key={c.chat} withBorder p="sm" radius="md">
              <Text size="xs" fw={600} c="dimmed" mb={2}>
                {c.chat}, {c.cards.length}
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
