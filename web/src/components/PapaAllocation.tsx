import { useMemo, useState } from 'react';
import { Badge, Group, Paper, SegmentedControl, Stack, Table, Text } from '@mantine/core';
import { papaByNight, type PapaGuest, type PapaSiteKey } from '../lib/papaAlloc';
import type { StayNight, StaySite } from '../lib/stay';

const nightLabel = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const rooms = (n: number) => String(Math.round(n * 10) / 10);
const PLACE: Record<PapaSiteKey, string> = { shri_kanth: 'Shri Kanth', royal_pepper: 'Royal Pepper' };

// Papa's room allocation of 24 Nov, night by night: how many rooms his plan uses at each place against the rooms
// booked there, and which households are where on a night. Read-only; the room board is unchanged.
export function PapaAllocation({ guests, sites, nights }: { guests: PapaGuest[]; sites: StaySite[]; nights: StayNight[] }) {
  const byNight = useMemo(() => papaByNight(guests, sites, nights), [guests, sites, nights]);
  const [picked, setPicked] = useState<string | null>(null);
  if (byNight.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        Papa's room allocation is not on the guest list yet.
      </Text>
    );
  }
  const shown = byNight.find((n) => n.night === picked) ?? byNight.find((n) => n.sites.some((s) => s.over > 0)) ?? byNight[0];

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Papa's room allocation of 24 Nov 2026, family only. Half rooms are shared. This is his plan as sent; it does not place anyone on the room board.
      </Text>
      <Paper withBorder p="xs">
        <Table fz="sm" verticalSpacing={4}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Night</Table.Th>
              {(['shri_kanth', 'royal_pepper'] as const).map((k) => (
                <Table.Th key={k} ta="right">
                  {PLACE[k]}: used / booked
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {byNight.map((n) => (
              <Table.Tr key={n.night} bg={n.night === shown.night ? 'var(--mantine-color-default-hover)' : undefined} onClick={() => setPicked(n.night)} style={{ cursor: 'pointer' }}>
                <Table.Td>{nightLabel(n.night)}</Table.Td>
                {n.sites.map((s) => (
                  <Table.Td key={s.key} ta="right">
                    {s.used === 0 && s.available == null ? (
                      '-'
                    ) : (
                      <>
                        {rooms(s.used)} / {s.available ?? '?'}
                        {s.over > 0 && (
                          <Badge ml={6} size="xs" color="red" variant="light">
                            {rooms(s.over)} over
                          </Badge>
                        )}
                      </>
                    )}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Paper>

      <SegmentedControl size="xs" value={shown.night} onChange={setPicked} data={byNight.map((n) => ({ value: n.night, label: nightLabel(n.night) }))} />

      {(['shri_kanth', 'royal_pepper'] as const).map((k) => {
        const there = shown.households.filter((h) => h.at[k] > 0);
        const row = shown.sites.find((s) => s.key === k);
        if (there.length === 0) return null;
        return (
          <Paper key={k} withBorder p="sm">
            <Group justify="space-between" mb={6}>
              <Text fw={600} size="sm">
                {PLACE[k]}, {nightLabel(shown.night)}
              </Text>
              <Text size="xs" c={row && row.over > 0 ? 'red' : 'dimmed'}>
                {rooms(row?.used ?? 0)} rooms used of {row?.available ?? '?'} booked
              </Text>
            </Group>
            <Table fz="sm" verticalSpacing={2}>
              <Table.Tbody>
                {there.map((h) => (
                  <Table.Tr key={h.id}>
                    <Table.Td>{h.name}</Table.Td>
                    <Table.Td ta="right" c="dimmed">
                      {h.people} {h.people === 1 ? 'person' : 'people'}
                    </Table.Td>
                    <Table.Td ta="right" w={70}>
                      {rooms(h.at[k])} {h.at[k] === 1 ? 'room' : 'rooms'}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        );
      })}
    </Stack>
  );
}
