// Shaping for rsvp-snapshot: one row per invited household with its latest reply. Pure functions, unit-tested in
// web/src/lib/__tests__/rsvpSnapshot.test.ts. The token check is the same as sheet-snapshot's.
export { tokenMatches } from '../sheet-snapshot/rules.ts';
import { asksRoom, kindOf, roomNights, type Kind } from '../invite-rsvp/rules.ts';

export const RSVP_DAYS = ['2027-02-13', '2027-02-14', '2027-02-15'] as const;
export type RsvpDay = (typeof RSVP_DAYS)[number];

export type HouseholdRow = {
  id: string;
  name: string;
  side: string;
  kind: string | null;
  handled_by: string | null;
  persons: number;
};
export type InvitedDayRow = { guest_id: string; event_date: string; part?: string | null };
export type ResponseRow = {
  guest_id: string;
  responder_name: string;
  answers: Record<string, { answer?: string; people?: number } | undefined> | null;
  arrive_on: string | null;
  leave_on: string | null;
  travel: string | null;
  note: string | null;
  needs_room: boolean | null;
  room_share: boolean | null;
  submitted_at: string;
};
export type RsvpInput = {
  households: HouseholdRow[];
  invitedDays: InvitedDayRow[];
  responses: ResponseRow[];
};

export type DayCell = { invited: boolean; answer: 'yes' | 'maybe' | 'no' | null; people: number | null };
export type RsvpRow = {
  household: string;
  side: string;
  kind: string | null;
  handled_by: string | null;
  household_size: number;
  replied: boolean;
  replied_by: string | null;
  days: Record<RsvpDay, DayCell>;
  people_coming: number; // the most people on any day answered yes
  invite: Kind;
  room_nights: string[]; // worked out from the days answered yes (14 / 15 Feb), never from what the guest picked
  room_people: number; // people on those nights (the most on any of them)
  room_share: boolean | null;
  arrive_on: string | null; // travel plans (Papa's households); blank where the room nights stand in for them
  leave_on: string | null;
  travel: string | null;
  note: string | null;
  replies: number; // how many times they sent the form
  last_updated: string | null;
};
export type RsvpSnapshot = {
  scope: 'rsvp';
  generated_at: string;
  days: readonly RsvpDay[];
  totals: {
    households: number;
    replied: number;
    by_day: Record<RsvpDay, { yes: number; maybe: number; no: number; people: number }>;
    by_night: Record<string, { households: number; people: number }>;
  };
  rows: RsvpRow[];
};

const ANSWERS = new Set(['yes', 'maybe', 'no']);
export const ROOM_NIGHTS = ['2027-02-14', '2027-02-15'];

export function shapeRsvpSnapshot(input: RsvpInput, now: Date): RsvpSnapshot {
  const invitedRows = new Map<string, InvitedDayRow[]>();
  for (const d of input.invitedDays) {
    if (!invitedRows.has(d.guest_id)) invitedRows.set(d.guest_id, []);
    invitedRows.get(d.guest_id)!.push(d);
  }
  const latest = new Map<string, ResponseRow>();
  const count = new Map<string, number>();
  for (const r of input.responses) {
    count.set(r.guest_id, (count.get(r.guest_id) ?? 0) + 1);
    const prev = latest.get(r.guest_id);
    if (!prev || r.submitted_at > prev.submitted_at) latest.set(r.guest_id, r);
  }

  const byNight: RsvpSnapshot['totals']['by_night'] = Object.fromEntries(ROOM_NIGHTS.map((n) => [n, { households: 0, people: 0 }]));
  const byDay = Object.fromEntries(RSVP_DAYS.map((d) => [d, { yes: 0, maybe: 0, no: 0, people: 0 }])) as RsvpSnapshot['totals']['by_day'];

  const rows: RsvpRow[] = input.households.map((h) => {
    const rowsFor = invitedRows.get(h.id) ?? [];
    const inv = new Set(rowsFor.map((d) => d.event_date));
    const invite = kindOf(rowsFor);
    const r = latest.get(h.id);
    const days = {} as Record<RsvpDay, DayCell>;
    let coming = 0;
    for (const d of RSVP_DAYS) {
      const a = r?.answers?.[d];
      const answer = a && typeof a.answer === 'string' && ANSWERS.has(a.answer) ? (a.answer as DayCell['answer']) : null;
      const people = answer && answer !== 'no' && Number.isFinite(a?.people) ? Number(a!.people) : null;
      days[d] = { invited: inv.has(d), answer, people };
      if (answer) {
        byDay[d][answer] += 1;
        if (answer === 'yes' && people) {
          byDay[d].people += people;
          coming = Math.max(coming, people);
        }
      }
    }
    // Room nights follow attendance for every household, Papa's included (same rule as invite-rsvp nightsFor).
    const allowed = roomNights(invite);
    const room_nights = RSVP_DAYS.filter((d) => allowed.includes(d) && days[d].answer === 'yes');
    const room_people = Math.max(0, ...room_nights.map((d) => days[d].people ?? 0));
    for (const n of room_nights) {
      byNight[n].households += 1;
      byNight[n].people += days[n].people ?? 0;
    }
    const travelDates = !asksRoom(h.handled_by, invite);
    return {
      household: h.name,
      side: h.side,
      kind: h.kind,
      handled_by: h.handled_by,
      household_size: h.persons,
      replied: !!r,
      replied_by: r?.responder_name ?? null,
      days,
      people_coming: coming,
      invite,
      room_nights,
      room_people,
      room_share: room_nights.length ? (r?.room_share ?? null) : null,
      arrive_on: travelDates ? (r?.arrive_on ?? null) : null,
      leave_on: travelDates ? (r?.leave_on ?? null) : null,
      travel: r?.travel ?? null,
      note: r?.note ?? null,
      replies: count.get(h.id) ?? 0,
      last_updated: r?.submitted_at ?? null,
    };
  });

  // Newest replies first, then households that have not replied, by name.
  rows.sort((a, b) => {
    if (a.last_updated && b.last_updated) return b.last_updated.localeCompare(a.last_updated);
    if (a.last_updated) return -1;
    if (b.last_updated) return 1;
    return a.household.localeCompare(b.household);
  });

  return {
    scope: 'rsvp',
    generated_at: now.toISOString(),
    days: RSVP_DAYS,
    totals: { households: rows.length, replied: rows.filter((r) => r.replied).length, by_day: byDay, by_night: byNight },
    rows,
  };
}
