import { describe, it, expect } from 'vitest';
import { activeJourneys, arrivalsByDay, departuresByDay, driverList, departureList, type Journey, type Pickup } from '../transport';
const guests = [{ id: 'a', name: 'Fixture', persons: 5, arrive_on: '2027-02-13', leave_on: '2027-02-16', needs_lift: false }];
const legacy: Pickup[] = [
  {
    guest_id: 'a',
    journey_date: '2027-02-13',
    arrive_at: '09:00',
    passengers: 5,
    pickup: true,
    mode: null,
    place: null,
    ref: null,
    driver: 'Old driver',
    vehicle: null,
    notes: null,
    done: false,
    dropoff: true,
    dropoff_driver: 'Old return',
  },
];
const first: Journey = {
  id: 'one',
  guest_id: 'a',
  direction: 'arrival',
  group_name: 'Parents',
  journey_date: '2027-02-14',
  journey_time: '14:30',
  passengers: 2,
  mode: 'train',
  place: 'Station',
  ref: '100',
  needs_ride: true,
  driver: 'Demo',
  driver_phone: '+919999999999',
  vehicle: 'Car',
  notes: null,
  done: false,
  cancelled: false,
};
const second: Journey = {
  ...first,
  id: 'two',
  group_name: 'Children',
  passengers: 3,
  driver: null,
  driver_phone: null,
  journey_time: '09:00',
};
describe('multiple family journeys', () => {
  it('sorts groups by time, does not double count legacy plans or unrelated households', () => {
    const rows = [first, second, { ...second, id: 'other', guest_id: 'b' }];
    expect(activeJourneys(rows, 'a', 'arrival').map((x) => x.id)).toEqual(['two', 'one']);
    const { days } = arrivalsByDay(guests, [], 4, legacy, rows);
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({ date: '2027-02-14', people: 5, ridePeople: 5, unassigned: 1, vehicles: 2 });
    const text = driverList(days[0], '14 Feb');
    expect(text).toContain('2 groups, 5 people');
    expect(text).toContain('Parents');
    expect(text).not.toContain('Old driver');
    expect(text).not.toContain(first.driver_phone);
  });
  it('leaves return journeys unchanged when splitting arrivals', () => {
    const days = departuresByDay(guests, legacy, [first]);
    expect(departureList(days[0], '16 Feb')).toContain('Old return');
  });
  it('keeps travel dates independent from stay dates and excludes self-arranged rides', () => {
    const { days } = arrivalsByDay(guests, [], 4, legacy, [first, { ...second, needs_ride: false, journey_date: '2027-02-15' }]);
    expect(days.map((x) => x.people)).toEqual([2, 3]);
    expect(days[1].vehicles).toBe(0);
    expect(guests[0].arrive_on).toBe('2027-02-13');
  });
  it('counts separate departures without a hotel checkout', () => {
    const trips = [first, second].map((j) => ({ ...j, direction: 'departure' as const }));
    const days = departuresByDay([{ ...guests[0], leave_on: null }], legacy, trips);
    expect(days[0].rows.map((r) => r.guest.persons)).toEqual([3, 2]);
    const text = departureList(days[0], '14 Feb');
    expect(text).toContain('2 groups, 5 people');
    expect(text).not.toContain('Old return');
    expect(text).not.toContain(first.driver_phone);
  });
  it('restores household default after last cancellation', () => {
    const { days } = arrivalsByDay(guests, [], 4, legacy, [{ ...first, cancelled: true }]);
    expect(days[0].people).toBe(5);
    expect(days[0].date).toBe('2027-02-13');
  });
});
