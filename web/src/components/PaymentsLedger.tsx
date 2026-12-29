import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { useRealtime } from '../hooks/useRealtime';
import { ActionIcon, Alert, Group, Menu, Paper, Stack, Table, Text } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { formatInr } from '../lib/topicMeta';
import { useEditMode } from '../hooks/useEditMode';
import { PaymentEditor, type Payment } from './PaymentEditor';
import { confirmDanger } from '../lib/confirm';
import { EditButton } from './EditButton';
import { Dot } from './Dot';
import { EmptyState } from './EmptyState';

// Amounts come back from Postgres numeric as strings; add in paise so the total is exact.
const paise = (n: number | string) => Math.round(Number(n) * 100);

export function PaymentsLedger({
  topics = [],
  vendors = [],
}: {
  topics?: { id: string; label: string }[];
  vendors?: { id: string; name: string }[];
}) {
  const hx = useHinglish();

  const { isUnlocked } = useEditMode();
  const [rows, setRows] = useState<Payment[]>([]);
  const [editing, setEditing] = useState<Payment | null | 'new'>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase
      .from('payments')
      .select(
        'id, paid_on, payee, amount, method, reference, purpose, verification, verification_note, topic_id, paridhi_amount, vendor_id',
      )
      .order('paid_on', { ascending: false });
    setRows((data ?? []) as Payment[]);
  }

  useRealtime(['payments'], load, { immediate: true });

  async function remove(p: Payment) {
    const ok = await confirmDanger({
      title: hx('Delete this payment?', 'Yeh payment mitaayein?'),
      message: hx(
        `The ${formatInr(Number(p.amount))} payment to ${p.payee} will be removed from the ledger. This is recorded in the activity log.`,
        `${p.payee} ko ${formatInr(Number(p.amount))} ki payment hisaab se hategi. Yeh badlaav activity mein darj hoga.`,
      ),
      confirmLabel: hx('Delete payment', 'Payment mitaayein'),
    });
    if (!ok) return;
    setError(null);
    const { error: err } = await supabase.from('payments').delete().eq('id', p.id);
    if (err) setError(err.message);
    else load();
  }

  const total = rows.reduce((s, r) => s + paise(r.amount), 0) / 100;
  const checked = rows.filter((r) => r.verification === 'receipt_checked').reduce((s, r) => s + paise(r.amount), 0) / 100;
  const unchecked = total - checked;
  const columns = isUnlocked ? 5 : 4;

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center">
        <Text fw={600} fz="lg">
          {hx('Payments made', 'Di hui payments')}
        </Text>
        <Group gap="sm">
          <Text fw={600}>{formatInr(total)}</Text>
          <EditButton size="xs" variant="light" onClick={() => setEditing('new')}>
            {hx('Add payment', 'Payment jodein')}
          </EditButton>
        </Group>
      </Group>
      <Text size="sm" c="dimmed">
        {formatInr(checked)} {hx('checked against a receipt', 'raseed se jaancha')}
        {unchecked > 0 ? hx(`, ${formatInr(unchecked)} from chat only`, `, ${formatInr(unchecked)} sirf chat se`) : ''}.
      </Text>
      {error && (
        <Alert color="red" withCloseButton onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      <Paper withBorder p={0} style={{ overflow: 'hidden' }}>
        <div role="region" tabIndex={0} aria-label={hx('Payments', 'Payment ki list')} style={{ overflowX: 'auto' }}>
          <Table miw={640} verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{hx('Date', 'Tareekh')}</Table.Th>
                <Table.Th>{hx('Paid to', 'Kise diya')}</Table.Th>
                <Table.Th>{hx('Proof', 'Saboot')}</Table.Th>
                <Table.Th ta="right">{hx('Amount', 'Rakam')}</Table.Th>
                {isUnlocked && <Table.Th />}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>
                    {new Date(r.paid_on + 'T00:00:00').toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Table.Td>
                  <Table.Td>
                    <Text fw={500}>{r.payee}</Text>
                    {r.topic_id && topics.find((t) => t.id === r.topic_id) && (
                      <Text size="xs" c="rose">
                        {topics.find((t) => t.id === r.topic_id)?.label}
                      </Text>
                    )}
                    {r.purpose && (
                      <Text size="xs" c="dimmed">
                        {r.purpose}
                      </Text>
                    )}
                    {r.reference && (
                      <Text size="xs" c="dimmed">
                        {r.reference}
                        {r.method ? `, ${r.method}` : ''}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      <Dot color={r.verification === 'receipt_checked' ? 'teal' : 'orange'} />{' '}
                      {r.verification === 'receipt_checked'
                        ? hx('Receipt checked', 'Raseed jaanchi')
                        : hx('Not verified', 'Jaanch baaki')}
                    </Text>
                    {r.verification_note && (
                      <Text size="xs" c="dimmed" mt={4}>
                        {r.verification_note}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td ta="right" fw={600}>
                    {formatInr(Number(r.amount))}
                  </Table.Td>
                  {isUnlocked && (
                    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                      <Menu position="bottom-end" shadow="md" withinPortal>
                        <Menu.Target>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            size="lg"
                            aria-label={hx(`More actions for the payment to ${r.payee}`, `${r.payee} ki payment ke aur vikalp`)}
                          >
                            <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>
                              ⋯
                            </span>
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item onClick={() => setEditing(r)}>{hx('Edit payment', 'Payment badlein')}</Menu.Item>
                          <Menu.Item color="red" onClick={() => void remove(r)}>
                            {hx('Delete payment', 'Payment mitaayein')}
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  )}
                </Table.Tr>
              ))}
              {rows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={columns}>
                    <EmptyState
                      compact
                      icon="receipt"
                      title={hx('No payments recorded yet', 'Abhi koi payment nahi')}
                      hint={hx('Add a payment once money has gone out.', 'Paise dene ke baad payment jodein.')}
                    />
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {isUnlocked && editing && (
        <PaymentEditor
          key={editing === 'new' ? 'new' : editing.id}
          payment={editing === 'new' ? null : editing}
          topics={topics}
          vendors={vendors}
          opened
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </Stack>
  );
}
