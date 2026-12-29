import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Select, Textarea, TextInput } from '@mantine/core';
import { supabase, type TaskOption } from '../lib/supabase';
import { useDirty } from '../hooks/useDirty';
import { FormModal } from './FormModal';
import { OPTION_STATUS_LABEL, OPTION_STATUS_ORDER } from '../lib/topicMeta';

function metaStr(o: TaskOption | null, key: string) {
  const v = o?.metadata?.[key];
  return typeof v === 'string' ? v : '';
}

export function OptionEditor({
  taskId,
  option,
  opened,
  onClose,
  onSaved,
}: {
  taskId: string;
  option: TaskOption | null;
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const h = useHinglish();
  const [name, setName] = useState(option?.name ?? '');
  const [status, setStatus] = useState<string>(option?.status ?? 'considering');
  const [summary, setSummary] = useState(option?.summary ?? '');
  const [whyNote, setWhyNote] = useState(option?.why_note ?? '');
  const [person, setPerson] = useState(metaStr(option, 'contact_person'));
  const [phone, setPhone] = useState(metaStr(option, 'phone'));
  const [email, setEmail] = useState(metaStr(option, 'email'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = useDirty([name, status, summary, whyNote, person, phone, email]);

  async function save(): Promise<boolean> {
    setSaving(true);
    setError(null);
    const payload = {
      task_id: taskId,
      name,
      status,
      summary: summary || null,
      why_note: whyNote || null,
      // keep any other metadata keys; only contact fields are edited here
      metadata: { ...option?.metadata, contact_person: person || null, phone: phone || null, email: email || null },
    };
    const res = option
      ? await supabase.from('task_options').update(payload).eq('id', option.id)
      : await supabase.from('task_options').insert(payload);
    setSaving(false);
    if (res.error) {
      setError(res.error.message);
      return false;
    }
    onSaved();
    onClose();
    return true;
  }

  return (
    <FormModal
      opened={opened}
      onClose={onClose}
      title={option ? h('Edit option', 'Vikalp badlein') : h('New option', 'Naya vikalp')}
      onSubmit={save}
      canSubmit={!!name.trim()}
      submitting={saving}
      dirty={dirty}
      error={error}
      successMessage={() => h(`${name.trim()} saved`, `${name.trim()} save hua`)}
    >
      <TextInput
        label={h('Name (vendor or candidate)', 'Naam (vendor ya vyakti)')}
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
        required
      />
      <Select
        label={h('Status', 'Haalaat')}
        allowDeselect={false}
        data={OPTION_STATUS_ORDER.map((s) => ({ value: s, label: plannerTerm(h, OPTION_STATUS_LABEL[s]) }))}
        value={status}
        onChange={(v) => v && setStatus(v)}
      />
      <Textarea
        label={h('Summary', 'Chhoti jaankari')}
        value={summary}
        onChange={(e) => setSummary(e.currentTarget.value)}
        minRows={2}
        autosize
      />
      <TextInput
        label={h('Why parked or rejected (optional)', 'Kyun roka ya mana kiya (zaroori nahi)')}
        value={whyNote}
        onChange={(e) => setWhyNote(e.currentTarget.value)}
      />
      <TextInput label={h('Contact person', 'Kis se baat karein')} value={person} onChange={(e) => setPerson(e.currentTarget.value)} />
      <TextInput
        label="Phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={phone}
        onChange={(e) => setPhone(e.currentTarget.value)}
      />
      <TextInput
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.currentTarget.value)}
      />
    </FormModal>
  );
}
