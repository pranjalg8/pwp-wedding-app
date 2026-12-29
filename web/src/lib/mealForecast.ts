import { foodForDay, type FoodGuest } from './food';
import type { GuestKind } from './guestKind';
import { splitOf, WEDDING_DAY, type Invite } from './rsvp';

export type MealHousehold = FoodGuest & { persons: number; kind?: GuestKind };
export type MealEvent = { id: string; event_date: string; name: string; key: string; family_only: boolean; sort_order: number };

const empty = () => ({ yes: 0, maybe: 0, waiting: 0, no: 0, households: 0 });

// RSVP is per day. Never sum across events (the same people may attend more than one).
// Before the Baraat, exclude the evening-only invitations. On an unknown schedule,
// include them only on the explicitly identified wedding function.
export function mealForecast(date: string, events: MealEvent[], guests: MealHousehold[], invites: Invite[], event?: MealEvent) {
  const onDate = events.filter((e) => e.event_date === date);
  const baraat = onDate.find((e) => e.key === 'shaadi');
  const beforeBaraat = !!event && date === WEDDING_DAY && (!baraat || event.sort_order < baraat.sort_order);
  const byId = new Map(guests.map((g) => [g.id, g]));
  const staff = empty();
  const people = empty();
  let kidsMin = 0;
  let missing = 0;
  const included: Invite[] = [];
  for (const row of invites) {
    if (row.event_date !== date || (beforeBaraat && row.part === 'wedding')) continue;
    const g = byId.get(row.guest_id);
    if (!g) {
      missing++;
      continue;
    }
    if (event?.family_only && g.kind !== 'family') continue;
    const counts = g.kind === 'staff' ? staff : people;
    counts.households++;
    counts.yes += row.coming;
    counts.maybe += row.maybe;
    counts.waiting += splitOf({ ...row, guests: g }).noReply;
    counts.no += row.declined;
    if (g.kind !== 'staff') {
      included.push(row);
      const adults = Math.max(0, g.persons - (g.kids ?? 0));
      kidsMin += Math.max(0, row.coming - adults);
    }
  }
  const food = foodForDay(guests, included, date);
  return { people, staff, missing, food, kidsMin, beforeBaraat, maximum: people.yes + people.maybe + people.waiting };
}
