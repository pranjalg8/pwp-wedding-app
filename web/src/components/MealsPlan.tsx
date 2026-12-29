import { useState } from 'react';
import { Alert, Button, Checkbox, Group, NumberInput, Paper, Select, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { useRealtime } from '../hooks/useRealtime';
import { useEditMode } from '../hooks/useEditMode';
import { useLanguage } from '../hooks/useLanguage';
import { confirmDanger } from '../lib/confirm';
import { firstError } from '../lib/loadState';
import { LoadError } from './PageSkeleton';
import { FormModal } from './FormModal';
import {
  MEAL_DAYS,
  MEAL_ORDER,
  STAFF_GROUP,
  staffPlan,
  mealCost,
  mealLineChecks,
  mealsByDay,
  type LineForMeals,
  type Meal,
  type MealKind,
} from '../lib/meals';

type Site = { id: string; name: string };
const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
function useMealLabels() {
  const { t, lang } = useLanguage();
  const names = {
    breakfast: t('Breakfast', 'Nashta', 'नाश्ता'),
    lunch: t('Lunch', 'Lunch', 'दोपहर का खाना'),
    hi_tea: t('Hi-tea', 'Chai', 'चाय'),
    dinner: t('Dinner', 'Dinner', 'रात का खाना'),
    late_night: t('Late night', 'Der raat', 'देर रात'),
  };
  const day = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  const staff = t(STAFF_GROUP, 'Staff aur drivers', 'स्टाफ़ और ड्राइवर');
  const group = (s: string) => (s === STAFF_GROUP ? staff : s === 'Everyone' ? t(s, 'Sabhi', 'सभी') : s);
  return { t, names, day, staff, group };
}
type Draft = Omit<Meal, 'id'> & { id?: string };
const blank: Draft = {
  meal_date: '2027-02-14',
  meal: 'lunch',
  site_id: null,
  place_text: null,
  for_whom: 'Everyone',
  people: null,
  rate: null,
  menu: null,
  notes: null,
  schedule_id: null,
};

function MealEditor({
  draft,
  sites,
  lines,
  meals,
  onClose,
  onSaved,
}: {
  draft: Draft | 'staff';
  sites: Site[];
  lines: LineForMeals[];
  meals: Meal[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const bulk = draft === 'staff';
  const [d, setD] = useState<Draft>(bulk ? blank : draft);
  const [dates, setDates] = useState<string[]>([]);
  const [kinds, setKinds] = useState<MealKind[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { t, names, day, staff, group } = useMealLabels();
  const plan = staffPlan(dates, kinds, d.people, d.rate, meals);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));
  const valid = bulk
    ? plan.valid && !plan.conflicts.length
    : d.meal_date >= '2027-02-10' &&
      d.meal_date <= '2027-02-18' &&
      (d.people === null || (Number.isInteger(d.people) && d.people >= 0 && d.people <= 2000)) &&
      (d.rate === null || d.rate >= 0);
  const duplicate = t(
    'This group already has that meal. Edit the existing entry.',
    'Is group ka khaana pehle se hai. Usi ko badlein.',
    'इस समूह का खाना पहले से है। उसी को बदलें।',
  );
  const failed = t(
    'Could not save. Check the list before retrying.',
    'Save nahi hua. Dobara koshish se pehle list dekhein.',
    'सहेजा नहीं गया। दोबारा कोशिश से पहले सूची देखें।',
  );
  async function save() {
    setSaving(true);
    const shared = {
      site_id: d.site_id,
      place_text: d.site_id ? null : d.place_text?.trim() || null,
      menu: d.menu?.trim() || null,
      notes: d.notes?.trim() || null,
      schedule_id: d.schedule_id,
      updated_at: new Date().toISOString(),
    };
    const row = {
      ...shared,
      meal_date: d.meal_date,
      meal: d.meal,
      people: d.people,
      rate: d.rate,
      for_whom: d.for_whom.trim() || 'Everyone',
    };
    const table = supabase.from('meals');
    const result = await (
      bulk ? table.insert(plan.rows.map((r) => ({ ...shared, ...r }))) : d.id ? table.update(row).eq('id', d.id) : table.insert(row)
    ).select('id');
    setSaving(false);
    if (result.error || result.data?.length !== (bulk ? plan.rows.length : 1)) {
      setError(result.error?.code === '23505' ? duplicate : failed);
      return false;
    }
    onSaved();
    onClose();
    return true;
  }
  const removeLabel = t('Delete meal', 'Khaana hataayein', 'खाना हटाएँ');
  async function remove() {
    if (
      !d.id ||
      !(await confirmDanger({
        title: removeLabel + '?',
        message: [
          day(d.meal_date),
          names[d.meal],
          group(d.for_whom),
          t('Budget stays unchanged.', 'Budget nahi badlega.', 'बजट नहीं बदलेगा।'),
        ].join(' · '),
        confirmLabel: removeLabel,
        cancelLabel: t('Cancel', 'Rehne dein', 'रद्द करें'),
      }))
    )
      return;
    setSaving(true);
    const result = await supabase.from('meals').delete().eq('id', d.id).select('id');
    setSaving(false);
    if (result.error || !result.data?.length) {
      setError(t('Could not delete', 'Hata nahi paaye', 'हटा नहीं पाए'));
      return;
    }
    onSaved();
    onClose();
  }
  const cost = mealCost(d);
  return (
    <FormModal
      opened
      dirty
      onClose={() => {
        if (!saving) onClose();
      }}
      title={bulk ? staff : d.id ? t('Edit meal', 'Khaana badlein', 'खाना बदलें') : t('Add meal', 'Khaana jodein', 'खाना जोड़ें')}
      onSubmit={save}
      summary={
        bulk
          ? plan.total !== null && [plan.plates, t('plates', 'thali', 'थाली'), '·', inr(plan.total)].join(' ')
          : cost !== null && inr(cost)
      }

      submitting={saving}
      canSubmit={valid}
      error={error}
      successMessage={t('Meal plan saved', 'Khaana save ho gaya', 'खाना सहेजा गया')}
    >
      {bulk ? (
        <>
          <Text>
            {t(
              'Use the same headcount and rate for each selected meal.',
              'Har chune hue khaane ke liye log aur rate ek hi rahenge.',
              'हर चुने हुए खाने के लिए लोगों की संख्या और दर एक ही रहेगी।',
            )}
          </Text>
          <Checkbox.Group label={t('Choose days', 'Din chunein', 'दिन चुनें')} value={dates} onChange={setDates}>
            <Group gap="xs">
              {MEAL_DAYS.map((date) => (
                <Checkbox
                  key={date}
                  value={date}
                  label={day(date)}
                  styles={{ label: { minHeight: 44, display: 'flex', alignItems: 'center' }, body: { alignItems: 'center' } }}
                  size="md"
                />
              ))}
            </Group>
          </Checkbox.Group>
          <Checkbox.Group
            label={t('Choose meals', 'Khaana chunein', 'खाना चुनें')}
            value={kinds}
            onChange={(v) => setKinds(v as MealKind[])}
          >
            <Group gap="xs">
              {MEAL_ORDER.map((k) => (
                <Checkbox
                  key={k}
                  value={k}
                  label={names[k]}
                  styles={{ label: { minHeight: 44, display: 'flex', alignItems: 'center' }, body: { alignItems: 'center' } }}
                  size="md"
                />
              ))}
            </Group>
          </Checkbox.Group>
          {plan.conflicts.length > 0 && (
            <Alert color="red">
              {duplicate} {plan.conflicts.map((r) => day(r.meal_date) + ' ' + names[r.meal]).join(', ')}
            </Alert>
          )}
        </>
      ) : (
        <>
          <TextInput
            type="date"
            label={t('Day', 'Din', 'दिन')}
            value={d.meal_date}
            min="2027-02-10"
            max="2027-02-18"
            onChange={(e) => set('meal_date', e.currentTarget.value)}
          />
          <Select
            label={t('Meal', 'Khaana', 'खाना')}
            data={MEAL_ORDER.map((k) => ({ value: k, label: names[k] }))}
            value={d.meal}
            onChange={(v) => v && set('meal', v as MealKind)}
            allowDeselect={false}
          />
          <TextInput
            label={t('For whom', 'Kiske liye?', 'किसके लिए?')}
            value={d.for_whom}
            maxLength={80}
            onChange={(e) => set('for_whom', e.currentTarget.value)}
          />
        </>
      )}
      <NumberInput
        required={bulk}
        label={t('People per meal', 'Har baar kitne log?', 'हर बार कितने लोग?')}
        min={bulk ? 1 : 0}
        max={2000}
        allowDecimal={false}
        allowNegative={false}
        clampBehavior="none"
        error={d.people !== null && (d.people > 2000 || d.people < (bulk ? 1 : 0)) ? (bulk ? '1–2000' : '0–2000') : undefined}
        value={d.people ?? ''}
        onChange={(v) => set('people', typeof v === 'number' ? v : null)}
      />
      <NumberInput
        required={bulk}
        label={t('Rate per plate', 'Ek thali ka rate', 'एक थाली का दाम')}
        error={
          bulk && d.rate !== null && d.rate > 1000000
            ? t('Maximum ₹10,00,000', 'Zyada se zyada ₹10,00,000', 'अधिकतम ₹10,00,000')
            : undefined
        }
        prefix="₹"
        allowNegative={false}
        decimalScale={2}
        value={d.rate ?? ''}
        onChange={(v) => set('rate', typeof v === 'number' ? v : null)}
      />
      <Select
        label={t('Where', 'Kahaan?', 'कहाँ?')}
        placeholder={t('Other place', 'Koi aur jagah', 'दूसरी जगह')}
        data={sites.map((s) => ({ value: s.id, label: s.name }))}
        value={d.site_id}
        onChange={(v) => set('site_id', v)}
        clearable
      />
      {!d.site_id && (
        <TextInput
          label={t('Place', 'Jagah', 'जगह')}
          value={d.place_text ?? ''}
          onChange={(e) => set('place_text', e.currentTarget.value)}
          maxLength={120}
        />
      )}
      <Select
        label={t('Budget line', 'Budget ka kharcha', 'बजट का खर्च')}
        description={t(
          'Compare only. This won’t change the budget.',
          'Sirf milaan ke liye. Budget nahi badlega.',
          'सिर्फ मिलान के लिए। बजट नहीं बदलेगा।',
        )}
        data={lines.map((l) => ({ value: l.id, label: l.payee }))}
        value={d.schedule_id}
        onChange={(v) => set('schedule_id', v)}
        clearable
        searchable
      />
      <Textarea
        label={t('Menu', 'Menu', 'मेन्यू')}
        value={d.menu ?? ''}
        onChange={(e) => set('menu', e.currentTarget.value)}
        maxLength={500}
        autosize
        minRows={2}
      />
      <Textarea
        label={t('Notes', 'Khaas baat', 'खास बात')}
        value={d.notes ?? ''}
        onChange={(e) => set('notes', e.currentTarget.value)}
        maxLength={500}
        autosize
      />
      {d.id && (
        <Button variant="outline" color="red" disabled={saving} onClick={remove}>
          {removeLabel}
        </Button>
      )}
    </FormModal>
  );
}
export function MealsPlan({ sites }: { sites: Site[] }) {
  const { isUnlocked, requestUnlock } = useEditMode();
  const [loaded, setLoaded] = useState(false);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [lines, setLines] = useState<LineForMeals[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | 'staff' | null>(null);

  async function load() {
    const [m, l] = await Promise.all([
      supabase
        .from('meals')
        .select('id, meal_date, meal, site_id, place_text, for_whom, people, rate, menu, notes, schedule_id')
        .order('meal_date'),
      supabase.from('payment_schedule').select('id, payee, quantity, rate').neq('status', 'cancelled').order('payee'),
    ]);
    const err = firstError(m, l);
    setLoadError(err);
    if (err) return;
    setLoaded(true);
    setMeals((m.data ?? []) as Meal[]);
    setLines(
      ((l.data ?? []) as LineForMeals[]).map((x) => ({
        ...x,
        quantity: x.quantity == null ? null : Number(x.quantity),
        rate: x.rate == null ? null : Number(x.rate),
      })),
    );
  }
  useRealtime(['meals', 'payment_schedule'], load, { immediate: true });

  const siteName = (id: string | null) => (id ? sites.find((s) => s.id === id)?.name : null);
  const checks = mealLineChecks(meals, lines).filter((c) => c.diff !== 0 || c.unpriced > 0);
  const { t, day, names, group, staff } = useMealLabels();
  const crew = meals.filter((m) => m.for_whom === STAFF_GROUP);
  const priced = crew.map(mealCost);
  return (
    <Stack gap="sm" style={{ overflowWrap: 'anywhere' }}>
      <Title order={2} size="h3">
        {t('Meal bookings and costs', 'Khaane ki booking aur kharcha', 'खाने की बुकिंग और खर्च')}
      </Title>
      {loadError ? (
        <LoadError message={loadError} onRetry={() => void load()} />
      ) : !loaded ? (
        <Text role="status">{t('Loading…', 'Aa raha hai…', 'लोड हो रहा है…')}</Text>
      ) : (
        <>
          <Group>
            <Button mih={44} onClick={() => requestUnlock(() => setEditing('staff'))}>
              {staff}
            </Button>
            <Button mih={44} variant="default" onClick={() => requestUnlock(() => setEditing(blank))}>
              {t('Add meal', 'Khaana jodein', 'खाना जोड़ें')}
            </Button>
          </Group>
          {crew.length > 0 && (
            <Text>
              {staff} · {crew.length} {t('meals', 'baar', 'बार')} ·{' '}
              {priced.includes(null)
                ? t('Headcount or rate missing', 'Log ya rate baaki hain', 'संख्या या दाम बाकी हैं')
                : inr(priced.reduce<number>((a, c) => a + (c ?? 0), 0))}
            </Text>
          )}
          {checks.map((c) => (
            <Alert key={c.line.id} color="orange" title={c.line.payee}>
              {t('Priced meals', 'Jinka rate hai', 'तय खर्च')} {inr(c.meals)} · {t('Budget', 'Budget', 'बजट')} {inr(c.budget)}{' '}
              {c.unpriced > 0 && ' · ' + t('Missing count or rate', 'Log ya rate baaki', 'संख्या या दाम बाकी') + ' ' + c.unpriced}
            </Alert>
          ))}
          {mealsByDay(meals).map(({ date, meals: list }) => (
            <Paper key={date} withBorder p="sm" radius="md">
              <Stack gap="xs">
                <Title order={3} size="h4">
                  {day(date)}
                </Title>
                {!list.length && <Text>{t('No meals planned yet', 'Abhi khaana tay nahi hai', 'अभी खाना तय नहीं है')}</Text>}
                {list.map((m) => {
                  const cost = mealCost(m);
                  const label = names[m.meal] + ' · ' + group(m.for_whom);
                  return (
                    <div key={m.id} style={{ borderTop: '1px solid var(--mantine-color-default-border)', paddingTop: 10 }}>
                      <Text fw={600}>{label}</Text>
                      <Text>
                        {siteName(m.site_id) ?? m.place_text ?? t('Place not set', 'Jagah tay nahi', 'जगह तय नहीं')}
                        {m.menu && ' · ' + m.menu}
                      </Text>
                      <Text>
                        {m.people ?? '?'} {t('people', 'log', 'लोग')} × {m.rate === null ? '?' : inr(m.rate)} ={' '}
                        {cost === null ? t('Pending', 'Baaki', 'बाकी') : inr(cost)}
                      </Text>
                      <Button
                        variant="default"
                        mih={44}
                        mt="xs"
                        aria-label={[t('Edit', 'Badlein', 'बदलें'), label, day(date)].join(' ')}
                        onClick={() => requestUnlock(() => setEditing(m))}
                      >
                        {t('Edit', 'Badlein', 'बदलें')}
                      </Button>
                    </div>
                  );
                })}
              </Stack>
            </Paper>
          ))}
          {isUnlocked && editing && (
            <MealEditor draft={editing} meals={meals} sites={sites} lines={lines} onClose={() => setEditing(null)} onSaved={load} />
          )}
        </>
      )}
    </Stack>
  );
}
