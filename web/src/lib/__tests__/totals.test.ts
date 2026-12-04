import { describe, expect, it } from 'vitest';
import { countByStatus } from '../guestStatus';
import { budgetTotals } from '../topicMeta';

describe('budgetTotals', () => {
  it('adds the ledger, and only pending lines that count in the budget', () => {
    expect(
      budgetTotals(
        [{ amount: '100.10' }, { amount: 200.2 }],
        [
          { amount: 50, status: 'pending', in_budget: true },
          { amount: '25', status: 'pending', in_budget: false },
          { amount: 10, status: 'cancelled', in_budget: true },
          { amount: 5, status: 'paid', in_budget: true },
        ]
      )
    ).toEqual({ paid: 300.3, toPay: 50 });
  });
});

describe('countByStatus', () => {
  const guests = ['a', 'b', 'c', 'd'].map((id) => ({ id, persons: 2 }));
  const row = (guest_id: string, coming = 0) => ({ guest_id, coming, maybe: 0, declined: 0 });
  const rows = [row('a'), row('b'), row('c', 2)];
  it('separates invites still to send from replies being waited for', () => {
    const { counts } = countByStatus(guests, rows, { a: { stage: 'not_sent' }, b: { stage: 'sent' }, c: { stage: 'replied' }, d: { stage: 'not_invited' } });
    expect([counts.to_send, counts.waiting, counts.coming, counts.not_invited].map((c) => c.households)).toEqual([1, 1, 1, 1]);
  });
  it('calls nobody unsent until the sends have loaded', () => {
    const { counts } = countByStatus(guests, rows);
    expect([counts.to_send.households, counts.waiting.households]).toEqual([0, 2]);
  });
});
