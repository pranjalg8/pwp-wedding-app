import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Accordion, Box, Chip, Group, Paper, ScrollArea, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { supabase, type PlanningItem, type Task, type TaskOption, type Topic } from '../lib/supabase';
import { OPTION_STATUS_LABEL, OWNER_LABEL, STATUS_LABEL, topicIcon, dueBadge, formatInr, summarizeMoney } from '../lib/topicMeta';
import { EditButton } from '../components/EditButton';
import { EmptyState } from '../components/EmptyState';
import { useRealtime } from '../hooks/useRealtime';
import { getTopics } from '../lib/topics';
import { firstError } from '../lib/loadState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { TaskEditor } from '../components/TaskEditor';

type OptionRow = Pick<TaskOption, 'id' | 'task_id' | 'name' | 'status'>;
type ItemRow = Pick<PlanningItem, 'id' | 'task_id' | 'status' | 'amount' | 'amount_kind'>;

const isDone = (t: Task) => t.status === 'done' || t.status === 'decided';

function TaskCard({ task, topic, options, items }: { task: Task; topic?: Topic; options: OptionRow[]; items: ItemRow[] }) {
  const h = useHinglish();
  const money = summarizeMoney(items.map((i) => ({ amount: i.amount, status: i.status, amount_kind: i.amount_kind })));
  const chosen = options.filter((o) => o.status === 'chosen');
  const live = options.filter((o) => o.status !== 'on_hold' && o.status !== 'rejected');
  const due = dueBadge(task.due_date, isDone(task));

  let optionLine: string;
  if (options.length === 0) optionLine = h('No options yet', 'Abhi koi option nahi');
  else if (chosen.length > 0) optionLine = `${plannerTerm(h, OPTION_STATUS_LABEL.chosen)}: ${chosen.map((o) => o.name).join(', ')}`;
  else
    optionLine = h(
      `${live.length} option${live.length === 1 ? '' : 's'} open, none chosen`,
      `${live.length} vikalp hain, abhi koi nahi chuna`,
    );
  const parked = options.length - live.length;

  return (
    <Paper
      component={Link}
      to={`/tasks/${task.id}`}
      withBorder
      p="md"
      className="topic-card"
      style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
    >
      <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
        <Group gap="sm" wrap="nowrap" align="flex-start" style={{ minWidth: 0 }}>
          <Box c="dimmed">
            <Icon name={topicIcon(topic?.key)} />
          </Box>
          <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
            {task.title}
          </Text>
        </Group>
        {due && (
          <Text
            size="sm"
            c={due.color === 'red' ? 'red' : due.color === 'orange' ? 'orange' : 'dimmed'}
            fw={due.color === 'red' ? 600 : 400}
            style={{ flexShrink: 0 }}
          >
            {plannerTerm(h, due.label)}
          </Text>
        )}
      </Group>

      <Text size="sm" c="dimmed" mt="xs">
        {[
          plannerTerm(h, STATUS_LABEL[task.status]),
          task.owner ? plannerTerm(h, OWNER_LABEL[task.owner]) : null,
          task.priority === 'high' && !isDone(task) ? h('high priority', 'Zaroori') : null,
        ]
          .filter(Boolean)
          .join(', ')}
      </Text>

      <Text size="sm" mt="xs" c={chosen.length > 0 ? 'teal' : 'dimmed'} fw={chosen.length > 0 ? 600 : 400}>
        {optionLine}
        {parked > 0 ? h(`, ${parked} parked`, `, ${parked} alag rakhe`) : ''}
      </Text>

      {(money.paid > 0 || money.planned > 0) && (
        <Group gap="md" mt={4}>
          {money.paid > 0 && (
            <Text size="sm" fw={600}>
              {h('Paid', 'De diya')} {formatInr(money.paid)}
            </Text>
          )}
          {money.planned > 0 && (
            <Text size="sm" c="dimmed">
              {h('Planned', 'Tay kiya')} {formatInr(money.planned)}
            </Text>
          )}
        </Group>
      )}
    </Paper>
  );
}

export function Tasks() {
  const h = useHinglish();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [area, setArea] = useState<string>('all');
  const [owner, setOwner] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load(isActive: () => boolean = () => true) {
    const [t, tp, o, i] = await Promise.all([
      supabase.from('tasks').select('*').order('sort_order'),
      getTopics(),
      supabase.from('task_options').select('id, task_id, name, status'),
      supabase.from('planning_items').select('id, task_id, status, amount, amount_kind').not('task_id', 'is', null),
    ]);
    if (!isActive()) return;
    // Keep what is on screen when a reload fails, and say so. A failed first load stays "not loaded".
    const failed = firstError(t, tp, o, i);
    setLoadError(failed);
    if (failed) return;
    setLoaded(true);
    setTasks((t.data ?? []) as Task[]);
    setTopics((tp.data ?? []) as Topic[]);
    setOptions((o.data ?? []) as OptionRow[]);
    setItems((i.data ?? []) as ItemRow[]);
  }

  useRealtime(['tasks', 'task_options', 'planning_items'], load, { immediate: true });

  const topicById = useMemo(() => Object.fromEntries(topics.map((t) => [t.id, t])), [topics]);
  const areasWithTasks = topics.filter((t) => tasks.some((k) => k.topic_id === t.id));

  const visible = tasks
    .filter((t) => area === 'all' || t.topic_id === area)
    .filter((t) => !owner || t.owner === owner || t.owner === 'both')
    .filter((t) => !query.trim() || t.title.toLowerCase().includes(query.trim().toLowerCase()));

  const byDue = (a: Task, b: Task) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.sort_order - b.sort_order;

  const high = visible.filter((t) => !isDone(t) && t.priority === 'high').sort(byDue);
  const inProgress = visible.filter((t) => !isDone(t) && t.priority !== 'high' && t.status === 'in_progress').sort(byDue);
  const open = visible.filter((t) => !isDone(t) && t.priority !== 'high' && t.status === 'open').sort(byDue);
  const finished = visible.filter(isDone).sort(byDue);

  const openCount = tasks.filter((t) => !isDone(t)).length;

  function section(title: string, list: Task[]) {
    if (list.length === 0) return null;
    return (
      <Stack gap="sm">
        <Text fw={600} c="dimmed" size="sm">
          {title} ({list.length})
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {list.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              topic={t.topic_id ? topicById[t.topic_id] : undefined}
              options={options.filter((o) => o.task_id === t.id)}
              items={items.filter((i) => i.task_id === t.id)}
            />
          ))}
        </SimpleGrid>
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <PageHeader
        title={h('Tasks', 'Kaam')}
        subtitle={
          loaded
            ? h(
                `${openCount} to finish, ${tasks.length - openCount} done or decided`,
                `${openCount} baaki, ${tasks.length - openCount} poore ya tay`,
              )
            : '\u00a0'
        }
        action={<EditButton onClick={() => setCreating(true)}>{h('New task', 'Naya kaam')}</EditButton>}
      />

      <Stack gap="xs">
        <ScrollArea type="never">
          <Chip.Group multiple={false} value={area} onChange={(v) => setArea(v as string)}>
            <Group gap="xs" wrap="nowrap">
              <Chip value="all" size="sm" variant="light">
                {h('All areas', 'Sabhi hisse')}
              </Chip>
              {areasWithTasks.map((t) => (
                <Chip key={t.id} value={t.id} size="sm" variant="light">
                  <Icon name={topicIcon(t.key)} size={14} /> {t.label}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </ScrollArea>
        <Group grow align="flex-end">
          <TextInput
            aria-label={h('Search tasks', 'Kaam dhoondhein')}
            placeholder={h('Search tasks', 'Kaam dhoondhein')}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <Select
            aria-label={h('Owner', 'Zimmedaari')}
            placeholder={h('Anyone', 'Koi bhi')}
            clearable
            data={[
              { value: 'pranjal', label: 'Pranjal' },
              { value: 'paridhi', label: 'Paridhi' },
            ]}
            value={owner}
            onChange={setOwner}
          />
        </Group>
      </Stack>

      {loadError && <LoadError message={loadError} onRetry={() => load()} />}
      {!loaded && <PageSkeleton />}

      {section(h('High priority', 'Zaroori'), high)}
      {section(h('In progress', 'Chal raha hai'), inProgress)}
      {section(h('Open', 'Baaki'), open)}

      {finished.length > 0 && (
        <Accordion variant="contained" radius="lg">
          <Accordion.Item value="done">
            <Accordion.Control>
              {h('Done or decided (', 'Poora ya tay ho gaya (')}
              {finished.length})
            </Accordion.Control>
            <Accordion.Panel>
              <Box pt="xs">
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
                  {finished.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      topic={t.topic_id ? topicById[t.topic_id] : undefined}
                      options={options.filter((o) => o.task_id === t.id)}
                      items={items.filter((i) => i.task_id === t.id)}
                    />
                  ))}
                </SimpleGrid>
              </Box>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}

      {loaded &&
        !loadError &&
        visible.length === 0 &&
        (tasks.length === 0 ? (
          <EmptyState
            icon="tasks"
            title={h('No tasks yet', 'Abhi koi kaam nahi')}
            hint={h('Add the first thing you need to sort out for the wedding.', 'Shaadi ke liye pehla kaam jodein.')}
            action={
              <EditButton variant="light" onClick={() => setCreating(true)}>
                {h('New task', 'Naya kaam')}
              </EditButton>
            }
          />
        ) : (
          <EmptyState
            icon="search"
            title={h('No tasks match', 'Koi kaam nahi mila')}
            hint={h('Try another area, person or search word.', 'Doosra hissa, naam ya shabd chunein.')}
          />
        ))}

      {creating && (
        <TaskEditor task={null} topics={topics} opened onClose={() => setCreating(false)} onSaved={(id) => navigate(`/tasks/${id}`)} />
      )}
    </Stack>
  );
}
