import { useState } from 'react';
import { Button, Group, NumberInput, Stack, Text, TextInput } from '@mantine/core';

import { addMonthsIso, planSum, type PlanDraft } from '../lib/paridhiPlan';

// Paridhi's dated instalments of her share, with a quick way to spread it evenly over some months.
export function ParidhiPlanFields({
  plan,
  setPlan,
  share,
  newDate,
  help,
  leftover,
}: {
  plan: PlanDraft;
  setPlan: (f: (p: PlanDraft) => PlanDraft) => void;
  share: number;
  newDate: string; // the date a newly added instalment starts on
  help: string;
  leftover: (amount: number) => string; // what happens to the part of her share that is not listed
}) {
  const [spreadMonths, setSpreadMonths] = useState<number | string>(3);
  const [spreadStart, setSpreadStart] = useState('');
  const total = planSum(plan);
  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Paridhi's instalments
      </Text>
      <Text size="xs" c="dimmed">
        {help}
      </Text>
      {plan.map((i, idx) => (
        <Group key={idx} gap="xs" wrap="nowrap" align="flex-end">
          <TextInput
            type="date"
            aria-label={`Instalment ${idx + 1} date`}
            value={i.on}
            onChange={(e) => {
              const v = e.currentTarget.value;
              setPlan((p) => p.map((x, j) => (j === idx ? { ...x, on: v } : x)));
            }}
            style={{ flex: 1 }}
          />
          <NumberInput
            aria-label={`Instalment ${idx + 1} amount`}
            prefix="₹"
            thousandSeparator=","
            thousandsGroupStyle="lakh"
            decimalScale={2}
            min={0}
            value={i.amount}
            onChange={(v) => setPlan((p) => p.map((x, j) => (j === idx ? { ...x, amount: v } : x)))}
            style={{ flex: 1 }}
          />
          <Button size="compact-sm" variant="subtle" color="red" onClick={() => setPlan((p) => p.filter((_, j) => j !== idx))}>
            Remove
          </Button>
        </Group>
      ))}
      <Group gap="xs" align="flex-end">
        <Button size="compact-sm" variant="light" onClick={() => setPlan((p) => [...p, { on: newDate, amount: '' }])}>
          Add an instalment
        </Button>
      </Group>
      <Group gap="xs" align="flex-end" wrap="wrap">
        <NumberInput label="Or spread over" suffix=" months" min={1} max={24} value={spreadMonths} onChange={setSpreadMonths} w={140} />
        <TextInput label="Starting" type="date" value={spreadStart} onChange={(e) => setSpreadStart(e.currentTarget.value)} w={160} />
        <Button
          size="compact-md"
          variant="light"
          disabled={!/^\d{4}-\d{2}-\d{2}$/.test(spreadStart) || !(Number(spreadMonths) >= 1)}
          onClick={() => {
            const k = Math.floor(Number(spreadMonths));
            const each = Math.floor((share / k) * 100) / 100;
            setPlan(() => Array.from({ length: k }, (_, j) => ({ on: addMonthsIso(spreadStart, j), amount: j === k - 1 ? Math.round((share - each * (k - 1)) * 100) / 100 : each })));
          }}
        >
          Spread evenly
        </Button>
      </Group>
      {total > share + 0.005 ? (
        <Text size="xs" c="red">
          The instalments add up to more than her share.
        </Text>
      ) : share - total > 0.005 ? (
        <Text size="xs" c="dimmed">
          {leftover(Math.round((share - total) * 100) / 100)}
        </Text>
      ) : null}
    </Stack>
  );
}
