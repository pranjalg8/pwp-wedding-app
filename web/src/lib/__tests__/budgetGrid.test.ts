import { describe, expect, it } from 'vitest';
import { buildAreas, buildPlan, forSide, scheduleForSide, sum, toCollect, type BudgetSettings, type PaidRow, type TopicRef } from '../budgetPlan';
import { buildTree } from '../budgetTree';
import { areaGridRows, areaKeys, linePatch, paidPatch, paidRows, paidTotals, parseBudget, paymentRows, paymentTotals } from '../budgetGrid';
import { line } from './fixtures';

const settings = (over: Partial<BudgetSettings> = {}): BudgetSettings => ({
  total_budget: null, funds_available: 500_000, funds_as_of: '2026-11-01', monthly_addition: 0,
  paridhi_funds_available: null, paridhi_monthly_addition: 0, ...over,
});
const today = '2026-12-14';
const rows = [
  line({ id: 'decor-adv', payee: 'Decor', amount: 40_000, due_date: '2026-12-10' }),
  line({ id: 'photo-book', payee: 'Photo', amount: 40_000, due_date: '2026-12-14', paridhi_amount: 20_000 }),
  line({ id: 'rooms', payee: 'Rooms', amount: 120_000, due_date: '2027-02-01', quantity: 20, rate: 6_000, paridhi_amount: 30_000, paridhi_plan: [{ on: '2027-01-10', amount: 10_000 }] }),
];

describe('payments grid rows', () => {
  it('shows the same totals as the month plan, with a subtotal row per month', () => {
    const plan = buildPlan({ pending: rows, paid: [], settings: settings(), today, throughMonth: '2027-02' });
    const grid = paymentRows({ plan, side: 'both', schedule: rows, today });
    const subs = grid.filter((r) => r.kind === 'subtotal');
    expect(subs.map((s) => s.group)).toEqual(['overdue', ...plan.months.map((m) => m.key)]);
    for (const m of plan.months) {
      const s = subs.find((x) => x.group === m.key)!;
      expect(s.amount).toBe(m.due);
      expect(s.balance).toBe(m.balance);
      expect(sum(grid.filter((r) => r.kind === 'line' && r.group === m.key).map((r) => r.amount))).toBe(m.due);
    }
    expect(subs[0].amount).toBe(plan.overdueTotal);
    const totals = paymentTotals({ rows: grid, plan, collect: 0 });
    expect(totals[0].amount).toBe(plan.pendingTotal);
    expect(totals.at(-1)!.balance).toBe(plan.leftAfterAll);
  });

  it('splits each line into Paridhi’s share and yours in Together, and only Together is editable', () => {
    const plan = buildPlan({ pending: rows, paid: [], settings: settings(), today, throughMonth: '2027-02' });
    const both = paymentRows({ plan, side: 'both', schedule: rows, today });
    const photo = both.find((r) => r.lineId === 'photo-book')!;
    expect([photo.paridhi, photo.mine, photo.editable]).toEqual([20_000, 20_000, true]);
    expect(both.find((r) => r.lineId === 'decor-adv')!.late).toBe(4);

    const mine = scheduleForSide(rows, 'pranjal');
    const pPlan = buildPlan({ pending: mine, paid: [], settings: settings(), today, throughMonth: '2027-02', collect: toCollect(rows, 'pranjal') });
    const pRows = paymentRows({ plan: pPlan, side: 'pranjal', schedule: rows, today });
    expect(pRows.filter((r) => r.kind === 'line').every((r) => !r.editable)).toBe(true);
    expect(pRows.find((r) => r.lineId === 'rooms' && !r.inflow)!.whole).toBe(120_000);
    // His "still to pay" in the summary takes off what he collects from Paridhi later; the grid shows that step.
    const totals = paymentTotals({ rows: pRows, plan: pPlan, collect: toCollect(rows, 'pranjal') });
    const net = totals.find((t) => t.group === 'net');
    expect(net?.amount ?? totals[0].amount).toBe(pPlan.pendingTotal);
    if (net) expect(totals[0].amount + totals.find((t) => t.group === 'collect')!.amount).toBeCloseTo(pPlan.pendingTotal, 2);
  });
});

describe('cell edits', () => {
  const rooms = rows[2];
  it('recomputes the amount from quantity x rate', () => {
    expect(linePatch(rooms, 'quantity', '22')).toEqual({ patch: { quantity: 22, amount: 132_000 } });
    expect(linePatch(rooms, 'rate', 5_500)).toEqual({ patch: { rate: 5_500, amount: 110_000 } });
    expect(linePatch(rooms, 'adjustment', '-10,000')).toEqual({ patch: { adjustment: -10_000, amount: 110_000 } });
  });

  it('only takes a typed amount when there is no quantity x rate', () => {
    expect('error' in linePatch(rooms, 'amount', 1)).toBe(true);
    expect(linePatch(rows[0], 'amount', '₹45,000')).toEqual({ patch: { amount: 45_000 } });
    expect('error' in linePatch(rows[0], 'amount', -5)).toBe(true);
  });

  it('keeps Paridhi’s share between her instalments and the whole payment', () => {
    expect('error' in linePatch(rooms, 'paridhi_amount', 130_000)).toBe(true);
    expect('error' in linePatch(rooms, 'paridhi_amount', 5_000)).toBe(true); // her 10,000 instalment is dated
    expect(linePatch(rooms, 'paridhi_amount', 40_000)).toEqual({ patch: { paridhi_amount: 40_000 } });
    expect(linePatch(rows[1], 'paridhi_amount', '')).toEqual({ patch: { paridhi_amount: 0, paridhi_plan: [] } });
    expect('error' in linePatch(rooms, 'rate', 1_000)).toBe(true); // 20 x 1,000 is less than her 30,000
  });

  it('checks names and dates, and leaves quantities from the stay plan alone', () => {
    expect('error' in linePatch(rows[0], 'payee', '  ')).toBe(true);
    expect('error' in linePatch(rows[0], 'due_date', '14/12')).toBe(true);
    expect(linePatch(rows[0], 'due_date', '2027-01-05')).toEqual({ patch: { due_date: '2027-01-05' } });
    expect('error' in linePatch({ ...rooms, basis: 'room_nights' }, 'quantity', 30)).toBe(true);
    expect(parseBudget('')).toEqual({ value: null });
    expect(parseBudget('2,00,000')).toEqual({ value: 200_000 });
  });
});

describe('areas grid rows', () => {
  const topics: TopicRef[] = [
    { id: 't-stay', key: 'stay', label: 'Stay', budget_group: 'wedding' },
    { id: 't-photo', key: 'photo', label: 'Photo', budget_group: 'wedding' },
    { id: 't-ring', key: 'ring', label: 'Ring', budget_group: 'gold' },
    { id: 't-buf', key: 'buffer', label: 'Buffer', budget_group: 'buffer' },
  ];
  const paid: PaidRow[] = [{ id: 'p1', paid_on: '2026-11-02', amount: 50_000, topic_id: 't-ring', paridhi_amount: 0 }];
  const pending = [line({ id: 'a', amount: 100_000, due_date: '2027-01-01', topic_id: 't-stay' }), line({ id: 'b', amount: 7_000, due_date: '2027-01-01', topic_id: 't-buf' })];
  const areaBudgets = [{ id: 'x', topic_id: 't-stay', allocation: 150_000 }, { id: 'y', topic_id: 't-photo', allocation: 275_000 }];

  it('adds area budgets up per header and in total, leaving the buffer outside', () => {
    const tree = buildTree({ topics, paid, pending, side: 'both' });
    const areas = buildAreas({ topics, items: [], paid, pending, areas: areaBudgets, side: 'both' });
    const out = areaGridRows({ tree, topics, areas, side: 'both', open: new Set(areaKeys(tree).concat(['wedding'])) });
    const total = out[0];
    expect([total.budget, total.used, total.left]).toEqual([425_000, 150_000, 275_000]);
    const wedding = out.find((r) => r.rowId === 'wedding')!;
    expect([wedding.budget, wedding.used]).toEqual([425_000, 100_000]);
    expect(out.find((r) => r.rowId === 'wedding/photo')!.left).toBe(275_000); // a budget with nothing scheduled still shows
    expect(out.find((r) => r.rowId === 'wedding/stay')!.budgetEditable).toBe('area');
    expect(out.some((r) => r.kind === 'label')).toBe(true);
    expect(out.at(-2)!.rowId === 'buffer' || out.some((r) => r.rowId === 'buffer')).toBe(true);
  });

  it('uses his header budgets in his own view', () => {
    const tree = buildTree({ topics, paid, pending, side: 'pranjal', budgets: { gold: 60_000, wedding: 300_000 } });
    const areas = buildAreas({ topics, items: [], paid, pending, areas: areaBudgets, side: 'pranjal' });
    const out = areaGridRows({ tree, topics, areas, side: 'pranjal', open: new Set(['total']) });
    expect(out[0].budget).toBe(360_000);
    const gold = out.find((r) => r.rowId === 'gold')!;
    expect([gold.budget, gold.left, gold.budgetEditable]).toEqual([60_000, 10_000, 'header']);
    expect(out.find((r) => r.rowId === 'wedding/stay')).toBeUndefined(); // headers start closed
  });
});

describe('paid grid', () => {
  const paidList: PaidRow[] = [
    { id: 'p1', paid_on: '2026-11-20', amount: 10000, paridhi_amount: 0, topic_id: 't1', payee: 'Venue', verification: 'receipt_checked' },
    { id: 'p2', paid_on: '2026-12-02', amount: 4000, paridhi_amount: 2000, topic_id: 't2', payee: 'Jeweller', verification: 'chat_only' },
    { id: 'p3', paid_on: '2026-12-10', amount: 3000, paridhi_amount: 3000, topic_id: null, payee: 'Her dress' },
  ];

  it('groups by month, newest first, and totals match the summary', () => {
    for (const side of ['both', 'pranjal', 'paridhi'] as const) {
      const rows = paidRows({ paid: paidList, side });
      const total = paidTotals(rows)[0].amount;
      const plan = buildPlan({ pending: [], paid: forSide(paidList, side), settings: null, today: '2026-12-14', throughMonth: '2027-04' });
      expect(total).toBeCloseTo(plan.paidTotal, 2);
    }
    const rows = paidRows({ paid: paidList, side: 'both' });
    expect(rows.map((r) => r.rowId)).toEqual(['p3', 'p2', 'sub:2026-12', 'p1', 'sub:2026-11']);
    expect(rows[2].amount).toBe(7000);
    expect(rows[2].paridhi).toBe(5000);
    expect(rows[2].mine).toBe(2000);
    const totals = paidTotals(rows);
    expect(totals[1].payee).toMatch(/receipt/);
    expect(totals[1].amount).toBe(10000);
  });

  it('shows shares on side views, read-only, and drops payments with no share', () => {
    const mine = paidRows({ paid: paidList, side: 'pranjal' }).filter((r) => r.kind === 'line');
    expect(mine.map((r) => r.paymentId)).toEqual(['p2', 'p1']);
    expect(mine[0].amount).toBe(2000);
    expect(mine[0].whole).toBe(4000);
    expect(mine.every((r) => !r.editable)).toBe(true);
    expect(paidRows({ paid: paidList, side: 'both' }).filter((r) => r.kind === 'line').every((r) => r.editable)).toBe(true);
  });

  it('validates edits to a payment made', () => {
    const p2 = paidList[1];
    expect(paidPatch(p2, 'amount', '1500')).toHaveProperty('error');
    expect(paidPatch(p2, 'amount', '0')).toHaveProperty('error');
    expect(paidPatch(p2, 'amount', '₹5,000')).toEqual({ patch: { amount: 5000 } });
    expect(paidPatch(p2, 'paridhi_amount', '4500')).toHaveProperty('error');
    expect(paidPatch(p2, 'paridhi_amount', '')).toEqual({ patch: { paridhi_amount: 0 } });
    expect(paidPatch(p2, 'payee', '  ')).toHaveProperty('error');
    expect(paidPatch(p2, 'paid_on', '14 Dec')).toHaveProperty('error');
    expect(paidPatch(p2, 'verification', 'receipt_checked')).toEqual({ patch: { verification: 'receipt_checked' } });
    expect(paidPatch(p2, 'purpose', ' ')).toEqual({ patch: { purpose: null } });
  });
});
