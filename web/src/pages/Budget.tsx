import { useHinglish } from '../hooks/useLanguage';
import { DailyCash } from '../components/Readiness';
import { useMemo, useState } from 'react';
import { useRealtime } from '../hooks/useRealtime';
import { Link } from 'react-router-dom';
import { Accordion, Alert, Button, Group, Paper, SegmentedControl, Stack, Table, Tabs, Text } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { notifications } from '@mantine/notifications';
import { supabase, type PlanningItem, type Topic } from '../lib/supabase';
import { QuoteUpload } from '../components/QuoteUpload';
import { PaymentsLedger } from '../components/PaymentsLedger';
import { PlanCheck } from '../components/PlanCheck';
import { BudgetReview } from '../components/BudgetReview';
import { useBudgetFlags } from '../hooks/useBudgetFlags';
import { useStay } from '../hooks/useStay';
import type { Flag, ReviewInput } from '../../../supabase/functions/budget-review/checks';
import type { Payment } from '../components/PaymentEditor';
import { usePlanCounts } from '../hooks/usePlanCounts';
import { planChanges } from '../lib/lineBasis';
import { PaymentEditor } from '../components/PaymentEditor';
import { ItemEditor } from '../components/ItemEditor';
import { Section } from '../components/Section';
import { BudgetSummary } from '../components/BudgetSummary';
import { ParidhiShare } from '../components/ParidhiShare';
import { PaymentsGrid } from '../components/PaymentsGrid';
import { PaidGrid } from '../components/PaidGrid';
import { AreasGrid } from '../components/AreasGrid';
import { buildTree } from '../lib/budgetTree';
import type { HEADER_FIELD, LinePatch, PaidPatch } from '../lib/budgetGrid';
import { AreaBudgetEditor, ScheduleEditor, SettingsEditor } from '../components/BudgetEditors';
import { useBudgetPlan } from '../hooks/useBudgetPlan';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { useEditMode } from '../hooks/useEditMode';
import { SideBySide } from '../components/SideBySide';
import {
  type PaidRow,
  afterPartPayment,
  paridhiShareSummary,
  SCOPE_LABEL,
  SIDE_LABEL,
  buildAreas,
  buildPlan,
  filterScope,
  forSide,
  scheduleForSide,
  settingsForSide,
  sum,
  toCollect,
  withFullFunds,
  type Plan,
  type Scheduled,
  type Scope,
  type Side,
} from '../lib/budgetPlan';
import { KIND_LABEL, STATUS_COLOR, STATUS_LABEL, formatAsOf, formatInr } from '../lib/topicMeta';
import { Dot } from '../components/Dot';
import { EmptyState } from '../components/EmptyState';

type BudgetRow = Pick<PlanningItem, 'id' | 'title' | 'type' | 'status' | 'amount' | 'amount_kind' | 'amount_note' | 'as_of'> & {
  topic: Pick<Topic, 'key' | 'label'>;
};

const isSettled = (s: string) => s === 'decided' || s === 'done';

// Every planner item that carries an amount: the detail behind the figures above, kept for reference.
function AmountsTable() {
  const hx = useHinglish();

  const { isUnlocked } = useEditMode();
  const [rows, setRows] = useState<BudgetRow[]>([]);
  const [editingItem, setEditingItem] = useState<PlanningItem | null>(null);

  // The table only holds the few fields it shows, so load the whole item before editing it.
  async function startEdit(id: string) {
    const { data } = await supabase.from('planning_items').select('*').eq('id', id).single();
    if (data) setEditingItem(data as PlanningItem);
  }

  async function load() {
    const { data } = await supabase
      .from('planning_items')
      .select('id, title, type, status, amount, amount_kind, amount_note, as_of, topic:topics(key, label)')
      .not('amount', 'is', null)
      .order('amount', { ascending: false });
    setRows((data ?? []) as unknown as BudgetRow[]);
  }

  useRealtime(['planning_items'], load, { immediate: true });

  return (
    <>
      <div role="region" tabIndex={0} aria-label={hx('Budget table', 'Kharchon ki list')} style={{ overflowX: 'auto' }}>
        <Table miw={640} highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{hx('Item', 'Cheez')}</Table.Th>
              <Table.Th>{hx('Topic', 'Vishay')}</Table.Th>
              <Table.Th>{hx('Kind', 'Kis tarah ki')}</Table.Th>
              <Table.Th>{hx('Status', 'Sthiti')}</Table.Th>
              <Table.Th ta="right">{hx('Amount', 'Rakam')}</Table.Th>
              {isUnlocked && <Table.Th />}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.id} style={{ opacity: isSettled(r.status) || r.amount_kind === 'paid' ? 1 : 0.75 }}>
                <Table.Td>
                  <Text fw={500}>{r.title}</Text>
                  {r.amount_note && (
                    <Text size="xs" c="dimmed">
                      {r.amount_note}
                      {r.as_of ? hx(` (as of ${formatAsOf(r.as_of)})`, ` (${formatAsOf(r.as_of)} tak)`) : ''}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <Text component={Link} to={`/topics/${r.topic.key}`} size="sm" c="rose">
                    {r.topic.label}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Text size="sm">{KIND_LABEL[r.amount_kind ?? 'quote']}</Text>
                </Table.Td>
                <Table.Td>
                  <Text size="sm">
                    <Dot color={STATUS_COLOR[r.status]} /> {STATUS_LABEL[r.status]}
                  </Text>
                </Table.Td>
                <Table.Td ta="right" fw={600}>
                  {formatInr(r.amount ?? 0)}
                </Table.Td>
                {isUnlocked && (
                  <Table.Td ta="right">
                    <Button size="compact-xs" variant="subtle" onClick={() => startEdit(r.id)}>
                      {hx('Edit', 'Badlein')}
                    </Button>
                  </Table.Td>
                )}
              </Table.Tr>
            ))}
            {rows.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={isUnlocked ? 6 : 5}>
                  <EmptyState
                    compact
                    icon="budget"
                    title={hx('No budgeted items yet', 'Abhi budget mein kuch nahi hai')}
                    hint={hx('Add an amount to an item and it will show up here.', 'Kisi cheez ki rakam daalein, woh yahaan dikhegi.')}
                  />
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </div>

      {isUnlocked && editingItem && (
        <ItemEditor
          key={editingItem.id}
          topicId={editingItem.topic_id}
          item={editingItem}
          opened
          onClose={() => setEditingItem(null)}
          onSaved={load}
        />
      )}
    </>
  );
}

export function Budget() {
  const hx = useHinglish();

  const { isUnlocked } = useEditMode();
  const { dates } = usePlanFacts();
  const { schedule, outside, vendors, settings, areas, paid, items, topics, settlements, loadError, reload, patchLocal } =
    useBudgetPlan();
  const planCounts = usePlanCounts();
  const { sites: staySites, nights: stayNights } = useStay();
  const { flags: storedFlags } = useBudgetFlags();
  const [fixPayment, setFixPayment] = useState<Payment | null>(null);
  const [ledgerDefaults, setLedgerDefaults] = useState<{ payee: string; amount: number; topic_id: string | null } | null>(null);
  const lineChanges = useMemo(() => planChanges(schedule, planCounts), [schedule, planCounts]);
  const [today] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [scheduleEditing, setScheduleEditing] = useState<Scheduled | 'new' | null>(null);
  const [markPaid, setMarkPaid] = useState<Scheduled | null>(null);
  const [paidEditing, setPaidEditing] = useState<PaidRow | 'new' | null>(null);
  const [monthTab, setMonthTab] = useState<string | null>('due');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [areasOpen, setAreasOpen] = useState(false);

  const throughMonth = dates.wedding.start.toLocaleDateString('en-CA').slice(0, 7);
  const [side, setSide] = useState<Side>('both');
  const [scope, setScope] = useState<Scope>('all');
  // One plan per side, so the table can show all three and the sections below follow the toggles. The scope decides which
  // payments are listed and totalled; the funds picture always counts everything, because the money is one pool.
  const plans = useMemo(() => {
    const make = (sd: Side): Plan => {
      const st = settingsForSide(settings, sd);
      const all = buildPlan({
        pending: scheduleForSide(schedule, sd),
        paid: forSide(paid, sd),
        collect: toCollect(schedule, sd),
        cashPaid: sd === 'pranjal' ? paid : undefined,
        settings: st,
        today,
        throughMonth,
      });
      if (scope === 'all') return all;
      const scoped = buildPlan({
        pending: scheduleForSide(filterScope(schedule, topics, scope), sd),
        paid: forSide(filterScope(paid, topics, scope), sd),
        collect: toCollect(filterScope(schedule, topics, scope), sd),
        settings: st,
        today,
        throughMonth,
      });
      return withFullFunds(scoped, all);
    };
    return { both: make('both'), pranjal: make('pranjal'), paridhi: make('paridhi') } as Record<Side, Plan>;
  }, [schedule, paid, settings, topics, scope, today, throughMonth]);
  const plan = plans[side];
  // Paridhi's share for his cash gap. Always counted across everything, because the money is one pool.
  const herShare = useMemo(
    () => paridhiShareSummary({ schedule, paid, settlements, leftAfterAll: plans.pranjal.leftAfterAll }),
    [schedule, paid, settlements, plans],
  );
  // What the review reads: everything in the database, plus the totals this page shows for Everything.
  const reviewInput: ReviewInput = useMemo(() => {
    const st = settingsForSide(settings, 'pranjal');
    const allBoth = buildPlan({ pending: schedule, paid, settings: settingsForSide(settings, 'both'), today, throughMonth });
    const allPranjal = buildPlan({
      pending: scheduleForSide(schedule, 'pranjal'),
      paid: forSide(paid, 'pranjal'),
      collect: toCollect(schedule, 'pranjal'),
      cashPaid: paid,
      settings: st,
      today,
      throughMonth,
    });
    return {
      today,
      schedule: [...schedule, ...outside],
      payments: paid,
      paidItems: items
        .filter((i) => i.id && i.title)
        .map((i) => ({
          id: i.id as string,
          title: i.title as string,
          amount: i.amount,
          amount_kind: i.amount_kind,
          topic_id: i.topic_id,
        })),
      settings: settings
        ? {
            total_budget: settings.total_budget,
            gold_budget: settings.gold_budget ?? null,
            post_wedding_budget: settings.post_wedding_budget ?? null,
          }
        : null,
      topics,
      vendors,
      stayNights,
      staySites,
      displayed: {
        pendingTogether: allBoth.pendingTotal,
        paidTogether: allBoth.paidTotal,
        pendingPranjal: allPranjal.pendingTotal,
        paidPranjal: allPranjal.paidTotal,
      },
    } as ReviewInput;
  }, [schedule, outside, paid, items, settings, topics, vendors, stayNights, staySites, today, throughMonth]);

  // Fix opens the normal editor for whatever the finding is about; the PIN gate and audit trail are the editor's own.
  async function fix(f: Flag) {
    if (f.table === 'payment_schedule') {
      const row = [...schedule, ...outside].find((x) => x.id === f.rowId);
      if (row) setScheduleEditing(row);
    } else if (f.table === 'payments') {
      const { data } = await supabase.from('payments').select('*').eq('id', f.rowId).single();
      if (data) setFixPayment(data as Payment);
    } else if (f.table === 'planning_items') {
      const it = items.find((x) => x.id === f.rowId);
      if (it) setLedgerDefaults({ payee: it.title ?? f.label, amount: it.amount ?? 0, topic_id: it.topic_id });
    } else if (f.table === 'budget_settings') {
      setSettingsOpen(true);
    }
  }
  // The budgets are Pranjal's, one for each header; Everything adds up the ones that are set.
  const viewSettings = useMemo(() => {
    const st = settingsForSide(settings, side);
    if (!st) return st;
    const parts = [settings?.gold_budget ?? null, settings?.total_budget ?? null, settings?.post_wedding_budget ?? null];
    const set = parts.filter((v): v is number => v !== null);
    const total =
      side !== 'pranjal'
        ? null
        : scope === 'gold'
          ? parts[0]
          : scope === 'wedding'
            ? parts[1]
            : scope === 'post_wedding'
              ? parts[2]
              : set.length
                ? sum(set)
                : null;
    return { ...st, total_budget: total };
  }, [settings, side, scope]);
  const treeBudgets = useMemo(
    () => ({
      gold: settings?.gold_budget ?? null,
      wedding: settings?.total_budget ?? null,
      post_wedding: settings?.post_wedding_budget ?? null,
    }),
    [settings],
  );
  const scopedTopics = useMemo(
    () => (scope === 'all' ? topics : topics.filter((t) => (t.budget_group ?? 'wedding') === scope)),
    [topics, scope],
  );
  const scopedPaid = useMemo(() => (scope === 'all' ? paid : filterScope(paid, topics, scope)), [paid, topics, scope]);
  const areaRows = useMemo(
    () => buildAreas({ topics: scopedTopics, items, paid, pending: schedule, areas, side }),
    [scopedTopics, items, paid, schedule, areas, side],
  );
  const notScheduled = sum(areaRows.map((r) => r.notScheduled));
  // The areas grid rolls payments up the same way the tree did: areas, then headers, with the buffer kept apart.
  const areaTree = useMemo(
    () =>
      buildTree({
        topics: scopedTopics,
        paid: filterScope(paid, topics, scope),
        pending: filterScope(schedule, topics, scope),
        side,
        budgets: treeBudgets,
      }),
    [scopedTopics, paid, schedule, topics, scope, side, treeBudgets],
  );
  const collect = useMemo(
    () => (side === 'pranjal' ? toCollect(scope === 'all' ? schedule : filterScope(schedule, topics, scope), 'pranjal') : 0),
    [schedule, topics, scope, side],
  );

  // A cell changed in a grid: show it at once, save it, and reload either way so the page matches the database.
  // The database checks edit-mode sign-in and keeps the audit trail, as for the editors.
  async function saveLine(id: string, patch: LinePatch) {
    patchLocal({ line: { id, patch } });
    const { error } = await supabase.from('payment_schedule').update(patch).eq('id', id);
    if (error) notifications.show({ color: 'red', title: hx('Could not save', 'Save nahi hua'), message: error.message });
    await reload();
  }
  async function savePaid(id: string, patch: PaidPatch) {
    patchLocal({ payment: { id, patch } });
    const { error } = await supabase.from('payments').update(patch).eq('id', id);
    if (error) notifications.show({ color: 'red', title: hx('Could not save', 'Save nahi hua'), message: error.message });
    await reload();
  }
  async function saveArea(topicId: string, allocation: number | null) {
    patchLocal({ area: { topic_id: topicId, allocation } });
    const { error } =
      allocation === null
        ? await supabase.from('budget_areas').delete().eq('topic_id', topicId)
        : await supabase.from('budget_areas').upsert([{ topic_id: topicId, allocation }], { onConflict: 'topic_id' });
    if (error) notifications.show({ color: 'red', title: hx('Could not save', 'Save nahi hua'), message: error.message });
    await reload();
  }
  async function saveHeader(field: (typeof HEADER_FIELD)[keyof typeof HEADER_FIELD], value: number | null) {
    patchLocal({ settings: { [field]: value } });
    const { error } = await supabase
      .from('budget_settings')
      .update({ [field]: value })
      .eq('id', 1);
    if (error) notifications.show({ color: 'red', title: hx('Could not save', 'Save nahi hua'), message: error.message });
    await reload();
  }
  // The contingency buffer is kept outside the budget, so Everything does not count it against the budgets.
  const outsideBudget = useMemo(() => {
    if (scope !== 'all') return 0;
    const buffer = scheduleForSide(schedule, side === 'both' ? 'both' : side).filter(
      (p) => p.status === 'pending' && topics.find((t) => t.id === p.topic_id)?.budget_group === 'buffer',
    );
    return sum(buffer.map((p) => p.amount));
  }, [schedule, topics, scope, side]);

  // Marking a payment as paid records it in the ledger first. If less than the scheduled amount was paid, the rest
  // stays on the schedule as still to pay; otherwise the scheduled payment is marked paid and linked to the ledger entry.
  async function afterPaid(p: Scheduled, paymentId?: string, amountPaid?: number, paridhiPaid?: number) {
    if (!paymentId) return reload();
    const remaining = p.amount - (amountPaid ?? p.amount);
    const { error } =
      remaining > 0.005
        ? await supabase
            .from('payment_schedule')
            .update(afterPartPayment(p, amountPaid ?? p.amount, paridhiPaid))
            .eq('id', p.id)
        : await supabase.from('payment_schedule').update({ status: 'paid', paid_payment_id: paymentId }).eq('id', p.id);
    if (error) {
      notifications.show({
        color: 'red',
        title: hx('Payment saved, schedule not updated', 'Payment save hui, lekin schedule nahi badla'),
        message: error.message,
      });
    } else if (remaining > 0.005) {
      notifications.show({
        color: 'teal',
        message: hx(
          `Payment recorded. ${formatInr(remaining)} is still to pay.`,
          `Payment darj hui. Abhi ${formatInr(remaining)} dene hain.`,
        ),
      });
    }
    await reload();
  }

  // Close a line that needs no payment in the ledger: included at no charge, or paid by someone else.
  async function settle(p: Scheduled) {
    const { error } = await supabase.from('payment_schedule').update({ status: 'paid' }).eq('id', p.id);
    if (error) notifications.show({ color: 'red', title: hx('Could not save', 'Save nahi hua'), message: error.message });
    else notifications.show({ color: 'teal', message: hx(`${p.payee} is marked done.`, `${p.payee} ki payment poori ho gayi.`) });
    await reload();
  }

  return (
    <Stack gap="xl">
      {loadError && (
        <Alert color="red" variant="light" title={hx('The budget could not be loaded', 'Budget nahi khula')}>
          <Group justify="space-between" gap="sm">
            <Text size="sm">
              {hx(
                'The figures below may be out of date or empty. Check your connection and try again.',
                'Neeche ke aankde puraane ya khaali ho sakte hain. Internet check karke phir koshish karein.',
              )}
            </Text>
            <Button size="compact-sm" variant="light" color="red" onClick={() => void reload()}>
              {hx('Try again', 'Phir koshish karein')}
            </Button>
          </Group>
        </Alert>
      )}
      <PageHeader
        title="Budget"
        subtitle={hx(
          'What is paid, what is still to pay, and whether each month is covered.',
          'Kitna diya, kitna baaki hai aur har mahine ke liye paise kaafi hain ya nahi.',
        )}
        action={<QuoteUpload topics={topics} />}
      />

      <div className="budget-filters">
        <SegmentedControl
          value={side}
          onChange={(v) => setSide(v as Side)}
          data={(['both', 'pranjal', 'paridhi'] as Side[]).map((s) => ({
            value: s,
            label: s === 'both' ? hx(SIDE_LABEL[s], 'Dono') : SIDE_LABEL[s],
          }))}
          aria-label={hx('Whose share to show', 'Kiska hissa dikhaayein')}
        />
        <SegmentedControl
          value={scope}
          onChange={(v) => setScope(v as Scope)}
          data={(['all', 'wedding', 'gold', 'post_wedding'] as Scope[]).map((s) => ({
            value: s,
            label: hx(SCOPE_LABEL[s], { all: 'Sab', gold: 'Sona', wedding: 'Shaadi', post_wedding: 'Shaadi ke baad' }[s]),
          }))}
          aria-label={hx('Which spending to show', 'Kaunsa kharcha dikhaayein')}
        />
      </div>

      <Section
        title={hx('Where the money stands', 'Paiso ka hisaab')}
        hint={hx(
          'Paid, still to pay, and the funds you have to cover it.',
          'Kitna diya, kitna baaki hai aur kitne paise taiyaar hain.',
        )}
      >
        <Stack gap="md">
          {scope !== 'all' && (
            <Text size="xs" c="dimmed">
              {hx('Showing', 'Sirf')}{' '}
              {hx(SCOPE_LABEL[scope].toLowerCase(), { gold: 'sona', wedding: 'shaadi', post_wedding: 'shaadi ke baad' }[scope])}{' '}
              {hx(
                'only. The budget has three headers: Gold (the jewellery), Wedding, and Post-wedding (the honeymoon and the new home). Funds are one pool, so funds available, the month balances and "left after paying all" count all of them together.',
                'dikh raha hai. Budget ke teen hisse hain – sona, shaadi aur shaadi ke baad ke kharche (honeymoon aur naya ghar). Haath mein paise, mahine ka balance aur sab dene ke baad bachat mein teenon shaamil hain.',
              )}
            </Text>
          )}
          <DailyCash key={side} opening={plan.fundsNow} today={today} items={scheduleForSide(schedule, side)} />
          <BudgetSummary
            side={side}
            plan={plan}
            settings={viewSettings}
            notScheduled={notScheduled}
            outsideBudget={outsideBudget}
            today={today}
            onEditSettings={() => setSettingsOpen(true)}
          />
          {side !== 'paridhi' && (
            <ParidhiShare summary={herShare} settlements={settlements} isUnlocked={isUnlocked} onSaved={reload} />
          )}
          <BudgetReview input={reviewInput} stored={storedFlags} onFix={(f) => void fix(f)} />
        </Stack>
      </Section>

      <Section
        title={hx('Month by month', 'Har mahine ka hisaab')}
        hint={hx(
          'Still to pay: what falls due each month and the funds left after paying it, with overdue payments counted from today. Paid: the payments already made, month by month.',
          'Baaki mein har mahine ki denadaari aur uske baad bache paise hain. Beeti tareekh ki rakam aaj se gini hai. Diya mein mahine ke hisaab se ho chuki payments hain.',
        )}
      >
        <Tabs value={monthTab} onChange={setMonthTab} keepMounted={false}>
          <Tabs.List mb="sm">
            <Tabs.Tab value="due">
              {hx('Still to pay,', 'Baaki,')} {formatInr(plan.pendingTotal)}
            </Tabs.Tab>
            <Tabs.Tab value="paid">
              {hx('Paid,', 'Diya,')} {formatInr(plan.paidTotal)}
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="due">
            <PlanCheck changes={lineChanges} isUnlocked={isUnlocked} onSaved={reload} />
            <PaymentsGrid
              plan={plan}
              side={side}
              schedule={schedule}
              topics={topics}
              today={today}
              collect={collect}
              isUnlocked={isUnlocked}
              onAdd={() => setScheduleEditing('new')}
              onPaid={setMarkPaid}
              onSettle={(p) => void settle(p)}
              onEdit={setScheduleEditing}
              onSave={saveLine}
            />
          </Tabs.Panel>
          <Tabs.Panel value="paid">
            <PaidGrid
              paid={scopedPaid}
              side={side}
              topics={topics}
              isUnlocked={isUnlocked}
              onAdd={() => setPaidEditing('new')}
              onEdit={setPaidEditing}
              onSave={savePaid}
            />
          </Tabs.Panel>
        </Tabs>
      </Section>

      <Section
        title={hx('Whose share', 'Kiska hissa')}
        hint={hx(
          "Each person's part of the money side by side. Pick a column to see the page for that person.",
          'Dono ka hisaab saath dekhein. Kisi ek ka hisaab dekhne ke liye uska column chunein.',
        )}
      >
        <SideBySide plans={plans} side={side} onPick={setSide} />
      </Section>

      <Section
        title={hx('By area', 'Mad ke hisaab se')}
        hint={hx(
          "Each area's budget against what is paid and still to pay, rolled up into its header. Open an area to see its payments.",
          'Har mad ka budget, diya aur baaki. Payments dekhne ke liye mad kholein.',
        )}
      >
        <AreasGrid
          tree={areaTree}
          topics={scopedTopics}
          areas={areaRows}
          side={side}
          isUnlocked={isUnlocked}
          onEditBudgets={() => setAreasOpen(true)}
          onSaveArea={saveArea}
          onSaveHeader={saveHeader}
        />
      </Section>

      <Section
        title={hx('The records', 'Poora hisaab')}
        hint={hx(
          'The payments made and every planner item with an amount, for checking the figures above.',
          'Upar ke aankde jaanchne ke liye sabhi payments aur rakam waali cheezein.',
        )}
      >
        <Accordion variant="separated" radius="md" multiple>
          <Accordion.Item value="ledger">
            <Accordion.Control>
              <Text fw={600} size="sm">
                {hx('Payments made (', 'Diya hua (')}
                {paid.length}), {formatInr(plan.paidTotal)}
              </Text>
            </Accordion.Control>
            <Accordion.Panel>
              <PaymentsLedger topics={topics} vendors={vendors} />
            </Accordion.Panel>
          </Accordion.Item>
          {outside.filter((p) => p.status !== 'cancelled').length > 0 && (
            <Accordion.Item value="outside">
              <Accordion.Control>
                <Text fw={600} size="sm">
                  {hx('Outside the budget (', 'Budget ke baahar (')}
                  {outside.filter((p) => p.status !== 'cancelled').length}),{' '}
                  {formatInr(outside.filter((p) => p.status !== 'cancelled').reduce((a, p) => a + p.amount, 0))}
                </Text>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap={6}>
                  <Text size="xs" c="dimmed">
                    {hx(
                      'Tracked here but paid by someone else, so not counted in the budget or the month-by-month plan.',
                      'Iska paisa koi aur de raha hai. Ise budget aur mahine ke hisaab mein nahi gina hai.',
                    )}
                  </Text>
                  {outside
                    .filter((p) => p.status !== 'cancelled')
                    .map((p) => (
                      <Group key={p.id} justify="space-between" wrap="nowrap" gap="xs">
                        <Text size="sm" style={{ minWidth: 0 }} truncate>
                          {p.payee}
                          <Text span size="xs" c="dimmed">
                            , {p.status === 'paid' ? 'paid' : hx(`due ${p.due_date}`, `${p.due_date} tak dena hai`)}
                          </Text>
                        </Text>
                        <Group gap={6} wrap="nowrap">
                          <Text size="sm">{formatInr(p.amount)}</Text>
                          {isUnlocked && p.status === 'pending' && (
                            <Button size="sm" variant="light" onClick={() => void settle(p)}>
                              {hx('Mark done', 'Poora hua')}
                            </Button>
                          )}
                          {isUnlocked && (
                            <Button size="sm" variant="subtle" onClick={() => setScheduleEditing(p)}>
                              {hx('Edit', 'Badlein')}
                            </Button>
                          )}
                        </Group>
                      </Group>
                    ))}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          )}
          <Accordion.Item value="items">
            <Accordion.Control>
              <Text fw={600} size="sm">
                {hx('Everything with an amount', 'Saari rakam waali cheezein')}
              </Text>
            </Accordion.Control>
            <Accordion.Panel>
              <Paper p={0} style={{ overflow: 'hidden' }}>
                <AmountsTable />
              </Paper>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Section>

      {isUnlocked && scheduleEditing && (
        <ScheduleEditor
          key={scheduleEditing === 'new' ? 'new' : scheduleEditing.id}
          payment={scheduleEditing === 'new' ? null : scheduleEditing}
          topics={topics}
          vendors={vendors}
          opened
          onClose={() => setScheduleEditing(null)}
          onSaved={reload}
        />
      )}
      {isUnlocked && paidEditing && (
        <PaymentEditor
          key={paidEditing === 'new' ? 'new' : paidEditing.id}
          payment={
            paidEditing === 'new'
              ? null
              : {
                  ...paidEditing,
                  payee: paidEditing.payee ?? '',
                  method: paidEditing.method ?? null,
                  reference: paidEditing.reference ?? null,
                  purpose: paidEditing.purpose ?? null,
                  verification: paidEditing.verification ?? 'chat_only',
                  verification_note: paidEditing.verification_note ?? null,
                }
          }
          topics={topics}
          vendors={vendors}
          opened
          onClose={() => setPaidEditing(null)}
          onSaved={() => void reload()}
        />
      )}
      {isUnlocked && markPaid && (
        <PaymentEditor
          key={markPaid.id}
          payment={null}
          topics={topics}
          vendors={vendors}
          defaults={{
            payee: markPaid.payee,
            amount: markPaid.amount,
            purpose: markPaid.note,
            topic_id: markPaid.topic_id,
            paridhi_amount: markPaid.paridhi_amount,
            vendor_id: markPaid.vendor_id,
          }}
          opened
          onClose={() => setMarkPaid(null)}
          onSaved={(id, amount, share) => afterPaid(markPaid, id, amount, share)}
        />
      )}
      {isUnlocked && fixPayment && (
        <PaymentEditor
          key={fixPayment.id}
          payment={fixPayment}
          topics={topics}
          vendors={vendors}
          opened
          onClose={() => setFixPayment(null)}
          onSaved={() => void reload()}
        />
      )}
      {isUnlocked && ledgerDefaults && (
        <PaymentEditor
          key={`new-${ledgerDefaults.payee}`}
          payment={null}
          topics={topics}
          vendors={vendors}
          defaults={{ payee: ledgerDefaults.payee, amount: ledgerDefaults.amount, topic_id: ledgerDefaults.topic_id }}
          opened
          onClose={() => setLedgerDefaults(null)}
          onSaved={() => void reload()}
        />
      )}
      {isUnlocked && settingsOpen && (
        <SettingsEditor settings={settings} opened onClose={() => setSettingsOpen(false)} onSaved={reload} />
      )}
      {isUnlocked && areasOpen && (
        <AreaBudgetEditor topics={topics} areas={areas} opened onClose={() => setAreasOpen(false)} onSaved={reload} />
      )}
    </Stack>
  );
}
