import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Group, Paper, Stack, Text, Title, SimpleGrid, TextInput, Table } from '@mantine/core';
import { liquidity, type readiness } from '../lib/readiness';
import { formatInr } from '../lib/topicMeta';
import type { Guest } from './GuestEditor';
import type { GuestContact } from './HouseholdList';
import type { InviteReply } from '../lib/replies';
import type { InviteSend } from '../lib/invites';
const filters = {
  unanswered: 'Awaiting answers',
  uncertain: 'Maybe',
  roomGap: 'Check rooms',
  mismatch: 'Compare with Papa',
  travel: 'Dates missing',
  driver: 'Driver needed',
  food: 'Diet unknown',
  noDates: 'No invite dates',
};
type Filter = keyof typeof filters;
export function Readiness({
  profiles,
  contacts,
  sends,
  replies,
  family,
  edit,
  answer,
  travelReady,
}: {
  profiles: ReturnType<typeof readiness>;
  contacts: GuestContact[];
  sends: InviteSend[];
  replies: InviteReply[];
  family: boolean;
  edit: (g: Guest) => void;
  answer: (g: Guest) => void;
  travelReady: boolean;
}) {
  const [filter, setFilter] = useState<Filter | null>(null);
  const [query, setQuery] = useState('');
  const [id, select] = useState('');
  const visible = profiles.filter(
    (p) =>
      (!filter || p[filter]) &&
      [p.g.name, p.g.family_members, p.g.list_group, p.g.location].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  const p = visible.find((x) => x.g.id === id) ?? visible[0];
  return (
    <Paper withBorder p="md" radius="lg">
      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={3}>Guest readiness</Title>
          <Button
            size="xs"
            variant="subtle"
            onClick={() => {
              setFilter(null);
              setQuery('');
            }}
          >
            All households · {profiles.length}
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          Recorded answers only. Review shared replies separately. Travel dates and diets include households still deciding.
        </Text>
        {!family && !travelReady && <Text c="orange">Transport unavailable. Check Wedding week before following up.</Text>}
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
          {(Object.keys(filters) as Filter[])
            .filter(
              (k) =>
                !(family && (k === 'roomGap' || k === 'mismatch')) &&
                !((family || !travelReady) && (k === 'driver' || k === 'travel')),
            )
            .map((k) => (
              <Button
                key={k}
                size="compact-sm"
                h={56}
                variant={filter === k ? 'filled' : 'light'}
                aria-pressed={filter === k}
                onClick={() => {
                  setFilter(filter === k ? null : k);
                  setQuery('');
                  select('');
                }}
              >
                <span>
                  {profiles.filter((x) => x[k]).length}
                  <br />
                  {filters[k]}
                </span>
              </Button>
            ))}
        </SimpleGrid>
        <TextInput
          label={'Find household · ' + visible.length}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder="Name, family member, group or city"
        />
        {p ? (
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <Stack gap={4} mah={210} style={{ overflowY: 'auto' }}>
              {visible.map(({ g }) => (
                <Button
                  key={g.id}
                  justify="start"
                  variant={p.g.id === g.id ? 'light' : 'subtle'}
                  style={{ flexShrink: 0 }}
                  onClick={() => select(g.id)}
                >
                  {g.name} · {g.persons} · {g.list_group || g.side}
                </Button>
              ))}
            </Stack>
            <Stack gap={6}>
              <Title order={4}>
                {p.g.name} · {p.g.persons} people
              </Title>
              <Text size="sm">
                {[p.g.family_members, p.g.location, p.g.food || 'Diet unknown', p.g.needs_lift ? 'Lift required' : '']
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {contacts
                .filter((x) => x.guest_id === p.g.id)
                .map((c) => (
                  <Text key={c.id} size="sm">
                    {c.person} · {c.value}
                  </Text>
                ))}
              <Text size="xs" c="dimmed">
                {sends.filter((x) => x.guest_id === p.g.id).length} sends ·{' '}
                {replies.filter((x) => x.guest_id === p.g.id && x.status === 'new').length} new personal replies
              </Text>
              {p.g.invite_note && <Text size="sm">{p.g.invite_note}</Text>}
              <details>
                <summary>Invitation history</summary>
                {sends
                  .filter((x) => x.guest_id === p.g.id)
                  .map((x) => (
                    <Text key={x.id} size="sm">
                      {new Date(x.sent_at).toLocaleDateString('en-IN')} · {x.kind} · {x.channel} · {x.sent_by} {x.note}
                    </Text>
                  ))}
                {replies
                  .filter((x) => x.guest_id === p.g.id)
                  .map((x) => (
                    <Text key={x.id} size="sm">
                      {new Date(x.submitted_at).toLocaleDateString('en-IN')} · {x.responder_name} · {x.status} {x.travel} {x.note}
                    </Text>
                  ))}
                {!sends.some((x) => x.guest_id === p.g.id) && !replies.some((x) => x.guest_id === p.g.id) && (
                  <Text size="sm">No personal invitation activity recorded.</Text>
                )}
              </details>
              {p.rows.map((r) => (
                <Text key={r.id} size="sm">
                  {r.event_date} · {r.coming} yes · {r.maybe} maybe · {r.declined} no · {p.g.persons - r.coming - r.maybe - r.declined}{' '}
                  open
                </Text>
              ))}
              <Text size="sm">
                Arrival {p.arrival || 'unknown'} {p.pickup?.arrive_at?.slice(0, 5)} · Departure {p.g.leave_on || 'unknown'}
              </Text>
              {p.pickup?.pickup && (
                <Text size="sm">
                  Pickup · {p.pickup.driver || 'Unassigned'} {p.pickup.vehicle}
                </Text>
              )}
              {p.pickup?.dropoff && (
                <Text size="sm">
                  Drop-off · {p.pickup.dropoff_driver || 'Unassigned'} {p.pickup.dropoff_vehicle}
                </Text>
              )}
              {p.plan && (
                <Text fw={600} size="sm">
                  Papa’s 24 Nov plan · {p.plan.people} people
                </Text>
              )}
              {!family &&
                p.days.map((d) => (
                  <Paper withBorder key={d.date} p="xs">
                    <Text size="sm" fw={600}>
                      {d.date} ·{' '}
                      {d.required ? d.required.people + ' people / ' + d.required.roomsNeeded + ' rooms' : 'No recorded need'}
                    </Text>
                    <Text size="sm">Papa · {d.reference || '—'}</Text>
                    <Text size="sm">
                      Board ·{' '}
                      {d.board.map((a) => (a.site?.name || '?') + ' ' + a.room.label + ' (' + a.people + ')').join(', ') ||
                        'Unassigned'}
                    </Text>
                    <Text size="xs" c="orange">
                      {[
                        d.gap && 'Coverage missing',
                        d.differs && 'Plan differs',
                        d.board.some((a) => a.issue) && 'Check capacity, dates or access',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Paper>
                ))}
              <Group gap="xs">
                <Button size="xs" onClick={() => answer(p.g)}>
                  Attendance
                </Button>
                <Button size="xs" variant="light" onClick={() => edit(p.g)}>
                  Edit household
                </Button>
                {[
                  ['Replies', '/guests?tab=replies'],
                  ['Room board', '/guests?tab=rooms&view=board'],
                  ...(family ? [] : [['Transport', '/week?guest=' + p.g.id]]),
                ].map(([name, to]) => (
                  <Button component={Link} key={name} size="xs" variant="subtle" to={to}>
                    {name}
                  </Button>
                ))}
              </Group>
            </Stack>
          </SimpleGrid>
        ) : (
          <Text>No matching households</Text>
        )}
      </Stack>
    </Paper>
  );
}

export function DailyCash({
  opening,
  today,
  items,
}: {
  opening: number | null;
  today: string;
  items: Parameters<typeof liquidity>[2];
}) {
  const [receipts, setReceipts] = useState<{ date: string; amount: number }[]>([]);
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState('');
  const rows = liquidity(opening, today, items, receipts);
  const first = rows.find((r) => r.extra);
  return (
    <Paper withBorder p="md">
      <Stack gap="xs">
        <Title order={4}>Cash needed by date</Title>
        <Text size="sm">
          All categories for this side, including estimates. Overdue payments fall today. Excludes monthly additions and later
          repayments. Add expected receipts below. Scenario receipts clear when you leave.
        </Text>
        <Text fw={600}>
          {opening === null
            ? 'Set available funds to calculate shortfalls.'
            : 'Opening ' +
              formatInr(opening) +
              (first ? ' · Arrange ' + formatInr(first.extra!) + ' by ' + first.date : ' · No projected gap')}
        </Text>
        <Group align="end">
          <TextInput type="date" min={today} label="Receipt date" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          <TextInput type="number" label="Scenario receipt (₹)" value={amount} onChange={(e) => setAmount(e.currentTarget.value)} />
          <Button
            disabled={date < today || !(Number(amount) > 0) || !Number.isFinite(Number(amount))}
            onClick={() => {
              setReceipts([...receipts, { date, amount: Number(amount) }]);
              setAmount('');
            }}
          >
            Simulate
          </Button>
          {!!receipts.length && (
            <Button variant="subtle" onClick={() => setReceipts([])}>
              Reset
            </Button>
          )}
        </Group>
        <Table.ScrollContainer minWidth={560} maxHeight={300}>
          <Table stickyHeader>
            <Table.Thead>
              <Table.Tr>
                {['Date', 'Receipts', 'Due', 'Balance¹', 'Extra needed', 'Total needed'].map((h) => (
                  <Table.Th key={h}>{h}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.date}>
                  <Table.Td>{r.date}</Table.Td>
                  {[r.credit, r.due, r.balance, r.extra, opening === null ? null : r.needed].map((v, i) => (
                    <Table.Td key={i} c={i === 3 && v ? 'red' : undefined}>
                      {v === null ? '—' : formatInr(v)}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        <Text size="xs" c="dimmed">
          ¹ Balance before top-ups. Receipts are available before payments on the same date.
        </Text>
      </Stack>
    </Paper>
  );
}
