import { useHinglish } from '../hooks/useLanguage';
import { Icon } from './Icon';
import { useState } from 'react';
import { Anchor, Badge, Button, Checkbox, Group, Modal, NumberInput, Paper, Select, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase, type Suggestion, type SuggestionPayload, type Topic } from '../lib/supabase';
import { topicIcon, formatInr } from '../lib/topicMeta';

const fmtDate = (d?: string | null) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date';

async function openSource(documentId: string, h: ReturnType<typeof useHinglish>) {
  const { data: doc } = await supabase.from('documents').select('storage_path').eq('id', documentId).maybeSingle();
  const { data } = doc ? await supabase.storage.from('documents').createSignedUrl(doc.storage_path, 120) : { data: null };
  if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  else
    notifications.show({
      color: 'red',
      title: h('Could not open the file', 'File nahi khuli'),
      message: h('It may have been removed.', 'Shayad hata di gayi hai.'),
    });
}

// A proposed payment or task read from an uploaded document. Accepting files it in the planner.
export function ProposalCard({
  s,
  topic,
  unlocked,
  onChanged,
}: {
  s: Suggestion;
  topic?: Topic;
  unlocked: boolean;
  onChanged: () => void;
}) {
  const h = useHinglish();
  const isPay = s.kind === 'new_payment';
  const p = s.payload as SuggestionPayload;
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [d, setD] = useState({
    title: String(p.title ?? ''),
    payee: String(p.payee ?? ''),
    amount: p.amount == null ? ('' as number | '') : Number(p.amount),
    due_date: p.due_date ?? '',
    note: String(p.note ?? ''),
    is_estimate: !!p.is_estimate,
    paridhi_amount: Number(p.paridhi_amount ?? 0),
    priority: String(p.priority ?? 'normal'),
  });
  const title = isPay ? p.payee : p.title;

  async function accept(overrides: SuggestionPayload = {}) {
    setBusy(true);
    const { error } = await supabase.rpc('accept_suggestion', { p_id: s.id, p_overrides: overrides, p_force: false });
    setBusy(false);
    if (error) return notifications.show({ color: 'red', title: h('Could not apply', 'Badlaav nahi hua'), message: error.message });
    setEditing(false);
    notifications.show({
      color: 'teal',
      title: isPay ? h('Added to the payment schedule', 'Payment list mein jud gaya') : h('Task added', 'Kaam jud gaya'),
      message: title,
    });
    onChanged();
  }

  async function reject() {
    setBusy(true);
    const { error } = await supabase.rpc('reject_suggestion', { p_id: s.id, p_note: note || null });
    setBusy(false);
    if (error)
      return notifications.show({ color: 'red', title: h('Could not reject', 'Mana nahi kar paaye'), message: error.message });
    setRejecting(false);
    onChanged();
  }

  const valid = isPay ? d.payee.trim() && d.amount !== '' && d.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.due_date) : d.title.trim();

  return (
    <Paper withBorder p="md" style={{ borderLeft: `4px solid var(--mantine-color-${isPay ? 'orange' : 'rose'}-5)` }}>
      <Stack gap="sm">
        <Group gap={6}>
          <Badge variant="light" color="grape">
            {isPay ? h('Payment from a document', 'Kagaz se payment') : h('Task from a document', 'Kagaz se kaam')}
          </Badge>
          {isPay && <Badge color="orange">{h('Money', 'Paise')}</Badge>}
          {isPay && p.is_estimate && (
            <Badge variant="outline" color="yellow">
              {h('Estimate', 'Andaaza')}
            </Badge>
          )}
        </Group>
        <Text fw={600} fz="lg" style={{ overflowWrap: 'anywhere' }}>
          {title}
        </Text>
        {isPay ? (
          <Group gap="xl">
            <div>
              <Text size="xs" fw={600} c="dimmed">
                {h('Amount', 'Rakam')}
              </Text>
              <Text size="sm">{formatInr(Number(p.amount))}</Text>
            </div>
            <div>
              <Text size="xs" fw={600} c="dimmed">
                {h('Due', 'Aakhri tareekh')}
              </Text>
              <Text size="sm">{p.due_date ? fmtDate(p.due_date) : h('No date', 'Tareekh nahi')}</Text>
            </div>
          </Group>
        ) : (
          <Group gap="xl">
            <div>
              <Text size="xs" fw={600} c="dimmed">
                {h('Due', 'Aakhri tareekh')}
              </Text>
              <Text size="sm">{p.due_date ? fmtDate(p.due_date) : h('No date', 'Tareekh nahi')}</Text>
            </div>
            <div>
              <Text size="xs" fw={600} c="dimmed">
                {h('Priority', 'Zaroorat')}
              </Text>
              <Text size="sm">{p.priority ?? 'normal'}</Text>
            </div>
          </Group>
        )}
        {isPay && p.note && (
          <Text size="sm" c="orange" style={{ overflowWrap: 'anywhere' }}>
            {p.note}
          </Text>
        )}
        {s.rationale && (
          <Text size="sm" c="dimmed" fs="italic" style={{ overflowWrap: 'anywhere' }}>
            {h('Why:', 'Kyun')} {s.rationale}
          </Text>
        )}
        {s.document_id && (
          <Anchor component="button" type="button" size="xs" c="rose" ta="left" onClick={() => openSource(s.document_id!, h)}>
            {h('Open the source file', 'Asli file kholein')} <Icon name="out" size={14} />
          </Anchor>
        )}
        {isPay && (
          <Text size="xs" c="dimmed">
            {h(
              "Paridhi's share starts at ₹0; use Edit & accept if she pays part of it.",
              'Paridhi ka hissa ₹0 se shuru hai. Agar woh kuch dengi toh “Badal kar maanein” chunein.',
            )}
          </Text>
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
          {isPay ? (
            <>
              <TextInput
                label={h('Payee', 'Kise dena hai')}
                value={d.payee}
                onChange={(e) => setD({ ...d, payee: e.currentTarget.value })}
              />
              <NumberInput
                label={h('Amount', 'Rakam')}
                prefix="₹"
                thousandSeparator=","
                min={1}
                value={d.amount}
                onChange={(v) => setD({ ...d, amount: typeof v === 'number' ? v : '' })}
              />
              <TextInput
                label={h('Due date', 'Aakhri tareekh')}
                type="date"
                value={d.due_date}
                onChange={(e) => setD({ ...d, due_date: e.currentTarget.value })}
              />
              <NumberInput
                label={h("Paridhi's share", 'Paridhi ka hissa')}
                prefix="₹"
                thousandSeparator=","
                min={0}
                value={d.paridhi_amount}
                onChange={(v) => setD({ ...d, paridhi_amount: typeof v === 'number' ? v : 0 })}
              />
              <TextInput label="Note" value={d.note} onChange={(e) => setD({ ...d, note: e.currentTarget.value })} />
              <Checkbox
                label={h('This is an estimate', 'Yeh andaaza hai')}
                checked={d.is_estimate}
                onChange={(e) => setD({ ...d, is_estimate: e.currentTarget.checked })}
              />
              <Button
                loading={busy}
                disabled={!valid || d.paridhi_amount > Number(d.amount || 0)}
                onClick={() =>
                  accept({
                    payee: d.payee,
                    amount: Number(d.amount),
                    due_date: d.due_date,
                    paridhi_amount: d.paridhi_amount,
                    note: d.note || null,
                    is_estimate: d.is_estimate,
                  })
                }
              >
                {h('Save and accept', 'Save karke maanein')}
              </Button>
            </>
          ) : (
            <>
              <TextInput label={h('Task', 'Kaam')} value={d.title} onChange={(e) => setD({ ...d, title: e.currentTarget.value })} />
              <TextInput
                label={h('Due date (optional)', 'Aakhri tareekh (zaroori nahi)')}
                type="date"
                value={d.due_date}
                onChange={(e) => setD({ ...d, due_date: e.currentTarget.value })}
              />
              <Select
                label={h('Priority', 'Zaroorat')}
                data={['high', 'normal', 'low']}
                value={d.priority}
                onChange={(v) => v && setD({ ...d, priority: v })}
                allowDeselect={false}
              />
              <Button
                loading={busy}
                disabled={!valid}
                onClick={() =>
                  accept({ title: d.title, due_date: d.due_date || null, priority: d.priority as SuggestionPayload['priority'] })
                }
              >
                {h('Save and accept', 'Save karke maanein')}
              </Button>
            </>
          )}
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
