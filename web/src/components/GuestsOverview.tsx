import { useHinglish } from '../hooks/useLanguage';
import { Box, Group, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { Icon, type IconName } from './Icon';
import { RsvpBar } from './RsvpBar';
import type { RsvpDay } from './RsvpEditor';
import type { Invite, RsvpTotals } from '../lib/rsvp';
import { STATUS_COLOR, STATUS_LABEL, STATUS_ORDER, type HouseholdStatus, type StatusCounts } from '../lib/guestStatus';
import { roomsAvailable, roomsWanted, type StayNight, type StaySite } from '../lib/stay';
import { checkoutOf } from '../lib/rooms';
import { foodForDay, foodLine, type Food } from '../lib/food';

type GuestRooms = {
  id: string;
  persons: number;
  rooms_inside: number | string;
  rooms_outside: number | string;
  food?: Food | null;
  kids?: number;
};

const rooms = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const dayLabel = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

// Whether the rooms we have cover what the invited households need: from those who have said yes to everyone who
// has not said no.
function verdict(
  say: ReturnType<typeof useHinglish>,
  have: number,
  least: number,
  most: number,
): { color: string; text: string } | null {
  if (most <= 0) return null;
  if (most <= have) return { color: 'teal', text: say('Enough', 'Kaafi hain') };
  if (least <= have)
    return { color: 'yellow', text: say(`Up to ${Math.ceil(most - have)} short`, `${Math.ceil(most - have)} tak kam pad sakte hain`) };
  return { color: 'red', text: say(`${Math.ceil(least - have)} short`, `${Math.ceil(least - have)} kam hain`) };
}

function NeedRow({
  n,
  label,
  action,
  icon,
  onClick,
}: {
  n: number;
  label: string;
  action: string;
  icon: IconName;
  onClick: () => void;
}) {
  return (
    <UnstyledButton className="need-row" onClick={onClick}>
      <Icon name={icon} />
      <Text span>
        <b>{n}</b> {n === 1 ? 'household' : 'households'} {label}
      </Text>
      <Text span className="need-when" c="rose" fw={600} size="sm">
        {action}
      </Text>
    </UnstyledButton>
  );
}

// The first thing you see: what needs you, how the replies stand, and how each day works out for food and rooms.
export function GuestsOverview({
  counts,
  households,
  people,
  toPlace,
  days,
  totals,
  guests,
  invites,
  sites,
  nights,
  onStatus,
  onRooms,
}: {
  counts: StatusCounts;
  households: number;
  people: number;
  toPlace: number;
  days: RsvpDay[];
  totals: Record<string, RsvpTotals>;
  guests: GuestRooms[];
  invites: Pick<Invite, 'guest_id' | 'event_date' | 'coming' | 'declined'>[];
  sites: StaySite[];
  nights: StayNight[];
  onStatus: (s: HouseholdStatus) => void;
  onRooms: () => void;
}) {
  const shade = (s: HouseholdStatus) => `var(--mantine-color-${STATUS_COLOR[s]}-${s === 'not_invited' ? 4 : 6})`;
  const dayDates = new Set(days.map((d) => d.date));
  const extraNights = [...new Set(nights.map((n) => n.night))].filter((n) => !dayDates.has(n)).sort();
  const firstDay = [...dayDates].sort()[0] ?? '';
  // Each place checks out the day after its last booked night.
  const checkouts = sites
    .map((s) => ({
      s,
      last: nights
        .filter((n) => n.site_id === s.id)
        .map((n) => n.night)
        .sort()
        .pop(),
    }))
    .filter((x): x is { s: StaySite; last: string } => !!x.last)
    .map((x) => `${x.s.name.split(',')[0]} ${dayLabel(checkoutOf([x.last])!)}`)
    .join(', ');

  const say = useHinglish();
  const status = (key: keyof typeof STATUS_LABEL) =>
    say(
      STATUS_LABEL[key],
      {
        coming: 'Aayenge',
        maybe: 'Shaayad',
        declined: 'Nahi aayenge',
        waiting: 'Jawaab baaki',
        to_send: 'Nyota bhejna hai',
        not_invited: 'Nyota nahi',
      }[key],
    );
  const waits = [
    {
      n: counts.to_send.households,
      label: say('with an invite to send', 'parivaar ko nyota bhejna hai'),
      action: say('See them', 'Dekhein'),
      icon: 'mail' as const,
      onClick: () => onStatus('to_send'),
    },
    {
      n: counts.waiting.households,
      label: say('waiting for a reply', 'parivaar ke jawaab baaki'),
      action: say('Review replies', 'Jawaab dekhein'),
      icon: 'wait' as const,
      onClick: () => onStatus('waiting'),
    },
    {
      n: counts.not_invited.households,
      label: say('not invited to a day', 'parivaar ka din tay nahi'),
      action: say('Invite them', 'Nyota dein'),
      icon: 'mail' as const,
      onClick: () => onStatus('not_invited'),
    },
    {
      n: toPlace,
      label: say('room plans to check', 'kamron ki planning dekhni hai'),
      action: say('Review rooms', 'Kamre dekhein'),
      icon: 'stay' as const,
      onClick: onRooms,
    },
  ].filter((w) => w.n > 0);

  return (
    <Stack gap="xl">
      {waits.length > 0 && (
        <section>
          <Title order={2} size="h3" mb="xs">
            {say('What needs you', 'Kya karna baaki hai')}
          </Title>
          <div className="ruled">
            {waits.map((w) => (
              <NeedRow key={w.label} {...w} />
            ))}
          </div>
        </section>
      )}

      <section>
        <Stack gap="md">
          <Group justify="space-between" align="baseline" gap="xs">
            <Title order={2} size="h3">
              {say('Replies so far', 'Ab tak ke jawaab')}
            </Title>
            <Text size="sm" c="dimmed">
              {say(`${people} people in ${households} households`, `${households} parivaar · ${people} log`)}
            </Text>
          </Group>
          <Group
            gap={3}
            wrap="nowrap"
            role="img"
            aria-label={STATUS_ORDER.map((s) => `${counts[s].households} ${status(s).toLowerCase()}`).join(', ')}
          >
            {STATUS_ORDER.filter((s) => counts[s].households > 0).map((s) => (
              <Box key={s} h={16} style={{ flex: counts[s].households, borderRadius: 4, background: shade(s) }} />
            ))}
          </Group>
          <div className="reply-key">
            {STATUS_ORDER.map((s) => (
              <UnstyledButton key={s} onClick={() => onStatus(s)} disabled={counts[s].households === 0} className="reply-key-item">
                <Text ff="heading" fz={30} fw={600} lh={1}>
                  {counts[s].households}
                </Text>
                <Text size="sm" span>
                  <span className="dot" style={{ background: shade(s) }} aria-hidden /> {status(s)}
                </Text>
              </UnstyledButton>
            ))}
          </div>
        </Stack>
      </section>

      <Stack gap="sm">
        <Title order={2} size="h3">
          {say('Day by day', 'Har din ka hisaab')}
        </Title>
        <div className="ruled-cols">
          {days.map((d) => {
            const t = totals[d.date];
            const have = roomsAvailable(sites, nights, d.date);
            const least = roomsWanted(guests, invites, d.date, 'least');
            const most = roomsWanted(guests, invites, d.date, 'most');
            const main = verdict(say, have.main, least.main, most.main);
            const other = verdict(say, have.other, least.other, most.other);
            const upTo = t ? t.confirmed + t.maybe + t.invited : 0;
            const eats = foodForDay(guests, invites, d.date);
            return (
              <div key={d.date}>
                <Stack gap="md">
                  <div>
                    <Title order={3} size="h4">
                      {dayLabel(d.date)}
                    </Title>
                    <Text size="sm" c="dimmed">
                      {d.functions.join(', ')}
                    </Text>
                  </div>
                  {t ? (
                    <RsvpBar totals={t} compact />
                  ) : (
                    <Text size="sm" c="dimmed">
                      {say('No one invited yet', 'Abhi koi nyota nahi')}
                    </Text>
                  )}
                  <Box style={{ display: 'grid', gridTemplateColumns: '88px minmax(0, 1fr)', gap: '10px 14px', alignItems: 'center' }}>
                    <Text size="sm" c="dimmed">
                      {say('Food', 'Khaana')}
                    </Text>
                    <Text size="sm">
                      <b>{t?.confirmed ?? 0}</b> {say('confirmed, up to', 'pakke, zyaada se zyaada')} <b>{upTo}</b>
                      {eats.people > 0 && (
                        <Text span size="xs" c="dimmed" display="block">
                          {foodLine(eats)}
                        </Text>
                      )}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {say('Main stay', 'Mukhya jagah')}
                    </Text>
                    <Group gap="xs">
                      <Text size="sm">
                        <b>{have.main}</b> {say('rooms', 'kamre')}
                        {most.main > 0
                          ? say(
                              `, need ${rooms(least.main)} to ${rooms(most.main)}`,
                              `, zaroorat ${rooms(least.main)} se ${rooms(most.main)}`,
                            )
                          : ''}
                      </Text>
                      {main && (
                        <Text size="sm" fw={600} c={main.color}>
                          {main.text}
                        </Text>
                      )}
                    </Group>
                    <Text size="sm" c="dimmed">
                      {say('Elsewhere', 'Doosri jagah')}
                    </Text>
                    <Group gap="xs">
                      <Text size="sm">
                        <b>{have.other}</b> {say('rooms', 'kamre')}
                        {most.other > 0
                          ? say(
                              `, need ${rooms(least.other)} to ${rooms(most.other)}`,
                              `, zaroorat ${rooms(least.other)} se ${rooms(most.other)}`,
                            )
                          : ''}
                      </Text>
                      {other && (
                        <Text size="sm" fw={600} c={other.color}>
                          {other.text}
                        </Text>
                      )}
                    </Group>
                  </Box>
                </Stack>
              </div>
            );
          })}
        </div>
        {extraNights.length > 0 && (
          <Text size="sm" c="dimmed">
            {extraNights
              .map((n) => {
                const h = roomsAvailable(sites, nights, n);
                return say(
                  `${dayLabel(n)}, the night ${n < firstDay ? 'before' : 'after'}: ${h.bySite.map((x) => `${x.rooms} rooms at ${x.site.name.split(',')[0]}`).join(', ')}, no function`,
                  `${dayLabel(n)}, ${n < firstDay ? 'pehle' : 'baad'} ki raat · ${h.bySite.map((x) => `${x.site.name.split(',')[0]} mein ${x.rooms} kamre`).join(', ')} · koi function nahi`,
                );
              })
              .join('. ')}
            . Checkout: {checkouts}.
          </Text>
        )}
      </Stack>
    </Stack>
  );
}
