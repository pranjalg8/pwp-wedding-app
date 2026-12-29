import { CheckinLink } from './CheckinLink';
import { GuestTravel } from './GuestTravel';
import { useHinglish, useLanguage } from '../hooks/useLanguage';
import { lookupIndex, lookupMatches } from '../lib/lookup';
import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Group, Paper, Stack, Text, Title, SimpleGrid, TextInput, Table } from '@mantine/core';
import { liquidity, type readiness } from '../lib/readiness';
import { formatInr } from '../lib/topicMeta';
import type { Guest } from './GuestEditor';
import type { GuestContact } from './HouseholdList';
import type { InviteReply } from '../lib/replies';
import type { InviteSend } from '../lib/invites';
export function Readiness({
  profiles,
  contacts,
  sends,
  replies,
  edit,
  answer,
  travelReady,
  travelFailed,
  retryTravel,
}: {
  profiles: ReturnType<typeof readiness>;
  contacts: GuestContact[];
  sends: InviteSend[];
  replies: InviteReply[];
  edit: (g: Guest) => void;
  answer: (g: Guest) => void;
  travelReady: boolean;
  travelFailed: boolean;
  retryTravel: () => void;
}) {
  const { t, lang } = useLanguage();
  const filters = {
    unanswered: t('Awaiting answers', 'Jawaab baaki', 'जवाब बाकी'),
    uncertain: t('Maybe', 'Shayad', 'शायद'),
    roomGap: t('Check rooms', 'Kamre jaanchein', 'कमरे जाँचें'),
    mismatch: t('Compare with Papa', 'Papa se milaayein', 'पापा से मिलाएँ'),
    travel: t('Dates missing', 'Tareekh baaki', 'तारीख बाकी'),
    driver: t('Driver needed', 'Driver chahiye', 'ड्राइवर चाहिए'),
    food: t('Diet unknown', 'Khaana poochhein', 'खाना पूछें'),
    noDates: t('No invite dates', 'Nyote ki tareekh baaki', 'न्योते की तारीख बाकी'),
  };
  type Filter = keyof typeof filters;
  const [params, setParams] = useSearchParams();
  const filter = (Object.keys(filters) as Filter[]).find((k) => k === params.get('filter'));
  const query = params.get('q') || '';
  const id = params.get('guest');
  const indexes = useMemo(
    () => new Map(profiles.map(({ g, trips }) => [g.id, lookupIndex(g, contacts, trips)])),
    [profiles, contacts],
  );
  const visible = profiles.filter((p) => (!filter || p[filter]) && lookupMatches(indexes.get(p.g.id)!, query));
  const p = id ? visible.find((x) => x.g.id === id) : visible[0];

  const fmt = (day: string) =>
    new Date(day + 'T12:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  return (
    <Paper withBorder p="md" radius="lg">
      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={3}>{t('Guest readiness', 'Mehmaan ki taiyaari', 'मेहमानों की तैयारी')}</Title>
          <Button
            size="sm"
            variant="subtle"
            onClick={() => {
              setParams({}, { replace: true });
            }}
          >
            {t('All households', 'Sabhi parivaar', 'सभी परिवार')} · {profiles.length}
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          {t(
            'Recorded answers only. Review shared replies separately.',
            'Shared link ke jawaab alag se dekhein.',
            'साझा लिंक के जवाब अलग से देखें।',
          )}
        </Text>
        {travelFailed && (
          <Text c="orange">{t('Transport details unavailable.', 'Gaadi ki jaankari nahi mili.', 'गाड़ी की जानकारी नहीं मिली।')}</Text>
        )}
        {travelFailed && (
          <Button onClick={retryTravel} variant="light">
            {t('Retry transport', 'Phir dekhein', 'फिर देखें')}
          </Button>
        )}
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
          {(Object.keys(filters) as Filter[])
            .filter((k) => travelReady || (k !== 'driver' && k !== 'travel'))
            .map((k) => (
              <Button
                key={k}
                size="md"
                mih={64}
                variant={filter === k ? 'filled' : 'light'}
                aria-pressed={filter === k}
                onClick={() => {
                  setParams(filter === k ? {} : { filter: k }, { replace: true });
                }}
              >
                <span>
                  {profiles.filter((x) => x[k]).length}
                  <br />
                  {filters[k]}
                </span>
              </Button>
            ))}
        </SimpleGrid>
        <TextInput
          label={t('Find household', 'Parivaar dhoondhein', 'परिवार खोजें') + ' · ' + visible.length}
          value={query}
          onChange={(e) => setParams({ ...(filter ? { filter } : {}), q: e.currentTarget.value }, { replace: true })}
          placeholder={t('Name, phone or city', 'Naam, phone ya shehar', 'नाम, फ़ोन या शहर')}
        />
        {p ? (
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <Stack gap={4} mah={210} style={{ overflowY: 'auto' }}>
              {visible.map(({ g }) => (
                <Button
                  key={g.id}
                  justify="start"
                  variant={p.g.id === g.id ? 'light' : 'subtle'}
                  style={{ flexShrink: 0 }}
                  aria-pressed={p.g.id === g.id}
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.set('guest', g.id);
                    setParams(next, { replace: true });
                  }}
                >
                  {g.name} · {g.persons} · {g.list_group || g.side}
                </Button>
              ))}
            </Stack>
            <Stack gap={6}>
              <Title order={4}>
                {p.g.name} · {p.g.persons} {t('people', 'log', 'लोग')}
              </Title>
              <Text size="sm">
                {[
                  p.g.family_members,
                  p.g.location,
                  p.g.food || filters.food,
                  p.g.needs_lift ? t('Lift required', 'Lift chahiye', 'लिफ़्ट चाहिए') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {contacts
                .filter((x) => x.guest_id === p.g.id)
                .map((c) => (
                  <Text key={c.id} size="sm">
                    {c.person} · {c.value}
                  </Text>
                ))}
              <Text size="sm" c="dimmed">
                {sends.filter((x) => x.guest_id === p.g.id).length} {t('sends', 'bheje', 'भेजे')} ·{' '}
                {replies.filter((x) => x.guest_id === p.g.id && x.status === 'new').length}{' '}
                {t('new personal replies', 'naye jawaab', 'नए जवाब')}
              </Text>
              {p.g.invite_note && <Text size="sm">{p.g.invite_note}</Text>}
              <details>
                <summary>{t('Invitation history', 'Nyote ki jaankari', 'न्योते की जानकारी')}</summary>
                {sends
                  .filter((x) => x.guest_id === p.g.id)
                  .map((x) => (
                    <Text key={x.id} size="sm">
                      {new Date(x.sent_at).toLocaleDateString('en-IN')} · {x.kind} · {x.channel} · {x.sent_by} {x.note}
                    </Text>
                  ))}
                {replies
                  .filter((x) => x.guest_id === p.g.id)
                  .map((x) => (
                    <Text key={x.id} size="sm">
                      {new Date(x.submitted_at).toLocaleDateString('en-IN')} · {x.responder_name} · {x.status} {x.travel} {x.note}
                    </Text>
                  ))}
                {!sends.some((x) => x.guest_id === p.g.id) && !replies.some((x) => x.guest_id === p.g.id) && (
                  <Text size="sm">
                    {t('No personal invitation activity recorded.', 'Koi niji nyota darj nahi hai.', 'कोई निजी न्योता दर्ज नहीं है।')}
                  </Text>
                )}
              </details>
              {p.rows.map((r) => (
                <Stack key={r.id} gap={4}>
                  <Text size="sm">
                    {fmt(r.event_date)} · {r.coming} {t('yes', 'haan', 'हाँ')} · {r.maybe} {filters.uncertain} · {r.declined}{' '}
                    {t('no', 'nahi', 'नहीं')} · {p.g.persons - r.coming - r.maybe - r.declined} {t('open', 'baaki', 'बाकी')}
                  </Text>
                  <CheckinLink date={r.event_date} guestId={p.g.id} name={p.g.name} />
                </Stack>
              ))}
              {travelReady && <GuestTravel guestId={p.g.id} trips={p.trips} />}
              {p.plan && (
                <Text fw={600} size="sm">
                  {t('Papa’s 24 Nov plan', 'Papa ka 24 Nov ka plan', 'पापा की 24 नवंबर की योजना')} · {p.plan.people}{' '}
                  {t('people', 'log', 'लोग')}
                </Text>
              )}
              {p.days.map((d) => (
                <Paper withBorder key={d.date} p="xs">
                  <Text size="sm" fw={600}>
                    {fmt(d.date)} ·{' '}
                    {d.required
                      ? d.required.people +
                        t(' people / ', ' log / ', ' लोग / ') +
                        d.required.roomsNeeded +
                        t(' rooms', ' kamre', ' कमरे')
                      : t('No recorded need', 'Zaroorat darj nahi', 'ज़रूरत दर्ज नहीं')}
                  </Text>
                  <Text size="sm">Papa · {d.reference || '—'}</Text>
                  <Text size="sm">
                    {t('Assigned', 'Kamra', 'कमरा')} ·{' '}
                    {d.board.map((a) => (a.site?.name || '?') + ' ' + a.room.label + ' (' + a.people + ')').join(', ') ||
                      t('Unassigned', 'Tay nahi', 'तय नहीं')}
                  </Text>
                  <Text size="sm" c="orange">
                    {[
                      d.gap && t('Coverage missing', 'Kamre kam hain', 'कमरे कम हैं'),
                      d.differs && t('Plan differs', 'Plan alag hai', 'योजना अलग है'),
                      d.board.some((a) => a.issue) &&
                        t('Check capacity, dates or access', 'Jagah, tareekh ya lift jaanchein', 'जगह, तारीख या लिफ़्ट जाँचें'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </Paper>
              ))}
              <Group gap="xs">
                <Button size="sm" onClick={() => answer(p.g)}>
                  {t('Attendance', 'Haazri', 'उपस्थिति')}
                </Button>
                <Button size="sm" variant="light" onClick={() => edit(p.g)}>
                  {t('Edit household', 'Parivaar badlein', 'परिवार बदलें')}
                </Button>
                {[
                  [t('Replies', 'Jawaab', 'जवाब'), '/guests?tab=replies'],
                  [t('Rooms', 'Kamre', 'कमरे'), '/rooms?guest=' + p.g.id],
                  [t('Transport', 'Gaadi', 'गाड़ी'), '/transport?guest=' + p.g.id],
                ].map(([name, to]) => (
                  <Button component={Link} key={name} size="md" variant="light" to={to}>
                    {name}
                  </Button>
                ))}
              </Group>
            </Stack>
          </SimpleGrid>
        ) : (
          <Text>{t('No matching households', 'Koi parivaar nahi mila', 'कोई परिवार नहीं मिला')}</Text>
        )}
      </Stack>
    </Paper>
  );
}

export function DailyCash({
  opening,
  today,
  items,
}: {
  opening: number | null;
  today: string;
  items: Parameters<typeof liquidity>[2];
}) {
  const [receipts, setReceipts] = useState<{ date: string; amount: number }[]>([]);
  const say = useHinglish();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState('');
  const rows = liquidity(opening, today, items, receipts);
  const first = rows.find((r) => r.extra);
  return (
    <Paper withBorder p="md">
      <Stack gap="xs">
        <Title order={4}>{say('Cash needed by date', 'Kis din kitna paisa chahiye')}</Title>
        <Text size="sm">
          {say(
            'All categories for this side, including estimates. Overdue payments fall today. Excludes monthly additions and later repayments. Add expected receipts below. Scenario receipts clear when you leave.',
            'Is taraf ke sab kharche aur andaaze shaamil hain. Beeti tareekh ke baaki paise aaj dene hain. Har mahine milne waali rakam aur baad ki waapsi shaamil nahi hai. Neeche milne waale paise daal kar dekhein. Page chhodte hi ye rakam hat jaayegi.',
          )}
        </Text>
        <Text fw={600}>
          {opening === null
            ? say('Set available funds to calculate shortfalls.', 'Kami dekhne ke liye pehle bataayein kitne paise hain.')
            : say('Opening ', 'Shuruaat mein ') +
              formatInr(opening) +
              (first
                ? say(' · Arrange ', ' · Itna aur chahiye ') + formatInr(first.extra!) + say(' by ', ' is tareekh tak ') + first.date
                : say(' · No projected gap', ' · Abhi kami nahi dikh rahi'))}
        </Text>
        <Group align="end">
          <TextInput
            type="date"
            min={today}
            label={say('Receipt date', 'Paise kab milenge')}
            value={date}
            onChange={(e) => setDate(e.currentTarget.value)}
          />
          <TextInput
            type="number"
            label={say('Scenario receipt (₹)', 'Kitne rupaye mil sakte hain (₹)')}
            value={amount}
            onChange={(e) => setAmount(e.currentTarget.value)}
          />
          <Button
            disabled={date < today || !(Number(amount) > 0) || !Number.isFinite(Number(amount))}
            onClick={() => {
              setReceipts([...receipts, { date, amount: Number(amount) }]);
              setAmount('');
            }}
          >
            {say('Simulate', 'Hisaab dekhein')}
          </Button>
          {!!receipts.length && (
            <Button variant="subtle" onClick={() => setReceipts([])}>
              {say('Reset', 'Phir se shuru karein')}
            </Button>
          )}
        </Group>
        <div role="region" tabIndex={0} aria-label={say('Daily cash', 'Roz ka hisaab')} style={{overflow:'auto', maxHeight:300}}>
          <Table miw={560} stickyHeader>
            <Table.Thead>
              <Table.Tr>
                {[
                  say('Date', 'Tareekh'),
                  say('Receipts', 'Mile'),
                  say('Due', 'Dena hai'),
                  say('Balance¹', 'Bache¹'),
                  say('Extra needed', 'Aur chahiye'),
                  say('Total needed', 'Kul zaroorat'),
                ].map((h) => (
                  <Table.Th key={h}>{h}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.date}>
                  <Table.Td>{r.date}</Table.Td>
                  {[r.credit, r.due, r.balance, r.extra, opening === null ? null : r.needed].map((v, i) => (
                    <Table.Td key={i} c={i === 3 && v ? 'red' : undefined}>
                      {v === null ? '—' : formatInr(v)}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </div>
        <Text size="sm" c="dimmed">
          {say(
            '¹ Balance before top-ups. Receipts are available before payments on the same date.',
            '¹ Aur paise jodne se pehle ki rakam. Ek hi din mein pehle milne waale paise jode hain, phir kharch ghataaya hai.',
          )}
        </Text>
      </Stack>
    </Paper>
  );
}
