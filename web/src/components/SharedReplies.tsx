// Shared replies are read and reviewed with a Cognito ID token; no AWS credentials enter the browser.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';
import { planSharedReply } from '../lib/sharedReplyPlan';
import type { Invite } from '../lib/rsvp';
import { CognitoAuth } from 'amazon-cognito-identity-js';
import {
  Alert,
  Badge,
  SegmentedControl,
  SimpleGrid,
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

import { cards, answers, type Item, repliesCsv } from './ReplyDetails';
import { collectionFor, filterReplies } from './replyFilters';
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
  {
    userPoolId: 'us-west-2_WMOgHf6cc',
    clientId: '1kb3vbjtm4ppcme9g0hgt37fhk',
    tokenStorage: storage,
  },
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
  const [sort, setSort] = useState<string | null>('newest');
  const [side, setSide] = useState('all'),
    [day, setDay] = useState('all'),
    [state, setState] = useState('all'),
    [card, setCard] = useState('all');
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
      headers: {
        Authorization: await token(),
        'Content-Type': 'application/json',
      },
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
            '/collections/' +
              collection +
              '/items?limit=100' +
              (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
          );
          all = all.concat(data.items);
          cursor = data.nextCursor || '';
        } while (cursor);
        return all;
      }
      const results = await Promise.allSettled([
        list<Item>('wedding-rsvp'),
        list<Item>('reception-rsvp'),
      ]);
      setRows(
        results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
      );
      setError(
        results
          .map((r, i) =>
            r.status === 'rejected'
              ? (i ? 'Kolkata' : 'Wedding') +
                ' replies unavailable. Refresh or sign in again.'
              : '',
          )
          .filter(Boolean)
          .join(' '),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const session = await auth.fetchAuthSession();
        if (
          active &&
          session.tokens?.idToken?.payload['custom:tenantId'] === 'wedding'
        ) {
          setSigned(true);
          await load();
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
          result.nextStep.signInStep ===
            'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED' &&
          !result.nextStep.missingAttributes?.length
        ) {
          setPassword('');
          setChallenge(true);
          setError('');
          return;
        }
        throw Error(
          'Additional account setup is required: ' + result.nextStep.signInStep,
        );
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
            : 'Sign-in failed. Please check the username, password and connection.',
      );
    }
  }
  async function completeFirstLogin() {
    try {
      const result = await auth.confirmSignIn({
        challengeResponse: newPassword,
      });
      setNewPassword('');
      if (!result.isSignedIn) throw Error();
      await token();
      setChallenge(false);
      setSigned(true);
      await load();
    } catch {
      setNewPassword('');
      setError('Password change failed or more account setup is required.');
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
  const people = visible.reduce((n, r) => n + r.data.headcount, 0);
  function exportReplies() {
    const url = URL.createObjectURL(
      new Blob([repliesCsv(visible, guests)], {
        type: 'text/csv;charset=utf-8',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shared-invitation-replies.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function saveNote(row: Item) {
    setBusy(row.id);
    try {
      await request(
        '/collections/' +
          collectionFor(row) +
          '/items/' +
          encodeURIComponent(row.id),
        {
          method: 'PUT',
          body: JSON.stringify({
            ...row.data,
            note: notes[row.id] ?? row.data.note ?? '',
          }),
        },
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function applyShared(row: Item) {
    if (row.data.card === 'reception' || row.data.answer === 'yes') return;
    const household = guests.find(
      (g) => g.id === (matches[row.id] ?? row.data.householdId),
    );
    if (!household) {
      setError('Choose a household first.');
      return;
    }
    const current = invites.filter((i) => i.guest_id === household.id);
    let plan: ReturnType<typeof planSharedReply>;
    try {
      plan = planSharedReply(
        {
          card: row.data.card,
          answer: row.data.answer,
          headcount: row.data.headcount,
        },
        household.persons,
        current,
      );
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const changes = plan
      .map((r) => `${r.event_date}: ${r.coming} coming, ${r.declined} declined`)
      .join('; ');
    const ok = await confirmDanger({
      title: `Apply reply to ${household.name}?`,
      message: `This replaces the attendance counts for this household. ${changes}. Any unaccounted household members remain unanswered. Check for duplicate replies first.`,
      confirmLabel: 'Apply reply',
      confirmColor: 'teal',
    });
    if (!ok) return;
    setBusy(row.id);
    try {
      // One upsert request updates all affected days together. Preserve every existing invitation field.
      const updates = plan.map((change) => {
        const original = current.find((i) => i.id === change.id)!;
        return {
          id: original.id,
          guest_id: original.guest_id,
          event_date: original.event_date,
          part: original.part ?? 'full',
          coming: change.coming,
          maybe: change.maybe,
          declined: change.declined,
        };
      });
      const { error: dbError } = await supabase
        .from('guest_rsvps')
        .upsert(updates, { onConflict: 'guest_id,event_date' });
      if (dbError) throw new Error(dbError.message);
      onApplied();
      try {
        await request(
          '/collections/' +
            collectionFor(row) +
            '/items/' +
            encodeURIComponent(row.id),
          {
            method: 'PUT',
            body: JSON.stringify({
              ...row.data,
              householdId: household.id,
              note: notes[row.id] ?? row.data.note ?? '',
              status: 'reviewed',
            }),
          },
        );
      } catch {
        throw new Error(
          'Attendance was saved, but the reply could not be marked reviewed. Refresh before retrying.',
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
      await request(
        '/collections/' +
          collectionFor(row) +
          '/items/' +
          encodeURIComponent(row.id),
        {
          method: 'PUT',
          body: JSON.stringify({
            ...row.data,
            note: notes[row.id] ?? row.data.note ?? '',
            status: row.data.status === 'reviewed' ? 'new' : 'reviewed',
          }),
        },
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Paper withBorder p="sm" style={{ minWidth: 0 }}>
      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={4}>RSVP inbox</Title>
          {signed && (
            <Button
              variant="light"
              loading={loading}
              disabled={!!busy}
              onClick={() => void load()}
            >
              Refresh
            </Button>
          )}
        </Group>
        <UtsavLinks />
        {error && <Alert color="red">{error}</Alert>}
        {!signed ? (
          challenge ? (
            <>
              <Text size="sm">
                Choose a new password to finish your first sign-in.
              </Text>
              <PasswordInput
                label="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.currentTarget.value)}
                autoComplete="new-password"
              />
              <Button onClick={() => void completeFirstLogin()}>
                Set password and sign in
              </Button>
            </>
          ) : (
            <>
              <TextInput
                label="Core services username"
                value={username}
                onChange={(e) => setUsername(e.currentTarget.value)}
                autoComplete="username"
              />
              <PasswordInput
                label="Core services password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                autoComplete="current-password"
              />
              <Button onClick={() => void signIn()}>Sign in to review</Button>
            </>
          )
        ) : (
          <>
            <SegmentedControl
              fullWidth
              aria-label="Family"
              value={side}
              onChange={(v) => {
                setSide(v);
                if (v !== 'paridhi' && day === '26') setDay('all');
              }}
              data={[
                { value: 'all', label: 'Both sides' },
                { value: 'paridhi', label: 'Paridhi' },
                { value: 'pranjal', label: 'Pranjal' },
              ]}
            />
            <SegmentedControl
              fullWidth
              size="xs"
              aria-label="Event"
              value={day}
              onChange={(v) => {
                setDay(v);
                setCard('all');
                if (v === '26') setSide('paridhi');
              }}
              data={[
                { value: 'all', label: 'All dates' },
                { value: '14', label: '14 Feb' },
                { value: '15', label: '15 Feb' },
                { value: '26', label: 'Kolkata' },
              ]}
            />
            <Text size="sm" fw={600}>
              {
                {
                  all: 'All events',
                  14: 'Tilak, Mehndi & Sangeet',
                  15: 'Phoolon ki Holi & wedding',
                  26: '26 Feb · Calcutta Rowing Club',
                }[day]
              }
            </Text>
            <TextInput
              aria-label="Search replies"
              placeholder="Search name, phone or note"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
            <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="xs">
              <Select
                label="Response"
                allowDeselect={false}
                data={[
                  'All replies',
                  'Coming',
                  'Declined',
                  'To review',
                  'Reviewed',
                ].map((label, i) => ({
                  label,
                  value: ['all', 'coming', 'declined', 'new', 'reviewed'][i],
                }))}
                value={state}
                onChange={(v) => setState(v || 'all')}
              />
              <Select
                label="Sort by"
                allowDeselect={false}
                value={sort}
                onChange={setSort}
                data={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'name', label: 'Name' },
                  { value: 'count', label: 'People' },
                  { value: 'version', label: 'Invitation' },
                ]}
              />
              {day !== '26' && (
                <Select
                  label="Invitation"
                  allowDeselect={false}
                  value={card}
                  onChange={(v) => setCard(v || 'all')}
                  data={[
                    { value: 'all', label: 'All invites' },
                    { value: 'both', label: 'Both days' },
                    { value: '15feb', label: 'Holi onwards' },
                    { value: 'baraat', label: 'Evening' },
                  ]}
                />
              )}
            </SimpleGrid>
            <SimpleGrid cols={3} spacing={6}>
              {['Replies', 'Attending', 'To review'].map((label, i) => (
                <Paper
                  key={label}
                  bg="var(--mantine-primary-color-light)"
                  radius="md"
                  p="xs"
                >
                  <Text fw={700} size="xl">
                    {
                      [
                        visible.length,
                        people,
                        visible.filter((r) => r.data.status !== 'reviewed')
                          .length,
                      ][i]
                    }
                  </Text>
                  <Text size="xs">{label}</Text>
                </Paper>
              ))}
            </SimpleGrid>
            <Text size="xs" c="dimmed">
              Filtered replies may include duplicates. Dates show attendance by
              day, or invited dates for declines. Review alone leaves household
              counts unchanged.
            </Text>
            {!unlocked && (
              <Text size="sm">
                Unlock editing to add notes, review or apply replies.
              </Text>
            )}
            {!visible.length && (
              <Text ta="center" py="lg">
                {loading
                  ? 'Loading replies…'
                  : error
                    ? 'No replies available in this view.'
                    : 'No matching replies'}
              </Text>
            )}
            {visible.map((r) => {
              const d = r.data,
                reception = d.card === 'reception',
                phone = d.phone?.replace(/[^+0-9]/g, '');
              const match =
                matches[r.id] === undefined ? d.householdId : matches[r.id];
              return (
                <Paper
                  key={r.id}
                  withBorder
                  radius="md"
                  p="sm"
                  style={{
                    overflowWrap: 'anywhere',
                    borderInlineStart:
                      '4px solid var(--mantine-color-' +
                      (d.answer === 'no'
                        ? 'gray'
                        : reception
                          ? 'grape'
                          : 'teal') +
                      '-5)',
                  }}
                >
                  <Stack gap="xs">
                    <Group justify="space-between" gap={4}>
                      <Text size="xs" fw={700} tt="uppercase">
                        {d.order} · {reception ? 'Kolkata' : 'Rewari'}
                      </Text>
                      <Badge
                        variant="light"
                        color={d.status === 'reviewed' ? 'gray' : 'orange'}
                      >
                        {d.status === 'reviewed' ? 'Reviewed' : 'To review'}
                      </Badge>
                    </Group>
                    <Group justify="space-between">
                      <Text fw={700} size="lg" flex={1}>
                        {d.name}
                      </Text>
                      <Text fw={700} c={d.answer === 'no' ? 'dimmed' : 'teal'}>
                        {d.answer === 'no'
                          ? 'Declined'
                          : d.headcount + ' attending'}
                      </Text>
                    </Group>
                    <Text size="sm">
                      {d.answer !== 'no' && answers[d.answer] + ' · '}
                      {d.card === 'baraat' && d.order === 'paridhi'
                        ? 'Varmala onwards'
                        : cards[d.card]}{' '}
                      invite
                    </Text>
                    {(d.arrivalDate || d.arrivalTime) && (
                      <Text size="sm">
                        Arrival · {d.arrivalDate} {d.arrivalTime} IST
                      </Text>
                    )}
                    <Text size="xs" c="dimmed">
                      {new Date(r.createdAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}{' '}
                      IST
                    </Text>
                    {phone && (
                      <Button
                        component="a"
                        href={'tel:' + phone}
                        variant="light"
                        h={44}
                      >
                        Call {d.phone}
                      </Button>
                    )}
                    {d.note && <Text size="sm">{d.note}</Text>}
                    {unlocked && (
                      <>
                        <Group grow gap="xs">
                          <Button
                            h={44}
                            variant="light"
                            disabled={!!busy || loading}
                            onClick={() => void review(r)}
                          >
                            {d.status === 'reviewed'
                              ? 'Reopen'
                              : 'Mark reviewed'}
                          </Button>
                        </Group>
                        <details>
                          <summary
                            style={{ cursor: 'pointer', paddingBlock: 10 }}
                          >
                            {reception
                              ? 'Planning note'
                              : 'Match household & notes'}
                          </summary>
                          <Stack gap="xs">
                            <TextInput
                              label="Planning note"
                              value={notes[r.id] ?? d.note ?? ''}
                              onChange={(e) =>
                                setNotes({
                                  ...notes,
                                  [r.id]: e.currentTarget.value,
                                })
                              }
                            />
                            <Button
                              variant="default"
                              h={44}
                              disabled={
                                !!busy ||
                                loading ||
                                notes[r.id] === undefined ||
                                notes[r.id] === d.note
                              }
                              onClick={() => void saveNote(r)}
                            >
                              Save note
                            </Button>
                            {!reception && (
                              <>
                                <Select
                                  searchable
                                  clearable
                                  label="Match to a household"
                                  placeholder="Choose a household"
                                  value={match ?? null}
                                  onChange={(v) =>
                                    setMatches({ ...matches, [r.id]: v })
                                  }
                                  data={guests.map((g) => ({
                                    value: g.id,
                                    label:
                                      g.name + ' · ' + g.persons + ' people',
                                  }))}
                                />
                                <Button
                                  h={44}
                                  disabled={!match || !!busy || loading}
                                  onClick={() => void applyShared(r)}
                                >
                                  Apply to household
                                </Button>
                              </>
                            )}
                          </Stack>
                        </details>
                      </>
                    )}
                  </Stack>
                </Paper>
              );
            })}
            <Group gap="xs">
              <Button
                variant="light"
                disabled={!visible.length}
                onClick={exportReplies}
              >
                Export CSV
              </Button>
              <Button component={Link} to="/guests?tab=rooms" variant="light">
                Plan rooms
              </Button>
              <Button component={Link} to="/week?tab=transport" variant="light">
                Plan transport
              </Button>
              <Button
                variant="subtle"
                disabled={!!busy || loading}
                onClick={() => {
                  void auth.signOut();
                  setRows([]);
                  setNotes({});
                  setMatches({});
                  setSearch('');
                  setSigned(false);
                }}
              >
                Sign out
              </Button>
            </Group>
          </>
        )}
      </Stack>
    </Paper>
  );
}
