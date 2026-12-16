import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Group, Menu, Modal, Progress, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, Textarea, TextInput, Title } from '@mantine/core';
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
import { cleanStem, inviteLink, nameCode, nameStem, type InviteCode, type InviteReply } from '../lib/replies';
import {
  CARD_BUCKET,
  CHANNEL_LABEL,
  KIND_LABEL,
  canShareFiles,
  cardPath,
  OWNERS,
  OWNER_LABEL,
  countByOwner,
  MESSAGE_APPROVED,
  inviteMessage,
  ownerForProfile,
  shortDate,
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

export type TrackedGuest = {
  id: string;
  name: string;
  persons: number;
  list_group: string | null;
  relation: string | null;
  handled_by: Owner;
  invite_lang?: string | null;
  invite_photos?: string | null;
};

type OwnerFilter = Owner | 'all';
type StageFilter = 'all' | 'to_send' | 'remind' | 'waiting' | 'replied';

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
  if (track.days.length === 0) return <Text size="sm" c="dimmed">Not invited to any day yet</Text>;
  return (
    <Stack gap={4}>
      {track.days.map((d) => {
        const parts = [
          d.coming > 0 && { t: `${d.coming} yes`, c: 'teal' },
          d.maybe > 0 && { t: `${d.maybe} maybe`, c: 'orange' },
          d.declined > 0 && { t: `${d.declined} no`, c: 'red' },
          d.noReply > 0 && { t: `${d.noReply} no reply`, c: 'dimmed' },
        ].filter(Boolean) as { t: string; c: string }[];
        return (
          <Group key={d.date} gap={8} wrap="wrap">
            <Text size="sm" fw={600} w={56}>
              {shortDay(d.date)}
            </Text>
            {track.kind === 'wedding' && d.date === WEDDING_DAY && (
              <Text size="sm" c="grape" fw={600}>
                wedding only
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
          Reply from the invite site waiting for review ({shortDate(track.pendingReply.submitted_at)})
        </Text>
      )}
    </Stack>
  );
}

function StatusLine({ track }: { track: HouseholdTrack }) {
  const s = track.lastInvite;
  if (track.needsReminder)
    return (
      <Text fw={600} c="orange">
        Reminder due, invite sent {track.daysSinceInvite} days ago
      </Text>
    );
  if (track.stage === 'replied')
    return (
      <Text fw={600} c="teal">
        Replied{s ? `, sent ${shortDate(s.sent_at)} by ${OWNER_LABEL[s.sent_by]}` : ''}
      </Text>
    );
  if (s)
    return (
      <Text fw={600} c="blue">
        Sent {shortDate(s.sent_at)} by {OWNER_LABEL[s.sent_by]}, {CHANNEL_LABEL[s.channel]}
      </Text>
    );
  return (
    <Text fw={600} c="dimmed">
      Not sent yet
    </Text>
  );
}

// The invite tracker: each of Pranjal, Papa and Puru sees the households they handle, sends each invite from their
// own phone (WhatsApp opens with the message filled in; they press send), marks calls, cards and visits by hand, and
// sees who has replied for each day. Every send is logged with who sent it and when.
export function InviteTracker({
  guests,
  invites,
  days,
  sends,
  replies,
  codes,
  siteUrl,
  contacts,
  isUnlocked,
  onAnswer,
  reloadSends,
  reloadCodes,
  reloadGuests,
}: {
  guests: TrackedGuest[];
  invites: Invite[];
  days: RsvpDay[];
  sends: InviteSend[];
  replies: InviteReply[];
  codes: InviteCode[];
  siteUrl: string | null;
  contacts: GuestContact[];
  isUnlocked: boolean;
  onAnswer: (guestId: string) => void;
  reloadSends: () => Promise<void> | void;
  reloadCodes: () => Promise<void> | void;
  reloadGuests: () => Promise<void> | void;
}) {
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
  const codeOf = useMemo(() => new Map(codes.filter((c) => !c.revoked_at).map((c) => [c.guest_id, c.code])), [codes]);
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
  const groups = ['Reminder due', 'To send', 'Waiting for a reply', 'Replied', 'Not invited to a day yet']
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
      fail('Could not record the send', error.message);
      return;
    }
    await reloadSends();
    const id = (data as { id: string }).id;
    notifications.show({
      id: `send-${id}`,
      color: 'teal',
      autoClose: 12000,
      withCloseButton: true,
      title: `${KIND_LABEL[row.kind]} recorded`,
      message: (
        <UndoMessage
          text={`${g.name}: ${CHANNEL_LABEL[row.channel]}, by ${OWNER_LABEL[sender]}.`}
          onUndo={async () => {
            notifications.hide(`send-${id}`);
            const { error: e } = await supabase.from('invite_sends').delete().eq('id', id);
            if (e) fail('Could not undo', e.message);
            await reloadSends();
          }}
        />
      ),
    });
  }

  async function removeSend(s: InviteSend, g: TrackedGuest) {
    const ok = await confirmDanger({
      title: 'Remove this send?',
      message: `${KIND_LABEL[s.kind]} to ${g.name} on ${shortDate(s.sent_at)} by ${OWNER_LABEL[s.sent_by]} will be taken off the log. This is recorded in the activity log.`,
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    const { error } = await supabase.from('invite_sends').delete().eq('id', s.id);
    if (error) fail('Could not remove', error.message);
    await reloadSends();
  }

  async function reassign(g: TrackedGuest, o: Owner) {
    const { error } = await supabase.from('guests').update({ handled_by: o }).eq('id', g.id);
    if (error) return fail('Could not change who handles it', error.message);
    notifications.show({ color: 'teal', message: `${g.name} is now ${OWNER_LABEL[o]}'s.` });
    await reloadGuests();
  }

  const ownerData = [
    ...(me ? [{ value: me, label: 'Mine' }] : []),
    ...OWNERS.filter((o) => o !== me).map((o) => ({ value: o, label: OWNER_LABEL[o] })),
    { value: 'all', label: 'Everyone' },
  ];

  return (
    <Stack gap="md">
      <SegmentedControl size="md" fullWidth value={owner} onChange={(v) => setOwner(v as OwnerFilter)} data={ownerData} aria-label="Whose households" />
      <Group justify="flex-end">
        <Button component={Link} to={`/guests/cards?owner=${owner}`} variant="light" size="sm">Print cards with QR</Button>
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
                  {c.households} households, {c.people} people
                </Text>
              </Group>
              <Text mt="xs">
                <b>{c.sent}</b> of {c.households} invites sent, <b>{c.replied}</b> replied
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
                        {d.label}:
                      </Text>{' '}
                      {b.coming} yes{b.maybe ? `, ${b.maybe} maybe` : ''} of {b.invited} invited
                    </Text>
                  );
                })}
                <Text size="sm" c="dimmed">
                  Cards: {c.cards.both} both days, {c.cards.day2} 15 Feb whole day, {c.cards.wedding} wedding only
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
            ['all', 'All'],
            ['to_send', 'To send'],
            ['remind', 'Reminder due'],
            ['waiting', 'Waiting'],
            ['replied', 'Replied'],
          ] as [StageFilter, string][]
        ).map(([value, label]) => ({ value, label, n: stageCount(value) }))}
      />

      <Group gap="sm" align="flex-end" wrap="wrap">
        <TextInput style={{ flex: 1, minWidth: 200 }} size="md" leftSection={<Icon name="search" />} placeholder="Search a name" aria-label="Search households" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        <Select
          size="md"
          label="Sending as"
          w={140}
          allowDeselect={false}
          data={OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] }))}
          value={sender}
          onChange={(v) => v && setSender(v as Owner)}
        />
      </Group>

      {visible.length === 0 ? (
        <EmptyState icon="mailbox" title="Nothing here" hint={stage === 'all' ? 'No households for this person yet.' : 'Try another filter.'} />
      ) : (
        <Stack gap="sm">
          {groups.map((grp) => (
            <section key={grp.label} style={{ marginTop: 20 }}>
              <Title order={2} size="h3" mb={8}>
                {grp.label}{' '}
                <Text span size="md" c="dimmed" ff="text">
                  {grp.rows.length}
                </Text>
              </Title>
              <div className="ruled">
              {grp.rows.map((g) => {
            const t = tracks[g.id];
            const hasPhone = (phonesOf.get(g.id) ?? []).length > 0;
            return (
              <div key={g.id} className="invite-row">
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                  <div style={{ minWidth: 0 }}>
                    <Text fz={20} fw={600} lh={1.3}>
                      {g.name}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {g.persons} {g.persons === 1 ? 'person' : 'people'}
                      {g.list_group ? `, ${g.list_group}` : ''}
                    </Text>
                  </div>
                  {isUnlocked ? (
                    <Menu position="bottom-end">
                      <Menu.Target>
                        <Button size="compact-md" variant="subtle" color="gray" style={{ flexShrink: 0 }} rightSection={<Icon name="down" size={14} />}>
                          {OWNER_LABEL[g.handled_by]}
                        </Button>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Label>Who handles this household</Menu.Label>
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
                    {t.stage === 'replied' ? 'Message again' : t.lastInvite ? 'Send reminder' : 'Send on WhatsApp'}
                  </Button>
                  <Button size="lg" variant="default" onClick={() => setMarking(g)}>
                    Mark sent
                  </Button>
                  {isUnlocked && (
                    <Button size="lg" variant="default" onClick={() => onAnswer(g.id)}>
                      Set answers
                    </Button>
                  )}
                </div>
                {!hasPhone && (
                  <Text size="xs" c="dimmed" className="invite-more">
                    No phone number saved: WhatsApp will ask whom to send it to.
                  </Text>
                )}

                {t.sends.length > 0 && (
                  <Box component="details" className="invite-more">
                    <Text component="summary" size="sm" c="dimmed" style={{ cursor: 'pointer' }}>
                      History ({t.sends.length})
                    </Text>
                    <Stack gap={4} mt={6}>
                      {t.sends.map((s) => (
                        <Group key={s.id} justify="space-between" wrap="nowrap" gap="xs">
                          <Text size="sm">
                            {shortDate(s.sent_at)}, {KIND_LABEL[s.kind]}, {CHANNEL_LABEL[s.channel]}, {OWNER_LABEL[s.sent_by]}
                            {s.note ? `, ${s.note}` : ''}
                          </Text>
                          {isUnlocked && (
                            <Button size="compact-xs" variant="subtle" color="red" onClick={() => void removeSend(s, g)}>
                              Remove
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
          code={codeOf.get(sending.id) ?? null}
          takenCodes={codes.map((c) => c.code)}
          siteUrl={siteUrl}
          phones={phonesOf.get(sending.id) ?? []}
          onClose={() => setSending(null)}
          onSent={(kind) => void logSend(sending, { kind, channel: 'whatsapp' })}
          reloadCodes={reloadCodes}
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

// The message to send, in English or Hindi, editable before WhatsApp opens. Opening WhatsApp records the send
// (Undo is offered straight away, in case it was not sent).
function SendModal({
  guest,
  track,
  sender,
  code,
  takenCodes,
  siteUrl,
  phones,
  onClose,
  onSent,
  reloadCodes,
  reloadGuests,
}: {
  guest: TrackedGuest;
  track: HouseholdTrack;
  sender: Owner;
  code: string | null;
  takenCodes: string[];
  siteUrl: string | null;
  phones: GuestContact[];
  onClose: () => void;
  onSent: (kind: SendKind) => void;
  reloadCodes: () => Promise<void> | void;
  reloadGuests: () => Promise<void> | void;
}) {
  const kind: 'invite' | 'reminder' = track.lastInvite ? 'reminder' : 'invite';
  // Language and photo set belong to the household: they pick its card and how its invite page looks.
  const [lang, setLangState] = useState<Lang>(guest.invite_lang === 'hi' ? 'hi' : 'en');
  const [photos, setPhotosState] = useState<'all' | 'roka'>(guest.invite_photos === 'roka' ? 'roka' : 'all');
  const [sharing, setSharing] = useState(false);
  const card = cardPath(track.kind, lang);
  async function saveGuest(row: { invite_lang?: Lang; invite_photos?: 'all' | 'roka' }) {
    const { error } = await supabase.from('guests').update(row).eq('id', guest.id);
    if (error) return fail('Could not save', error.message);
    await reloadGuests();
  }
  const [phone, setPhone] = useState<string | null>(phones[0]?.value ?? null);
  const [making, setMaking] = useState(false);
  const link = code && siteUrl ? inviteLink(code, siteUrl) : null;
  const [roman, setRomanState] = useState(() => readLocal(ROMAN_KEY) === '1');
  const make = (l: Lang, lk: string | null, r = roman) => inviteMessage({ lang: l === 'hi' && r ? 'hinglish' : l, kind, name: guest.name, days: track.days.map((d) => d.date), link: lk, sender, weddingOnly: track.kind === 'wedding' });
  const [text, setText] = useState(() => make(lang, link));
  const setLang = (l: Lang) => {
    setLangState(l);
    setText(make(l, link));
    void saveGuest({ invite_lang: l });
  };
  const setPhotos = (p: 'all' | 'roka') => {
    setPhotosState(p);
    void saveGuest({ invite_photos: p });
  };

  const [stem, setStem] = useState(() => nameStem(guest.name));

  async function makeLink() {
    setMaking(true);
    const c = nameCode(stem, new Set(takenCodes));
    const { error } = await supabase.from('invite_codes').upsert({ code: c, guest_id: guest.id, revoked_at: null }, { onConflict: 'guest_id' });
    setMaking(false);
    if (error) return fail('Could not make the link', error.message);
    await reloadCodes();
    if (siteUrl) setText(make(lang, inviteLink(c, siteUrl)));
  }

  function open() {
    window.open(whatsappSendUrl(phone, text), '_blank', 'noopener');
    onSent(kind);
    onClose();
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
      .then(() => {
        onSent(kind);
        onClose();
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return; // the share sheet was closed
        downloadAndOpen(cardFile); // refused (e.g. NotAllowedError): fall back
      })
      .finally(() => setSharing(false));
  }

  return (
    <Modal opened onClose={onClose} title={<Text fw={600} fz="lg">{kind === 'invite' ? 'Send invite' : 'Send reminder'}: {guest.name}</Text>} size="lg" fullScreen={window.innerWidth < 600}>
      <Stack>
        <SegmentedControl aria-label="Language"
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
            label="Write it in Roman letters (Hinglish)"
            checked={roman}
            onChange={(e) => {
              const r = e.currentTarget.checked;
              writeLocal(ROMAN_KEY, r ? '1' : '0');
              setRomanState(r);
              setText(make(lang, link, r));
            }}
          />
        )}
        <SegmentedControl aria-label="Photos on the invite page"
          size="sm"
          fullWidth
          value={photos}
          onChange={(v) => setPhotos(v as 'all' | 'roka')}
          data={[
            { value: 'all', label: 'All photos' },
            { value: 'roka', label: 'Roka photo only' },
          ]}
        />
        {phones.length > 1 && (
          <Select
            size="md"
            label="Send to"
            allowDeselect={false}
            data={phones.map((p) => ({ value: p.value, label: `${p.person}: ${p.value}` }))}
            value={phone}
            onChange={setPhone}
          />
        )}
        {phones.length === 1 && (
          <Text size="sm">
            To {phones[0].person}: {phones[0].value}
          </Text>
        )}
        {phones.length === 0 && (
          <Text size="sm" c="dimmed">
            No number saved. WhatsApp will open and ask whom to send it to.
          </Text>
        )}
        {!link && (
          <Alert color="yellow" variant="light">
            <Group justify="space-between" gap="xs">
              <Text size="sm">{siteUrl ? 'This household has no personal RSVP link yet.' : 'The invite site address is not set (Guests, Replies).'}</Text>
              {siteUrl && (
                <Group gap={6} wrap="nowrap" align="flex-end">
                  <TextInput
                    size="xs"
                    w={130}
                    label="Name in the code"
                    description="8 random characters are added"
                    value={stem}
                    onChange={(e) => setStem(cleanStem(e.currentTarget.value))}
                  />
                  <Button size="compact-md" variant="light" loading={making} disabled={stem.length < 3} onClick={() => void makeLink()}>
                    Make link
                  </Button>
                </Group>
              )}
            </Group>
          </Alert>
        )}
        {!MESSAGE_APPROVED && (
          <Alert color="orange" variant="light" title="Wording not approved yet">
            <Text size="sm">Papa has not approved this message yet. Don't send it until he has, or change the text first.</Text>
          </Alert>
        )}
        <Textarea size="md" autosize minRows={8} value={text} onChange={(e) => setText(e.currentTarget.value)} aria-label="Message" />
        <Text size="xs" c="dimmed">
          WhatsApp opens with this message. You press send there. It is recorded here as sent by {OWNER_LABEL[sender]}; you can undo it straight after.
        </Text>
        {card ? (
          <>
            <Button size="xl" color="teal" loading={sharing || (!cardFile && !cardError)} disabled={!cardFile} onClick={shareCard}>
              Share card and message
            </Button>
            {cardError && (
              <Text size="xs" c="red">
                The card could not be loaded ({cardError}). Upload it under Storage, invite-cards, as {card}.
              </Text>
            )}
          </>
        ) : (
          <Text size="xs" c="dimmed">
            No WhatsApp card for this household's days.
          </Text>
        )}
        <Button size={card ? 'md' : 'xl'} variant={card ? 'light' : 'filled'} color="teal" onClick={open}>
          Open WhatsApp with the message only
        </Button>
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
    <Modal opened onClose={onClose} title={<Text fw={600} fz="lg">Mark sent: {guest.name}</Text>} size="md">
      <Stack>
        <Text size="sm" fw={600}>
          How?
        </Text>
        <SimpleGrid cols={2} spacing="xs">
          {CHANNELS.map((c) => (
            <Button key={c} size="lg" variant={channel === c ? 'filled' : 'default'} aria-pressed={channel === c} onClick={() => setChannel(c)}>
              {CHANNEL_LABEL[c]}
            </Button>
          ))}
        </SimpleGrid>
        <SegmentedControl aria-label="What was sent"
          size="md"
          fullWidth
          value={kind}
          onChange={(v) => setKind(v as SendKind)}
          data={(['invite', 'reminder', 'save_the_date'] as SendKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <TextInput size="md" type="date" label="When" value={date} max={today} onChange={(e) => setDate(e.currentTarget.value || today)} />
        <TextInput size="md" label="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        <Text size="xs" c="dimmed">
          Recorded as sent by {OWNER_LABEL[sender]}.
        </Text>
        <Button size="lg" onClick={() => void save()} loading={saving}>
          Save
        </Button>
      </Stack>
    </Modal>
  );
}
