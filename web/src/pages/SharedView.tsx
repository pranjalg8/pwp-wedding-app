import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Accordion,
  Alert,
  Anchor,
  Badge,
  Button,
  Container,
  Group,
  Loader,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import { Names } from '../components/Names';
import { Dot } from '../components/Dot';

import { CountdownHero } from '../components/CountdownHero';
import { SECTIONS, SENSITIVE, timeLeft, type SectionKey } from '../lib/shareLinks';
import { STATUS_COLOR as HOUSEHOLD_COLOR, STATUS_LABEL as HOUSEHOLD_LABEL, STATUS_ORDER } from '../lib/guestStatus';
import { CountStepper } from '../components/CountStepper';
import { EmptyState } from '../components/EmptyState';
import { OPTION_STATUS_COLOR, OPTION_STATUS_LABEL, OWNER_LABEL, STATUS_COLOR, STATUS_LABEL, formatInr } from '../lib/topicMeta';

// What the share function sends back. It has already left out whatever the link does not allow.
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Payload = {
  link: {
    label: string;
    access: 'view' | 'edit';
    sections: SectionKey[];
    show: Record<string, boolean>;
    expiresAt: string;
    edit?: { tasks: boolean; rsvp: boolean };
  };
  data: Record<string, Row>;
};
type Counts = { coming: number; maybe: number; declined: number };
type Edits = {
  taskStatus?: (taskId: string, status: string) => Promise<void>;
  rsvp?: (guestId: string, date: string, counts: Counts) => Promise<void>;
};
type State = { phase: 'loading' } | { phase: 'unavailable' } | { phase: 'ready'; payload: Payload };

const day = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDay = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function Hidden({ what }: { what: string }) {
  const hx = useHinglish();

  return (
    <Alert color="gray" variant="light" title={hx('Not included in this link', 'Is link mein nahi hai')}>
      {hx('The person who shared this chose not to include', 'Link bhejne waale ne yeh jaankari shaamil nahi ki')} {what}.
    </Alert>
  );
}

// A vendor contact as tappable links, so a phone can call or email straight from the page.
function Contact({ c, size = 'xs' }: { c: Row | null | undefined; size?: 'xs' | 'sm' }) {
  if (!c || !(c.person || c.phone || c.email)) return null;
  const parts = [
    c.person ? <span key="p">{c.person}</span> : null,
    c.phone ? (
      // Dial the first number when several are written ("98765 43210 / 91234 56789"), not all of them run together.
      <Anchor
        key="t"
        href={`tel:${String(c.phone)
          .split(/[/,;]|\bor\b/)[0]
          .replace(/[^\d+]/g, '')}`}
        size={size}
      >
        {c.phone}
      </Anchor>
    ) : null,
    c.email ? (
      <Anchor key="e" href={`mailto:${c.email}`} size={size} style={{ wordBreak: 'break-all' }}>
        {c.email}
      </Anchor>
    ) : null,
  ].filter(Boolean);
  return (
    <Text size={size} component="div">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ', '}
          {p}
        </span>
      ))}
    </Text>
  );
}

function Home({ d }: { d: Row }) {
  const hx = useHinglish();

  const c = d.taskCounts as Row;
  return (
    <Stack gap="md">
      <CountdownHero
        compact
        eyebrow={`${shortDay(d.weddingStart)}${d.weddingEnd !== d.weddingStart ? ` to ${shortDay(d.weddingEnd)}` : ''}`}
        days={d.daysToGo as number}
      />
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
        {[
          [hx('Open', 'Baaki'), c.open],
          [hx('In progress', 'Chal raha hai'), c.inProgress],
          [hx('Decided', 'Tay hai'), c.decided],
          [hx('Done', 'Ho gaya'), c.done],
        ].map(([label, n]) => (
          <Paper key={label as string} withBorder p="md">
            <Text size="xs" fw={600} c="dimmed">
              {label}
            </Text>
            <Text fz={26} fw={600}>
              {n}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Paper withBorder p="md">
          <Text fw={600} mb="xs">
            {hx('Due next', 'Agla kaam')}
          </Text>
          {(d.upcoming as Row[]).length === 0 ? (
            <EmptyState
              compact
              icon="calendar"
              title={hx('Nothing due right now', 'Abhi kuch baaki nahi')}
              hint={hx('Anything with a date will show up here.', 'Tareekh waali cheezein yahaan dikhengi.')}
            />
          ) : (
            <Stack gap="xs">
              {(d.upcoming as Row[]).map((t) => (
                <Group key={t.title} justify="space-between" wrap="nowrap" gap="sm">
                  <div style={{ minWidth: 0 }}>
                    <Text size="sm" fw={500}>
                      {t.title}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {t.owner ? OWNER_LABEL[t.owner] : ''}
                    </Text>
                  </div>
                  <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
                    {shortDay(t.due_date)}
                  </Text>
                </Group>
              ))}
            </Stack>
          )}
        </Paper>
        <Paper withBorder p="md">
          <Text fw={600} mb="xs">
            {hx('Needs a decision', 'Faisla baaki hai')}
          </Text>
          {(d.needsDecision as string[]).length === 0 ? (
            <EmptyState
              compact
              icon="functions"
              title={hx('All decided', 'Sab tay hai')}
              hint={hx('Everything with options already has a pick.', 'Har jagah ek option chun liya hai.')}
            />
          ) : (
            <Stack gap={6}>
              {(d.needsDecision as string[]).map((t) => (
                <Text key={t} size="sm">
                  {t}
                </Text>
              ))}
            </Stack>
          )}
        </Paper>
      </SimpleGrid>
    </Stack>
  );
}

function Tasks({ tasks, onStatus }: { tasks: unknown; onStatus?: Edits['taskStatus'] }) {
  const hx = useHinglish();

  const list = tasks as Row[];
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  return (
    <Accordion variant="separated" radius="md">
      {list.map((t) => (
        <Accordion.Item key={t.title} value={t.title}>
          <Accordion.Control>
            <Group justify="space-between" wrap="nowrap" gap="sm" pr="xs">
              <div style={{ minWidth: 0 }}>
                <Text fw={600} size="sm">
                  {t.title}
                </Text>
                <Text size="xs" c="dimmed">
                  {[t.area, t.owner ? OWNER_LABEL[t.owner] : null, t.due_date ? `due ${shortDay(t.due_date)}` : null]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </div>
              <Badge color={STATUS_COLOR[t.status]} variant="light" style={{ flexShrink: 0 }}>
                {sharedCopy(hx, STATUS_LABEL[t.status])}
              </Badge>
            </Group>
          </Accordion.Control>
          <Accordion.Panel>
            <Stack gap="sm">
              {onStatus && t.id && (
                <Select
                  label={hx('Status', 'Sthiti')}
                  size="md"
                  w={{ base: '100%', xs: 260 }}
                  allowDeselect={false}
                  disabled={busy === t.id}
                  value={t.status}
                  data={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
                  error={err && busy === null && savedId === null ? err : undefined}
                  description={savedId === t.id ? hx('Saved', 'Save ho gaya') : undefined}
                  onChange={async (v) => {
                    if (!v || v === t.status) return;
                    setBusy(t.id);
                    setErr(null);
                    setSavedId(null);
                    try {
                      await onStatus(t.id, v);
                      setSavedId(t.id);
                    } catch {
                      setErr(hx('Could not save that change. Please try again.', 'Save nahi hua. Phir koshish karein.'));
                    } finally {
                      setBusy(null);
                    }
                  }}
                />
              )}
              {t.summary && <Text size="sm">{t.summary}</Text>}
              {t.money && (
                <Text size="sm" fw={600}>
                  {[
                    t.money.paid > 0 ? `Paid ${formatInr(t.money.paid)}` : null,
                    t.money.planned > 0 ? `Planned ${formatInr(t.money.planned)}` : null,
                    t.money.openLow > 0
                      ? `Open quotes ${formatInr(t.money.openLow)}${t.money.openHigh !== t.money.openLow ? ` to ${formatInr(t.money.openHigh)}` : ''}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || hx('No amounts yet', 'Abhi rakam nahi hai')}
                </Text>
              )}
              {(t.options as Row[]).length === 0 ? (
                <EmptyState
                  compact
                  icon="receipt"
                  title={hx('No options yet', 'Abhi koi option nahi')}
                  hint={hx('Choices will appear here as they come in.', 'Options aate hi yahaan dikhenge.')}
                />
              ) : (
                (t.options as Row[]).map((o) => (
                  <Group key={o.name} align="flex-start" wrap="nowrap" gap="sm">
                    <Badge color={OPTION_STATUS_COLOR[o.status]} variant="light" style={{ flexShrink: 0 }}>
                      {sharedCopy(hx, OPTION_STATUS_LABEL[o.status])}
                    </Badge>
                    <div style={{ minWidth: 0 }}>
                      <Text size="sm" fw={500}>
                        {o.name}
                      </Text>
                      {o.summary && (
                        <Text size="xs" c="dimmed">
                          {o.summary}
                        </Text>
                      )}
                      {o.why_note && (
                        <Text size="xs" c="dimmed">
                          {o.why_note}
                        </Text>
                      )}
                      <Contact c={o.contact} />
                    </div>
                  </Group>
                ))
              )}
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

function Functions({ fns }: { fns: unknown }) {
  const hx = useHinglish();

  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
      {(fns as Row[]).map((f) => (
        <Paper key={f.name} withBorder p="md">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text fw={600}>{f.name}</Text>
            <Badge variant="light" color={f.status === 'decided' ? 'teal' : f.status === 'in_progress' ? 'blue' : 'orange'}>
              {f.status === 'decided'
                ? hx('Decided', 'Tay hai')
                : f.status === 'in_progress'
                  ? hx('In progress', 'Chal raha hai')
                  : hx('Open', 'Baaki')}
            </Badge>
          </Group>
          <Text size="sm" c="dimmed">
            {day(f.event_date)}, {f.slot === 'first_half' ? hx('First half', 'Pehla hissa') : hx('Second half', 'Doosra hissa')}
          </Text>
          {f.theme && (
            <Text size="sm" mt="xs">
              {f.theme}
            </Text>
          )}
          {(f.colours.length > 0 || f.avoid_colours.length > 0) && (
            <Group gap={6} mt="xs">
              {(f.colours as string[]).map((c) => (
                <Badge key={c} color="teal" variant="light">
                  {c}
                </Badge>
              ))}
              {(f.avoid_colours as string[]).map((c) => (
                <Badge key={c} color="red" variant="light">
                  {hx('avoid', 'na pehnein')} {c}
                </Badge>
              ))}
            </Group>
          )}
          {f.notes && (
            <Text size="sm" c="dimmed" mt="xs">
              {f.notes}
            </Text>
          )}
        </Paper>
      ))}
    </SimpleGrid>
  );
}

const ANSWER_FIELDS: { key: keyof Counts; label: string; hint: string; color: string }[] = [
  { key: 'coming', label: 'Yes', hint: 'coming', color: 'teal' },
  { key: 'maybe', label: 'Maybe', hint: 'not sure yet', color: 'yellow' },
  { key: 'declined', label: 'No', hint: 'not coming', color: 'red' },
];

function AnswerEditor({
  name,
  persons,
  answer,
  onSave,
}: {
  name: string;
  persons: number;
  answer: Row;
  onSave: (c: Counts) => Promise<void>;
}) {
  const hx = useHinglish();

  const server: Counts = { coming: answer.coming, maybe: answer.maybe, declined: answer.declined };
  // Only hold our own copy while the guest is changing something, so a refresh from the server shows through.
  const [draft, setDraft] = useState<Counts | null>(null);
  // What was last saved from here, and what the server showed before it. The page refreshes after a save, but if
  // that refresh fails the answer must not jump back to the old numbers under "Saved". Once the server shows
  // anything else, its numbers win again.
  const [saved, setSaved] = useState<{ counts: Counts; before: Counts } | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const sameAs = (a: Counts, b: Counts) => a.coming === b.coming && a.maybe === b.maybe && a.declined === b.declined;
  const current = saved && sameAs(server, saved.before) ? saved.counts : server;
  const v = draft ?? current;
  const dirty = v.coming !== current.coming || v.maybe !== current.maybe || v.declined !== current.declined;
  const total = v.coming + v.maybe + v.declined;
  const over = total > persons;

  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 4000);
    return () => clearTimeout(t);
  }, [justSaved]);

  async function save() {
    const before = server;
    setSaving(true);
    setErr(null);
    try {
      await onSave(v);
      setSaved({ counts: v, before });
      setDraft(null);
      setJustSaved(true);
    } catch {
      setErr(
        hx(
          'That did not save. Please check your connection and try again.',
          'Save nahi hua. Internet check karke phir koshish karein.',
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Paper withBorder radius="md" p="sm" mt="xs">
      <Stack gap="sm">
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text size="sm" fw={600}>
            {day(answer.date)}
          </Text>
          <Text size="xs" c="dimmed">
            {total} {hx('of', 'mein se')} {persons} {hx('answered', 'ne jawaab diya')}
          </Text>
        </Group>
        {ANSWER_FIELDS.map((f) => (
          <CountStepper
            key={f.key}
            label={f.label}
            hint={f.hint}
            color={f.color}
            value={v[f.key]}
            canAdd={total < persons}
            disabled={saving}
            context={`${name} on ${shortDay(answer.date)}`}
            onChange={(n) => {
              setJustSaved(false);
              setDraft({ ...v, [f.key]: n });
            }}
          />
        ))}
        {over && (
          <Text size="sm" c="red">
            {hx('That is more than the', 'Is ghar mein kul')} {persons}{' '}
            {hx('people in this household.', 'log hain. Ginti isse zyaada hai.')}
          </Text>
        )}
        {err && (
          <Text size="sm" c="red" role="alert">
            {err}
          </Text>
        )}
        {justSaved && !dirty ? (
          <Text
            size="sm"
            c="teal"
            fw={600}
            ta="center"
            role="status"
            aria-live="polite"
            mih={44}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {hx('Saved, thank you', 'Save ho gaya, dhanyavaad')}
          </Text>
        ) : (
          <Button fullWidth h={44} disabled={!dirty || over} loading={saving} onClick={save}>
            {dirty ? hx('Save answer', 'Jawaab save karein') : hx('No changes to save', 'Koi badlaav nahi')}
          </Button>
        )}
      </Stack>
    </Paper>
  );
}

function Guests({ g, onRsvp }: { g: Row; onRsvp?: Edits['rsvp'] }) {
  const hx = useHinglish();

  const counts = g.counts as Record<string, { households: number; people: number }>;
  const days = Object.entries(g.byDay as Record<string, Row>).sort(([a], [b]) => a.localeCompare(b));
  return (
    <Stack gap="md">
      <Paper withBorder p="md">
        <Group align="baseline" gap="xs" mb="sm">
          <Text fz={30} fw={600} lh={1}>
            {g.people}
          </Text>
          <Text c="dimmed">
            {hx('people in', 'log,')} {g.households} {hx('households', 'ghar')}
          </Text>
        </Group>
        <Group gap="xs">
          {STATUS_ORDER.filter((s) => s !== 'to_send').map((s) => (
            <Text key={s} size="sm" mr="sm">
              <Dot color={HOUSEHOLD_COLOR[s]} />
              {s === 'waiting' ? hx('No reply yet', 'Abhi jawaab nahi') : sharedCopy(hx, HOUSEHOLD_LABEL[s])}:{' '}
              {counts[s]?.households ?? 0}
            </Text>
          ))}
        </Group>
      </Paper>
      {days.length > 0 && (
        <Paper withBorder p="md">
          <Text fw={600} mb="xs">
            {hx('People by day', 'Din ke hisaab se log')}
          </Text>
          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{hx('Day', 'Din')}</Table.Th>
                <Table.Th ta="right">{hx('Yes', 'Haan')}</Table.Th>
                <Table.Th ta="right">{hx('Maybe', 'Shayad')}</Table.Th>
                <Table.Th ta="right">{hx('No', 'Nahi')}</Table.Th>
                <Table.Th ta="right">{hx('No reply', 'Jawaab baaki')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {days.map(([date, r]) => (
                <Table.Tr key={date}>
                  <Table.Td>{day(date)}</Table.Td>
                  <Table.Td ta="right">{r.coming}</Table.Td>
                  <Table.Td ta="right">{r.maybe}</Table.Td>
                  <Table.Td ta="right">{r.declined}</Table.Td>
                  <Table.Td ta="right">{r.noReply}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      )}
      {g.list ? (
        <Stack gap="sm">
          {(g.list as Row[]).map((h) => (
            <Paper key={h.id ?? h.name + h.persons} withBorder p="md">
              <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                <div style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600}>
                    {h.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {[h.family_members, h.group, h.location].filter(Boolean).join(', ')}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {h.persons} {h.persons === 1 ? 'person' : 'people'}
                  </Text>
                </div>
                <Text size="sm" style={{ flexShrink: 0 }}>
                  <Dot color={HOUSEHOLD_COLOR[h.status as keyof typeof HOUSEHOLD_COLOR]} />
                  {sharedCopy(hx, HOUSEHOLD_LABEL[h.status as keyof typeof HOUSEHOLD_LABEL])}
                </Text>
              </Group>
              {(h.answers as Row[]).length > 0 && (
                <Stack gap={0} mt="sm">
                  {(h.answers as Row[]).map((a) =>
                    onRsvp && h.id ? (
                      <AnswerEditor
                        key={a.date}
                        name={h.name}
                        persons={h.persons}
                        answer={a}
                        onSave={(c) => onRsvp(h.id, a.date, c)}
                      />
                    ) : (
                      <Text key={a.date} size="xs">
                        {shortDay(a.date)}: {a.coming} {hx('yes,', 'haan,')} {a.maybe} {hx('maybe,', 'shayad,')} {a.declined}{' '}
                        {hx('no', 'nahi')}
                      </Text>
                    ),
                  )}
                </Stack>
              )}
            </Paper>
          ))}
        </Stack>
      ) : (
        <Text size="xs" c="dimmed">
          {hx(
            'Guest names are not included in this link, only the totals.',
            'Sirf ginti dikhegi. Mehmaanon ke naam is link mein nahi hain.',
          )}
        </Text>
      )}
    </Stack>
  );
}

function Rooms({ r }: { r: Row }) {
  const hx = useHinglish();

  return (
    <Stack gap="md">
      {(r.sites as Row[]).map((s) => (
        <Paper key={s.name} withBorder p="md">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text fw={600}>{s.name}</Text>
            <Group gap={4} wrap="nowrap">
              <Text size="sm" c="dimmed">
                {s.role === 'main' ? hx('Main stay', 'Mukhya jagah') : hx('Elsewhere', 'Doosri jagah')},{' '}
                {s.has_lift ? 'lift' : hx('no lift', 'lift nahi hai')}
              </Text>
            </Group>
          </Group>
          <Text size="sm" mt={4}>
            {(s.nights as Row[]).map((n) => `${shortDay(n.night)}: ${n.rooms} rooms`).join(', ')}
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            {[s.floors, s.people_per_room ? `${s.people_per_room} people a room` : null, s.distance_note, s.booking_note, s.notes]
              .filter(Boolean)
              .join(', ')}
          </Text>
          <Text size="xs" mt={4}>
            {s.placedRooms > 0
              ? `${s.placedRooms} rooms placed with households`
              : hx('No households placed here yet', 'Abhi kisi ko yahaan nahi rakha')}
          </Text>
        </Paper>
      ))}
      {r.placements && (r.placements as Row[]).length > 0 && (
        <Paper withBorder p="md">
          <Text fw={600} mb="xs">
            {hx('Who is staying where', 'Kaun kahaan rukega?')}
          </Text>
          <Stack gap={4}>
            {(r.placements as Row[]).map((p, i) => (
              <Text key={i} size="sm">
                {p.name}: {p.site} ({p.rooms})
              </Text>
            ))}
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}

function Budget({ b }: { b: Row }) {
  const hx = useHinglish();

  if (b.hidden) return <Hidden what={hx('amounts and money', 'paise')} />;
  const s = b.settings as Row | null;
  const paid = (b.payments as Row[]).reduce((a, p) => a + p.amount, 0);
  const due = (b.schedule as Row[]).filter((x) => x.status === 'pending').reduce((a, p) => a + p.amount, 0);
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
        {[
          [hx('Paid so far', 'Ab tak diya'), formatInr(paid)],
          [hx('Still to pay', 'Dena baaki'), formatInr(due)],
          [
            hx('Funds available', 'Paise uplabdh'),
            s?.funds_available != null ? formatInr(Number(s.funds_available)) : hx('Not set', 'Tay nahi'),
          ],
          [
            hx('Added each month', 'Har mahine jodte hain'),
            s?.monthly_addition ? formatInr(Number(s.monthly_addition)) : hx('None', 'Koi nahi'),
          ],
        ].map(([l, v]) => (
          <Paper key={l} withBorder p="md">
            <Text size="xs" fw={600} c="dimmed">
              {l}
            </Text>
            <Text fz={22} fw={600}>
              {v}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <Paper withBorder p="md">
        <Text fw={600} mb="xs">
          {hx('Payments due', 'Payment baaki')}
        </Text>
        {(b.schedule as Row[]).length === 0 ? (
          <EmptyState
            compact
            icon="calendar"
            title={hx('Nothing scheduled', 'Koi payment tay nahi')}
            hint={hx('No payments are due at the moment.', 'Abhi koi payment nahi deni hai.')}
          />
        ) : (
          <Stack gap="xs">
            {(b.schedule as Row[]).map((p, i) => (
              <Group key={i} justify="space-between" wrap="nowrap" gap="sm">
                <div style={{ minWidth: 0 }}>
                  <Text size="sm" fw={500}>
                    {p.payee}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {[shortDay(p.due_date), p.area, p.is_estimate ? 'estimate' : null, p.status !== 'pending' ? p.status : null]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                </div>
                <Text size="sm" fw={600} style={{ flexShrink: 0 }}>
                  {formatInr(p.amount)}
                </Text>
              </Group>
            ))}
          </Stack>
        )}
      </Paper>
      <Paper withBorder p="md">
        <Text fw={600} mb="xs">
          {hx('Payments made', 'Diye gaye paise')}
        </Text>
        <Stack gap="xs">
          {(b.payments as Row[]).map((p, i) => (
            <Group key={i} justify="space-between" wrap="nowrap" gap="sm">
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500}>
                  {p.payee}
                </Text>
                <Text size="xs" c="dimmed">
                  {[shortDay(p.paid_on), p.purpose].filter(Boolean).join(', ')}
                </Text>
              </div>
              <Text size="sm" fw={600} style={{ flexShrink: 0 }}>
                {formatInr(p.amount)}
              </Text>
            </Group>
          ))}
        </Stack>
      </Paper>
    </Stack>
  );
}

function Vendors({ v }: { v: unknown }) {
  const hx = useHinglish();

  const list = v as Row[];
  return (
    <Paper withBorder p={0} style={{ overflow: 'hidden' }}>
      <Table.ScrollContainer minWidth={480}>
        <Table verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{hx('Who', 'Kaun')}</Table.Th>
              <Table.Th>{hx('For', 'Kis liye')}</Table.Th>
              <Table.Th>{hx('Status', 'Sthiti')}</Table.Th>
              <Table.Th>{hx('Contact', 'Sampark')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {list.map((x, i) => (
              <Table.Tr key={i}>
                <Table.Td fw={500}>{x.name}</Table.Td>
                <Table.Td>{x.task}</Table.Td>
                <Table.Td>
                  <Badge size="sm" variant="light" color={OPTION_STATUS_COLOR[x.status]}>
                    {sharedCopy(hx, OPTION_STATUS_LABEL[x.status])}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  {x.contact && (x.contact.person || x.contact.phone || x.contact.email) ? (
                    <Contact c={x.contact} size="sm" />
                  ) : (
                    hx('None', 'Koi nahi')
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Paper>
  );
}

function Honeymoon({ h }: { h: Row }) {
  const hx = useHinglish();

  if (h.hidden) return <Hidden what={hx('the honeymoon', 'honeymoon')} />;
  const items = h.items as Row[];
  return (
    <Stack gap="sm">
      {items.length === 0 && (
        <EmptyState
          icon="honeymoon"
          title={hx('Nothing here yet', 'Abhi kuch nahi hai')}
          hint={hx(
            'The honeymoon plans are still being dreamt up. Check back soon!',
            'Honeymoon ka plan ban raha hai. Baad mein dekhein.',
          )}
        />
      )}
      {items.map((i, n) => (
        <Paper key={n} withBorder p="md">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text fw={600}>{i.title}</Text>
            {i.amount != null && (
              <Text fw={600} style={{ flexShrink: 0 }}>
                {formatInr(i.amount)}
              </Text>
            )}
          </Group>
          {i.detail && (
            <Text size="sm" c="dimmed">
              {i.detail}
            </Text>
          )}
        </Paper>
      ))}
    </Stack>
  );
}

// Opened from a share link: #/s/<secret>. No planner login. The secret stays in the URL fragment, so it is never
// sent to the website's host, only to the share function. Every failure looks the same on purpose.
export function SharedView() {
  const hx = useHinglish();

  const { token } = useParams();

  const [state, setState] = useState<State>({ phase: 'loading' });
  const [tab, setTab] = useState<string | null>(null);

  const call = useCallback(
    (extra: Record<string, unknown> = {}) =>
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...extra }),
      }),
    [token],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await call();
        if (!res.ok) throw new Error('unavailable');
        const payload = (await res.json()) as Payload;
        if (active) {
          setState({ phase: 'ready', payload });
          setTab(payload.link.sections[0] ?? null);
        }
      } catch {
        if (active) setState({ phase: 'unavailable' });
      }
    })();
    return () => {
      active = false;
    };
  }, [call]);

  // An edit is sent to the share function, which checks the link again. Then the page is refreshed in place.
  const send = useCallback(
    async (extra: Record<string, unknown>) => {
      const res = await call(extra);
      if (!res.ok) throw new Error('rejected');
      const fresh = await call();
      if (fresh.ok) setState({ phase: 'ready', payload: (await fresh.json()) as Payload });
    },
    [call],
  );

  if (state.phase === 'loading') {
    return (
      <Group justify="center" mt={120}>
        <Loader color="rose" />
      </Group>
    );
  }
  if (state.phase === 'unavailable') {
    return (
      <Container size="xs" mt={100}>
        <Paper withBorder p="xl" ta="center">
          <Title order={1} size="h3">
            {hx("This link isn't available", 'Yeh link nahi khul raha')}
          </Title>
          <Text c="dimmed" mt="xs">
            {hx(
              'It may have expired or been withdrawn. Please ask for a new one.',
              'Link ki avadhi poori ho gayi hai ya ise band kar diya gaya hai. Naya link maangein.',
            )}
          </Text>
        </Paper>
      </Container>
    );
  }

  const { link, data } = state.payload;
  const included = SENSITIVE.filter((s) => link.show[s.key]);
  const sections = link.sections.filter((k) => data[k] !== undefined);

  const edits: Edits = {
    taskStatus: link.edit?.tasks ? (taskId, status) => send({ action: 'task_status', taskId, status }) : undefined,
    rsvp: link.edit?.rsvp ? (guestId, date, c) => send({ action: 'rsvp', guestId, date, ...c }) : undefined,
  };

  const render = (k: SectionKey) => {
    const d = data[k] as Row;
    switch (k) {
      case 'home':
        return <Home d={d} />;
      case 'tasks':
        return <Tasks tasks={d} onStatus={edits.taskStatus} />;
      case 'functions':
        return <Functions fns={d} />;
      case 'guests':
        return <Guests g={d} onRsvp={edits.rsvp} />;
      case 'rooms':
        return <Rooms r={d} />;
      case 'budget':
        return <Budget b={d} />;
      case 'vendors':
        return <Vendors v={d} />;
      case 'honeymoon':
        return <Honeymoon h={d} />;
    }
  };

  return (
    <Container size="md" py="lg">
      <Stack gap="lg">
        <div>
          <Title order={1}>
            <Names />
          </Title>
          <Group gap="xs" mt={4}>
            <Text size="sm" c="dimmed">
              {hx('Shared view,', 'Share ki hui list,')}{' '}
              {link.access === 'edit' ? hx('can edit', 'badal sakte hain') : hx('view only', 'sirf dekh sakte hain')}
            </Text>
            <Text size="sm" c="dimmed">
              {sharedCopy(hx, timeLeft(link.expiresAt))}
            </Text>
          </Group>
          {(edits.taskStatus || edits.rsvp) && (
            <Text size="sm" c="dimmed" mt={6}>
              {hx('Welcome! You can update', 'Swagat hai! Aap')}{' '}
              {[
                edits.taskStatus ? hx('task status', 'kaam ki sthiti') : null,
                edits.rsvp ? hx('how many people are coming', 'kitne log aa rahe hain') : null,
              ]
                .filter(Boolean)
                .join(hx(' and ', ' aur '))}{' '}
              {hx(
                'here. Changes are saved straight away and recorded under this link.',
                'badal sakte hain. Badlaav turant save honge aur is link ke naam se darj honge.',
              )}
            </Text>
          )}
          {included.length > 0 && (
            <Text size="xs" c="orange" mt={4}>
              {hx('This link includes', 'Is link mein')} {included.map((s) => sharedCopy(hx, s.label).toLowerCase()).join(', ')}
              {hx('. Please do not forward it.', 'hai. Ise forward na karein.')}
            </Text>
          )}
        </div>

        <Tabs value={tab} onChange={setTab} keepMounted={false}>
          <Tabs.List style={{ flexWrap: 'nowrap', overflowX: 'auto' }}>
            {sections.map((k) => (
              <Tabs.Tab key={k} value={k} style={{ whiteSpace: 'nowrap' }}>
                {sharedCopy(hx, SECTIONS.find((s) => s.key === k)?.label ?? k)}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {sections.map((k) => (
            <Tabs.Panel key={k} value={k} pt="md">
              {render(k)}
            </Tabs.Panel>
          ))}
        </Tabs>
      </Stack>
    </Container>
  );
}
