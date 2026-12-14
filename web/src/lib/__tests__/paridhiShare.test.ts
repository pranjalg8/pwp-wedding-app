import { describe, expect, it } from 'vitest';
import { buildPlan, paridhiShareSummary, type BudgetSettings, type PaidRow } from '../budgetPlan';
import { line } from './fixtures';

const pay = (over: Partial<PaidRow>): PaidRow => ({ id: 'p', paid_on: '2026-11-01', amount: 0, topic_id: null, paridhi_amount: 0, ...over });

describe("Paridhi's share for Pranjal's cash gap", () => {
  const schedule = [
    line({ id: 'photo', amount: 165_000, paridhi_amount: 137_500, due_date: '2027-02-01' }),
    line({ id: 'ro', amount: 15_000, paridhi_amount: 5_000, due_date: '2026-12-20' }),
    line({ id: 'done', amount: 9_000, paridhi_amount: 3_000, due_date: '2026-11-20', status: 'paid' }),
  ];
  const paid = [
    pay({ id: 'ring', paid_on: '2026-10-29', amount: 166_913, paridhi_amount: 166_913 }),
    pay({ id: 'rent', paid_on: '2026-12-01', amount: 85_686, paridhi_amount: 28_562 }),
    pay({ id: 'mine', paid_on: '2026-12-02', amount: 10_000, paridhi_amount: 0 }),
  ];

  it('splits her share into paid and still to pay, with nothing paid back yet', () => {
    const s = paridhiShareSummary({ schedule, paid, settlements: [], leftAfterAll: -574_834.79 });
    expect(s.paidShare).toBe(195_475);
    expect(s.pendingShare).toBe(142_500);
    expect(s.totalShare).toBe(337_975);
    expect(s.owedForPaid).toBe(195_475);
    expect(s.gapIfPendingSettled).toBe(-432_334.79);
    expect(s.gapIfAllSettled).toBe(-236_859.79);
  });

  it('takes her repayments off what she owes', () => {
    const s = paridhiShareSummary({ schedule, paid, settlements: [{ amount: 166_913 }], leftAfterAll: -574_834.79 });
    expect(s.settled).toBe(166_913);
    expect(s.owedForPaid).toBe(28_562);
    expect(s.gapIfAllSettled).toBe(-403_772.79);
  });

  it('never shows her owing less than nothing', () => {
    expect(paridhiShareSummary({ schedule, paid, settlements: [{ amount: 500_000 }], leftAfterAll: 0 }).owedForPaid).toBe(0);
  });

  it('has no gap figures when funds are not set', () => {
    expect(paridhiShareSummary({ schedule, paid, settlements: [], leftAfterAll: null }).gapIfPendingSettled).toBeNull();
  });
});

describe('repayments in the funds', () => {
  const settings: BudgetSettings = { total_budget: null, funds_available: 100_000, funds_as_of: '2026-11-18', monthly_addition: 0, paridhi_funds_available: null, paridhi_monthly_addition: 0 };
  const base = { pending: [line({ id: 'x', amount: 50_000, due_date: '2026-12-20' })], paid: [pay({ paid_on: '2026-12-01', amount: 30_000 })], settings, today: '2026-12-14', throughMonth: '2026-12' };

  it('adds a repayment after the funds date and ignores one already in the funds figure', () => {
    const plan = buildPlan({ ...base, cashIn: [{ paid_on: '2026-12-05', amount: 10_000 }, { paid_on: '2026-11-10', amount: 7_000 }] });
    expect(plan.fundsNow).toBe(80_000);
    expect(plan.leftAfterAll).toBe(30_000);
  });

  it('is unchanged with no repayments', () => {
    expect(buildPlan(base).leftAfterAll).toBe(20_000);
  });
});
