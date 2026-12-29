import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useState } from 'react';
import { getTopics } from '../lib/topics';
import { useRealtime } from '../hooks/useRealtime';
import {
  Accordion,
  Alert,
  Anchor,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { notifications } from '@mantine/notifications';
import { useEditMode } from '../hooks/useEditMode';
import { supabase, type ChatMessage, type PlanningItem, type Suggestion, type SuggestionPayload, type Topic } from '../lib/supabase';
import { ProposalCard } from '../components/ProposalCard';
import { KIND_LABEL, STATUS_LABEL, topicIcon, formatInr } from '../lib/topicMeta';

const FIELD_LABEL: Record<string, string> = {
  type: 'Type',
  title: 'Title',
  detail: 'Detail',
  status: 'Status',
  amount: 'Amount',
  amount_kind: 'Kind of amount',
  amount_note: 'Where the number comes from',
};
const FIELD_ORDER = ['title', 'type', 'status', 'amount', 'amount_kind', 'amount_note', 'detail'];

function show(field: string, value: unknown) {
  if (value === null || value === undefined || value === '') return 'blank';
  if (field === 'amount') return formatInr(Number(value));
  if (field === 'status') return STATUS_LABEL[String(value)] ?? String(value);
  if (field === 'amount_kind') return KIND_LABEL[String(value)] ?? String(value);
  return String(value).replace('_', ' ');
}

const CONFIDENCE_COLOR = { high: 'teal', medium: 'yellow', low: 'orange' } as const;

type CardProps = {
  s: Suggestion;
  topic?: Topic;
  item?: PlanningItem;
  sources: Record<string, ChatMessage>;
  unlocked: boolean;
  onChanged: () => void;
};

function SuggestionCard({ s, topic, item, sources, unlocked, onChanged }: CardProps) {
  const h = useHinglish();
  const [showSources, setShowSources] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const isUpdate = s.kind === 'update_item';
  const payload = s.payload as Record<string, unknown>;
  const before = (item ?? {}) as unknown as Record<string, unknown>;
  const fields = FIELD_ORDER.filter((f) => f in payload && (!isUpdate || payload[f] !== before[f]));
  const title = (payload.title as string) ?? item?.title ?? h('Item', 'Entry');

  // values the editor starts from: what the suggestion would result in
  const merged = { ...before, ...payload } as Record<string, unknown>;
  const [draft, setDraft] = useState({
    title: String(merged.title ?? ''),
    detail: String(merged.detail ?? ''),
    status: String(merged.status ?? 'open'),
    type: String(merged.type ?? 'note'),
    amount: merged.amount == null ? ('' as number | '') : Number(merged.amount),
    amount_kind: String(merged.amount_kind ?? 'quote'),
    amount_note: String(merged.amount_note ?? ''),
  });

  async function accept(overrides: SuggestionPayload = {}, force = false) {
    setBusy(true);
    const { error } = await supabase.rpc('accept_suggestion', { p_id: s.id, p_overrides: overrides, p_force: force });
    setBusy(false);
    if (error) {
      if (error.message.includes('stale')) setStale(true);
      else notifications.show({ color: 'red', title: h('Could not apply', 'Badlaav nahi hua'), message: error.message });
      return;
    }
    setStale(false);
    setEditing(false);
    notifications.show({ color: 'teal', title: h('Applied', 'Badlaav ho gaya'), message: title });
    onChanged();
  }

  async function reject() {
    setBusy(true);
    const { error } = await supabase.rpc('reject_suggestion', { p_id: s.id, p_note: note || null });
    setBusy(false);
    if (error) {
      notifications.show({ color: 'red', title: h('Could not reject', 'Mana nahi kar paaye'), message: error.message });
      return;
    }
    setRejecting(false);
    onChanged();
  }

  const srcRows = s.source_msg_ids
    .map((id) => sources[id])
    .filter(Boolean)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  return (
    <Paper withBorder p="md" style={{ borderLeft: `4px solid var(--mantine-color-${s.involves_money ? 'orange' : 'rose'}-5)` }}>
      <Stack gap="sm">
        <Group gap={6}>
          <Badge variant="light" color={isUpdate ? 'blue' : 'teal'}>
            {isUpdate ? h('Change to an item', 'Entry mein badlaav') : h('New item', 'Nayi entry')}
          </Badge>
          {s.involves_money && <Badge color="orange">{h('Money', 'Paise')}</Badge>}
          <Badge variant="outline" color={CONFIDENCE_COLOR[s.confidence]}>
            {plannerTerm(h, s.confidence)} {h('confidence', 'bharosa')}
          </Badge>
        </Group>

        <Text fw={600} fz="lg">
          {title}
        </Text>

        <Stack gap={8}>
          {fields.map((f) => (
            <div key={f}>
              <Text size="xs" fw={600} c="dimmed">
                {plannerTerm(h, FIELD_LABEL[f])}
              </Text>
              {isUpdate && f in before && before[f] !== payload[f] && (
                <Text size="sm" c="dimmed" td="line-through" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                  {show(f, before[f])}
                </Text>
              )}
              <Text size="sm" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                {show(f, payload[f])}
              </Text>
            </div>
          ))}
        </Stack>

        {s.rationale && (
          <Text size="sm" c="dimmed" fs="italic">
            {h('Why:', 'Kyun')} {s.rationale}
          </Text>
        )}

        {srcRows.length > 0 && (
          <Stack gap={6}>
            <Anchor component="button" type="button" size="xs" c="rose" ta="left" onClick={() => setShowSources((v) => !v)}>
              {showSources ? h('Hide', 'Chhupaayein') : h('Show', 'Dikhaayein')} {h('sources (', 'Srot (')}
              {srcRows.length})
            </Anchor>
            {showSources &&
              srcRows.map((m) => (
                <Paper key={m.id} p="xs" bg="var(--mantine-color-default-hover)">
                  <Text size="xs" c="dimmed">
                    {m.from_me ? 'Pranjal' : (m.sender_name ?? h('Someone', 'Kisi ne'))},{' '}
                    {new Date(m.timestamp).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: 'Asia/Kolkata',
                    })}
                    , {m.chat_name}
                  </Text>
                  <Text size="sm" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                    {m.text || `[${m.media_type || 'media'}]`}
                  </Text>
                </Paper>
              ))}
          </Stack>
        )}

        {stale && (
          <Alert color="yellow" title={h('This item changed after the suggestion was made', 'Sujhaav ke baad yeh entry badli hai')}>
            <Group justify="space-between">
              <Text size="sm">
                {h(
                  'Applying will overwrite those newer changes with the suggestion.',
                  'Sujhaav maanne par naye badlaav mit jaayenge.',
                )}
              </Text>
              <Button size="xs" color="yellow" loading={busy} onClick={() => accept({}, true)}>
                {h('Apply anyway', 'Phir bhi badlein')}
              </Button>
            </Group>
          </Alert>
        )}

        <Group gap="xs">
          <Button disabled={!unlocked} loading={busy} onClick={() => accept()}>
            {h('Accept', 'Maan lein')}
          </Button>
          <Button variant="light" disabled={!unlocked} onClick={() => setEditing(true)}>
            {h('Edit & accept', 'Badal kar maanein')}
          </Button>
          <Button variant="subtle" color="gray" disabled={!unlocked} onClick={() => setRejecting(true)}>
            {h('Reject', 'Mana karein')}
          </Button>
          {!unlocked && (
            <Text size="xs" c="dimmed">
              {h('Unlock edit mode to approve', 'Manzoori ke liye PIN daalein')}
            </Text>
          )}
        </Group>
        {topic && (
          <Text size="xs" c="dimmed">
            <Icon name={topicIcon(topic.key)} size={14} /> {topic.label}
          </Text>
        )}
      </Stack>

      <Modal
        closeButtonProps={{ 'aria-label': h('Close', 'Band karein'), size: 'xl' }}
        opened={editing}
        onClose={() => setEditing(false)}
        title={h('Edit before accepting', 'Maanne se pehle badlein')}
        centered
      >
        <Stack>
          <TextInput
            label={h('Title', 'Naam')}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.currentTarget.value })}
          />
          <Textarea
            label={h('Detail', 'Jaankari')}
            minRows={4}
            autosize
            value={draft.detail}
            onChange={(e) => setDraft({ ...draft, detail: e.currentTarget.value })}
          />
          <Group grow>
            <Select
              label={h('Status', 'Haalaat')}
              data={['open', 'in_progress', 'decided', 'done'].map((value) => ({ value, label: plannerTerm(h, value) }))}
              value={draft.status}
              onChange={(v) => v && setDraft({ ...draft, status: v })}
              allowDeselect={false}
            />
            <Select
              label={h('Type', 'Kis tarah ka')}
              data={['decision', 'todo', 'vendor', 'budget_line', 'note']}
              value={draft.type}
              onChange={(v) => v && setDraft({ ...draft, type: v })}
              allowDeselect={false}
            />
          </Group>
          <NumberInput
            label={h('Amount (optional)', 'Rakam (zaroori nahi)')}
            prefix="₹"
            thousandSeparator=","
            value={draft.amount}
            onChange={(v) => setDraft({ ...draft, amount: typeof v === 'number' ? v : '' })}
          />
          {draft.amount !== '' && (
            <>
              <Select
                label={h('Kind of amount', 'Rakam ka prakaar')}
                data={[
                  { value: 'quote', label: h('Quote (an option being compared)', 'Daam (tulna ke liye)') },
                  { value: 'planned', label: h('Planned budget', 'Tay budget') },
                  { value: 'paid', label: h('Paid already', 'De chuke hain') },
                ]}
                value={draft.amount_kind}
                onChange={(v) => v && setDraft({ ...draft, amount_kind: v })}
                allowDeselect={false}
              />
              <TextInput
                label={h('Where does this number come from?', 'Yeh rakam kahaan se mili?')}
                value={draft.amount_note}
                onChange={(e) => setDraft({ ...draft, amount_note: e.currentTarget.value })}
              />
            </>
          )}
          <Button
            loading={busy}
            disabled={!draft.title}
            onClick={() =>
              accept({
                title: draft.title,
                detail: draft.detail || null,
                status: draft.status as PlanningItem['status'],
                type: draft.type as PlanningItem['type'],
                amount: draft.amount === '' ? null : draft.amount,
                amount_kind: draft.amount === '' ? null : (draft.amount_kind as PlanningItem['amount_kind']),
                amount_note: draft.amount === '' ? null : draft.amount_note || null,
              })
            }
          >
            {h('Save and accept', 'Save karke maanein')}
          </Button>
        </Stack>
      </Modal>

      <Modal
        closeButtonProps={{ 'aria-label': h('Close', 'Band karein'), size: 'xl' }}
        opened={rejecting}
        onClose={() => setRejecting(false)}
        title={h('Reject this suggestion', 'Is sujhaav ko mana karein')}
        centered
      >
        <Stack>
          <TextInput
            label={h('Reason (optional)', 'Wajah (zaroori nahi)')}
            placeholder={h('e.g. already handled, or not relevant', 'Jaise, kaam ho gaya ya zaroorat nahi')}
            value={note}
            onChange={(e) => setNote(e.currentTarget.value)}
          />
          <Button color="red" loading={busy} onClick={reject}>
            {h('Reject', 'Mana karein')}
          </Button>
        </Stack>
      </Modal>
    </Paper>
  );
}

export function Suggestions() {
  const h = useHinglish();
  const { isUnlocked } = useEditMode();
  const [pending, setPending] = useState<Suggestion[]>([]);
  const [decided, setDecided] = useState<Suggestion[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [items, setItems] = useState<Record<string, PlanningItem>>({});
  const [sources, setSources] = useState<Record<string, ChatMessage>>({});
  const [loaded, setLoaded] = useState(false);

  async function load() {
    const [{ data: p }, { data: d }, { data: t }] = await Promise.all([
      supabase.from('suggestions').select('*').eq('status', 'pending').order('created_at'),
      supabase.from('suggestions').select('*').neq('status', 'pending').order('decided_at', { ascending: false }).limit(15),
      getTopics(),
    ]);
    const pend = (p ?? []) as Suggestion[];
    setPending(pend);
    setDecided((d ?? []) as Suggestion[]);
    setTopics((t ?? []) as Topic[]);

    const targets = [...new Set(pend.map((s) => s.target_item_id).filter(Boolean))] as string[];
    if (targets.length) {
      const { data } = await supabase.from('planning_items').select('*').in('id', targets);
      setItems(Object.fromEntries((data ?? []).map((i) => [i.id, i as PlanningItem])));
    } else setItems({});

    const ids = [...new Set(pend.flatMap((s) => s.source_msg_ids))];
    if (ids.length) {
      const { data } = await supabase.from('messages').select('*').in('msg_id', ids);
      setSources(Object.fromEntries((data ?? []).map((m) => [m.msg_id, m as ChatMessage])));
    } else setSources({});
    setLoaded(true);
  }

  useRealtime(['suggestions'], load, { immediate: true });

  const byTopic = topics.map((t) => ({ topic: t, list: pending.filter((s) => s.topic_id === t.id) })).filter((g) => g.list.length);
  const topicById = Object.fromEntries(topics.map((t) => [t.id, t]));

  return (
    <Stack gap="lg">
      <PageHeader
        title={h('Suggestions', 'Sujhaav')}
        subtitle={h(
          'Claude reads new chat messages, bill photos and uploaded quotes, and proposes planner changes here. Nothing changes until one of you accepts it.',
          'Claude naye messages, bill ki photo aur diye gaye daam padhkar sujhaav deta hai. Aap mein se kisi ek ki haan ke baad hi badlaav hoga.',
        )}
      />

      {loaded && pending.length === 0 && (
        <Paper withBorder p="xl" ta="center">
          <Text fw={600}>{h('All caught up', 'Sab dekh liya')}</Text>
          <Text c="dimmed" size="sm">
            {h(
              'No suggestions waiting. Ask Claude to "update the planner" after new chat activity.',
              'Abhi koi sujhaav baaki nahi. Nayi chat ke baad Claude ko “update the planner” bolein.',
            )}
          </Text>
        </Paper>
      )}

      {byTopic.map(({ topic, list }) => (
        <Stack key={topic.id} gap="sm">
          <Title order={4}>
            <Icon name={topicIcon(topic.key)} size={14} /> {topic.label}
          </Title>
          {list.map((s) =>
            s.kind === 'new_payment' || s.kind === 'new_task' ? (
              <ProposalCard key={s.id} s={s} topic={topicById[s.topic_id]} unlocked={isUnlocked} onChanged={load} />
            ) : (
              <SuggestionCard
                key={s.id}
                s={s}
                topic={topicById[s.topic_id]}
                item={s.target_item_id ? items[s.target_item_id] : undefined}
                sources={sources}
                unlocked={isUnlocked}
                onChanged={load}
              />
            ),
          )}
        </Stack>
      ))}

      {decided.length > 0 && (
        <Accordion variant="contained">
          <Accordion.Item value="decided">
            <Accordion.Control>
              {h('Recently decided (', 'Haal ke faisle (')}
              {decided.length})
            </Accordion.Control>
            <Accordion.Panel>
              <Stack gap="xs">
                {decided.map((s) => (
                  <Group key={s.id} gap="xs" wrap="nowrap" align="flex-start">
                    <Badge color={s.status === 'accepted' ? 'teal' : 'gray'} variant="light">
                      {s.status}
                    </Badge>
                    <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                      {(s.payload as SuggestionPayload).title ??
                        (s.payload as SuggestionPayload).payee ??
                        h('Change to an item', 'Entry mein badlaav')}
                      {s.decision_note ? `, ${s.decision_note}` : ''}
                    </Text>
                  </Group>
                ))}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}
    </Stack>
  );
}
