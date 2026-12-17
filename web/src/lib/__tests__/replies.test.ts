import { describe, expect, it } from 'vitest';
import { CODE_PATTERN, cleanStem, inviteLink, isWeakCode, latestNew, linksCsv, makeCode, nameCode, nameStem, replyPlan, roomTally, type InviteReply } from '../replies';
import { DAY1, DAY2 } from './fixtures';

const reply = (over: Partial<InviteReply>): InviteReply => ({
  id: 'r1', guest_id: 'a', code: 'K7M2QXAB', responder_name: 'Asha', answers: {}, arrive_on: null, leave_on: null,
  travel: null, note: null, needs_room: null, room_share: null, status: 'new', reviewed_at: null, submitted_at: '2026-12-01T10:00:00Z', ...over,
});

describe('makeCode', () => {
  it('makes codes the database accepts, without 0, O, 1 or I', () => {
    for (let i = 0; i < 200; i++) expect(makeCode()).toMatch(CODE_PATTERN);
    expect(makeCode(8, () => new Uint8Array([0, 8, 14, 24, 31, 32, 255, 100]))).toBe('AJQ29A9E');
  });
});

describe('inviteLink', () => {
  it('adds the code to the site address, keeping a path and any other query', () => {
    expect(inviteLink('K7M2QXAB', 'https://example.com/invite/')).toBe('https://example.com/invite/?code=K7M2QXAB');
    expect(inviteLink('K7M2QXAB', 'https://example.com/?lang=hi')).toBe('https://example.com/?lang=hi&code=K7M2QXAB');
  });
});

describe('replyPlan', () => {
  it('turns yes, maybe and no into counts within the household', () => {
    const plan = replyPlan(reply({ answers: { [DAY1]: { answer: 'yes', people: 3 }, [DAY2]: { answer: 'maybe', people: 2 } } }), 5, [DAY1, DAY2]);
    expect(plan.rows).toEqual([
      { event_date: DAY1, coming: 3, maybe: 0, declined: 2 },
      { event_date: DAY2, coming: 0, maybe: 2, declined: 0 },
    ]);
    expect(replyPlan(reply({ answers: { [DAY1]: { answer: 'no', people: 0 } } }), 4, [DAY1]).rows).toEqual([{ event_date: DAY1, coming: 0, maybe: 0, declined: 4 }]);
  });

  it('caps more people than the household and flags it', () => {
    const plan = replyPlan(reply({ answers: { [DAY1]: { answer: 'yes', people: 7 } } }), 5, [DAY1]);
    expect(plan.rows[0]).toEqual({ event_date: DAY1, coming: 5, maybe: 0, declined: 0 });
    expect(plan.overSize).toBe(true);
  });

  it('never adds a day the household is not invited to', () => {
    const plan = replyPlan(reply({ answers: { [DAY1]: { answer: 'yes', people: 2 }, [DAY2]: { answer: 'yes', people: 2 } } }), 2, [DAY2]);
    expect(plan.rows.map((r) => r.event_date)).toEqual([DAY2]);
    expect(plan.ignored).toEqual([DAY1]);
  });
});

describe('latestNew', () => {
  it('keeps the newest reply per household still to review, newest first', () => {
    const list = latestNew([
      reply({ id: 'old', submitted_at: '2026-12-01T10:00:00Z' }),
      reply({ id: 'new', submitted_at: '2026-12-02T10:00:00Z' }),
      reply({ id: 'done', submitted_at: '2026-12-03T10:00:00Z', status: 'applied' }),
      reply({ id: 'b', guest_id: 'b', submitted_at: '2026-12-04T10:00:00Z' }),
    ]);
    expect(list.map((r) => r.id)).toEqual(['b', 'new']);
  });
});

describe('linksCsv', () => {
  it('writes the link when the site is known and leaves it empty when not, quoting names', () => {
    const rows = [{ name: 'Sharma "Ji"', persons: 4, code: 'K7M2QXAB' }];
    expect(linksCsv(rows, 'https://example.com/').split('\n')[1]).toBe('"Sharma ""Ji""","4","K7M2QXAB","https://example.com/?code=K7M2QXAB"');
    expect(linksCsv(rows, null).split('\n')[1].endsWith(',""')).toBe(true);
  });
});

describe('roomTally', () => {
  const both = { [DAY1]: { answer: 'yes' as const, people: 2 }, [DAY2]: { answer: 'yes' as const, people: 2 } };
  const alone = { [DAY1]: { answer: 'yes' as const, people: 1 }, [DAY2]: { answer: 'yes' as const, people: 1 } };
  const room = (guest: string, over: Partial<InviteReply>) =>
    reply({ id: guest + (over.submitted_at ?? ''), guest_id: guest, needs_room: true, arrive_on: DAY1, leave_on: '2027-02-16', answers: both, ...over });

  it('counts households, people and rooms per night, pairing up singles who will share', () => {
    const t = roomTally([
      room('a', {}),
      room('b', { answers: alone, room_share: true }),
      room('c', { answers: alone, room_share: true, arrive_on: DAY2 }),
      room('d', { answers: alone, room_share: false, leave_on: DAY2 }),
      reply({ guest_id: 'e', needs_room: false }),
      reply({ guest_id: 'f' }), // not asked
    ]);
    expect(t.asked).toBe(5);
    expect(t.no).toBe(1);
    expect(t.nights).toEqual([
      { night: DAY1, households: 3, people: 4, sharers: 1, rooms: 3 },
      { night: DAY2, households: 3, people: 4, sharers: 2, rooms: 2 },
    ]);
  });

  it('uses only the latest reply per household and skips dismissed ones', () => {
    const t = roomTally([
      room('a', { submitted_at: '2026-12-01T10:00:00Z' }),
      room('a', { submitted_at: '2026-12-02T10:00:00Z', needs_room: false, arrive_on: null, leave_on: null }),
      room('b', { status: 'dismissed' }),
    ]);
    expect(t).toEqual({ asked: 1, no: 1, nights: [] });
  });
});

describe('name codes', () => {
  it('puts 8 random characters (32^8 endings) after the name', () => {
    const code = nameCode('ASHA', new Set());
    expect(code).toMatch(/^ASHA[A-HJ-NP-Z2-9]{8}$/);
    // Each random character can be any of the 32 letters and digits.
    const seen = new Set<string>();
    for (let b = 0; b < 32; b++) seen.add(nameCode('ASHA', new Set(), () => new Uint8Array(8).fill(b)).slice(4, 5));
    expect(seen.size).toBe(32);
    const many = new Set(Array.from({ length: 2000 }, () => nameCode('ASHA', new Set())));
    expect(many.size).toBe(2000);
  });

  it('takes the name people call them, skipping titles, places and brackets, up to 6 letters', () => {
    expect(nameStem('Asha Verma')).toBe('ASHA');
    expect(nameStem('Meera (Mini) - Pune')).toBe('MEERA');
    expect(nameStem('Dr Ravi (Bittu)')).toBe('RAVI');
    expect(nameStem('Guru Ji - Anandmohan Ji')).toBe('ANANDM');
    expect(nameStem('-')).toBe('GUEST');
    expect(nameStem('Venkataraman Iyer')).toBe('VENKAT');
    expect(nameStem('Jo Ann Mathew - Pune')).toBe('JOANN');
    expect(nameStem('Mohan / Sohan - Agra')).toBe('MOHAN');
  });

  it('avoids codes in use and the old weak shape, and fits the database pattern', () => {
    const seq = (bytes: number[]) => () => new Uint8Array(bytes);
    expect(nameCode('Asha', new Set(), seq([0, 8, 14, 24, 31, 32, 255, 100]))).toBe('ASHAAJQ29A9E');
    let n = 0;
    const counting = () => new Uint8Array(8).fill(n++);
    expect(nameCode('ASHA', new Set(['ASHAAAAAAAAA']), counting)).toBe('ASHABBBBBBBB');
    // Letters then only digits would look like an old weak code: skipped.
    let m = 0;
    const weakFirst = () => (m++ === 0 ? new Uint8Array([0, 0, 0, 0, 0, 24, 25, 26]) : new Uint8Array(8).fill(1));
    expect(nameCode('ASHA', new Set(), weakFirst)).toBe('ASHABBBBBBBB');
    expect(() => nameCode('ASHA', new Set(['ASHAAAAAAAAA']), () => new Uint8Array(8))).toThrow();
    for (const name of ['Asha Verma', 'Meera (Mini) - Pune', 'Jo Ann Mathew - Pune', 'Dr Ravi (Bittu)', 'Venkataraman Iyer']) {
      const code = nameCode(nameStem(name), new Set());
      expect(code).toMatch(CODE_PATTERN);
      expect(isWeakCode(code)).toBe(false);
    }
    expect('K7M2QXAB').toMatch(CODE_PATTERN); // the older random codes are strong and keep working
    expect('VENKAT' + 'K7M2QXAB').toMatch(CODE_PATTERN); // the longest new code
    expect(cleanStem(' ravi 2 ')).toBe('RAVI');
  });

  it('spots the old name codes that migration 0081 reissues', () => {
    expect(isWeakCode('ASHA472')).toBe(true);
    expect(isWeakCode('ASHA47283')).toBe(true);
    expect(isWeakCode('ANANDMOHA23456')).toBe(true);
    expect(isWeakCode('K7M2QXAB')).toBe(false);
    expect(isWeakCode('ASHAK7M2QXAB')).toBe(false);
    expect(isWeakCode('ASHA2345678')).toBe(false); // 7 digits: not a shape the planner ever made
  });
});
