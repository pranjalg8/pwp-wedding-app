// Shaping for rsvp-snapshot: one row per invited household with its latest reply. Pure functions, unit-tested in
// web/src/lib/__tests__/rsvpSnapshot.test.ts. The token check is the same as sheet-snapshot's.
export { tokenMatches } from '../sheet-snapshot/rules.ts';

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
export type InvitedDayRow = { guest_id: string; event_date: string };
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
  room: 'yes' | 'no' | null; // null when the room question was not asked
  room_share: boolean | null;
  arrive_on: string | null; // for a room friend these are the nights; otherwise travel plans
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
  totals: { households: number; replied: number; by_day: Record<RsvpDay, { yes: number; maybe: number; no: number; people: number }> };
  rows: RsvpRow[];
};

const ANSWERS = new Set(['yes', 'maybe', 'no']);

export function shapeRsvpSnapshot(input: RsvpInput, now: Date): RsvpSnapshot {
  const invited = new Map<string, Set<string>>();
  for (const d of input.invitedDays) {
    if (!invited.has(d.guest_id)) invited.set(d.guest_id, new Set());
    invited.get(d.guest_id)!.add(d.event_date);
  }
  const latest = new Map<string, ResponseRow>();
  const count = new Map<string, number>();
  for (const r of input.responses) {
    count.set(r.guest_id, (count.get(r.guest_id) ?? 0) + 1);
    const prev = latest.get(r.guest_id);
    if (!prev || r.submitted_at > prev.submitted_at) latest.set(r.guest_id, r);
  }

  const byDay = Object.fromEntries(RSVP_DAYS.map((d) => [d, { yes: 0, maybe: 0, no: 0, people: 0 }])) as RsvpSnapshot['totals']['by_day'];

  const rows: RsvpRow[] = input.households.map((h) => {
    const inv = invited.get(h.id) ?? new Set<string>();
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
      room: r ? (r.needs_room === true ? 'yes' : r.needs_room === false ? 'no' : null) : null,
      room_share: r?.room_share ?? null,
      arrive_on: r?.arrive_on ?? null,
      leave_on: r?.leave_on ?? null,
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
    totals: { households: rows.length, replied: rows.filter((r) => r.replied).length, by_day: byDay },
    rows,
  };
}
