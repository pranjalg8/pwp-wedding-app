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

function SettlementEditor({ opened, onClose, onSaved, fundsAsOf }: { opened: boolean; onClose: () => void; onSaved: () => void; fundsAsOf: string | null }) {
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
    const { error: err } = await supabase.from('paridhi_settlements').insert({ paid_on: paidOn, amount: Number(amount), method: method.trim() || null, note: note.trim() || null });
    setSaving(false);
    if (err) return setError(err.message);
    setAmount('');
    setMethod('');
    setNote('');
    onSaved();
    onClose();
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Log a repayment from Paridhi" centered>
      <Stack>
        <TextInput
          label="Paid on"
          description={fundsAsOf ? `A repayment on or before ${shortDate(fundsAsOf)} is already in your funds figure, so it only lowers what she owes.` : undefined}
          type="date"
          value={paidOn}
          onChange={(e) => setPaidOn(e.currentTarget.value)}
        />
        <NumberInput label="Amount" prefix="₹" thousandSeparator="," thousandsGroupStyle="lakh" min={0} decimalScale={2} value={amount} onChange={setAmount} />
        <TextInput label="How" placeholder="UPI, bank transfer, cash" maxLength={40} value={method} onChange={(e) => setMethod(e.currentTarget.value)} />
        <TextInput label="Note" placeholder="What it was for, if she said" maxLength={300} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={!valid}>
            Save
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
  fundsAsOf,
  isUnlocked,
  onSaved,
}: {
  summary: ParidhiShareSummary;
  settlements: Settlement[];
  fundsAsOf: string | null;
  isUnlocked: boolean;
  onSaved: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const s = summary;
  if (s.totalShare < 0.005 && settlements.length === 0) return null;

  async function remove(row: Settlement) {
    if (!(await confirmDanger({ title: 'Remove this repayment?', message: `${formatInr(row.amount)} on ${shortDate(row.paid_on)}`, confirmLabel: 'Remove' }))) return;
    const { error } = await supabase.from('paridhi_settlements').delete().eq('id', row.id);
    if (!error) onSaved();
  }

  const recent = [...settlements].sort((a, b) => b.paid_on.localeCompare(a.paid_on)).slice(0, 5);
  return (
    <Paper p="lg">
      <Stack gap="md">
        <div>
          <Text fw={600}>Paridhi's share, while you pay everything</Text>
          <Text size="sm" c="dimmed">
            You pay each vendor in full and collect her share from her. Log what she pays you back and the gap below follows it.
          </Text>
        </div>
        <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
          <Row label="Her share, total" value={formatInr(s.totalShare)} hint={`${formatInr(s.paidShare)} on payments made, ${formatInr(s.pendingShare)} still to pay`} />
          <Row label="Paid back to you" value={formatInr(s.settled)} hint={s.settledCount === 0 ? 'Nothing logged yet' : `${s.settledCount} repayment${s.settledCount === 1 ? '' : 's'}`} />
          <Row label="She owes you now" value={formatInr(s.owedForPaid)} hint="Her share of payments made, less what she paid back" />
        </SimpleGrid>
        {s.gapNow !== null && (
          <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
            <Row label="Your gap now" value={signed(s.gapNow)} red={s.gapNow < 0} hint="Counts her repayments so far" />
            <Row label="Once she pays her share still to pay" value={signed(s.gapIfPendingSettled ?? 0)} red={(s.gapIfPendingSettled ?? 0) < 0} />
            <Row label="And clears what she owes now" value={signed(s.gapIfAllSettled ?? 0)} red={(s.gapIfAllSettled ?? 0) < 0} />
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
                        Remove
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
              Log a repayment
            </Button>
          </Group>
        )}
      </Stack>
      {isUnlocked && <SettlementEditor opened={adding} onClose={() => setAdding(false)} onSaved={onSaved} fundsAsOf={fundsAsOf} />}
    </Paper>
  );
}
