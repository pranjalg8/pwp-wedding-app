import { expect, it } from 'vitest';
import { filterReplies, collectionFor } from './replyFilters';
import type { Item } from './ReplyDetails';
const row = (
  card: Item['data']['card'],
  answer: Item['data']['answer'],
  order = 'paridhi',
): Item => ({
  createdAt: 'now',
  id: card,
  data: {
    name: 'Example',
    order,
    card,
    answer,
    status: 'new',
    headcount: answer === 'no' ? 0 : 2,
  },
});
const wedding = row('both', 'both', 'pranjal'),
  eve = row('baraat', '15'),
  reception = row('reception', 'yes'),
  no = row('15feb', 'no');
const rows = [wedding, eve, reception, no];
it('separates reception and directs reviews to the correct collection', () => {
  expect(filterReplies(rows, 'paridhi', '26', 'all', 'all', '')).toEqual([
    reception,
  ]);
  expect(collectionFor(reception)).toBe('reception-rsvp');
  expect(collectionFor(eve)).toBe('wedding-rsvp');
  expect(filterReplies(rows, 'pranjal', 'all', 'new', 'all', '')).toEqual([
    wedding,
  ]);
});
it('filters on answers, with declines attributed to invited dates', () => {
  expect(filterReplies(rows, 'all', '14', 'all', 'all', '')).toEqual([wedding]);
  expect(filterReplies(rows, 'all', '15', 'coming', 'all', '')).toEqual([
    wedding,
    eve,
  ]);
  expect(filterReplies(rows, 'all', '15', 'declined', 'all', '')).toEqual([no]);
  expect(filterReplies(rows, 'all', '15', 'all', 'baraat', 'EXAM')).toEqual([
    eve,
  ]);
  expect(
    filterReplies([row('both', '14')], 'all', '15', 'all', 'all', ''),
  ).toEqual([]);
});
