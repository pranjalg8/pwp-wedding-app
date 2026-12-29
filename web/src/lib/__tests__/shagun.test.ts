import { it, expect } from 'vitest';
import { validGift, giftTotals, type Gift } from '../shagun';
const row: Gift = { person: 'A', direction: 'received', amount: 501, gift: null, occasion: null };
it('keeps given and received money separate and leaves physical gifts unvalued', () => {
  expect(giftTotals([row, { ...row, amount: null, gift: 'Flowers' }, { ...row, direction: 'given', amount: 101 }])).toEqual({
    given: 101,
    received: 501,
  });
});
it('requires a person and either a gift or valid whole rupees', () => {
  expect(validGift({ ...row, amount: null, gift: 'Book' })).toBe(true);
  expect(validGift({ ...row, person: ' ' })).toBe(false);
  for (const amount of [0, -1, 12.5, 2147483648, null]) expect(validGift({ ...row, amount, gift: ' ' })).toBe(false);
});
