import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Button, Group, Modal, NumberInput, Paper, SimpleGrid, Stack, Table, Text, TextInput } from '@mantine/core';
import { shortDate, type ParidhiShareSummary, type Settlement } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';

const signed = (v: number) => (v < 0 ? `−${formatInr(-v)}` : formatInr(v));
const todayIso = () => new Date().toLocaleDateString('en-CA');

function Row({ label, value, hint, red }: { label: string; value: string; hint?: string; red?: boolean }) {
  return (
    <div>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={20} fw={600} lh={1.3} c={red ? 'red' : undefined}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </div>
  );
}

function SettlementEditor({ opened, onClose, onSaved }: { opened: boolean; onClose: () => void; onSaved: () => void }) {
  const hx = useHinglish();

  const [paidOn, setPaidOn] = useState(todayIso());
  const [amount, setAmount] = useState<number | string>('');
  const [method, setMethod] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(paidOn) && Number(amount) > 0;

  async function save() {
    setSaving(true);
    setError(null);
    const { error: err } = await supabase
      .from('paridhi_settlements')
      .insert({ paid_on: paidOn, amount: Number(amount), method: method.trim() || null, note: note.trim() || null });
    setSaving(false);
    if (err) return setError(err.message);
    setAmount('');
    setMethod('');
    setNote('');
    onSaved();
    onClose();
  }

  return (
    <Modal opened={opened} onClose={onClose} title={hx('Log a repayment from Paridhi', 'Paridhi se waapsi darj karein')} centered>
      <Stack>
        <TextInput
          label={hx('Paid on', 'Kab diya')}
          description={hx(
            'A repayment lowers what she owes. It is not added to your funds.',
            'Waapsi se uski denadaari ghategi. Aapke funds mein nahi judegi.',
          )}
          type="date"
          value={paidOn}
          onChange={(e) => setPaidOn(e.currentTarget.value)}
        />
        <NumberInput
          label={hx('Amount', 'Rakam')}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          decimalScale={2}
          value={amount}
          onChange={setAmount}
        />
        <TextInput
          label={hx('How', 'Kaise')}
          placeholder={hx('UPI, bank transfer, cash', 'UPI, bank transfer, nakad')}
          maxLength={40}
          value={method}
          onChange={(e) => setMethod(e.currentTarget.value)}
        />
        <TextInput
          label={hx('Note', 'Tippani')}
          placeholder={hx('What it was for, if she said', 'Kis liye, agar bataya ho')}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
        />
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {hx('Cancel', 'Rehne dein')}
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={!valid}>
            {hx('Save', 'Save karein')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// Pranjal pays every vendor and collects Paridhi's share from her. This card says what her share is, what she has paid
// him back, and how far his own gap closes once she pays the rest.
export function ParidhiShare({
  summary,
  settlements,
  isUnlocked,
  onSaved,
}: {
  summary: ParidhiShareSummary;
  settlements: Settlement[];
  isUnlocked: boolean;
  onSaved: () => void;
}) {
  const hx = useHinglish();

  const [adding, setAdding] = useState(false);
  const s = summary;
  if (s.totalShare < 0.005 && settlements.length === 0) return null;

  async function remove(row: Settlement) {
    if (
      !(await confirmDanger({
        title: hx('Remove this repayment?', 'Yeh waapsi hataayein?'),
        message: hx(`${formatInr(row.amount)} on ${shortDate(row.paid_on)}`, `${shortDate(row.paid_on)} ko ${formatInr(row.amount)}`),
        confirmLabel: hx('Remove', 'Hataayein'),
      }))
    )
      return;
    const { error } = await supabase.from('paridhi_settlements').delete().eq('id', row.id);
    if (!error) onSaved();
  }

  const recent = [...settlements].sort((a, b) => b.paid_on.localeCompare(a.paid_on)).slice(0, 5);
  return (
    <Paper p="lg">
      <Stack gap="md">
        <div>
          <Text fw={600}>{hx("Paridhi's share, while you pay everything", 'Paridhi ka hissa jab aap sab de rahe hain')}</Text>
          <Text size="sm" c="dimmed">
            {hx(
              'You pay each vendor in full and collect her share from her. Log what she pays you back and the gap below follows it.',
              'Aap vendor ko poori rakam dekar Paridhi se uska hissa lete hain. Waapsi darj karne par neeche ka hisaab badlega.',
            )}
          </Text>
        </div>
        <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
          <Row
            label={hx('Her share, total', 'Paridhi ka kul hissa')}
            value={formatInr(s.totalShare)}
            hint={hx(
              `${formatInr(s.paidShare)} on payments made, ${formatInr(s.pendingShare)} still to pay`,
              `${formatInr(s.paidShare)} diya, ${formatInr(s.pendingShare)} baaki`,
            )}
          />
          <Row
            label={hx('Paid back to you', 'Aapko waapas mila')}
            value={formatInr(s.settled)}
            hint={
              s.settledCount === 0
                ? hx('Nothing logged yet', 'Abhi kuch darj nahi')
                : hx(`${s.settledCount} repayment${s.settledCount === 1 ? '' : 's'}`, `${s.settledCount} baar waapsi`)
            }
          />
          <Row
            label={hx('She owes you now', 'Paridhi se abhi lena hai')}
            value={formatInr(s.owedForPaid)}
            hint={hx('Her share of payments made, less what she paid back', 'Uska diya gaya hissa, waapsi ghataakar')}
          />
        </SimpleGrid>
        {s.gapNow !== null && (
          <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
            <Row
              label={hx('Your gap now', 'Abhi kitni kami hai')}
              value={signed(s.gapNow)}
              red={s.gapNow < 0}
              hint={hx('Counts her repayments so far', 'Ab tak ki waapsi shaamil')}
            />
            <Row
              label={hx('Once she pays her share still to pay', 'Uske baaki hisse ke baad')}
              value={signed(s.gapIfPendingSettled ?? 0)}
              red={(s.gapIfPendingSettled ?? 0) < 0}
            />
            <Row
              label={hx('And clears what she owes now', 'Aur abhi ki denadaari chukaane par')}
              value={signed(s.gapIfAllSettled ?? 0)}
              red={(s.gapIfAllSettled ?? 0) < 0}
            />
          </SimpleGrid>
        )}
        {recent.length > 0 && (
          <Table verticalSpacing={4}>
            <Table.Tbody>
              {recent.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td>{shortDate(r.paid_on)}</Table.Td>
                  <Table.Td>{formatInr(r.amount)}</Table.Td>
                  <Table.Td c="dimmed">{[r.method, r.note].filter(Boolean).join(' · ')}</Table.Td>
                  {isUnlocked && (
                    <Table.Td ta="right">
                      <Button variant="subtle" color="red" size="compact-xs" onClick={() => void remove(r)}>
                        {hx('Remove', 'Hataayein')}
                      </Button>
                    </Table.Td>
                  )}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
        {isUnlocked && (
          <Group justify="flex-end">
            <Button variant="light" size="compact-md" onClick={() => setAdding(true)}>
              {hx('Log a repayment', 'Waapsi darj karein')}
            </Button>
          </Group>
        )}
      </Stack>
      {isUnlocked && <SettlementEditor opened={adding} onClose={() => setAdding(false)} onSaved={onSaved} />}
    </Paper>
  );
}
