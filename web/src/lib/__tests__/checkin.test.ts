import { expect, it } from 'vitest';
import type { Guest } from '../../components/GuestEditor';
import { checkinDay, checkinLink } from '../checkin';
import { lookupMatches } from '../lookup';

const day = '2027-02-14',
  next = '2027-02-15';
const guest = (id: string, name: string): Guest => ({
  id,
  name,
  persons: 5,
  extra: { nickname: id === 'a' ? 'Nani' : '' },
  side: 'bride',
  list_group: null,
  relation: null,
  family_members: null,
  rooms_inside: 0,
  rooms_outside: 0,
  location: null,
  priority: null,
  functions: null,
  sort_order: 0,
});
const guests = [guest('b', 'Beena'), guest('a', 'Asha'), guest('c', 'Chitra')];
const invite = (guest_id: string, coming: number, event_date = day) => ({
  id: guest_id + event_date,
  guest_id,
  event_date,
  coming,
  declined: 0,
  maybe: 0,
});
const write = (guest_id: string, people: number, event_date = day) => ({ guest_id, event_date, people });
const invites = [invite('a', 3), invite('b', 1), invite('c', 2, next)];
it('keeps partial arrivals and extra guests distinct on the same day', () => {
  const result = checkinDay(day, guests, invites, [write('a', 1), write('b', 3), write('a', 5, next)], []);
  expect(result).toMatchObject({ expected: 4, arrived: 4, remaining: 2, extra: 2 });
  expect(result.rows.map((r) => r.guest.id)).toEqual(['a', 'b']);
});
it('counts pending and declined arrivals as extra, along with prior arrivals without invitations', () => {
  const rows = [
    { ...invite('a', 0), maybe: 3 },
    { ...invite('b', 0), declined: 5 },
  ];
  const result = checkinDay(day, guests, rows, [write('c', 1), write('b', 2)], []);
  expect(result).toMatchObject({ expected: 0, arrived: 3, remaining: 0, extra: 3 });
  expect(result.rows).toHaveLength(3);
  expect(result.rows[2].invite).toBeUndefined();
});
it('applies latest edits including undo without double counting or changing original RSVPs', () => {
  const result = checkinDay(day, guests, invites, [write('a', 3), write('a', 0), write('c', 0)], []);
  expect(result).toMatchObject({ arrived: 0, remaining: 4 });
  expect(result.rows).toHaveLength(2);
});
it('includes a requested household on an uninvited date without changing totals', () => {
  const result = checkinDay(day, guests, invites, [], [], 'c');
  expect(result.rows[2]).toMatchObject({ invite: undefined, expected: 0, arrived: 0 });
  expect(result.expected).toBe(4);
});
it('looks up a household by nickname or contact phone including Hindi digits', () => {
  const result = checkinDay(
    day,
    guests,
    invites,
    [],
    [{ id: 'phone', guest_id: 'a', kind: 'phone', value: '+91 0000-123 456', person: 'Friend', rank: 0 }],
  );
  for (const q of ['नहीं', '123456', 'Nani', 'friend', '१२३४५६']) {
    expect(result.rows.filter((r) => lookupMatches(r.index, q)).map((r) => r.guest.id)).toEqual(q === 'नहीं' ? [] : ['a']);
  }
});
it('links schedules by date and household pages by date and guest', () => {
  expect(checkinLink(day)).toBe('/check-in?date=2027-02-14');
  expect(checkinLink(next, 'a&b')).toBe('/check-in?guest=a%26b&date=2027-02-15');
});
