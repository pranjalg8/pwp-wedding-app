import { useHinglish } from '../hooks/useLanguage';
import { useMemo, useState } from 'react';
import { Button, Group, Modal, ScrollArea, Stack, Switch, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import type { StaySite } from '../lib/stay';
import { householdsNeedingRooms, suggestLayout, type RoomGuest, type RoomStay, type StayRoom } from '../lib/rooms';
import type { Invite } from '../lib/rsvp';
import { UndoMessage } from './UndoMessage';

// Suggest layout: plans the rooms again around the pinned stays and shows what would change before anything is
// written. Applying it can be undone from the toast.
export function RoomSuggestModal({
  guests,
  invites,
  sites,
  rooms,
  roomStays,
  guestNights,
  onClose,
  reload,
}: {
  guests: RoomGuest[];
  invites: Pick<Invite, 'guest_id' | 'event_date' | 'coming' | 'declined'>[];
  sites: StaySite[];
  rooms: StayRoom[];
  roomStays: RoomStay[];
  guestNights: string[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const hx = useHinglish();

  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const households = useMemo(() => householdsNeedingRooms(guests, invites, guestNights), [guests, invites, guestNights]);
  const out = useMemo(
    () => suggestLayout(households, rooms, sites, roomStays, guests, guestNights, { fresh }),
    [households, rooms, sites, roomStays, guests, guestNights, fresh],
  );
  const nameOf = useMemo(() => new Map(guests.map((g) => [g.id, g.name])), [guests]);
  const label = (ids: string[]) => {
    if (ids.length === 0) return hx('no room', 'Kamra nahi');
    const byId = new Map(rooms.map((r) => [r.id, r]));
    const siteName = new Map(sites.map((s) => [s.id, s.name.split(',')[0]]));
    return ids.map((id) => `${siteName.get(byId.get(id)?.site_id ?? '') ?? ''} ${byId.get(id)?.label ?? '?'}`.trim()).join(', ');
  };
  const short = out.short.reduce((a, x) => a + x.rooms, 0);
  const nothing = out.rows.length === 0 && out.removeIds.length === 0;

  async function apply() {
    setBusy(true);
    const removed = roomStays
      .filter((s) => out.removeIds.includes(s.id))
      .map((s) => ({ room_id: s.room_id, guest_id: s.guest_id, people: s.people, locked: !!s.locked }));
    if (out.removeIds.length > 0) {
      const { error } = await supabase.from('room_stays').delete().in('id', out.removeIds);
      if (error) {
        setBusy(false);
        return notifications.show({ color: 'red', title: hx('Could not change rooms', 'Kamre nahi badle'), message: error.message });
      }
    }
    let ids: string[] = [];
    if (out.rows.length > 0) {
      const { data, error } = await supabase.from('room_stays').insert(out.rows).select('id');
      if (error) {
        if (removed.length > 0) await supabase.from('room_stays').insert(removed);
        await reload();
        setBusy(false);
        return notifications.show({
          color: 'red',
          title: hx('Could not change rooms', 'Kamre nahi badle'),
          message: hx(`${error.message} Nothing was changed.`, `${error.message} Kuch nahi badla.`),
        });
      }
      ids = (data ?? []).map((r) => r.id as string);
    }
    await reload();
    setBusy(false);
    onClose();
    notifications.show({
      color: short > 0 ? 'orange' : 'teal',
      title: hx('Layout applied', 'Kamre badal diye'),
      autoClose: 12000,
      message: (
        <UndoMessage
          text={hx(
            `${out.changes.length} household${out.changes.length === 1 ? '' : 's'} changed.${short > 0 ? ` Still ${short} room${short === 1 ? '' : 's'} short.` : ''}`,
            `${out.changes.length} parivaaron ke kamre badle.${short > 0 ? ' Abhi ' + short + ' kamre kam hain.' : ''}`,
          )}
          onUndo={async () => {
            if (ids.length > 0) await supabase.from('room_stays').delete().in('id', ids);
            if (removed.length > 0) await supabase.from('room_stays').insert(removed);
            await reload();
          }}
        />
      ),
    });
  }

  return (
    <Modal opened onClose={onClose} title={hx('Suggest layout', 'Kamron ka sujhaav')} centered size="lg">
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {hx(
            "Plans rooms around the stays you have pinned. Households that need a lift go to the lowest floor with space, and a household's rooms go together on one floor. Nothing changes until you press Apply.",
            'Pakke kamron ko rakhkar plan banta hai. Lift ki zaroorat waalon ko sabse neeche khaali manzil aur parivaar ko ek manzil par rakhte hain. Laagu karne par hi badlega.',
          )}
        </Text>
        <Switch
          checked={fresh}
          onChange={(e) => setFresh(e.currentTarget.checked)}
          label={hx('Plan everyone not pinned from scratch', 'Sabhi bina pakke kamre phir se baantein')}
          description={hx(
            'Off: households already well placed stay where they are. On: they can move too, for example to free low floors.',
            'Band rakhein toh sahi jagah waale nahi hilenge. Chaalu karne par neeche ki jagah ke liye woh bhi badal sakte hain.',
          )}
        />
        <Text size="sm">
          <b>{out.changes.length}</b> {hx(out.changes.length === 1 ? 'household' : 'households', 'parivaar')}{' '}
          {hx('to change,', 'badlenge,')} <b>{out.kept}</b> {hx('stay as they are,', 'nahi badlenge,')} <b>{out.fixed}</b>{' '}
          {hx('pinned or with their own details', 'pakke ya alag jaankari waale')}
          {short > 0 && (
            <Text span c="orange">
              , {short} {short === 1 ? hx('room', 'kamra') : hx('rooms', 'kamre')} {hx('still short', 'abhi bhi kam')}
            </Text>
          )}
          {out.tight.length > 0 && (
            <Text span c="orange">
              , {out.tight.length} {out.tight.length === 1 ? hx('room', 'kamra') : hx('rooms', 'kamre')}{' '}
              {hx('over the set number of people', 'tay ginti se zyada')}
            </Text>
          )}
        </Text>
        {out.changes.length > 0 && (
          <ScrollArea.Autosize mah={300} type="auto" offsetScrollbars>
            <Stack gap={4}>
              {out.changes.map((c) => (
                <Text key={c.guest_id} size="sm">
                  <b>{nameOf.get(c.guest_id) ?? hx('Household', 'Parivaar')}</b>: {label(c.from)} → {label(c.to)}
                </Text>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        )}
        {nothing && (
          <Text size="sm" c="dimmed">
            {hx('Nothing to change.', 'Kuch nahi badlega.')}
          </Text>
        )}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {hx('Cancel', 'Rehne dein')}
          </Button>
          <Button onClick={() => void apply()} disabled={nothing} loading={busy}>
            {hx('Apply', 'Laagu karein')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
