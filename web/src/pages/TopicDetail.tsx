import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Accordion, ActionIcon, Anchor, Badge, Group, Paper, Stack, Text, UnstyledButton } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { notifications } from '@mantine/notifications';
import { supabase, type ChatMessage, type PlanningItem, type Topic } from '../lib/supabase';
import { useEditMode } from '../hooks/useEditMode';
import { EditButton } from '../components/EditButton';
import { EmptyState } from '../components/EmptyState';
import { ItemEditor } from '../components/ItemEditor';
import { confirmDanger } from '../lib/confirm';
import { useRealtime } from '../hooks/useRealtime';
import { getTopics } from '../lib/topics';
import { firstError } from '../lib/loadState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { KIND_LABEL, STATUS_COLOR, STATUS_LABEL, topicIcon, formatAsOf, formatInr } from '../lib/topicMeta';

const STATUS_ORDER: Record<string, number> = { open: 0, in_progress: 1, decided: 2, done: 3 };

export function TopicDetail() {
  const { topicKey } = useParams();
  return <TopicContent key={topicKey} topicKey={topicKey} />;
}

// Reset the editor when switching areas so a draft cannot be saved against another area.
function TopicContent({ topicKey }: { topicKey: string | undefined }) {
  const h = useHinglish();
  const { isUnlocked } = useEditMode();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [items, setItems] = useState<PlanningItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [editingItem, setEditingItem] = useState<PlanningItem | null | 'new'>(null);
  const [sources, setSources] = useState<Record<string, ChatMessage>>({});
  const [openSources, setOpenSources] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);

  function toggleSources(id: string) {
    setOpenSources((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // The topic comes from the shared cache; its items and its chat then load side by side, and only the
  // messages the items cite wait for the items.
  async function load(isActive: () => boolean = () => true) {
    const tp = await getTopics();
    if (!isActive()) return;
    const topicData = tp.data?.find((t) => t.key === topicKey) ?? null;
    if (tp.error || !topicData) {
      setLoadError(tp.error?.message ?? null);
      setStatus(tp.error ? 'error' : 'missing');
      return;
    }

    const [itemsRes, msgRes] = await Promise.all([
      supabase.from('planning_items').select('*').eq('topic_id', topicData.id).order('created_at', { ascending: false }),
      topicData.chat_match
        ? supabase
            .from('messages')
            .select('*')
            .ilike('chat_name', `%${topicData.chat_match}%`)
            .order('timestamp', { ascending: true })
            .limit(200)
        : Promise.resolve({ data: [] as ChatMessage[], error: null }),
    ]);
    if (!isActive()) return;
    const failed = firstError(itemsRes, msgRes);
    if (failed) {
      setLoadError(failed);
      setStatus('error');
      return;
    }
    const itemsData = (itemsRes.data ?? []) as PlanningItem[];
    setTopic(topicData);
    setItems(itemsData);
    setMessages((msgRes.data ?? []) as ChatMessage[]);
    setLoadError(null);
    setStatus('ready');

    const ids = Array.from(new Set(itemsData.flatMap((i) => i.source_msg_ids ?? [])));
    if (ids.length) {
      const { data: srcData } = await supabase.from('messages').select('*').in('msg_id', ids);
      if (isActive()) setSources(Object.fromEntries((srcData ?? []).map((m) => [m.msg_id, m as ChatMessage])));
    } else {
      setSources({});
    }
  }

  useRealtime([], load, { immediate: true });

  useRealtime(topic ? [{ table: 'planning_items', filter: `topic_id=eq.${topic.id}` }] : [], load, { enabled: !!topic });

  async function handleDelete(item: PlanningItem) {
    const ok = await confirmDanger({
      title: h('Delete this item?', 'Yeh entry hataayein?'),
      message: h(
        `"${item.title}" will be removed from this area. This is recorded in the activity log.`,
        `"${item.title}" is hisse se hat jaayega. Iska record rahega.`,
      ),
      cancelLabel: h('Cancel', 'Rehne dein'),
      confirmLabel: h('Delete item', 'Entry hataayein'),
    });
    if (!ok) return;
    const { error } = await supabase.from('planning_items').delete().eq('id', item.id);
    if (error) {
      notifications.show({ color: 'red', title: h('Could not delete', 'Hata nahi paaye'), message: error.message });
      return;
    }
    load();
  }

  if (status === 'error' && !topic)
    return <LoadError message={loadError ?? h('Something went wrong.', 'Kuch gadbad hui.')} onRetry={() => load()} />;
  if (status === 'missing')
    return (
      <EmptyState
        icon="search"
        title={h(`No area called "${topicKey}"`, `"${topicKey}" naam ka hissa nahi mila`)}
        action={
          <Anchor component={Link} to="/areas">
            {h('Back to all areas', 'Saare hisse dekhein')}
          </Anchor>
        }
      />
    );
  if (!topic) return <PageSkeleton cards={3} title />;

  const sorted = [...items].sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));

  return (
    <Stack gap="md">
      <Anchor component={Link} to="/areas" size="sm" c="dimmed">
        {h('← All areas', '← Saare hisse')}
      </Anchor>
      <PageHeader
        icon={topicIcon(topic.key)}
        title={topic.label}
        action={<EditButton onClick={() => setEditingItem('new')}>{h('Add item', 'Entry jodein')}</EditButton>}
      />

      {/* A reload that failed after the area was shown: keep the old view, but say it may be out of date. */}
      {loadError && <LoadError message={loadError} onRetry={() => load()} />}

      {sorted.length === 0 && !loadError && (
        <EmptyState
          icon={topicIcon(topic.key)}
          title={h('Nothing here yet', 'Abhi kuch nahi hai')}
          hint={h(
            'Add the first item for this area, like a quote, a booking or a note.',
            'Is hisse mein pehli entry jodein, jaise daam, booking ya note.',
          )}
          action={
            <EditButton variant="light" onClick={() => setEditingItem('new')}>
              {h('Add item', 'Entry jodein')}
            </EditButton>
          }
        />
      )}

      <Stack gap="sm">
        {sorted.map((item) => (
          <Paper
            key={item.id}
            withBorder
            p="md"
            onClick={() => isUnlocked && setEditingItem(item)}
            style={{
              cursor: isUnlocked ? 'pointer' : 'default',
              borderLeft: `4px solid var(--mantine-color-${STATUS_COLOR[item.status]}-5)`,
            }}
          >
            <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
              <Stack gap={4} style={{ minWidth: 0 }}>
                <Group gap={6} wrap="nowrap">
                  {isUnlocked ? (
                    <UnstyledButton
                      fw={600}
                      aria-label={h(`Edit ${item.title}`, `${item.title} badlein`)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItem(item);
                      }}
                    >
                      {item.title}
                    </UnstyledButton>
                  ) : (
                    <Text fw={600}>{item.title}</Text>
                  )}
                  {item.slug && (
                    <Badge size="xs" variant="light" color="rose">
                      {h('Shared setting', 'Sabki setting')}
                    </Badge>
                  )}
                </Group>
                {item.detail && (
                  <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                    {item.detail}
                  </Text>
                )}
                {item.amount_note && (
                  <Text size="xs" c="dimmed" fs="italic" style={{ overflowWrap: 'anywhere' }}>
                    {item.amount_note}
                  </Text>
                )}
                <Group gap={6} mt={4}>
                  <Badge color={STATUS_COLOR[item.status]} variant="light">
                    {plannerTerm(h, STATUS_LABEL[item.status])}
                  </Badge>
                  {item.owner && (
                    <Badge variant="outline" color="gray">
                      {{ both: h('Both of us', 'Hum dono'), pranjal: 'Pranjal', paridhi: 'Paridhi' }[item.owner]}
                    </Badge>
                  )}
                  {item.due_date && (
                    <Badge variant="outline" color="gray">
                      {h('Due', 'Aakhri tareekh')}{' '}
                      {new Date(`${item.due_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </Badge>
                  )}
                  <Badge color="gray" variant="outline">
                    {item.type.replace('_', ' ')}
                  </Badge>
                  {item.as_of && (
                    <Badge color="gray" variant="transparent" tt="none">
                      {h('as of', 'tak')} {formatAsOf(item.as_of)}
                    </Badge>
                  )}
                </Group>
                {item.source_msg_ids.length > 0 && (
                  <Anchor
                    component="button"
                    type="button"
                    size="xs"
                    c="rose"
                    onClick={(e: React.MouseEvent) => {
                      e.stopPropagation();
                      toggleSources(item.id);
                    }}
                  >
                    {openSources.has(item.id) ? h('Hide', 'Chhupaayein') : h('Show', 'Dikhaayein')} {h('sources (', 'Srot (')}
                    {item.source_msg_ids.length})
                  </Anchor>
                )}
                {openSources.has(item.id) && (
                  <Stack gap={6} mt={4} onClick={(e) => e.stopPropagation()}>
                    {item.source_msg_ids
                      .map((id) => sources[id])
                      .filter(Boolean)
                      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
                      .map((m) => (
                        <Paper key={m.id} p="xs" bg="var(--mantine-color-default-hover)" radius="md">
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
              </Stack>
              <Stack gap={4} align="flex-end" style={{ flexShrink: 0 }}>
                {item.amount != null && <Text fw={600}>{formatInr(item.amount)}</Text>}
                {item.amount != null && item.amount_kind && (
                  <Badge
                    size="xs"
                    color={item.amount_kind === 'paid' ? 'teal' : item.amount_kind === 'planned' ? 'blue' : 'gray'}
                    variant="light"
                  >
                    {plannerTerm(h, KIND_LABEL[item.amount_kind])}
                  </Badge>
                )}
                {isUnlocked && !item.slug && (
                  <ActionIcon
                    color="red"
                    variant="subtle"
                    size={40}
                    aria-label={h(`Delete ${item.title}`, `${item.title} hataayein`)}
                    title={h('Delete item', 'Entry hataayein')}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item);
                    }}
                  >
                    ✕
                  </ActionIcon>
                )}
              </Stack>
            </Group>
          </Paper>
        ))}
      </Stack>

      {messages.length > 0 && (
        <Accordion variant="contained" radius="lg">
          <Accordion.Item value="source">
            <Accordion.Control>
              {h('Source WhatsApp messages (', 'Asli WhatsApp messages (')}
              {messages.length})
            </Accordion.Control>
            <Accordion.Panel>
              <Stack gap="xs">
                {messages.map((m) => (
                  <Text size="sm" key={m.id} style={{ overflowWrap: 'anywhere' }}>
                    <Text span fw={600}>
                      {m.from_me ? h('You', 'Aap') : m.sender_name}:
                    </Text>{' '}
                    {m.text || `[${m.media_type || 'media'}]`}
                  </Text>
                ))}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}

      {editingItem && (
        <ItemEditor
          topicId={topic.id}
          item={editingItem === 'new' ? null : editingItem}
          opened
          onClose={() => setEditingItem(null)}
          onSaved={() => load()}
        />
      )}
    </Stack>
  );
}
