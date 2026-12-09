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

  it('works out room nights from attendance for every household, whatever was picked', () => {
    const both = (id: string) => [
      { guest_id: id, event_date: '2027-02-14' },
      { guest_id: id, event_date: '2027-02-15' },
    ];
    const snap = shapeRsvpSnapshot(
      {
        households: [
          house({ id: 'f', name: 'Kabir Rao', handled_by: 'pranjal' }),
          house({ id: 'p', name: 'Mohan Lal', handled_by: 'papa' }),
          house({ id: 'd', name: 'Ravi Nair', handled_by: 'papa' }),
          house({ id: 'w', name: 'Neha Shah', handled_by: 'pranjal' }),
          house({ id: 'u', name: 'Uma Sen', handled_by: 'papa' }),
        ],
        invitedDays: [
          ...both('f'),
          ...both('p'),
          ...both('u'),
          { guest_id: 'd', event_date: '2027-02-15', part: 'full' },
          { guest_id: 'w', event_date: '2027-02-15', part: 'wedding' },
        ],
        responses: [
          // An older form picked only 15 Feb and said "own room"; attendance wins.
          reply({ guest_id: 'f', answers: { '2027-02-14': { answer: 'yes', people: 1 }, '2027-02-15': { answer: 'yes', people: 1 } }, needs_room: true, room_share: false, arrive_on: '2027-02-15', leave_on: '2027-02-16' }),
          reply({ guest_id: 'p', answers: { '2027-02-14': { answer: 'yes', people: 4 }, '2027-02-15': { answer: 'yes', people: 3 } }, arrive_on: '2027-02-13', leave_on: '2027-02-16' }),
          reply({ guest_id: 'd', answers: { '2027-02-15': { answer: 'yes', people: 2 } } }),
          reply({ guest_id: 'w', answers: { '2027-02-15': { answer: 'yes', people: 2 } } }),
          reply({ guest_id: 'u', answers: { '2027-02-14': { answer: 'maybe', people: 2 }, '2027-02-15': { answer: 'no' } } }),
        ],
      },
      NOW,
    );
    const by = (n: string) => snap.rows.find((r) => r.household === n)!;
    expect(by('Kabir Rao')).toMatchObject({ invite: 'both', room_nights: ['2027-02-14', '2027-02-15'], room_people: 1, room_share: false, arrive_on: null });
    expect(by('Mohan Lal')).toMatchObject({ room_nights: ['2027-02-14', '2027-02-15'], room_people: 4, arrive_on: '2027-02-13', leave_on: '2027-02-16' });
    expect(by('Ravi Nair')).toMatchObject({ invite: 'day2', room_nights: ['2027-02-15'], room_people: 2 });
    expect(by('Neha Shah')).toMatchObject({ invite: 'wedding', room_nights: [], room_people: 0, room_share: null });
    expect(by('Uma Sen').room_nights).toEqual([]);
    expect(snap.totals.by_night).toEqual({
      '2027-02-14': { households: 2, people: 5 },
      '2027-02-15': { households: 3, people: 6 },
    });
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
