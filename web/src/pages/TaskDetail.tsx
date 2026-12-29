import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Accordion, Anchor, Badge, Group, Paper, Stack, Text } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { supabase, type ChatMessage, type PlanningItem, type Task, type TaskOption, type Topic } from '../lib/supabase';
import {
  KIND_LABEL,
  OPTION_STATUS_ORDER,
  OWNER_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
  topicIcon,
  dueBadge,
  formatInr,
} from '../lib/topicMeta';
import { useEditMode } from '../hooks/useEditMode';
import { EditButton } from '../components/EditButton';
import { EmptyState } from '../components/EmptyState';
import { OptionCard } from '../components/OptionCard';
import { OptionEditor } from '../components/OptionEditor';
import { TaskEditor } from '../components/TaskEditor';
import { MessageThread } from '../components/MessageThread';
import { useRealtime } from '../hooks/useRealtime';
import { getTopics } from '../lib/topics';
import { firstError } from '../lib/loadState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';

export function TaskDetail() {
  const h = useHinglish();
  const { taskId } = useParams();
  const { isUnlocked } = useEditMode();
  const [task, setTask] = useState<Task | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [options, setOptions] = useState<TaskOption[]>([]);
  const [items, setItems] = useState<PlanningItem[]>([]);
  const [messages, setMessages] = useState<Record<string, ChatMessage>>({});
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState(false);
  const [editingOption, setEditingOption] = useState<TaskOption | null | 'new'>(null);

  async function loadTask(isActive: () => boolean = () => true) {
    if (!taskId) return;
    const [t, tp, o, i] = await Promise.all([
      supabase.from('tasks').select('*').eq('id', taskId).maybeSingle(),
      getTopics(),
      supabase.from('task_options').select('*').eq('task_id', taskId).order('sort_order'),
      supabase.from('planning_items').select('*').eq('task_id', taskId).order('created_at'),
    ]);
    if (!isActive()) return;
    // A failed load is not "that task doesn't exist".
    const failed = firstError(t, tp, o, i);
    setLoadError(failed);
    if (failed) return;
    if (!t.data) {
      setNotFound(true);
      return;
    }
    setNotFound(false);
    const taskRow = t.data as Task;
    const optionRows = (o.data ?? []) as TaskOption[];
    const itemRows = (i.data ?? []) as PlanningItem[];
    setTask(taskRow);
    setTopics((tp.data ?? []) as Topic[]);
    setOptions(optionRows);
    setItems(itemRows);

    const ids = Array.from(
      new Set([
        ...taskRow.source_msg_ids,
        ...optionRows.flatMap((x) => x.source_msg_ids),
        ...itemRows.flatMap((x) => x.source_msg_ids ?? []),
      ]),
    );
    if (ids.length) {
      const { data } = await supabase.from('messages').select('*').in('msg_id', ids).eq('is_noise', false);
      if (isActive()) setMessages(Object.fromEntries((data ?? []).map((m) => [m.msg_id, m as ChatMessage])));
    } else {
      setMessages({});
    }
  }

  useRealtime(
    taskId
      ? [
          { table: 'tasks', filter: `id=eq.${taskId}` },
          { table: 'task_options', filter: `task_id=eq.${taskId}` },
          { table: 'planning_items', filter: `task_id=eq.${taskId}` },
        ]
      : [],
    loadTask,
    { immediate: true },
  );
  // Editors call back with their own arguments; reload ignores them.
  const load = () => loadTask();

  if (notFound) {
    return (
      <Stack>
        <Anchor component={Link} to="/tasks" size="sm" c="dimmed">
          {h('← All tasks', '← Saare kaam')}
        </Anchor>
        <EmptyState
          icon="search"
          title={h("That task doesn't exist", 'Yeh kaam nahi mila')}
          hint={h('It may have been removed. Head back to all tasks.', 'Shayad hata diya gaya hai. Saare kaam dekhein.')}
        />
      </Stack>
    );
  }
  if (loadError && !task) return <LoadError message={loadError} onRetry={() => load()} />;
  if (!task) return <PageSkeleton cards={3} title />;

  const topic = topics.find((t) => t.id === task.topic_id);
  const done = task.status === 'done' || task.status === 'decided';
  const due = dueBadge(task.due_date, done);

  const sortedOptions = [...options].sort(
    (a, b) => OPTION_STATUS_ORDER.indexOf(a.status) - OPTION_STATUS_ORDER.indexOf(b.status) || a.sort_order - b.sort_order,
  );
  const live = sortedOptions.filter((o) => o.status !== 'on_hold' && o.status !== 'rejected');
  const parked = sortedOptions.filter((o) => o.status === 'on_hold' || o.status === 'rejected');
  const taskLevelItems = items.filter((i) => !i.option_id);

  const card = (o: TaskOption) => (
    <OptionCard
      key={o.id}
      option={o}
      items={items.filter((i) => i.option_id === o.id)}
      messages={messages}
      editMode={isUnlocked}
      onChanged={load}
      onEdit={setEditingOption}
    />
  );

  return (
    <Stack gap="md">
      <Anchor component={Link} to="/tasks" size="sm" c="dimmed">
        {h('← All tasks', '← Saare kaam')}
      </Anchor>

      <PageHeader
        icon={topicIcon(topic?.key)}
        title={task.title}
        action={
          <EditButton variant="light" size="xs" onClick={() => setEditingTask(true)} style={{ flexShrink: 0 }}>
            {h('Edit task', 'Kaam badlein')}
          </EditButton>
        }
      />

      <Group gap={6}>
        <Badge color={STATUS_COLOR[task.status]} variant="light">
          {plannerTerm(h, STATUS_LABEL[task.status])}
        </Badge>
        {task.priority === 'high' && !done && <Badge color="red">{h('High priority', 'Zaroori')}</Badge>}
        {task.owner && (
          <Badge color="gray" variant="outline">
            {plannerTerm(h, OWNER_LABEL[task.owner])}
          </Badge>
        )}
        {due && (
          <Badge color={due.color} variant="light" tt="none">
            {plannerTerm(h, due.label)}
          </Badge>
        )}
        {topic && (
          <Badge color="gray" variant="transparent" tt="none">
            {topic.label}
          </Badge>
        )}
      </Group>

      {task.summary && <Text style={{ overflowWrap: 'anywhere' }}>{task.summary}</Text>}

      {taskLevelItems.length > 0 && (
        <Stack gap="xs">
          <Text fw={600} c="dimmed" size="sm">
            {h('Details', 'Jaankari')}
          </Text>
          {taskLevelItems.map((i) => (
            <Paper key={i.id} withBorder p="sm">
              <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
                <div style={{ minWidth: 0 }}>
                  <Text fw={500} size="sm">
                    {i.title}
                  </Text>
                  {i.detail && (
                    <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                      {i.detail}
                    </Text>
                  )}
                </div>
                {i.amount != null && (
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <Text size="sm" fw={600}>
                      {formatInr(i.amount)}
                    </Text>
                    {i.amount_kind && (
                      <Text size="xs" c="dimmed">
                        {plannerTerm(h, KIND_LABEL[i.amount_kind])}
                      </Text>
                    )}
                  </div>
                )}
              </Group>
            </Paper>
          ))}
        </Stack>
      )}

      <Group justify="space-between" align="center">
        <Text fw={600} c="dimmed" size="sm">
          {h('Options (', 'Vikalp (')}
          {options.length})
        </Text>
        <EditButton size="xs" variant="light" onClick={() => setEditingOption('new')}>
          {h('Add option', 'Vikalp jodein')}
        </EditButton>
      </Group>

      {options.length === 0 && (
        <EmptyState
          compact
          icon="receipt"
          title={h('No options yet', 'Abhi koi option nahi')}
          hint={h(
            "Add the vendors or candidates you're comparing for this task.",
            'Jin vendors ya logon ki tulna kar rahe hain, unhe jodein.',
          )}
        />
      )}

      <Stack gap="sm">{live.map(card)}</Stack>

      {parked.length > 0 && (
        <Accordion variant="contained" radius="lg">
          <Accordion.Item value="parked">
            <Accordion.Control>
              {h('Parked: on hold or rejected (', 'Filhaal alag rakhe ya mana kiye (')}
              {parked.length})
            </Accordion.Control>
            <Accordion.Panel>
              <Stack gap="sm" pt="xs">
                {parked.map(card)}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}

      <MessageThread
        label={h('general discussion', 'Aam baatcheet')}
        msgIds={task.source_msg_ids}
        messages={messages}
        editMode={isUnlocked}
        onChanged={load}
      />

      {editingTask && <TaskEditor task={task} topics={topics} opened onClose={() => setEditingTask(false)} onSaved={load} />}
      {editingOption && (
        <OptionEditor
          taskId={task.id}
          option={editingOption === 'new' ? null : editingOption}
          opened
          onClose={() => setEditingOption(null)}
          onSaved={load}
        />
      )}
    </Stack>
  );
}
