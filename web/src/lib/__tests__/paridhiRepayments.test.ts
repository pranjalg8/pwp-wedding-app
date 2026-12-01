import { describe, expect, it } from 'vitest';
import { afterPartPayment, buildPlan, repaymentsForSide, takePlan, type BudgetSettings, type PaidRow } from '../budgetPlan';
import { line } from './fixtures';

const fridge: PaidRow = {
  id: 'pay1', paid_on: '2026-11-26', payee: 'Fridge', amount: 30000, topic_id: 't', paridhi_amount: 10000,
  paridhi_plan: [{ on: '2026-11-20', amount: 1000 }, { on: '2026-12-01', amount: 4000 }, { on: '2027-01-01', amount: 5000 }],
};

describe('takePlan', () => {
  it('takes the earliest instalments and cuts the one that crosses', () => {
    const [a, b] = takePlan([{ on: '2027-02-01', amount: 300 }, { on: '2027-01-01', amount: 500 }], 600);
    expect(a).toEqual([{ on: '2027-01-01', amount: 500 }, { on: '2027-02-01', amount: 100 }]);
    expect(b).toEqual([{ on: '2027-02-01', amount: 200 }]);
  });
});

describe('afterPartPayment with a plan', () => {
  it('leaves the line the later instalments, within its share', () => {
    const r = afterPartPayment({ amount: 30000, paridhi_amount: 10000, adjustment: 0, paridhi_plan: [{ on: '2027-01-01', amount: 6000 }, { on: '2027-02-01', amount: 4000 }] }, 15000);
    expect(r.paridhi_amount).toBe(5000);
    expect(r.paridhi_plan).toEqual([{ on: '2027-01-01', amount: 1000 }, { on: '2027-02-01', amount: 4000 }]);
  });
});

describe('repaymentsForSide', () => {
  it('is money coming in for Pranjal, skipping what is already in the funds', () => {
    const r = repaymentsForSide([fridge], 'pranjal', '2026-11-25');
    expect(r.map((x) => [x.due_date, x.amount, x.inflow, x.repayment])).toEqual([['2026-12-01', -4000, true, true], ['2027-01-01', -5000, true, true]]);
  });
  it('is money to pay for Paridhi and nothing together', () => {
    expect(repaymentsForSide([fridge], 'paridhi', null).map((x) => x.amount)).toEqual([1000, 4000, 5000]);
    expect(repaymentsForSide([fridge], 'both', null)).toEqual([]);
  });
});

describe('buildPlan with incoming money', () => {
  const settings: BudgetSettings = { total_budget: null, funds_available: 10000, funds_as_of: '2026-11-25', monthly_addition: 0, paridhi_funds_available: null, paridhi_monthly_addition: 0 };
  it('counts it in the balance, not in what is still to pay; a late one lands this month', () => {
    const incoming = repaymentsForSide([{ ...fridge, paridhi_plan: [{ on: '2026-11-28', amount: 2000 }, { on: '2027-01-01', amount: 5000 }] }], 'pranjal', '2026-11-25');
    const plan = buildPlan({ pending: [line({ id: 'l1', amount: 15000, due_date: '2027-01-10' })], paid: [], settings, today: '2026-12-01', throughMonth: '2027-01', incoming });
    expect(plan.pendingTotal).toBe(15000);
    expect(plan.pendingCount).toBe(1);
    expect(plan.months.map((m) => [m.key, m.balance])).toEqual([['2026-12', 12000], ['2027-01', 2000]]);
  });
});
