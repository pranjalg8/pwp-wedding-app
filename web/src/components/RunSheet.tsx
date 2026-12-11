import { useCallback, useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, Group, Modal, Paper, SegmentedControl, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../hooks/useRealtime';
import { useEditMode } from '../hooks/useEditMode';
import { EditButton } from './EditButton';
import { EmptyState } from './EmptyState';
import { TextShare } from './TextShare';
import { Icon } from './Icon';
import { nextOrder, runSheetText, sortRun, type RunItem } from '../lib/runSheet';
import { timeLabel } from '../lib/transport';
import { confirmDanger } from '../lib/confirm';

type Fn = { id: string; name: string; event_date: string };
type Draft = Omit<RunItem, 'id'> & { id?: string };
const dayText = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

function ItemEditor({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const [at, setAt] = useState(draft.at ? draft.at.slice(0, 5) : '');
  const [what, setWhat] = useState(draft.what);
  const [place, setPlace] = useState(draft.place ?? '');
  const [owner, setOwner] = useState(draft.owner ?? '');
  const [photo, setPhoto] = useState(draft.photo);
  const [notes, setNotes] = useState(draft.notes ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const row = {
      function_id: draft.function_id,
      at: at || null,
      what: what.trim(),
      place: place.trim() || null,
      owner: owner.trim() || null,
      photo,
      notes: notes.trim() || null,
      sort_order: draft.sort_order,
      updated_at: new Date().toISOString(),
    };
    const { error } = draft.id ? await supabase.from('run_sheet_items').update(row).eq('id', draft.id) : await supabase.from('run_sheet_items').insert(row);
    setSaving(false);
    if (error) {
      notifications.show({ color: 'red', title: 'Could not save', message: error.message });
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal opened onClose={onClose} title={draft.id ? 'Edit step' : 'Add a step'} centered>
      <Stack>
        <Group grow align="flex-start">
          <TextInput type="time" label="Time" value={at} onChange={(e) => setAt(e.currentTarget.value)} />
          <TextInput label="What happens" placeholder="Varmala" value={what} onChange={(e) => setWhat(e.currentTarget.value)} maxLength={120} required />
        </Group>
        <Group grow align="flex-start">
          <TextInput label="Where" placeholder="Main lawn" value={place} onChange={(e) => setPlace(e.currentTarget.value)} maxLength={80} />
          <TextInput label="Looked after by" placeholder="Puru" value={owner} onChange={(e) => setOwner(e.currentTarget.value)} maxLength={60} />
        </Group>
        <Textarea label="Note" value={notes} onChange={(e) => setNotes(e.currentTarget.value)} maxLength={300} autosize minRows={2} />
        <Checkbox label="The photographer should cover this" checked={photo} onChange={(e) => setPhoto(e.currentTarget.checked)} />
        <Button onClick={() => void save()} loading={saving} disabled={!what.trim()}>
          Save
        </Button>
      </Stack>
    </Modal>
  );
}

// The timed steps inside each function, who looks after them, and which ones the photographer should cover. Copy or
// print the whole sheet, or just the photographer's shot list.
export function RunSheet({ fns, venueOf }: { fns: Fn[]; venueOf: (id: string) => string | null }) {
  const { isUnlocked } = useEditMode();
  const [items, setItems] = useState<RunItem[]>([]);
  const [fnId, setFnId] = useState<string | null>(null);
  const [view, setView] = useState<'all' | 'photo'>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('run_sheet_items').select('*');
    setLoadError(error?.message ?? null);
    if (!error) setItems((data ?? []) as RunItem[]);
  }, []);
  useRealtime(['run_sheet_items'], load, { immediate: true });

  const fn = fns.find((f) => f.id === fnId) ?? fns[0];
  if (!fn) return null;
  const mine = sortRun(items.filter((i) => i.function_id === fn.id));
  const shown = view === 'photo' ? mine.filter((i) => i.photo) : mine;
  const header = { name: fn.name, dayText: dayText(fn.event_date), venue: venueOf(fn.id) };
  const text = runSheetText(header, mine, { photoOnly: view === 'photo' });

  async function remove(i: RunItem) {
    if (!(await confirmDanger({ title: 'Remove this step?', message: `"${i.what}" comes off the run sheet.`, confirmLabel: 'Remove step' }))) return;
    const { error } = await supabase.from('run_sheet_items').delete().eq('id', i.id);
    if (error) notifications.show({ color: 'red', title: 'Could not remove', message: error.message });
    else void load();
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <div>
          <Title order={2} size="h3">Run sheet</Title>
          <Text size="sm" c="dimmed">The steps in each function, who looks after each, and the shots for the photographer.</Text>
        </div>
        <EditButton size="sm" onClick={() => setDraft({ function_id: fn.id, at: null, what: '', place: null, owner: null, photo: false, notes: null, sort_order: nextOrder(mine) })}>
          Add a step
        </EditButton>
      </Group>
      <Group wrap="wrap" gap="sm" align="flex-end">
        <Select
          label="Function"
          allowDeselect={false}
          data={fns.map((f) => ({ value: f.id, label: `${f.name}, ${dayText(f.event_date)}` }))}
          value={fn.id}
          onChange={(v) => v && setFnId(v)}
          w={260}
        />
        <SegmentedControl
          aria-label="Which steps"
          value={view}
          onChange={(v) => setView(v as 'all' | 'photo')}
          data={[
            { value: 'all', label: 'All steps' },
            { value: 'photo', label: 'Photographer' },
          ]}
        />
        <TextShare title={`${fn.name} ${view === 'photo' ? 'shot list' : 'run sheet'}`} text={text} disabled={shown.length === 0} label={view === 'photo' ? 'shot list' : 'run sheet'} />
      </Group>
      {loadError && <Text size="sm" c="red">Could not load the run sheet: {loadError}</Text>}
      {shown.length === 0 ? (
        <EmptyState
          icon="functions"
          title={view === 'photo' ? 'No shots marked yet' : 'No steps yet'}
          hint={view === 'photo' ? 'Tick "The photographer should cover this" on a step to add it here.' : 'Add the steps with a time and who looks after each, such as Baraat starts at 5:30 pm with the band.'}
        />
      ) : (
        <Paper withBorder p="md">
          <Stack gap={10}>
            {shown.map((i) => (
              <Group key={i.id} justify="space-between" wrap="nowrap" align="flex-start">
                <div style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>
                    {i.at ? timeLabel(i.at) : 'Time to be set'} · {i.what}
                  </Text>
                  {(i.place || i.owner) && (
                    <Text size="xs" c="dimmed">{[i.place && `At ${i.place}`, i.owner && `Looked after by ${i.owner}`].filter(Boolean).join('. ')}</Text>
                  )}
                  {i.notes && <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>{i.notes}</Text>}
                </div>
                <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                  {i.photo && <Badge variant="light" color="grape">Photo</Badge>}
                  {isUnlocked && (
                    <>
                      <Button size="compact-xs" variant="subtle" onClick={() => setDraft(i)}>Edit</Button>
                      <ActionIcon variant="subtle" color="red" aria-label={`Remove ${i.what}`} onClick={() => void remove(i)}>
                        <Icon name="trash" size={16} />
                      </ActionIcon>
                    </>
                  )}
                </Group>
              </Group>
            ))}
          </Stack>
        </Paper>
      )}
      {draft && isUnlocked && <ItemEditor key={draft.id ?? 'new'} draft={draft} onClose={() => setDraft(null)} onSaved={() => void load()} />}
    </Stack>
  );
}
