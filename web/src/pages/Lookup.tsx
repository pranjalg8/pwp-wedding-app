import { CheckinLink } from '../components/CheckinLink';
import { GuestTravel } from '../components/GuestTravel';
import { useLookupTravel } from '../hooks/useLookupTravel';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Button, Group, NativeSelect, Paper, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useLanguage } from '../hooks/useLanguage';
import { useProfile } from '../hooks/useProfile';
import { useStay } from '../hooks/useStay';
import { useRoomBoard } from '../hooks/useRoomBoard';
import { useGuestInvites } from '../hooks/useGuestInvites';
import { useRealtime } from '../hooks/useRealtime';
import { fetchAll } from '../lib/fetchAll';
import { lookupIndex, lookupMatches } from '../lib/lookup';
import { readiness } from '../lib/readiness';
import { supabase } from '../lib/supabase';
import type { Guest } from '../components/GuestEditor';
import type { GuestContact } from '../components/HouseholdList';
import { PageHeader } from '../components/PageHeader';

const PAGE = 12;

export function Lookup({ rooms = false }: { rooms?: boolean }) {
  const { t, lang } = useLanguage();
  const family = useProfile().profile?.role === 'family';
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const date = params.get('date') || '';
  const hotel = params.get('hotel') || '';
  const id = params.get('guest') || '';
  const page = Math.max(1, parseInt(params.get('page') || '', 10) || 1);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (key === 'q') next.delete('guest');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const stay = useStay(),
    board = useRoomBoard(),
    attendance = useGuestInvites();
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [contacts, setContacts] = useState<GuestContact[]>([]);
  const [failed, setFailed] = useState(false);
  async function load(active = () => true) {
    const [g, c] = await Promise.all([
      fetchAll((a, b) => supabase.from('guests').select('*').order('name').order('id').range(a, b)),
      fetchAll((a, b) => supabase.from('guest_contacts').select('id, guest_id, person, kind, value, rank').order('id').range(a, b)),
    ]);
    if (!active()) return;
    setFailed(!!(g.error || c.error));
    if (!g.error && !c.error) {
      setGuests(g.data as Guest[]);
      setContacts(c.data as GuestContact[]);
    }
  }
  useRealtime(['guests', 'guest_contacts'], load, { immediate: true });
  const { travel, failed: travelFailed, reload: retryTravel } = useLookupTravel();
  const records = useMemo(
    () =>
      readiness(
        guests || [],
        attendance.invites,
        stay.sites,
        stay.nights,
        board.rooms,
        board.roomStays,
        travel?.pickups ?? [],
        travel?.journeys ?? [],
      ).map((p) => ({
        ...p,
        index: lookupIndex(p.g, contacts, p.trips),
      })),
    [guests, attendance.invites, stay.sites, stay.nights, board.rooms, board.roomStays, contacts, travel],
  );
  const nights = [...new Set([...stay.nights.map((n) => n.night), ...records.flatMap((r) => r.days.map((d) => d.date))])].sort();
  const fmt = (iso: string) =>
    new Date(iso + 'T12:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      weekday: 'short',
    });
  const loading = !guests || !board.loaded || !stay.loaded || !attendance.loaded;
  const error = failed || attendance.loadError || board.loadError || stay.loadError;
  const unavailable = family && !stay.sites.length && !board.rooms.length;
  const results = records
    .filter((r) => (!id || r.g.id === id) && lookupMatches(r.index, query))
    .map((r) => ({
      ...r,
      days: r.days.filter((d) => !rooms || ((!date || date === d.date) && (!hotel || d.board.some((a) => a.site?.id === hotel)))),
    }))
    .filter((r) => !rooms || r.days.length || (!date && !hotel && (query || id || r.roomGap)));
  const show = results.slice(0, page * PAGE);
  const clear = () => setParams({}, { replace: true });
  const unknown = t('Room list unavailable', 'Kamron ki list nahi mili', 'कमरों की सूची उपलब्ध नहीं है');
  return (
    <Stack gap="md" style={{ overflowWrap: 'anywhere' }}>
      <PageHeader title={rooms ? t('Rooms', 'Kamre', 'कमरे') : t('Find a guest', 'Mehmaan dhoondhein', 'मेहमान खोजें')} />
      <TextInput
        type="search"
        size="md"
        label={t('Name, nickname, phone or city', 'Naam, ghar ka naam, phone ya shehar', 'नाम, घर का नाम, फ़ोन या शहर')}
        value={query}
        onChange={(e) => update('q', e.currentTarget.value)}
      />
      {rooms && (
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <NativeSelect
            size="md"
            label={t('Night of stay', 'Raat', 'ठहरने की रात')}
            value={date}
            onChange={(e) => update('date', e.currentTarget.value)}
            data={[
              { value: '', label: t('All nights', 'Saari raatein', 'सभी रातें') },
              ...nights.map((d) => ({ value: d, label: fmt(d) })),
            ]}
          />
          <NativeSelect
            size="md"
            label={t('Assigned hotel', 'Kaunsa hotel', 'आवंटित होटल')}
            value={hotel}
            onChange={(e) => update('hotel', e.currentTarget.value)}
            data={[
              { value: '', label: t('All hotels', 'Saare hotel', 'सभी होटल') },
              ...stay.sites.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
        </SimpleGrid>
      )}
      <Group gap="xs">
        {(id || query || date || hotel) && (
          <Button variant="default" size="md" onClick={clear}>
            {t('Clear search and filters', 'Sab hataayein', 'खोज और फ़िल्टर हटाएँ')}
          </Button>
        )}
        {rooms && !family && (
          <Button component={Link} to="/guests?tab=rooms&view=board" size="md" variant="light">
            {t('Assign rooms', 'Kamre baantein', 'कमरे बाँटें')}
          </Button>
        )}
        {rooms && (
          <Button
            component={Link}
            to={'/guests?tab=rooms&view=papa' + (date ? '&date=' + encodeURIComponent(date) : '')}
            size="md"
            variant="light"
          >
            {t('Papa’s plan', 'Papa ka plan', 'पापा की योजना')}
          </Button>
        )}
      </Group>
      {travelFailed && (
        <Alert color="orange" role="alert">
          <Stack>
            {t('Travel details unavailable.', 'Gaadi ki jaankari nahi mili.', 'गाड़ी की जानकारी नहीं मिली।')}
            <Button variant="default" onClick={() => void retryTravel()}>
              {t('Try again', 'Phir koshish karein', 'फिर कोशिश करें')}
            </Button>
          </Stack>
        </Alert>
      )}
      {error ? (
        <Alert color="red" role="alert">
          <Stack>
            {t('Could not load the latest list.', 'Nayi list nahi mili.', 'नई सूची नहीं मिली।')}
            <Button
              variant="default"
              onClick={() => {
                void load();
                void stay.reload();
                void board.reload();
                void attendance.reload();
              }}
            >
              {t('Try again', 'Phir koshish karein', 'फिर कोशिश करें')}
            </Button>
          </Stack>
        </Alert>
      ) : loading ? (
        <Text role="status">{t('Loading…', 'List aa rahi hai…', 'सूची आ रही है…')}</Text>
      ) : rooms && unavailable ? (
        <Alert>{unknown}</Alert>
      ) : (
        <>
          <Text role="status" fw={600}>
            {t('Families found', 'Parivaar mile', 'परिवार मिले')} · {results.length}
          </Text>
          {!show.length && (
            <Paper withBorder p="md">
              <Stack>
                <Text>
                  {t(
                    'Try a shorter name or the last four phone digits.',
                    'Chhota naam ya phone ke aakhri 4 ank daalein.',
                    'छोटा नाम या फ़ोन के आखिरी ४ अंक डालें।',
                  )}
                </Text>
                <Button variant="light" component={Link} to={rooms ? '/find' : '/guests?tab=households'}>
                  {t('All guests', 'Sabhi mehmaan', 'सभी मेहमान')}
                </Button>
              </Stack>
            </Paper>
          )}
          {show.map((r) => (
            <Paper key={r.g.id} component="article" withBorder radius="lg" p="md">
              <Stack gap="xs">
                <Title order={2} size="h3">
                  {r.g.name}
                </Title>
                <Text>{[r.g.location, r.g.list_group, r.g.family_members].filter(Boolean).join(' · ')}</Text>
                {!rooms &&
                  contacts
                    .filter((c) => c.guest_id === r.g.id && c.kind === 'phone')
                    .map((c) => (
                      <a
                        key={c.id}
                        style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
                        href={'tel:' + c.value.replace(/[^\d+]/g, '')}
                      >
                        {t('Call', 'Phone karein', 'फ़ोन करें')} {c.person} · {c.value}
                      </a>
                    ))}
                {!rooms &&
                  r.rows.map((i) => (
                    <Stack key={i.id} gap={4}>
                      <Text>
                        {fmt(i.event_date)} · {i.coming} {t('coming', 'aa rahe hain', 'आ रहे हैं')} · {i.maybe}{' '}
                        {t('maybe', 'shayad', 'शायद')} · {i.declined} {t('declined', 'nahi aayenge', 'नहीं आएँगे')} ·{' '}
                        {r.g.persons - i.coming - i.maybe - i.declined} {t('pending', 'baaki', 'जवाब बाकी')}
                      </Text>
                      <CheckinLink date={i.event_date} guestId={r.g.id} name={r.g.name} />
                    </Stack>
                  ))}
                {!rooms && travel && <GuestTravel guestId={r.g.id} trips={r.trips} />}
                {unavailable ? (
                  <Text>{unknown}</Text>
                ) : r.days.length ? (
                  r.days.map((d) => (
                    <Paper key={d.date} p="sm" withBorder>
                      <Text fw={600}>
                        {fmt(d.date)} · {t('night', 'raat', 'रात')}
                      </Text>
                      {d.board.map((a) => (
                        <Text key={a.room.id} fw={600}>
                          {a.site?.name || unknown} · {t('Room', 'Kamra', 'कमरा')} {a.room.label} · {a.people}{' '}
                          {t(a.people === 1 ? 'person' : 'people', 'log', 'लोग')}{' '}
                          {a.shared ? t('· Shared', '· Saath mein', '· साझा') : ''}
                        </Text>
                      ))}
                      {!d.board.length && <Text>{t('No room assigned', 'Kamra abhi nahi mila', 'कमरा अभी नहीं मिला')}</Text>}
                      {(d.gap || d.board.some((a) => a.issue)) && (
                        <Text fw={600}>{t('Check room capacity and dates', 'Jagah aur tareekh jaanchein', 'जगह और तारीख जाँचें')}</Text>
                      )}
                      {!rooms && (
                        <Button size="md" component={Link} variant="subtle" to={'/rooms?guest=' + r.g.id + '&date=' + d.date}>
                          {t('See rooms', 'Kamre dekhein', 'कमरे देखें')} · {fmt(d.date)}
                        </Button>
                      )}
                      {d.reference && (
                        <Text>
                          {t('Papa’s proposal', 'Papa ka sujhaav', 'पापा का सुझाव')} · {d.reference}
                        </Text>
                      )}
                    </Paper>
                  ))
                ) : (
                  <Text>{t('No stay recorded', 'Stay ki jaankari nahi hai', 'ठहरने की जानकारी नहीं है')}</Text>
                )}
                {rooms && travel && (
                  <details>
                    <summary style={{ cursor: 'pointer', minHeight: 44, paddingBlock: 10, fontWeight: 600 }}>
                      {t('Journey details', 'Safar ki jaankari', 'यात्रा की जानकारी')}
                    </summary>
                    <GuestTravel guestId={r.g.id} trips={r.trips} />
                  </details>
                )}
                <Group gap="xs">
                  <Button size="md" variant="light" component={Link} to={'/transport?guest=' + r.g.id}>
                    {t('Transport', 'Gaadi', 'गाड़ी')}
                  </Button>
                  <Button size="md" variant="default" component={Link} to={(rooms ? '/find' : '/rooms') + '?guest=' + r.g.id}>
                    {rooms ? t('Guest details', 'Mehmaan ki jaankari', 'मेहमान की जानकारी') : t('Rooms', 'Kamre', 'कमरे')}
                  </Button>
                  {!rooms && (
                    <Button size="md" variant="default" component={Link} to={'/guests?guest=' + r.g.id}>
                      {t('Attendance', 'Haazri', 'उपस्थिति')}
                    </Button>
                  )}
                </Group>
              </Stack>
            </Paper>
          ))}
          {show.length < results.length && (
            <Button size="md" onClick={() => update('page', String(page + 1))}>
              {t('Show more', 'Aur dekhein', 'और देखें')}
            </Button>
          )}
        </>
      )}
    </Stack>
  );
}
