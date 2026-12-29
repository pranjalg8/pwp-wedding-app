import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { useCallback, useState } from 'react';
import { useLoad } from '../hooks/useLoad';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Chip,
  Collapse,
  CopyButton,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { useProfile } from '../hooks/useProfile';
import {
  ALL_SENSITIVE,
  NO_SENSITIVE,
  PRESETS,
  SECTIONS,
  SENSITIVE,
  createShareLink,
  listShareLinks,
  revokeShareLink,
  sensitiveOf,
  stateOf,
  timeLeft,
  type SectionKey,
  type Sensitivity,
  type ShareLink,
} from '../lib/shareLinks';
import { confirmDanger } from '../lib/confirm';

const sectionLabel = (k: SectionKey) => SECTIONS.find((s) => s.key === k)?.label ?? k;
const sensitiveLabel = (k: string) => SENSITIVE.find((s) => s.key === k)?.label ?? k;
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function NewLinkModal({ onClose, onCreated }: { onClose: () => void; onCreated: (r: { url: string; expiresAt: string }) => void }) {
  const hx = useHinglish();

  const { profile } = useProfile();
  const [label, setLabel] = useState('');
  const [preset, setPreset] = useState<'family' | 'planning' | 'custom'>('planning');
  const [sections, setSections] = useState<SectionKey[]>([...PRESETS.planning.sections]);
  const [sensitive, setSensitive] = useState<Sensitivity>(NO_SENSITIVE);
  const [ttlDays, setTtlDays] = useState('3');
  const [access, setAccess] = useState<'view' | 'edit'>('view');
  const [understoodEdit, setUnderstoodEdit] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const anySensitive = sensitiveOf({
    show_money: sensitive.money,
    show_guests: sensitive.guests,
    show_honeymoon: sensitive.honeymoon,
    show_contacts: sensitive.contacts,
  });

  function pickPreset(p: 'family' | 'planning' | 'custom') {
    setPreset(p);
    setUnderstood(false);
    setUnderstoodEdit(false);
    if (p === 'family') {
      setSections([...PRESETS.family.sections]);
      setSensitive(ALL_SENSITIVE);
    } else if (p === 'planning') {
      setSections([...PRESETS.planning.sections]);
      setSensitive(NO_SENSITIVE);
    }
  }

  // Picking Budget or Honeymoon turns on what it needs, in plain view, so it is never a surprise.
  function changeSections(next: string[]) {
    setPreset('custom');
    const picked = next as SectionKey[];
    setSections(picked);
    setSensitive((s) => {
      const out = { ...s };
      for (const sec of SECTIONS) if (sec.needs && picked.includes(sec.key) && !sections.includes(sec.key)) out[sec.needs] = true;
      return out;
    });
    setUnderstood(false);
    setUnderstoodEdit(false);
  }

  function changeSensitive(key: keyof Sensitivity, on: boolean) {
    setPreset('custom');
    setSensitive((s) => ({ ...s, [key]: on }));
    setUnderstood(false);
    setUnderstoodEdit(false);
  }

  // What an edit link could actually change, given what the link shows. Task status needs the Tasks section;
  // RSVP counts need the Guests section with guest names switched on.
  const canEditTasks = sections.includes('tasks');
  const canEditRsvp = sections.includes('guests') && sensitive.guests;
  const editsNothing = access === 'edit' && !canEditTasks && !canEditRsvp;

  const ready =
    label.trim().length > 0 &&
    sections.length > 0 &&
    (anySensitive.length === 0 || understood) &&
    (access === 'view' || (understoodEdit && !editsNothing));

  async function create() {
    setSaving(true);
    setError(null);
    try {
      onCreated(await createShareLink({ label, sections, sensitive, ttlDays: Number(ttlDays), access }, profile?.id ?? null));
    } catch (e) {
      setError(e instanceof Error ? e.message : hx('Could not create the link.', 'Link nahi bana.'));
      setSaving(false);
    }
  }

  return (
    <Modal
      closeButtonProps={{ 'aria-label': hx('Close', 'Band karein'), size: 'xl' }}
      opened
      onClose={onClose}
      title={hx('New share link', 'Naya share link')}
      size="lg"
      centered
    >
      <Stack gap="md">
        <TextInput
          label={hx('Who is it for?', 'Kiske liye hai?')}
          description={hx('A name only you will see, so you can tell links apart', 'Link pehchaanne ke liye naam, sirf aapko dikhega')}
          placeholder={hx('e.g. Mummy and Papa, Photographer', 'Jaise Mummy Papa, photographer')}
          value={label}
          onChange={(e) => setLabel(e.currentTarget.value)}
          data-autofocus
        />

        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {hx('Start from', 'Shuruaat karein')}
          </Text>
          <SegmentedControl
            aria-label={hx('Start from', 'Shuruaat karein')}
            fullWidth
            value={preset}
            onChange={(v) => pickPreset(v as 'family' | 'planning' | 'custom')}
            data={[
              { value: 'planning', label: sharedCopy(hx, PRESETS.planning.label) },
              { value: 'family', label: sharedCopy(hx, PRESETS.family.label) },
              { value: 'custom', label: hx('Pick my own', 'Khud chunein') },
            ]}
          />
          <Text size="xs" c="dimmed">
            {preset === 'family'
              ? sharedCopy(hx, PRESETS.family.hint)
              : preset === 'planning'
                ? sharedCopy(hx, PRESETS.planning.hint)
                : hx('Choose the sections and the sensitive information below.', 'Neeche hisse aur niji jaankari chunein.')}
          </Text>
        </Stack>

        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {hx('What can they open?', 'Kya dikhaana hai?')}
          </Text>
          <Chip.Group multiple value={sections} onChange={changeSections}>
            <Group gap="xs">
              {SECTIONS.map((s) => (
                <Chip key={s.key} value={s.key} size="sm" variant="light" title={sharedCopy(hx, s.hint)}>
                  {sharedCopy(hx, s.label)}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </Stack>

        <Stack gap="xs">
          <Text size="sm" fw={600}>
            {hx('Sensitive information', 'Niji jaankari')}
          </Text>
          <Text size="xs" c="dimmed">
            {hx(
              'Off unless you switch it on. Anyone who has the link sees what is switched on.',
              'Aapke chune bina kuch share nahi hoga. Link jiske paas hoga, woh chuni hui jaankari dekh sakega.',
            )}
          </Text>
          {SENSITIVE.map((s) => (
            <Switch
              key={s.key}
              checked={sensitive[s.key]}
              onChange={(e) => changeSensitive(s.key, e.currentTarget.checked)}
              label={sharedCopy(hx, s.label)}
              description={sharedCopy(hx, s.warning)}
              color="orange"
            />
          ))}
        </Stack>

        <Collapse expanded={anySensitive.length > 0}>
          <Alert
            color="orange"
            variant="light"
            title={hx('This link will show sensitive information', 'Is link se niji jaankari dikhegi')}
          >
            <Stack gap="xs">
              <Text size="sm">
                {hx('Anyone who gets this link can see', 'Link paane waala bina sign in kiye')}{' '}
                {anySensitive
                  .map((k) => sharedCopy(hx, sensitiveLabel(k)))
                  .join(', ')
                  .toLowerCase()}{' '}
                {hx(
                  'without signing in. A link can be forwarded or screenshotted, so only send it to people you trust. You can revoke it at any time, and it stops working by itself when it expires.',
                  'dekh sakta hai. Link forward ya screenshot ho sakta hai. Sirf bharosemand logon ko bhejein. Aap kabhi bhi link band kar sakte hain. Samay poora hone par yeh khud band ho jaayega.',
                )}
              </Text>
              <Checkbox
                checked={understood}
                onChange={(e) => setUnderstood(e.currentTarget.checked)}
                label={hx(
                  'I understand, and I am sending this to someone I trust',
                  'Main samajh gaya hoon aur kisi bharosemand vyakti ko hi bhej raha hoon',
                )}
              />
            </Stack>
          </Alert>
        </Collapse>

        <Collapse expanded={access === 'edit'}>
          <Alert
            color="orange"
            variant="light"
            title={hx('Anyone with this link can make changes', 'Link paane waala badlaav kar sakta hai')}
          >
            <Stack gap="xs">
              <Text size="sm">
                {editsNothing
                  ? hx(
                      'With these sections there is nothing they could change. Add Tasks, or Guests with guest names switched on, or choose View only.',
                      'In hisson mein kuch badal nahi sakte. Kaam jodein, ya naam ke saath Mehmaan chunein, ya sirf dekhne dein.',
                    )
                  : `${hx('They can', 'Inki anumati hai –')} ${[canEditTasks ? hx("change a task's status (open, in progress, decided, done)", 'kaam ki sthiti badalna (baaki, chal raha hai, tay, poora)') : null, canEditRsvp ? hx('change how many people are coming, maybe or not coming for households already invited', 'jin gharon ko nyota mila hai unki haan, shayad ya naa ki ginti badalna') : null].filter(Boolean).join(hx(' and ', ' aur '))}.`}
              </Text>
              <Text size="sm" c="dimmed">
                {hx(
                  "They cannot add or delete anything, invite anyone, change money or open anything outside the sections above. Every change they make is recorded in Activity under this link's name.",
                  'Woh kuch jod ya hata nahi sakte, nyota nahi bhej sakte, rakam nahi badal sakte aur baaki hisse nahi khol sakte. Har badlaav is link ke naam se Activity mein dikhega.',
                )}
              </Text>
              <Checkbox
                checked={understoodEdit}
                onChange={(e) => setUnderstoodEdit(e.currentTarget.checked)}
                disabled={editsNothing}
                label={hx(
                  'I understand, and I trust whoever gets this link',
                  'Mujhe samajh aa gaya hai aur link paane waale par bharosa hai',
                )}
              />
            </Stack>
          </Alert>
        </Collapse>

        <Group grow align="flex-start">
          <Stack gap={4}>
            <Text size="sm" fw={600}>
              {hx('Access', 'Kya kar sakte hain?')}
            </Text>
            <SegmentedControl
              aria-label={hx('Access', 'Kya kar sakte hain?')}
              value={access}
              onChange={(v) => {
                setAccess(v as 'view' | 'edit');
                setUnderstoodEdit(false);
              }}
              data={[
                { value: 'view', label: hx('View only', 'Sirf dekhein') },
                { value: 'edit', label: hx('Can edit', 'Badal sakein') },
              ]}
            />
          </Stack>
          <Stack gap={4}>
            <Text size="sm" fw={600}>
              {hx('Expires', 'Kab tak?')}
            </Text>
            <SegmentedControl
              aria-label={hx('Expires', 'Kab tak?')}
              value={ttlDays}
              onChange={setTtlDays}
              data={[
                { value: '1', label: hx('In 1 day', '1 din mein') },
                { value: '3', label: hx('In 3 days', '3 din mein') },
              ]}
            />
          </Stack>
        </Group>

        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Button onClick={create} loading={saving} disabled={!ready}>
          {hx('Create link', 'Link banaayein')}
        </Button>
      </Stack>
    </Modal>
  );
}

function CreatedModal({ url, expiresAt, onClose }: { url: string; expiresAt: string; onClose: () => void }) {
  const hx = useHinglish();

  return (
    <Modal
      closeButtonProps={{ 'aria-label': hx('Close', 'Band karein'), size: 'xl' }}
      opened
      onClose={onClose}
      title={hx('Your link is ready', 'Link taiyaar hai')}
      centered
    >
      <Stack>
        <Alert color="blue" variant="light">
          {hx(
            'This is the only time the link is shown. Copy it now. If you lose it, make a new one and revoke this one.',
            'Link sirf abhi dikhega. Abhi copy karein. Kho jaaye toh ise band karke naya link banaayein.',
          )}
        </Alert>
        <TextInput
          aria-label={hx('Share link', 'Share karne ka link')}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            {hx('Works until', 'Chalega')} {when(expiresAt)} ({sharedCopy(hx, timeLeft(expiresAt))}).
          </Text>
          <CopyButton value={url}>
            {({ copied, copy }) => (
              <Button onClick={copy} color={copied ? 'teal' : undefined}>
                {copied ? hx('Copied', 'Copy ho gaya') : hx('Copy link', 'Link copy karein')}
              </Button>
            )}
          </CopyButton>
        </Group>
        <Button variant="default" onClick={onClose}>
          {hx('Done', 'Ho gaya')}
        </Button>
      </Stack>
    </Modal>
  );
}

function LinkRow({ link, onRevoke }: { link: ShareLink; onRevoke: (l: ShareLink) => void }) {
  const hx = useHinglish();

  const state = stateOf(link);
  const sens = sensitiveOf(link);
  return (
    <Group
      justify="space-between"
      align="flex-start"
      wrap="nowrap"
      gap="sm"
      py="sm"
      style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
    >
      <Stack gap={6} style={{ minWidth: 0 }}>
        <Group gap="xs">
          <Text fw={600}>{link.label}</Text>
          <Badge size="sm" variant="light" color={state === 'active' ? 'teal' : 'gray'} tt="none">
            {state === 'active'
              ? sharedCopy(hx, timeLeft(link.expires_at))
              : state === 'revoked'
                ? hx('Revoked', 'Band kar diya')
                : hx('Expired', 'Samay poora')}
          </Badge>
          <Badge size="sm" variant="outline" color="gray" tt="none">
            {link.access === 'edit' ? hx('Can edit', 'Badal sakein') : hx('View only', 'Sirf dekhein')}
          </Badge>
        </Group>
        <Group gap={4}>
          {link.sections.map((s) => (
            <Badge key={s} size="sm" variant="light" color="gray" tt="none">
              {sharedCopy(hx, sectionLabel(s))}
            </Badge>
          ))}
        </Group>
        {sens.length > 0 && (
          <Group gap={4}>
            <Text size="xs" c="orange" fw={600}>
              {hx('Shows:', 'Dikhega')}
            </Text>
            {sens.map((k) => (
              <Badge key={k} size="sm" variant="light" color="orange" tt="none">
                {sharedCopy(hx, sensitiveLabel(k))}
              </Badge>
            ))}
          </Group>
        )}
        <Text size="xs" c="dimmed">
          {hx('Created', 'Banaya')} {when(link.created_at)}
          {hx(', expires', ', band hoga')} {when(link.expires_at)},{' '}
          {link.use_count === 0
            ? hx('not opened yet', 'abhi tak nahi khola')
            : hx(
                `opened ${link.use_count} time${link.use_count === 1 ? '' : 's'}, last ${link.last_used_at ? when(link.last_used_at) : ''}`,
                `${link.use_count} baar khola. Aakhri baar ${link.last_used_at ? when(link.last_used_at) : ''}`,
              )}
        </Text>
      </Stack>
      {state === 'active' && (
        <Button size="compact-sm" variant="light" color="red" onClick={() => onRevoke(link)}>
          {hx('Revoke', 'Band karein')}
        </Button>
      )}
    </Group>
  );
}

export function ShareLinks() {
  const hx = useHinglish();

  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ url: string; expiresAt: string } | null>(null);
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => {
    try {
      setLinks(await listShareLinks());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : hx('Could not load the links.', 'Link nahi mile.'));
    }
    setLoaded(true);
  }, [hx]);

  useLoad(load);

  async function revoke(l: ShareLink) {
    const ok = await confirmDanger({
      title: hx(`Revoke "${l.label}"?`, `"${l.label}" link band karein?`),
      message: hx(
        'Anyone using this link will lose access straight away. This cannot be undone; make a new link if you need one.',
        'Is link se turant access band hoga. Ise waapas nahi la sakte. Zaroorat ho toh naya link banaayein.',
      ),
      confirmLabel: hx('Revoke link', 'Link band karein'),
    });
    if (!ok) return;
    try {
      await revokeShareLink(l.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : hx('Could not revoke the link.', 'Link band nahi hua.'));
    }
  }

  const active = links.filter((l) => stateOf(l) === 'active');
  const past = links.filter((l) => stateOf(l) !== 'active');

  return (
    <Stack gap="lg">
      <PageHeader
        title={hx('Share', 'Share karein')}
        subtitle={hx(
          'Give family, friends or vendors a link to part of the planner. They open it without signing in. Every link expires within 3 days, shows only the sections you choose, and can be revoked at any time.',
          'Parivaar, doston ya vendors ko planner ka kuch hissa bina sign in ke dikhaayein. Link 3 din ke andar band ho jaayega. Aap kabhi bhi ise band kar sakte hain.',
        )}
        action={<Button onClick={() => setCreating(true)}>{hx('New link', 'Naya link')}</Button>}
      />

      {error && (
        <Alert color="red" withCloseButton onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper withBorder p="md">
        <Text fw={600} mb={4}>
          {hx('Active links (', 'Chalu link (')}
          {active.length})
        </Text>
        {loaded && active.length === 0 ? (
          <Text size="sm" c="dimmed">
            {hx(
              'No active links. Create one to share part of the planner.',
              'Koi link chalu nahi hai. Share karne ke liye naya link banaayein.',
            )}
          </Text>
        ) : (
          active.map((l) => <LinkRow key={l.id} link={l} onRevoke={revoke} />)
        )}
      </Paper>

      {past.length > 0 && (
        <Stack gap="xs">
          <Button variant="subtle" color="gray" size="compact-sm" onClick={() => setShowPast((v) => !v)} w="fit-content">
            {showPast ? hx('Hide', 'Chhupaayein') : hx('Show', 'Dikhaayein')} {hx('past links (', 'purane link (')}
            {past.length})
          </Button>
          <Collapse expanded={showPast}>
            <Paper withBorder p="md">
              {past.map((l) => (
                <LinkRow key={l.id} link={l} onRevoke={revoke} />
              ))}
            </Paper>
          </Collapse>
        </Stack>
      )}

      {creating && (
        <NewLinkModal
          onClose={() => setCreating(false)}
          onCreated={(r) => {
            setCreating(false);
            setCreated(r);
            load();
          }}
        />
      )}
      {created && <CreatedModal url={created.url} expiresAt={created.expiresAt} onClose={() => setCreated(null)} />}
    </Stack>
  );
}
