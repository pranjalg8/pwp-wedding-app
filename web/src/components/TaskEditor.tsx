import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Group, Select, Textarea, TextInput } from '@mantine/core';
import { supabase, type Task, type Topic } from '../lib/supabase';
import { useDirty } from '../hooks/useDirty';
import { FormModal } from './FormModal';
import { OWNER_LABEL, STATUS_LABEL } from '../lib/topicMeta';

export function TaskEditor({
  task,
  topics,
  opened,
  onClose,
  onSaved,
}: {
  task: Task | null;
  topics: Topic[];
  opened: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const h = useHinglish();
  const [title, setTitle] = useState(task?.title ?? '');
  const [summary, setSummary] = useState(task?.summary ?? '');
  const [topicId, setTopicId] = useState<string | null>(task?.topic_id ?? null);
  const [owner, setOwner] = useState<string | null>(task?.owner ?? null);
  const [priority, setPriority] = useState<string>(task?.priority ?? 'normal');
  const [status, setStatus] = useState<string>(task?.status ?? 'open');
  const [dueDate, setDueDate] = useState(task?.due_date ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = useDirty([title, summary, topicId, owner, priority, status, dueDate]);

  async function save(): Promise<boolean> {
    setSaving(true);
    setError(null);
    const payload = {
      title,
      summary: summary || null,
      topic_id: topicId,
      owner,
      priority,
      status,
      due_date: dueDate || null,
    };
    const res = task
      ? await supabase.from('tasks').update(payload).eq('id', task.id).select('id').single()
      : await supabase.from('tasks').insert(payload).select('id').single();
    setSaving(false);
    if (res.error || !res.data) {
      setError(res.error?.message ?? h('Could not save', 'Save nahi hua'));
      return false;
    }
    onSaved(res.data.id);
    onClose();
    return true;
  }

  return (
    <FormModal
      opened={opened}
      onClose={onClose}
      title={task ? h('Edit task', 'Kaam badlein') : h('New task', 'Naya kaam')}
      onSubmit={save}
      canSubmit={!!title.trim()}
      submitting={saving}
      dirty={dirty}
      error={error}
      successMessage={() =>
        task
          ? h(`Task "${title.trim()}" saved`, `Kaam "${title.trim()}" save hua`)
          : h(`Task "${title.trim()}" added`, `Kaam "${title.trim()}" jud gaya`)
      }
    >
      <TextInput label={h('Task', 'Kaam')} value={title} onChange={(e) => setTitle(e.currentTarget.value)} required />
      <Textarea
        label={h('Summary', 'Chhoti jaankari')}
        value={summary}
        onChange={(e) => setSummary(e.currentTarget.value)}
        minRows={2}
        autosize
      />
      <Select
        label={h('Area', 'Hissa')}
        clearable
        placeholder={h('None', 'Koi nahi')}
        data={topics.map((t) => ({ value: t.id, label: t.label }))}
        value={topicId}
        onChange={setTopicId}
      />
      <Group grow align="flex-start">
        <Select
          label={h('Who is on it?', 'Kaun karega?')}
          clearable
          placeholder={h('Not assigned', 'Kisi ko nahi diya')}
          data={Object.entries(OWNER_LABEL).map(([value, label]) => ({ value, label: plannerTerm(h, label) }))}
          value={owner}
          onChange={setOwner}
        />
        <Select
          label={h('Priority', 'Zaroorat')}
          allowDeselect={false}
          data={[
            { value: 'high', label: h('High', 'Zaroori') },
            { value: 'normal', label: h('Normal', 'Aam') },
            { value: 'low', label: h('Low', 'Kam') },
          ]}
          value={priority}
          onChange={(v) => v && setPriority(v)}
        />
      </Group>
      <Group grow align="flex-start">
        <Select
          label={h('Status', 'Haalaat')}
          allowDeselect={false}
          data={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label: plannerTerm(h, label) }))}
          value={status}
          onChange={(v) => v && setStatus(v)}
        />
        <TextInput
          label={h('Due date', 'Aakhri tareekh')}
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.currentTarget.value)}
        />
      </Group>
    </FormModal>
  );
}
