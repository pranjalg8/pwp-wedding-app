import { activeJourneys, type Journey, type Pickup } from './transport';
import type { Guest } from '../components/GuestEditor';
import type { GuestContact } from '../components/HouseholdList';

function normalize(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

// Normalize each phone separately so a search can't accidentally combine two people's numbers.
export function lookupIndex(guest: Guest, contacts: GuestContact[], journeys: LookupJourney[] = []) {
  const list = contacts.filter((c) => c.guest_id === guest.id);
  const names = [
    guest.name,
    guest.family_members,
    guest.list_group,
    guest.location,
    guest.relation,
    guest.extra?.nickname,
    guest.extra?.nicknames,
    guest.extra?.aliases,
    ...list.map((c) => c.person),
    ...journeys.map((j) => j.group_name),
  ];
  const text = normalize(
    names
      .flat()
      .filter((v) => typeof v === 'string')
      .join(' '),
  );
  const phones = list.filter((c) => c.kind === 'phone').map((c) => normalize(c.value).replace(/\D/g, ''));
  return { text, phones };
}

export function lookupMatches(index: ReturnType<typeof lookupIndex>, query: string) {
  const q = normalize(query);
  if (!q) return !query.trim();
  if (/^[0-9 ]+$/.test(q)) return index.phones.some((number) => number.includes(q.replace(/ /g, '')));
  return q.split(' ').every((word) => index.text.includes(word) || (/^\d+$/.test(word) && index.phones.some((n) => n.includes(word))));
}

export type LookupJourney = {
  id: string | null;
  direction: 'arrival' | 'departure';
  journey_date: string | null;
  journey_time: string | null;
  passengers: number | null;
  group_name: string | null;
  place: string | null;
  driver: string | null;
  driver_phone: string | null;
  vehicle: string | null;
  needs_ride: boolean | null;
  done: boolean;
};

// A split arrival should not erase the original return car, or vice versa.
// Dates inferred from the stay alone are not confirmations of a ride.
export function guestTravel(guest: Pick<Guest, 'id' | 'arrive_on' | 'leave_on'>, pickup: Pickup | undefined, journeys: Journey[]) {
  const original = pickup?.guest_id === guest.id ? pickup : undefined;
  const arrivals: LookupJourney[] = activeJourneys(journeys, guest.id, 'arrival');
  const departures: LookupJourney[] = activeJourneys(journeys, guest.id, 'departure');
  const outbound: LookupJourney = {
    id: null,
    direction: 'arrival',
    journey_date: original?.journey_date || guest.arrive_on || null,
    journey_time: original?.arrive_at || null,
    passengers: original?.passengers ?? null,
    group_name: null,
    place: original?.place || null,
    driver: original?.driver || null,
    driver_phone: null,
    vehicle: original?.vehicle || null,
    needs_ride: original?.pickup ?? null,
    done: !!original?.done,
  };
  const inbound: LookupJourney = {
    id: null,
    direction: 'departure',
    journey_date: guest.leave_on || null,
    journey_time: original?.departure_at || null,
    passengers: original?.return_passengers ?? null,
    group_name: null,
    place: original?.dropoff_place || null,
    driver: original?.dropoff_driver || null,
    driver_phone: null,
    vehicle: original?.dropoff_vehicle || null,
    needs_ride: original?.dropoff ?? null,
    done: false,
  };
  const all = [...(arrivals.length ? arrivals : [outbound]), ...(departures.length ? departures : [inbound])];
  return {
    all,
    missingDate: all.some((j) => !j.journey_date),
    missingDriver: all.some((j) => j.needs_ride && !j.done && !j.driver?.trim()),
  };
}

export function driverTelephone(value: string | null) {
  if (!value) return null;
  const number = value
    .normalize('NFKC')
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[\s().-]/g, '');
  return /^\+?\d{7,15}$/.test(number) ? 'tel:' + number : null;
}

export function travelLink(id: string, journey: LookupJourney) {
  const params = new URLSearchParams({ guest: id, view: journey.direction === 'arrival' ? 'arrivals' : 'departures' });
  return '/transport?' + params.toString();
}
