import { useHinglish } from '../hooks/useLanguage';
import { useMemo } from 'react';
import { Badge, Paper, Stack, Table, Text, Title } from '@mantine/core';
import { useBudgetPlan } from '../hooks/useBudgetPlan';
import { vendorTotals } from '../lib/budgetPlan';
import { formatInr } from '../lib/topicMeta';

// Who the money goes to: each vendor's payment lines from the Budget page, paid and still to pay. Lines are linked
// to a vendor in the Budget page's payment form.
export function VendorTotals() {
  const hx = useHinglish();
  const KIND: Record<string, string> = {
    venue: hx('Venue', 'Jagah'),
    hotel: hx('Hotel', 'Hotel'),
    caterer: hx('Caterer', 'Khaana'),
    jeweller: hx('Jeweller', 'Sunaar'),
    photographer: hx('Photographer', 'Photographer'),
    decor: hx('Decor', 'Sajaavat'),
    travel: hx('Travel', 'Safar'),
    other: hx('Other', 'Anya'),
  };

  const { schedule, outside, vendors, paid, loaded } = useBudgetPlan();
  const rows = useMemo(() => vendorTotals(vendors, [...schedule, ...outside], paid), [vendors, schedule, outside, paid]);
  if (!loaded || vendors.length === 0) return null;
  return (
    <Stack gap="sm">
      <Title order={2} size="h4">
        {hx('Who we pay', 'Kise dena hai')}
      </Title>
      <Paper withBorder radius="md" p={0} style={{ overflow: 'hidden' }}>
        <div role="region" tabIndex={0} aria-label={hx('Vendor totals', 'Vendor ka hisaab')} style={{overflow:'auto'}}>
          <Table miw={420} verticalSpacing={6} striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{hx('Vendor', 'Vendor')}</Table.Th>
                <Table.Th ta="right">{hx('Paid', 'De diya')}</Table.Th>
                <Table.Th ta="right">{hx('Still to pay', 'Dena baaki')}</Table.Th>
                <Table.Th ta="right">{hx('Lines', 'Entry')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.vendor.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {r.vendor.name}{' '}
                      <Badge size="xs" variant="light" color="gray" tt="none">
                        {KIND[r.vendor.kind] ?? r.vendor.kind}
                      </Badge>
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">{formatInr(r.paid)}</Table.Td>
                  <Table.Td ta="right">{formatInr(r.pending)}</Table.Td>
                  <Table.Td ta="right">{r.lines}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>
      <Text size="xs" c="dimmed">
        {hx(
          "Paid comes from the payments recorded on the Budget page. Pick a vendor in a payment's form to add it here.",
          'Di hui rakam Budget ke record se hai. Yahaan jodne ke liye payment mein vendor chunein.',
        )}
      </Text>
    </Stack>
  );
}
