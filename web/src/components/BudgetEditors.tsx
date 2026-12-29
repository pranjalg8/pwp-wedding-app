import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Button, Checkbox, Group, Modal, NumberInput, ScrollArea, Select, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { useProfile } from '../hooks/useProfile';
import type { AreaBudget, BudgetSettings, Scheduled, ShareInstalment, TopicRef, Vendor } from '../lib/budgetPlan';
import { lineAmount } from '../lib/budgetPlan';
import { confirmDanger } from '../lib/confirm';

const NEW = '__new__';
const todayIso = () => new Date().toLocaleDateString('en-CA');
const n = (v: number | string) => (v === '' ? null : Number(v));

// The same day in a later month, kept inside shorter months, as YYYY-MM-DD.
function addMonthsIso(iso: string, k: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate());
  return `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Add or edit a payment that is still to be made. Changes are recorded in the audit log by a database trigger.
export function ScheduleEditor({
  payment,
  topics,
  vendors,
  opened,
  onClose,
  onSaved,
}: {
  payment: Scheduled | null;
  topics: TopicRef[];
  vendors: Vendor[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const hx = useHinglish();

  const { profile } = useProfile();
  const [payee, setPayee] = useState(payment?.payee ?? '');
  const [amount, setAmount] = useState<number | string>(payment?.amount ?? '');
  const [due, setDue] = useState(payment?.due_date ?? '');
  const [topicId, setTopicId] = useState<string | null>(payment?.topic_id ?? null);
  const [note, setNote] = useState(payment?.note ?? '');
  const [estimate, setEstimate] = useState(payment?.is_estimate ?? false);
  const [paridhi, setParidhi] = useState<number | string>(payment?.paridhi_amount ?? 0);
  const [plan, setPlan] = useState<{ on: string; amount: number | string }[]>(payment?.paridhi_plan?.map((i) => ({ ...i })) ?? []);
  const [vendorId, setVendorId] = useState<string | null>(payment?.vendor_id ?? null);
  const [newVendor, setNewVendor] = useState('');
  const [quantity, setQuantity] = useState<number | string>(payment?.quantity ?? '');
  const [unit, setUnit] = useState(payment?.unit ?? '');
  const [rate, setRate] = useState<number | string>(payment?.rate ?? '');
  const [adjustment, setAdjustment] = useState<number | string>(payment?.adjustment ?? 0);
  const [inBudget, setInBudget] = useState(payment?.in_budget !== false);
  const [spreadMonths, setSpreadMonths] = useState<number | string>(3);
  const [spreadStart, setSpreadStart] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountNum = Number(amount);
  const paridhiNum = Number(paridhi) || 0;
  const planSum = plan.reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const planOk = plan.every((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.on) && Number(i.amount) > 0) && planSum <= paridhiNum + 0.005;
  const adjustmentNum = Number(adjustment) || 0;
  const worked = lineAmount(n(quantity), n(rate), adjustmentNum);
  const valid =
    payee.trim() !== '' &&
    amount !== '' &&
    Number.isFinite(amountNum) &&
    amountNum >= 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(due) &&
    paridhiNum >= 0 &&
    paridhiNum <= amountNum &&
    planOk;

  async function save() {
    setSaving(true);
    setError(null);
    let vendor_id = vendorId;
    if (vendorId === NEW && newVendor.trim()) {
      const { data, error: err } = await supabase.from('vendors').insert({ name: newVendor.trim() }).select('id').single();
      if (err) {
        setSaving(false);
        return setError(
          err.code === '23505'
            ? hx('A vendor with that name already exists; pick it from the list.', 'Yeh vendor pehle se hai. List se chunein.')
            : err.message,
        );
      }
      vendor_id = data.id as string;
    } else if (vendorId === NEW) vendor_id = null;
    const fields = {
      vendor_id,
      quantity: n(quantity),
      unit: unit.trim() || null,
      rate: n(rate),
      adjustment: adjustmentNum,
      in_budget: inBudget,
      payee: payee.trim(),
      amount: amountNum,
      due_date: due,
      topic_id: topicId,
      note: note.trim() || null,
      is_estimate: estimate,
      paridhi_amount: paridhiNum,
      paridhi_due_date: null,
      paridhi_plan: paridhiNum > 0 ? plan.map((i): ShareInstalment => ({ on: i.on, amount: Number(i.amount) })) : [],
    };
    const res = payment
      ? await supabase.from('payment_schedule').update(fields).eq('id', payment.id)
      : await supabase.from('payment_schedule').insert({ ...fields, created_by: profile?.id ?? null });
    setSaving(false);
    if (res.error) return setError(res.error.message);
    onSaved();
    onClose();
  }

  async function remove() {
    if (!payment) return;
    const ok = await confirmDanger({
      title: hx('Remove this scheduled payment?', 'Yeh payment schedule se hataayein?'),
      message: hx(
        `The payment to ${payment.payee} will come off the schedule. It was never paid, so nothing in the ledger changes. This is recorded in the activity log.`,
        `${payment.payee} ki payment schedule se hategi. Paisa nahi diya tha, isliye diye hue paiso ka record nahi badlega. Yeh badlaav activity mein darj hoga.`,
      ),
      confirmLabel: hx('Remove payment', 'Payment hataayein'),
    });
    if (!ok) return;
    setSaving(true);
    const { error: err } = await supabase.from('payment_schedule').delete().eq('id', payment.id);
    setSaving(false);
    if (err) return setError(err.message);
    onSaved();
    onClose();
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={payment ? hx('Edit payment due', 'Baaki payment badlein') : hx('Add a payment due', 'Baaki payment jodein')}
      centered
    >
      <Stack>
        <TextInput
          label={hx('Pay to', 'Kise dena hai')}
          placeholder={hx('e.g. Photographer, second instalment', 'Jaise photographer ki doosri kisht')}
          value={payee}
          onChange={(e) => setPayee(e.currentTarget.value)}
          required
        />
        <Group grow align="flex-start">
          <Select
            label={hx('Vendor', 'Vendor')}
            placeholder={hx('Not set', 'Tay nahi')}
            clearable
            searchable
            data={[
              ...vendors.map((v) => ({ value: v.id, label: v.name })),
              { value: NEW, label: hx('+ New vendor', '+ Naya vendor') },
            ]}
            value={vendorId}
            onChange={setVendorId}
          />
          {vendorId === NEW && (
            <TextInput
              label={hx("New vendor's name", 'Naye vendor ka naam')}
              value={newVendor}
              onChange={(e) => setNewVendor(e.currentTarget.value)}
              maxLength={120}
            />
          )}
        </Group>
        <Group grow align="flex-start">
          <NumberInput
            label={hx('Quantity', 'Ginti')}
            placeholder="e.g. 10"
            min={0}
            decimalScale={2}
            value={quantity}
            onChange={setQuantity}
          />
          <TextInput
            label={hx('Unit', 'Ikai')}
            placeholder={hx('rooms, plates', 'kamre, plate')}
            value={unit}
            onChange={(e) => setUnit(e.currentTarget.value)}
            maxLength={30}
          />
          <NumberInput
            label={hx('Rate', 'Dar')}
            prefix="₹"
            thousandSeparator=","
            thousandsGroupStyle="lakh"
            decimalScale={2}
            min={0}
            value={rate}
            onChange={setRate}
          />
        </Group>
        {n(quantity) !== null && n(rate) !== null && (
          <NumberInput
            label={hx('Plus or minus a fixed amount', 'Tay rakam jodein ya ghataayein')}
            description={hx('Use a minus for an advance already paid.', 'Pehle diye advance ke aage minus lagaayein.')}
            prefix="₹"
            thousandSeparator=","
            thousandsGroupStyle="lakh"
            decimalScale={2}
            value={adjustment}
            onChange={setAdjustment}
          />
        )}
        {payment?.basis && (
          <Text size="xs" c="dimmed">
            {hx('The quantity follows the', 'Ginti ka aadhaar hai')}{' '}
            {payment.basis === 'room_nights'
              ? hx('rooms booked', 'book kiye kamre')
              : hx('people on the room board', 'kamron mein log')}
            {hx('. The Budget page tells you when it changes.', '. Badlaav Budget par dikhega.')}
          </Text>
        )}
        {worked !== null && worked !== amountNum && (
          <Group gap="xs">
            <Text size="xs" c="dimmed">
              {quantity} {unit || 'x'} {hx('at ₹', 'ki dar ₹')}
              {Number(rate).toLocaleString('en-IN')}
              {adjustmentNum
                ? hx(
                    `, ${adjustmentNum < 0 ? 'less' : 'plus'} ₹${Math.abs(adjustmentNum).toLocaleString('en-IN')},`,
                    `, ${adjustmentNum < 0 ? 'ghataayein' : 'jodein'} ₹${Math.abs(adjustmentNum).toLocaleString('en-IN')},`,
                  )
                : ''}{' '}
              {hx('is ₹', 'ka kul ₹')}
              {worked.toLocaleString('en-IN')}
              {amount !== ''
                ? hx(
                    `, the amount below is ₹${amountNum.toLocaleString('en-IN')}`,
                    `, neeche ki rakam ₹${amountNum.toLocaleString('en-IN')}`,
                  )
                : ''}
              .
            </Text>
            <Button size="compact-xs" variant="light" onClick={() => setAmount(worked)}>
              {hx('Use ₹', 'Lagaayein ₹')}
              {worked.toLocaleString('en-IN')}
            </Button>
          </Group>
        )}
        <Group grow align="flex-start">
          <NumberInput
            label={hx('Amount', 'Rakam')}
            prefix="₹"
            thousandSeparator=","
            thousandsGroupStyle="lakh"
            decimalScale={2}
            min={0}
            value={amount}
            onChange={setAmount}
            required
          />
          <TextInput
            label={hx('Due on', 'Kab dena hai')}
            type="date"
            value={due}
            onChange={(e) => setDue(e.currentTarget.value)}
            required
          />
        </Group>
        <NumberInput
          label={hx('Of which Paridhi pays', 'Ismein Paridhi ka hissa')}
          description={hx(
            `Her share of the amount above. Pranjal pays ${amountNum > 0 ? `₹${Math.max(0, amountNum - paridhiNum).toLocaleString('en-IN')}` : 'the rest'}. Leave 0 if Pranjal pays it all.`,
            `Is rakam mein Paridhi ka hissa. Pranjal ${amountNum > 0 ? '₹' + Math.max(0, amountNum - paridhiNum).toLocaleString('en-IN') : 'baaki'} dega. Agar Pranjal sab dega toh 0 rakhein.`,
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          decimalScale={2}
          min={0}
          value={paridhi}
          onChange={setParidhi}
        />
        {paridhiNum > 0 && (
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {hx("Paridhi's instalments", 'Paridhi ki kishtein')}
            </Text>
            <Text size="xs" c="dimmed">
              {hx(
                'Dates she pays her share on. Whatever is not listed is paid by Pranjal and collected from her with no set date. If she pays after the due date, Pranjal covers it until then and his plan shows her paying back.',
                'Paridhi kab kitna degi. Bina tareekh waala hissa Pranjal dekar baad mein lega. Der se aayi kisht bhi tab tak Pranjal dega aur uske hisaab mein waapsi dikhegi.',
              )}
            </Text>
            {plan.map((i, idx) => (
              <Group key={idx} gap="xs" wrap="nowrap" align="flex-end">
                <TextInput
                  type="date"
                  aria-label={hx(`Instalment ${idx + 1} date`, `Kisht ${idx + 1} ki tareekh`)}
                  value={i.on}
                  onChange={(e) => setPlan((p) => p.map((x, j) => (j === idx ? { ...x, on: e.currentTarget.value } : x)))}
                  style={{ flex: 1 }}
                />
                <NumberInput
                  aria-label={hx(`Instalment ${idx + 1} amount`, `Kisht ${idx + 1} ki rakam`)}
                  prefix="₹"
                  thousandSeparator=","
                  thousandsGroupStyle="lakh"
                  decimalScale={2}
                  min={0}
                  value={i.amount}
                  onChange={(v) => setPlan((p) => p.map((x, j) => (j === idx ? { ...x, amount: v } : x)))}
                  style={{ flex: 1 }}
                />
                <Button size="compact-sm" variant="subtle" color="red" onClick={() => setPlan((p) => p.filter((_, j) => j !== idx))}>
                  {hx('Remove', 'Hataayein')}
                </Button>
              </Group>
            ))}
            <Group gap="xs" align="flex-end">
              <Button size="compact-sm" variant="light" onClick={() => setPlan((p) => [...p, { on: due, amount: '' }])}>
                {hx('Add an instalment', 'Kisht jodein')}
              </Button>
            </Group>
            <Group gap="xs" align="flex-end" wrap="wrap">
              <NumberInput
                label={hx('Or spread over', 'Ya itni kishton mein baantein')}
                suffix=" months"
                min={1}
                max={24}
                value={spreadMonths}
                onChange={setSpreadMonths}
                w={140}
              />
              <TextInput
                label={hx('Starting', 'Shuruaat')}
                type="date"
                value={spreadStart}
                onChange={(e) => setSpreadStart(e.currentTarget.value)}
                w={160}
              />
              <Button
                size="compact-md"
                variant="light"
                disabled={!/^\d{4}-\d{2}-\d{2}$/.test(spreadStart) || !(Number(spreadMonths) >= 1)}
                onClick={() => {
                  const k = Math.floor(Number(spreadMonths));
                  const each = Math.floor((paridhiNum / k) * 100) / 100;
                  setPlan(
                    Array.from({ length: k }, (_, j) => ({
                      on: addMonthsIso(spreadStart, j),
                      amount: j === k - 1 ? Math.round((paridhiNum - each * (k - 1)) * 100) / 100 : each,
                    })),
                  );
                }}
              >
                {hx('Spread evenly', 'Barabar baantein')}
              </Button>
            </Group>
            {planSum > paridhiNum + 0.005 ? (
              <Text size="xs" c="red">
                {hx('The instalments add up to more than her share.', 'Kishton ka jod Paridhi ke hisse se zyada hai.')}
              </Text>
            ) : paridhiNum - planSum > 0.005 ? (
              <Text size="xs" c="dimmed">
                ₹{(paridhiNum - planSum).toLocaleString('en-IN')}{' '}
                {hx('has no date: Pranjal pays it and collects it later.', 'ki tareekh nahi hai. Pranjal dekar baad mein lega.')}
              </Text>
            ) : null}
          </Stack>
        )}
        <Select
          label={hx('Area', 'Mad')}
          placeholder={hx('Not set', 'Tay nahi')}
          clearable
          searchable
          data={topics.map((t) => ({ value: t.id, label: t.label }))}
          value={topicId}
          onChange={setTopicId}
        />
        <Checkbox
          label={hx('Counts in the budget', 'Budget mein ginein')}
          description={hx(
            'Untick for something tracked here but paid by someone else (the parents, say). It then stays out of the budget and the month-by-month plan.',
            'Agar koi aur, jaise mummy-papa, de rahe hain toh tick hataayein. Yeh budget aur mahine ke hisaab se baahar rahega.',
          )}
          checked={inBudget}
          onChange={(e) => setInBudget(e.currentTarget.checked)}
        />
        {amount !== '' && amountNum === 0 && (
          <Text size="xs" c="dimmed">
            {hx(
              '₹0 marks it as included at no charge, so it stays on the plan without costing anything.',
              '₹0 se bina kharche ke plan mein shaamil rahega.',
            )}
          </Text>
        )}
        <Checkbox
          label={hx('This amount is an estimate', 'Yeh andaaza hai')}
          description={hx(
            'Tick it until you know the real figure. Estimates are shown with a marker and totalled separately.',
            'Asli rakam pata lagne tak tick rakhein. Andaaze alag dikhte aur judte hain.',
          )}
          checked={estimate}
          onChange={(e) => setEstimate(e.currentTarget.checked)}
        />
        <Textarea label={hx('Note', 'Tippani')} value={note} onChange={(e) => setNote(e.currentTarget.value)} autosize minRows={2} />
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Group justify="space-between">
          {payment ? (
            <Button variant="subtle" color="red" onClick={remove} disabled={saving}>
              {hx('Remove', 'Hataayein')}
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} loading={saving} disabled={!valid}>
            {hx('Save', 'Save karein')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// The overall budget and the money available. Payments made after the "as of" date are taken off the funds
// automatically, so the figure stays right as payments are recorded.
export function SettingsEditor({
  settings,
  opened,
  onClose,
  onSaved,
}: {
  settings: BudgetSettings | null;
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const hx = useHinglish();

  const [total, setTotal] = useState<number | string>(settings?.total_budget ?? '');
  const [postTotal, setPostTotal] = useState<number | string>(settings?.post_wedding_budget ?? '');
  const [goldTotal, setGoldTotal] = useState<number | string>(settings?.gold_budget ?? '');
  const [funds, setFunds] = useState<number | string>(settings?.funds_available ?? '');
  const [asOf, setAsOf] = useState(settings?.funds_as_of ?? todayIso());
  const [monthly, setMonthly] = useState<number | string>(settings?.monthly_addition ?? 0);
  const [pFunds, setPFunds] = useState<number | string>(settings?.paridhi_funds_available ?? '');
  const [pMonthly, setPMonthly] = useState<number | string>(settings?.paridhi_monthly_addition ?? 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = ((funds === '' && pFunds === '') || /^\d{4}-\d{2}-\d{2}$/.test(asOf)) && Number(monthly) >= 0 && Number(pMonthly) >= 0;

  async function save() {
    setSaving(true);
    setError(null);
    const { error: err } = await supabase
      .from('budget_settings')
      .update({
        total_budget: n(total),
        post_wedding_budget: n(postTotal),
        gold_budget: n(goldTotal),
        funds_available: n(funds),
        funds_as_of: funds === '' && pFunds === '' ? null : asOf,
        monthly_addition: Number(monthly) || 0,
        paridhi_funds_available: n(pFunds),
        paridhi_monthly_addition: Number(pMonthly) || 0,
      })
      .eq('id', 1);
    setSaving(false);
    if (err) return setError(err.message);
    onSaved();
    onClose();
  }

  return (
    <Modal opened={opened} onClose={onClose} title={hx('Budget and funds', 'Budget aur paise')} centered>
      <Stack>
        <NumberInput
          label={hx("Pranjal's gold budget", 'Pranjal ka sone ka budget')}
          description={hx(
            'Optional. The jewellery, kept apart from the wedding budget.',
            'Zaroori nahi. Gehne shaadi ke budget se alag hain.',
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={goldTotal}
          onChange={setGoldTotal}
        />
        <NumberInput
          label={hx("Pranjal's wedding budget", 'Pranjal ka shaadi ka budget')}
          description={hx(
            'Optional. The most Pranjal plans to spend on the wedding itself.',
            'Zaroori nahi. Shaadi par Pranjal ka zyada se zyada kharcha.',
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={total}
          onChange={setTotal}
        />
        <NumberInput
          label={hx("Pranjal's post-wedding budget", 'Shaadi ke baad Pranjal ka budget')}
          description={hx(
            'Optional. The honeymoon and the new home, kept apart from the wedding budget.',
            'Zaroori nahi. Honeymoon aur naya ghar alag hain.',
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={postTotal}
          onChange={setPostTotal}
        />
        <NumberInput
          label={hx("Pranjal's funds available", 'Pranjal ke paas paise')}
          description={hx(
            'The money Pranjal has ready for the wedding, as it stands on the date below.',
            'Neeche ki tareekh par Pranjal ke paas shaadi ke liye taiyaar rakam.',
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={funds}
          onChange={setFunds}
        />
        <Group grow align="flex-start">
          <TextInput
            label={hx('Funds as of', 'Kis tareekh tak')}
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.currentTarget.value)}
            disabled={funds === '' && pFunds === ''}
          />
          <NumberInput
            label={hx('Pranjal adds each month', 'Pranjal har mahine jodta hai')}
            description={hx('Optional', 'Zaroori nahi')}
            prefix="₹"
            thousandSeparator=","
            thousandsGroupStyle="lakh"
            min={0}
            value={monthly}
            onChange={setMonthly}
            disabled={funds === ''}
          />
        </Group>
        <NumberInput
          label={hx("Paridhi's funds available", 'Paridhi ke paas paise')}
          description={hx(
            'The money Paridhi has ready for the wedding, as of the same date. Optional.',
            'Usi tareekh par Paridhi ke paas shaadi ke liye taiyaar rakam. Zaroori nahi.',
          )}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={pFunds}
          onChange={setPFunds}
        />
        <NumberInput
          label={hx('Paridhi adds each month', 'Paridhi har mahine jodti hai')}
          description={hx('Optional', 'Zaroori nahi')}
          prefix="₹"
          thousandSeparator=","
          thousandsGroupStyle="lakh"
          min={0}
          value={pMonthly}
          onChange={setPMonthly}
          disabled={pFunds === ''}
        />
        <Text size="xs" c="dimmed">
          {hx(
            'Payments you record after the "as of" date come off the funds automatically. The monthly amount is added at the start of each month after that date, so the month-by-month view shows a running balance.',
            'Is tareekh ke baad ki payments apne aap ghatti hain. Agle mahine se har mahine ki shuruaat mein nayi rakam judti hai.',
          )}
        </Text>
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Button onClick={save} loading={saving} disabled={!valid}>
          {hx('Save', 'Save karein')}
        </Button>
      </Stack>
    </Modal>
  );
}

// A budget per area. Leave an area blank for no budget.
export function AreaBudgetEditor({
  topics,
  areas,
  opened,
  onClose,
  onSaved,
}: {
  topics: TopicRef[];
  areas: AreaBudget[];
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const hx = useHinglish();

  const [values, setValues] = useState<Record<string, number | string>>(() =>
    Object.fromEntries(topics.map((t) => [t.id, areas.find((a) => a.topic_id === t.id)?.allocation ?? ''])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    const keep = topics.filter((t) => Number(values[t.id]) > 0).map((t) => ({ topic_id: t.id, allocation: Number(values[t.id]) }));
    const drop = topics.filter((t) => !(Number(values[t.id]) > 0) && areas.some((a) => a.topic_id === t.id)).map((t) => t.id);
    if (keep.length > 0) {
      const { error: err } = await supabase.from('budget_areas').upsert(keep, { onConflict: 'topic_id' });
      if (err) {
        setSaving(false);
        return setError(err.message);
      }
    }
    if (drop.length > 0) {
      const { error: err } = await supabase.from('budget_areas').delete().in('topic_id', drop);
      if (err) {
        setSaving(false);
        return setError(err.message);
      }
    }
    setSaving(false);
    onSaved();
    onClose();
  }

  const total = topics.reduce((a, t) => a + (Number(values[t.id]) || 0), 0);

  return (
    <Modal opened={opened} onClose={onClose} title={hx('Budget for each area', 'Har mad ka budget')} centered>
      <Stack>
        <ScrollArea.Autosize mah={420} offsetScrollbars>
          <Stack gap="xs">
            {topics.map((t) => (
              <Group key={t.id} justify="space-between" wrap="nowrap" gap="sm">
                <Text size="sm">{t.label}</Text>
                <NumberInput
                  aria-label={hx(`Budget for ${t.label}`, `${t.label} ka budget`)}
                  placeholder={hx('None', 'Koi nahi')}
                  prefix="₹"
                  thousandSeparator=","
                  thousandsGroupStyle="lakh"
                  min={0}
                  w={150}
                  value={values[t.id]}
                  onChange={(v) => setValues((o) => ({ ...o, [t.id]: v }))}
                />
              </Group>
            ))}
          </Stack>
        </ScrollArea.Autosize>
        <Text size="sm">
          {hx('Added up:', 'Kul')} <b>₹{total.toLocaleString('en-IN')}</b>
        </Text>
        {error && (
          <Text c="red" size="sm">
            {error}
          </Text>
        )}
        <Button onClick={save} loading={saving}>
          {hx('Save', 'Save karein')}
        </Button>
      </Stack>
    </Modal>
  );
}
