import { useLanguage } from '../hooks/useLanguage';
import { useState } from 'react';
import { Checkbox, SimpleGrid, NumberInput, Select, TagsInput, Textarea, TextInput } from '@mantine/core';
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
  const { t } = useLanguage();
  const meals = {
    veg: t(FOOD_LABEL.veg, 'Shakahari', 'शाकाहारी'),
    jain: t(FOOD_LABEL.jain, 'Jain', 'जैन'),
    non_veg: t(FOOD_LABEL.non_veg, 'Maansahari', 'मांसाहारी'),
    mixed: t(FOOD_LABEL.mixed, 'Dono', 'दोनों'),
    no_onion_garlic: t(FOOD_LABEL.no_onion_garlic, 'Bina pyaaz lehsun', 'बिना प्याज़ लहसुन'),
  };
  const kinds = {
    guest: t(KIND_LABEL.guest, 'Mehmaan', 'मेहमान'),
    family: t(KIND_LABEL.family, 'Parivaar', 'परिवार'),
    staff: t(KIND_LABEL.staff, 'Staff', 'स्टाफ़'),
  };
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
  const dirty = useDirty([
    name,
    members,
    group,
    relation,
    location,
    persons,
    roomsIn,
    roomsOut,
    priority,
    functionTags,
    kind,
    needsLift,
    food,
    kids,
    arriveOn,
    leaveOn,
    owner,
  ]);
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
      title={
        guest
          ? t('Edit household', 'Parivaar ki jaankari badlein', 'परिवार की जानकारी बदलें')
          : t('Add household', 'Parivaar jodein', 'परिवार जोड़ें')
      }
      onSubmit={save}
      canSubmit={valid}
      submitting={saving}
      dirty={dirty}
      error={error}
      successMessage={() => `${name.trim()} · ${t('Saved', 'Save ho gaya', 'सहेजा गया')}`}
    >
      <TextInput
        label={t('Name (head of household)', 'Parivaar ke mukhiya ka naam', 'परिवार के मुखिया का नाम')}
        value={name}
        onChange={(e) => setName(e.currentTarget.value)}
        required
      />
      <Textarea
        label={t('Family members coming', 'Aane waalon ke naam', 'आने वालों के नाम')}
        value={members}
        onChange={(e) => setMembers(e.currentTarget.value)}
        autosize
        minRows={1}
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={t('Group', 'Group', 'समूह')}
          placeholder={t('e.g. Relatives', 'Jaise rishtedaar', 'जैसे रिश्तेदार')}
          value={group}
          onChange={(e) => setGroup(e.currentTarget.value)}
        />
        <TextInput label={t('Relation', 'Rishta', 'रिश्ता')} value={relation} onChange={(e) => setRelation(e.currentTarget.value)} />
      </SimpleGrid>
      <Select
        label={t('Handled by', 'Zimmedaari', 'ज़िम्मेदारी')}
        description={
          owner
            ? t('Who sends their invite and follows up', 'Nyota kaun bhejega', 'न्योता कौन भेजेगा')
            : t(
                'Leave empty to go by the group (Friends-Anjul: Pranjal, Friends-Puru: Puru, others: Papa)',
                'Khaali chhodne par group ke hisaab se zimmedaari milegi.',
                'खाली छोड़ने पर समूह के अनुसार ज़िम्मेदारी मिलेगी।',
              )
        }
        clearable={!guest}
        placeholder={t('By group', 'Group ke hisaab se', 'समूह के अनुसार')}
        data={OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] }))}
        value={owner}
        onChange={(v) => setOwner((v as Owner | null) ?? (guest ? owner : null))}
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={t('Where they live', 'Kahaan rehte hain', 'कहाँ रहते हैं')}
          value={location}
          onChange={(e) => setLocation(e.currentTarget.value)}
        />
        <Select
          label={t('Kind', 'Kaun hain', 'कौन हैं')}
          allowDeselect={false}
          data={(Object.keys(KIND_LABEL) as GuestKind[]).map((v) => ({ value: v, label: kinds[v] }))}
          value={kind}
          onChange={(v) => v && setKind(v as GuestKind)}
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <NumberInput
          label={t('People', 'Kul log', 'कुल लोग')}
          min={0}
          allowDecimal={false}
          value={persons}
          onChange={setPersons}
          required
        />
        <NumberInput
          label={t('Rooms at the main stay', 'Mukhya hotel mein kamre', 'मुख्य होटल में कमरे')}
          description={t(
            'Use 0.5 when a household is willing to share a room.',
            'Kamra baant sakte hain toh 0.5 likhein.',
            'कमरा बाँट सकते हैं तो 0.5 लिखें।',
          )}
          min={0}
          step={0.5}
          decimalScale={1}
          value={roomsIn}
          onChange={setRoomsIn}
        />
        <NumberInput
          label={t('Rooms elsewhere', 'Doosri jagah kamre', 'दूसरी जगह कमरे')}
          min={0}
          step={0.5}
          decimalScale={1}
          value={roomsOut}
          onChange={setRoomsOut}
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Select
          label={t('Food', 'Khaana', 'खाना')}
          placeholder={t('Not said yet', 'Pata nahi', 'पता नहीं')}
          clearable
          data={FOOD_ORDER.map((f) => ({ value: f, label: meals[f] }))}
          value={food}
          onChange={setFood}
        />
        <NumberInput
          label={t('Kids among them', 'Inmein bachche', 'इनमें बच्चे')}
          min={0}
          allowDecimal={false}
          value={kids}
          onChange={setKids}
          error={!kidsOk ? t('No more than the number of people', 'Kul logon se zyada nahi', 'कुल लोगों से ज़्यादा नहीं') : undefined}
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Select
          label={t('Priority', 'Prathmikta', 'प्राथमिकता')}
          placeholder={t('Not set', 'Tay nahi', 'तय नहीं')}
          clearable
          data={[
            { value: '1', label: 'Priority 1' },
            { value: '2', label: 'Priority 2' },
          ]}
          value={priority}
          onChange={setPriority}
        />
        <TagsInput
          label={t('Functions', 'Rasmein', 'रस्में')}
          description={t('Pick functions, or "All"', 'Rasmein chunein ya All', 'रस्में चुनें या All')}
          placeholder={functionTags.length === 0 ? t('Not set', 'Tay nahi', 'तय नहीं') : undefined}
          data={functionOptions}
          value={functionTags}
          onChange={setFunctionTags}
          clearable
          acceptValueOnBlur
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={t('Arrives (first night)', 'Pehli raat', 'पहली रात')}
          type="date"
          value={arriveOn}
          onChange={(e) => setArriveOn(e.currentTarget.value)}
        />
        <TextInput
          label={t('Leaves (check-out)', 'Jaane ki tareekh', 'जाने की तारीख')}
          type="date"
          value={leaveOn}
          onChange={(e) => setLeaveOn(e.currentTarget.value)}
          error={
            !datesOk
              ? t(
                  'Fill in both, with leaving after arriving',
                  'Dono tareekhein bharein. Jaane ki tareekh aane ke baad honi chahiye.',
                  'दोनों तारीखें भरें। जाने की तारीख आने के बाद होनी चाहिए।',
                )
              : undefined
          }
        />
      </SimpleGrid>
      <Checkbox
        label={t(
          'Needs a lift (cannot manage stairs)',
          'Lift chahiye (seedhiyaan nahi chadh sakte)',
          'लिफ़्ट चाहिए (सीढ़ियाँ नहीं चढ़ सकते)',
        )}
        description={t(
          'Fill rooms only puts them at a place with a lift, and the room board flags it otherwise.',
          'Kamra chunte waqt lift ka dhyaan rakhein.',
          'कमरा चुनते समय लिफ़्ट का ध्यान रखें।',
        )}
        checked={needsLift}
        onChange={(e) => setNeedsLift(e.currentTarget.checked)}
      />
    </FormModal>
  );
}
