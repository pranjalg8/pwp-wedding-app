import {useLanguage} from '../hooks/useLanguage';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Group, Menu, Modal, NativeSelect, Progress, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, Textarea, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { WEDDING_DAY } from '../lib/rsvp';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { UndoMessage } from './UndoMessage';
import { FilterChips } from './FilterChips';
import { Icon } from './Icon';
import { EmptyState } from './EmptyState';
import type { RsvpDay } from '../lib/rsvp';
import type { Invite } from '../lib/rsvp';
import type { GuestContact } from './HouseholdList';
import { type InviteReply } from '../lib/replies';
import {
  CARD_BUCKET,

  canShareFiles,
  cardPath,
  OWNERS,
  OWNER_LABEL,
  countByOwner,
  MESSAGE_APPROVED,
  inviteMessage,
  ownerForProfile,
  shortDate,
  sharedInviteLink,
  trackHousehold,
  whatsappSendUrl,
  type HouseholdTrack,
  type InviteSend,
  type Lang,
  type Owner,
  type SendChannel,
  type SendKind,
} from '../lib/invites';
import { confirmDanger } from '../lib/confirm';
import { InvitationTable } from './InvitationTable';

export type TrackedGuest = {
  id: string;
  name: string;
  persons: number;
  list_group: string | null;
  relation: string | null;
  handled_by: Owner;
  side?: string;
  invite_note?: string | null;
  invite_lang?: string | null;
  invite_photos?: string | null;
};

type OwnerFilter = Owner | 'all';
type StageFilter = 'all' | 'to_send' | 'remind' | 'waiting' | 'replied';

// Reader preferences translate controls only. inviteMessage still uses the recipient's own language.
function useInviteLabels(){
 const {t}=useLanguage();
 const channels:Record<SendChannel,string>={whatsapp:'WhatsApp',call:t('Phone call','Phone','फ़ोन'),in_person:t('In person','Milkar','मिलकर'),card:t('Card','Card','कार्ड'),other:t('Other','Aur','अन्य')};
 const kinds:Record<SendKind,string>={save_the_date:t('Save the date','Tareekh bataana','तारीख बताना'),invite:t('Invite','Nyota','न्योता'),reminder:t('Reminder','Reminder','याद दिलाना')};
 return {say:t,channels,kinds}
}
const SENDER_KEY = 'pwp.invites.sender';
const ROMAN_KEY = 'pwp.invites.roman'; // Hindi wording typed in Roman letters (Hinglish)

function readLocal(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLocal(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    // storage blocked: the choice lasts for this page load
  }
}

const fail = (title: string, message: string) => notifications.show({ color: 'red', title, message });
const shortDay = (date: string) => new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// Per-day answers for one household, as big readable chips: "14 Feb · 2 yes · 1 no reply".
function DayChips({ track }: { track: HouseholdTrack }) {
  const {t:say,lang}=useLanguage();
  if (track.days.length === 0) return <Text size="sm" c="dimmed">{say("Not invited to any day yet","Abhi koi din nahi chuna","अभी कोई दिन नहीं चुना")}</Text>;
  return (
    <Stack gap={4}>
      {track.days.map((d) => {
        const parts = [
          d.coming > 0 && { t: d.coming+' '+say('yes','haan','हाँ'), c: 'teal' },
          d.maybe > 0 && { t: d.maybe+' '+say('maybe','shaayad','शायद'), c: 'orange' },
          d.declined > 0 && { t: d.declined+' '+say('no','nahi','नहीं'), c: 'red' },
          d.noReply > 0 && { t: d.noReply+' '+say('no reply','jawaab baaki','जवाब बाकी'), c: 'dimmed' },
        ].filter(Boolean) as { t: string; c: string }[];
        return (
          <Group key={d.date} gap={8} wrap="wrap">
            <Text size="sm" fw={600} miw={56}>
              {lang==='hi'?new Date(d.date+'T00:00:00').toLocaleDateString('hi-IN',{day:'numeric',month:'short'}):shortDay(d.date)}
            </Text>
            {track.kind === 'wedding' && d.date === WEDDING_DAY && (
              <Text size="sm" c="grape" fw={600}>
                {say("wedding only","Sirf shaadi","सिर्फ़ शादी")}
              </Text>
            )}
            {parts.map((p) => (
              <Text key={p.t} size="sm" fw={600} c={p.c}>
                {p.t}
              </Text>
            ))}
          </Group>
        );
      })}
      {track.pendingReply && (
        <Text size="sm" c="blue">
          {say("Reply from the invite site waiting for review","Nyote ka jawaab check karein","न्योते का जवाब जाँचें")} ({shortDate(track.pendingReply.submitted_at)})
        </Text>
      )}
    </Stack>
  );
}

function StatusLine({ track }: { track: HouseholdTrack }) {
  const {say,channels}=useInviteLabels();
  const s = track.lastInvite;
  if (track.needsReminder)
    return (
      <Text fw={600} c="orange">
        {say('Reminder due, days since invitation','Yaad dilaayein. Nyota bheje itne din hue','याद दिलाएँ। न्योता भेजे इतने दिन हुए')} · {track.daysSinceInvite}
      </Text>
    );
  if (track.stage === 'replied')
    return (
      <Text fw={600} c="teal">
        {say('Replied','Jawaab aaya','जवाब आया')}{s ? ' · '+ shortDate(s.sent_at)+' · '+OWNER_LABEL[s.sent_by]:''}
      </Text>
    );
  if (s)
    return (
      <Text fw={600} c="blue">
        {say('Sent','Bheja','भेजा')} {shortDate(s.sent_at)} · {OWNER_LABEL[s.sent_by]}, {channels[s.channel]}
      </Text>
    );
  return (
    <Text fw={600} c="dimmed">
      {say("Not sent yet","Abhi nahi bheja","अभी नहीं भेजा")}
    </Text>
  );
}

// The invite tracker keeps household statuses, notes, and an auditable log of confirmed sends.
// Reusable-link replies are reviewed separately and matched to households manually.
export function InviteTracker({
  guests,
  invites,
  days,
  sends,
  replies,
  siteUrl,
  contacts,
  isUnlocked,
  onAnswer,
  reloadSends,
  reloadGuests,
}: {
  guests: TrackedGuest[];
  invites: Invite[];
  days: RsvpDay[];
  sends: InviteSend[];
  replies: InviteReply[];
  siteUrl: string | null;
  contacts: GuestContact[];
  isUnlocked: boolean;
  onAnswer: (guestId: string) => void;
  reloadSends: () => Promise<void> | void;
  reloadGuests: () => Promise<void> | void;
}) {
  const {say,channels,kinds}=useInviteLabels();
  const {lang}=useLanguage();
  const { profile } = useProfile();
  const me = ownerForProfile(profile?.display_name);
  const [params, setParams] = useSearchParams();
  const ownerParam = params.get('owner');
  const owner: OwnerFilter = ownerParam === 'all' || OWNERS.includes(ownerParam as Owner) ? (ownerParam as OwnerFilter) : (me ?? 'all');
  const setOwner = (o: OwnerFilter) => {
    const next = new URLSearchParams(params);
    next.set('owner', o);
    setParams(next, { replace: true });
  };
  const [stage, setStage] = useState<StageFilter>('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'table' | 'list'>(() => (lang!=='en'||profile?.role==='family')||typeof window !== 'undefined' && window.matchMedia('(max-width: 48em)').matches ? 'list' : 'table');
  const [sender, setSenderState] = useState<Owner>(() => (readLocal(SENDER_KEY) as Owner) || me || 'pranjal');
  const setSender = (o: Owner) => {
    writeLocal(SENDER_KEY, o);
    setSenderState(o);
  };
  const [sending, setSending] = useState<TrackedGuest | null>(null);
  const [marking, setMarking] = useState<TrackedGuest | null>(null);

  // Reminder ages are worked out from when the screen opened; a send reloads the list, which is enough.
  const [now] = useState(() => new Date());
  const tracks = useMemo(() => Object.fromEntries(guests.map((g) => [g.id, trackHousehold(g, sends, invites, replies, now)])), [guests, sends, invites, replies, now]);
  const counts = useMemo(() => countByOwner(guests, tracks, days), [guests, tracks, days]);
  const phonesOf = useMemo(() => {
    const m = new Map<string, GuestContact[]>();
    for (const c of [...contacts].sort((a, b) => a.rank - b.rank)) if (c.kind === 'phone') m.set(c.guest_id, [...(m.get(c.guest_id) ?? []), c]);
    return m;
  }, [contacts]);

  const mine = guests.filter((g) => owner === 'all' || g.handled_by === owner);
  const q = query.trim().toLowerCase();
  const visible = mine
    .filter((g) => {
      const t = tracks[g.id];
      if (stage === 'to_send') return t.stage === 'not_sent';
      if (stage === 'remind') return t.needsReminder;
      if (stage === 'waiting') return t.stage === 'sent';
      if (stage === 'replied') return t.stage === 'replied';
      return true;
    })
    .filter((g) => !q || g.name.toLowerCase().includes(q) || (g.list_group ?? '').toLowerCase().includes(q));

  // What to do first comes first: reminders due, then invites to send, then the ones already with the family.
  const groupOf = (g: TrackedGuest) => {
    const t = tracks[g.id];
    return t.needsReminder ? 'Reminder due' : t.stage === 'not_sent' ? 'To send' : t.stage === 'sent' ? 'Waiting for a reply' : t.stage === 'replied' ? 'Replied' : 'Not invited to a day yet';
  };
  const labels:Record<string,string>={'Reminder due':say('Reminder due','Yaad dilaayein','याद दिलाएँ'),'To send':say('To send','Bhejna baaki','भेजना बाकी'),'Waiting for a reply':say('Waiting for a reply','Jawaab ka intezaar','जवाब का इंतज़ार'),'Replied':say('Replied','Jawaab aaya','जवाब आया'),'Not invited to a day yet':say('No date selected','Tareekh nahi chuni','तारीख नहीं चुनी')};
  const groups = Object.keys(labels)
    .map((label) => ({ label, rows: visible.filter((g) => groupOf(g) === label) }))
    .filter((grp) => grp.rows.length > 0);
  const shownOwners = owner === 'all' ? OWNERS : [owner];
  const stageCount = (s: StageFilter) =>
    mine.filter((g) => {
      const t = tracks[g.id];
      return s === 'all' || (s === 'to_send' ? t.stage === 'not_sent' : s === 'remind' ? t.needsReminder : s === 'waiting' ? t.stage === 'sent' : t.stage === 'replied');
    }).length;

  async function logSend(g: TrackedGuest, row: { kind: SendKind; channel: SendChannel; sent_at?: string; note?: string | null }) {
    const { data, error } = await supabase
      .from('invite_sends')
      .insert({ guest_id: g.id, sent_by: sender, ...row })
      .select('id')
      .single();
    if (error) {
      fail(say("Could not record the send","Bhejne ka record save nahi hua","भेजने का रिकॉर्ड दर्ज नहीं हुआ"), error.message);
      return;
    }
    await reloadSends();
    const id = (data as { id: string }).id;
    notifications.show({
      id: `send-${id}`,
      color: 'teal',
      autoClose: 12000,
      withCloseButton: true,
      title: kinds[row.kind]+' · '+say('Recorded','Save ho gaya','दर्ज हुआ'),
      message: (
        <UndoMessage
          text={g.name+' · '+channels[row.channel]+' · '+OWNER_LABEL[sender]}
          onUndo={async () => {
            notifications.hide(`send-${id}`);
            const { error: e } = await supabase.from('invite_sends').delete().eq('id', id);
            if (e) fail(say("Could not undo","Badlaav waapas nahi hua","बदलाव वापस नहीं हुआ"), e.message);
            await reloadSends();
          }}
        />
      ),
    });
  }

  async function removeSend(s: InviteSend, g: TrackedGuest) {
    const ok = await confirmDanger({
      title: say("Remove this send?","Bhejne ka record hataayein?","भेजने का रिकॉर्ड हटाएँ?"),
      message: [g.name, kinds[s.kind], shortDate(s.sent_at),OWNER_LABEL[s.sent_by],say('Removal will be recorded in Activity.','Hataane ka record Activity mein rahega.','हटाने का रिकॉर्ड गतिविधि में रहेगा।')].join(' · '),
      confirmLabel: say("Remove","Hataayein","हटाएँ"),
    });
    if (!ok) return;
    const { error } = await supabase.from('invite_sends').delete().eq('id', s.id);
    if (error) fail(say("Could not remove","Hata nahi paaye","हटा नहीं पाए"), error.message);
    await reloadSends();
  }

  async function reassign(g: TrackedGuest, o: Owner) {
    const { error } = await supabase.from('guests').update({ handled_by: o }).eq('id', g.id);
    if (error) return fail(say("Could not change who handles it","Zimmedaari nahi badli","ज़िम्मेदारी नहीं बदली"), error.message);
    notifications.show({ color: 'teal', message: g.name+' · '+say('Assigned to','Zimmedaari','ज़िम्मेदारी')+' · '+OWNER_LABEL[o] });
    await reloadGuests();
  }

  const ownerData = [
    ...(me ? [{ value: me, label:say('Mine','Mere','मेरे') }] : []),
    ...OWNERS.filter((o) => o !== me).map((o) => ({ value: o, label: OWNER_LABEL[o] })),
    { value: 'all', label:say('Everyone','Sabhi','सभी') },
  ];

  return (
    <Stack gap="md">
      <Alert color="blue" variant="light" title={say("Replies from reusable links","Shared link se aaye jawaab","साझा लिंक से आए जवाब")}>
        <Link to="/guests?tab=replies">{say('View replies','Jawaab dekhein','जवाब देखें')}</Link> · {say('Match each reply to the right family.', 'Har jawaab ko sahi parivaar se jodein.', 'हर जवाब को सही परिवार से जोड़ें।')}
      </Alert>
      <NativeSelect size="md" value={owner} onChange={e=>setOwner(e.currentTarget.value as OwnerFilter)} data={ownerData} label={say('Whose guests?', 'Kiske mehmaan?', 'किसके मेहमान?')} />
      <Group justify="flex-end">
        <Button component={Link} to={`/guests/cards?owner=${owner}`} variant="light" size="sm">{say("Print cards with QR","QR waale card print karein","QR वाले कार्ड प्रिंट करें")}</Button>
      </Group>

      <div className="ruled-cols">
        {shownOwners.map((o) => {
          const c = counts[o];
          const total = Math.max(1, c.households);
          return (
            <div key={o}>
              <Group justify="space-between" align="baseline" gap="xs">
                <Title order={2} size="h3">{OWNER_LABEL[o]}</Title>
                <Text size="sm" c="dimmed">
                  {c.households} {say('households','parivaar','परिवार')} · {c.people} {say('people','log','लोग')}
                </Text>
              </Group>
              <Text mt="xs">
                {say('Invitations sent','Nyote bheje','न्योते भेजे')} <b>{c.sent}</b> / {c.households} · {say('Replies','Jawaab','जवाब')} <b>{c.replied}</b>
              </Text>
              <Progress.Root size={12} mt={8} aria-hidden>
                <Progress.Section value={(c.sent / total) * 100} color="teal" />
              </Progress.Root>
              <Stack gap={2} mt="sm">
                {days.map((d) => {
                  const b = c.byDay[d.date];
                  return (
                    <Text key={d.date} size="sm">
                      <Text span fw={600}>
                        {lang==='hi'?new Date(d.date+'T00:00:00').toLocaleDateString('hi-IN',{day:'numeric',month:'short'}):d.label} ·
                      </Text>{' '}
                      {b.coming} {say('yes','haan','हाँ')}{b.maybe ? ', '+b.maybe+' '+say('maybe','shaayad','शायद') : ''} · {b.invited} {say('invited','bulaaye','बुलाए')}
                    </Text>
                  );
                })}
                <Text size="sm" c="dimmed">
                  {say('Cards','Card','कार्ड')} · {c.cards.both} {say('both days','dono din','दोनों दिन')}, {c.cards.day2} {say('15 Feb whole day','15 Feb poora din','15 फ़रवरी पूरा दिन')}, {c.cards.wedding} {say('wedding only','sirf shaadi','सिर्फ़ शादी')}
                </Text>
              </Stack>
            </div>
          );
        })}
      </div>

      <FilterChips
        value={stage}
        onChange={setStage}
        options={(
          [
            ['all',say('All','Sabhi','सभी')],
            ['to_send',say('To send','Bhejna baaki','भेजना बाकी')],
            ['remind',say('Reminder due','Yaad dilaayein','याद दिलाएँ')],
            ['waiting',say('Waiting','Jawaab baaki','जवाब बाकी')],
            ['replied',say('Replied','Jawaab aaya','जवाब आया')],
          ] as [StageFilter, string][]
        ).map(([value, label]) => ({ value, label, n: stageCount(value) }))}
      />

      <Group gap="sm" align="flex-end" wrap="wrap">
        <TextInput style={{ flex: 1, minWidth: 200 }} size="md" leftSection={<Icon name="search" />} placeholder={say("Search a name","Naam dhoondhein","नाम खोजें")} aria-label={say("Search households","Parivaar dhoondhein","परिवार खोजें")} value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        <Select
          size="md"
          label={say("Sending as","Kaun bhej raha hai?","कौन भेज रहा है?")}
          w={140}
          allowDeselect={false}
          data={OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] }))}
          value={sender}
          onChange={(v) => v && setSender(v as Owner)}
        />
      </Group>

      <Group justify="space-between" align="center">
        <Text size="sm" c="dimmed">{say('Households shown','Parivaar','परिवार')} · {visible.length}</Text>
        <SegmentedControl aria-label={say("Invitation view","Nyote kaise dikhein?","न्योते कैसे दिखें?")} value={view} onChange={(v) => setView(v as 'table' | 'list')} data={[{ value: 'table', label:say('Table','Table','तालिका') }, { value: 'list', label:say('List','List','सूची') }]} />
      </Group>
      {view === 'table' ? (
        <InvitationTable guests={visible} tracks={tracks} unlocked={isUnlocked} onSend={setSending} onMark={setMarking} onAnswer={onAnswer} onRefresh={reloadGuests} />
      ) : visible.length === 0 ? (
        <EmptyState icon="mailbox" title={say("Nothing here","Kuch nahi mila","कुछ नहीं मिला")} hint={stage === 'all' ? say("No households for this person yet.","Abhi inki list mein koi parivaar nahi hai.","अभी इनकी सूची में कोई परिवार नहीं है।") : say("Try another filter.","Doosra filter chunein.","दूसरा फ़िल्टर चुनें।")} />
      ) : (
        <Stack gap="sm">
          {groups.map((grp) => (
            <section key={labels[grp.label]} style={{ marginTop: 20 }}>
              <Title order={2} size="h3" mb={8}>
                {labels[grp.label]}{' '}
                <Text span size="md" c="dimmed" ff="text">
                  {grp.rows.length}
                </Text>
              </Title>
              <div className="ruled">
              {grp.rows.map((g) => {
            const t = tracks[g.id];
            const hasPhone = (phonesOf.get(g.id) ?? []).length > 0;
            return (
              <div key={g.id} className="invite-row invite-translated">
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
                  <div style={{ minWidth: 0 }}>
                    <Text fz={20} fw={600} lh={1.3}>
                      {g.name}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {g.persons} {say(g.persons===1?'person':'people','log','लोग')}
                      {g.list_group ? `, ${g.list_group}` : ''}
                    </Text>
                  </div>
                  {isUnlocked ? (
                    <Menu position="bottom-end">
                      <Menu.Target>
                        <Button size="md" variant="subtle" color="gray" style={{ flexShrink: 0 }} rightSection={<Icon name="down" size={14} />}>
                          {OWNER_LABEL[g.handled_by]}
                        </Button>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Label>{say("Who handles this household","Is parivaar ko kaun bulaayega?","इस परिवार को कौन बुलाएगा?")}</Menu.Label>
                        {OWNERS.map((o) => (
                          <Menu.Item key={o} disabled={o === g.handled_by} onClick={() => void reassign(g, o)}>
                            {OWNER_LABEL[o]}
                          </Menu.Item>
                        ))}
                      </Menu.Dropdown>
                    </Menu>
                  ) : owner === 'all' ? (
                    <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
                      {OWNER_LABEL[g.handled_by]}
                    </Text>
                  ) : null}
                </Group>

                <Stack gap={8}>
                  <StatusLine track={t} />
                  <DayChips track={t} />
                </Stack>

                <div className="invite-actions">
                  <Button size="lg" color="teal" variant={t.stage === 'replied' ? 'default' : 'filled'} onClick={() => setSending(g)}>
                    {t.stage === 'replied' ? say('Message again','Phir message karein','फिर संदेश भेजें') : t.lastInvite ? say('Send reminder','Yaad dilaayein','याद दिलाएँ') : say('Send on WhatsApp','WhatsApp par bhejein','WhatsApp पर भेजें')}
                  </Button>
                  <Button size="lg" variant="default" onClick={() => setMarking(g)}>
                    {say("Mark sent","Bheja hua darj karein","भेजा हुआ दर्ज करें")}
                  </Button>
                  {isUnlocked && (
                    <Button size="lg" variant="default" onClick={() => onAnswer(g.id)}>
                      {say("Set answers","Jawaab likhein","जवाब लिखें")}
                    </Button>
                  )}
                </div>
                {!hasPhone && (
                  <Text size="xs" c="dimmed" className="invite-more">
                    {say("No phone number saved: WhatsApp will ask whom to send it to.","Number nahi hai. WhatsApp mein naam chunein.","नंबर नहीं है। WhatsApp में नाम चुनें।")}
                  </Text>
                )}

                {t.sends.length > 0 && (
                  <Box component="details" className="invite-more">
                    <Text component="summary" size="sm" c="dimmed" style={{ cursor: 'pointer',minHeight:48,paddingBlock:12 }}>
                      {say("History","Pichhle nyote","पिछले न्योते")} ({t.sends.length})
                    </Text>
                    <Stack gap={4} mt={6}>
                      {t.sends.map((s) => (
                        <Group key={s.id} justify="space-between" wrap="wrap" gap="xs">
                          <Text size="sm">
                            {shortDate(s.sent_at)}, {kinds[s.kind]}, {channels[s.channel]}, {OWNER_LABEL[s.sent_by]}
                            {s.note ? `, ${s.note}` : ''}
                          </Text>
                          {isUnlocked && (
                            <Button size="sm" variant="subtle" color="red" onClick={() => void removeSend(s, g)}>
                              {say("Remove","Hataayein","हटाएँ")}
                            </Button>
                          )}
                        </Group>
                      ))}
                    </Stack>
                  </Box>
                )}
              </div>
            );
          })}
              </div>
            </section>
          ))}
        </Stack>
      )}

      {sending && (
        <SendModal
          key={sending.id}
          guest={sending}
          track={tracks[sending.id]}
          sender={sender}
          siteUrl={siteUrl}
          phones={phonesOf.get(sending.id) ?? []}
          onClose={() => setSending(null)}
          onSent={(kind) => void logSend(sending, { kind, channel: 'whatsapp' })}
          reloadGuests={reloadGuests}
        />
      )}
      {marking && (
        <MarkSentModal
          key={marking.id}
          guest={marking}
          sender={sender}
          defaultKind={tracks[marking.id].lastInvite ? 'reminder' : 'invite'}
          onClose={() => setMarking(null)}
          onSave={(row) => logSend(marking, row)}
        />
      )}
    </Stack>
  );
}

// The message is editable before WhatsApp opens. Record the send only after the user confirms it was sent.
function SendModal({
  guest,
  track,
  sender,
  siteUrl,
  phones,
  onClose,
  onSent,
  reloadGuests,
}: {
  guest: TrackedGuest;
  track: HouseholdTrack;
  sender: Owner;
  siteUrl: string | null;
  phones: GuestContact[];
  onClose: () => void;
  onSent: (kind: SendKind) => void;
  reloadGuests: () => Promise<void> | void;
}) {
  const {t:say}=useLanguage();
  const kind: 'invite' | 'reminder' = track.lastInvite ? 'reminder' : 'invite';
  // The three reusable links do not depend on a household-specific code.
  const [lang, setLangState] = useState<Lang>(guest.invite_lang === 'hi' ? 'hi' : 'en');
  const [sharing, setSharing] = useState(false);
  const [opened, setOpened] = useState(false);
  const card = cardPath(track.kind, lang);
  async function saveGuest(row: { invite_lang?: Lang }) {
    const { error } = await supabase.from('guests').update(row).eq('id', guest.id);
    if (error) return fail(say("Could not save","Save nahi hua","दर्ज नहीं हुआ"), error.message);
    await reloadGuests();
  }
  const [phone, setPhone] = useState<string | null>(phones[0]?.value ?? null);
  const hasExtraDay = track.days.some((d) => !['2027-02-14', '2027-02-15'].includes(d.date));
  const link = hasExtraDay ? null : sharedInviteLink(siteUrl, track.kind, guest.side);
  const [roman, setRomanState] = useState(() => readLocal(ROMAN_KEY) === '1');
  const make = (l: Lang, lk: string | null, r = roman) => inviteMessage({ lang: l === 'hi' && r ? 'hinglish' : l, kind, name: guest.name, days: track.days.map((d) => d.date), link: lk, sender, weddingOnly: track.kind === 'wedding' && guest.side !== 'bride' });
  const [text, setText] = useState(() => make(lang, link));
  const setLang = (l: Lang) => {
    setLangState(l);
    setText(make(l, link));
    void saveGuest({ invite_lang: l });
  };
  function open() {
    window.open(whatsappSendUrl(phone, text), '_blank', 'noopener');
    setOpened(true);
  }

  // The card PDF, fetched as soon as the dialog knows which one, so the tap can share it at once: phones only allow the
  // share sheet straight from a tap, and browsers block a WhatsApp window opened after a wait.
  const [loaded, setLoaded] = useState<{ path: string; file?: File; error?: string } | null>(null);
  const cardFile = card && loaded?.path === card ? (loaded.file ?? null) : null;
  const cardError = card && loaded?.path === card ? (loaded.error ?? null) : null;
  useEffect(() => {
    if (!card) return;
    let live = true;
    (async () => {
      const { data, error } = await supabase.storage.from(CARD_BUCKET).createSignedUrl(card, 600);
      if (error || !data) throw new Error(error?.message ?? 'no link');
      const r = await fetch(data.signedUrl);
      if (!r.ok) throw new Error(`card not found (${r.status})`);
      const name = `Pranjal_Paridhi_Wedding_${lang === 'hi' ? 'Hindi' : 'English'}.pdf`;
      return new File([await r.blob()], name, { type: 'application/pdf' });
    })()
      .then((file) => live && setLoaded({ path: card, file }))
      .catch((e) => live && setLoaded({ path: card, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [card, lang]);

  // Download the card, then open WhatsApp with the text to attach it there. Both happen inside the tap.
  function downloadAndOpen(file: File) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    open();
  }

  function shareCard() {
    if (!cardFile) return;
    if (!canShareFiles(navigator)) return downloadAndOpen(cardFile);
    setSharing(true);
    navigator
      .share({ files: [cardFile], text })
      .then(() => setOpened(true))
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return; // the share sheet was closed
        downloadAndOpen(cardFile); // refused (e.g. NotAllowedError): fall back
      })
      .finally(() => setSharing(false));
  }

  return (
    <Modal opened onClose={onClose} title={<Text fw={600} fz="lg">{kind === 'invite' ? say('Send invite','Nyota bhejein','न्योता भेजें') : say('Send reminder','Yaad dilaayein','याद दिलाएँ')}: {guest.name}</Text>} size="lg" fullScreen={window.innerWidth < 600}>
      <Stack>
        <Text fw={600}>{say('Message language','Message ki bhasha','संदेश की भाषा')}</Text><SegmentedControl aria-label={say('Message language','Message ki bhasha','संदेश की भाषा')}
          size="md"
          fullWidth
          value={lang}
          onChange={(v) => setLang(v as Lang)}
          data={[
            { value: 'en', label: 'English' },
            { value: 'hi', label: 'हिंदी' },
          ]}
        />
        {lang === 'hi' && (
          <Switch
            size="md"
            label={say("Write it in Roman letters (Hinglish)","Hindi ko English aksharon mein likhein","हिंदी को अंग्रेज़ी अक्षरों में लिखें")}
            checked={roman}
            onChange={(e) => {
              const r = e.currentTarget.checked;
              writeLocal(ROMAN_KEY, r ? '1' : '0');
              setRomanState(r);
              setText(make(lang, link, r));
            }}
          />
        )}
        {phones.length > 1 && (
          <Select
            size="md"
            label={say("Send to","Kisko bhejein?","किसे भेजें?")}
            allowDeselect={false}
            data={phones.map((p) => ({ value: p.value, label: `${p.person}: ${p.value}` }))}
            value={phone}
            onChange={setPhone}
          />
        )}
        {phones.length === 1 && (
          <Text size="sm">
            {say('To','Kisko','किसे')} · {phones[0].person}: {phones[0].value}
          </Text>
        )}
        {phones.length === 0 && (
          <Text size="sm" c="dimmed">
            {say("No number saved. WhatsApp will open and ask whom to send it to.","Number nahi hai. WhatsApp mein naam chunein.","नंबर नहीं है। WhatsApp में नाम चुनें।")}
          </Text>
        )}
        {link ? <Text size="sm" c="dimmed">{say("This reusable link does not identify a household. Match replies to guests in the planner.","Yeh sabke liye ek hi link hai. Jawaab aane par sahi parivaar chunein.","यह सबके लिए एक ही लिंक है। जवाब आने पर सही परिवार चुनें।")}</Text> : (
          <Alert color="yellow" variant="light">{!siteUrl ? say("Set the invite site address in Guests, Replies first.","Pehle Mehmaan ke Jawaab mein nyote ka link daalein.","पहले मेहमान के जवाब में न्योते का लिंक डालें।") : hasExtraDay ? say("This household has an additional day that is not included in the three reusable links. Arrange its invitation separately.","Is parivaar ke liye ek aur din hai. Uska nyota alag bhejein.","इस परिवार के लिए एक और दिन है। उसका न्योता अलग भेजें।") : say("Choose a supported invitation day before sending a reusable link.","Pehle nyote ke liye sahi din chunein.","पहले न्योते के लिए सही दिन चुनें।")}</Alert>
        )}
        {!MESSAGE_APPROVED && (
          <Alert color="orange" variant="light" title={say("Wording not approved yet","Message abhi manzoor nahi hua","संदेश अभी मंज़ूर नहीं हुआ")}>
            <Text size="sm">{say("Papa has not approved this message yet. Don't send it until he has, or change the text first.","Papa ne abhi haan nahi kahi hai. Unki haan ke baad bhejein ya pehle message badlein.","पापा ने अभी हाँ नहीं कही है। उनकी हाँ के बाद भेजें या पहले संदेश बदलें।")}</Text>
          </Alert>
        )}
        <Textarea size="md" autosize minRows={8} value={text} onChange={(e) => setText(e.currentTarget.value)} aria-label={say("Message","Message","संदेश")} />
        <Text size="xs" c="dimmed">
          {say('Send in WhatsApp first. Then confirm below to record who sent it.', 'Pehle WhatsApp par bhejein. Phir neeche confirm karein.', 'पहले WhatsApp पर भेजें। फिर नीचे पुष्टि करें।')} · {OWNER_LABEL[sender]}
        </Text>
        {card ? (
          <>
            <Text size="xs" c="dimmed">{say("The PDF comes from planner storage; check that it is the latest version before sharing.","Bhejne se pehle dekhein ki PDF nayi waali hai.","भेजने से पहले देखें कि PDF नई वाली है।")}</Text>
            <Button size="xl" color="teal" loading={sharing || (!cardFile && !cardError)} disabled={!cardFile || !link} onClick={shareCard}>
              {say("Share card and message","Card aur message bhejein","कार्ड और संदेश भेजें")}
            </Button>
            {cardError && (
              <Text size="xs" c="red">
                {say('Could not load the card','Card nahi khula','कार्ड नहीं खुला')} ({cardError}). {say('Upload under','Yahaan upload karein','यहाँ अपलोड करें')} Storage / invite-cards / {card}
              </Text>
            )}
          </>
        ) : (
          <Text size="xs" c="dimmed">
            {say("No WhatsApp card for this household's days.","In dinon ke liye WhatsApp card nahi hai.","इन दिनों के लिए WhatsApp कार्ड नहीं है।")}
          </Text>
        )}
        <Button size={card ? 'md' : 'xl'} variant={card ? 'light' : 'filled'} color="teal" disabled={!link} onClick={open}>
          {say("Open WhatsApp with the message only","Sirf message ke saath WhatsApp kholein","सिर्फ़ संदेश के साथ WhatsApp खोलें")}
        </Button>
        {opened && <Button variant="filled" onClick={() => { onSent(kind); onClose(); }}>{say("I sent it — record as sent","Maine bhej diya, darj karein","मैंने भेज दिया, दर्ज करें")}</Button>}
      </Stack>
    </Modal>
  );
}

const CHANNELS: SendChannel[] = ['call', 'in_person', 'card', 'whatsapp', 'other'];

// Record an invite given some other way: a call, a visit, a printed card. The date defaults to today.
function MarkSentModal({
  guest,
  sender,
  defaultKind,
  onClose,
  onSave,
}: {
  guest: TrackedGuest;
  sender: Owner;
  defaultKind: SendKind;
  onClose: () => void;
  onSave: (row: { kind: SendKind; channel: SendChannel; sent_at?: string; note?: string | null }) => Promise<void>;
}) {
  const {say,channels,kinds}=useInviteLabels();
  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [channel, setChannel] = useState<SendChannel>('call');
  const [kind, setKind] = useState<SendKind>(defaultKind);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    // Today keeps the exact time; an earlier day is recorded at noon India time.
    const sent_at = date === today ? undefined : new Date(`${date}T12:00:00+05:30`).toISOString();
    await onSave({ kind, channel, sent_at, note: note.trim() || null });
    setSaving(false);
    onClose();
  }

  return (
    <Modal opened onClose={onClose} title={<Text fw={600} fz="lg">{say('Mark sent','Bheja hua darj karein','भेजा हुआ दर्ज करें')} · {guest.name}</Text>} size="md">
      <Stack>
        <Text size="sm" fw={600}>
          {say("How?","Kaise bheja?","कैसे भेजा?")}
        </Text>
        <SimpleGrid cols={{base:1,xs:2}} spacing="xs">
          {CHANNELS.map((c) => (
            <Button key={c} size="lg" variant={channel === c ? 'filled' : 'default'} aria-pressed={channel === c} onClick={() => setChannel(c)}>
              {channels[c]}
            </Button>
          ))}
        </SimpleGrid>
        <NativeSelect label={say("What was sent","Kya bheja?","क्या भेजा?")}
          size="md"
          value={kind}
          onChange={(e) => setKind(e.currentTarget.value as SendKind)}
          data={(['invite', 'reminder', 'save_the_date'] as SendKind[]).map((k) => ({ value: k, label: kinds[k] }))}
        />
        <TextInput size="md" type="date" label={say("When","Kab bheja?","कब भेजा?")} value={date} max={today} onChange={(e) => setDate(e.currentTarget.value || today)} />
        <TextInput size="md" label={say("Note (optional)","Note (zaroori nahi)","नोट (ज़रूरी नहीं)")} maxLength={300} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        <Text size="xs" c="dimmed">
          {say('Sent by','Bhejne waale','भेजने वाले')} · {OWNER_LABEL[sender]}
        </Text>
        <Button size="lg" onClick={() => void save()} loading={saving}>
          {say("Save","Save karein","दर्ज करें")}
        </Button>
      </Stack>
    </Modal>
  );
}
