import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Card,
  Group,
  List,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Timeline,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { KIND_ICON, OPTIONS, type TravelEvent } from '../data/travelOptions';
import { altTotal, getAltOptionId, setAltOptionId, type AltPlan } from '../data/alternativePlan';
import { useDestination } from '../hooks/useDestination';
import { useRoute } from '../hooks/useRoute';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { formatRange } from '../lib/planFacts';

export type TravelViewOption = {
  id: string;
  name: string;
  tag?: string;
  total: string;
  stats: { label: string; value: string }[];
  summary: string;
  pros: string[];
  cons: string[];
  checklist: string[];
  events: TravelEvent[];
  extra?: { label: string; value: string }[];
};

function groupByDay(events: TravelEvent[]) {
  const days: { day: string; items: TravelEvent[] }[] = [];
  for (const e of events) {
    const last = days[days.length - 1];
    if (last && last.day === e.day) last.items.push(e);
    else days.push({ day: e.day, items: [e] });
  }
  return days;
}

function TravelView({
  title,
  intro,
  timeNote,
  options,
  selectedId,
  onSelect,
}: {
  title: string;
  intro: string;
  timeNote: string;
  options: TravelViewOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const hx = useHinglish();

  const option = options.find((o) => o.id === selectedId) ?? options[0];
  const days = useMemo(() => groupByDay(option.events), [option]);

  return (
    <Stack gap="lg" maw={900} mx="auto" pb="xl">
      <PageHeader title={title} subtitle={intro} />

      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
        {options.map((o) => {
          const active = o.id === option.id;
          return (
            <UnstyledButton key={o.id} onClick={() => onSelect(o.id)} aria-pressed={active}>
              <Card
                withBorder
                p="md"
                h="100%"
                style={{
                  borderColor: active ? 'var(--mantine-color-rose-6)' : undefined,
                  borderWidth: active ? 2 : 1,
                  background: active ? 'var(--mantine-color-rose-light)' : undefined,
                }}
              >
                {o.tag && (
                  <Badge
                    size="sm"
                    color={o.tag === 'Cheapest' ? 'teal' : o.tag === 'Stretch' ? 'orange' : 'blue'}
                    variant="light"
                    mb={6}
                  >
                    {sharedCopy(hx, o.tag)}
                  </Badge>
                )}
                <Text fw={600} size="sm" lh={1.25}>
                  {o.name}
                </Text>
                <Text fz={22} fw={600} mt={6} c={active ? 'var(--mantine-color-text)' : undefined}>
                  {o.total}
                </Text>
              </Card>
            </UnstyledButton>
          );
        })}
      </SimpleGrid>

      <Card withBorder p="lg">
        <Title order={3}>{option.name}</Title>
        <Text mt={6}>{option.summary}</Text>
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mt="md">
          {option.stats.map((s) => (
            <div key={sharedCopy(hx, s.label)}>
              <Text size="xs" c="dimmed" fw={600}>
                {sharedCopy(hx, s.label)}
              </Text>
              <Text fw={600}>{s.value}</Text>
            </div>
          ))}
        </SimpleGrid>
      </Card>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Card withBorder p="md">
          <Text fw={600} mb={6}>
            {hx('What works', 'Kya achha hai')}
          </Text>
          <List
            size="sm"
            spacing={4}
            icon={
              <ThemeIcon color="teal" size={18} radius="xl">
                ✓
              </ThemeIcon>
            }
          >
            {option.pros.map((p) => (
              <List.Item key={p}>{p}</List.Item>
            ))}
          </List>
        </Card>
        <Card withBorder p="md">
          <Text fw={600} mb={6}>
            {hx('Watch out for', 'Dhyaan rakhein')}
          </Text>
          <List
            size="sm"
            spacing={4}
            icon={
              <ThemeIcon color="orange" size={18} radius="xl">
                !
              </ThemeIcon>
            }
          >
            {option.cons.map((c) => (
              <List.Item key={c}>{c}</List.Item>
            ))}
          </List>
        </Card>
      </SimpleGrid>

      {option.extra && option.extra.length > 0 && (
        <Card withBorder p="md">
          <Text fw={600} mb={6}>
            {hx('Fares and transfers', 'Kiraaya aur aana jaana')}
          </Text>
          <Stack gap={6}>
            {option.extra.map((t) => (
              <Group key={t.label} gap="xs" wrap="nowrap" align="flex-start">
                <Text size="sm" fw={600} style={{ minWidth: 130 }}>
                  {t.label}
                </Text>
                <Text size="sm" c="dimmed">
                  {t.value}
                </Text>
              </Group>
            ))}
          </Stack>
        </Card>
      )}

      <Title order={3} mt="sm">
        {hx('Timeline', 'Samay ke hisaab se')}
      </Title>
      <Text size="sm" c="dimmed" mt={-8}>
        {timeNote}
      </Text>

      {days.length === 0 && (
        <Text size="sm" c="dimmed">
          {hx('No timeline for this option yet.', 'Is option ka samay abhi tay nahi hai.')}
        </Text>
      )}

      <Stack gap="xl">
        {days.map((d) => (
          <div key={d.day}>
            <Badge size="lg" variant="filled" color="rose" mb="sm">
              {d.day}
            </Badge>
            <Timeline active={d.items.length - 1} bulletSize={32} lineWidth={2} color="rose">
              {d.items.map((e, i) => (
                <Timeline.Item
                  key={`${d.day}-${i}`}
                  bullet={<Icon name={KIND_ICON[e.kind]} size={14} />}
                  title={
                    <Group gap="xs" wrap="wrap">
                      {e.time && (
                        <Badge size="sm" variant="light" color="gray">
                          {e.time}
                        </Badge>
                      )}
                      <Text fw={600} span>
                        {e.title}
                      </Text>
                    </Group>
                  }
                >
                  {e.detail && (
                    <Text size="sm" c="dimmed" mt={4}>
                      {e.detail}
                    </Text>
                  )}
                  {e.cost && (
                    <Badge size="sm" color="teal" variant="light" mt={6}>
                      {e.cost}
                    </Badge>
                  )}
                  {e.warn && (
                    <Alert color="orange" variant="light" mt={6} p="xs" radius="md">
                      <Text size="xs">{e.warn}</Text>
                    </Alert>
                  )}
                </Timeline.Item>
              ))}
            </Timeline>
          </div>
        ))}
      </Stack>

      <Card withBorder p="lg">
        <Text fw={600} mb={6}>
          {hx('Before you book this one', 'Book karne se pehle')}
        </Text>
        <List size="sm" spacing={4} type="ordered">
          {option.checklist.map((c) => (
            <List.Item key={c}>{c}</List.Item>
          ))}
        </List>
      </Card>
    </Stack>
  );
}

const rupee = (n: number) => {
  const abs = Math.abs(n);
  return abs >= 100000 ? `₹${(abs / 100000).toFixed(2).replace(/\.?0+$/, '')}L` : `₹${Math.round(abs / 1000)}k`;
};

function SamuiTravel() {
  const hx = useHinglish();

  const { routeId: selectedId, select } = useRoute();
  const { dates } = usePlanFacts();
  const choose = (id: string) => void select(id);
  return (
    <TravelView
      title={hx('Getting there', 'Kaise pahunchein')}
      intro={`Delhi to Koh Samui to Kolkata, ${formatRange(dates.honeymoon)}. Fares are Google Flights quotes for two adults with taxes, taken on 4 Oct 2026. They will move, so re-check before booking.`}
      timeNote="Local time at each place. Thailand is 1h30 ahead of India."
      options={OPTIONS}
      selectedId={selectedId}
      onSelect={choose}
    />
  );
}

function AlternativeTravel({ plan, planKey }: { plan: AltPlan; planKey: string }) {
  const hx = useHinglish();

  const [selectedId, setSelectedId] = useState(() => getAltOptionId(plan, planKey));
  const { dates } = usePlanFacts();
  const choose = (id: string) => {
    setSelectedId(id);
    setAltOptionId(planKey, id);
  };
  const options: TravelViewOption[] = plan.options.map((o) => {
    const planned = altTotal(o.budget);
    const flex = plan.cap - planned;
    return {
      id: o.id,
      name: o.name,
      tag: o.tag,
      total: `${rupee(o.budget.flights)} flights`,
      stats: [
        { label: 'Flights', value: rupee(o.budget.flights) },
        { label: hx('Trip planned', 'Safar ka plan'), value: `${rupee(planned)} of ${rupee(plan.cap)}` },
        { label: flex < 0 ? hx('Over the cap', 'Hadd se zyaada') : hx('Spare', 'Bacha'), value: rupee(flex) },
      ],
      summary: o.summary,
      pros: o.pros,
      cons: o.cons,
      checklist: [o.lockFirst.flights, o.lockFirst.stay, o.lockFirst.dinner],
      events: o.timeline ?? [],
      extra: o.travel,
    };
  });
  const timeNote = `Local time at each place. ${plan.facts.find((f) => f.label === 'Time')?.value ?? ''}`.trim();
  return (
    <TravelView
      title={hx('Getting there', 'Kaise pahunchein')}
      intro={`Delhi to ${plan.label} to Kolkata, ${formatRange(dates.honeymoon)}. ${plan.priceNote ?? hx('Flights are Google Flights quotes from 4 Oct 2026; stays and transfers are estimates.', 'Flight ke daam Google Flights par 4 Oct 2026 ke hain. Rehna aur aana jaana andaaza hai.')}`}
      timeNote={timeNote}
      options={options}
      selectedId={selectedId}
      onSelect={choose}
    />
  );
}

// Follows the destination chosen on the Honeymoon tab (and the bar above the tabs).
export function Travel() {
  const { plan, ready } = useDestination();
  if (!ready) {
    return (
      <Group justify="center" mt={60}>
        <Loader color="rose" />
      </Group>
    );
  }
  if (plan) return <AlternativeTravel key={plan.key} plan={plan.data} planKey={plan.key} />;
  return <SamuiTravel />;
}
