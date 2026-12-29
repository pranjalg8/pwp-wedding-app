import { useHinglish } from '../hooks/useLanguage';
import { useMemo, useState } from 'react';
import { Badge, Group, Paper, Progress, SegmentedControl, Stack, Text } from '@mantine/core';
import { forecastRooms, type ForecastScenario, type StayNight, type StaySite } from '../lib/stay';
import type { Invite } from '../lib/rsvp';
import type { RsvpDay } from './RsvpEditor';

type PlanGuest = {
  id: string;
  name: string;
  persons: number;
  priority: 1 | 2 | null;
  rooms_inside: number | string;
  rooms_outside: number | string;
  needs_lift?: boolean;
};

const rooms = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const nightLabel = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

// What if everyone not invited yet is invited? Night by night, do the rooms hold, and how many rooms' worth of the
// remaining households can come on day 1 before that night is full. Households that have answers keep their answers.
export function RoomForecast({
  guests,
  invites,
  sites,
  nights,
  days,
}: {
  guests: PlanGuest[];
  invites: Pick<Invite, 'guest_id' | 'event_date' | 'coming' | 'declined'>[];
  sites: StaySite[];
  nights: StayNight[];
  days: RsvpDay[];
}) {
  const hx = useHinglish();
  const worth = (n: number) => hx(`${rooms(n)} ${n === 1 ? "room's" : "rooms'"} worth`, `${rooms(n)} kamron jitna`);

  const [scenario, setScenario] = useState<ForecastScenario>('both');
  const dates = useMemo(() => days.map((d) => d.date), [days]);
  const f = useMemo(
    () => (dates.length > 0 ? forecastRooms(guests, invites, sites, nights, dates, scenario) : null),
    [guests, invites, sites, nights, dates, scenario],
  );

  // Nothing left to invite, or no days yet: nothing to forecast.
  if (!f || f.restHouseholds === 0) return null;

  const first = f.perNight[0];
  const slack = first ? Math.max(0, first.have - first.needNow) : 0;
  const lastDay = days[days.length - 1];
  const short = f.perNight.filter((n) => n.need > n.have + 0.01);

  return (
    <Paper withBorder p="lg">
      <Stack gap="md">
        <div>
          <Text ff="heading" fz={24} fw={600}>
            {hx('What if everyone else is invited?', 'Baaki sabko bulaayein toh?')}
          </Text>
          <Text size="sm" c="dimmed">
            {f.restHouseholds} {hx('of the households not invited yet', 'abhi tak nahi bulaaye parivaaron mein se')}{' '}
            {f.restHouseholds === 1 ? hx('needs a room', 'ko kamra chahiye') : hx('need rooms', 'ko kamre chahiye')}
            {hx(', up to', ', zyada se zyada')} {rooms(f.restRooms)}{' '}
            {hx('in all. Households that have answered keep their answers.', 'kul. Pehle se mile jawaab wahi rahenge.')}
          </Text>
        </div>

        <SegmentedControl
          aria-label={hx('Households not invited yet', 'Abhi nahi bulaaye parivaar')}
          value={scenario}
          onChange={(v) => setScenario(v as ForecastScenario)}
          data={[
            { value: 'both', label: hx('Invited both days', 'Dono din ka nyota') },
            {
              value: 'last',
              label: hx(
                `Invited ${lastDay ? nightLabel(lastDay.date).replace(/^\w+, /, '') : 'day 2'} only`,
                `Sirf ${lastDay ? nightLabel(lastDay.date) : 'doosre din'} ka nyota`,
              ),
            },
          ]}
        />

        <Stack gap="sm">
          {f.perNight.map((n) => {
            const over = n.need > n.have + 0.01;
            const pct = n.have > 0 ? Math.min(100, (n.need / n.have) * 100) : 0;
            return (
              <div key={n.night}>
                <Group justify="space-between" gap="xs" mb={4} wrap="wrap">
                  <Text size="sm" fw={600} style={{ whiteSpace: 'nowrap' }}>
                    {nightLabel(n.night)}
                  </Text>
                  <Group gap="xs" wrap="nowrap">
                    <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                      {hx('need', 'chahiye')} <b>{rooms(n.need)}</b> {hx('of', '/')} <b>{n.have}</b>
                    </Text>
                    <Badge
                      variant="light"
                      tt="none"
                      color={over ? 'red' : 'teal'}
                      style={{ flexShrink: 0 }}
                      styles={{ label: { overflow: 'visible' } }}
                    >
                      {over
                        ? hx(
                            `${rooms(Math.ceil((n.need - n.have) * 2) / 2)} short`,
                            `${rooms(Math.ceil((n.need - n.have) * 2) / 2)} kam`,
                          )
                        : hx(`${rooms(n.have - n.need)} spare`, `${rooms(n.have - n.need)} bache`)}
                    </Badge>
                  </Group>
                </Group>
                <Progress
                  value={pct}
                  color={over ? 'red' : 'rose'}
                  size="sm"
                  aria-label={hx(
                    `${nightLabel(n.night)}: ${rooms(n.need)} of ${n.have} rooms needed`,
                    `${nightLabel(n.night)} – ${n.have} mein se ${rooms(n.need)} kamre chahiye`,
                  )}
                />
              </div>
            );
          })}
        </Stack>

        <Text size="sm">
          {short.length === 0 ? (
            <>
              <b>{hx('Everyone fits', 'Sabke liye jagah hai')}</b>{' '}
              {hx('even if all of them are invited', 'agar sabko bulaayein tab bhi')}
              {scenario === 'both'
                ? hx(' for both days', ' dono din')
                : hx(
                    ` for ${lastDay ? nightLabel(lastDay.date).replace(/^\w+, /, '') : 'day 2'} only`,
                    ` sirf ${lastDay ? nightLabel(lastDay.date) : 'doosre din'}`,
                  )}
              .
            </>
          ) : scenario === 'both' && first ? (
            <>
              {hx('Right now the invited households use', 'Abhi bulaaye parivaaron ko')} {rooms(first.needNow)} {hx('of', '/')}{' '}
              {first.have} {hx('rooms on', 'kamre chahiye')} {nightLabel(first.night)}
              {hx(', so up to', ', isliye zyada se zyada')} <b>{worth(slack)}</b>{' '}
              {hx('of the remaining households can come on day 1. About', 'baaki parivaar pehle din aa sakte hain. Kareeb')}{' '}
              <b>{worth(Math.max(0, f.restRooms - slack))}</b>{' '}
              {hx(
                'would have to be invited for day 2 only, since they then need no room on the first night.',
                'ko sirf doosre din bulaana hoga taaki pehli raat kamra na lage.',
              )}
            </>
          ) : (
            <>
              {hx('The rooms do not hold on', 'Kamre kam padenge')} {short.map((n) => nightLabel(n.night)).join(' and ')}{' '}
              {hx('even with this plan.', 'is plan ke saath bhi.')}
            </>
          )}
          {f.unplacedRooms > 0 &&
            short.length === 0 &&
            hx(
              ` The planner could not place ${rooms(f.unplacedRooms)} rooms on every night because of how the rooms are split between places.`,
              ` Alag jagahon ki wajah se har raat ${rooms(f.unplacedRooms)} kamre nahi mil paaye.`,
            )}
        </Text>
      </Stack>
    </Paper>
  );
}
