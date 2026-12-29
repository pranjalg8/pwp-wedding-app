import { expect, it } from 'vitest';
import { checkinDates, newArrivalTotal } from '../checkinView';
const a = '2027-02-14',
  b = '2027-02-15';
const rows = [
  { guest_id: 'a', event_date: a },
  { guest_id: 'b', event_date: b },
];
it('respects the household date and India midnight for a general visit', () => {
  const now = new Date('2027-02-14T18:30:00Z');
  expect(checkinDates(rows, null, null, now).date).toBe(b);
  expect(checkinDates(rows, 'a', null, now).date).toBe(a);
  expect(checkinDates(rows, 'a', b, now).date).toBe(b);
});
it('requires a deliberate date after an invalid deep link', () => {
  expect(checkinDates(rows, null, 'bad').date).toBe('');
  expect(checkinDates([], null, null).days).toEqual([]);
});
it('accepts total corrections including zero and Hindi digits but rejects repeat and invalid counts', () => {
  expect(newArrivalTotal('०', 2, 3)).toBe(0);
  expect(newArrivalTotal('३', 2, 3)).toBe(3);
  for (const value of ['', '   ', '+1', '-1', '1.5', '1e0', '2', '4']) expect(newArrivalTotal(value, 2, 3)).toBeNull();
});
