import { expect, it } from 'vitest';
import type { Guest } from '../../components/GuestEditor';
import { guestTravel, driverTelephone, travelLink, lookupIndex, lookupMatches } from '../lookup';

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

import type { Journey, Pickup } from '../transport';
import { readiness } from '../readiness';
import type { StayRoom } from '../rooms';

const trip: Journey = {
  id: 'a',
  guest_id: '1',
  direction: 'arrival',
  group_name: 'Cousins',
  passengers: 2,
  journey_date: '2027-02-14',
  journey_time: '14:00',
  mode: null,
  ref: null,
  place: null,
  needs_ride: true,
  driver: null,
  driver_phone: null,
  vehicle: null,
  notes: null,
  done: false,
  cancelled: false,
};
it('replaces only the matching direction and keeps active groups in time order', () => {
  const pickup = { guest_id: '1', pickup: true, driver: 'Old', dropoff: true, dropoff_driver: 'Return' } as Pickup;
  const details = guestTravel({ ...guest, leave_on: '2027-02-16' }, pickup, [
    trip,
    { ...trip, id: 'b', journey_time: '09:00' },
    { ...trip, id: 'c', cancelled: true },
    { ...trip, guest_id: '2' },
  ]);
  expect(details.all.map((t) => t.id)).toEqual(['b', 'a', null]);
  expect(details.all[2].driver).toBe('Return');
  expect(details.missingDate).toBe(false);
  expect(details.missingDriver).toBe(true);
  expect(lookupMatches(lookupIndex(guest, [], details.all), 'cousin')).toBe(true);
  expect(travelLink('1', details.all[2])).toBe('/transport?guest=1&view=departures');
});
it('does not ask for a driver for completed or self-managed rides', () => {
  const details = guestTravel({ ...guest, leave_on: null }, undefined, [{ ...trip, done: true }]);
  expect(details.missingDriver).toBe(false);
  expect(details.missingDate).toBe(true);
  const [row] = readiness(
    [{ ...guest, persons: 2 }],
    [],
    [],
    [],
    [],
    [],
    [],
    [trip, { ...trip, id: 'b', direction: 'departure', needs_ride: false }],
  );
  expect(row.driver).toBe(true);
  expect(row.trips.length).toBe(2);
  expect(guestTravel(guest, undefined, [{ ...trip, needs_ride: false }]).missingDriver).toBe(false);
});
it('only offers callable driver numbers', () => {
  expect(driverTelephone('+91 (९८७६५) ४३२१०')).toBe('tel:+919876543210');
  expect(driverTelephone('12345')).toBeNull();
  expect(driverTelephone('1234567890#')).toBeNull();
});
it('keeps overnight room changes independent of a journey date', () => {
  const rooms = ['r1', 'r2'].map((id) => ({ id, site_id: 's' }) as StayRoom);
  const stays = rooms.map((room, i) => ({
    id: String(i),
    room_id: room.id,
    guest_id: '1',
    people: 2,
    check_in: '2027-02-' + (13 + i),
    check_out: '2027-02-' + (14 + i),
  }));
  const [row] = readiness([{ ...guest, persons: 2 }], [], [], [], rooms, stays, [], [trip]);
  expect(row.days.map((day) => [day.date, day.board.map((a) => a.room.id)])).toEqual([
    ['2027-02-13', ['r1']],
    ['2027-02-14', ['r2']],
  ]);
});
