import { useLanguage } from '../hooks/useLanguage';
// Shared replies are read and reviewed with a Cognito ID token; no AWS credentials enter the browser.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';
import { planSharedReply } from '../lib/sharedReplyPlan';
import type { Invite } from '../lib/rsvp';
import { CognitoAuth } from 'amazon-cognito-identity-js';
import { useProfile } from '../hooks/useProfile';
import { Checkbox, Alert, Button, Group, Paper, PasswordInput, Select, Stack, Text, TextInput, Title } from '@mantine/core';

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
  const couple = useProfile().profile?.role === 'couple';
  const [travel, setTravel] = useState<Record<string, boolean>>({});
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<string | null>('newest');
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<Record<string, string | null>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [rows, setRows] = useState<Item[]>([]),
    [error, setError] = useState(''),
    [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [signed, setSigned] = useState(false),
    [history, setHistory] = useState(false),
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
      const replies = await list<Item>('wedding-rsvp');
      const result = await supabase.from('reply_receipts').select('reply_id,guest_id');
      if (result.error) throw Error(result.error.message);
      setReceipts(Object.fromEntries(result.data.map((x) => [x.reply_id, x.guest_id])));
      setRows(replies.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const session = await auth.fetchAuthSession();
        if (active && session.tokens?.idToken?.payload['custom:tenantId'] === 'wedding') {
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
            : 'Sign-in failed. Please check the username, password and connection.',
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
      setError('Password change failed or more account setup is required.');
    }
  }
  const visible = useMemo(
    () =>
      rows
        .filter((r) => (history || r.data.status !== 'reviewed') && r.data.name.toLowerCase().includes(search.trim().toLowerCase()))
        .sort((a, b) =>
          sort === 'name'
            ? a.data.name.localeCompare(b.data.name)
            : sort === 'count'
              ? b.data.headcount - a.data.headcount
              : sort === 'version'
                ? a.data.card.localeCompare(b.data.card)
                : b.createdAt.localeCompare(a.createdAt),
        ),
    [rows, history, search, sort],
  );
  const activeRows = rows.filter((r) => !receipts[r.id] && r.data.status !== 'reviewed');
  const count14 = activeRows.reduce((n, r) => n + (['both', '14'].includes(r.data.answer) ? r.data.headcount : 0), 0);
  const count15 = activeRows.reduce((n, r) => n + (['both', '15'].includes(r.data.answer) ? r.data.headcount : 0), 0);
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
      await request('/collections/wedding-rsvp/items/' + encodeURIComponent(row.id), {
        method: 'PUT',
        body: JSON.stringify({ ...row.data, note: notes[row.id] ?? row.data.note ?? '' }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function applyShared(row: Item) {
    const household = guests.find((g) => g.id === (receipts[row.id] ?? (row.id in matches ? matches[row.id] : row.data.householdId)));
    if (!household) {
      setError('Choose a household first.');
      return;
    }
    const current = invites.filter((i) => i.guest_id === household.id);
    let plan: ReturnType<typeof planSharedReply>;
    try {
      plan = receipts[row.id] ? [] : planSharedReply(row.data, household.persons, current);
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
          ' coming, ' +
          r.beforeMaybe +
          ' maybe, ' +
          r.beforeDeclined +
          ' declined → ' +
          r.coming +
          ' coming, 0 maybe, ' +
          r.declined +
          ' declined',
      )
      .join('; ');
    const ok = await confirmDanger({
      title: done ? 'Finish review for ' + household.name + '?' : 'Apply reply to ' + household.name + '?',
      message: done
        ? 'Already applied. Only the review status will be retried.'
        : changes +
          '. ' +
          (includeTravel
            ? 'Add transport arrival ' + includeTravel + ' ' + (row.data.arrivalTime || '') + '. Hotel dates stay unchanged.'
            : 'Attendance only.') +
          ' Check for duplicates before applying.',
      confirmLabel: done ? 'Finish review' : 'Apply reply',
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
        await request('/collections/wedding-rsvp/items/' + encodeURIComponent(row.id), {
          method: 'PUT',
          body: JSON.stringify({
            ...row.data,
            householdId: household.id,
            note: notes[row.id] ?? row.data.note ?? '',
            status: 'reviewed',
          }),
        });
      } catch {
        throw new Error(
          'Attendance was saved, but the reply could not be marked reviewed. Finish review to retry without changing attendance.',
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
    try {
      await request('/collections/wedding-rsvp/items/' + encodeURIComponent(row.id), {
        method: 'PUT',
        body: JSON.stringify({ ...row.data, status: row.data.status === 'reviewed' ? 'new' : 'reviewed' }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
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
              <Text>{rows.filter((r) => r.data.status !== 'reviewed').length} awaiting review</Text>
              <Button variant="subtle" onClick={() => setHistory(!history)}>
                {history
                  ? t('Hide reviewed', 'Dekhe hue chhupaayein', 'देखे हुए छिपाएँ')
                  : t('Show reviewed', 'Dekhe hue dikhaayein', 'देखे हुए दिखाएँ')}
              </Button>
              <Button variant="subtle" onClick={() => void load()}>
                {t('Refresh', 'Phir load karein', 'फिर लोड करें')}
              </Button>
              <Button
                variant="subtle"
                onClick={() => {
                  void auth.signOut();
                  setRows([]);
                  setSigned(false);
                }}
              >
                {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
              </Button>
            </Group>
            {
              <>
                <Group>
                  <Text size="sm">
                    14 Feb: {count14} people · 15 Feb: {count15} people in unreviewed submissions
                  </Text>
                </Group>
                <Text size="xs" c="dimmed">
                  These are submission totals, not guest counts. Duplicate replies can be included. Apply a matched reply to update the
                  guest and room planning totals.
                </Text>
                <Group grow>
                  <TextInput
                    label={t('Search replies', 'Jawaab dhoondhein', 'जवाब खोजें')}
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                  />
                  <Select
                    label={t('Sort by', 'Kram chunein', 'क्रम चुनें')}
                    value={sort}
                    onChange={setSort}
                    data={[
                      { value: 'newest', label: 'Newest' },
                      { value: 'name', label: 'Name' },
                      { value: 'count', label: 'People' },
                      { value: 'version', label: 'Invitation' },
                    ]}
                  />
                </Group>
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
                {visible.map((r) => (
                  <Paper key={r.id} withBorder p="sm">
                    <Stack gap="xs">
                      <Text fw={600}>
                        {r.data.name} · {answers[r.data.answer]} · {r.data.headcount} attending
                      </Text>
                      <Text size="sm">
                        {r.data.card === 'baraat' && r.data.order === 'paridhi' ? 'Varmala onwards' : cards[r.data.card]} ·{' '}
                        {r.data.order} first · {new Date(r.createdAt).toLocaleString()}
                      </Text>
                      <Text size="sm">
                        <ReplyDetails data={r.data} />
                      </Text>
                      {unlocked && (
                        <>
                          <Select
                            searchable
                            clearable
                            label={t('Match to a household', 'Parivaar se milaayein', 'परिवार से मिलाएँ')}
                            placeholder={t('Choose a household', 'Parivaar chunein', 'परिवार चुनें')}
                            disabled={!!receipts[r.id]}
                            value={receipts[r.id] ?? (r.id in matches ? matches[r.id] : (r.data.householdId ?? null))}
                            onChange={(v) => setMatches({ ...matches, [r.id]: v })}
                            data={guests.map((g) => ({ value: g.id, label: `${g.name} · ${g.persons} people` }))}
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
                          <TextInput
                            label={t('Planning note', 'Note likhein', 'नोट लिखें')}
                            value={notes[r.id] ?? r.data.note ?? ''}
                            onChange={(e) => setNotes({ ...notes, [r.id]: e.currentTarget.value })}
                          />
                          <Group>
                            <Button size="xs" variant="light" disabled={!!busy} onClick={() => void saveNote(r)}>
                              {t('Save note', 'Note save karein', 'नोट सहेजें')}
                            </Button>
                            <Button size="xs" disabled={!!busy || r.data.status === 'reviewed'} onClick={() => void applyShared(r)}>
                              {r.data.status === 'reviewed'
                                ? 'Reviewed'
                                : receipts[r.id]
                                  ? t('Finish review', 'Review poora karein', 'समीक्षा पूरी करें')
                                  : t('Apply to household', 'Ginti update karein', 'गिनती अपडेट करें')}
                            </Button>
                            <Button size="xs" variant="subtle" disabled={!!busy} onClick={() => void review(r)}>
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
            }
          </>
        )}

        {error && <Alert color="red">{error}</Alert>}
      </Stack>
    </Paper>
  );
}
