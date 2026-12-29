import { ROOM_HINTS } from '../lib/roomHints';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Badge, Button, Group, Modal, NumberInput, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import type { StaySite } from '../lib/stay';
import {
  ISSUE_TEXT,
  PAID_BY_LABEL,
  addDays,
  checkoutOf,
  isProblem,
  roomIssues,
  type Household,
  type Occupant,
  type PaidBy,
  type StayRoom,
} from '../lib/rooms';
import { confirmDanger } from '../lib/confirm';

const nightLabel = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const PAID_DATA = (Object.keys(PAID_BY_LABEL) as PaidBy[]).map((v) => ({ value: v, label: PAID_BY_LABEL[v] }));

function fail(title: string, message: string) {
  notifications.show({ color: 'red', title, message });
}

// One room: who is in it, and (when edit mode is on) its details.
export function RoomModal({
  room,
  site,
  occupants,
  households,
  roomsOf,
  allNights,
  editable,
  onClose,
  reload,
}: {
  room: StayRoom;
  site: StaySite | undefined;
  occupants: Occupant[];
  households: Household[];
  roomsOf: Map<string, number>;
  allNights: string[];
  editable: boolean;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const hx = useHinglish();

  const [label, setLabel] = useState(room.label);
  const [floor, setFloor] = useState<number | string>(room.floor ?? '');
  const [capacity, setCapacity] = useState<number | string>(room.capacity);
  const [from, setFrom] = useState<string | null>(room.available_from);
  const [until, setUntil] = useState<string | null>(room.available_until ?? null);
  const [paidBy, setPaidBy] = useState<string | null>(room.paid_by);
  const [notes, setNotes] = useState(room.notes ?? '');
  const [add, setAdd] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const issues = roomIssues(room, site, occupants, allNights);
  const inRoom = new Set(occupants.map((o) => o.guest.id));
  const choices = households
    .filter((h) => !inRoom.has(h.g.id))
    .sort((a, b) => (roomsOf.get(a.g.id) ?? 0) - (roomsOf.get(b.g.id) ?? 0) || a.g.sort_order - b.g.sort_order)
    .map((h) => ({
      value: h.g.id,
      label: hx(
        `${h.g.name} (${h.people}, ${roomsOf.get(h.g.id) ?? 0} of ${h.roomsNeeded} rooms)`,
        `${h.g.name} (${h.people}, ${h.roomsNeeded} mein se ${roomsOf.get(h.g.id) ?? 0} kamre)`,
      ),
    }));

  async function saveDetails() {
    if (from && until && until < from)
      return fail(
        hx('Check the dates', 'Tareekh jaanchein'),
        hx('The last night must be on or after the first night.', 'Aakhri raat pehli raat se pehle nahi ho sakti.'),
      );
    if (!label.trim())
      return fail(
        hx('Room needs a name', 'Kamre ka naam chahiye'),
        hx('Give the room a number or name.', 'Kamre ka naam ya number daalein.'),
      );
    setSaving(true);
    const { error } = await supabase
      .from('stay_rooms')
      .update({
        label: label.trim(),
        floor: floor === '' ? null : Number(floor),
        capacity: Math.max(1, Number(capacity) || 1),
        available_from: from,
        available_until: until,
        paid_by: paidBy,
        notes: notes.trim() || null,
      })
      .eq('id', room.id);
    setSaving(false);
    if (error)
      return fail(
        hx('Could not save', 'Save nahi hua'),
        error.code === '23505'
          ? hx('Another room here already has that name.', 'Is naam ka kamra yahaan pehle se hai.')
          : error.message,
      );
    await reload();
    onClose();
  }

  async function addHousehold() {
    if (!add) return;
    const { error } = await supabase.from('room_stays').insert({ room_id: room.id, guest_id: add });
    if (error) return fail(hx('Could not place', 'Kamra nahi de sake'), error.message);
    setAdd(null);
    await reload();
  }

  async function removeOccupant(id: string) {
    const { error } = await supabase.from('room_stays').delete().eq('id', id);
    if (error) return fail(hx('Could not remove', 'Hata nahi paaye'), error.message);
    await reload();
  }

  async function setPinned(id: string, locked: boolean) {
    const { error } = await supabase.from('room_stays').update({ locked }).eq('id', id);
    if (error) return fail(hx('Could not save', 'Save nahi hua'), error.message);
    await reload();
  }

  async function setPeople(id: string, v: number | string) {
    const people = v === '' ? null : Math.max(1, Number(v));
    const { error } = await supabase.from('room_stays').update({ people }).eq('id', id);
    if (error) return fail(hx('Could not save', 'Save nahi hua'), error.message);
    await reload();
  }

  // Give one stay its own dates. The other end keeps what the stay has now. Clearing both puts it back on the
  // household's guest days.
  async function setDates(o: Occupant, change: { check_in?: string; check_out?: string } | null) {
    let fields: { check_in: string | null; check_out: string | null; extra_nights?: string[] };
    if (change === null) fields = { check_in: null, check_out: null };
    else {
      const check_in = change.check_in ?? o.nights[0];
      const check_out = change.check_out ?? checkoutOf(o.nights);
      if (!check_in || !check_out) return;
      if (check_out <= check_in)
        return fail(
          hx('Check the dates', 'Tareekh jaanchein'),
          hx('The check-out day has to be after the check-in night.', 'Jaane ki tareekh aane ke baad ki honi chahiye.'),
        );
      fields = { check_in, check_out, extra_nights: [] };
    }
    const { error } = await supabase.from('room_stays').update(fields).eq('id', o.stay.id);
    if (error) return fail(hx('Could not save', 'Save nahi hua'), error.message);
    await reload();
  }

  async function deleteRoom() {
    const ok = await confirmDanger({
      title: hx(`Delete room ${room.label}?`, `Kamra ${room.label} mitaayein?`),
      message: hx(
        `${occupants.length > 0 ? `${occupants.length} household${occupants.length === 1 ? '' : 's'} in it will be taken out and need a new room. ` : ''}This is recorded in the activity log.`,
        `${occupants.length} parivaaron ko phir kamra dena hoga. Badlaav activity mein darj hoga.`,
      ),
      confirmLabel: hx('Delete room', 'Kamra mitaayein'),
    });
    if (!ok) return;
    const { error } = await supabase.from('stay_rooms').delete().eq('id', room.id);
    if (error) return fail(hx('Could not delete', 'Mita nahi paaye'), error.message);
    await reload();
    onClose();
  }

  return (
    <Modal
      opened
      onClose={onClose}
      title={hx(
        `Room ${room.label}${site ? `, ${site.name.split(',')[0]}` : ''}`,
        `Kamra ${room.label}${site ? ', ' + site.name.split(',')[0] : ''}`,
      )}
      centered
    >
      <Stack gap="sm">
        {issues.length > 0 && (
          <Group gap={6}>
            {issues.map((i) => (
              <Badge key={i} size="sm" variant="light" tt="none" color={isProblem(i) ? 'red' : 'gray'}>
                {hx(ISSUE_TEXT[i], ROOM_HINTS[i])}
              </Badge>
            ))}
          </Group>
        )}

        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {hx('Who is here', 'Yahaan kaun hai')}
          </Text>
          {occupants.length === 0 && (
            <Text size="sm" c="dimmed">
              {hx('Nobody yet.', 'Abhi koi nahi.')}
            </Text>
          )}
          {occupants.map((o) => (
            <Group key={o.stay.id} justify="space-between" wrap="nowrap" gap="xs">
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500} truncate>
                  {o.guest.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {(roomsOf.get(o.guest.id) ?? 1) > 1
                    ? hx(`In ${roomsOf.get(o.guest.id)} rooms`, `${roomsOf.get(o.guest.id)} kamron mein`)
                    : hx('One room', 'Ek kamra')}
                  {o.guest.needs_lift ? hx(', needs a lift', ', lift chahiye') : ''}
                  {o.nights[0]
                    ? hx(
                        `, ${nightLabel(o.nights[0])} to ${nightLabel(checkoutOf(o.nights) ?? o.nights[0])}`,
                        `, ${nightLabel(o.nights[0])} se ${nightLabel(checkoutOf(o.nights) ?? o.nights[0])} tak`,
                      )
                    : ''}
                  {o.stay.check_in ? hx(' (own dates)', ' (alag tareekh)') : ''}
                </Text>
              </div>
              {editable ? (
                <Group gap={6} wrap="nowrap">
                  <NumberInput
                    aria-label={hx(`People from ${o.guest.name} in this room`, `Is kamre mein ${o.guest.name} ke log`)}
                    w={74}
                    size="xs"
                    min={1}
                    max={20}
                    placeholder={String(o.people)}
                    value={o.stay.people ?? ''}
                    onChange={(v) => setPeople(o.stay.id, v)}
                  />
                  <Button
                    size="compact-xs"
                    variant={o.stay.locked ? 'filled' : 'light'}
                    aria-pressed={!!o.stay.locked}
                    onClick={() => setPinned(o.stay.id, !o.stay.locked)}
                  >
                    {o.stay.locked ? hx('Pinned', 'Pakka') : hx('Pin', 'Pakka karein')}
                  </Button>
                  <Button size="compact-xs" variant="subtle" color="red" onClick={() => removeOccupant(o.stay.id)}>
                    {hx('Remove', 'Hataayein')}
                  </Button>
                </Group>
              ) : (
                <Text size="sm">{o.people}</Text>
              )}
            </Group>
          ))}
          {editable && (
            <Group gap="xs" wrap="nowrap" align="flex-end">
              <Select
                style={{ flex: 1 }}
                size="xs"
                searchable
                placeholder={hx('Add a household', 'Parivaar jodein')}
                data={choices}
                value={add}
                onChange={setAdd}
                nothingFoundMessage={hx('No household left to place', 'Koi parivaar baaki nahi')}
                aria-label={hx('Add a household to this room', 'Is kamre mein parivaar jodein')}
              />
              <Button size="xs" onClick={addHousehold} disabled={!add}>
                {hx('Add', 'Jodein')}
              </Button>
            </Group>
          )}
          {editable && occupants.length > 0 && allNights.length > 0 && (
            <Stack gap={6}>
              {occupants.map((o) => (
                <Group key={o.stay.id} gap="xs" wrap="nowrap" align="flex-end">
                  <Select
                    style={{ flex: 1 }}
                    size="xs"
                    label={hx(`${o.guest.name}: check in`, `${o.guest.name} kab aayenge`)}
                    allowDeselect={false}
                    data={allNights.map((n) => ({ value: n, label: nightLabel(n) }))}
                    value={o.nights[0] ?? null}
                    onChange={(v) => v && setDates(o, { check_in: v })}
                  />
                  <Select
                    style={{ flex: 1 }}
                    size="xs"
                    label={hx('Check out', 'Kab jaayenge')}
                    allowDeselect={false}
                    data={allNights.map((n) => addDays(n, 1)).map((d) => ({ value: d, label: nightLabel(d) }))}
                    value={checkoutOf(o.nights)}
                    onChange={(v) => v && setDates(o, { check_out: v })}
                  />
                  {o.stay.check_in && (
                    <Button size="compact-xs" variant="subtle" onClick={() => setDates(o, null)}>
                      {hx('Guest days', 'Nyote ke din')}
                    </Button>
                  )}
                </Group>
              ))}
            </Stack>
          )}
          {editable && occupants.length > 0 && (
            <Text size="xs" c="dimmed">
              {hx(
                "Pin a household to keep it in this room when you use Suggest layout. A stay with its own number or dates is kept too. Leave the number blank to split a household evenly across its rooms. The dates start from the household's guest days; change them for a stay that arrives early or leaves late, and Guest days puts them back.",
                'Kamra pakka karne se sujhaav mein yeh nahi badlega. Alag ginti ya tareekh waala kamra bhi nahi badlega. Log barabar baantne ke liye ginti khaali rakhein. Jaldi aane ya der se jaane par tareekh badlein. Nyote ke din se puraani tareekh lautegi.',
              )}
            </Text>
          )}
        </Stack>

        {editable && (
          <Stack gap="xs" pt="xs" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
            <Text size="sm" fw={600}>
              {hx('Room details', 'Kamre ki jaankari')}
            </Text>
            <Group grow gap="xs" align="flex-start">
              <TextInput label={hx('Room', 'Kamra')} value={label} onChange={(e) => setLabel(e.currentTarget.value)} />
              <NumberInput label={hx('Floor', 'Manzil')} value={floor} onChange={setFloor} min={0} max={30} allowDecimal={false} />
              <NumberInput
                label={hx('Holds up to', 'Zyada se zyada log')}
                value={capacity}
                onChange={setCapacity}
                min={1}
                max={12}
                allowDecimal={false}
              />
            </Group>
            <Group grow gap="xs" align="flex-start">
              <Select
                label={hx('Open from', 'Kab se khula')}
                value={from ?? ''}
                onChange={(v) => setFrom(v || null)}
                allowDeselect={false}
                data={[
                  { value: '', label: hx('Every night', 'Har raat') },
                  ...allNights.map((n) => ({ value: n, label: nightLabel(n) })),
                ]}
              />
              <Select
                label={hx('Open until', 'Kab tak khula')}
                value={until ?? ''}
                onChange={(v) => setUntil(v || null)}
                allowDeselect={false}
                data={[
                  { value: '', label: hx('No end', 'Koi seema nahi') },
                  ...allNights.map((n) => ({ value: n, label: nightLabel(n) })),
                ]}
              />
            </Group>
            <Group grow gap="xs" align="flex-start">
              <Select
                label={hx('Paid by', 'Kisne diya')}
                value={paidBy}
                onChange={setPaidBy}
                data={PAID_DATA.map((o) => ({
                  ...o,
                  label: hx(o.label, { pranjal_family: 'Pranjal ka parivaar', paridhi: 'Paridhi', shared: 'Milkar' }[o.value]),
                }))}
                clearable
                placeholder={hx('Not set', 'Tay nahi')}
              />
            </Group>
            <Textarea
              label={hx('Notes', 'Tippani')}
              value={notes}
              onChange={(e) => setNotes(e.currentTarget.value)}
              autosize
              minRows={1}
              maxRows={4}
              placeholder={hx('Connecting room, ground floor, extra bed', 'Juda kamra, neeche, extra bed')}
            />
            <Group justify="space-between">
              <Button size="xs" variant="subtle" color="red" onClick={deleteRoom}>
                {hx('Delete room', 'Kamra mitaayein')}
              </Button>
              <Button onClick={saveDetails} loading={saving}>
                {hx('Save room', 'Kamra save karein')}
              </Button>
            </Group>
          </Stack>
        )}
      </Stack>
    </Modal>
  );
}

// Add several rooms at once: a place, how many, a name prefix and a first number.
export function AddRoomsModal({
  sites,
  rooms,
  allNights,
  onClose,
  reload,
}: {
  sites: StaySite[];
  rooms: StayRoom[];
  allNights: string[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const hx = useHinglish();

  const [siteId, setSiteId] = useState<string | null>(sites[0]?.id ?? null);
  const [count, setCount] = useState<number | string>(1);
  const [prefix, setPrefix] = useState('');
  const [start, setStart] = useState<number | string>(1);
  const [floor, setFloor] = useState<number | string>('');
  const [capacity, setCapacity] = useState<number | string>(4);
  const [from, setFrom] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!siteId) return;
    const n = Math.min(60, Math.max(1, Number(count) || 1));
    const first = Number(start) || 1;
    const existing = new Set(rooms.filter((r) => r.site_id === siteId).map((r) => r.label));
    const order = Math.max(0, ...rooms.filter((r) => r.site_id === siteId).map((r) => r.sort_order));
    const rows = Array.from({ length: n }, (_, i) => ({
      site_id: siteId,
      label: `${prefix.trim()}${first + i}`,
      floor: floor === '' ? null : Number(floor),
      capacity: Math.max(1, Number(capacity) || 1),
      available_from: from,
      sort_order: order + i + 1,
    }));
    const clash = rows.find((r) => existing.has(r.label));
    if (clash)
      return fail(
        hx('Name already used', 'Naam pehle se hai'),
        hx(
          `Room ${clash.label} already exists here. Change the prefix or the first number.`,
          `Kamra ${clash.label} pehle se hai. Naam ya pehla number badlein.`,
        ),
      );
    setSaving(true);
    const { error } = await supabase.from('stay_rooms').insert(rows);
    setSaving(false);
    if (error) return fail(hx('Could not add rooms', 'Kamre nahi jod paaye'), error.message);
    await reload();
    onClose();
  }

  return (
    <Modal opened onClose={onClose} title={hx('Add rooms', 'Kamre jodein')} centered>
      <Stack gap="sm">
        <Select
          label={hx('Place', 'Jagah')}
          value={siteId}
          onChange={setSiteId}
          allowDeselect={false}
          data={sites.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Group grow gap="xs" align="flex-start">
          <NumberInput label={hx('How many', 'Kitne')} value={count} onChange={setCount} min={1} max={60} allowDecimal={false} />
          <TextInput
            label={hx('Name starts with', 'Naam ki shuruaat')}
            value={prefix}
            onChange={(e) => setPrefix(e.currentTarget.value)}
            placeholder={hx('Blank, or R, 2-', 'Khaali, R ya 2-')}
          />
          <NumberInput label={hx('First number', 'Pehla number')} value={start} onChange={setStart} min={0} allowDecimal={false} />
        </Group>
        <Group grow gap="xs" align="flex-start">
          <NumberInput label={hx('Floor', 'Manzil')} value={floor} onChange={setFloor} min={0} max={30} allowDecimal={false} />
          <NumberInput
            label={hx('Holds up to', 'Zyada se zyada log')}
            value={capacity}
            onChange={setCapacity}
            min={1}
            max={12}
            allowDecimal={false}
          />
          <Select
            label={hx('Open from', 'Kab se khula')}
            value={from ?? ''}
            onChange={(v) => setFrom(v || null)}
            allowDeselect={false}
            data={[{ value: '', label: hx('Every night', 'Har raat') }, ...allNights.map((n) => ({ value: n, label: nightLabel(n) }))]}
          />
        </Group>
        <Button onClick={save} loading={saving}>
          {hx('Add', 'Jodein')} {Number(count) || 1} {(Number(count) || 1) === 1 ? hx('room', 'kamra') : hx('rooms', 'kamre')}
        </Button>
      </Stack>
    </Modal>
  );
}
