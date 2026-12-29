import { useHinglish, useLanguage } from '../hooks/useLanguage';
import { SharedReplies } from './SharedReplies';
import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Group, Paper, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { useEditMode } from '../hooks/useEditMode';
import { useProfile } from '../hooks/useProfile';
import type { InviteSettings } from '../hooks/useInviteReplies';
import type { Invite } from '../lib/rsvp';
import type { RoomStay } from '../lib/rooms';
import {
  inviteLink,
  latestNew,
  linksCsv,
  nameCode,
  nameStem,
  replyPlan,
  roomTally,
  type InviteCode,
  type InviteReply,
} from '../lib/replies';
import { confirmDanger } from '../lib/confirm';

type G = { id: string; name: string; persons: number };

const dayLabel = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const when = (t: string) =>
  new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nowIso = () => new Date().toISOString();
const ANSWER: Record<string, string> = { yes: 'Coming', maybe: 'Not sure', no: "Can't come" };

function fail(title: string, message: string) {
  notifications.show({ color: 'red', title, message });
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Replies from the invite site's personal links. Each reply is kept as sent; the couple applies it (it then sets the
// household's answers, and its room dates when it is in a room) or dismisses it. Nothing changes until Apply.
export function InviteReplies({
  guests,
  invites,
  roomStays,
  codes,
  replies,
  settings,
  reload,
  onApplied,
}: {
  guests: G[];
  invites: Invite[];
  roomStays: RoomStay[];
  codes: InviteCode[];
  replies: InviteReply[];
  settings: InviteSettings;
  reload: () => Promise<void>;
  onApplied: () => void;
}) {
  const { isUnlocked } = useEditMode();
  const { t } = useLanguage();
  const say = useHinglish();
  const { profile } = useProfile();
  const [site, setSite] = useState(settings.site_url ?? '');
  const [busy, setBusy] = useState(false);

  const guestById = useMemo(() => new Map(guests.map((g) => [g.id, g])), [guests]);
  const rooms = useMemo(() => roomTally(replies), [replies]);
  const daysOf = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const i of invites) m.set(i.guest_id, [...(m.get(i.guest_id) ?? []), i.event_date].sort());
    return m;
  }, [invites]);
  const toReview = useMemo(() => latestNew(replies), [replies]);
  const codeOf = useMemo(() => new Map(codes.filter((c) => !c.revoked_at).map((c) => [c.guest_id, c.code])), [codes]);
  const invited = guests.filter((g) => daysOf.has(g.id));
  const withoutCode = invited.filter((g) => !codeOf.has(g.id));
  const siteOk = /^https:\/\/\S+$/.test(settings.site_url ?? '');

  async function setOpen(open: boolean) {
    const ok = await confirmDanger(
      open
        ? {
            title: say('Open replies?', 'Jawaab lena shuru karein?'),
            message: say(
              'Anyone with a personal link can then send an answer for that household. Replies still wait here for you to apply them.',
              'Personal link waala koi bhi us parivaar ka jawaab bhej sakta hai. Aapke dekhne aur lagaane tak jawaab yahin rahenge.',
            ),
            confirmLabel: say('Open replies', 'Jawaab lena shuru karein'),
            confirmColor: 'teal',
          }
        : {
            title: say('Close replies?', 'Jawaab lena band karein?'),
            message: say(
              'Personal links will say replies are closed. Replies already in stay here.',
              'Link par dikhega ki jawaab lena band hai. Puraane jawaab yahin rahenge.',
            ),
            confirmLabel: say('Close replies', 'Jawaab lena band karein'),
          },
    );
    if (!ok) return;
    const { error } = await supabase.from('invite_settings').update({ open }).eq('id', true);
    if (error) return fail(say('Could not change', 'Badlaav nahi hua'), error.message);
    await reload();
  }

  async function saveSite() {
    const v = site.trim();
    if (v && !/^https:\/\/\S+$/.test(v))
      return fail(
        say('Check the address', 'Pata check karein'),
        say('It should start with https://', 'Pata https:// se shuru hona chahiye'),
      );
    const { error } = await supabase
      .from('invite_settings')
      .update({ site_url: v || null })
      .eq('id', true);
    if (error) return fail(say('Could not save', 'Save nahi hua'), error.message);
    await reload();
  }

  async function makeCodes() {
    if (withoutCode.length === 0) return;
    setBusy(true);
    const taken = new Set(codes.map((c) => c.code));
    const rows = withoutCode.map((g) => {
      const code = nameCode(nameStem(g.name), taken);
      taken.add(code);
      return { code, guest_id: g.id };
    });
    // A household may have a revoked code: replace it rather than add a second row (guest_id is unique).
    const { error } = await supabase.from('invite_codes').upsert(
      rows.map((r) => ({ ...r, revoked_at: null })),
      { onConflict: 'guest_id' },
    );
    setBusy(false);
    if (error) return fail(say('Could not make codes', 'Code nahi bane'), error.message);
    notifications.show({
      color: 'teal',
      title: say('Codes made', 'Code ban gaye'),
      message: say(`${rows.length} personal link${rows.length === 1 ? '' : 's'} ready.`, `${rows.length} personal link taiyaar hain.`),
    });
    await reload();
  }

  async function revoke(g: G) {
    const ok = await confirmDanger({
      title: say(`Turn off ${g.name}'s link?`, `${g.name} ka link band karein?`),
      message: say(
        'Their personal link stops working straight away. Make codes again to give them a new one.',
        'Unka link turant band hoga. Naya link dene ke liye phir code banaayein.',
      ),
      confirmLabel: say('Turn off link', 'Link band karein'),
    });
    if (!ok) return;
    const { error } = await supabase.from('invite_codes').update({ revoked_at: nowIso() }).eq('guest_id', g.id);
    if (error) return fail(say('Could not revoke', 'Link band nahi hua'), error.message);
    await reload();
  }

  async function copy(code: string) {
    if (!settings.site_url) return;
    try {
      await navigator.clipboard.writeText(inviteLink(code, settings.site_url));
    } catch {
      return fail(
        say('Could not copy the link', 'Link copy nahi hua'),
        say('Allow clipboard access and try again.', 'Copy karne ki permission dein aur dobara koshish karein.'),
      );
    }
    notifications.show({ color: 'teal', message: say('Link copied', 'Link copy hua') });
  }

  async function review(r: InviteReply, status: 'applied' | 'dismissed') {
    const stamp = { reviewed_at: nowIso(), reviewed_by: profile?.id ?? null };
    const { error } = await supabase
      .from('invite_responses')
      .update({ status, ...stamp })
      .eq('id', r.id);
    if (error) throw new Error(error.message);
    // Older replies from the same household waiting for review are superseded by this one.
    const older = replies.filter((x) => x.guest_id === r.guest_id && x.status === 'new' && x.id !== r.id).map((x) => x.id);
    if (older.length > 0) {
      const { error: e2 } = await supabase
        .from('invite_responses')
        .update({ status: 'dismissed', ...stamp })
        .in('id', older);
      if (e2) throw new Error(e2.message);
    }
  }

  async function apply(r: InviteReply) {
    const g = guestById.get(r.guest_id);
    if (!g) return;
    const plan = replyPlan(r, g.persons, daysOf.get(r.guest_id) ?? []);
    setBusy(true);
    try {
      for (const row of plan.rows) {
        const { error } = await supabase
          .from('guest_rsvps')
          .update({ coming: row.coming, maybe: row.maybe, declined: row.declined })
          .eq('guest_id', r.guest_id)
          .eq('event_date', row.event_date);
        if (error) throw new Error(error.message);
      }
      const mine = profile?.role === 'couple' ? roomStays.filter((s) => s.guest_id === r.guest_id) : [];
      if (r.arrive_on && r.leave_on) {
        // Kept on the household, so the dates apply whenever it is placed. Stays with their own dates follow them.
        const { error } = await supabase.from('guests').update({ arrive_on: r.arrive_on, leave_on: r.leave_on }).eq('id', r.guest_id);
        if (error) throw new Error(error.message);
        const dated = mine.filter((s) => s.check_in);
        if (dated.length > 0) {
          const { error: e2 } = await supabase
            .from('room_stays')
            .update({ check_in: r.arrive_on, check_out: r.leave_on })
            .in(
              'id',
              dated.map((s) => s.id),
            );
          if (e2) throw new Error(e2.message);
        }
      }
      const nobodyComing = plan.rows.length > 0 && plan.rows.every((x) => x.coming + x.maybe === 0);
      if (
        nobodyComing &&
        mine.length > 0 &&
        (await confirmDanger({
          title: say(`Free ${g.name}'s ${mine.length === 1 ? 'room' : 'rooms'}?`, `${g.name} ke kamre khaali karein?`),
          message: say(
            `${g.name} can't come. Free the ${mine.length === 1 ? 'room' : `${mine.length} rooms`} held for them so others can use ${mine.length === 1 ? 'it' : 'them'}?`,
            `${g.name} nahi aa sakte. Kya unke ${mine.length} kamre doosron ke liye khaali karein?`,
          ),
          confirmLabel: mine.length === 1 ? say('Free room', 'Kamra khaali karein') : say('Free rooms', 'Kamre khaali karein'),
          cancelLabel: say('Keep held', 'Rehne dein'),
        }))
      ) {
        const { error } = await supabase
          .from('room_stays')
          .delete()
          .in(
            'id',
            mine.map((s) => s.id),
          );
        if (error) throw new Error(error.message);
      }
      await review(r, 'applied');
      notifications.show({
        color: 'teal',
        title: say('Reply applied', 'Jawaab laga diya'),
        message: say(
          `${g.name}: answers updated${r.arrive_on && r.leave_on ? ', stay dates saved' : ''}.`,
          `${g.name} · Jawaab badal gaye${r.arrive_on && r.leave_on ? ', thaharne ki tareekhein save hui' : ''}.`,
        ),
      });
      onApplied();
    } catch (e) {
      fail(say('Could not apply', 'Jawaab nahi laga'), (e as Error).message);
    } finally {
      setBusy(false);
      await reload();
    }
  }

  async function dismiss(r: InviteReply) {
    try {
      await review(r, 'dismissed');
    } catch (e) {
      fail(say('Could not dismiss', 'Jawaab nahi hata'), (e as Error).message);
    }
    await reload();
  }

  return (
    <Stack gap="lg">
      <SharedReplies unlocked={isUnlocked} guests={guests} invites={invites} onApplied={onApplied} />
      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Group justify="space-between" wrap="wrap" gap="sm">
            <div>
              <Text fw={600}>
                {settings.open
                  ? t('Personal replies are open', 'Personal link par jawaab khule hain', 'व्यक्तिगत लिंक पर जवाब चालू हैं')
                  : t('Personal replies are closed', 'Personal link par jawaab band hain', 'व्यक्तिगत लिंक पर जवाब बंद हैं')}
              </Text>
              <Text size="sm" c="dimmed">
                {settings.open
                  ? t(
                      'Review each reply before updating attendance.',
                      'Ginti badalne se pehle har jawaab dekhein.',
                      'गिनती बदलने से पहले हर जवाब देखें।',
                    )
                  : t(
                      'Open replies to accept responses on personal links.',
                      'Personal link se jawaab lene ke liye ise chaalu karein.',
                      'व्यक्तिगत लिंक पर जवाब के लिए इसे चालू करें।',
                    )}
              </Text>
            </div>
            {isUnlocked && (
              <Switch
                checked={settings.open}
                onChange={(e) => void setOpen(e.currentTarget.checked)}
                label={settings.open ? say('Open', 'Chaalu') : say('Closed', 'Band')}
                aria-label={say('Replies open', 'Jawaab lena chaalu hai')}
              />
            )}
          </Group>
          {isUnlocked && (
            <Group gap="xs" align="flex-end" wrap="nowrap">
              <TextInput
                style={{ flex: 1 }}
                size="xs"
                label={t('Invite site address', 'Nyote ki website', 'न्योते की वेबसाइट')}
                description={t(
                  'Where the invite site is published; personal links are built from it.',
                  'Isi website se personal links bante hain.',
                  'इसी वेबसाइट से व्यक्तिगत लिंक बनते हैं।',
                )}
                placeholder="https://…"
                value={site}
                onChange={(e) => setSite(e.currentTarget.value)}
              />
              <Button size="xs" variant="light" onClick={() => void saveSite()} disabled={site.trim() === (settings.site_url ?? '')}>
                {t('Save', 'Save karein', 'सहेजें')}
              </Button>
            </Group>
          )}
        </Stack>
      </Paper>

      {rooms.asked > 0 && (
        <Paper withBorder p="md" radius="md">
          <Stack gap={6}>
            <Text fw={600}>{t('Rooms for your friends', 'Doston ke kamre', 'दोस्तों के कमरे')}</Text>
            <Text size="sm" c="dimmed">
              {say(
                `From ${rooms.asked} ${rooms.asked === 1 ? 'reply' : 'replies'} to the room question (latest per household, applied or not). ${rooms.no} heading home after.`,
                `Kamre ke liye ${rooms.asked} jawaab mile. Har parivaar ka sabse naya jawaab gina hai, chaahe lagaaya ho ya nahi. ${rooms.no} ghar lautenge.`,
              )}
            </Text>
            {rooms.nights.map((n) => (
              <Text key={n.night} size="sm">
                <b>
                  {say('Night of', 'Raat')} {dayLabel(n.night)}:
                </b>{' '}
                {say(
                  `${n.households} ${n.households === 1 ? 'household' : 'households'}, ${n.people} ${n.people === 1 ? 'person' : 'people'}, about ${n.rooms} ${n.rooms === 1 ? 'room' : 'rooms'}`,
                  `${n.households} parivaar, ${n.people} log, kareeb ${n.rooms} kamre`,
                )}
                {n.sharers > 0
                  ? say(` (${n.sharers} coming alone will share)`, ` (${n.sharers} akele aane waale kamra baantenge)`)
                  : ''}
              </Text>
            ))}
          </Stack>
        </Paper>
      )}

      <Stack gap="sm">
        <Title order={2} size="h4">
          {t(say('To review', 'Dekhna hai'), 'Jawaab dekhein', 'जवाब देखें')}{' '}
          {toReview.length > 0 && <Badge ml={4}>{toReview.length}</Badge>}
        </Title>
        {toReview.length === 0 && (
          <Text size="sm" c="dimmed">
            {t('No replies waiting.', 'Koi jawaab dekhna baaki nahi hai.', 'कोई जवाब देखना बाकी नहीं है।')}
          </Text>
        )}
        {toReview.map((r) => {
          const g = guestById.get(r.guest_id);
          const days = daysOf.get(r.guest_id) ?? [];
          const plan = replyPlan(r, g?.persons ?? 0, days);
          const older = replies.filter((x) => x.guest_id === r.guest_id && x.status === 'new' && x.id !== r.id).length;
          const placed = roomStays.some((s) => s.guest_id === r.guest_id);
          return (
            <Paper key={r.id} withBorder p="sm" radius="md">
              <Stack gap={6}>
                <Group justify="space-between" wrap="nowrap" gap="xs">
                  <div style={{ minWidth: 0 }}>
                    <Text fw={600} truncate>
                      {g?.name ?? say('A household no longer on the list', 'Yeh parivaar ab list mein nahi hai')}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {say('From', 'Jawaab diya')} · {r.responder_name}, {when(r.submitted_at)}
                      {older > 0
                        ? say(`, replaces ${older} earlier repl${older === 1 ? 'y' : 'ies'}`, `, ${older} puraane jawaabon ki jagah`)
                        : ''}
                    </Text>
                  </div>
                  {isUnlocked && g && (
                    <Group gap={6} wrap="nowrap">
                      <Button size="compact-sm" onClick={() => void apply(r)} loading={busy}>
                        {t('Apply', 'Lagoo karein', 'लागू करें')}
                      </Button>
                      <Button size="compact-sm" variant="subtle" color="gray" onClick={() => void dismiss(r)}>
                        {t('Dismiss', 'Hataayein', 'हटाएँ')}
                      </Button>
                    </Group>
                  )}
                </Group>
                {Object.entries(r.answers)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([day, a]) => {
                    const now = invites.find((i) => i.guest_id === r.guest_id && i.event_date === day);
                    return (
                      <Text key={day} size="sm">
                        <b>{dayLabel(day)}:</b>{' '}
                        {say(ANSWER[a.answer] ?? a.answer, { yes: 'Aayenge', maybe: 'Shaayad', no: 'Nahi aayenge' }[a.answer])}
                        {a.answer !== 'no' ? `, ${a.people} ${say(a.people === 1 ? 'person' : 'people', 'log')}` : ''}
                        {now ? (
                          <Text span size="xs" c="dimmed">
                            {' '}
                            {say(
                              `(now ${now.coming} yes, ${now.maybe} maybe, ${now.declined} no)`,
                              `(abhi ${now.coming} haan, ${now.maybe} shaayad, ${now.declined} nahi)`,
                            )}
                          </Text>
                        ) : null}
                      </Text>
                    );
                  })}
                {r.needs_room !== null && (
                  <Text size="sm">
                    <b>{say('Room:', 'Kamra:')}</b>{' '}
                    {r.needs_room && r.arrive_on && r.leave_on
                      ? say(
                          `needed from ${dayLabel(r.arrive_on)}, leaving ${dayLabel(r.leave_on)}${r.room_share === true ? ', happy to share' : r.room_share === false ? ', wants own room' : ''}`,
                          `${dayLabel(r.arrive_on)} se ${dayLabel(r.leave_on)} tak chahiye${r.room_share === true ? ', share kar sakte hain' : r.room_share === false ? ', alag kamra chahiye' : ''}`,
                        )
                      : say('not needed, heading home after', 'Nahi chahiye, ghar lautenge')}
                    {r.travel ? `, ${r.travel}` : ''}
                    {r.needs_room && r.arrive_on && r.leave_on ? (
                      <Text span size="xs" c="dimmed">
                        {placed
                          ? say(' (Apply updates their room dates)', ' (Jawaab lagaane se kamre ki tareekhein badlengi)')
                          : say(' (Apply saves these for when they get a room)', ' (Kamra milne ke liye tareekhein save hongi)')}
                      </Text>
                    ) : null}
                  </Text>
                )}
                {(r.arrive_on || r.leave_on || r.travel) && r.needs_room === null && (
                  <Text size="sm">
                    <b>{say('Stay:', 'Thaharna:')}</b>{' '}
                    {r.arrive_on ? say(`arriving ${dayLabel(r.arrive_on)}`, `${dayLabel(r.arrive_on)} ko aayenge`) : ''}
                    {r.arrive_on && r.leave_on ? ', ' : ''}
                    {r.leave_on ? say(`leaving ${dayLabel(r.leave_on)}`, `${dayLabel(r.leave_on)} ko jaayenge`) : ''}
                    {r.travel ? `${r.arrive_on || r.leave_on ? ', ' : ''}${r.travel}` : ''}
                    {r.arrive_on && r.leave_on ? (
                      <Text span size="xs" c="dimmed">
                        {placed
                          ? say(' (Apply updates their room dates)', ' (Jawaab lagaane se kamre ki tareekhein badlengi)')
                          : say(' (Apply saves these for when they get a room)', ' (Kamra milne ke liye tareekhein save hongi)')}
                      </Text>
                    ) : null}
                  </Text>
                )}
                {r.note && (
                  <Text size="sm">
                    <b>Note:</b> {r.note}
                  </Text>
                )}
                {(plan.overSize || plan.ignored.length > 0) && (
                  <Alert color="orange" variant="light" p="xs">
                    <Text size="xs">
                      {plan.overSize
                        ? `They say more people than the ${g?.persons ?? 0} on the list; Apply caps it, so change the household size first if they are right. `
                        : ''}
                      {plan.ignored.length > 0
                        ? `Not invited on ${plan.ignored.map(dayLabel).join(', ')}, so that answer is not applied.`
                        : ''}
                    </Text>
                  </Alert>
                )}
              </Stack>
            </Paper>
          );
        })}
      </Stack>

      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap" gap="xs">
          <Title order={2} size="h4">
            {t('Personal links', 'Har parivaar ka link', 'हर परिवार का लिंक')}
          </Title>
          <Group gap="xs">
            {isUnlocked && withoutCode.length > 0 && (
              <Button size="compact-md" onClick={() => void makeCodes()} loading={busy}>
                {say(
                  `Make codes for ${withoutCode.length} household${withoutCode.length === 1 ? '' : 's'}`,
                  `${withoutCode.length} parivaar ke code banaayein`,
                )}
              </Button>
            )}
            {codeOf.size > 0 && (
              <Button
                size="compact-md"
                variant="light"
                onClick={() =>
                  download(
                    'personal-links.csv',
                    linksCsv(
                      invited
                        .filter((g) => codeOf.has(g.id))
                        .map((g) => ({ name: g.name, persons: g.persons, code: codeOf.get(g.id)! })),
                      siteOk ? settings.site_url : null,
                    ),
                  )
                }
              >
                {t('Download links', 'Links download karein', 'लिंक डाउनलोड करें')}
              </Button>
            )}
          </Group>
        </Group>
        <Text size="sm" c="dimmed">
          {say(
            `${invited.length} invited household${invited.length === 1 ? '' : 's'}, ${invited.length - withoutCode.length} with a link.`,
            `${invited.length} parivaar bulaaye, ${invited.length - withoutCode.length} ke paas link hai.`,
          )}
          {!siteOk
            ? say(
                ' Add the invite site address above to copy full links; until then only the codes are shown.',
                ' Poora link copy karne ke liye upar website ka pata daalein. Abhi sirf code dikhenge.',
              )
            : ''}
        </Text>
        {codeOf.size > 0 && (
          <Table.ScrollContainer minWidth={420}>
            <Table striped verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('Household', 'Parivaar', 'परिवार')}</Table.Th>
                  <Table.Th>{t('Code', 'Code', 'कोड')}</Table.Th>
                  <Table.Th>{t('Reply', 'Jawaab', 'जवाब')}</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {invited
                  .filter((g) => codeOf.has(g.id))
                  .map((g) => {
                    const last = replies.find((r) => r.guest_id === g.id);
                    return (
                      <Table.Tr key={g.id}>
                        <Table.Td>{g.name}</Table.Td>
                        <Table.Td ff="monospace">{codeOf.get(g.id)}</Table.Td>
                        <Table.Td>
                          <Text size="xs" c="dimmed">
                            {last
                              ? `${last.status === 'new' ? say('To review', 'Dekhna hai') : last.status === 'applied' ? say('Applied', 'Laga diya') : say('Dismissed', 'Hata diya')}, ${when(last.submitted_at)}`
                              : say('None yet', 'Abhi nahi')}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={4} justify="flex-end" wrap="nowrap">
                            {siteOk && (
                              <Button size="compact-xs" variant="subtle" onClick={() => void copy(codeOf.get(g.id)!)}>
                                {t('Copy link', 'Link copy karein', 'लिंक कॉपी करें')}
                              </Button>
                            )}
                            {isUnlocked && (
                              <Button size="compact-xs" variant="subtle" color="red" onClick={() => void revoke(g)}>
                                {t('Revoke', 'Link band karein', 'लिंक बंद करें')}
                              </Button>
                            )}
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Stack>
    </Stack>
  );
}
