import { useHinglish, useLanguage } from '../hooks/useLanguage';
// Shared replies are read and reviewed with a Cognito ID token; no AWS credentials enter the browser.
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';
import { planSharedReply } from '../lib/sharedReplyPlan';
import type { Invite } from '../lib/rsvp';
import { CognitoAuth } from 'amazon-cognito-identity-js';
import { useProfile } from '../hooks/useProfile';
import { collectionFor, filterReplies } from './replyFilters';
import { fetchAll } from '../lib/fetchAll';
import {
  NativeSelect,
  SimpleGrid,
  Checkbox,
  Alert,
  Button,
  Group,
  Paper,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';

import { cards, answers, type Item, ReplyDetails, repliesCsv } from './ReplyDetails';
import { UtsavLinks } from './UtsavLinks';
// The same Cognito client is used by other apps on this origin. Keep wedding tokens separate.
const storage = {
  async getItem(key: string) {
    return localStorage.getItem('wedding-rsvp.' + key);
  },
  async setItem(key: string, value: string) {
    localStorage.setItem('wedding-rsvp.' + key, value);
  },
  async removeItem(key: string) {
    localStorage.removeItem('wedding-rsvp.' + key);
  },
};
const auth = new CognitoAuth(
  { userPoolId: 'us-west-2_WMOgHf6cc', clientId: '1kb3vbjtm4ppcme9g0hgt37fhk', tokenStorage: storage },
  undefined,
  false,
);
const endpoint = import.meta.env.VITE_CORE_DB_URL as string | undefined;
const token = async () => {
  const session = await auth.fetchAuthSession();
  if (!session.tokens?.idToken) throw Error('Sign in to review replies');
  if (session.tokens.idToken.payload['custom:tenantId'] !== 'wedding')
    throw Error('This account is not configured for wedding replies');
  return session.tokens.idToken.toString();
};
export function SharedReplies({
  unlocked,
  guests,
  invites,
  onApplied,
}: {
  unlocked: boolean;
  guests: { id: string; name: string; persons: number }[];
  invites: Invite[];
  onApplied: () => void;
}) {
  const { t } = useLanguage();
  const say = useHinglish();
  const couple = useProfile().profile?.role === 'couple';
  const [travel, setTravel] = useState<Record<string, boolean>>({});
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<string | null>('newest');
  const [side, setSide] = useState('all');
  const [day, setDay] = useState('all');
  const [state, setState] = useState('all');
  const [card, setCard] = useState('all');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<Record<string, string | null>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [rows, setRows] = useState<Item[]>([]),
    [error, setError] = useState(''),
    [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [signed, setSigned] = useState(false),
    [challenge, setChallenge] = useState(false),
    [newPassword, setNewPassword] = useState('');
  async function request(path: string, init: RequestInit = {}) {
    if (!endpoint) throw Error('Core services URL is not configured');
    const r = await fetch(endpoint.replace(/\/$/, '') + path, {
      ...init,
      headers: { Authorization: await token(), 'Content-Type': 'application/json' },
    });
    if (!r.ok) throw Error('Could not access replies');
    return r.status === 204 ? null : r.json();
  }
  async function load() {
    setLoading(true);
    try {
      async function list<T>(collection: string): Promise<T[]> {
        let all: T[] = [],
          cursor = '';
        do {
          const data = await request(
            '/collections/' + collection + '/items?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
          );
          all = all.concat(data.items);
          cursor = data.nextCursor || '';
        } while (cursor);
        return all;
      }
      const [wedding, reception] = await Promise.allSettled([list<Item>('wedding-rsvp'), list<Item>('reception-rsvp')]);
      const errors: string[] = [];
      const replies: Item[] = [];
      if (wedding.status === 'fulfilled') {
        const result = await fetchAll((from, to) =>
          supabase.from('reply_receipts').select('reply_id,guest_id').order('reply_id').range(from, to),
        );
        if (result.error)
          errors.push(
            say(
              'Could not verify applied replies. Refresh to see wedding replies.',
              'Lagaaye hue jawaab check nahi hue. Shaadi ke jawaab ke liye refresh karein.',
            ),
          );
        else {
          setReceipts(Object.fromEntries((result.data ?? []).map((x) => [x.reply_id, x.guest_id])));
          replies.push(...wedding.value);
        }
      } else
        errors.push(
          say(
            'Wedding replies unavailable. Refresh or sign in again.',
            'Shaadi ke jawaab nahi mile. Refresh karein ya phir sign in karein.',
          ),
        );
      if (reception.status === 'fulfilled') replies.push(...reception.value);
      else
        errors.push(
          say(
            'Kolkata replies unavailable. Refresh or sign in again.',
            'Kolkata ke jawaab nahi mile. Refresh karein ya phir sign in karein.',
          ),
        );
      setRows(replies);
      setError(errors.join(' '));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const loadSavedSession = useEffectEvent(load);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const session = await auth.fetchAuthSession();
        if (active && session.tokens?.idToken?.payload['custom:tenantId'] === 'wedding') {
          setSigned(true);
          await loadSavedSession();
        }
      } catch {
        /* No usable saved session: show the sign-in form. */
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  async function signIn() {
    try {
      const result = await auth.signIn({ username, password });
      if (!result.isSignedIn) {
        if (
          result.nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' &&
          !result.nextStep.missingAttributes?.length
        ) {
          setPassword('');
          setChallenge(true);
          setError('');
          return;
        }
        throw Error('Additional account setup is required: ' + result.nextStep.signInStep);
      }
      await token();
      setPassword('');
      setSigned(true);
      await load();
    } catch (e) {
      setPassword('');
      const err = e as { name?: string; message?: string };
      const known = [
        'NotAuthorizedException',
        'UserNotFoundException',
        'PasswordResetRequiredException',
        'TooManyRequestsException',
        'NetworkError',
        'UserAlreadyAuthenticatedException',
        'InvalidParameterException',
        'SignInException',
        'EmptySignInPassword',
        'TypeError',
        'Error',
      ];
      setError(
        err.message?.startsWith('Additional account setup')
          ? err.message
          : known.includes(err.name || '')
            ? 'Sign-in failed: ' + err.name
            : say(
                'Sign-in failed. Please check the username, password and connection.',
                'Sign in nahi hua. Naam, password aur internet check karein.',
              ),
      );
    }
  }
  async function completeFirstLogin() {
    try {
      const result = await auth.confirmSignIn({ challengeResponse: newPassword });
      setNewPassword('');
      if (!result.isSignedIn) throw Error();
      await token();
      setChallenge(false);
      setSigned(true);
      await load();
    } catch {
      setNewPassword('');
      setError(say('Password change failed or more account setup is required.', 'Password nahi badla. Account ki settings dekhein.'));
    }
  }
  const visible = useMemo(
    () =>
      filterReplies(rows, side, day, state, card, search).sort((a, b) =>
        sort === 'name'
          ? a.data.name.localeCompare(b.data.name)
          : sort === 'count'
            ? b.data.headcount - a.data.headcount
            : sort === 'version'
              ? a.data.card.localeCompare(b.data.card)
              : b.createdAt.localeCompare(a.createdAt),
      ),
    [rows, side, day, state, card, search, sort],
  );
  const people = visible.reduce((n, r) => n + (r.data.answer === 'no' ? 0 : r.data.headcount), 0);
  const waiting = visible.filter((r) => r.data.status !== 'reviewed').length;
  function noteKey(row: Item) {
    return collectionFor(row) + ':' + row.id;
  }
  function exportReplies() {
    const url = URL.createObjectURL(new Blob([repliesCsv(visible, guests)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shared-invitation-replies.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function saveNote(row: Item) {
    setBusy(row.id);
    try {
      await request('/collections/' + collectionFor(row) + '/items/' + encodeURIComponent(row.id), {
        method: 'PUT',
        body: JSON.stringify({ ...row.data, note: notes[noteKey(row)] ?? row.data.note ?? '' }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function applyShared(row: Item) {
    const { card, answer } = row.data;
    if (card === 'reception' || answer === 'yes') return;
    const household = guests.find((g) => g.id === (receipts[row.id] ?? (row.id in matches ? matches[row.id] : row.data.householdId)));
    if (!household) {
      setError(say('Choose a household first.', 'Pehle parivaar chunein.'));
      return;
    }
    const current = invites.filter((i) => i.guest_id === household.id);
    let plan: ReturnType<typeof planSharedReply>;
    try {
      plan = receipts[row.id] ? [] : planSharedReply({ card, answer, headcount: row.data.headcount }, household.persons, current);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const done = !!receipts[row.id];
    const includeTravel = !done && couple && travel[row.id] && row.data.answer !== 'no' && row.data.arrivalDate;
    const updates = plan.map((change) => {
      const old = current.find((i) => i.id === change.id)!;
      return { ...change, beforeComing: old.coming, beforeMaybe: old.maybe, beforeDeclined: old.declined };
    });
    const changes = updates
      .map(
        (r) =>
          r.event_date +
          ': ' +
          r.beforeComing +
          say(' coming, ', ' haan, ') +
          r.beforeMaybe +
          say(' maybe, ', ' shaayad, ') +
          r.beforeDeclined +
          say(' declined → ', ' nahi → ') +
          r.coming +
          say(' coming, 0 maybe, ', ' haan, 0 shaayad, ') +
          r.declined +
          say(' declined', ' nahi'),
      )
      .join('; ');
    const ok = await confirmDanger({
      title: done
        ? say('Finish review for ', 'Inka review poora karein · ') + household.name + '?'
        : say('Apply reply to ', 'Inka jawaab lagaayein · ') + household.name + '?',
      message: done
        ? say('Already applied. Only the review status will be retried.', 'Ginti badal chuki hai. Ab sirf review poora hoga.')
        : changes +
          '. ' +
          (includeTravel
            ? say('Add transport arrival ', 'Gaadi mein aane ka samay jodein · ') +
              includeTravel +
              ' ' +
              (row.data.arrivalTime || '') +
              say('. Hotel dates stay unchanged.', '. Hotel ki tareekhein nahi badlengi.')
            : say('Attendance only.', 'Sirf ginti badlegi.')) +
          say(' Check for duplicates before applying.', ' Pehle dekh lein ki jawaab do baar nahi aaya.'),
      confirmLabel: done ? say('Finish review', 'Review poora karein') : say('Apply reply', 'Jawaab lagaayein'),
      confirmColor: 'teal',
    });
    if (!ok) return;
    setBusy(row.id);
    try {
      if (!done) {
        const { error: dbError } = await supabase.rpc('apply_shared_reply', {
          p_reply: row.id,
          p_guest: household.id,
          p_size: household.persons,
          p_rows: updates,
          p_arrival: includeTravel || null,
          p_time: includeTravel ? row.data.arrivalTime || null : null,
        });
        if (dbError) throw new Error(dbError.message);
        setReceipts((old) => ({ ...old, [row.id]: household.id }));
      }
      onApplied();
      try {
        await request('/collections/' + collectionFor(row) + '/items/' + encodeURIComponent(row.id), {
          method: 'PUT',
          body: JSON.stringify({
            ...row.data,
            householdId: household.id,
            note: notes[noteKey(row)] ?? row.data.note ?? '',
            status: 'reviewed',
          }),
        });
      } catch {
        throw new Error(
          say(
            'Attendance was saved, but the reply could not be marked reviewed. Finish review to retry without changing attendance.',
            'Ginti save ho gayi. Review poora nahi hua. Ginti badle bina phir se review poora karein.',
          ),
        );
      }
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function review(row: Item) {
    setBusy(row.id);
    try {
      await request('/collections/' + collectionFor(row) + '/items/' + encodeURIComponent(row.id), {
        method: 'PUT',
        body: JSON.stringify({
          ...row.data,
          note: notes[noteKey(row)] ?? row.data.note ?? '',
          status: row.data.status === 'reviewed' ? 'new' : 'reviewed',
        }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        <Title order={4}>{t('Shared invitations', 'Shared nyote', 'साझा न्योते')}</Title>
        <Text size="sm">
          {t(
            'Anyone with a link can reply. Check for duplicates and update the guest list manually.',
            'Ek parivaar se do jawaab aa sakte hain. List badalne se pehle naam aur ginti mila lein.',
            'एक परिवार से दो जवाब आ सकते हैं। सूची बदलने से पहले नाम और गिनती मिला लें।',
          )}
        </Text>
        <UtsavLinks />
        {!signed ? (
          challenge ? (
            <>
              <Text size="sm">
                {t(
                  'Choose a new password to finish your first sign-in.',
                  'Pehli baar sign in ke liye naya password chunein.',
                  'पहली बार साइन इन करने के लिए नया पासवर्ड चुनें।',
                )}
              </Text>
              <PasswordInput
                label={t('New password', 'Naya password', 'नया पासवर्ड')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.currentTarget.value)}
                autoComplete="new-password"
              />
              <Button onClick={() => void completeFirstLogin()}>
                {t('Set password and sign in', 'Password set karke sign in karein', 'पासवर्ड बनाकर साइन इन करें')}
              </Button>
            </>
          ) : (
            <>
              <TextInput
                label={t('Core services username', 'Core services ka username', 'Core services का यूज़रनेम')}
                value={username}
                onChange={(e) => setUsername(e.currentTarget.value)}
                autoComplete="username"
              />
              <PasswordInput
                label={t('Core services password', 'Core services ka password', 'Core services का पासवर्ड')}
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                autoComplete="current-password"
              />
              <Button onClick={() => void signIn()}>
                {t('Sign in to review', 'Jawaab dekhne ke liye sign in karein', 'जवाब देखने के लिए साइन इन करें')}
              </Button>
            </>
          )
        ) : (
          <>
            <Group>
              <Text>
                {waiting} {say('awaiting review', 'jawaab dekhne baaki hain')}
              </Text>
              <Button variant="subtle" loading={loading} disabled={!!busy} onClick={() => void load()}>
                {t('Refresh', 'Phir load karein', 'फिर लोड करें')}
              </Button>
              <Button
                variant="subtle"
                disabled={loading || !!busy}
                onClick={() => {
                  void auth.signOut();
                  setRows([]);
                  setNotes({});
                  setMatches({});
                  setSearch('');
                  setTravel({});
                  setPassword('');
                  setError('');
                  setReceipts({});
                  setSigned(false);
                }}
              >
                {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
              </Button>
            </Group>
            <SimpleGrid cols={{ base: 1, xs: 2 }}>
              <NativeSelect
                label={say('Family', 'Kiski taraf')}
                value={side}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  setSide(v);
                  if (day === '26' && v !== 'paridhi') setDay('all');
                }}
                data={[
                  { value: 'all', label: say('Both sides', 'Dono taraf') },
                  { value: 'paridhi', label: 'Paridhi' },
                  { value: 'pranjal', label: 'Pranjal' },
                ]}
              />
              <NativeSelect
                label={say('Event', 'Din aur jagah')}
                value={day}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  setDay(v);
                  setCard('all');
                  if (v === '26') setSide('paridhi');
                }}
                data={[
                  { value: 'all', label: say('All dates', 'Sabhi din') },
                  { value: '14', label: '14 Feb · Tilak, Mehndi, Sangeet' },
                  { value: '15', label: say('15 Feb · Holi and wedding', '15 Feb · Holi aur shaadi') },
                  { value: '26', label: '26 Feb · Kolkata' },
                ]}
              />
              <NativeSelect
                label={say('Status', 'Jawaab')}
                value={state}
                onChange={(e) => setState(e.currentTarget.value)}
                data={[
                  { value: 'all', label: say('All replies', 'Sabhi jawaab') },
                  { value: 'coming', label: say('Coming', 'Aayenge') },
                  { value: 'declined', label: say('Declined', 'Nahi aayenge') },
                  { value: 'new', label: say('To review', 'Dekhna hai') },
                  { value: 'reviewed', label: say('Reviewed', 'Dekh liya') },
                ]}
              />
              {day !== '26' && (
                <NativeSelect
                  label={say('Invitation', 'Nyota')}
                  value={card}
                  onChange={(e) => setCard(e.currentTarget.value)}
                  data={[
                    { value: 'all', label: say('All invites', 'Sabhi nyote') },
                    { value: 'both', label: say('Both days', 'Dono din') },
                    { value: '15feb', label: say('Holi onwards', 'Holi se') },
                    { value: 'baraat', label: say('Evening', 'Shaam') },
                  ]}
                />
              )}
            </SimpleGrid>
            <Text aria-live="polite">
              {visible.length} {say('replies', 'jawaab')} · {people} {say('attending', 'log aayenge')}
            </Text>
            <Text size="sm" c="dimmed">
              {say(
                'Totals include duplicate submissions. Declines appear on invited dates. Reviewing alone does not change attendance. Kolkata replies are for review only.',
                'Ek hi jawaab do baar bhi gina ja sakta hai. Mana karne waale nyote ke din dikhenge. Sirf dekhne se ginti nahi badlegi. Kolkata ke jawaab sirf dekhne ke liye hain.',
              )}
            </Text>
            <SimpleGrid cols={{ base: 1, xs: 2 }}>
              <TextInput
                placeholder={say('Name, phone or note', 'Naam, phone ya note')}
                label={t('Search replies', 'Jawaab dhoondhein', 'जवाब खोजें')}
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
              />
              <Select
                label={t('Sort by', 'Kram chunein', 'क्रम चुनें')}
                value={sort}
                onChange={setSort}
                data={[
                  { value: 'newest', label: say('Newest', 'Sabse naye pehle') },
                  { value: 'name', label: say('Name', 'Naam') },
                  { value: 'count', label: say('People', 'Log') },
                  { value: 'version', label: say('Invitation', 'Nyota') },
                ]}
              />
            </SimpleGrid>
            <Group>
              <Button size="xs" variant="light" onClick={exportReplies}>
                {t('Export CSV', 'CSV download karein', 'CSV डाउनलोड करें')}
              </Button>
              <Button component={Link} to="/rooms" size="xs" variant="light">
                {t('Plan rooms', 'Kamre dekhein', 'कमरे देखें')}
              </Button>
              <Button component={Link} to="/transport" size="xs" variant="light">
                {t('Plan transport', 'Gaadi dekhein', 'गाड़ी देखें')}
              </Button>
            </Group>
            {!visible.length && (
              <Text role="status">
                {loading ? say('Loading replies…', 'Jawaab aa rahe hain…') : say('No matching replies', 'Koi jawaab nahi mila')}
              </Text>
            )}
            {visible.map((r) => (
              <Paper key={noteKey(r)} withBorder p="sm" style={{ overflowWrap: 'anywhere' }}>
                <Stack gap="xs">
                  <Group justify="space-between">
                    <Text tt="capitalize">
                      {r.data.order} · {r.data.card === 'reception' ? 'Kolkata' : 'Rewari'}
                    </Text>
                    <Text fw={600}>
                      {r.data.status === 'reviewed' ? say('Reviewed', 'Dekh liya') : say('To review', 'Dekhna hai')}
                    </Text>
                  </Group>
                  <Text fw={600}>
                    {r.data.name} ·{' '}
                    {say(
                      answers[r.data.answer],
                      { yes: '26 Feb', both: 'Dono din', '14': '14 Feb', '15': '15 Feb', no: 'Nahi aayenge' }[r.data.answer],
                    )}{' '}
                    {r.data.answer !== 'no' && ' · ' + r.data.headcount + ' ' + say('attending', 'log aayenge')}
                  </Text>
                  <Text size="sm">
                    {r.data.card === 'baraat'
                      ? r.data.order === 'paridhi'
                        ? say('Varmala onwards', 'Varmala se')
                        : say('Baraat onwards', 'Baraat se')
                      : cards[r.data.card]}{' '}
                    · {new Date(r.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
                  </Text>
                  <Text size="sm">
                    <ReplyDetails data={r.data} />
                  </Text>
                  {r.data.phone && (
                    <Button component="a" variant="light" mih={44} href={'tel:' + r.data.phone.replace(/[^+0-9]/g, '')}>
                      {say('Call', 'Phone karein')} {r.data.phone}
                    </Button>
                  )}
                  {r.data.note && <Text>{r.data.note}</Text>}
                  {unlocked && (
                    <>
                      {r.data.card !== 'reception' && r.data.answer !== 'yes' && (
                        <>
                          <Select
                            searchable
                            clearable
                            label={t('Match to a household', 'Parivaar se milaayein', 'परिवार से मिलाएँ')}
                            placeholder={t('Choose a household', 'Parivaar chunein', 'परिवार चुनें')}
                            disabled={!!receipts[r.id]}
                            value={receipts[r.id] ?? (r.id in matches ? matches[r.id] : (r.data.householdId ?? null))}
                            onChange={(v) => setMatches({ ...matches, [r.id]: v })}
                            data={guests.map((g) => ({ value: g.id, label: `${g.name} · ${g.persons} ${say('people', 'log')}` }))}
                          />
                          {receipts[r.id] ? (
                            <Text size="sm" c="teal">
                              {t('Attendance already applied', 'Ginti update ho chuki hai', 'गिनती अपडेट हो चुकी है')}
                            </Text>
                          ) : couple && r.data.arrivalDate && r.data.answer !== 'no' ? (
                            <Checkbox
                              label={t(
                                'Also add arrival to Transport',
                                'Gaadi mein aane ka samay bhi jodein',
                                'गाड़ी में आने का समय भी जोड़ें',
                              )}
                              checked={!!travel[r.id]}
                              onChange={(e) => setTravel({ ...travel, [r.id]: e.currentTarget.checked })}
                            />
                          ) : null}
                          {rows.some(
                            (other) =>
                              collectionFor(other) === collectionFor(r) &&
                              other.id !== r.id &&
                              ((r.data.phone && other.data.phone === r.data.phone) ||
                                other.data.name.trim().toLowerCase() === r.data.name.trim().toLowerCase()),
                          ) && (
                            <Text c="orange" size="sm">
                              {t(
                                'Possible duplicate · compare replies before applying',
                                'Jawaab do baar aaya ho sakta hai. Pehle mila lein.',
                                'जवाब दो बार आया हो सकता है। पहले मिलाएँ।',
                              )}
                            </Text>
                          )}
                        </>
                      )}
                      <TextInput
                        label={t('Planning note', 'Note likhein', 'नोट लिखें')}
                        value={notes[noteKey(r)] ?? r.data.note ?? ''}
                        onChange={(e) => setNotes({ ...notes, [noteKey(r)]: e.currentTarget.value })}
                      />
                      <Group>
                        <Button size="md" variant="light" disabled={loading || !!busy} onClick={() => void saveNote(r)}>
                          {t('Save note', 'Note save karein', 'नोट सहेजें')}
                        </Button>
                        {r.data.card !== 'reception' && r.data.answer !== 'yes' && (
                          <Button
                            size="md"
                            disabled={loading || !!busy || r.data.status === 'reviewed'}
                            onClick={() => void applyShared(r)}
                          >
                            {r.data.status === 'reviewed'
                              ? say('Reviewed', 'Dekh liya')
                              : receipts[r.id]
                                ? t('Finish review', 'Review poora karein', 'समीक्षा पूरी करें')
                                : t('Apply to household', 'Ginti update karein', 'गिनती अपडेट करें')}
                          </Button>
                        )}
                        <Button size="md" variant="subtle" disabled={loading || !!busy} onClick={() => void review(r)}>
                          {r.data.status === 'reviewed'
                            ? t('Reopen', 'Phir kholein', 'फिर खोलें')
                            : t('Mark reviewed', 'Dekh liya', 'देख लिया')}
                        </Button>
                      </Group>
                    </>
                  )}
                </Stack>
              </Paper>
            ))}
          </>
        )}
      </Stack>
    </Paper>
  );
}
