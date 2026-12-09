import { describe, expect, it } from 'vitest';
import {
  shapeRsvpSnapshot,
  tokenMatches,
  type HouseholdRow,
  type ResponseRow,
} from '../../../../supabase/functions/rsvp-snapshot/rules';

const NOW = new Date('2026-12-09T10:00:00Z');

// Made-up households only (no real guest names in git).
const house = (o: Partial<HouseholdRow>): HouseholdRow => ({
  id: 'h1',
  name: 'Asha Verma',
  side: 'groom',
  kind: 'guest',
  handled_by: 'papa',
  persons: 3,
  ...o,
});
const reply = (o: Partial<ResponseRow>): ResponseRow => ({
  guest_id: 'h1',
  responder_name: 'Asha',
  answers: {},
  arrive_on: null,
  leave_on: null,
  travel: null,
  note: null,
  needs_room: null,
  room_share: null,
  submitted_at: '2026-12-01T10:00:00Z',
  ...o,
});

describe('shapeRsvpSnapshot', () => {
  it('uses the latest reply and counts every send', () => {
    const snap = shapeRsvpSnapshot(
      {
        households: [house({})],
        invitedDays: [
          { guest_id: 'h1', event_date: '2027-02-14' },
          { guest_id: 'h1', event_date: '2027-02-15' },
        ],
        responses: [
          reply({ answers: { '2027-02-14': { answer: 'no' } }, submitted_at: '2026-12-01T10:00:00Z' }),
          reply({
            answers: { '2027-02-14': { answer: 'yes', people: 2 }, '2027-02-15': { answer: 'yes', people: 3 } },
            note: 'See you there',
            submitted_at: '2026-12-05T10:00:00Z',
          }),
        ],
      },
      NOW,
    );
    const row = snap.rows[0];
    expect(row.replies).toBe(2);
    expect(row.last_updated).toBe('2026-12-05T10:00:00Z');
    expect(row.days['2027-02-13']).toEqual({ invited: false, answer: null, people: null });
    expect(row.days['2027-02-14']).toEqual({ invited: true, answer: 'yes', people: 2 });
    expect(row.people_coming).toBe(3);
    expect(row.note).toBe('See you there');
    expect(snap.totals.by_day['2027-02-15']).toEqual({ yes: 1, maybe: 0, no: 0, people: 3 });
    expect(snap.totals.by_day['2027-02-14'].no).toBe(0);
  });

  it('drops people on a no and ignores unknown answers', () => {
    const snap = shapeRsvpSnapshot(
      {
        households: [house({})],
        invitedDays: [],
        responses: [reply({ answers: { '2027-02-14': { answer: 'no', people: 4 }, '2027-02-15': { answer: 'perhaps' } } })],
      },
      NOW,
    );
    expect(snap.rows[0].days['2027-02-14']).toEqual({ invited: false, answer: 'no', people: null });
    expect(snap.rows[0].days['2027-02-15'].answer).toBeNull();
    expect(snap.rows[0].people_coming).toBe(0);
  });

  it('reports the room answer only when it was asked', () => {
    const snap = shapeRsvpSnapshot(
      {
        households: [house({ id: 'a' }), house({ id: 'b', name: 'Ravi Nair' })],
        invitedDays: [],
        responses: [
          reply({ guest_id: 'a', needs_room: true, room_share: false, arrive_on: '2027-02-14', leave_on: '2027-02-16' }),
          reply({ guest_id: 'b' }),
        ],
      },
      NOW,
    );
    const a = snap.rows.find((r) => r.household === 'Asha Verma')!;
    const b = snap.rows.find((r) => r.household === 'Ravi Nair')!;
    expect(a.room).toBe('yes');
    expect(a.room_share).toBe(false);
    expect(b.room).toBeNull();
  });

  it('puts newest replies first and households without a reply last, by name', () => {
    const snap = shapeRsvpSnapshot(
      {
        households: [house({ id: 'z', name: 'Zoya Khan' }), house({ id: 'm', name: 'Meera Iyer' }), house({ id: 'r', name: 'Ravi Nair' }), house({ id: 'a', name: 'Arun Das' })],
        invitedDays: [],
        responses: [reply({ guest_id: 'r', submitted_at: '2026-12-02T00:00:00Z' }), reply({ guest_id: 'm', submitted_at: '2026-12-03T00:00:00Z' })],
      },
      NOW,
    );
    expect(snap.rows.map((r) => r.household)).toEqual(['Meera Iyer', 'Ravi Nair', 'Arun Das', 'Zoya Khan']);
    expect(snap.totals).toMatchObject({ households: 4, replied: 2 });
    expect(snap.scope).toBe('rsvp');
    expect(snap.generated_at).toBe(NOW.toISOString());
  });
});

describe('tokenMatches', () => {
  it('rejects a missing secret', async () => {
    expect(await tokenMatches('x', undefined)).toBe(false);
    expect(await tokenMatches('abc', 'abc')).toBe(true);
  });
});
