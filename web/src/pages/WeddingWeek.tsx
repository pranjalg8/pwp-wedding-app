import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Checkbox, Group, NumberInput, Paper, SegmentedControl, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { EditButton } from '../components/EditButton';
import { useProfile } from '../hooks/useProfile';
import { useRealtime } from '../hooks/useRealtime';
import { fetchAll } from '../lib/fetchAll';
import { firstError } from '../lib/loadState';
import { passengerForecast, arrivalsByDay, departuresByDay, departureList, driverList, howLabel, timeLabel, type Pickup, type TransportGuest } from '../lib/transport';
import { PickupEditor } from '../components/PickupEditor';
import { TextShare } from '../components/TextShare';
import { useEditMode } from '../hooks/useEditMode';
import { enqueue, flush, loadQueue, saveQueue, type CheckinWrite } from '../lib/checkinQueue';

type Tab = 'transport' | 'checkin' | 'photos';
type Fn = { id: string; name: string; event_date: string; family_only: boolean; sort_order: number };
type Rsvp = { declined?: number; guest_id: string; event_date: string; coming: number };
type Checkin = { guest_id: string; event_date: string; people: number };

const dayLabel = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function WeddingWeek() {
  const [tab, setTab] = useState<Tab>('transport');
  const [guests, setGuests] = useState<(TransportGuest & { arrive_on: string | null })[]>([]);
  const [travel, setTravel] = useState<{ guest_id: string; travel: string | null }[]>([]);
  const [fns, setFns] = useState<Fn[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [album, setAlbum] = useState<string | null>(null);
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (isActive: () => boolean) => {
    const [g, t, f, r, c, s, p] = await Promise.all([
      fetchAll((from, to) => supabase.from('guests').select('id, name, persons, needs_lift, arrive_on, leave_on').order('id').range(from, to)),
      supabase.from('invite_responses').select('guest_id, travel, submitted_at').neq('status', 'dismissed').not('travel', 'is', null).order('submitted_at', { ascending: false }),
      supabase.from('wedding_functions').select('id, name, event_date, family_only, sort_order').order('sort_order'),
      fetchAll((from, to) => supabase.from('guest_rsvps').select('guest_id, event_date, coming, declined').order('id').range(from, to)),
      fetchAll((from, to) => supabase.from('guest_checkins').select('guest_id, event_date, people').order('id').range(from, to)),
      supabase.from('invite_settings').select('photo_album_url').maybeSingle(),
      // couple-only table: family profiles get no rows back, which simply shows no pickup details
      supabase.from('guest_pickups').select('guest_id, journey_date, passengers, return_passengers, pickup, arrive_at, mode, ref, place, driver, vehicle, notes, done, venue_checkin_at, venue_checkout_at, departure_at, dropoff, dropoff_place, dropoff_driver, dropoff_vehicle'),
    ]);
    if (!isActive()) return;
    const failed = firstError(g, t, f, r, c, s, p);
    setLoadError(failed);
    setLoaded(true);
    if (failed) return;
    setGuests((g.data ?? []) as TransportGuest[]);
    // newest first, so the first note seen for a household is its latest
    const seen = new Set<string>();
    setTravel(((t.data ?? []) as { guest_id: string; travel: string | null }[]).filter((x) => (seen.has(x.guest_id) ? false : (seen.add(x.guest_id), true))));
    setFns((f.data ?? []) as Fn[]);
    setRsvps((r.data ?? []) as Rsvp[]);
    setCheckins((c.data ?? []) as Checkin[]);
    setAlbum((s.data as { photo_album_url: string | null } | null)?.photo_album_url ?? null);
    setPickups((p.data ?? []) as Pickup[]);
  }, []);
  useRealtime(['guests', 'invite_responses', 'guest_rsvps', 'guest_checkins', 'invite_settings', 'guest_pickups'], load, { immediate: true });

  return (
    <Stack gap="md">
      <PageHeader title="Wedding week" subtitle="Arrivals and pickups, check-in at each function, and the photo album" />
      <SegmentedControl aria-label="Wedding week section"
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        data={[
          { value: 'transport', label: 'Transport' },
          { value: 'checkin', label: 'Check-in' },
          { value: 'photos', label: 'Photos' },
        ]}
      />
      {loadError && <LoadError message={loadError} onRetry={() => load(() => true)} />}
      {!loaded ? (
        <PageSkeleton cards={3} />
      ) : tab === 'transport' ? (
        <Transport rsvps={rsvps} guests={guests} travel={travel} pickups={pickups} onSaved={() => load(() => true)} />
      ) : tab === 'checkin' ? (
        <CheckIn guests={guests} fns={fns} rsvps={rsvps.filter((r) => r.coming > 0)} checkins={checkins} setCheckins={setCheckins} />
      ) : (
        <Photos key={album ?? ''} album={album} />
      )}
    </Stack>
  );
}

function Transport({ rsvps, guests, travel, pickups, onSaved }: { rsvps: Rsvp[]; guests: TransportGuest[]; travel: { guest_id: string; travel: string | null }[]; pickups: Pickup[]; onSaved: () => void }) {
  const { isUnlocked, requestUnlock } = useEditMode();
  const [seats, setSeats] = useState<number | string>(4);
  const [editing, setEditing] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [chosenGuest,setChosenGuest]=useState<string | null>(params.get("guest"));
  const forecast = passengerForecast(guests, rsvps);
  const { days, undated } = arrivalsByDay(forecast, travel, Number(seats) || 4, pickups);
  const departures=departuresByDay(forecast,pickups);
  const editGuest = editing ? guests.find((g) => g.id === editing) : undefined;
  return (
    <Stack gap="md">
      <Group align="flex-end">
        <Text size="xs" c="dimmed">Seats use the journey count, then peak confirmed attendance, then household size. Confirm both journeys before assigning cars.</Text>
        <Select searchable clearable label="Find a household" placeholder="Search for a guest" value={chosenGuest} onChange={setChosenGuest} data={guests.map(g=>({value:g.id,label:`${g.name} · ${g.persons} people`}))} style={{flex:'1 1 240px'}} />
        <Button disabled={!chosenGuest} onClick={()=>chosenGuest&&requestUnlock(()=>setEditing(chosenGuest))}>Plan travel and stay</Button>
      </Group>
      <Group align="flex-end">
        <NumberInput label="People per vehicle" value={seats} onChange={setSeats} min={1} max={60} w={160} />
        <Text size="sm" c="dimmed" maw={420}>
          Vehicles are the people who need to be collected that day, divided by this number. It is an estimate, not a booking.
        </Text>
      </Group>
      {undated > 0 && (
        <Alert color="blue" variant="light">
          {undated} household{undated === 1 ? ' has' : 's have'} no arrival day yet. Select a household above to add its stay dates and transport.
        </Alert>
      )}
      {days.length === 0 ? (
        <EmptyState icon="car" title="No arrivals yet" hint="When households reply with their arrival day and you apply the reply, they are counted here by day." />
      ) : (
        days.map((d) => (
          <Paper key={d.date} withBorder p="md">
            <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
              <Title order={4}>{dayLabel(d.date)}</Title>
              <Group gap="xs">
                <Badge variant="light">{d.households.length} households, {d.people} people</Badge>
                {d.ridePeople > 0 && <Badge color="orange" variant="light">{d.ridePeople} to collect, about {d.vehicles} vehicle{d.vehicles === 1 ? '' : 's'}</Badge>}
                {d.unassigned > 0 && <Badge color="red" variant="light">{d.unassigned} without a driver</Badge>}
              </Group>
            </Group>
            {d.ridePeople > 0 && (
              <Group mb="xs">
                <TextShare title={`Pickups, ${dayLabel(d.date)}`} text={driverList(d, dayLabel(d.date))} label="driver list" />
              </Group>
            )}
            <Stack gap={8}>
              {d.households.map((h) => {
                const p = h.pickup;
                const how = howLabel(p);
                const driver = [p?.driver, p?.vehicle].filter(Boolean).join(', ');
                return (
                  <Group key={h.id} justify="space-between" wrap="nowrap" align="flex-start">
                    <div style={{ minWidth: 0 }}>
                      <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>
                        {p?.arrive_at ? `${timeLabel(p.arrive_at)} · ` : ''}
                        {h.name} ({h.persons})
                      </Text>
                      {p?.venue_checkin_at && <Text size="xs">Expected check-in: {timeLabel(p.venue_checkin_at)}</Text>}
                      {how && <Text size="xs" style={{ overflowWrap: 'anywhere' }}>{how}</Text>}
                      {h.needsRide && <Text size="xs" c={driver ? undefined : 'red'}>Driver: {driver || 'not assigned yet'}</Text>}
                      {p?.notes && <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>{p.notes}</Text>}
                      {h.travel && <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>From their reply: {h.travel}</Text>}
                    </div>
                    <Group gap={6} wrap="nowrap" style={{ flexShrink: 0 }}>
                      {h.stairs && <Badge color="grape" variant="light" title="Cannot manage stairs">No stairs</Badge>}
                      {h.needsRide && <Badge color={p?.done ? 'teal' : 'orange'} variant="light">{p?.done ? 'Picked up' : 'Collect'}</Badge>}
                      <Button size="compact-xs" variant="subtle" onClick={() => requestUnlock(() => setEditing(h.id))} title={isUnlocked ? undefined : 'Enter the PIN to make changes'}>
                        {p ? 'Edit' : 'Add arrival'}
                      </Button>
                    </Group>
                  </Group>
                );
              })}
            </Stack>
          </Paper>
        ))
      )}
      <Title order={3}>Departures and checkout</Title>
      <Text size="sm" c="dimmed">Dates come from the household’s stay. Add checkout and drop-off details in the transport editor.</Text>
      {departures.length===0&&<Text size="sm">No departure dates yet.</Text>}
      {departures.map(d=><Paper key={d.date} withBorder p="md"><Group justify="space-between"><Title order={4}>{dayLabel(d.date)}</Title>{d.rows.some(r=>r.pickup?.dropoff)&&<TextShare title={`Departures, ${dayLabel(d.date)}`} text={departureList(d,dayLabel(d.date))} label="drop-off list" />}</Group><Stack gap="xs" mt="sm">{d.rows.map(({guest,pickup:p})=><Group key={guest.id} justify="space-between"><div><Text size="sm" fw={600}>{guest.name} ({guest.persons})</Text><Text size="xs">Checkout: {p?.venue_checkout_at?timeLabel(p.venue_checkout_at):'time not set'} · Leaves: {p?.departure_at?timeLabel(p.departure_at):'time not set'}</Text>{p?.dropoff&&<Text size="xs">Drop-off: {p.dropoff_place||'destination not set'} · {[p.dropoff_driver,p.dropoff_vehicle].filter(Boolean).join(', ')||'driver not assigned'}</Text>}</div><Button size="compact-xs" variant="subtle" onClick={()=>requestUnlock(()=>setEditing(guest.id))}>Edit transport</Button></Group>)}</Stack></Paper>)}
      {editGuest && isUnlocked && (
        <PickupEditor guest={editGuest} pickup={pickups.find((p) => p.guest_id === editGuest.id) ?? null} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </Stack>
  );
}

function CheckIn({ guests, fns, rsvps, checkins, setCheckins }: { guests: TransportGuest[]; fns: Fn[]; rsvps: Rsvp[]; checkins: Checkin[]; setCheckins: (c: Checkin[]) => void }) {
  const { profile } = useProfile();
  const days = fns.filter((f) => !f.family_only);
  const [fnId, setFnId] = useState<string | null>(null);
  const fn = days.find((f) => f.id === fnId) ?? days[0];
  const [queued, setQueued] = useState<CheckinWrite[]>(() => loadQueue());
  const [online, setOnline] = useState(() => navigator.onLine);
  const [filter, setFilter] = useState('');
  const sending = useRef(false);
  const queueRef = useRef(queued);
  useEffect(() => {
    queueRef.current = queued;
  }, [queued]);

  const send = useCallback(
    async (w: CheckinWrite) => {
      const { error } = await supabase.from('guest_checkins').upsert({ ...w, checked_by: profile?.id ?? null, checked_at: new Date().toISOString() }, { onConflict: 'guest_id,event_date' });
      return !error;
    },
    [profile?.id],
  );

  const sync = useCallback(async () => {
    if (sending.current || queueRef.current.length === 0) return;
    sending.current = true;
    const batch = queueRef.current;
    const left = await flush(batch, send);
    // writes queued while sending stay; a batch entry that was replaced meanwhile is not put back
    const fresh = queueRef.current.filter((q) => !batch.includes(q));
    const next = [...left.filter((l) => !fresh.some((f) => f.guest_id === l.guest_id && f.event_date === l.event_date)), ...fresh];
    saveQueue(next);
    setQueued(next);
    sending.current = false;
  }, [send]);

  useEffect(() => {
    const up = () => { setOnline(true); void sync(); };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    void sync();
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, [sync]);

  if (!fn) return <EmptyState icon="functions" title="No functions yet" hint="Functions with guests appear here." />;

  const date = fn.event_date;
  const arrived = new Map(checkins.filter((c) => c.event_date === date).map((c) => [c.guest_id, c.people]));
  const name = new Map(guests.map((g) => [g.id, g.name]));
  const expected = rsvps.filter((r) => r.event_date === date && name.has(r.guest_id)).map((r) => ({ id: r.guest_id, name: name.get(r.guest_id)!, coming: r.coming })).sort((a, b) => a.name.localeCompare(b.name));
  const shown = expected.filter((h) => h.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const inPeople = expected.reduce((s, h) => s + (arrived.get(h.id) ?? 0), 0);
  const allPeople = expected.reduce((s, h) => s + h.coming, 0);

  function toggle(id: string, people: number) {
    const w: CheckinWrite = { guest_id: id, event_date: date, people };
    setCheckins([...checkins.filter((c) => !(c.guest_id === id && c.event_date === date)), ...(people > 0 ? [w] : [{ ...w, people: 0 }])]);
    const next = enqueue(queueRef.current, w);
    saveQueue(next);
    setQueued(next);
    queueRef.current = next;
    void sync().then(() => {
      if (!navigator.onLine) notifications.show({ color: 'orange', message: 'No signal: saved on this phone and will sync when you are back online.' });
    });
  }

  return (
    <Stack gap="md">
      <FunctionPicker days={days} value={fn.id} onChange={setFnId} />
      <Group justify="space-between">
        <Text fw={600}>{inPeople} of {allPeople} people in</Text>
        {queued.length > 0 ? <Badge color="orange" variant="light">{queued.length} waiting to sync{online ? '' : ' (offline)'}</Badge> : <Badge color="teal" variant="light">All synced</Badge>}
      </Group>
      <TextInput aria-label="Find a household" placeholder="Find a household" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} />
      {expected.length === 0 ? (
        <EmptyState compact icon="guests" title="Nobody is marked coming on this day" hint="Households whose RSVP says coming for this date are listed here." />
      ) : (
        <Stack gap={4}>
          {shown.map((h) => {
            const here = arrived.get(h.id) ?? 0;
            return (
              <Paper key={h.id} withBorder p="sm">
                <Group justify="space-between" wrap="nowrap">
                  <Checkbox size="md" checked={here > 0} onChange={(e) => toggle(h.id, e.currentTarget.checked ? h.coming : 0)} label={`${h.name} (${h.coming})`} styles={{ label: { overflowWrap: 'anywhere' } }} />
                  {here > 0 && (
                    <NumberInput size="xs" w={70} min={1} max={h.coming} value={here} onChange={(v) => Number(v) >= 1 && toggle(h.id, Math.min(h.coming, Number(v)))} aria-label="People who arrived" />
                  )}
                </Group>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}

function FunctionPicker({ days, value, onChange }: { days: Fn[]; value: string; onChange: (v: string) => void }) {
  return (
    <SegmentedControl aria-label="Function day"
      fullWidth
      orientation="vertical"
      value={value}
      onChange={onChange}
      data={days.map((f) => ({ value: f.id, label: `${f.name}, ${dayLabel(f.event_date)}` }))}
    />
  );
}

function Photos({ album }: { album: string | null }) {
  const [qr, setQr] = useState<string | null>(null);
  const [draft, setDraft] = useState(album ?? '');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!album) return;
    import('qrcode').then((m) => m.toDataURL(album, { width: 480, margin: 2 })).then((u) => alive && setQr(u)).catch(() => alive && setQr(null));
    return () => { alive = false; };
  }, [album]);

  async function save() {
    const url = draft.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) {
      notifications.show({ color: 'red', title: 'Not a link', message: 'Paste the album link, starting with https://' });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('invite_settings').update({ photo_album_url: url || null }).eq('id', true);
    setSaving(false);
    notifications.show(error ? { color: 'red', title: 'Not saved', message: error.message } : { color: 'teal', message: url ? 'Album link saved.' : 'Album link removed.' });
  }

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Make one shared Google Photos or Drive album that anyone with the link can add to, then paste its link here. The QR code opens it, so guests can scan it at the venue. Print it or show it on a phone.
      </Text>
      <Group align="flex-end" wrap="nowrap">
        <TextInput style={{ flex: 1 }} label="Album link" placeholder="https://photos.app.goo.gl/…" value={draft} onChange={(e) => setDraft(e.currentTarget.value)} />
        <EditButton onClick={save} loading={saving}>Save</EditButton>
      </Group>
      {qr ? (
        <Paper withBorder p="md" style={{ textAlign: 'center' }}>
          <img src={qr} alt="QR code for the shared photo album" width={240} height={240} style={{ maxWidth: '100%', height: 'auto' }} />
          <Text size="sm" mt="xs">Scan to add and see photos from the wedding</Text>
        </Paper>
      ) : (
        <EmptyState compact icon="camera" title="No album yet" hint="Paste the album link above and the QR code appears." />
      )}
      <Button variant="light" onClick={() => window.print()} disabled={!qr}>Print</Button>
    </Stack>
  );
}
