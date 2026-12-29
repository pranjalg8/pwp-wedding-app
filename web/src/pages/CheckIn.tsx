import { LegacyCheckins } from '../components/LegacyCheckins';
import { useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Alert, Button, Group, NativeSelect, Paper, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useCheckins, type Checkin, type PendingCheckin } from '../hooks/useCheckins';
import { useCheckinRoster } from '../hooks/useCheckinRoster';
import { useLanguage } from '../hooks/useLanguage';
import { useEditMode } from '../hooks/useEditMode';
import { FormModal } from '../components/FormModal';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { checkinDates, newArrivalTotal } from '../lib/checkinView';
import { checkinDay } from '../lib/checkin';
import { lookupMatches } from '../lib/lookup';

type Draft = { name: string; date: string; existing: Checkin | null } & (
  { kind: 'record'; id: string; capacity: number; expected: number } | { kind: 'retry' | 'dismiss'; item: PendingCheckin }
);

export default function CheckIn() {
  const { lang, t } = useLanguage();
  const { requestUnlock, isUnlocked } = useEditMode();
  const [params, setParams] = useSearchParams();
  const roster = useCheckinRoster();
  const board = useCheckins();
  // Keep phone lookups out of copied URLs while preserving Back navigation.
  const { state } = useLocation();
  const [query, setQuery] = useState<string>(() => typeof state?.checkinSearch === 'string' ? state.checkinSearch : '');
  const filter = params.get('show') === 'remaining' || params.get('show') === 'arrived' ? params.get('show') : '';
  const [limit, setLimit] = useState(20);
  const [draft, setDraft] = useState<Draft>();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const guest = params.get('guest');
  const { days, date } = checkinDates([...roster.invites, ...board.checkins], guest, params.get('date'));
  const day = checkinDay(date, roster.guests, roster.invites, board.checkins, roster.contacts, guest);
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  function dayLabel(d: string) {
    return new Date(d + 'T00:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function stamp(row: Checkin) {
    return (
      (row.actor || t('Name unknown', 'Naam nahi mila', 'नाम उपलब्ध नहीं')) +
      ' · ' +
      new Date(row.checked_at).toLocaleString(locale, {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }) +
      ' IST'
    );
  }
  const expected = t('Expected', 'Aane waale', 'अपेक्षित');
  const arrived = t('Arrived', 'Aa gaye', 'आ गए');
  const remaining = t('Still expected', 'Aana baaki', 'आना बाकी');
  const extra = t('Above RSVP', 'Haan se zyaada', 'जवाब से अधिक');
  const pending = t('Not synced', 'Save baaki hai', 'सहेजना बाकी है');
  const retry = t('Retry', 'Phir koshish', 'फिर कोशिश करें');
  const discard = t('Discard pending change', 'Pending badlaav hataayein', 'लंबित बदलाव हटाएँ');
  const results = day.rows.filter(
    (r) =>
      (!guest || guest === r.guest.id) &&
      lookupMatches(r.index, query) &&
      (!filter || (filter === 'remaining' ? r.remaining > 0 : r.arrived > 0)),
  );
  const busy = board.saving || !!draft;
  const total = draft?.kind === 'record' ? newArrivalTotal(input, draft.existing?.people ?? 0, draft.capacity) : null;
  function open(next: Draft) {
    requestUnlock(() => {
      setDraft(next);
      setInput('');
      setError(null);
    });
  }
  function clearGuest(search = '') {
    setQuery(search);
    const next = new URLSearchParams(params);
    next.delete('guest');
    next.delete('show');
    if (date) next.set('date', date);
    setParams(next, { replace: true, state: { checkinSearch: search } });
    setLimit(20);
  }
  async function submit() {
    if (!draft || !isUnlocked || submitting.current || board.saving) return false;
    submitting.current = true;
    try {
      let message: string | null | void;
      if (draft.kind === 'record') {
        if (total === null) return false;
        message = await board.save({ guest_id: draft.id, event_date: draft.date, people: total }, draft.existing);
      } else if (draft.kind === 'retry') {
        message = await board.retry(draft.item);
      } else {
        message = await board.dismiss(draft.item);
      }
      if (message) {
        setError(message);
        return false;
      }
      setDraft(undefined);
      return true;
    } finally {
      submitting.current = false;
    }
  }
  const failed = board.loadError || roster.loadError;
  const edit = t('Correct total', 'Ginti badlein', 'गिनती सुधारें');
  const record = t('Check in', 'Aana darj karein', 'आगमन दर्ज करें');
  return (
    <Stack style={{ overflowWrap: 'anywhere' }}>
      <Title>{t('Check-in', 'Kaun aa gaya?', 'कौन आ गया?')}</Title>
      {roster.loaded && <LegacyCheckins guests={roster.guests} />}
      {board.storageError && (
        <Alert role="alert" color="red">
          {board.storageError}
        </Alert>
      )}
      {draft && !isUnlocked && (
        <Button size="md" onClick={() => requestUnlock()}>
          {t('Resume with PIN', 'PIN se jaari rakhein', 'पिन से जारी रखें')}
        </Button>
      )}
      {board.queued.length > 0 && (
        <Alert color="yellow" title={pending}>
          <Stack>
            <Text>
              {t(
                'Check the latest saved total before retrying.',
                'Dobara bhejne se pehle save hui ginti dekh lein.',
                'फिर भेजने से पहले सहेजी गई गिनती जाँचें।',
              )}
            </Text>
            {board.queued.map((item) => {
              const name =
                roster.guests.find((g) => g.id === item.guest_id)?.name ?? t('Unknown household', 'Naam nahi mila', 'नाम उपलब्ध नहीं');
              const existing = board.checkins.find((c) => c.guest_id === item.guest_id && c.event_date === item.event_date) ?? null;
              const stale = board.loaded && !board.loadError && (existing?.revision ?? null) !== item.expected_revision;
              const info = { name, date: item.event_date, item, existing };
              return (
                <Stack gap="xs" key={item.guest_id + item.event_date}>
                  <Text fw={600}>
                    {name} · {dayLabel(item.event_date)} · {item.people}
                  </Text>
                  {stale && (
                    <Text>
                      {t(
                        'The saved count changed. Discard this pending copy, then correct the total if needed.',
                        'Ginti badal gayi hai. Pending copy hataakar zaroorat ho toh ginti badlein.',
                        'गिनती बदल गई है। लंबित प्रति हटाकर ज़रूरत हो तो गिनती सुधारें।',
                      )}{' '}
                      {arrived} · {existing?.people ?? 0}
                    </Text>
                  )}
                  <Group>
                    <Button
                      size="md"
                      disabled={busy || stale || !!failed || !board.loaded || !roster.loaded}
                      onClick={() => open({ ...info, kind: 'retry' })}
                    >
                      {retry}
                    </Button>
                    <Button
                      variant="default"
                      size="md"
                      disabled={busy || !roster.loaded}
                      onClick={() => open({ ...info, kind: 'dismiss' })}
                    >
                      {t('Discard', 'Hataayein', 'हटाएँ')}
                    </Button>
                  </Group>
                </Stack>
              );
            })}
          </Stack>
        </Alert>
      )}
      {failed ? (
        <LoadError
          message={failed}
          onRetry={() => {
            void board.reload();
            void roster.reload();
          }}
        />
      ) : !board.loaded || !roster.loaded ? (
        <PageSkeleton />
      ) : !days.length ? (
        <Text>{t('No invitations yet.', 'Abhi nyote nahi hain.', 'अभी कोई न्योता नहीं है।')}</Text>
      ) : (
        <>
          <NativeSelect
            size="md"
            label={t('Check-in date', 'Aane ki tareekh', 'आगमन की तारीख')}
            value={date}
            data={[
              ...(!date ? [{ value: '', label: t('Choose a date', 'Din chunein', 'दिन चुनें') }] : []),
              ...days.map((value) => ({ value, label: dayLabel(value) })),
            ]}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              next.set('date', e.currentTarget.value);
              next.delete('show');
              setParams(next, { replace: true, state });
              setLimit(20);
            }}
          />
          {date && (
            <>
              <Paper withBorder p="md" radius="lg">
                <Text fw={600} mb="xs">
                  {t('All households on this date', 'Is din ke sabhi ghar', 'इस दिन के सभी परिवार')}
                </Text>
                <SimpleGrid cols={{ base: 2, sm: 4 }}>
                  {[
                    [expected, day.expected],
                    [arrived, day.arrived],
                    [remaining, day.remaining],
                    [extra, day.extra],
                  ].map(([label, count]) => (
                    <div key={label}>
                      <Text>{label}</Text>
                      <Text size="xl" fw={700}>
                        {count}
                      </Text>
                    </div>
                  ))}
                </SimpleGrid>
              </Paper>
              <TextInput
                size="md"
                type="search"
                label={t('Name or phone number', 'Naam ya phone number', 'नाम या फ़ोन नंबर')}
                value={query}
                onChange={(e) => {
                  clearGuest(e.currentTarget.value);
                }}
              />
              {guest ? (
                <Button size="md" variant="light" onClick={() => clearGuest()}>
                  {t('Show everyone', 'Sab dikhaayein', 'सब दिखाएँ')}
                </Button>
              ) : (
                <Group gap="xs">
                  {[
                    ['', t('All', 'Sabhi', 'सभी')],
                    ['remaining', remaining],
                    ['arrived', arrived],
                  ].map(([value, label]) => (
                    <Button
                      size="md"
                      key={value}
                      aria-pressed={filter === value}
                      variant={filter === value ? 'filled' : 'default'}
                      onClick={() => {
                        const next = new URLSearchParams(params);
                        if (value) next.set('show', value);
                        else next.delete('show');
                        setParams(next, { replace: true, state });
                        setLimit(20);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </Group>
              )}
              <Text role="status">
                {t('Households', 'Ghar', 'परिवार')} · {results.length}
              </Text>
              {!results.length && (
                <Text>
                  {t(
                    'No match. Check the date, name or phone number.',
                    'Din, naam ya number phir check karein.',
                    'तारीख, नाम या नंबर फिर जाँचें।',
                  )}
                </Text>
              )}
              <SimpleGrid cols={{ base: 1, md: 2 }}>
                {results.slice(0, limit).map((r) => {
                  const g = r.guest;
                  const existing = board.checkins.find((c) => c.guest_id === g.id && c.event_date === date) ?? null;
                  const queued = board.queued.some((c) => c.guest_id === g.id && c.event_date === date);
                  const label = existing ? edit : record;
                  return (
                    <Paper component="article" withBorder p="md" radius="lg" key={g.id}>
                      <Stack gap="xs">
                        <Title order={2} size="h3">
                          {g.name}
                        </Title>
                        <Text>
                          {[g.location, g.family_members, r.index.phones[0] ? '•••• ' + r.index.phones[0].slice(-4) : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                        {!r.invite && (
                          <Text fw={600}>{t('No invitation on this date', 'Is din nyota nahi hai', 'इस दिन न्योता नहीं है')}</Text>
                        )}
                        <Text>
                          {expected} · {r.expected}　
                          <b>
                            {arrived} · {r.arrived}
                          </b>
                        </Text>
                        {r.extra > 0 && (
                          <Text>
                            {extra} · {r.extra}
                          </Text>
                        )}
                        {existing && (
                          <Text>
                            {t('Last saved by', 'Pichhli baar save kiya', 'अंतिम बार दर्ज किया')} · {stamp(existing)}
                          </Text>
                        )}
                        {queued ? (
                          <Text fw={700}>{pending}</Text>
                        ) : (
                          (r.invite || existing) && (
                            <Button
                              size="md"
                              variant={existing ? 'light' : 'filled'}
                              disabled={busy}
                              aria-label={label + ' · ' + g.name}
                              onClick={() =>
                                open({
                                  kind: 'record',
                                  name: g.name,
                                  id: g.id,
                                  capacity: Math.min(g.persons, 999),
                                  expected: r.expected,
                                  date,
                                  existing,
                                })
                              }
                            >
                              {label}
                            </Button>
                          )
                        )}
                      </Stack>
                    </Paper>
                  );
                })}
              </SimpleGrid>
              {results.length > limit && (
                <Button size="md" variant="light" onClick={() => setLimit(limit + 20)}>
                  {t('Show more', 'Aur dikhaayein', 'और दिखाएँ')}
                </Button>
              )}
            </>
          )}
        </>
      )}
      {draft && (
        <FormModal
          opened={isUnlocked}
          dirty
          title={draft.kind === 'dismiss' ? discard : draft.kind === 'retry' ? retry : draft.existing ? edit : record}
          submitting={board.saving}
          onClose={() => {
            if (!submitting.current) setDraft(undefined);
          }}
          error={error}
          onSubmit={submit}
          canSubmit={!error && (draft.kind !== 'record' || total !== null)}
          submitLabel={
            draft.kind === 'dismiss'
              ? t('Discard', 'Hataayein', 'हटाएँ')
              : draft.kind === 'retry'
                ? retry
                : total === 0
                  ? t('Reset to 0', '0 karein', 'शून्य करें')
                  : 'Save'
          }
          successMessage={
            draft.kind === 'dismiss'
              ? t('Pending change discarded', 'Pending badlaav hata diya', 'लंबित बदलाव हटा दिया')
              : t('Check-in saved', 'Ginti save ho gayi', 'गिनती सहेजी गई')
          }
        >
          <Text fw={700}>
            {draft.name} · {dayLabel(draft.date)}
          </Text>
          <Text>
            {arrived} · {draft.existing?.people ?? 0}
          </Text>
          {draft.existing && <Text>{stamp(draft.existing)}</Text>}
          {draft.kind === 'record' ? (
            <>
              <Text>
                {expected} · {draft.expected}
              </Text>
              <TextInput
                data-autofocus
                required
                size="lg"
                inputMode="numeric"
                label={t('Total here so far', 'Ab tak kul kitne aaye?', 'अब तक कुल कितने आए?')}
                description={t('Include everyone already checked in.', 'Jo pehle aa gaye unhe bhi ginein.', 'पहले आए लोगों को भी गिनें।')}
                placeholder={(draft.existing?.people ? '0–' : '1–') + draft.capacity}
                value={input}
                onChange={(e) => setInput(e.currentTarget.value)}
                error={
                  draft.existing && input.trim() === String(draft.existing.people)
                    ? t('Already recorded.', 'Ye ginti darj hai.', 'यह गिनती दर्ज है।')
                    : input && total === null
                      ? t('Enter a different whole number', 'Alag poori sankhya likhein', 'अलग पूर्ण संख्या लिखें') +
                        (draft.existing?.people ? ' · 0–' : ' · 1–') +
                        draft.capacity
                      : undefined
                }
              />
              {draft.existing && (
                <Text>{t('Enter 0 to undo check-in.', 'Check-in hataane ke liye 0 likhein.', 'आगमन हटाने के लिए 0 लिखें।')}</Text>
              )}
              {total !== null && (
                <Text role="status" fw={700}>
                  {arrived} · {draft.existing?.people ?? 0} → {total} {total > draft.expected ? ' · ' + extra : ''}
                </Text>
              )}
            </>
          ) : (
            <>
              <Text>
                {pending} · {draft.item.people}
              </Text>
              {draft.kind === 'dismiss' && (
                <Text>
                  {t(
                    'Only the unsent change on this device will be removed.',
                    'Sirf is device ka pending badlaav hatega.',
                    'सिर्फ़ इस डिवाइस का लंबित बदलाव हटेगा।',
                  )}
                </Text>
              )}
            </>
          )}
        </FormModal>
      )}
    </Stack>
  );
}
