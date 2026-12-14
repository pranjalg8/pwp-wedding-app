import { describe, expect, it } from 'vitest';
import { paridhiShareSummary, type PaidRow } from '../budgetPlan';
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

  it('splits her share into already paid (before and after the funds date) and still to pay', () => {
    const s = paridhiShareSummary({ schedule, paid, fundsAsOf: '2026-11-18', leftAfterAll: -574_834.79 });
    expect(s.paidShare).toBe(195_475);
    expect(s.paidShareSinceFunds).toBe(28_562);
    expect(s.paidShareBeforeFunds).toBe(166_913);
    expect(s.pendingShare).toBe(142_500);
    expect(s.totalShare).toBe(337_975);
  });

  it('shows how far his gap closes as she settles', () => {
    const s = paridhiShareSummary({ schedule, paid, fundsAsOf: '2026-11-18', leftAfterAll: -574_834.79 });
    expect(s.gapIfPendingSettled).toBe(-432_334.79);
    expect(s.gapIfAllSinceFundsSettled).toBe(-403_772.79);
  });

  it('has no gap figures when funds are not set', () => {
    const s = paridhiShareSummary({ schedule, paid, fundsAsOf: null, leftAfterAll: null });
    expect(s.gapIfPendingSettled).toBeNull();
    expect(s.paidShareSinceFunds).toBe(0);
  });
});
