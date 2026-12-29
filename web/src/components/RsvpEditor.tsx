import { useHinglish, useLanguage } from '../hooks/useLanguage';
import { useState } from 'react';
import {
  ActionIcon,
  Box,
  Button,
  Checkbox,
  Drawer,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import { supabase } from '../lib/supabase';
import { WEDDING_DAY, type Invite, type InvitePart, type RsvpDay } from '../lib/rsvp';
import type { InviteSnapshot } from '../lib/rsvpRestore';

export type { RsvpDay } from '../lib/rsvp';
export type { InviteSnapshot } from '../lib/rsvpRestore';

type GuestRef = { id: string; name: string; persons: number };
type Mode = 'all' | 'some' | 'none' | 'noreply';
type Row = {
  invited: boolean;
  coming: number | string;
  maybe: number | string;
  declined: number | string;
  mode: Mode;
  part: InvitePart;
};

const n = (v: number | string) => Number(v) || 0;
const used = (r: Row) => n(r.coming) + n(r.maybe) + n(r.declined);
const zero = { coming: 0, maybe: 0, declined: 0 };

type CountKey = 'coming' | 'maybe' | 'declined';
const COUNT_FIELDS: { key: CountKey; color: string }[] = [
  { key: 'coming', color: 'teal' },
  { key: 'maybe', color: 'yellow' },
  { key: 'declined', color: 'red' },
];

// One row per answer: the label on the left, a counter with big minus and plus buttons on the right, so it is
// clear what is being counted and nobody has to type or hit tiny arrows.
function CountRow({
  name,
  hint,
  color,
  value,
  canAdd,
  context,
  onChange,
}: {
  name: string;
  hint: string;
  color: string;
  value: number;
  canAdd: boolean;
  context: string;
  onChange: (v: number) => void;
}) {
  const { t } = useLanguage();
  return (
    <Group justify="space-between" gap="sm">
      <Group gap={8} wrap="nowrap">
        <Box w={10} h={10} style={{ borderRadius: '50%', flexShrink: 0, background: `var(--mantine-color-${color}-6)` }} />
        <div>
          <Text size="sm" fw={600} lh={1.2}>
            {name}
          </Text>
          <Text size="xs" c="dimmed" lh={1.2}>
            {hint}
          </Text>
        </div>
      </Group>
      <Group gap={6} wrap="nowrap">
        <ActionIcon
          variant="light"
          color={color}
          size={48}
          radius="xl"
          aria-label={`${t('One fewer', 'Ek kam', 'एक कम')} · ${name} · ${context}`}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
        >
          <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>
            −
          </span>
        </ActionIcon>
        <Text w={28} ta="center" fw={600} fz={22} aria-live="polite" aria-label={`${name}: ${value}`}>
          {value}
        </Text>
        <ActionIcon
          variant="light"
          color={color}
          size={48}
          radius="xl"
          aria-label={`${t('One more', 'Ek zyada', 'एक ज़्यादा')} · ${name} · ${context}`}
          disabled={!canAdd}
          onClick={() => onChange(value + 1)}
        >
          <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>
            +
          </span>
        </ActionIcon>
      </Group>
    </Group>
  );
}

function Counts({ row, max, label, onChange }: { row: Row; max: number; label: string; onChange: (patch: Partial<Row>) => void }) {
  const { t } = useLanguage();
  const labels = { coming: t('Yes', 'Haan', 'हाँ'), maybe: t('Maybe', 'Shayad', 'शायद'), declined: t('No', 'Nahi', 'नहीं') };
  const hints = {
    coming: t('Coming', 'Aa rahe hain', 'आ रहे हैं'),
    maybe: t('Not sure yet', 'Tay nahi', 'तय नहीं'),
    declined: t('Not coming', 'Nahi aa rahe', 'नहीं आ रहे'),
  };
  const canAdd = used(row) < max;
  return (
    <Stack gap="xs">
      {COUNT_FIELDS.map((f) => (
        <CountRow
          key={f.key}
          name={labels[f.key]}
          hint={hints[f.key]}
          color={f.color}
          value={n(row[f.key])}
          canAdd={canAdd}
          context={label}
          onChange={(v) => onChange({ [f.key]: v })}
        />
      ))}
    </Stack>
  );
}

// One dot per person, coloured by answer, so the split reads at a glance (grey = has not replied).
function PeopleDots({ row, persons }: { row: Row; persons: number }) {
  const colours = [
    ...Array(Math.min(n(row.coming), persons)).fill('teal'),
    ...Array(n(row.maybe)).fill('yellow'),
    ...Array(n(row.declined)).fill('red'),
  ].slice(0, persons);
  while (colours.length < persons) colours.push('gray');
  if (persons > 24) return null;
  return (
    <Group gap={4} wrap="wrap" aria-hidden>
      {colours.map((c, i) => (
        <Box
          key={i}
          w={12}
          h={12}
          style={{
            borderRadius: '50%',
            background: `var(--mantine-color-${c}-${c === 'gray' ? 4 : 6})`,
            opacity: c === 'gray' ? 0.5 : 1,
          }}
        />
      ))}
    </Group>
  );
}

// Set one household's answer for each day: everyone coming, some coming (then yes, maybe and no counts), not
// coming, or no reply yet. Whoever is left over has not replied. Changes are recorded in the audit log by a database trigger.
export function RsvpEditor({
  guest,
  days,
  invites,
  opened,
  onClose,
  onSaved,
}: {
  guest: GuestRef;
  days: RsvpDay[];
  invites: Invite[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      days.map((d) => {
        const e = invites.find((i) => i.event_date === d.date);
        const c = e?.coming ?? 0;
        const m = e?.maybe ?? 0;
        const x = e?.declined ?? 0;
        const mode: Mode = c + m + x === 0 ? 'noreply' : c === guest.persons ? 'all' : x === guest.persons ? 'none' : 'some';
        return [d.date, { invited: !!e, coming: c, maybe: m, declined: x, mode, part: e?.part ?? 'full' }];
      }),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (date: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [date]: { ...r[date], ...patch } }));
  const choose = (date: string, mode: Mode) =>
    set(date, {
      mode,
      ...(mode === 'all'
        ? { coming: guest.persons, maybe: 0, declined: 0 }
        : mode === 'none'
          ? { coming: 0, maybe: 0, declined: guest.persons }
          : mode === 'noreply'
            ? zero
            : {}),
    });
  // Everyone maybe is whole-household unsure, shown as "Some are" with all of them under Maybe.
  const chooseAll = (mode: Mode | 'maybe') =>
    setRows(
      Object.fromEntries(
        days.map((d) => [
          d.date,
          {
            invited: true,
            part: rows[d.date]?.part ?? 'full',
            mode: mode === 'maybe' ? 'some' : mode,
            coming: mode === 'all' ? guest.persons : 0,
            maybe: mode === 'maybe' ? guest.persons : 0,
            declined: mode === 'none' ? guest.persons : 0,
          } as Row,
        ]),
      ),
    );
  const over = (r: Row) => used(r) > guest.persons;
  const anyOver = days.some((d) => rows[d.date].invited && over(rows[d.date]));

  async function save() {
    setSaving(true);
    setError(null);
    const keep = days
      .filter((d) => rows[d.date].invited)
      .map((d) => ({
        guest_id: guest.id,
        event_date: d.date,
        coming: n(rows[d.date].coming),
        maybe: n(rows[d.date].maybe),
        declined: n(rows[d.date].declined),
        part: d.date === WEDDING_DAY ? rows[d.date].part : 'full',
      }));
    const drop = days.filter((d) => !rows[d.date].invited && invites.some((i) => i.event_date === d.date)).map((d) => d.date);

    if (keep.length > 0) {
      const { error: err } = await supabase.from('guest_rsvps').upsert(keep, { onConflict: 'guest_id,event_date' });
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    if (drop.length > 0) {
      const { error: err } = await supabase.from('guest_rsvps').delete().eq('guest_id', guest.id).in('event_date', drop);
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    setSaving(false);
    onSaved();
    onClose();
  }

  const CHOICES: { mode: Mode; label: string; color: string }[] = [
    { mode: 'all', label: t("Everyone's coming", 'Sab aa rahe hain', 'सब आ रहे हैं'), color: 'teal' },
    { mode: 'some', label: t('Some are', 'Kuch log', 'कुछ लोग'), color: 'teal' },
    { mode: 'none', label: t('Not coming', 'Nahi aayenge', 'नहीं आएँगे'), color: 'red' },
    { mode: 'noreply', label: t('No reply yet', 'Jawaab baaki', 'जवाब बाकी'), color: 'gray' },
  ];

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={500}
      title={
        <div>
          <Text size="xs" fw={600} c="dimmed">
            {t('Set the answer', 'Jawaab darj karein', 'जवाब दर्ज करें')}
          </Text>
          <Text ff="heading" fz={26} fw={600} lh={1.2}>
            {guest.name}
          </Text>
          <Text size="sm" c="dimmed">
            {guest.persons} {t(guest.persons === 1 ? 'person' : 'people', 'log', 'लोग')}
          </Text>
        </div>
      }
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {t(
            'Tick the days they are invited, then pick how they answered. Whoever comes on a day is at every function that day.',
            'Pehle nyote ke din chunein. Phir har din ka jawaab bharein.',
            'पहले न्योते के दिन चुनें। फिर हर दिन का जवाब भरें।',
          )}
        </Text>

        <Paper withBorder p="sm">
          <Stack gap={6}>
            <Text size="sm" fw={600}>
              {t('Same answer for every day', 'Har din ek hi jawaab', 'हर दिन एक ही जवाब')}
            </Text>
            <SimpleGrid cols={2} spacing={6}>
              {(
                [
                  { mode: 'all', label: t('All coming', 'Sab aayenge', 'सब आएँगे'), color: 'teal' },
                  { mode: 'maybe', label: t('Maybe', 'Shayad', 'शायद'), color: 'yellow' },
                  { mode: 'none', label: t('Not coming', 'Nahi aayenge', 'नहीं आएँगे'), color: 'red' },
                  { mode: 'noreply', label: t('No reply yet', 'Jawaab baaki', 'जवाब बाकी'), color: 'gray' },
                ] as const
              ).map((c) => (
                <Button key={c.mode} variant="light" color={c.color} size="md" onClick={() => chooseAll(c.mode)}>
                  {c.label}
                </Button>
              ))}
            </SimpleGrid>
          </Stack>
        </Paper>

        {days.map((d) => {
          const r = rows[d.date];
          const left = guest.persons - used(r);
          return (
            <Paper key={d.date} withBorder p="md">
              <Checkbox
                label={d.label}
                description={d.functions.join(', ')}
                checked={r.invited}
                onChange={(e) => set(d.date, { invited: e.currentTarget.checked })}
                styles={{ label: { fontWeight: 700 } }}
              />
              {r.invited && (
                <Stack gap="sm" mt="md">
                  {d.date === WEDDING_DAY && (
                    <SegmentedControl
                      fullWidth
                      value={r.part}
                      onChange={(v) => set(d.date, { part: v as InvitePart })}
                      data={[
                        { value: 'full', label: t('Whole day (Haldi onwards)', 'Haldi se', 'हल्दी से') },
                        { value: 'wedding', label: t('Wedding only (Baraat onwards)', 'Baraat se', 'बारात से') },
                      ]}
                      aria-label={t('Which part of 15 February', '15 Feb ko kab se', '15 फरवरी को कब से')}
                      orientation="vertical"
                    />
                  )}
                  <SimpleGrid cols={2} spacing="xs">
                    {CHOICES.map((c) => {
                      const on = r.mode === c.mode;
                      return (
                        <Button
                          key={c.mode}
                          variant={on ? 'light' : 'default'}
                          color={c.color}
                          mih={48}
                          fw={600}
                          aria-pressed={on}
                          styles={{
                            root: { borderWidth: 2, borderColor: on ? `var(--mantine-color-${c.color}-6)` : undefined },
                            label: { whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.2 },
                          }}
                          onClick={() => choose(d.date, c.mode)}
                        >
                          {c.label}
                        </Button>
                      );
                    })}
                  </SimpleGrid>
                  {r.mode === 'some' && (
                    <Stack gap="sm" p="sm" style={{ borderRadius: 12, background: 'var(--mantine-color-default-hover)' }}>
                      <Counts row={r} max={guest.persons} label={d.label} onChange={(p) => set(d.date, p)} />
                      <Stack gap={6} align="center">
                        <PeopleDots row={r} persons={guest.persons} />
                        <Text size="sm" c={over(r) ? 'red' : 'dimmed'} ta="center">
                          {over(r)
                            ? t(
                                `That is more than the household of ${guest.persons}`,
                                `Is parivaar mein sirf ${guest.persons} log hain`,
                                `इस परिवार में सिर्फ़ ${guest.persons} लोग हैं`,
                              )
                            : left === 0
                              ? t('Everyone has replied', 'Sabka jawaab mil gaya', 'सबका जवाब मिल गया')
                              : t(`${left} of ${guest.persons} not replied yet`, `${left} jawaab baaki`, `${left} जवाब बाकी`)}
                        </Text>
                      </Stack>
                    </Stack>
                  )}
                </Stack>
              )}
            </Paper>
          );
        })}

        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {t('Cancel', 'Radd karein', 'रद्द करें')}
          </Button>
          <Button onClick={save} loading={saving} disabled={anyOver}>
            {t('Save answers', 'Jawaab save karein', 'जवाब सहेजें')}
          </Button>
        </Group>
      </Stack>
    </Drawer>
  );
}

export type BulkMode = 'add' | 'only' | 'remove';

// Change the days a set of selected households is invited to. Add keeps what they have and adds the chosen days,
// Only makes the chosen days their only days, Remove takes the chosen days away. Answers on days that stay are kept.
export function BulkInviteModal({
  guestIds,
  invites,
  days,
  opened,
  onClose,
  onSaved,
  onDone,
}: {
  guestIds: string[];
  invites: Invite[];
  days: RsvpDay[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDone: (snapshot: InviteSnapshot, summary: string) => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<BulkMode>('add');
  const say = useHinglish();
  const [chosen, setChosen] = useState<string[]>([]);
  const [part, setPart] = useState<InvitePart | 'keep'>('keep');
  const askPart = mode !== 'remove' && chosen.includes(WEDDING_DAY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ids = new Set(guestIds);
  const mine = invites.filter((i) => ids.has(i.guest_id));
  const dayLabel = (date: string) => days.find((d) => d.date === date)?.label ?? date;
  const chosenLabels = days
    .filter((d) => chosen.includes(d.date))
    .map((d) => d.label)
    .join(say(' and ', ' aur '));

  // Invites that would be deleted, and how many of those already carry an answer.
  const doomed = mine.filter((i) =>
    mode === 'only' ? !chosen.includes(i.event_date) : mode === 'remove' ? chosen.includes(i.event_date) : false,
  );
  const withAnswers = doomed.filter((i) => i.coming + i.maybe + i.declined > 0);
  const householdsWithAnswers = new Set(withAnswers.map((i) => i.guest_id)).size;
  const householdsLosing = new Set(doomed.map((i) => i.guest_id)).size;
  const newInvites =
    mode === 'remove'
      ? 0
      : guestIds.reduce(
          (count, id) => count + chosen.filter((d) => !mine.some((i) => i.guest_id === id && i.event_date === d)).length,
          0,
        );

  async function save() {
    setSaving(true);
    setError(null);
    const snapshot: InviteSnapshot = {
      guestIds,
      rows: mine.map((i) => ({
        guest_id: i.guest_id,
        event_date: i.event_date,
        coming: i.coming,
        maybe: i.maybe,
        declined: i.declined,
        part: i.part ?? 'full',
      })),
    };
    if (mode !== 'remove') {
      const rows = guestIds.flatMap((guest_id) => chosen.map((event_date) => ({ guest_id, event_date })));
      const { error: err } = await supabase
        .from('guest_rsvps')
        .upsert(rows, { onConflict: 'guest_id,event_date', ignoreDuplicates: true });
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    if (askPart && part !== 'keep') {
      const { error: err } = await supabase
        .from('guest_rsvps')
        .update({ part })
        .in('guest_id', guestIds)
        .eq('event_date', WEDDING_DAY);
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    const removeDates = mode === 'remove' ? chosen : mode === 'only' ? days.map((d) => d.date).filter((d) => !chosen.includes(d)) : [];
    if (removeDates.length > 0) {
      const { error: err } = await supabase.from('guest_rsvps').delete().in('guest_id', guestIds).in('event_date', removeDates);
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    setSaving(false);
    const n = guestIds.length;
    const who = `${n} household${n === 1 ? '' : 's'}`;
    onSaved();
    onDone(
      snapshot,
      mode === 'add'
        ? say(`${who} invited to ${chosenLabels}`, `${n} parivaar ko ${chosenLabels} ka nyota diya`)
        : mode === 'only'
          ? say(`${who} now invited to ${chosenLabels} only`, `${n} parivaar ko sirf ${chosenLabels} ka nyota diya`)
          : say(`${chosenLabels} invite removed for ${who}`, `${n} parivaar ka ${chosenLabels} ka nyota hataaya`),
    );
    onClose();
  }

  const applyLabel =
    mode === 'add'
      ? t('Invite', 'Nyota dein', 'न्योता दें')
      : mode === 'only'
        ? t('Set invites', 'Nyote tay karein', 'न्योते तय करें')
        : t('Remove invites', 'Nyote hataayein', 'न्योते हटाएँ');

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t(
        `Change invites for ${guestIds.length} households`,
        `${guestIds.length} parivaar ke nyote badlein`,
        `${guestIds.length} परिवारों के न्योते बदलें`,
      )}
      centered
    >
      <Stack>
        <SegmentedControl
          aria-label={t('How to change the days', 'Din badlein', 'दिन बदलें')}
          orientation="vertical"
          fullWidth
          value={mode}
          onChange={(v) => setMode(v as BulkMode)}
          data={[
            { value: 'add', label: t('Add days', 'Din jodein', 'दिन जोड़ें') },
            { value: 'only', label: t('Only these days', 'Sirf ye din', 'सिर्फ़ ये दिन') },
            { value: 'remove', label: t('Remove days', 'Din hataayein', 'दिन हटाएँ') },
          ]}
        />
        <Text size="sm" c="dimmed">
          {mode === 'add' &&
            t(
              'Add the selected days and keep existing answers.',
              'Chune din jodein. Puraane jawaab rahenge.',
              'चुने दिन जोड़ें। पुराने जवाब रहेंगे।',
            )}
          {mode === 'only' &&
            t('Remove invitations for all other days.', 'Baaki dinon ke nyote hat jaayenge.', 'बाकी दिनों के न्योते हट जाएँगे।')}
          {mode === 'remove' && t('Remove only the selected days.', 'Sirf chune din hataayein.', 'सिर्फ़ चुने दिन हटाएँ।')}
        </Text>
        <Checkbox.Group aria-label={t('Days', 'Din', 'दिन')} value={chosen} onChange={setChosen}>
          <Stack gap="xs">
            {days.map((d) => (
              <Checkbox key={d.date} value={d.date} label={d.label} description={d.functions.join(', ')} />
            ))}
          </Stack>
        </Checkbox.Group>

        {askPart && (
          <Stack gap={4}>
            <Text size="sm" fw={600}>
              15 February
            </Text>
            <SegmentedControl
              fullWidth
              value={part}
              onChange={(v) => setPart(v as InvitePart | 'keep')}
              data={[
                { value: 'keep', label: t('Keep as is', 'Waisa hi rakhein', 'वैसा ही रखें') },
                { value: 'full', label: t('Whole day', 'Poora din', 'पूरा दिन') },
                { value: 'wedding', label: t('Wedding only', 'Sirf shaadi', 'सिर्फ़ शादी') },
              ]}
              aria-label={t('Which part of 15 February', '15 Feb ko kab se', '15 फरवरी को कब से')}
              orientation="vertical"
            />
            <Text size="xs" c="dimmed">
              {t(
                'Wedding only means from the Baraat onwards. New invitations default to the whole day.',
                'Sirf shaadi yaani baraat se. Bina chunaav ke nyota poore din ka hai.',
                'सिर्फ़ शादी यानी बारात से। बिना चुनाव के न्योता पूरे दिन का है।',
              )}
            </Text>
          </Stack>
        )}
        {chosen.length > 0 && (
          <Text size="sm">
            {mode !== 'remove' &&
              say(`${newInvites} new invite${newInvites === 1 ? '' : 's'} will be added. `, `${newInvites} naye nyote judenge. `)}
            {mode !== 'add' &&
              say(
                `${doomed.length} invite${doomed.length === 1 ? '' : 's'} on ${householdsLosing} household${householdsLosing === 1 ? '' : 's'} will be removed. `,
                `${householdsLosing} parivaar ke ${doomed.length} nyote hatenge. `,
              )}
            {mode === 'add' && say('Nothing is removed.', 'Kuch nahi hatega.')}
          </Text>
        )}
        {householdsWithAnswers > 0 && (
          <Text size="sm" c="red">
            {say(
              `${householdsWithAnswers} household${householdsWithAnswers === 1 ? ' has' : 's have'} answers on a day that would be removed (`,
              `${householdsWithAnswers} parivaar ke in dinon ke jawaab bhi hatenge (`,
            )}
            {[...new Set(withAnswers.map((i) => dayLabel(i.event_date)))].join(', ')})
            {say('. You can undo right after.', '. Turant waapas le sakte hain.')}
          </Text>
        )}
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Button
          onClick={save}
          loading={saving}
          disabled={chosen.length === 0 || guestIds.length === 0}
          color={mode === 'remove' ? 'red' : undefined}
        >
          {applyLabel}
        </Button>
      </Stack>
    </Modal>
  );
}

export type BulkAnswer = 'waiting' | 'coming' | 'maybe' | 'declined' | 'reset';

const BULK_ANSWERS: { value: BulkAnswer; label: string; hint: string; color: string }[] = [
  { value: 'waiting', label: 'Invited, no reply yet', hint: 'Invites them and clears any answer', color: 'blue' },
  { value: 'coming', label: "Everyone's coming", hint: 'The whole household says yes', color: 'teal' },
  { value: 'maybe', label: 'Maybe', hint: 'The whole household is unsure', color: 'yellow' },
  { value: 'declined', label: 'Not coming', hint: 'The whole household says no', color: 'red' },
];

// Flip the answer for many households at once, for the days you tick: invited with no reply yet, everyone coming,
// maybe, not coming, or reset (take the invite away, back to not invited). The whole household gets the answer;
// answers that differ per person are still set one household at a time. Undo restores what they had.
export function BulkAnswerModal({
  guests,
  invites,
  days,
  opened,
  onClose,
  onSaved,
  onDone,
}: {
  guests: GuestRef[];
  invites: Invite[];
  days: RsvpDay[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDone: (snapshot: InviteSnapshot, summary: string) => void;
}) {
  const { t } = useLanguage();
  const labels = {
    waiting: t('Invited, no reply yet', 'Nyota diya, jawaab baaki', 'न्योता दिया, जवाब बाकी'),
    coming: t("Everyone's coming", 'Sab aayenge', 'सब आएँगे'),
    maybe: t('Maybe', 'Shayad', 'शायद'),
    declined: t('Not coming', 'Nahi aayenge', 'नहीं आएँगे'),
  };
  const say = useHinglish();
  const [answer, setAnswer] = useState<BulkAnswer>('waiting');
  const [chosen, setChosen] = useState<string[]>(() => days.map((d) => d.date));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guestIds = guests.map((g) => g.id);
  const ids = new Set(guestIds);
  const mine = invites.filter((i) => ids.has(i.guest_id));
  const persons = new Map(guests.map((g) => [g.id, g.persons]));

  const target = (id: string) => {
    const p = persons.get(id) ?? 0;
    return { coming: answer === 'coming' ? p : 0, maybe: answer === 'maybe' ? p : 0, declined: answer === 'declined' ? p : 0 };
  };
  // Answers that would be lost or replaced: rows on the chosen days that already hold an answer and would change.
  const replaced = mine.filter((i) => {
    if (!chosen.includes(i.event_date) || i.coming + i.maybe + i.declined === 0) return false;
    if (answer === 'reset') return true;
    const t = target(i.guest_id);
    return t.coming !== i.coming || t.maybe !== i.maybe || t.declined !== i.declined;
  });
  const householdsReplaced = new Set(replaced.map((i) => i.guest_id)).size;
  const dayLabels = days
    .filter((d) => chosen.includes(d.date))
    .map((d) => d.label)
    .join(say(' and ', ' aur '));
  const n = guests.length;
  const who = `${n} household${n === 1 ? '' : 's'}`;

  async function save() {
    setSaving(true);
    setError(null);
    const snapshot: InviteSnapshot = {
      guestIds,
      rows: mine.map((i) => ({
        guest_id: i.guest_id,
        event_date: i.event_date,
        coming: i.coming,
        maybe: i.maybe,
        declined: i.declined,
        part: i.part ?? 'full',
      })),
    };
    if (answer === 'reset') {
      const { error: err } = await supabase.from('guest_rsvps').delete().in('guest_id', guestIds).in('event_date', chosen);
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    } else {
      const rows = guests.flatMap((g) => chosen.map((event_date) => ({ guest_id: g.id, event_date, ...target(g.id) })));
      const { error: err } = await supabase.from('guest_rsvps').upsert(rows, { onConflict: 'guest_id,event_date' });
      if (err) {
        setSaving(false);
        setError(err.message);
        return;
      }
    }
    setSaving(false);
    onSaved();
    const label = BULK_ANSWERS.find((a) => a.value === answer)?.label.toLowerCase();
    onDone(
      snapshot,
      answer === 'reset'
        ? say(`${who} reset to not invited for ${dayLabels}`, `${n} parivaar ka ${dayLabels} ka nyota hataaya`)
        : say(`${who} set to "${label}" for ${dayLabels}`, `${n} parivaar · ${dayLabels} · ${labels[answer]}`),
    );
    onClose();
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t(`Set answer for ${who}`, `${guests.length} parivaar ke jawaab`, `${guests.length} परिवारों के जवाब`)}
      centered
    >
      <Stack>
        <SimpleGrid cols={2} spacing="xs">
          {BULK_ANSWERS.map((a) => {
            const on = answer === a.value;
            return (
              <Button
                key={a.value}
                variant={on ? 'light' : 'default'}
                color={a.color}
                mih={56}
                fw={600}
                aria-pressed={on}
                styles={{
                  root: { borderWidth: 2, borderColor: on ? `var(--mantine-color-${a.color}-6)` : undefined },
                  label: { whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.25 },
                }}
                onClick={() => setAnswer(a.value)}
              >
                {a.value === 'reset' ? a.label : labels[a.value]}
              </Button>
            );
          })}
        </SimpleGrid>
        <Button
          variant={answer === 'reset' ? 'filled' : 'default'}
          color="red"
          mih={48}
          fw={600}
          aria-pressed={answer === 'reset'}
          onClick={() => setAnswer('reset')}
        >
          {t('Remove invitation and answer', 'Nyota aur jawaab hataayein', 'न्योता और जवाब हटाएँ')}
        </Button>
        <Text size="sm" c="dimmed">
          {answer === 'reset'
            ? t(
                'Remove invitations and answers for the selected days.',
                'Chune dinon se nyote aur jawaab hat jaayenge.',
                'चुने दिनों से न्योते और जवाब हट जाएँगे।',
              )
            : t(
                BULK_ANSWERS.find((a) => a.value === answer)?.hint + ' for the days you tick.',
                'Sabhi chune logon ka jawaab badlega.',
                'सभी चुने लोगों का जवाब बदलेगा।',
              )}
        </Text>

        <Checkbox.Group aria-label={t('Days', 'Din', 'दिन')} value={chosen} onChange={setChosen}>
          <Stack gap="xs">
            {days.map((d) => (
              <Checkbox key={d.date} value={d.date} label={d.label} description={d.functions.join(', ')} />
            ))}
          </Stack>
        </Checkbox.Group>

        {householdsReplaced > 0 && (
          <Text size="sm" c="red">
            {say(
              `${householdsReplaced} household${householdsReplaced === 1 ? ' has' : 's have'} an answer that will be ${answer === 'reset' ? 'removed' : 'replaced'}. You can undo right after.`,
              `${householdsReplaced} parivaar ke jawaab ${answer === 'reset' ? 'hatenge' : 'badlenge'}. Turant waapas le sakte hain.`,
            )}
          </Text>
        )}
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Button
          onClick={save}
          loading={saving}
          disabled={chosen.length === 0 || n === 0}
          color={answer === 'reset' ? 'red' : undefined}
        >
          {answer === 'reset' ? t(`Reset ${who}`, 'Nyota hataayein', 'न्योता हटाएँ') : t(`Set ${who}`, 'Jawaab save karein', 'जवाब सहेजें')}
        </Button>
      </Stack>
    </Modal>
  );
}
