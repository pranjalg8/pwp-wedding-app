import { useHinglish } from '../hooks/useLanguage';
import { useMemo, useState } from 'react';
import { Button, Group, SegmentedControl, Stack, Switch, Table, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { guestNightsOf, type StayNight, type StaySite } from '../lib/stay';
import type { Invite } from '../lib/rsvp';
import {
  householdsNeedingRooms,
  occupantsByRoom,
  roomingCsv,
  roomingHtml,
  roomingRows,
  type RoomGuest,
  type RoomStay,
  type StayRoom,
} from '../lib/rooms';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// The rooming list for a hotel: one row per room that has someone in it, with the guests, check in and check out.
// Download it as a spreadsheet, print it or save it as a PDF, or copy it as text for WhatsApp or email.
export function RoomingList({
  guests,
  invites,
  sites,
  nights,
  rooms,
  roomStays,
}: {
  guests: RoomGuest[];
  invites: Pick<Invite, 'guest_id' | 'event_date' | 'coming' | 'declined'>[];
  sites: StaySite[];
  nights: StayNight[];
  rooms: StayRoom[];
  roomStays: RoomStay[];
}) {
  const hx = useHinglish();

  const allNights = useMemo(() => guestNightsOf(nights, invites), [nights, invites]);
  const [siteId, setSiteId] = useState<string>('all');
  const [members, setMembers] = useState(true);

  const households = useMemo(() => householdsNeedingRooms(guests, invites, allNights), [guests, invites, allNights]);
  const occ = useMemo(() => occupantsByRoom(roomStays, households, guests, allNights), [roomStays, households, guests, allNights]);
  const chosen = siteId === 'all' ? sites : sites.filter((s) => s.id === siteId);
  const rows = useMemo(() => roomingRows(chosen, rooms, occ, allNights, members), [chosen, rooms, occ, allNights, members]);
  const people = rows.reduce((a, r) => a + r.people, 0);
  const title =
    siteId === 'all'
      ? hx('Rooming list: all places', 'Kamron ki list – sabhi jagah')
      : hx(`Rooming list: ${chosen[0]?.name ?? ''}`, `Kamron ki list – ${chosen[0]?.name ?? ''}`);
  const fileBase = siteId === 'all' ? 'rooming-list' : `rooming-list-${slug(chosen[0]?.name ?? 'hotel')}`;

  function print() {
    const w = window.open('', '_blank');
    if (!w) {
      notifications.show({
        color: 'red',
        message: hx(
          'Allow pop-ups to print the list, or download the spreadsheet instead.',
          'Print ke liye pop-up ki anumati dein ya sheet download karein.',
        ),
      });
      return;
    }
    w.document.write(roomingHtml(title, rows));
    w.document.close();
    w.focus();
    w.print();
  }

  async function copy() {
    const text = [
      title,
      ...rows.map(
        (r) =>
          `${siteId === 'all' ? `${r.site.split(',')[0]} ` : ''}${r.room}${r.floor ? ` (floor ${r.floor})` : ''}: ${r.guests}. ${r.checkIn} to ${r.checkOut}.`,
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({ color: 'teal', message: hx('Rooming list copied.', 'Kamron ki list copy ho gayi.'), autoClose: 3000 });
    } catch {
      notifications.show({
        color: 'red',
        message: hx('Could not copy. Download the spreadsheet instead.', 'Copy nahi hui. Sheet download karein.'),
      });
    }
  }

  const empty = rooms.length === 0 || roomStays.length === 0;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end" gap="sm" wrap="wrap">
        <SegmentedControl
          aria-label={hx('Place', 'Jagah')}
          size="xs"
          value={siteId}
          onChange={setSiteId}
          data={[
            { value: 'all', label: hx('All places', 'Sabhi jagah') },
            ...sites.map((s) => ({ value: s.id, label: s.name.split(',')[0].replace(/ Hotel$/, '') })),
          ]}
        />
        <Switch
          size="xs"
          checked={members}
          onChange={(e) => setMembers(e.currentTarget.checked)}
          label={hx('Include family names', 'Parivaar ke naam jodein')}
        />
      </Group>

      <Group justify="space-between" gap="sm" wrap="wrap">
        <Text size="sm">
          <b>{rows.length}</b> {rows.length === 1 ? hx('room', 'kamra') : hx('rooms', 'kamre')}, <b>{people}</b>{' '}
          {hx(people === 1 ? 'person' : 'people', 'log')}
        </Text>
        <Group gap="xs">
          <Button
            size="compact-md"
            variant="light"
            disabled={rows.length === 0}
            onClick={() => download(`${fileBase}.csv`, roomingCsv(rows), 'text/csv;charset=utf-8')}
          >
            {hx('Download spreadsheet', 'Sheet download karein')}
          </Button>
          <Button size="compact-md" variant="light" disabled={rows.length === 0} onClick={print}>
            {hx('Print or save PDF', 'Print ya PDF save karein')}
          </Button>
          <Button size="compact-md" variant="subtle" disabled={rows.length === 0} onClick={copy}>
            {hx('Copy text', 'Text copy karein')}
          </Button>
        </Group>
      </Group>

      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          {empty
            ? hx(
                'Nothing to list yet. Place households in rooms on the Room board and they appear here.',
                'Abhi list khaali hai. Kamre baantne ke baad parivaar yahaan dikhenge.',
              )
            : hx('No room is in use at this place yet.', 'Abhi yahaan koi kamra istemaal mein nahi hai.')}
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={560}>
          <Table verticalSpacing={6} horizontalSpacing="xs" withRowBorders>
            <Table.Thead>
              <Table.Tr>
                {siteId === 'all' && <Table.Th>{hx('Place', 'Jagah')}</Table.Th>}
                <Table.Th>{hx('Room', 'Kamra')}</Table.Th>
                <Table.Th>{hx('Guests', 'Mehmaan')}</Table.Th>
                <Table.Th ta="right">{hx('People', 'Log')}</Table.Th>
                <Table.Th>{hx('Stay', 'Thahraav')}</Table.Th>
                <Table.Th>{hx('Notes', 'Tippani')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={`${r.site}-${r.room}`}>
                  {siteId === 'all' && (
                    <Table.Td>
                      <Text size="sm">{r.site.split(',')[0]}</Text>
                    </Table.Td>
                  )}
                  <Table.Td>
                    <Text size="sm" fw={600}>
                      {r.room}
                    </Text>
                    {r.floor && (
                      <Text size="xs" c="dimmed">
                        {hx('Floor', 'Manzil')} {r.floor}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                      {r.guests}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">{r.people}</Table.Td>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>
                    {r.checkIn} {hx('to', 'se')} {r.checkOut}
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" c="dimmed">
                      {r.notes}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}
