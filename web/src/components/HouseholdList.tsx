import { useMemo, useState } from 'react';
import { ActionIcon, Box, Button, Checkbox, Group, Menu, Paper, Stack, Text } from '@mantine/core';
import type { Guest } from './GuestEditor';
import { useLanguage, type Translate } from '../hooks/useLanguage';
import type { RsvpDay } from './RsvpEditor';
import { splitOf, type Invite } from '../lib/rsvp';
import { guestNightsOf, householdNeed, type StayNight, type StaySite } from '../lib/stay';
import type { RoomStay, StayRoom } from '../lib/rooms';
import { EmptyState } from './EmptyState';
import { Dot } from './Dot';
import { Icon } from './Icon';

const PAGE = 40;

export type GuestContact = { id: string; guest_id: string; person: string; kind: 'phone' | 'email'; value: string; rank: number };

// A household's saved numbers and addresses, grouped by person, each one a tap-to-call or tap-to-email link.
function ContactList({ contacts }: { contacts: GuestContact[] }) {
  const people = [...new Set(contacts.map((c) => c.person))];
  return (
    <Stack gap={6} mt={6}>
      {people.map((person) => {
        const mine = contacts.filter((c) => c.person === person).sort((a, b) => (a.kind === b.kind ? a.rank - b.rank : a.kind === 'phone' ? -1 : 1));
        return (
          <div key={person}>
            {people.length > 1 && (
              <Text size="xs" c="dimmed">
                {person}
              </Text>
            )}
            {mine.map((c) => (
              <Text key={c.id} size="sm">
                <a style={{display:"inline-flex",minHeight:48,alignItems:"center",overflowWrap:"anywhere",maxWidth:"100%"}} href={c.kind === 'phone' ? `tel:${c.value.replace(/[^+\d]/g, '')}` : `mailto:${c.value}`}>{c.value}</a>
              </Text>
            ))}
          </div>
        );
      })}
    </Stack>
  );
}

function ContactsToggle({ count, open, onToggle, name }: { count: number; open: boolean; onToggle: () => void; name: string }) {
  const { t } = useLanguage();
  const title = open ? t('Hide contacts', 'Number chhupaayein', 'नंबर छिपाएँ') : t('Contacts','Phone aur email','फ़ोन और ईमेल');
  if (count === 0) return null;
  return (
    <Button size="sm" variant="subtle" onClick={onToggle} aria-expanded={open} aria-label={title+' · '+name}>
      {title} ({count})
    </Button>
  );
}
const rooms = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// One day's answer as a small pill: who is coming, unsure, not coming and still to reply. The colour follows the
// most important thing: anyone still to reply is blue, otherwise teal if anyone is coming, yellow if unsure, red.
function answerPill(t:Translate, invite: Invite | undefined, persons: number): { text: string; color: string } {
  if (!invite) return { text: t('Not invited','Nyota nahi hai','न्योता नहीं है'), color: 'gray' };
  const s = splitOf({ ...invite, guests: { persons } });
  if (s.coming === 0 && s.maybe === 0 && s.declined === 0) return { text: t('Waiting for '+s.noReply,s.noReply+' jawaab baaki',s.noReply+' जवाब बाकी'), color: 'blue' };
  const parts = [
    s.coming > 0 ? s.coming+' '+t('coming','haan','हाँ') : null,
    s.maybe > 0 ? s.maybe+' '+t('maybe','shaayad','शायद') : null,
    s.declined > 0 ? s.declined+' '+t('no','nahi','नहीं') : null,
    s.noReply > 0 ? s.noReply+' '+t('waiting','jawaab baaki','जवाब बाकी') : null,
  ].filter(Boolean);
  const color = s.noReply > 0 ? 'blue' : s.coming > 0 ? 'teal' : s.maybe > 0 ? 'yellow' : 'red';
  return { text: parts.join(', '), color };
}

function Answer({ text, color }: { text: string; color: string }) {
  return (
    <Text size="sm" span c={color === 'gray' ? 'dimmed' : undefined}>
      <Dot color={color} /> {text}
    </Text>
  );
}

// The households as a clean list: who, how many, each day's answer and where they sleep. On a phone each household
// is a card. In edit mode rows can be ticked, answered, edited or deleted.
export function HouseholdList({
  guests,
  invites,
  days,
  roomStays,
  stayRooms,
  sites,
  nights,
  contacts,
  isUnlocked,
  selected,
  onSelect,
  onAnswer,
  onEdit,
  onDelete,
}: {
  guests: Guest[];
  invites: Invite[];
  days: RsvpDay[];
  roomStays: RoomStay[];
  stayRooms: StayRoom[];
  sites: StaySite[];
  nights: StayNight[];
  contacts: GuestContact[];
  isUnlocked: boolean;
  selected: Set<string>;
  onSelect: (ids: Set<string>) => void;
  onAnswer: (g: Guest) => void;
  onEdit: (g: Guest) => void;
  onDelete: (g: Guest) => void;
}) {
  const { t, lang } = useLanguage();
  const kind = (k:'family'|'staff')=>k==='family'?t('Family','Parivaar','परिवार'):t('Staff','Staff','स्टाफ');
  const dateLabel=(d:RsvpDay,short=false)=>lang==='hi'?new Date(d.date+'T00:00:00').toLocaleDateString('hi-IN',{day:'numeric',month:'short'}):short?d.label.replace(/^\w+, /, ''):d.label;
  const [limit, setLimit] = useState(PAGE);
  const [openContacts, setOpenContacts] = useState<string | null>(null);
  const contactsOf = useMemo(() => {
    const m = new Map<string, GuestContact[]>();
    contacts.forEach((c) => m.set(c.guest_id, [...(m.get(c.guest_id) ?? []), c]));
    return m;
  }, [contacts]);
  const allNights = useMemo(() => guestNightsOf(nights, invites), [nights, invites]);
  const siteName = useMemo(() => Object.fromEntries(sites.map((s) => [s.id, s.name.split(',')[0]])), [sites]);

  // Rooms each household has on the room board, counted per place.
  const placedOf = useMemo(() => {
    const siteOfRoom = new Map(stayRooms.map((r) => [r.id, r.site_id]));
    const m = new Map<string, Map<string, number>>();
    for (const s of roomStays) {
      const site = siteOfRoom.get(s.room_id);
      if (!site) continue;
      const mine = m.get(s.guest_id) ?? new Map<string, number>();
      mine.set(site, (mine.get(site) ?? 0) + 1);
      m.set(s.guest_id, mine);
    }
    return m;
  }, [roomStays, stayRooms]);

  const shown = guests.slice(0, limit);
  const rows = useMemo(
    () =>
      shown.map((g) => {
        const mine = invites.filter((i) => i.guest_id === g.id);
        const need = householdNeed(g, mine, allNights);
        const placed = placedOf.get(g.id);
        let room: { text: string; color: string };
        if (placed && placed.size > 0) room = { text: [...placed].map(([site, n]) => `${siteName[site]} ${rooms(n)}`).join(', '), color: 'teal' };
        else if (!need) room = { text: t('None','Koi nahi','कोई नहीं'), color: 'dimmed' };
        else if (need.main + need.other === 0) room = { text: t('None needed','Kamra nahi chahiye','कमरा नहीं चाहिए'), color: 'dimmed' };
        else room = { text: t('Not assigned','Kamra baaki hai','कमरा बाकी है'), color: 'orange' };
        return { g, d: days.map((d) => ({ d, pill: answerPill(t,mine.find((i) => i.event_date === d.date), g.persons) })), room };
      }),
    [shown, invites, days, placedOf, allNights, siteName,t]
  );

  const allTicked = shown.length > 0 && shown.every((g) => selected.has(g.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelect(next);
  };
  const toggleAll = () => {
    const next = new Set(selected);
    if (allTicked) shown.forEach((g) => next.delete(g.id));
    else shown.forEach((g) => next.add(g.id));
    onSelect(next);
  };

  const columns = `${isUnlocked ? '36px ' : ''}minmax(200px, 2.2fr) 64px ${days.map(() => 'minmax(140px, 1.2fr)').join(' ')} minmax(130px, 1fr)${isUnlocked ? ' 170px' : ''}`;

  if (guests.length === 0) {
    return (
      <EmptyState icon="search" title={t('No households match','Koi parivaar nahi mila','कोई परिवार नहीं मिला')} hint={t('Try another search or filter.', 'Doosra naam ya filter chunein.', 'दूसरा नाम या फ़िल्टर चुनें।')} />
    );
  }

  return (
    <Paper radius={0} p={0} bg="transparent" style={{ border: 0, borderTop: '1px solid var(--mantine-color-default-border)', overflow: 'hidden' }}>
      <Box visibleFrom="md" style={{ overflowX: 'auto' }}>
        <Box style={{ minWidth: 860 }}>
          <Box
            style={{ display: 'grid', gridTemplateColumns: columns, gap: 12, alignItems: 'center', padding: '10px 20px', borderBottom: '1px solid var(--hairline)' }}
          >
            {isUnlocked && <Checkbox aria-label={t('Select all households shown','Sabhi dikhaaye gaye parivaar chunein','सभी दिखाए गए परिवार चुनें')} checked={allTicked} onChange={toggleAll} />}
            <Text size="xs" fw={600} c="dimmed">
              {t('Household','Parivaar','परिवार')}
            </Text>
            <Text size="xs" fw={600} c="dimmed" ta="right">
              {t('People','Log','लोग')}
            </Text>
            {days.map((d) => (
              <Text key={d.date} size="xs" fw={600} c="dimmed">
                {dateLabel(d)}
              </Text>
            ))}
            <Text size="xs" fw={600} c="dimmed">
              {t('Room','Kamra','कमरा')}
            </Text>
            {isUnlocked && <span />}
          </Box>
          {rows.map(({ g, d, room }) => (
            <Box
              key={g.id}
              style={{
                display: 'grid',
                gridTemplateColumns: columns,
                gap: 12,
                alignItems: 'center',
                padding: '12px 20px',
                borderBottom: '1px solid var(--hairline)',
                background: selected.has(g.id) ? 'var(--mantine-color-rose-light)' : undefined,
              }}
            >
              {isUnlocked && <Checkbox aria-label={t('Select','Chunein','चुनें')+' · '+g.name} checked={selected.has(g.id)} onChange={() => toggle(g.id)} />}
              <div style={{ minWidth: 0 }}>
                <Text fw={600} size="sm" title={g.name}>
                  {g.name}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {[g.kind && g.kind !== 'guest' ? kind(g.kind) : null, g.list_group, g.location].filter(Boolean).join(', ') || g.family_members || ' '}
                </Text>
                <ContactsToggle count={contactsOf.get(g.id)?.length ?? 0} open={openContacts === g.id} onToggle={() => setOpenContacts(openContacts === g.id ? null : g.id)} name={g.name} />
                {openContacts === g.id && <ContactList contacts={contactsOf.get(g.id) ?? []} />}
              </div>
              <Text ta="right" fw={600} size="sm">
                {g.persons}
              </Text>
              {d.map(({ d: day, pill }) => (
                <div key={day.date}>
                  <Answer {...pill} />
                </div>
              ))}
              <Text size="sm" c={room.color} fw={500}>
                {room.text}
              </Text>
              {isUnlocked && (
                <Group gap={4} wrap="nowrap" justify="flex-end">
                  <Button size="sm" variant="default" onClick={() => onAnswer(g)}>
                    {t('Answer','Jawaab','जवाब')}
                  </Button>
                  <RowMenu g={g} onEdit={onEdit} onDelete={onDelete} />
                </Group>
              )}
            </Box>
          ))}
        </Box>
      </Box>

      <Stack hiddenFrom="md" gap={0}>
        {rows.map(({ g, d, room }) => (
          <Box
            key={g.id}
            p="md"
            style={{ borderBottom: '1px solid var(--hairline)', background: selected.has(g.id) ? 'var(--mantine-color-rose-light)' : undefined }}
          >
            <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
              <Group gap="sm" wrap="nowrap" align="flex-start" style={{ minWidth: 0 }}>
                {isUnlocked && <Checkbox size="xl" mt={2} aria-label={t('Select','Chunein','चुनें')+' · '+g.name} checked={selected.has(g.id)} onChange={() => toggle(g.id)} />}
                <div style={{ minWidth: 0 }}>
                  <Text fw={600}>{g.name}</Text>
                  <Text size="xs" c="dimmed">
                    {g.persons} {t(g.persons===1?'person':'people','log','लोग')}
                    {g.kind && g.kind !== 'guest' ? `, ${kind(g.kind)}` : ''}
                    {[g.list_group, g.location].filter(Boolean).length > 0 ? `, ${[g.list_group, g.location].filter(Boolean).join(', ')}` : ''}
                  </Text>
                  <ContactsToggle count={contactsOf.get(g.id)?.length ?? 0} open={openContacts === g.id} onToggle={() => setOpenContacts(openContacts === g.id ? null : g.id)} name={g.name} />
                  {openContacts === g.id && <ContactList contacts={contactsOf.get(g.id) ?? []} />}
                </div>
              </Group>
              {isUnlocked && (
                <Group gap={4} wrap="nowrap">
                  <Button size="md" variant="default" onClick={() => onAnswer(g)}>
                    {t('Answer','Jawaab','जवाब')}
                  </Button>
                  <RowMenu g={g} onEdit={onEdit} onDelete={onDelete} />
                </Group>
              )}
            </Group>
            <Stack gap={6} mt="sm">
              {d.map(({ d: day, pill }) => (
                <Group key={day.date} gap="sm" wrap="nowrap">
                  <Text size="xs" c="dimmed" w={72} style={{ flexShrink: 0 }}>
                    {dateLabel(day,true)}
                  </Text>
                  <Answer {...pill} />
                </Group>
              ))}
              <Group gap="sm" wrap="nowrap">
                <Text size="xs" c="dimmed" w={72} style={{ flexShrink: 0 }}>
                  {t('Room','Kamra','कमरा')}
                </Text>
                <Text size="sm" c={room.color} fw={500}>
                  {room.text}
                </Text>
              </Group>
            </Stack>
          </Box>
        ))}
      </Stack>

      <Group justify="space-between" p="md">
        <Text size="sm" c="dimmed">
          {t('Households shown','Parivaar','परिवार')} · {Math.min(limit, guests.length)} / {guests.length}
        </Text>
        {guests.length > limit && (
          <Button variant="subtle" size="md" onClick={() => setLimit((n) => n + PAGE)}>
            {t('Show more','Aur dekhein','और देखें')}
          </Button>
        )}
      </Group>
    </Paper>
  );
}

function RowMenu({ g, onEdit, onDelete }: { g: Guest; onEdit: (g: Guest) => void; onDelete: (g: Guest) => void }) {
  const {t}=useLanguage();
  return (
    <Menu position="bottom-end" shadow="md" withinPortal>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size={48} aria-label={t('More actions','Aur kaam','और विकल्प')+' · '+g.name}>
          <Icon name="more" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={() => onEdit(g)}>{t('Edit household','Parivaar ki jaankaari badlein','परिवार की जानकारी बदलें')}</Menu.Item>
        <Menu.Item color="red" onClick={() => onDelete(g)}>
          {t('Delete household','Parivaar hataayein','परिवार हटाएँ')}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
