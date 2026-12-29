import { describe, it, expect } from 'vitest';
import { readiness, liquidity } from '../readiness';
import { passengerForecast, arrivalsByDay, departuresByDay, type Pickup } from '../transport';
import type { Guest } from '../../components/GuestEditor';
import type { StayRoom } from '../rooms';
import type { StaySite } from '../stay';
import { papaByNight } from '../papaAlloc';
const date = '2027-02-14',
  next = '2027-02-15';
const g = {
  id: 'g',
  name: 'Test',
  persons: 5,
  rooms_inside: 1,
  rooms_outside: 0,
  arrive_on: date,
  leave_on: '2027-02-16',
  needs_lift: false,
  extra: { papa_alloc_24nov: { people: 3, hotel_sai: { [date]: 1, [next]: 1 } } },
  side: 'groom',
  list_group: null,
  relation: null,
  family_members: null,
  location: null,
  priority: null,
  functions: null,
  sort_order: 1,
} satisfies Guest;
const sites = [{ id: 's', name: 'Hotel Sai, Bawal', has_lift: true } as StaySite];
const nights = [date, next].map((night) => ({ night, id: night, site_id: 's', rooms: 1 }));
const answers = [date, next].map((event_date) => ({ id: event_date, event_date, guest_id: 'g', coming: 3, declined: 2, maybe: 0 }));
function profile(capacity = 3, end = '2027-02-16', people = 3) {
  return readiness(
    [g],
    answers,
    sites,
    nights,
    [{ id: 'r', site_id: 's', label: '1', capacity } as StayRoom],
    [{ id: 'x', guest_id: 'g', room_id: 'r', check_in: date, check_out: end, people }],
    [],
  )[0];
}
describe('Household reconciliation', () => {
  it('matches Sai by site on each night', () => {
    expect(papaByNight([g], sites, nights)[0].sites.find((x) => x.key === 'hotel_sai')).toMatchObject({ available: 1, used: 1 });
    expect(profile()).toMatchObject({ roomGap: false, mismatch: false, unanswered: false, food: true });
  });
  it('detects a missing night even with the right room count', () =>
    expect(profile(3, next)).toMatchObject({ roomGap: true, mismatch: true }));
  it('detects a capacity shortfall', () => expect(profile(2).roomGap).toBe(true));
  it('flags partial placement', () => expect(profile(3, undefined, 1).roomGap).toBe(true));
});
describe('Journeys', () => {
  const guests = [{ ...g, needs_lift: false }];
  it('counts repeat attendance once and skips fully declined households', () => {
    expect(passengerForecast(guests, answers)[0].persons).toBe(3);
    expect(
      passengerForecast(
        guests,
        answers.map((a) => ({ ...a, coming: 0, declined: 5 })),
      ),
    ).toEqual([]);
    expect(passengerForecast(guests, [])[0].persons).toBe(5);
  });
  it('uses separate journey counts and dates', () => {
    const rides = [{ guest_id: 'g', pickup: true, journey_date: next, passengers: 2, return_passengers: 1 } as Pickup];
    expect(arrivalsByDay(guests, [], 2, rides).days[0]).toMatchObject({ date: next, vehicles: 1, ridePeople: 2 });
    expect(departuresByDay(guests, rides)[0].rows[0].guest.persons).toBe(1);
  });
});
describe('Liquidity', () => {
  const lines = [
    { due_date: '2027-01-01', amount: 100, status: 'pending' },
    { due_date: date, amount: 60, status: 'pending' },
    { due_date: next, amount: 50, status: 'pending' },
    { due_date: date, amount: 10, status: 'paid' },
    { due_date: next, amount: -10, status: 'pending' },
  ];
  it('rolls overdue forward and counts only incremental gaps', () =>
    expect(liquidity(100, date, lines, []).map((r) => r.extra)).toEqual([60, 50]));
  it('late receipts cannot erase earlier needs', () =>
    expect(liquidity(100, date, lines, [{ date: next, amount: 200 }]).at(-1)).toMatchObject({ needed: 60, balance: 90 }));
  it('does not imply a zero opening balance', () => expect(liquidity(null, date, lines, [])[0].extra).toBeNull());
});
