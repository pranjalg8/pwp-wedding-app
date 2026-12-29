import { useDeferredValue, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import type { Pickup } from '../lib/transport';
import { readiness } from '../lib/readiness';
import { STATUS_LABEL, countByStatus, type HouseholdStatus } from '../lib/guestStatus';
import { confirmDanger } from '../lib/confirm';
import { useRealtime } from '../hooks/useRealtime';
import { fetchAll } from '../lib/fetchAll';
import { contactTextByGuest, guestMatches } from '../lib/guestSearch';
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
  const { isUnlocked, requestUnlock } = useEditMode();
  const family = useProfile().profile?.role === 'family';
  const [params, setParams] = useSearchParams();
  const tab: Tab = (['overview', 'households', 'invites', 'rooms', 'replies', 'dropped'] as const).find((t) => t === params.get('tab')) ?? 'overview';
  const setTab = (t: Tab) => setParams(t === 'overview' ? {} : { tab: t });

  const [guests, setGuests] = useState<Guest[]>([]);
  const [group, setGroup] = useState('all');
  const [priority, setPriority] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ListView>('all');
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
  const roomsView = (['plan', 'board', 'list', 'papa'] as const).find((v) => v === params.get('view')) ?? 'plan';
  const days = useMemo(() => daysFromFunctions(fnRows), [fnRows]);

  async function loadFunctions(isActive: () => boolean = () => true) {
    const { data } = await supabase.from('wedding_functions').select('name, event_date, family_only').order('sort_order');
    if (isActive()) setFnRows((data ?? []) as FunctionRef[]);
  }

  async function loadContacts(isActive: () => boolean = () => true) {
    const { data } = await fetchAll((from, to) => supabase.from('guest_contacts').select('id, guest_id, person, kind, value, rank').order('id').range(from, to));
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
      title: `Remove ${g.name}?`,
      message: `${g.name} (${g.persons} ${g.persons === 1 ? 'person' : 'people'}) will be taken off the guest list. This is recorded in the activity log.`,
      confirmLabel: 'Remove household',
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
    () => (inviteSends.loaded ? Object.fromEntries(guests.map((g) => [g.id, trackHousehold(g, inviteSends.sends, invites, inviteReplies.replies)])) : {}),
    [guests, invites, inviteSends.loaded, inviteSends.sends, inviteReplies.replies]
  );
  const { counts, statusById } = useMemo(() => countByStatus(guests, invites, stages), [guests, invites, stages]);
  // Built once per contacts change rather than scanning every contact for every guest on every keystroke.
  const contactText = useMemo(() => contactTextByGuest(contacts), [contacts]);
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
        .filter((g) => guestMatches(g, deferredQuery.trim().toLowerCase(), contactText)),
    [guests, group, priority, deferredQuery, view, statusById, contactText]
  );

  const [rides, setRides] = useState<Pickup[] | null>(null);
  useRealtime(['guest_pickups'], async (active) => {
    const { data, error } = await supabase.from('guest_pickups').select('*');
    if (active()) setRides(error ? null : data as Pickup[]);
  }, { immediate: true, enabled: !family });
  const profiles = useMemo(
    () => readiness(guests, invites, sites, nights, stayRooms, roomStays, family ? [] : rides ?? []),
    [guests, invites, sites, nights, stayRooms, roomStays, rides, family]
  );
  const ready = roomsLoaded && stayLoaded && invitesLoaded && !roomsError && !stayError && !invitesError;
  const toPlace = ready ? profiles.filter((p) => p.roomGap).length : 0;

  const guestIds = new Set(guests.map((g) => g.id));
  const selectedIds = [...selected].filter((id) => guestIds.has(id));
  const selectedGuests = guests.filter((g) => selected.has(g.id));

  function goStatus(s: HouseholdStatus) {
    setView(s === 'not_invited' || s === 'to_send' || s === 'waiting' ? s : 'answered');
    setTab('households');
  }

  async function undoInvites(snapshot: InviteSnapshot) {
    const err = await restoreInvites(snapshot);
    notifications.hide('invites-changed');
    if (err) {
      setError(`Could not undo: ${err}`);
      return;
    }
    await reloadInvites();
    notifications.show({ message: 'Invites put back as they were.', color: 'teal', autoClose: 4000 });
  }

  function invitesChanged(snapshot: InviteSnapshot, summary: string) {
    notifications.show({
      id: 'invites-changed',
      color: 'teal',
      autoClose: 20000,
      withCloseButton: true,
      title: 'Invites updated',
      message: <UndoMessage text={`${summary}.`} onUndo={() => undoInvites(snapshot)} />,
    });
  }

  // One row per household with its answer for each day, for sharing with whoever books travel or food.
  function downloadCsv() {
    const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Household', 'Group', 'Where', 'People', 'Kids', 'Food', 'Rooms inside', 'Rooms outside'];
    for (const d of days) head.push(`${d.label} yes`, `${d.label} maybe`, `${d.label} no`, `${d.label} no reply`);
    const lines = [head.map(q).join(',')];
    for (const g of guests) {
      const cells: (string | number)[] = [g.name, g.list_group ?? '', g.location ?? '', g.persons, g.kids ?? 0, g.food ? FOOD_LABEL[g.food] : '', Number(g.rooms_inside), Number(g.rooms_outside)];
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

  // Papa and Puru open on Invites, so it comes first for them.
  const tabs: { value: Tab; label: string; badge?: string; hot?: boolean }[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'households', label: 'Households', badge: String(guests.length) },
    { value: 'invites', label: 'Invites' },
    { value: 'rooms', label: 'Rooms', badge: toPlace > 0 ? `${toPlace} to check` : undefined, hot: toPlace > 0 },
    { value: 'replies', label: 'Replies', badge: repliesToReview > 0 ? `${repliesToReview} new` : undefined, hot: repliesToReview > 0 },
  ];
  if (family) tabs.sort((a, b) => Number(b.value === 'invites') - Number(a.value === 'invites'));

  const views: { value: ListView; label: string; n: number }[] = [
    { value: 'all', label: 'Everyone', n: guests.length },
    { value: 'not_invited', label: STATUS_LABEL.not_invited, n: counts.not_invited.households },
    { value: 'to_send', label: STATUS_LABEL.to_send, n: counts.to_send.households },
    { value: 'waiting', label: 'Waiting for a reply', n: counts.waiting.households },
    { value: 'answered', label: 'Answered', n: answeredCount },
  ];

  return (
    <Stack gap="lg">
      <PageHeader
        title="Guests"
        subtitle={`Pranjal's side, ${people} people in ${guests.length} households`}
        action={family && tab === 'invites' ? undefined : (
          <Group gap="xs">
            <Menu position="bottom-end" shadow="md">
              <Menu.Target>
                <Button variant="default" rightSection={<Icon name="down" size={16} />}>
                  More
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={downloadCsv} disabled={guests.length === 0}>
                  Download RSVP CSV
                </Menu.Item>
                <Menu.Item onClick={() => setTab('dropped')}>Dropped from earlier list ({droppedCount})</Menu.Item>
              </Menu.Dropdown>
            </Menu>
            <EditButton onClick={() => setEditing('new')}>Add household</EditButton>
          </Group>
        )}
      />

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
              Back to guests
            </Button>
          </Group>
          <DroppedGuests onChanged={() => void load()} />
        </Stack>
      ) : (
        <>
          <nav className="page-tabs" data-family={family || undefined} aria-label="Guest views">
            {tabs.map((t) => (
              <button key={t.value} type="button" className="page-tab" aria-current={tab === t.value ? 'page' : undefined} onClick={() => setTab(t.value)}>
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
                  family={family}
                  travelReady={!!rides}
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
              <Group gap="xs" wrap="nowrap" align="flex-end">
                <TextInput
                  style={{ flex: 1 }}
                  size="md"
                  leftSection={<Icon name="search" />}
                  placeholder="Search name, family or place"
                  aria-label="Search households"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                />
                <Indicator label={activeFilters} disabled={activeFilters === 0} size={16} color="rose" offset={4}>
                  <Button variant="default" size="md" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
                    Filters
                  </Button>
                </Indicator>
              </Group>

              <Collapse expanded={showFilters}>
                <Group grow align="flex-end" pb="xs">
                  <Select label="Group" clearable placeholder="Any group" data={groups} value={group === 'all' ? null : group} onChange={(v) => setGroup(v ?? 'all')} />
                  <Select
                    label="Priority"
                    clearable
                    placeholder="Any priority"
                    data={[
                      { value: '1', label: 'Priority 1' },
                      { value: '2', label: 'Priority 2' },
                      { value: 'none', label: 'Not set' },
                    ]}
                    value={priority}
                    onChange={setPriority}
                  />
                </Group>
              </Collapse>

              <FilterChips value={view} onChange={setView} options={views} />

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
                    style={{ background: 'light-dark(var(--mantine-color-dark-8), var(--mantine-color-dark-4))', color: 'white', maxWidth: '100%' }}
                    role="region"
                    aria-label="Selected households"
                  >
                    <Group gap="md" wrap="wrap">
                      <Text fw={600} size="sm">
                        {selectedIds.length} household{selectedIds.length === 1 ? '' : 's'} selected
                      </Text>
                      <Text size="sm" c="gray.4">
                        {sum(selectedGuests.map((g) => g.persons))} {sum(selectedGuests.map((g) => g.persons)) === 1 ? 'person' : 'people'}
                      </Text>
                      <Button size="compact-md" color="gray.0" c="dark.8" onClick={() => setBulkAnswer(true)}>
                        Set answer
                      </Button>
                      <Button size="compact-md" variant="default" color="gray.0" bg="transparent" c="white" onClick={() => setBulk(true)}>
                        Invite to days
                      </Button>
                      {selectedIds.length < visible.length && (
                        <Button size="compact-md" variant="subtle" color="gray.3" onClick={() => setSelected(new Set(visible.map((g) => g.id)))}>
                          Select all {visible.length}
                        </Button>
                      )}
                      <Button size="compact-md" variant="subtle" color="gray.3" onClick={() => setSelected(new Set())}>
                        Clear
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
              siteUrl={inviteReplies.settings.site_url}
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
                <Alert color="red" variant="light" title="The rooms could not be loaded">
                  What you see may be out of date. Check your connection and reload the page.
                </Alert>
              )}
              <FilterChips
                value={roomsView}
                onChange={(v) => setParams({ tab: 'rooms', ...(v === 'plan' ? {} : { view: v }) })}
                options={[
                  { value: 'plan', label: 'How many rooms' },
                  { value: 'board', label: 'Room board' },
                  { value: 'list', label: 'Rooming list' },
                  { value: 'papa', label: "Papa's plan" },
                ]}
              />
              {roomsView === 'plan' && (
                <>
                  <RoomCeiling guests={guests} invites={invites} sites={sites} nights={nights} days={days} />
                  <RoomForecast guests={guests} invites={invites} sites={sites} nights={nights} days={days} />
                </>
              )}
              {roomsView === 'board' && (
                <RoomBoard guests={guests} invites={invites} sites={sites} nights={nights} rooms={stayRooms} roomStays={roomStays} reload={reloadRoomBoard} />
              )}
              {roomsView === 'papa' && <PapaAllocation guests={guests} sites={sites} nights={nights} />}
              {roomsView === 'list' && <RoomingList guests={guests} invites={invites} sites={sites} nights={nights} rooms={stayRooms} roomStays={roomStays} />}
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
        <BulkInviteModal guestIds={selectedIds} invites={invites} days={days} opened onClose={() => setBulk(false)} onSaved={reloadInvites} onDone={invitesChanged} />
      )}
    </Stack>
  );
}
