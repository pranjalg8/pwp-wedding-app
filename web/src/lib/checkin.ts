import type { Guest } from '../components/GuestEditor';
import type { GuestContact } from '../components/HouseholdList';
import type { CheckinWrite } from './checkinQueue';
import type { Invite } from './rsvp';
import { lookupIndex } from './lookup';

type Counts = { expected: number; arrived: number; remaining: number; extra: number };
export type CheckinRow = Counts & { guest: Guest; invite: Invite | undefined; index: ReturnType<typeof lookupIndex> };

// Multiple functions on a date share the same RSVP and the same door count.
// A pending or declined invitation can still have an arrival. A guest selected
// from another date stays visible so the UI can explain the missing invitation.
export function checkinDay(
  date: string,
  guests: Guest[],
  invites: Invite[],
  checkins: CheckinWrite[],
  contacts: GuestContact[],
  guestId: string | null = null,
): Counts & { rows: CheckinRow[] } {
  const invited = new Map(invites.filter((i) => i.event_date === date).map((i) => [i.guest_id, i]));
  const present = new Map(checkins.filter((c) => c.event_date === date).map((c) => [c.guest_id, c.people]));
  const byGuest = new Map<string, GuestContact[]>();
  for (const contact of contacts) {
    const list = byGuest.get(contact.guest_id) ?? [];
    list.push(contact);
    byGuest.set(contact.guest_id, list);
  }
  const rows: CheckinRow[] = [];
  const totals: Counts = { expected: 0, arrived: 0, remaining: 0, extra: 0 };
  for (const guest of guests) {
    const invite = invited.get(guest.id);
    const arrived = present.get(guest.id) ?? 0;
    if (!invite && !arrived && guestId !== guest.id) continue;
    const expected = invite?.coming ?? 0;
    // Additional arrivals from one family must not cancel another family's pending arrivals.
    const remaining = Math.max(0, expected - arrived);
    const extra = Math.max(0, arrived - expected);
    totals.expected += expected;
    totals.arrived += arrived;
    totals.remaining += remaining;
    totals.extra += extra;
    rows.push({ guest, invite, expected, arrived, remaining, extra, index: lookupIndex(guest, byGuest.get(guest.id) ?? []) });
  }
  rows.sort((a, b) => a.guest.name.localeCompare(b.guest.name) || a.guest.id.localeCompare(b.guest.id));
  return { rows, ...totals };
}

export function checkinLink(date: string, guestId?: string) {
  const params = new URLSearchParams();
  if (guestId) params.set('guest', guestId);
  params.set('date', date);
  return '/check-in?' + params.toString();
}
