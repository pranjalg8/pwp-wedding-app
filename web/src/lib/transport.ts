import type { Translate } from '../hooks/useLanguage';
const english: Translate = (value) => value;
// Transport board: who arrives on which day, how they travel, who collects them, and a rough vehicle count. Pure.
//
// needs_lift on guests means "cannot manage stairs" (rooms with a lift). It is shown as a reminder for the driver, but
// it no longer counts as needing a car: a pickup row with pickup = true does that.
export type TransportGuest = {
  id: string;
  name: string;
  persons: number;
  needs_lift: boolean;
  arrive_on: string | null;
  leave_on?: string | null;
};
export type TravelNote = { guest_id: string; travel: string | null };
export type PickupMode = 'train' | 'flight' | 'bus' | 'car' | 'other';
export type Journey = {
  id: string;
  guest_id: string;
  direction: 'arrival' | 'departure';
  group_name: string;
  passengers: number;
  journey_date: string;
  journey_time: string | null;
  mode: PickupMode | null;
  ref: string | null;
  place: string | null;
  needs_ride: boolean;
  driver: string | null;
  driver_phone: string | null;
  vehicle: string | null;
  notes: string | null;
  done: boolean;
  cancelled: boolean;
  updated_at?: string;
};
export function activeJourneys(journeys: Journey[], guestId: string, direction: Journey['direction']) {
  return journeys
    .filter((j) => j.guest_id === guestId && j.direction === direction && !j.cancelled)
    .sort(
      (a, b) =>
        a.journey_date.localeCompare(b.journey_date) ||
        (a.journey_time ?? '99').localeCompare(b.journey_time ?? '99') ||
        a.group_name.localeCompare(b.group_name),
    );
}
export function journeyPickup(j: Journey): Pickup {
  const arriving = j.direction === 'arrival';
  return {
    guest_id: j.guest_id,
    journey: j,
    journey_date: j.journey_date,
    passengers: j.passengers,
    return_passengers: j.passengers,
    pickup: arriving && j.needs_ride,
    arrive_at: j.journey_time,
    mode: j.mode,
    ref: j.ref,
    place: j.place,
    driver: j.driver,
    vehicle: j.vehicle,
    notes: j.notes,
    done: j.done,
    departure_at: j.journey_time,
    dropoff: !arriving && j.needs_ride,
    dropoff_driver: j.driver,
    dropoff_vehicle: j.vehicle,
    dropoff_place: j.place,
  };
}
// Explicit groups replace a single household estimate only for their direction.
// A partially planned journey never silently fills the other seats.
function groups(guests: TransportGuest[], pickups: Pickup[], journeys: Journey[], direction: Journey['direction']) {
  const legacy = new Map(pickups.map((p) => [p.guest_id, p]));
  return guests.flatMap((g) => {
    const rows = activeJourneys(journeys, g.id, direction);
    if (!rows.length) return [{ guest: g, pickup: legacy.get(g.id) ?? null }];
    return rows.map((j) => ({
      guest: {
        ...g,
        name: g.name + ' · ' + j.group_name,
        persons: j.passengers,
        ...(direction === 'departure' ? { leave_on: j.journey_date } : { arrive_on: j.journey_date }),
      },
      pickup: journeyPickup(j),
    }));
  });
}
export type Pickup = {
  journey?: Journey;
  guest_id: string;
  journey_date?: string | null;
  passengers?: number | null;
  return_passengers?: number | null;
  pickup: boolean;
  arrive_at: string | null; // "07:30" or "07:30:00"
  mode: PickupMode | null;
  ref: string | null;
  place: string | null;
  driver: string | null;
  vehicle: string | null;
  notes: string | null;
  done: boolean;
  venue_checkin_at?: string | null;
  venue_checkout_at?: string | null;
  departure_at?: string | null;
  dropoff?: boolean;
  dropoff_place?: string | null;
  dropoff_driver?: string | null;
  dropoff_vehicle?: string | null;
};

export const MODE_LABEL: Record<PickupMode, string> = { train: 'Train', flight: 'Flight', bus: 'Bus', car: 'Own car', other: 'Other' };

export type ArrivalHousehold = {
  id: string;
  name: string;
  persons: number;
  stairs: boolean; // cannot manage stairs
  needsRide: boolean;
  travel: string | null;
  pickup: Pickup | null;
};

export type ArrivalDay = {
  date: string;
  households: ArrivalHousehold[];
  people: number;
  ridePeople: number;
  vehicles: number;
  unassigned: number; // households needing a ride with no driver yet
};

// "07:30:00" -> "7:30 am"
export function timeLabel(t: string | null | undefined) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// "Train 12951 to Gurugram station", "Flight 6E 2134 to Jaipur airport", "Own car"
export function howLabel(p: Pickup | null, t: Translate = english) {
  if (!p) return '';
  const head = [
    p.mode
      ? t(
          MODE_LABEL[p.mode],
          p.mode === 'car' ? 'Apni gaadi' : MODE_LABEL[p.mode],
          { train: 'ट्रेन', flight: 'विमान', car: 'अपनी गाड़ी', bus: 'बस', other: 'अन्य' }[p.mode],
        )
      : null,
    p.ref?.trim() || null,
  ]
    .filter(Boolean)
    .join(' ');
  const place = p.place?.trim();
  return [head, place ? t('to ' + place, place + ' par', place + ' पर') : null].filter(Boolean).join(' ');
}

export function arrivalsByDay(
  guests: TransportGuest[],
  notes: TravelNote[],
  seatsPerVehicle = 4,
  pickups: Pickup[] = [],
  journeys: Journey[] = [],
): { days: ArrivalDay[]; undated: number } {
  const note = new Map(notes.filter((n) => n.travel && n.travel.trim()).map((n) => [n.guest_id, n.travel!.trim()]));

  const seats = Math.max(1, Math.floor(seatsPerVehicle) || 1);
  const byDate = new Map<string, ArrivalDay>();
  let undated = 0;
  for (const { guest: g, pickup: p } of groups(guests, pickups, journeys, 'arrival')) {
    const date = p?.journey_date ?? g.arrive_on;
    const count = p?.passengers ?? g.persons;
    if (!date) {
      undated += 1;
      continue;
    }
    const needsRide = !!p?.pickup;
    const day = byDate.get(date) ?? { date: date, households: [], people: 0, ridePeople: 0, vehicles: 0, unassigned: 0 };
    day.households.push({
      id: g.id,
      name: g.name,
      persons: count,
      stairs: g.needs_lift,
      needsRide,
      travel: note.get(g.id) ?? null,
      pickup: p,
    });
    day.people += count;
    if (needsRide) {
      day.ridePeople += count;
      if (!p?.driver?.trim()) day.unassigned += 1;
    }
    byDate.set(date, day);
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const t = (h: ArrivalHousehold) => h.pickup?.arrive_at?.slice(0, 5) ?? '99:99';
  for (const d of days) {
    d.vehicles = Math.ceil(d.ridePeople / seats);
    // rides first, earliest arrival first, then by name
    d.households.sort((a, b) => Number(b.needsRide) - Number(a.needsRide) || t(a).localeCompare(t(b)) || a.name.localeCompare(b.name));
  }
  return { days, undated };
}

// The list a driver or the person arranging cars needs for one day: only households that asked to be collected, in
// time order. Names and numbers of people only, no phone numbers, since it is meant to be forwarded.
export function driverList(day: ArrivalDay, dayText: string, t: Translate = english): string {
  const rides = day.households.filter((h) => h.needsRide);
  const lines = [
    t('Pickups', 'Lene jaana hai', 'लेने जाना है') + ', ' + dayText,
    rides.length +
      ' ' +
      (rides.some((h) => h.pickup?.journey)
        ? t(rides.length === 1 ? 'group' : 'groups', 'group', 'समूह')
        : t(rides.length === 1 ? 'household' : 'households', 'parivaar', 'परिवार')) +
      ', ' +
      day.ridePeople +
      ' ' +
      t('people', 'log', 'लोग'),
  ];
  for (const h of rides) {
    const p = h.pickup;
    lines.push('');
    lines.push(
      `${p?.arrive_at ? timeLabel(p.arrive_at) : t('Time not known', 'Samay pata nahi', 'समय पता नहीं')} · ${h.name} (${h.persons})`,
    );
    if (p?.venue_checkin_at)
      lines.push(t('Expected check-in', 'Hotel pahunchne ka samay', 'होटल पहुँचने का समय') + ': ' + timeLabel(p.venue_checkin_at));
    const how = howLabel(p, t);
    if (how) lines.push(how);
    const driver = [p?.driver?.trim(), p?.vehicle?.trim()].filter(Boolean).join(', ');
    lines.push(t('Driver', 'Driver', 'ड्राइवर') + ': ' + (driver || t('not assigned yet', 'abhi tay nahi', 'अभी तय नहीं')));
    const extra = [
      h.stairs ? t('cannot manage stairs', 'seedhiyan nahi chadh sakte', 'सीढ़ियाँ नहीं चढ़ सकते') : null,
      p?.notes?.trim() || null,
    ]
      .filter(Boolean)
      .join('; ');
    if (extra) lines.push(t('Note', 'Dhyaan dein', 'ध्यान दें') + ': ' + extra);
  }
  return lines.join('\n');
}

export function departuresByDay(guests: TransportGuest[], pickups: Pickup[], journeys: Journey[] = []) {
  const days = new Map<string, { guest: TransportGuest; pickup: Pickup | null }[]>();
  for (const { guest, pickup } of groups(guests, pickups, journeys, 'departure')) {
    if (!guest.leave_on) continue;
    const list = days.get(guest.leave_on) ?? [];

    list.push({ guest: { ...guest, persons: pickup?.return_passengers ?? guest.persons }, pickup });
    days.set(guest.leave_on, list);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, rows]) => ({
      date,
      rows: rows.sort(
        (a, b) =>
          (a.pickup?.departure_at ?? '99:99').localeCompare(b.pickup?.departure_at ?? '99:99') ||
          a.guest.name.localeCompare(b.guest.name),
      ),
    }));
}
export function departureList(day: ReturnType<typeof departuresByDay>[number], label: string, t: Translate = english) {
  const rows = day.rows.filter((r) => r.pickup?.dropoff);
  const lines = [
    t('Departures', 'Chhodne jaana hai', 'छोड़ने जाना है') + ', ' + label,
    rows.length +
      ' ' +
      (rows.some((h) => h.pickup?.journey)
        ? t(rows.length === 1 ? 'group' : 'groups', 'group', 'समूह')
        : t('households', 'parivaar', 'परिवार')) +
      ', ' +
      rows.reduce((n, r) => n + r.guest.persons, 0) +
      ' ' +
      t('people', 'log', 'लोग'),
  ];
  for (const { guest, pickup: p } of rows) {
    lines.push(
      '',
      (p?.departure_at ? timeLabel(p.departure_at) : t('Time not known', 'Samay pata nahi', 'समय पता नहीं')) +
        ' · ' +
        guest.name +
        ' (' +
        guest.persons +
        ')',
    );
    if (p?.venue_checkout_at)
      lines.push(t('Checkout', 'Hotel chhodne ka samay', 'होटल छोड़ने का समय') + ': ' + timeLabel(p.venue_checkout_at));
    lines.push(p?.dropoff_place || t('Destination not set', 'Jagah tay nahi', 'जगह तय नहीं'));
    const driver = [p?.dropoff_driver, p?.dropoff_vehicle].filter(Boolean).join(', ');
    lines.push(t('Driver', 'Driver', 'ड्राइवर') + ': ' + (driver || t('not assigned', 'abhi tay nahi', 'अभी तय नहीं')));
  }
  return lines.join('\n');
}

// Confirmed guests can attend more than one day. Never sum repeated days.
export function passengerForecast(guests: TransportGuest[], answers: { guest_id: string; coming: number; declined?: number }[]) {
  return guests.flatMap((g) => {
    const rows = answers.filter((r) => r.guest_id === g.id);
    if (rows.length && rows.every((r) => r.declined === g.persons)) return [];
    const confirmed = Math.max(0, ...rows.map((r) => r.coming));
    return [{ ...g, persons: confirmed || g.persons }];
  });
}
