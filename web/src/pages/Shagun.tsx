import { useRef, useState } from 'react';
import { Button, Group, NativeSelect, Paper, Stack, Text, TextInput, Title } from '@mantine/core';
import { FormModal } from '../components/FormModal';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { useLanguage } from '../hooks/useLanguage';
import { useEditMode } from '../hooks/useEditMode';
import { useRealtime } from '../hooks/useRealtime';
import { supabase } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import { confirmDanger } from '../lib/confirm';
import { giftTotals, validGift, type Entry, type Gift } from '../lib/shagun';

const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const empty: Gift = { person: '', direction: 'received', amount: null, occasion: null, gift: null };

export default function Shagun() {
  const { t } = useLanguage();
  const { isUnlocked, requestUnlock } = useEditMode();
  return (
    <Stack>
      <Title>{t('Shagun', 'Shagun', 'शगुन')}</Title>
      <Text>
        {t(
          'Only the couple can see this register. It does not change the budget.',
          'Yeh list sirf aap dono dekh sakte hain. Budget nahi badlega.',
          'यह सूची सिर्फ़ आप दोनों देख सकते हैं। बजट नहीं बदलेगा।',
        )}
      </Text>
      {isUnlocked ? (
        <Register />
      ) : (
        <Button onClick={() => requestUnlock()}>{t('Unlock register', 'PIN se list kholein', 'पिन से सूची खोलें')}</Button>
      )}
    </Stack>
  );
}
function Register() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Entry[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Gift | Entry | null>(null);
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  async function load(active = () => true) {
    const id = ++sequence.current;
    const result = await fetchAll((from, to) =>
      supabase.from('shagun_entries').select('*').order('updated_at', { ascending: false }).order('id').range(from, to),
    );
    if (active() && id === sequence.current) {
      setFailed(!!result.error);
      if (result.data) setRows(result.data as Entry[]);
    }
  }
  useRealtime(['shagun_entries'], load, { immediate: true });
  const title = t('Shagun', 'Shagun', 'शगुन');
  const labels = { received: t('Received', 'Mila', 'मिला'), given: t('Given', 'Diya', 'दिया') };
  const add = t('Add gift', 'Shagun jodein', 'शगुन जोड़ें');
  const edit = t('Edit gift', 'Shagun badlein', 'शगुन बदलें');
  const remove = t('Delete gift', 'Shagun hataayein', 'शगुन हटाएँ');
  const existing = draft && 'id' in draft ? draft : null;
  function open(item: Gift) {
    setError('');
    setAmountText(String(item.amount ?? ''));
    setDraft(item);
  }
  async function save(deleting = false) {
    if (!draft || busy) return false;
    if (
      deleting &&
      (!existing ||
        !(await confirmDanger({
          title: remove + '?',
          message: existing.person,
          confirmLabel: remove,
          cancelLabel: t('Cancel', 'Rehne dein', 'रद्द करें'),
        })))
    )
      return false;
    setBusy(true);
    const data = {
      person: draft.person.trim(),
      direction: draft.direction,
      amount: draft.amount,
      occasion: draft.occasion?.trim() || null,
      gift: draft.gift?.trim() || null,
    };
    const table = supabase.from('shagun_entries');
    const op = existing
      ? (deleting ? table.delete() : table.update(data)).eq('id', existing.id).eq('updated_at', existing.updated_at)
      : table.insert(data);
    const result = await op.select('id').single();
    setBusy(false);
    if (result.error || !result.data) {
      setError(
        t(
          'Change not confirmed. Check the latest list before retrying.',
          'Badlaav confirm nahi hua. Phir koshish se pehle list check karein.',
          'बदलाव की पुष्टि नहीं हुई। दोबारा कोशिश से पहले सूची देखें।',
        ),
      );
      return false;
    }
    setDraft(null);
    setQuery('');
    void load();
    return true;
  }
  if (failed && !draft)
    return (
      <LoadError message={t('Could not load gifts', 'Shagun ki list nahi mili', 'शगुन की सूची नहीं मिली')} onRetry={() => void load()} />
    );
  if (!rows) return <PageSkeleton />;
  const visible = rows.filter((r) =>
    [r.person, r.occasion, r.gift].some((s) => s?.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const totals = giftTotals(visible);
  return (
    <>
      <Button onClick={() => open(empty)}>{add}</Button>
      <TextInput
        type="search"
        label={t('Search name, occasion or gift', 'Naam, function ya gift dhoondhein', 'नाम, कार्यक्रम या तोहफ़ा खोजें')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <Paper p="md" withBorder aria-live="polite">
        <Text>
          {t('Matching records', 'List mein', 'सूची में')} · {visible.length}
        </Text>
        <Group justify="space-between">
          {(['received', 'given'] as const).map((k) => (
            <Text fw={700} key={k}>
              {labels[k]} · {rupees(totals[k])}
            </Text>
          ))}
        </Group>
      </Paper>
      {!visible.length && (
        <Text>
          {query
            ? t('No matches', 'Kuch nahi mila', 'कुछ नहीं मिला')
            : t('No gifts recorded yet', 'Abhi koi shagun nahi likha hai', 'अभी कोई शगुन दर्ज नहीं है')}
        </Text>
      )}
      {visible.map((r) => (
        <Paper key={r.id} withBorder p="md">
          <Stack gap="xs">
            <Title order={2} size="h3">
              {r.person}
            </Title>
            <Text>{[labels[r.direction], r.amount !== null && rupees(r.amount), r.gift, r.occasion].filter(Boolean).join(' · ')}</Text>
            <Button variant="default" aria-label={edit + ' · ' + r.person} onClick={() => open(r)}>
              {edit}
            </Button>
          </Stack>
        </Paper>
      ))}
      {draft && (
        <FormModal
          opened
          dirty
          onClose={() => {
            if (!busy) setDraft(null);
          }}
          title={existing ? edit : add}
          submitting={busy}
          onSubmit={() => save()}
          canSubmit={validGift(draft)}
          error={error}
          successMessage={t('Gift saved', 'Shagun save ho gaya', 'शगुन सहेजा गया')}
        >
          <NativeSelect
            label={title}
            data={(['received', 'given'] as const).map((value) => ({ value, label: labels[value] }))}
            value={draft.direction}
            onChange={(e) => setDraft({ ...draft, direction: e.target.value as Gift['direction'] })}
          />
          <TextInput
            required
            maxLength={100}
            label={
              draft.direction === 'received'
                ? t('From whom?', 'Kisne diya?', 'किसने दिया?')
                : t('To whom?', 'Kisko diya?', 'किसको दिया?')
            }
            value={draft.person}
            onChange={(e) => setDraft({ ...draft, person: e.target.value })}
          />
          <Text>{t('Enter money, a gift, or both.', 'Rakam, gift ya dono likhein.', 'रकम, तोहफ़ा या दोनों लिखें।')}</Text>
          <TextInput
            label={t('Whole rupees', 'Rakam (₹)', 'रकम (₹)')}
            inputMode="numeric"
            value={amountText}
            onChange={(e) => {
              const v = e.target.value.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
              setAmountText(v);
              setDraft({ ...draft, amount: v === '' ? null : /^\d+$/.test(v) ? Number(v) : NaN });
            }}
            error={
              draft.amount !== null && (!Number.isInteger(draft.amount) || draft.amount < 1 || draft.amount > 2147483647)
                ? t('Enter a valid amount in whole rupees', 'Poore rupaye mein sahi rakam likhein', 'पूरे रुपये में सही रकम लिखें')
                : undefined
            }
          />
          <TextInput
            label={t('Gift', 'Gift', 'तोहफ़ा')}
            maxLength={200}
            value={draft.gift ?? ''}
            onChange={(e) => setDraft({ ...draft, gift: e.target.value })}
          />
          <TextInput
            label={t('Occasion', 'Kaunsa function?', 'कौन सा कार्यक्रम?')}
            maxLength={100}
            value={draft.occasion ?? ''}
            onChange={(e) => setDraft({ ...draft, occasion: e.target.value })}
          />
          {existing && (
            <Button variant="outline" color="red" disabled={busy} onClick={() => void save(true)}>
              {remove}
            </Button>
          )}
        </FormModal>
      )}
    </>
  );
}
