import { expect, it } from 'vitest';
import type { Guest } from '../../components/GuestEditor';
import { lookupIndex, lookupMatches } from '../lookup';

const guest = {
  id: '1',
  name: 'Test Family',
  location: 'New Delhi',
  extra: { nickname: 'Nani' },
  family_members: 'सीमा',
} as unknown as Guest;
const index = lookupIndex(guest, [
  { guest_id: '1', id: 'a', rank: 0, person: 'Test contact', kind: 'phone', value: '+91 0000-123 456' },
  { guest_id: '1', id: 'b', rank: 1, person: 'Other', kind: 'phone', value: '9999' },
  { guest_id: '2', id: 'c', rank: 1, person: 'Third', kind: 'phone', value: '8888' },
]);
it('matches a partial name, nickname and city in any order', () => {
  for (const q of ['delhi NAN', 'सीम', 'conta fam', 'नहीं']) expect(lookupMatches(index, q)).toBe(q !== 'नहीं');
});
it('matches formatted numbers including Devanagari digits', () => {
  for (const q of ['१२३४५६', '0000 123-456', '+91 (0000) 123 456']) expect(lookupMatches(index, q)).toBe(true);
});
it('keeps households and numbers separate', () => {
  for (const q of ['45699', '8888', 'third', '+']) expect(lookupMatches(index, q)).toBe(false);
});
