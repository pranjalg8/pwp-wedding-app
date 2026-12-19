import { useState } from 'react';
import { Checkbox, Group, NumberInput, Select, TagsInput, Textarea, TextInput } from '@mantine/core';
import { OWNERS, OWNER_LABEL, type Owner } from '../lib/invites';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import { useDirty } from '../hooks/useDirty';
import { FormModal } from './FormModal';
import { KIND_LABEL, type GuestKind } from '../lib/guestKind';
import { FOOD_LABEL, FOOD_ORDER, type Food } from '../lib/food';

// The functions column is free text as written in the list ("All", "2", "Mehendi, Sangeet"). It is edited as tags
// split on commas; if the tags are left as they were, the original text is saved back untouched.
const toTags = (v: string | null | undefined) =>
  (v ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

export type Guest = {
  id: string;
  side: 'groom' | 'bride';
  list_group: string | null;
  relation: string | null;
  name: string;
  family_members: string | null;
  persons: number;
  rooms_inside: number | string;
  rooms_outside: number | string;
  location: string | null;
  priority: 1 | 2 | null;
  functions: string | null;
  needs_lift?: boolean;
  food?: Food | null;
  kids?: number;
  arrive_on?: string | null;
  leave_on?: string | null;
  kind?: GuestKind;
  handled_by?: Owner;
  invite_note?: string | null;
  extra?: Record<string, unknown> | null;
  sort_order: number;
};

// Add or edit one invited household. Changes are recorded in the audit log by a database trigger.
export function GuestEditor({
  guest,
  side,
  nextOrder,
  functionNames = [],
  opened,
  onClose,
  onSaved,
}: {
  guest: Guest | null;
  side: 'groom' | 'bride';
  nextOrder: number;
  // Names of the wedding functions, offered as suggestions for the Functions field.
  functionNames?: string[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { profile } = useProfile();
  const [name, setName] = useState(guest?.name ?? '');
  const [members, setMembers] = useState(guest?.family_members ?? '');
  const [group, setGroup] = useState(guest?.list_group ?? '');
  const [relation, setRelation] = useState(guest?.relation ?? '');
  const [location, setLocation] = useState(guest?.location ?? '');
  const [persons, setPersons] = useState<number | string>(guest?.persons ?? 1);
  const [roomsIn, setRoomsIn] = useState<number | string>(Number(guest?.rooms_inside ?? 0));
  const [roomsOut, setRoomsOut] = useState<number | string>(Number(guest?.rooms_outside ?? 0));
  const [priority, setPriority] = useState<string | null>(guest?.priority ? String(guest.priority) : null);
  const [functionTags, setFunctionTags] = useState<string[]>(() => toTags(guest?.functions));
  const [kind, setKind] = useState<GuestKind>(guest?.kind ?? 'guest');
  // Empty for a new household: the database picks the owner from the group (Friends-Anjul is Pranjal's, and so on).
  const [owner, setOwner] = useState<Owner | null>(guest?.handled_by ?? null);
  const [needsLift, setNeedsLift] = useState(!!guest?.needs_lift);
  const [food, setFood] = useState<string | null>(guest?.food ?? null);
  const [kids, setKids] = useState<number | string>(guest?.kids ?? 0);
  const [arriveOn, setArriveOn] = useState(guest?.arrive_on ?? '');
  const [leaveOn, setLeaveOn] = useState(guest?.leave_on ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = useDirty([name, members, group, relation, location, persons, roomsIn, roomsOut, priority, functionTags, kind, needsLift, food, kids, arriveOn, leaveOn, owner]);
  const functionsUnchanged = functionTags.join('\u0000') === toTags(guest?.functions).join('\u0000');
  const functionOptions = [...new Set(['All', ...functionNames, ...functionTags])];

  const personsNum = Number(persons);
  const datesOk = (arriveOn === '' && leaveOn === '') || (arriveOn !== '' && leaveOn !== '' && leaveOn > arriveOn);
  const kidsNum = Number(kids) || 0;
  const kidsOk = Number.isInteger(kidsNum) && kidsNum >= 0 && kidsNum <= personsNum;
  const valid = name.trim() !== '' && Number.isInteger(personsNum) && personsNum >= 0 && datesOk && kidsOk;

  async function save(): Promise<boolean> {
    setSaving(true);
    setError(null);
    const fields = {
      name: name.trim(),
      family_members: members.trim() || null,
      list_group: group.trim() || null,
      relation: relation.trim() || null,
      location: location.trim() || null,
      persons: personsNum,
      rooms_inside: Number(roomsIn) || 0,
      rooms_outside: Number(roomsOut) || 0,
      priority: priority ? Number(priority) : null,
      functions: functionsUnchanged ? (guest?.functions ?? null) : functionTags.join(', ') || null,
      kind,
      needs_lift: needsLift,
      food: (food as Food | null) || null,
      kids: kidsNum,
      arrive_on: arriveOn || null,
      leave_on: leaveOn || null,
      ...(owner ? { handled_by: owner } : {}),
    };
    const res = guest
      ? await supabase.from('guests').update(fields).eq('id', guest.id)
      : await supabase.from('guests').insert({ ...fields, side, sort_order: nextOrder, created_by: profile?.id ?? null });
    setSaving(false);
    if (res.error) {
      setError(res.error.message);
      return false;
    }
    onSaved();
    onClose();
    return true;
  }

  return (
    <FormModal
      opened={opened}
      onClose={onClose}
      title={guest ? 'Edit household' : 'Add household'}
      onSubmit={save}
      canSubmit={valid}
      submitting={saving}
      dirty={dirty}
      error={error}
      successMessage={() => `${name.trim()} saved`}
    >
      <TextInput label="Name (head of household)" value={name} onChange={(e) => setName(e.currentTarget.value)} required />
      <Textarea
        label="Family members coming"
        value={members}
        onChange={(e) => setMembers(e.currentTarget.value)}
        autosize
        minRows={1}
      />
      <Group grow align="flex-start">
        <TextInput label="Group" placeholder="e.g. Relatives" value={group} onChange={(e) => setGroup(e.currentTarget.value)} />
        <TextInput label="Relation" value={relation} onChange={(e) => setRelation(e.currentTarget.value)} />
      </Group>
      <Select
        label="Handled by"
        description={owner ? 'Who sends their invite and follows up' : 'Leave empty to go by the group (Friends-Anjul: Pranjal, Friends-Puru: Puru, others: Papa)'}
        clearable={!guest}
        placeholder="By group"
        data={OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] }))}
        value={owner}
        onChange={(v) => setOwner((v as Owner | null) ?? (guest ? owner : null))}
      />
      <Group grow align="flex-start">
        <TextInput label="Where they live" value={location} onChange={(e) => setLocation(e.currentTarget.value)} />
        <Select
          label="Kind"
          allowDeselect={false}
          data={(Object.keys(KIND_LABEL) as GuestKind[]).map((v) => ({ value: v, label: KIND_LABEL[v] }))}
          value={kind}
          onChange={(v) => v && setKind(v as GuestKind)}
        />
      </Group>
      <Group grow align="flex-start">
        <NumberInput label="People" min={0} allowDecimal={false} value={persons} onChange={setPersons} required />
        <NumberInput label="Rooms at the main stay" description="Use 0.5 when a household is willing to share a room." min={0} step={0.5} decimalScale={1} value={roomsIn} onChange={setRoomsIn} />
        <NumberInput label="Rooms elsewhere" min={0} step={0.5} decimalScale={1} value={roomsOut} onChange={setRoomsOut} />
      </Group>
      <Group grow align="flex-start">
        <Select
          label="Food"
          placeholder="Not said yet"
          clearable
          data={FOOD_ORDER.map((f) => ({ value: f, label: FOOD_LABEL[f] }))}
          value={food}
          onChange={setFood}
        />
        <NumberInput
          label="Kids among them"
          min={0}
          allowDecimal={false}
          value={kids}
          onChange={setKids}
          error={!kidsOk ? 'No more than the number of people' : undefined}
        />
      </Group>
      <Group grow align="flex-start">
        <Select
          label="Priority"
          placeholder="Not set"
          clearable
          data={[
            { value: '1', label: 'Priority 1' },
            { value: '2', label: 'Priority 2' },
          ]}
          value={priority}
          onChange={setPriority}
        />
        <TagsInput
          label="Functions"
          description='Pick functions, or "All"'
          placeholder={functionTags.length === 0 ? 'Not set' : undefined}
          data={functionOptions}
          value={functionTags}
          onChange={setFunctionTags}
          clearable
          acceptValueOnBlur
        />
      </Group>
      <Group grow align="flex-start">
        <TextInput label="Arrives (first night)" type="date" value={arriveOn} onChange={(e) => setArriveOn(e.currentTarget.value)} />
        <TextInput
          label="Leaves (check-out)"
          type="date"
          value={leaveOn}
          onChange={(e) => setLeaveOn(e.currentTarget.value)}
          error={!datesOk ? 'Fill in both, with leaving after arriving' : undefined}
        />
      </Group>
      <Checkbox
        label="Needs a lift (cannot manage stairs)"
        description="Fill rooms only puts them at a place with a lift, and the room board flags it otherwise."
        checked={needsLift}
        onChange={(e) => setNeedsLift(e.currentTarget.checked)}
      />
    </FormModal>
  );
}
