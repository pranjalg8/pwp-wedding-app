import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Badge, Group, NumberInput, Select, Text, Textarea, TextInput } from '@mantine/core';
import { supabase, type PlanningItem } from '../lib/supabase';
import { notifications } from '@mantine/notifications';
import { useProfile } from '../hooks/useProfile';
import { useDirty } from '../hooks/useDirty';
import { FormModal } from './FormModal';
import { OPTIONS } from '../data/travelOptions';

const TYPE_OPTIONS = ['decision', 'todo', 'vendor', 'budget_line', 'note'];
const STATUS_OPTIONS = ['open', 'in_progress', 'decided', 'done'];

export function ItemEditor({
  topicId,
  item,
  opened,
  onClose,
  onSaved,
}: {
  topicId: string;
  item?: PlanningItem | null;
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const h = useHinglish();
  const { profile } = useProfile();
  const [title, setTitle] = useState(item?.title ?? '');
  const [detail, setDetail] = useState(item?.detail ?? '');
  const [type, setType] = useState<string>(item?.type ?? 'note');
  const [status, setStatus] = useState<string>(item?.status ?? 'open');
  const [amount, setAmount] = useState<number | ''>(item?.amount ?? '');
  const [amountKind, setAmountKind] = useState<string>(item?.amount_kind ?? 'quote');
  const [amountNote, setAmountNote] = useState(item?.amount_note ?? '');
  const [contactPerson, setContactPerson] = useState(
    typeof item?.metadata?.contact_person === 'string' ? item.metadata.contact_person : '',
  );
  const [phone, setPhone] = useState(typeof item?.metadata?.phone === 'string' ? item.metadata.phone : '');
  const [email, setEmail] = useState(typeof item?.metadata?.email === 'string' ? item.metadata.email : '');
  const [owner, setOwner] = useState<string | null>(item?.owner ?? null);
  const [dueDate, setDueDate] = useState(item?.due_date ?? '');
  const [saving, setSaving] = useState(false);
  // Named planner items are the shared source of truth for the whole app (see lib/planFacts.ts).
  const slug = item?.slug ?? null;
  const isDateFact = !!slug?.startsWith('dates.');
  const isRouteFact = slug === 'honeymoon.route';
  const metaString = (k: string) => (typeof item?.metadata?.[k] === 'string' ? (item.metadata[k] as string) : '');
  const [startDate, setStartDate] = useState(metaString('start'));
  const [endDate, setEndDate] = useState(metaString('end'));
  const [routeValue, setRouteValue] = useState(metaString('value'));
  const datesInvalid =
    isDateFact &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || (endDate !== '' && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate)));

  const dirty = useDirty([
    title,
    detail,
    type,
    status,
    amount,
    amountKind,
    amountNote,
    contactPerson,
    phone,
    email,
    owner,
    dueDate,
    startDate,
    endDate,
    routeValue,
  ]);

  async function handleSave(): Promise<boolean> {
    setSaving(true);
    const payload = {
      topic_id: topicId,
      title,
      detail: detail || null,
      type,
      status,
      owner,
      due_date: dueDate || null,
      amount: amount === '' ? null : amount,
      amount_kind: amount === '' ? null : amountKind,
      amount_note: amount === '' ? null : amountNote || null,
      metadata:
        type === 'vendor'
          ? { ...item?.metadata, contact_person: contactPerson || null, phone: phone || null, email: email || null }
          : isDateFact
            ? { ...item?.metadata, start: startDate, end: endDate || startDate }
            : isRouteFact
              ? { ...item?.metadata, value: routeValue }
              : { ...item?.metadata },
      created_by: profile?.id ?? null,
    };

    // The database audit trigger records who/what/device for this write.
    const { error } = item
      ? await supabase.from('planning_items').update(payload).eq('id', item.id)
      : await supabase.from('planning_items').insert(payload);

    setSaving(false);
    if (error) {
      notifications.show({ color: 'red', title: h('Could not save', 'Save nahi hua'), message: error.message });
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
      title={item ? h('Edit item', 'Entry badlein') : h('New item', 'Nayi entry')}
      onSubmit={handleSave}
      canSubmit={!!title && !datesInvalid && !(isRouteFact && !routeValue)}
      submitting={saving}
      dirty={dirty}
      successMessage={() => h(`${title.trim()} saved`, `${title.trim()} save hua`)}
    >
      {slug && (
        <Group gap="xs">
          <Badge variant="light" color="rose">
            {h('Shared setting', 'Sabki setting')}
          </Badge>
          <Text size="xs" c="dimmed">
            {h(
              'Every page, and the WhatsApp extraction, reads this one value.',
              'Saare pages aur WhatsApp se aayi jaankari yahi maan istemaal karte hain.',
            )}
          </Text>
        </Group>
      )}
      <TextInput label={h('Title', 'Naam')} value={title} onChange={(e) => setTitle(e.currentTarget.value)} required />
      <Textarea label={h('Detail', 'Jaankari')} value={detail ?? ''} onChange={(e) => setDetail(e.currentTarget.value)} minRows={3} />
      <Group grow>
        <Select
          label={h('Type', 'Kis tarah ka')}
          data={TYPE_OPTIONS.map((value) => ({ value, label: plannerTerm(h, value) }))}
          value={type}
          onChange={(v) => v && setType(v)}
        />
        <Select
          label={h('Status', 'Haalaat')}
          data={STATUS_OPTIONS.map((value) => ({ value, label: plannerTerm(h, value) }))}
          value={status}
          onChange={(v) => v && setStatus(v)}
        />
      </Group>
      <Group grow align="flex-start">
        <Select
          label={h('Who is on it?', 'Kaun karega?')}
          placeholder={h('Not assigned', 'Kisi ko nahi diya')}
          clearable
          data={[
            { value: 'both', label: h('Both of us', 'Hum dono') },
            { value: 'pranjal', label: 'Pranjal' },
            { value: 'paridhi', label: 'Paridhi' },
          ]}
          value={owner}
          onChange={setOwner}
        />
        <TextInput
          label={h('Due date', 'Aakhri tareekh')}
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.currentTarget.value)}
        />
      </Group>
      <NumberInput
        label={h('Amount (optional)', 'Rakam (zaroori nahi)')}
        value={amount}
        onChange={(v) => setAmount(typeof v === 'number' ? v : '')}
        thousandSeparator=","
        thousandsGroupStyle="lakh"
        inputMode="decimal"
        prefix="₹"
      />
      {amount !== '' && (
        <>
          <Select
            label={h('What kind of amount is this?', 'Yeh rakam kis tarah ki hai?')}
            data={[
              { value: 'quote', label: h('Quote (an option being compared)', 'Daam (tulna ke liye)') },
              { value: 'planned', label: h('Planned budget', 'Tay budget') },
              { value: 'paid', label: h('Paid already', 'De chuke hain') },
            ]}
            value={amountKind}
            onChange={(v) => v && setAmountKind(v)}
            allowDeselect={false}
          />
          <TextInput
            label={h('Where does this number come from?', 'Yeh rakam kahaan se mili?')}
            placeholder={h('e.g. Tanishq quote at size 24, incl. making', 'Jaise, Tanishq size 24 ka daam making samet')}
            value={amountNote}
            onChange={(e) => setAmountNote(e.currentTarget.value)}
          />
        </>
      )}
      {isDateFact && (
        <Group grow align="flex-start">
          <TextInput
            label={h('Starts', 'Shuru')}
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.currentTarget.value)}
            required
          />
          <TextInput
            label={h('Ends (same day if blank)', 'Khatam (khaali ho toh usi din)')}
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.currentTarget.value)}
          />
        </Group>
      )}
      {isRouteFact && (
        <Select
          label={h('Chosen honeymoon route', 'Tay honeymoon route')}
          data={OPTIONS.map((o) => ({ value: o.id, label: o.name }))}
          value={routeValue}
          onChange={(v) => v && setRouteValue(v)}
          allowDeselect={false}
        />
      )}
      {type === 'vendor' && (
        <>
          <TextInput
            label={h('Contact person', 'Kis se baat karein')}
            value={contactPerson}
            onChange={(e) => setContactPerson(e.currentTarget.value)}
          />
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
        </>
      )}
      <Text size="xs" c="dimmed">
        {h(
          'Saving this will be recorded in the audit log as a manual change by',
          'Yeh badlaav record mein darj hoga. Badlaav karne waale',
        )}{' '}
        {profile?.display_name ?? 'you'}.
      </Text>
    </FormModal>
  );
}
