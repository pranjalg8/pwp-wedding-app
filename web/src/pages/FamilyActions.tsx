import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Checkbox, Group, NativeSelect, Paper, SimpleGrid, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useLanguage } from '../hooks/useLanguage';
import { useEditMode } from '../hooks/useEditMode';
import { useProfile } from '../hooks/useProfile';
import { useRealtime } from '../hooks/useRealtime';
import { useFamilyActions, type FamilyAction, type FamilyActionInput } from '../hooks/useFamilyActions';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { FormModal } from '../components/FormModal';
import { supabase } from '../lib/supabase';
import { confirmDanger } from '../lib/confirm';
import { actionInput, filterActions } from '../lib/familyActionFilters';

type Event = { id: string; name: string; event_date: string };
export default function FamilyActions() {
  const { t, lang } = useLanguage();
  const { profile } = useProfile();
  const { isUnlocked, requestUnlock } = useEditMode();
  const { actions, loaded, loadError, reload, save, remove } = useFamilyActions();
  const [params, setParams] = useSearchParams();
  const person = params.get('person') ?? '';
  const rawStatus = params.get('status');
  const status = rawStatus === 'done' || rawStatus === 'pending' ? rawStatus : '';
  const [events, setEvents] = useState<Event[]>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<FamilyActionInput>();
  const [original, setOriginal] = useState<FamilyAction>();
  const [error, setError] = useState<string | null>(null);

  async function load(active: () => boolean) {
    const response = await supabase.from('wedding_functions').select('id,name,event_date').order('sort_order');
    if (!active()) return;
    setFailed(!!response.error);
    if (response.data) setEvents(response.data);
  }
  useRealtime(['wedding_functions'], load, { immediate: true });

  const raw = params.get('kind');
  const kind = raw === 'task' || raw === 'outfit' ? raw : '';
  const event = params.get('function') || '';
  const options = (events ?? []).map((e) => ({
    value: e.id,
    label:
      e.name +
      ' · ' +
      new Date(e.event_date + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }),
  }));
  const missing = t('Function unavailable', 'Function nahi mila', 'कार्यक्रम नहीं मिला');
  if (event && !options.some((o) => o.value === event)) options.push({ value: event, label: missing });
  const people = [...new Set(actions.map((a) => a.person))].sort((a, b) => a.localeCompare(b));
  const selected = people.includes(person) ? person : '';
  const filtered = filterActions(actions, { kind, person: selected, event, status });
  const pending = filtered.filter((a) => !a.done).length;
  const kinds = [
    { value: 'task', label: t('Tasks', 'Kaam', 'काम') },
    { value: 'outfit', label: t('Outfits', 'Kapde', 'कपड़े') },
  ];
  const typeLabel = t('Show', 'Kya dekhein?', 'क्या देखें?');
  const who = t('Person', 'Kis ke liye?', 'किसके लिए?');
  const fn = t('Function', 'Function', 'कार्यक्रम');
  const done = t('Done', 'Ho gaya', 'हो गया');
  const todo = t('Pending', 'Baaki', 'बाकी');
  const edit = t('Edit', 'Badlein', 'बदलें');
  const del = t('Delete', 'Hataayein', 'हटाएँ');
  const addTask = t('Add task', 'Kaam jodein', 'काम जोड़ें');
  const addOutfit = t('Add outfit', 'Kapde jodein', 'कपड़े जोड़ें');
  const saved = t('Saved', 'Save ho gaya', 'सहेज लिया');
  const changes = t('Visible to everyone in the family planner.', 'Planner mein sabhi ko dikhega.', 'प्लानर में सभी को दिखेगा।');
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  function start(k: FamilyActionInput['kind'], row?: FamilyAction) {
    requestUnlock(() => {
      setOriginal(row);
      setError(null);
      setDraft(
        row
          ? actionInput(row)
          : {
              person: selected,
              title: '',
              kind: k,
              function_id: events?.some((e) => e.id === event) ? event : null,
              notes: null,
              done: false,
            },
      );
    });
  }
  async function submit() {
    if (!draft || busy || !isUnlocked) return false;
    setBusy(true);
    try {
      const input = actionInput(draft);
      const message = await save(input, original);
      setError(message);
      if (message) return false;
      setDraft(undefined);
      const next = new URLSearchParams(params);
      if (selected && selected !== input.person) next.set('person', input.person);
      if (status && input.done !== (status === 'done')) next.delete('status');
      if (kind) next.set('kind', input.kind);
      if (event) {
        if (input.function_id) next.set('function', input.function_id);
        else next.delete('function');
      }
      setParams(next, { replace: true });
      return true;
    } finally {
      setBusy(false);
    }
  }
  // The PIN callback can run before edit mode is committed. Wait for the
  // unlocked render so the write guard also sees the new session.
  const [queued, setQueued] = useState<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (!queued || !isUnlocked) return;
    void queued().finally(() => setQueued(null));
  }, [queued, isUnlocked]);

  function change(row: FamilyAction, deleting = false) {
    const run = async () => {
      if (
        deleting &&
        !(await confirmDanger({
          title: t('Delete for everyone?', 'Sabke liye hataayein?', 'सभी के लिए हटाएँ?'),
          message: row.person + ' · ' + row.title,
          confirmLabel: del,
          cancelLabel: t('Cancel', 'Rehne dein', 'रद्द करें'),
        }))
      )
        return;
      setBusy(true);
      try {
        const message = deleting ? await remove(row) : await save({ ...actionInput(row), done: !row.done }, row);
        notifications.show({
          color: message ? 'red' : 'teal',
          message: message ?? (deleting ? t('Deleted', 'Hata diya', 'हटा दिया') : saved),
        });
      } finally {
        setBusy(false);
      }
    };
    if (isUnlocked) void run();
    else requestUnlock(() => setQueued(() => run));
  }

  return (
    <Stack style={{ overflowWrap: 'anywhere' }}>
      <Title>{t('Tasks and outfits', 'Kaam aur kapde', 'काम और कपड़े')}</Title>
      <Text>
        {changes} {!isUnlocked && t('Enter the PIN to make changes.', 'Badlaav ke liye PIN daalein.', 'बदलाव के लिए पिन डालें।')}
      </Text>
      {loadError || failed ? (
        <LoadError
          message={loadError || t('Could not load functions.', 'Functions nahi mile.', 'कार्यक्रम लोड नहीं हुए।')}
          onRetry={() => {
            void reload();
            void load(() => true);
          }}
        />
      ) : !loaded || !events ? (
        <PageSkeleton />
      ) : (
        <>
          {draft && !isUnlocked ? (
            <Button size="md" onClick={() => requestUnlock()}>
              {t('Resume with PIN', 'PIN se jaari rakhein', 'पिन से जारी रखें')}
            </Button>
          ) : (
            <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,9rem),1fr))' }}>
              <Button
                size="md"
                disabled={busy || !!draft}
                variant={kind === 'outfit' ? 'light' : 'filled'}
                onClick={() => start('task')}
              >
                {addTask}
              </Button>
              <Button
                size="md"
                disabled={busy || !!draft}
                variant={kind === 'outfit' ? 'filled' : 'light'}
                onClick={() => start('outfit')}
              >
                {addOutfit}
              </Button>
            </div>
          )}
          <SimpleGrid cols={{ base: 2, md: 4 }} spacing="sm">
            <NativeSelect
              size="md"
              label={typeLabel}
              data={[{ value: '', label: t('Both', 'Dono', 'दोनों') }, ...kinds]}
              value={kind}
              onChange={(e) => update('kind', e.currentTarget.value)}
            />
            <NativeSelect
              size="md"
              label={who}
              data={[{ value: '', label: t('Everyone', 'Sabhi', 'सभी') }, ...people.map((value) => ({ value, label: value }))]}
              value={selected}
              onChange={(e) => update('person', e.currentTarget.value)}
            />
            <NativeSelect
              size="md"
              label={fn}
              data={[{ value: '', label: t('All', 'Sabhi', 'सभी') }, ...options]}
              value={event}
              onChange={(e) => update('function', e.currentTarget.value)}
            />
            <NativeSelect
              size="md"
              label={t('Status', 'Kitna hua?', 'कितना हुआ?')}
              data={[
                { value: '', label: t('All', 'Sabhi', 'सभी') },
                { value: 'pending', label: todo },
                { value: 'done', label: done },
              ]}
              value={status}
              onChange={(e) => update('status', e.currentTarget.value)}
            />
          </SimpleGrid>
          {(event || selected) && (
            <Text fw={600}>{[selected, options.find((o) => o.value === event)?.label].filter(Boolean).join(' · ')}</Text>
          )}
          <Group justify="space-between">
            <Text role="status" fw={600}>
              {todo} · {pending}   {done} · {filtered.length - pending}
            </Text>
            {(selected || kind || status || event) && (
              <Button
                variant="light"
                size="md"
                onClick={() => {
                  setParams({}, { replace: true });
                }}
              >
                {t('Show all', 'Sab dikhaayein', 'सब दिखाएँ')}
              </Button>
            )}
          </Group>
          {!filtered.length && (
            <Paper withBorder p="md">
              <Text>
                {actions.length
                  ? t('Nothing matches these filters.', 'Is chunaav mein kuch nahi mila.', 'इस चयन में कुछ नहीं मिला।')
                  : t(
                      'Start by adding a task or an outfit above.',
                      'Upar se pehla kaam ya kapde jodein.',
                      'ऊपर से पहला काम या कपड़े जोड़ें।',
                    )}
              </Text>
            </Paper>
          )}
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            {filtered.map((row) => {
              const toggle = row.done
                ? t('Mark pending', 'Baaki rakhein', 'बाकी रखें')
                : row.kind === 'outfit'
                  ? t('Mark ready', 'Taiyaar hai', 'तैयार है')
                  : t('Mark done', 'Ho gaya', 'हो गया');
              return (
                <Paper component="article" key={row.id} withBorder p="md" radius="lg">
                  <Stack gap="xs">
                    <Group justify="space-between">
                      <Text fw={600}>
                        {row.person} · {row.kind === 'task' ? t('Task', 'Kaam', 'काम') : t('Outfit', 'Kapde', 'कपड़े')}
                      </Text>
                      <Text c={row.done ? 'teal.9' : 'orange.9'} fw={700}>
                        {row.done ? done : todo}
                      </Text>
                    </Group>
                    <Title order={2} size="h3">
                      {row.title}
                    </Title>
                    {row.function_id && <Text>{options.find((o) => o.value === row.function_id)?.label ?? missing}</Text>}
                    {row.notes && <Text style={{ whiteSpace: 'pre-wrap' }}>{row.notes}</Text>}
                    <Group gap="xs" mt="xs">
                      <Button
                        size="md"
                        variant="light"
                        disabled={busy || !!draft}
                        aria-label={toggle + ' · ' + row.title}
                        onClick={() => change(row)}
                      >
                        {toggle}
                      </Button>
                      <Button
                        size="md"
                        variant="default"
                        disabled={busy || !!draft}
                        aria-label={edit + ' · ' + row.title}
                        onClick={() => start(row.kind, row)}
                      >
                        {edit}
                      </Button>
                      {profile?.role === 'couple' && (
                        <Button
                          size="md"
                          variant="subtle"
                          color="red"
                          disabled={busy || !!draft}
                          aria-label={del + ' · ' + row.title}
                          onClick={() => change(row, true)}
                        >
                          {del}
                        </Button>
                      )}
                    </Group>
                  </Stack>
                </Paper>
              );
            })}
          </SimpleGrid>
        </>
      )}
      {draft && (
        <FormModal
          opened={isUnlocked}
          dirty
          onClose={() => {
            if (!busy) setDraft(undefined);
          }}
          title={original ? edit : draft.kind === 'task' ? addTask : addOutfit}
          submitting={busy}
          onSubmit={submit}
          canSubmit={!!draft.title.trim() && !!draft.person.trim()}
          error={error}
          successMessage={saved}
        >
          <Text>{changes}</Text>
          {original && (
            <NativeSelect
              size="md"
              label={t('Type', 'Kya hai?', 'क्या है?')}
              value={draft.kind}
              data={kinds}
              onChange={(e) => setDraft({ ...draft, kind: e.currentTarget.value === 'task' ? 'task' : 'outfit' })}
            />
          )}
          <TextInput
            size="md"
            data-autofocus
            required
            maxLength={80}
            label={
              draft.kind === 'task'
                ? t('Who will do it?', 'Kaun karega?', 'कौन करेगा?')
                : t('Who will wear it?', 'Kaun pehnega?', 'कौन पहनेगा?')
            }
            value={draft.person}
            list="family-people"
            onChange={(e) => setDraft({ ...draft, person: e.currentTarget.value })}
          />
          <datalist id="family-people">
            {people.map((name) => (
              <option value={name} key={name} />
            ))}
          </datalist>
          <TextInput
            size="md"
            required
            maxLength={160}
            label={
              draft.kind === 'task'
                ? t('What needs doing?', 'Kya karna hai?', 'क्या करना है?')
                : t('What will they wear?', 'Kya pehnenge?', 'क्या पहनेंगे?')
            }
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.currentTarget.value })}
          />
          <NativeSelect
            size="md"
            label={fn}
            data={[{ value: '', label: t('No specific function', 'Koi khaas function nahi', 'कोई खास कार्यक्रम नहीं') }, ...options]}
            value={draft.function_id ?? ''}
            onChange={(e) => setDraft({ ...draft, function_id: e.currentTarget.value || null })}
          />
          <Textarea
            size="md"
            label={t('Notes', 'Aur jaankari', 'और जानकारी')}
            maxLength={600}
            value={draft.notes ?? ''}
            onChange={(e) => setDraft({ ...draft, notes: e.currentTarget.value })}
          />
          <Checkbox
            size="md"
            label={draft.kind === 'task' ? done : t('Outfit ready', 'Kapde taiyaar', 'कपड़े तैयार')}
            checked={draft.done}
            onChange={(e) => setDraft({ ...draft, done: e.currentTarget.checked })}
          />
        </FormModal>
      )}
    </Stack>
  );
}
