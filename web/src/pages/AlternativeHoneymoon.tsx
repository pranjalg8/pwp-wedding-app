import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { EmojiIcon } from '../components/EmojiIcon';
import { useState } from 'react';
import {
  Accordion,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Image,
  List,
  Paper,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { altImageUrl, altTotal, getAltOptionId, setAltOptionId, type AltMoment, type AltPlan } from '../data/alternativePlan';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { formatRange, nightsBetween } from '../lib/planFacts';

const rupee = (n: number) => {
  const abs = Math.abs(n);
  return abs >= 100000 ? `₹${(abs / 100000).toFixed(2).replace(/\.?0+$/, '')}L` : `₹${Math.round(abs / 1000)}k`;
};

function MomentRow({ moment }: { moment: AltMoment }) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <ThemeIcon variant="light" color="rose" size="lg">
        <EmojiIcon emoji={moment.icon} />
      </ThemeIcon>
      <div>
        <Text size="xs" c="rose" fw={600}>
          {moment.time}
        </Text>
        <Text size="sm" fw={600}>
          {moment.label}
        </Text>
      </div>
    </Group>
  );
}

export function AlternativeHoneymoon({
  plan,
  planKey,
  nextLabel,
  onFlip,
}: {
  plan: AltPlan;
  planKey: string;
  nextLabel: string;
  onFlip: () => void;
}) {
  const hx = useHinglish();

  const { dates } = usePlanFacts();
  const [optionId, setOptionId] = useState(() => getAltOptionId(plan, planKey));
  const [selected, setSelected] = useState(0);
  const option = plan.options.find((o) => o.id === optionId) ?? plan.options[0];
  const days = option.days;
  const current = days[selected] ?? days[0];
  const planned = altTotal(option.budget);
  const flex = plan.cap - planned;
  const over = flex < 0;
  const heroUrl = altImageUrl(plan, plan.heroImage);
  const dayImage = altImageUrl(plan, current.image) ?? heroUrl;

  const costs: [string, string, string][] = [
    ['✈️', 'Flights', rupee(option.budget.flights)],
    ['🏨', hx('Stays', 'Rehna'), rupee(option.budget.stays)],
    ['🍜', hx('Food', 'Khaana'), rupee(option.budget.food)],
    ['🎨', hx('Activities', 'Ghoomna'), rupee(option.budget.activities)],
    ['🚤', hx('Transfers', 'Aana jaana'), rupee(option.budget.local)],
    [over ? '⚠️' : '✨', over ? hx('Over cap', 'Hadd se zyaada') : hx('Flex', 'Gunjaaish'), rupee(flex)],
  ];

  function chooseOption(id: string | null) {
    if (!id) return;
    setOptionId(id);
    setSelected(0);
    setAltOptionId(planKey, id);
  }

  return (
    <Stack gap="xl" maw={1120} mx="auto" pb="xl">
      <Paper className="honeymoon-hero" style={{ overflow: 'hidden' }}>
        {heroUrl && <Image src={heroUrl} alt={`${plan.label} lagoon`} h={{ base: 410, sm: 470 }} fit="cover" />}
        <Box className="honeymoon-hero-copy">
          <Badge color="dark" variant="filled" size="lg">
            {formatRange(dates.honeymoon, { upper: true })}, {nightsBetween(dates.honeymoon)} {hx('NIGHTS', 'RAATEIN')}
          </Badge>
          <Title c="white" fz={{ base: 42, sm: 68 }} lh={0.96} mt="md">
            {plan.title}
          </Title>
          <Text c="white" fz={{ base: 'md', sm: 'lg' }} mt="md" maw={520}>
            {plan.tagline}
          </Text>
          <Group mt="lg" gap="xs">
            {option.badges.map((b) => (
              <Badge key={b} variant="white" color="dark" size="lg">
                {b}
              </Badge>
            ))}
          </Group>
        </Box>
      </Paper>

      <Paper withBorder p="md">
        <Group justify="space-between" align="flex-end" gap="md">
          <Select
            label={`Which version of ${plan.label}?`}
            description={
              plan.priceNote ??
              hx('Flights are Google Flights quotes from 4 Oct 2026', 'Flight ke daam Google Flights par 4 Oct 2026 ke hain')
            }
            value={option.id}
            onChange={chooseOption}
            allowDeselect={false}
            data={plan.options.map((o) => ({ value: o.id, label: `${o.name}, ${rupee(altTotal(o.budget))} planned` }))}
            style={{ flex: 1, minWidth: 260 }}
          />
          <Button variant="filled" color="dark" onClick={onFlip}>
            {hx('Flip to', 'Badal kar dekhein')} {nextLabel}
          </Button>
        </Group>
      </Paper>

      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        <Paper withBorder p="lg" className="honeymoon-fact">
          <EmojiIcon emoji="🧭" size={24} />
          <Text fw={600} mt={4}>
            {hx('The route', 'Raasta')}
          </Text>
          <Text size="sm" c="dimmed">
            {option.routeLine}
          </Text>
        </Paper>
        <Paper withBorder p="lg" className="honeymoon-fact">
          <EmojiIcon emoji="🧭" size={24} />
          <Text fw={600} mt={4}>
            {hx('The pace', 'Raftaar')}
          </Text>
          <Text size="sm" c="dimmed">
            {hx('One lovely thing a day. Afternoons stay free.', 'Roz ek khaas cheez. Dopahar aaraam ke liye.')}
          </Text>
        </Paper>
        <Paper withBorder p="lg" className="honeymoon-fact">
          <EmojiIcon emoji="🧭" size={24} />
          <Text fw={600} mt={4}>
            {hx('The plan', 'Plan')}
          </Text>
          <Text size="sm" c="dimmed">
            {rupee(planned)} {hx('planned of', 'ka plan, kul')} {rupee(plan.cap)},{' '}
            {over ? `${rupee(flex)} over` : `${rupee(flex)} breathing room`}
          </Text>
        </Paper>
      </SimpleGrid>

      <Card withBorder p="lg">
        <Group gap="xs" mb={6}>
          <Title order={3}>{option.name}</Title>
          {option.tag && (
            <Badge color={option.tag === 'Cheapest' ? 'teal' : option.tag === 'Stretch' ? 'orange' : 'blue'} variant="light">
              {sharedCopy(hx, option.tag)}
            </Badge>
          )}
        </Group>
        <Text>{option.summary}</Text>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mt="md">
          <div>
            <Text fw={600} mb={6}>
              {hx('What works', 'Kya achha hai')}
            </Text>
            <List
              size="sm"
              spacing={4}
              icon={
                <ThemeIcon color="teal" size={18}>
                  ✓
                </ThemeIcon>
              }
            >
              {option.pros.map((p) => (
                <List.Item key={p}>{p}</List.Item>
              ))}
            </List>
          </div>
          <div>
            <Text fw={600} mb={6}>
              {hx('Watch out for', 'Dhyaan rakhein')}
            </Text>
            <List
              size="sm"
              spacing={4}
              icon={
                <ThemeIcon color="orange" size={18}>
                  !
                </ThemeIcon>
              }
            >
              {option.cons.map((c) => (
                <List.Item key={c}>{c}</List.Item>
              ))}
            </List>
          </div>
        </SimpleGrid>
        <Stack gap={6} mt="md">
          <Text fw={600}>{hx('Getting there', 'Kaise pahunchein')}</Text>
          {option.travel.map((t) => (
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

      <div>
        <Group justify="space-between" align="flex-end" mb="sm">
          <div>
            <Title order={2}>{hx('Pick a day', 'Din chunein')} </Title>
            <Text c="dimmed">
              {hx('The whole trip at a glance. Tap for the tiny details.', 'Poora safar ek nazar mein. Jaankari ke liye dabaayein.')}
            </Text>
          </div>
          <Badge color="rose" size="lg" variant="light">
            {selected + 1} / {days.length}
          </Badge>
        </Group>
        <div className="honeymoon-day-rail">
          {days.map((day, index) => (
            <UnstyledButton
              key={day.day}
              onClick={() => setSelected(index)}
              className={`honeymoon-day-chip ${selected === index ? 'is-selected' : ''}`}
              aria-pressed={selected === index}
            >
              <EmojiIcon emoji={day.emoji} size={24} />
              <Text size="xs" fw={600}>
                {day.day}
              </Text>
              <Text size="xs" c={selected === index ? 'var(--mantine-color-rose-light-color)' : 'dimmed'}>
                {day.place}
              </Text>
            </UnstyledButton>
          ))}
        </div>
      </div>

      <Paper withBorder style={{ overflow: 'hidden' }} className="honeymoon-day-detail">
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing={0}>
          <Box className="honeymoon-day-image">
            {dayImage && <Image src={dayImage} alt={current.title} h={{ base: 260, md: 390 }} fit="cover" />}
          </Box>
          <Stack p={{ base: 'lg', sm: 'xl' }} gap="lg">
            <Group justify="space-between">
              <Badge color="teal" size="lg" variant="light">
                {current.date}
              </Badge>
              <EmojiIcon emoji={current.emoji} size={24} />
            </Group>
            <div>
              <Title order={2} fz={{ base: 30, sm: 38 }}>
                {current.title}
              </Title>
              <Text c="dimmed" mt="xs">
                {current.note}
              </Text>
            </div>
            <Stack gap="md">
              {current.moments.map((m) => (
                <MomentRow key={`${current.day}-${m.time}-${m.label}`} moment={m} />
              ))}
            </Stack>
            <Paper bg="var(--mantine-color-rose-light)" p="sm" radius="md">
              <Text size="sm">
                <Text span fw={600}>
                  {hx('Tonight:', 'Aaj raat')}
                </Text>{' '}
                {current.dinner}
              </Text>
            </Paper>
          </Stack>
        </SimpleGrid>
      </Paper>
      <Group justify="center">
        <Button variant="light" color="rose" disabled={selected === 0} onClick={() => setSelected((v) => v - 1)}>
          {hx('← Previous', '← Pichhla din')}
        </Button>
        <Button color="rose" disabled={selected === days.length - 1} onClick={() => setSelected((v) => v + 1)}>
          {hx('Next day', 'Agla din')}
        </Button>
      </Group>

      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="lg">
        <Paper withBorder p="xl">
          <Group justify="space-between">
            <div>
              <Text size="xs" fw={600} c="rose">
                {hx('Easy budget,', 'Aaraam se budget,')} {rupee(plan.cap)} {hx('cap', 'hadd')}
              </Text>
              <Title order={2}>
                {rupee(planned)} {hx('planned', 'tay hua')}
              </Title>
            </div>
            <EmojiIcon emoji="🧭" size={24} />
          </Group>
          <Progress
            aria-label={hx('Share of the budget planned', 'Budget ka kitna hissa tay hai')}
            value={Math.min(100, (planned / plan.cap) * 100)}
            color={over ? 'red' : 'rose'}
            size="lg"
            mt="lg"
          />
          <Text size="sm" c="dimmed" mt={6}>
            {over
              ? `${rupee(flex)} over the cap. This only works if the package lands at the low end or you shorten the stay.`
              : `${Math.round((planned / plan.cap) * 100)}% assigned, ${rupee(flex)} still free for a dreamier room, a better flight time, or a little splurge.`}{' '}
            {plan.budgetNote ?? hx('Flights are quotes; the rest are estimates.', 'Flight ke daam mile hain, baaki andaaze hain.')}
          </Text>
          <SimpleGrid cols={2} spacing="xs" mt="lg">
            {costs.map(([icon, label, amount]) => (
              <Paper key={label} bg="var(--mantine-color-default-hover)" p="sm" radius="md">
                <Text size="sm">
                  <EmojiIcon emoji={icon} size={16} /> {label}
                </Text>
                <Text fw={600} c={label === hx('Over cap', 'Hadd se zyaada') ? 'red' : undefined}>
                  {amount}
                </Text>
              </Paper>
            ))}
          </SimpleGrid>
        </Paper>
        <Paper className="honeymoon-booking-card" p="xl" c="white">
          <Text size="xs" fw={600}>
            {hx('Three things to lock first', 'Pehle yeh teen cheezein tay karein')}
          </Text>
          <Stack mt="lg" gap="md">
            <Text>
              <Text span fw={600}>
                1. Flights
              </Text>
              <br />
              <Text span size="sm">
                {option.lockFirst.flights}
              </Text>
            </Text>
            <Text>
              <Text span fw={600}>
                {hx('2. The stay', '2. Rehna')}
              </Text>
              <br />
              <Text span size="sm">
                {option.lockFirst.stay}
              </Text>
            </Text>
            <Text>
              <Text span fw={600}>
                {hx('3. Celebration dinner', '3. Khaas dinner')}
              </Text>
              <br />
              <Text span size="sm">
                {option.lockFirst.dinner}
              </Text>
            </Text>
          </Stack>
        </Paper>
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {plan.facts.map((f) => (
          <Paper key={f.label} withBorder p="md" radius="lg">
            <Text fw={600}>
              <EmojiIcon emoji={f.icon} size={16} /> {f.label}
            </Text>
            <Text size="sm" c="dimmed" mt={2}>
              {f.value}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>

      <Paper withBorder p="lg">
        <Text fw={600} mb={6}>
          {hx('Read more', 'Aur padhein')}
        </Text>
        <Group gap="md">
          {plan.links.map((l) => (
            <Anchor key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" size="sm">
              {l.label} ↗
            </Anchor>
          ))}
        </Group>
        <List size="xs" c="dimmed" mt="md" spacing={2}>
          {plan.notes.map((n) => (
            <List.Item key={n}>{n}</List.Item>
          ))}
        </List>
        <Accordion variant="subtle" mt="sm">
          <Accordion.Item value="credits">
            <Accordion.Control>{hx('Photo credits', 'Photo ka shrey')}</Accordion.Control>
            <Accordion.Panel>
              <Stack gap={2}>
                {Object.values(plan.images).map((img) => (
                  <Anchor key={img.file} href={img.source} target="_blank" rel="noopener noreferrer" size="xs" c="dimmed">
                    {img.credit}
                  </Anchor>
                ))}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Paper>
    </Stack>
  );
}
