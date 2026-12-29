import { JourneyEditor, type JourneyEdit } from '../components/JourneyEditor';
import { useLookupTravel } from '../hooks/useLookupTravel';
import { activeJourneys, type Pickup, type Journey } from '../lib/transport';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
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
import {
  passengerForecast,
  arrivalsByDay,
  departuresByDay,
  departureList,
  driverList,
  MODE_LABEL,
  timeLabel,
  type TransportGuest,
} from '../lib/transport';
import { PickupEditor } from '../components/PickupEditor';
import { TextShare } from '../components/TextShare';
import { useEditMode } from '../hooks/useEditMode';
import { enqueue, flush, loadQueue, saveQueue, type CheckinWrite } from '../lib/checkinQueue';

type Tab = 'transport' | 'checkin' | 'photos';
type Fn = { id: string; name: string; event_date: string; family_only: boolean; sort_order: number };
type Rsvp = { declined?: number; guest_id: string; event_date: string; coming: number };
type Checkin = { guest_id: string; event_date: string; people: number };

const dayLabel = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function WeddingWeek() {
  const [tab, setTab] = useState<Tab>('transport');
  const [guests, setGuests] = useState<(TransportGuest & { arrive_on: string | null })[]>([]);

  const [fns, setFns] = useState<Fn[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [album, setAlbum] = useState<string | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (isActive: () => boolean) => {
    const [g, f, r, c, s] = await Promise.all([
      fetchAll((from, to) =>
        supabase.from('guests').select('id, name, persons, needs_lift, arrive_on, leave_on').order('id').range(from, to),
      ),
      supabase.from('wedding_functions').select('id, name, event_date, family_only, sort_order').order('sort_order'),
      fetchAll((from, to) =>
        supabase.from('guest_rsvps').select('guest_id, event_date, coming, declined').order('id').range(from, to),
      ),
      fetchAll((from, to) => supabase.from('guest_checkins').select('guest_id, event_date, people').order('id').range(from, to)),
      supabase.from('invite_settings').select('photo_album_url').maybeSingle(),
    ]);
    if (!isActive()) return;
    const failed = firstError(g, f, r, c, s);
    setLoadError(failed);
    setLoaded(true);
    if (failed) return;
    setGuests((g.data ?? []) as TransportGuest[]);

    setFns((f.data ?? []) as Fn[]);
    setRsvps((r.data ?? []) as Rsvp[]);
    setCheckins((c.data ?? []) as Checkin[]);
    setAlbum((s.data as { photo_album_url: string | null } | null)?.photo_album_url ?? null);
  }, []);
  useRealtime(['guests', 'guest_rsvps', 'guest_checkins', 'invite_settings'], load, { immediate: true });

  return (
    <Stack gap="md">
      <PageHeader title="Wedding week" subtitle="Arrivals and pickups, check-in at each function, and the photo album" />
      <SegmentedControl
        aria-label="Wedding week section"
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
        <TransportPage embedded />
      ) : tab === 'checkin' ? (
        <CheckIn guests={guests} fns={fns} rsvps={rsvps.filter((r) => r.coming > 0)} checkins={checkins} setCheckins={setCheckins} />
      ) : (
        <Photos key={album ?? ''} album={album} />
      )}
    </Stack>
  );
}

export function TransportPage({ embedded = false }: { embedded?: boolean }) {
  const { t, lang } = useLanguage();
  const [params, setParams] = useSearchParams();
  const chosen = params.get('guest');
  const [trip, setTrip] = useState<JourneyEdit | null>(null);
  const rides = useLookupTravel();
  const [editing, setEditing] = useState<string | null>(null);
  const [seats, setSeats] = useState<number | string>(4);
  const [failure, setFailure] = useState(false);
  const [data, setData] = useState<{
    guests: TransportGuest[];
    travel: { guest_id: string; travel: string | null }[];
    answers: Rsvp[];
  } | null>(null);
  const { isUnlocked, requestUnlock } = useEditMode();
  const load = useCallback(async (active: () => boolean) => {
    const [g, t, r] = await Promise.all([
      fetchAll((from, to) =>
        supabase.from('guests').select('id,name,persons,needs_lift,arrive_on,leave_on').order('id').range(from, to),
      ),
      supabase
        .from('invite_responses')
        .select('guest_id, travel, submitted_at')
        .neq('status', 'dismissed')
        .not('travel', 'is', null)
        .order('submitted_at', { ascending: false }),
      fetchAll((from, to) => supabase.from('guest_rsvps').select('guest_id,event_date,coming,declined').order('id').range(from, to)),
    ]);
    if (!active()) return;
    const failed = firstError(g, t, r);
    setFailure(!!failed);
    if (failed) return;
    const seen = new Set<string>();
    setData({
      guests: (g.data ?? []) as TransportGuest[],
      travel: (t.data ?? []).filter((x) => !seen.has(x.guest_id) && seen.add(x.guest_id)),
      answers: (r.data ?? []) as Rsvp[],
    });
  }, []);
  useRealtime(['guests', 'invite_responses', 'guest_rsvps'], load, { immediate: true });
  if (failure || rides.failed)
    return (
      <Alert color="red" role="alert">
        {t(
          'Could not load rides. Check your connection.',
          'Rides load nahi hui. Connection check karein.',
          'यात्रा की जानकारी नहीं मिली। इंटरनेट जाँचें।',
        )}{' '}
        <Button
          size="md"
          onClick={() => {
            void load(() => true);
            void rides.reload();
          }}
        >
          {t('Try again', 'Phir koshish karein', 'फिर कोशिश करें')}
        </Button>
      </Alert>
    );
  if (!data || !rides.travel) return <PageSkeleton cards={2} />;
  const { guests, answers, travel } = data;
  const { pickups, journeys } = rides.travel;
  const forecast = passengerForecast(guests, answers);
  const { days, undated } = arrivalsByDay(forecast, travel, Number(seats) || 4, pickups, journeys);
  const departures = departuresByDay(forecast, pickups, journeys);
  const editGuest = guests.find((g) => g.id === editing);
  const selected = guests.find((g) => g.id === chosen);
  const ride = pickups.find((p) => p.guest_id === chosen);
  const date = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  const missing = t('Not set', 'Tay nahi', 'तय नहीं');
  const edit = (id: string, name: string, exists: boolean) => {
    const label = exists ? t('Edit transport', 'Gaadi badlein', 'गाड़ी बदलें') : t('Add transport', 'Gaadi jodein', 'गाड़ी जोड़ें');
    return (
      <Button
        size="md"
        mih={48}
        variant={chosen === id ? 'filled' : 'light'}
        aria-label={label + ' · ' + name}
        onClick={() => requestUnlock(() => setEditing(id))}
      >
        {label}
      </Button>
    );
  };
  const changeTrip = (j: Journey) => {
    const g = guests.find((x) => x.id === j.guest_id);
    return (
      <Group>
        {j.driver_phone && /^\+?[0-9]{7,15}$/.test(j.driver_phone) && (
          <Button component="a" variant="light" href={'tel:' + j.driver_phone} mih={48}>
            {t('Call driver', 'Driver ko call karein', 'ड्राइवर को कॉल करें')} · {j.driver_phone}
          </Button>
        )}
        {g && (
          <Button
            size="md"
            variant="light"
            aria-label={t('Edit journey', 'Safar badlein', 'यात्रा बदलें') + ' · ' + g.name + ' · ' + j.group_name}
            onClick={() => requestUnlock(() => setTrip({ guest: g, direction: j.direction, row: j }))}
          >
            {t('Edit journey', 'Safar badlein', 'यात्रा बदलें')}
          </Button>
        )}
      </Group>
    );
  };
  const arrive = t('Arrivals', 'Aana', 'आगमन');
  const leave = t('Departures', 'Jaana', 'वापसी');
  const mode = (m: Pickup['mode']) =>
    m
      ? t(
          MODE_LABEL[m],
          m === 'car' ? 'Apni gaadi' : MODE_LABEL[m],
          { train: 'ट्रेन', flight: 'विमान', car: 'अपनी गाड़ी', bus: 'बस', other: 'अन्य' }[m],
        )
      : null;
  return (
    <Stack gap="md" style={{ overflowWrap: 'anywhere' }}>
      {!embedded && (
        <PageHeader
          title={t('Transport', 'Gaadi', 'गाड़ी')}
          subtitle={t(
            'Find a guest to check or update a pickup or drop-off.',
            'Guest ka naam dhoondhein aur pickup ya drop dekhein ya badlein.',
            'मेहमान खोजें और आने-जाने की गाड़ी देखें या बदलें।',
          )}
        />
      )}
      <Paper withBorder radius="lg" p="md">
        <Stack gap="sm">
          <Select
            size="md"
            searchable
            clearable
            rightSectionWidth={48}
            label={t('Find a household', 'Parivaar dhoondhein', 'परिवार खोजें')}
            placeholder={t('Search for a guest', 'Naam likhein', 'नाम लिखें')}
            nothingFoundMessage={t('No matching guest', 'Naam nahi mila', 'नाम नहीं मिला')}
            clearButtonProps={{ size: 'xl', 'aria-label': t('Clear search', 'Naam hatayein', 'खोज हटाएँ') }}
            value={selected?.id ?? null}
            onChange={(v) =>
              setParams(
                (prev) => {
                  if (v) prev.set('guest', v);
                  else prev.delete('guest');
                  return prev;
                },
                { replace: true },
              )
            }
            data={guests.map((g) => ({ value: g.id, label: g.name + ' · ' + g.persons + ' ' + t('people', 'log', 'लोग') }))}
          />
          {selected && (
            <Stack gap={6}>
              <Text fw={600} size="lg">
                {selected.name}
              </Text>
              {(['arrival', 'departure'] as const).map((direction) => {
                const arrival = direction === 'arrival';
                const rows = activeJourneys(journeys, selected.id, direction);
                const count = rows.reduce((sum, j) => sum + j.passengers, 0);
                const when = arrival ? ride?.journey_date || selected.arrive_on : selected.leave_on;
                const driver = arrival ? ride?.driver : ride?.dropoff_driver;
                const car = arrival ? ride?.vehicle : ride?.dropoff_vehicle;
                return (
                  <Stack gap="xs" key={direction} py="xs" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
                    <Text fw={600}>{arrival ? arrive : leave}</Text>
                    {rows.length ? (
                      <>
                        <Text>
                          {t('Passengers planned', 'Safar ke liye log', 'यात्रा में शामिल लोग')} · {count} / {selected.persons}
                        </Text>
                        {rows.map((j) => (
                          <Stack key={j.id} gap={5}>
                            <Text fw={600}>
                              {j.group_name} ({j.passengers}) · {date(j.journey_date)} · {timeLabel(j.journey_time) || missing}
                            </Text>
                            <Text>{[mode(j.mode), j.ref, j.place].filter(Boolean).join(' · ')}</Text>
                            {j.needs_ride && (
                              <Text>
                                {j.driver || missing} {j.vehicle} {j.done && '✓'}
                              </Text>
                            )}
                            {changeTrip(j)}
                          </Stack>
                        ))}
                      </>
                    ) : (
                      <>
                        <Text>
                          {when ? date(when) : missing}{' '}
                          {[timeLabel(arrival ? ride?.arrive_at : ride?.departure_at), arrival ? ride?.place : ride?.dropoff_place]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                        {(arrival ? ride?.pickup : ride?.dropoff) && (
                          <Text>
                            {t('Driver', 'Driver', 'ड्राइवर')} · {driver || missing} {car}
                          </Text>
                        )}
                      </>
                    )}
                    {count < selected.persons && (
                      <Button variant="light" size="md" onClick={() => requestUnlock(() => setTrip({ guest: selected, direction }))}>
                        {arrival
                          ? t('Add arrival group', 'Aane ka group jodein', 'आने का समूह जोड़ें')
                          : t('Add departure group', 'Jaane ka group jodein', 'जाने का समूह जोड़ें')}
                      </Button>
                    )}
                  </Stack>
                );
              })}
              {journeys.some((j) => j.guest_id === selected.id) && (
                <Text size="sm">
                  {t(
                    'Group journeys take priority over household travel in that direction.',
                    'Group ka safar us taraf ke purane plan ki jagah dikhega.',
                    'समूह की यात्रा उसी दिशा की पुरानी योजना की जगह दिखेगी।',
                  )}
                </Text>
              )}
              {edit(selected.id, selected.name, !!ride)}
            </Stack>
          )}
        </Stack>
      </Paper>
      <Group grow>
        {[arrive, leave].map((label, i) => (
          <Button
            key={label}
            size="md"
            mih={48}
            px="xs"
            aria-pressed={!!i === (params.get('view') === 'departures')}
            variant={!!i === (params.get('view') === 'departures') ? 'filled' : 'light'}
            onClick={() =>
              setParams(
                (prev) => {
                  prev.set('view', i ? 'departures' : 'arrivals');
                  return prev;
                },
                { replace: true },
              )
            }
          >
            {label}
          </Button>
        ))}
      </Group>
      {params.get('view') !== 'departures' ? (
        <>
          <Text>
            {t('Families without arrival dates', 'Jinki aane ki tareekh nahi mili', 'जिनकी आने की तारीख नहीं मिली')} · {undated}
          </Text>
          {days.map((d) => (
            <Paper withBorder p="md" radius="lg" key={d.date}>
              <Stack gap="sm">
                <Title order={2} size="xl">
                  {date(d.date)}
                </Title>
                <Text>
                  {d.people} {t('arriving', 'aa rahe hain', 'लोग आ रहे हैं')} · {d.ridePeople}{' '}
                  {t('need pickup', 'ko pickup chahiye', 'को गाड़ी चाहिए')} ·{' '}
                  {t('Cars estimated', 'Gaadiyon ka andaaza', 'अनुमानित गाड़ियाँ')} {d.vehicles}
                </Text>
                {!!d.unassigned && (
                  <Text c="red">
                    {t('Driver needed', 'Driver chahiye', 'ड्राइवर चाहिए')} · {d.unassigned}
                  </Text>
                )}
                {!!d.ridePeople && (
                  <TextShare
                    title={arrive + ' ' + date(d.date)}
                    text={driverList(d, date(d.date), t)}
                    label={t('driver list', 'driver list', 'ड्राइवर सूची')}
                  />
                )}
                {d.households.map((h) => {
                  const p = h.pickup;
                  return (
                    <Stack
                      key={p?.journey?.id ?? h.id}
                      gap={5}
                      pt="xs"
                      style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
                    >
                      <Text fw={600}>
                        {timeLabel(p?.arrive_at) || missing} · {h.name} ({h.persons})
                      </Text>
                      <Text>{[mode(p?.mode ?? null), p?.ref, p?.place].filter(Boolean).join(' · ')}</Text>
                      {p?.venue_checkin_at && (
                        <Text>
                          {t('Hotel check-in', 'Hotel check-in', 'होटल में प्रवेश')} · {timeLabel(p.venue_checkin_at)}
                        </Text>
                      )}
                      {h.stairs && <Text>{t('Needs a lift', 'Lift chahiye', 'लिफ़्ट चाहिए')}</Text>}
                      {h.needsRide && (
                        <Text>
                          {p?.done ? t('Picked up', 'Pickup ho gaya', 'ले लिया गया') : t('Pickup', 'Pickup', 'लेने जाना है')} ·{' '}
                          {p?.driver || missing} {p?.vehicle}
                        </Text>
                      )}
                      {p?.notes && <Text>{p.notes}</Text>}
                      {h.travel && (
                        <Text>
                          {t('Reply', 'Jawaab', 'उत्तर')} · {h.travel}
                        </Text>
                      )}
                      {p?.journey ? changeTrip(p.journey) : <Group>{edit(h.id, h.name, !!p)}</Group>}
                    </Stack>
                  );
                })}
              </Stack>
            </Paper>
          ))}
          {!days.length && (
            <Text>
              {t(
                'No arrivals scheduled yet. Search above to add one.',
                'Abhi koi arrival nahi hai. Upar naam dhoondhein.',
                'अभी कोई आगमन तय नहीं है। ऊपर नाम खोजें।',
              )}
            </Text>
          )}
          <NumberInput
            size="md"
            label={t('People per vehicle', 'Ek gaadi mein log', 'प्रति गाड़ी यात्री')}
            min={1}
            max={60}
            allowDecimal={false}
            value={seats}
            onChange={setSeats}
          />
        </>
      ) : (
        <>
          {!departures.length && (
            <Text>{t('No departure dates yet.', 'Jaane ki tareekh abhi nahi mili.', 'वापसी की तारीख अभी नहीं मिली।')}</Text>
          )}
          {departures.map((d) => (
            <Paper key={d.date} withBorder p="md" radius="lg">
              <Stack gap="sm">
                <Title order={2} size="xl">
                  {date(d.date)}
                </Title>
                {d.rows.some((r) => r.pickup?.dropoff) && (
                  <TextShare
                    title={leave + ' ' + date(d.date)}
                    text={departureList(d, date(d.date), t)}
                    label={t('drop-off list', 'drop list', 'वापसी सूची')}
                  />
                )}
                {d.rows.map(({ guest, pickup: p }) => (
                  <Stack
                    key={p?.journey?.id ?? guest.id}
                    gap={5}
                    pt="xs"
                    style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
                  >
                    <Text fw={600}>
                      {guest.name} ({guest.persons})
                    </Text>
                    <Text>
                      {t('Hotel checkout', 'Hotel checkout', 'होटल से निकलना')} · {timeLabel(p?.venue_checkout_at) || missing}
                    </Text>
                    <Text>
                      {leave} · {timeLabel(p?.departure_at) || missing}
                    </Text>
                    {p?.dropoff && (
                      <Text>
                        {p.dropoff_place || missing} · {p.dropoff_driver || missing} {p.dropoff_vehicle}
                      </Text>
                    )}
                    {p?.journey && <Text>{[mode(p.mode), p.ref, p.notes, p.done ? '✓' : ''].filter(Boolean).join(' · ')}</Text>}
                    {p?.journey ? changeTrip(p.journey) : <Group>{edit(guest.id, guest.name, !!p)}</Group>}
                  </Stack>
                ))}
              </Stack>
            </Paper>
          ))}
        </>
      )}
      <Text size="sm">
        {t(
          'Estimates use passenger counts, then confirmed attendance, then family size. Check both trips before booking.',
          'Ginti ke liye pehle passengers, phir confirmed guests, phir poora parivaar. Booking se pehle dono safar check karein.',
          'अनुमान में पहले यात्रियों की संख्या, फिर पक्के मेहमान और फिर परिवार की संख्या ली जाती है। बुकिंग से पहले दोनों यात्राएँ जाँचें।',
        )}
      </Text>
      {trip && isUnlocked && (
        <JourneyEditor edit={trip} journeys={journeys} close={() => setTrip(null)} saved={() => void rides.reload()} />
      )}
      {editGuest && isUnlocked && (
        <PickupEditor
          guest={editGuest}
          pickup={pickups.find((p) => p.guest_id === editGuest.id) ?? null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void load(() => true);
            void rides.reload();
          }}
        />
      )}
    </Stack>
  );
}
function CheckIn({
  guests,
  fns,
  rsvps,
  checkins,
  setCheckins,
}: {
  guests: TransportGuest[];
  fns: Fn[];
  rsvps: Rsvp[];
  checkins: Checkin[];
  setCheckins: (c: Checkin[]) => void;
}) {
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
      const { error } = await supabase
        .from('guest_checkins')
        .upsert(
          { ...w, checked_by: profile?.id ?? null, checked_at: new Date().toISOString() },
          { onConflict: 'guest_id,event_date' },
        );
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
    const up = () => {
      setOnline(true);
      void sync();
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    void sync();
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [sync]);

  if (!fn) return <EmptyState icon="functions" title="No functions yet" hint="Functions with guests appear here." />;

  const date = fn.event_date;
  const arrived = new Map(checkins.filter((c) => c.event_date === date).map((c) => [c.guest_id, c.people]));
  const name = new Map(guests.map((g) => [g.id, g.name]));
  const expected = rsvps
    .filter((r) => r.event_date === date && name.has(r.guest_id))
    .map((r) => ({ id: r.guest_id, name: name.get(r.guest_id)!, coming: r.coming }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const shown = expected.filter((h) => h.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const inPeople = expected.reduce((s, h) => s + (arrived.get(h.id) ?? 0), 0);
  const allPeople = expected.reduce((s, h) => s + h.coming, 0);

  function toggle(id: string, people: number) {
    const w: CheckinWrite = { guest_id: id, event_date: date, people };
    setCheckins([
      ...checkins.filter((c) => !(c.guest_id === id && c.event_date === date)),
      ...(people > 0 ? [w] : [{ ...w, people: 0 }]),
    ]);
    const next = enqueue(queueRef.current, w);
    saveQueue(next);
    setQueued(next);
    queueRef.current = next;
    void sync().then(() => {
      if (!navigator.onLine)
        notifications.show({ color: 'orange', message: 'No signal: saved on this phone and will sync when you are back online.' });
    });
  }

  return (
    <Stack gap="md">
      <FunctionPicker days={days} value={fn.id} onChange={setFnId} />
      <Group justify="space-between">
        <Text fw={600}>
          {inPeople} of {allPeople} people in
        </Text>
        {queued.length > 0 ? (
          <Badge color="orange" variant="light">
            {queued.length} waiting to sync{online ? '' : ' (offline)'}
          </Badge>
        ) : (
          <Badge color="teal" variant="light">
            All synced
          </Badge>
        )}
      </Group>
      <TextInput
        aria-label="Find a household"
        placeholder="Find a household"
        value={filter}
        onChange={(e) => setFilter(e.currentTarget.value)}
      />
      {expected.length === 0 ? (
        <EmptyState
          compact
          icon="guests"
          title="Nobody is marked coming on this day"
          hint="Households whose RSVP says coming for this date are listed here."
        />
      ) : (
        <Stack gap={4}>
          {shown.map((h) => {
            const here = arrived.get(h.id) ?? 0;
            return (
              <Paper key={h.id} withBorder p="sm">
                <Group justify="space-between" wrap="nowrap">
                  <Checkbox
                    size="md"
                    checked={here > 0}
                    onChange={(e) => toggle(h.id, e.currentTarget.checked ? h.coming : 0)}
                    label={`${h.name} (${h.coming})`}
                    styles={{ label: { overflowWrap: 'anywhere' } }}
                  />
                  {here > 0 && (
                    <NumberInput
                      size="xs"
                      w={70}
                      min={1}
                      max={h.coming}
                      value={here}
                      onChange={(v) => Number(v) >= 1 && toggle(h.id, Math.min(h.coming, Number(v)))}
                      aria-label="People who arrived"
                    />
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
    <SegmentedControl
      aria-label="Function day"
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
    import('qrcode')
      .then((m) => m.toDataURL(album, { width: 480, margin: 2 }))
      .then((u) => alive && setQr(u))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [album]);

  async function save() {
    const url = draft.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) {
      notifications.show({ color: 'red', title: 'Not a link', message: 'Paste the album link, starting with https://' });
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('invite_settings')
      .update({ photo_album_url: url || null })
      .eq('id', true);
    setSaving(false);
    notifications.show(
      error
        ? { color: 'red', title: 'Not saved', message: error.message }
        : { color: 'teal', message: url ? 'Album link saved.' : 'Album link removed.' },
    );
  }

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Make one shared Google Photos or Drive album that anyone with the link can add to, then paste its link here. The QR code opens
        it, so guests can scan it at the venue. Print it or show it on a phone.
      </Text>
      <Group align="flex-end" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }}
          label="Album link"
          placeholder="https://photos.app.goo.gl/…"
          value={draft}
          onChange={(e) => setDraft(e.currentTarget.value)}
        />
        <EditButton onClick={save} loading={saving}>
          Save
        </EditButton>
      </Group>
      {qr ? (
        <Paper withBorder p="md" style={{ textAlign: 'center' }}>
          <img
            src={qr}
            alt="QR code for the shared photo album"
            width={240}
            height={240}
            style={{ maxWidth: '100%', height: 'auto' }}
          />
          <Text size="sm" mt="xs">
            Scan to add and see photos from the wedding
          </Text>
        </Paper>
      ) : (
        <EmptyState compact icon="camera" title="No album yet" hint="Paste the album link above and the QR code appears." />
      )}
      <Button variant="light" onClick={() => window.print()} disabled={!qr}>
        Print
      </Button>
    </Stack>
  );
}
