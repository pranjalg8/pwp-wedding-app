import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Collapse, Group, Indicator, Menu, Paper, Select, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { PageHeader } from '../components/PageHeader';
import { FilterChips } from '../components/FilterChips';
import { Icon } from '../components/Icon';
import { useProfile } from '../hooks/useProfile';
import { LoadError } from '../components/PageSkeleton';
import { useEditMode } from '../hooks/useEditMode';
import { EditButton } from '../components/EditButton';
import { GuestEditor, type Guest } from '../components/GuestEditor';
import { useGuestInvites } from '../hooks/useGuestInvites';
import { BulkAnswerModal, BulkInviteModal, RsvpEditor } from '../components/RsvpEditor';
import { restoreInvites, type InviteSnapshot } from '../lib/rsvpRestore';
import { DroppedGuests } from '../components/DroppedGuests';
import { UndoMessage } from '../components/UndoMessage';
import { RoomCeiling } from '../components/RoomCeiling';
import { RoomForecast } from '../components/RoomForecast';
import { RoomBoard } from '../components/RoomBoard';
import { PapaAllocation } from '../components/PapaAllocation';
import { RoomingList } from '../components/RoomingList';
import { useRoomBoard } from '../hooks/useRoomBoard';
import { useInviteReplies } from '../hooks/useInviteReplies';
import { InviteReplies } from '../components/InviteReplies';
import { latestNew } from '../lib/replies';
import { FOOD_LABEL } from '../lib/food';
import { GuestsOverview } from '../components/GuestsOverview';
import { HouseholdList, type GuestContact } from '../components/HouseholdList';
import { useStay } from '../hooks/useStay';
import { daysFromFunctions, splitOf } from '../lib/rsvp';
import { Readiness } from '../components/Readiness';
import { useLookupTravel } from '../hooks/useLookupTravel';
import { readiness } from '../lib/readiness';
import { STATUS_LABEL, countByStatus, type HouseholdStatus } from '../lib/guestStatus';
import { confirmDanger } from '../lib/confirm';
import { useRealtime } from '../hooks/useRealtime';
import { fetchAll } from '../lib/fetchAll';
import { lookupIndex, lookupMatches } from '../lib/lookup';
import { useHinglish, useLanguage } from '../hooks/useLanguage';
import { InviteTracker } from '../components/InviteTracker';
import { useInviteSends } from '../hooks/useInviteSends';
import { defaultOwner, trackHousehold } from '../lib/invites';

type FunctionRef = { name: string; event_date: string; family_only: boolean };
type Tab = 'overview' | 'households' | 'invites' | 'rooms' | 'replies' | 'dropped';
type ListView = 'all' | 'not_invited' | 'to_send' | 'waiting' | 'answered';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// The Guests page is three views instead of one long page: Overview (what needs you, replies, each day), Households
// (the list, with each household's answers and room) and Rooms (who sleeps where). Dropped households are one click
// away in the More menu.
export function Guests() {
  const say = useHinglish();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { isUnlocked, requestUnlock } = useEditMode();
  const family = useProfile().profile?.role === 'family';
  const [params, setParams] = useSearchParams();
  const tab: Tab =
    (['overview', 'households', 'invites', 'rooms', 'replies', 'dropped'] as const).find((t) => t === params.get('tab')) ?? 'overview';
  const setTab = (next: Tab) => {
    if (next === 'rooms') return navigate('/rooms');
    if (next !== tab) setParams(next === 'overview' ? {} : { tab: next });
  };
  function applyFilter(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const [guests, setGuests] = useState<Guest[]>([]);
  const group = params.get('group') || 'all';
  const priority = params.get('priority');
  const query = params.get('q') || '';
  const view: ListView =
    (['all', 'not_invited', 'to_send', 'waiting', 'answered'] as const).find((v) => v === params.get('status')) ?? 'all';
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState<Guest | null | 'new'>(null);
  const [error, setError] = useState<string | null>(null);
  const [fnRows, setFnRows] = useState<FunctionRef[]>([]);
  const [rsvpFor, setRsvpFor] = useState<Guest | null>(null);
  const [bulk, setBulk] = useState(false);
  const [bulkAnswer, setBulkAnswer] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [droppedCount, setDroppedCount] = useState(0);
  const [contacts, setContacts] = useState<GuestContact[]>([]);
  const { invites, totals, loaded: invitesLoaded, loadError: invitesError, reload: reloadInvites } = useGuestInvites();
  const { sites, nights, loaded: stayLoaded, loadError: stayError, reload: reloadStay } = useStay();
  const { rooms: stayRooms, roomStays, loaded: roomsLoaded, loadError: roomsError, reload: reloadRoomBoard } = useRoomBoard();
  const inviteReplies = useInviteReplies();
  const inviteSends = useInviteSends();
  const repliesToReview = useMemo(() => latestNew(inviteReplies.replies).length, [inviteReplies.replies]);
  const roomsView = family ? 'papa' : ((['plan', 'board', 'list', 'papa'] as const).find((v) => v === params.get('view')) ?? 'plan');
  const days = useMemo(() => daysFromFunctions(fnRows), [fnRows]);

  async function loadFunctions(isActive: () => boolean = () => true) {
    const { data } = await supabase.from('wedding_functions').select('name, event_date, family_only').order('sort_order');
    if (isActive()) setFnRows((data ?? []) as FunctionRef[]);
  }

  async function loadContacts(isActive: () => boolean = () => true) {
    const { data } = await fetchAll((from, to) =>
      supabase.from('guest_contacts').select('id, guest_id, person, kind, value, rank').order('id').range(from, to),
    );
    if (isActive()) setContacts((data ?? []) as GuestContact[]);
  }

  // The list and the dropped count load side by side; a reply after the page has gone is dropped.
  async function load(isActive: () => boolean = () => true) {
    const [g, d] = await Promise.all([
      fetchAll((from, to) => supabase.from('guests').select('*').order('sort_order').order('id').range(from, to)),
      supabase.from('guests_dropped').select('id', { count: 'exact', head: true }),
    ]);
    if (!isActive()) return;
    if (g.error) setError(g.error.message);
    else setGuests((g.data ?? []) as Guest[]);
    setDroppedCount(d.count ?? 0);
  }

  useRealtime(['guests'], load, { immediate: true });
  useRealtime(['guest_contacts'], loadContacts, { immediate: true });
  useRealtime(['wedding_functions'], loadFunctions, { immediate: true });

  async function remove(g: Guest) {
    const ok = await confirmDanger({
      title: say(`Remove ${g.name}?`, `${g.name} ko hataayein?`),
      message: say(
        `${g.name} (${g.persons} ${g.persons === 1 ? 'person' : 'people'}) will be taken off the guest list. This is recorded in the activity log.`,
        `${g.name} (${g.persons} log) ko mehmaanon ki list se hata denge. Yeh badlaav Activity mein dikhega.`,
      ),
      confirmLabel: say('Remove household', 'Parivaar hataayein'),
    });
    if (!ok) return;
    setError(null);
    const { error: err } = await supabase.from('guests').delete().eq('id', g.id);
    if (err) setError(err.message);
    else load();
  }

  const groups = useMemo(() => [...new Set(guests.map((g) => g.list_group).filter((x): x is string => !!x))], [guests]);
  // Whether an invite went out comes from the Invites tab, so both agree. Until those load, nobody is called unsent.
  const stages = useMemo(
    () =>
      inviteSends.loaded
        ? Object.fromEntries(guests.map((g) => [g.id, trackHousehold(g, inviteSends.sends, invites, inviteReplies.replies)]))
        : {},
    [guests, invites, inviteSends.loaded, inviteSends.sends, inviteReplies.replies],
  );
  const { counts, statusById } = useMemo(() => countByStatus(guests, invites, stages), [guests, invites, stages]);
  // Built once per contacts change rather than scanning every contact for every guest on every keystroke.
  const contactText = useMemo(() => new Map(guests.map((g) => [g.id, lookupIndex(g, contacts)])), [guests, contacts]);
  const deferredQuery = useDeferredValue(query);
  const answeredCount = counts.coming.households + counts.maybe.households + counts.declined.households;

  const visible = useMemo(
    () =>
      guests
        .filter((g) => {
          const s = statusById[g.id];
          return view === 'all' || (view === 'answered' ? s === 'coming' || s === 'maybe' || s === 'declined' : s === view);
        })
        .filter((g) => group === 'all' || g.list_group === group)
        .filter((g) => !priority || (priority === 'none' ? g.priority === null : String(g.priority) === priority))
        .filter((g) => lookupMatches(contactText.get(g.id)!, deferredQuery)),
    [guests, group, priority, deferredQuery, view, statusById, contactText],
  );

  const { travel, failed: ridesFailed, reload: retryTravel } = useLookupTravel();
  const profiles = useMemo(
    () => readiness(guests, invites, sites, nights, stayRooms, roomStays, travel?.pickups ?? [], travel?.journeys ?? []),
    [guests, invites, sites, nights, stayRooms, roomStays, travel],
  );
  const ready = roomsLoaded && stayLoaded && invitesLoaded && !roomsError && !stayError && !invitesError;
  const toPlace = ready ? profiles.filter((p) => p.roomGap).length : 0;

  const guestIds = new Set(guests.map((g) => g.id));
  const selectedIds = [...selected].filter((id) => guestIds.has(id));
  const selectedGuests = guests.filter((g) => selected.has(g.id));

  function goStatus(s: HouseholdStatus) {
    setParams({ tab: 'households', status: s === 'not_invited' || s === 'to_send' || s === 'waiting' ? s : 'answered' });
  }

  async function undoInvites(snapshot: InviteSnapshot) {
    const err = await restoreInvites(snapshot);
    notifications.hide('invites-changed');
    if (err) {
      setError(say(`Could not undo: ${err}`, `Waapas nahi hua · ${err}`));
      return;
    }
    await reloadInvites();
    notifications.show({
      message: say('Invites put back as they were.', 'Nyote pehle jaise kar diye.'),
      color: 'teal',
      autoClose: 4000,
    });
  }

  function invitesChanged(snapshot: InviteSnapshot, summary: string) {
    notifications.show({
      id: 'invites-changed',
      color: 'teal',
      autoClose: 20000,
      withCloseButton: true,
      title: say('Invites updated', 'Nyote update hue'),
      message: <UndoMessage text={`${summary}.`} onUndo={() => undoInvites(snapshot)} />,
    });
  }

  // One row per household with its answer for each day, for sharing with whoever books travel or food.
  function downloadCsv() {
    const q = (v: string | number) => {
      const text = typeof v === 'string' && /^\s*[=+@\-\t\r]/.test(v) ? "'" + v : String(v);
      return `"${text.replace(/"/g, '""')}"`;
    };
    const head = ['Household', 'Group', 'Where', 'People', 'Kids', 'Food', 'Rooms inside', 'Rooms outside'];
    for (const d of days) head.push(`${d.label} yes`, `${d.label} maybe`, `${d.label} no`, `${d.label} no reply`);
    const lines = [head.map(q).join(',')];
    for (const g of guests) {
      const cells: (string | number)[] = [
        g.name,
        g.list_group ?? '',
        g.location ?? '',
        g.persons,
        g.kids ?? 0,
        g.food ? FOOD_LABEL[g.food] : '',
        Number(g.rooms_inside),
        Number(g.rooms_outside),
      ];
      for (const d of days) {
        const inv = invites.find((i) => i.guest_id === g.id && i.event_date === d.date);
        if (!inv) cells.push('', '', '', '');
        else {
          const sp = splitOf({ ...inv, guests: { persons: g.persons } });
          cells.push(sp.coming, sp.maybe, sp.declined, sp.noReply);
        }
      }
      lines.push(cells.map(q).join(','));
    }
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'guest-rsvp-by-day.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const nextOrder = Math.max(0, ...guests.map((g) => g.sort_order)) + 1;
  const activeFilters = (group !== 'all' ? 1 : 0) + (priority ? 1 : 0);
  const people = sum(guests.map((g) => g.persons));

  // Keep the tab order stable across roles.
  const tabs: { value: Tab; label: string; badge?: string; hot?: boolean }[] = [
    { value: 'overview', label: t('Overview', 'Saar', 'सारांश') },
    { value: 'households', label: t('Households', 'Parivaar', 'परिवार'), badge: String(guests.length) },
    { value: 'invites', label: t('Invites', 'Nyote', 'न्योते') },
    {
      value: 'rooms',
      label: t('Rooms', 'Kamre', 'कमरे'),
      badge: toPlace > 0 ? `${toPlace} ${t('to check', 'jaanchen', 'जाँचें')}` : undefined,
      hot: toPlace > 0,
    },
    {
      value: 'replies',
      label: t('Replies', 'Jawaab', 'जवाब'),
      badge: repliesToReview > 0 ? `${repliesToReview} ${t('personal', 'personal link se', 'व्यक्तिगत लिंक से')}` : undefined,
      hot: repliesToReview > 0,
    },
  ];

  const views: { value: ListView; label: string; n: number }[] = [
    { value: 'all', label: t('Everyone', 'Sabhi', 'सभी'), n: guests.length },
    { value: 'not_invited', label: t(STATUS_LABEL.not_invited, 'Nyota nahi', 'न्योता नहीं'), n: counts.not_invited.households },
    { value: 'to_send', label: t(STATUS_LABEL.to_send, 'Bhejna hai', 'भेजना है'), n: counts.to_send.households },
    { value: 'waiting', label: t(STATUS_LABEL.waiting, 'Jawaab baaki', 'जवाब बाकी'), n: counts.waiting.households },
    { value: 'answered', label: t('Answered', 'Jawaab mila', 'जवाब मिला'), n: answeredCount },
  ];

  return (
    <Stack gap="lg">
      <PageHeader
        title={t('Guests', 'Mehmaan', 'मेहमान')}
        subtitle={`${guests.length} ${t('families', 'parivaar', 'परिवार')} · ${people} ${t('people', 'log', 'लोग')}`}
      />
      {!(family && tab === 'invites') && (
        <Group gap="xs" wrap="wrap" style={{ minWidth: 0, maxWidth: '100%' }}>
          <Button component={Link} to="/find" variant="light" leftSection={<Icon name="search" />}>
            {t('Find a guest', 'Mehmaan dhoondhein', 'मेहमान खोजें')}
          </Button>
          <Menu position="bottom-end" shadow="md">
            <Menu.Target>
              <Button variant="default" rightSection={<Icon name="down" size={16} />}>
                {t('More', 'Aur', 'और')}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item onClick={downloadCsv} disabled={guests.length === 0}>
                {t('Download RSVP CSV', 'Jawaab download karein', 'जवाब डाउनलोड करें')}
              </Menu.Item>
              <Menu.Item onClick={() => setTab('dropped')}>
                {t('Dropped from earlier list', 'Hataaye gaye naam', 'हटाए गए नाम')} ({droppedCount})
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <EditButton onClick={() => setEditing('new')}>{t('Add household', 'Parivaar jodein', 'परिवार जोड़ें')}</EditButton>
        </Group>
      )}

      {(invitesError || stayError || inviteReplies.loadError || inviteSends.loadError) && (
        <LoadError
          message={(invitesError ?? stayError ?? inviteReplies.loadError ?? inviteSends.loadError) as string}
          onRetry={() => {
            void reloadInvites();
            void reloadStay();
            void inviteReplies.reload();
            void inviteSends.reload();
          }}
        />
      )}
      {error && (
        <Alert color="red" withCloseButton onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {tab === 'dropped' ? (
        <Stack gap="md">
          <Group>
            <Button variant="subtle" onClick={() => setTab('households')}>
              {t('Back to guests', 'Mehmaan par lautein', 'मेहमान पर लौटें')}
            </Button>
          </Group>
          <DroppedGuests onChanged={() => void load()} />
        </Stack>
      ) : (
        <>
          <nav className="page-tabs" data-family={family || undefined} aria-label={t('Guest views', 'Mehmaan', 'मेहमान')}>
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                className="page-tab"
                aria-current={tab === t.value ? 'page' : undefined}
                onClick={() => setTab(t.value)}
              >
                {t.label}
                {t.badge && <span data-hot={t.hot || undefined}>{t.badge}</span>}
              </button>
            ))}
          </nav>

          {tab === 'overview' && (
            <>
              {ready && guests.length > 0 && (
                <Readiness
                  profiles={profiles}
                  contacts={contacts}
                  sends={inviteSends.sends}
                  replies={inviteReplies.replies}
                  travelReady={!!travel}
                  travelFailed={ridesFailed}
                  retryTravel={() => void retryTravel()}
                  edit={(g) => requestUnlock(() => setEditing(g))}
                  answer={(g) => requestUnlock(() => setRsvpFor(g))}
                />
              )}
              <GuestsOverview
                counts={counts}
                households={guests.length}
                people={people}
                toPlace={toPlace}
                days={days}
                totals={totals}
                guests={guests}
                invites={invites}
                sites={sites}
                nights={nights}
                onStatus={goStatus}
                onRooms={() => setTab('rooms')}
              />
            </>
          )}

          {tab === 'households' && (
            <Stack gap="md">
              <Group gap="xs" align="flex-end">
                <TextInput
                  style={{ flex: '1 1 200px', minWidth: 0 }}
                  size="md"
                  leftSection={<Icon name="search" />}
                  placeholder={t('Name, phone or city', 'Naam, phone ya shehar', 'नाम, फ़ोन या शहर')}
                  aria-label={t('Search households', 'Parivaar dhoondhein', 'परिवार खोजें')}
                  value={query}
                  onChange={(e) => applyFilter('q', e.currentTarget.value)}
                />
                <Indicator label={activeFilters} disabled={activeFilters === 0} size={16} color="rose" offset={4}>
                  <Button variant="default" size="md" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
                    {t('Filters', 'Chunaav', 'फ़िल्टर')}
                  </Button>
                </Indicator>
              </Group>

              <Collapse expanded={showFilters}>
                <Group grow align="flex-end" pb="xs">
                  <Select
                    label={t('Group', 'Group', 'समूह')}
                    clearable
                    placeholder={t('Any group', 'Sabhi', 'सभी')}
                    data={groups}
                    value={group === 'all' ? null : group}
                    onChange={(v) => applyFilter('group', v)}
                  />
                  <Select
                    label={t('Priority', 'Priority', 'प्राथमिकता')}
                    clearable
                    placeholder={say('Any priority', 'Koi bhi priority')}
                    data={[
                      { value: '1', label: 'Priority 1' },
                      { value: '2', label: 'Priority 2' },
                      { value: 'none', label: say('Not set', 'Tay nahi') },
                    ]}
                    value={priority}
                    onChange={(v) => applyFilter('priority', v)}
                  />
                </Group>
              </Collapse>

              <FilterChips value={view} onChange={(v) => applyFilter('status', v)} options={views} />

              <Group justify="space-between">
                <Text role="status">
                  {t('Families', 'Parivaar', 'परिवार')} · {visible.length}
                </Text>
                {(query || activeFilters > 0 || view !== 'all') && (
                  <Button variant="light" onClick={() => setParams({ tab: 'households' }, { replace: true })}>
                    {t('Clear search and filters', 'Sab hataayein', 'खोज और फ़िल्टर हटाएँ')}
                  </Button>
                )}
              </Group>
              <HouseholdList
                contacts={contacts}
                guests={visible}
                invites={invites}
                days={days}
                roomStays={roomStays}
                stayRooms={stayRooms}
                sites={sites}
                nights={nights}
                isUnlocked={isUnlocked}
                selected={selected}
                onSelect={setSelected}
                onAnswer={setRsvpFor}
                onEdit={setEditing}
                onDelete={remove}
              />

              {isUnlocked && selectedIds.length > 0 && (
                <Box style={{ position: 'sticky', bottom: 16, zIndex: 5, display: 'flex', justifyContent: 'center' }}>
                  <Paper
                    p="sm"
                    pl="lg"
                    radius="xl"
                    shadow="lg"
                    style={{
                      background: 'light-dark(var(--mantine-color-dark-8), var(--mantine-color-dark-4))',
                      color: 'white',
                      maxWidth: '100%',
                    }}
                    role="region"
                    aria-label={say('Selected households', 'Chune hue parivaar')}
                  >
                    <Group gap="md" wrap="wrap">
                      <Text fw={600} size="sm">
                        {say(
                          `${selectedIds.length} household${selectedIds.length === 1 ? '' : 's'} selected`,
                          `${selectedIds.length} parivaar chune`,
                        )}
                      </Text>
                      <Text size="sm" c="gray.4">
                        {sum(selectedGuests.map((g) => g.persons))}{' '}
                        {say(sum(selectedGuests.map((g) => g.persons)) === 1 ? 'person' : 'people', 'log')}
                      </Text>
                      <Button size="compact-md" color="gray.0" c="dark.8" onClick={() => setBulkAnswer(true)}>
                        {t('Set answer', 'Jawaab dein', 'जवाब दें')}
                      </Button>
                      <Button
                        size="compact-md"
                        variant="default"
                        color="gray.0"
                        bg="transparent"
                        c="white"
                        onClick={() => setBulk(true)}
                      >
                        {t('Invite to days', 'Din chunein', 'दिन चुनें')}
                      </Button>
                      {selectedIds.length < visible.length && (
                        <Button
                          size="compact-md"
                          variant="subtle"
                          color="gray.3"
                          onClick={() => setSelected(new Set(visible.map((g) => g.id)))}
                        >
                          Select all {visible.length}
                        </Button>
                      )}
                      <Button size="compact-md" variant="subtle" color="gray.3" onClick={() => setSelected(new Set())}>
                        {t('Clear', 'Hataayein', 'हटाएँ')}
                      </Button>
                    </Group>
                  </Paper>
                </Box>
              )}
            </Stack>
          )}

          {tab === 'invites' && (
            <InviteTracker
              guests={guests.map((g) => ({ ...g, handled_by: g.handled_by ?? defaultOwner(g.list_group) }))}
              invites={invites}
              days={days}
              sends={inviteSends.sends}
              replies={inviteReplies.replies}
              contacts={contacts}
              isUnlocked={isUnlocked}
              onAnswer={(id) => setRsvpFor(guests.find((g) => g.id === id) ?? null)}
              reloadSends={inviteSends.reload}
              reloadGuests={() => load()}
            />
          )}

          {tab === 'replies' && (
            <InviteReplies
              key={inviteReplies.settings.site_url ?? ''}
              guests={guests}
              invites={invites}
              roomStays={roomStays}
              codes={inviteReplies.codes}
              replies={inviteReplies.replies}
              settings={inviteReplies.settings}
              reload={inviteReplies.reload}
              onApplied={() => {
                void load();
                void reloadInvites();
                void reloadRoomBoard();
              }}
            />
          )}

          {tab === 'rooms' && (
            <Stack gap="lg">
              {roomsError && (
                <Alert color="red" variant="light" title={say('The rooms could not be loaded', 'Kamron ki jaankaari nahi mili')}>
                  {say(
                    'What you see may be out of date. Check your connection and reload the page.',
                    'Puraani jaankaari dikh sakti hai. Internet check karke page phir kholein.',
                  )}
                </Alert>
              )}
              <Button component={Link} to="/rooms" variant="light">
                {t('Find a room', 'Kamra dhoondhein', 'कमरा खोजें')}
              </Button>
              {!family && (
                <FilterChips
                  value={roomsView}
                  onChange={(v) => setParams({ tab: 'rooms', ...(v === 'plan' ? {} : { view: v }) })}
                  options={[
                    { value: 'plan', label: t('How many rooms', 'Kitne kamre', 'कितने कमरे') },
                    { value: 'board', label: t('Room board', 'Kamre baantein', 'कमरे बाँटें') },
                    { value: 'list', label: t('Rooming list', 'Kamron ki list', 'कमरों की सूची') },
                    { value: 'papa', label: "Papa's plan" },
                  ]}
                />
              )}
              {roomsView === 'plan' && (
                <>
                  <RoomCeiling guests={guests} invites={invites} sites={sites} nights={nights} days={days} />
                  <RoomForecast guests={guests} invites={invites} sites={sites} nights={nights} days={days} />
                </>
              )}
              {roomsView === 'board' && (
                <RoomBoard
                  guests={guests}
                  invites={invites}
                  sites={sites}
                  nights={nights}
                  rooms={stayRooms}
                  roomStays={roomStays}
                  reload={reloadRoomBoard}
                />
              )}
              {roomsView === 'papa' && <PapaAllocation guests={guests} sites={sites} nights={nights} />}
              {roomsView === 'list' && (
                <RoomingList guests={guests} invites={invites} sites={sites} nights={nights} rooms={stayRooms} roomStays={roomStays} />
              )}
            </Stack>
          )}
        </>
      )}

      {isUnlocked && editing && (
        <GuestEditor
          key={editing === 'new' ? 'new' : editing.id}
          guest={editing === 'new' ? null : editing}
          side="groom"
          nextOrder={nextOrder}
          functionNames={fnRows.map((f) => f.name)}
          opened
          onClose={() => setEditing(null)}
          onSaved={() => void load()}
        />
      )}

      {isUnlocked && rsvpFor && (
        <RsvpEditor
          key={rsvpFor.id}
          guest={rsvpFor}
          days={days}
          invites={invites.filter((i) => i.guest_id === rsvpFor.id)}
          opened
          onClose={() => setRsvpFor(null)}
          onSaved={reloadInvites}
        />
      )}

      {isUnlocked && bulkAnswer && (
        <BulkAnswerModal
          guests={selectedGuests}
          invites={invites}
          days={days}
          opened
          onClose={() => setBulkAnswer(false)}
          onSaved={reloadInvites}
          onDone={invitesChanged}
        />
      )}

      {isUnlocked && bulk && (
        <BulkInviteModal
          guestIds={selectedIds}
          invites={invites}
          days={days}
          opened
          onClose={() => setBulk(false)}
          onSaved={reloadInvites}
          onDone={invitesChanged}
        />
      )}
    </Stack>
  );
}
