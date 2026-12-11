import { describe, expect, it } from 'vitest';
import { CODE, PER_IP_MISS, PER_PREFIX_MISS, asksRoom, checkReply, clientIp, codePrefix, greetingFor, guardedLookup, isDay, isObject, kindOf, roomNights, type LookupDeps } from '../../../../supabase/functions/invite-rsvp/rules';

const DAYS = ['2027-02-14', '2027-02-15'];
const form = (over: Record<string, unknown> = {}) => ({
  name: 'Asha',
  days: { '2027-02-14': { answer: 'yes', people: 3 }, '2027-02-15': { answer: 'no', people: 2 } },
  ...over,
});
const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

describe('checkReply', () => {
  it('keeps a good reply, with no people on a day they cannot come', () => {
    const out = checkReply(form({ arrive_on: '2027-02-14', leave_on: '2027-02-16', note: ' Veg ' }), DAYS);
    expect(out).toEqual({
      reply: {
        responder_name: 'Asha',
        answers: { '2027-02-14': { answer: 'yes', people: 3 }, '2027-02-15': { answer: 'no', people: 0 } },
        arrive_on: '2027-02-14',
        leave_on: '2027-02-16',
        travel: null,
        note: 'Veg',
        needs_room: null,
        room_share: null,
      },
    });
  });

  it('lets an off-card day (13 Feb) be left out, but checks it when it is sent', () => {
    const three = ['2027-02-13', ...DAYS];
    const left = checkReply(form(), three);
    expect('reply' in left && Object.keys(left.reply.answers)).toEqual(DAYS);
    const sent = checkReply(form({ days: { ...form().days, '2027-02-13': { answer: 'maybe', people: 2 } } }), three);
    expect('reply' in sent && sent.reply.answers['2027-02-13']).toEqual({ answer: 'maybe', people: 2 });
    expect(checkReply(form({ days: { ...form().days, '2027-02-13': { answer: 'yes', people: 0 } } }), three)).toHaveProperty('error');
    expect(checkReply(form({ days: { '2027-02-13': { answer: 'yes', people: 2 } } }), three)).toHaveProperty('error');
  });

  it('asks an off-card day when it is the only day invited', () => {
    expect(checkReply(form({ days: {} }), ['2027-02-13'])).toHaveProperty('error');
  });

  it('keeps only the days the household is invited to', () => {
    const out = checkReply(form(), ['2027-02-15']);
    expect('reply' in out && Object.keys(out.reply.answers)).toEqual(['2027-02-15']);
  });

  it('refuses coming or maybe with nobody, so it cannot read as the whole household declining', () => {
    expect(checkReply(form({ days: { '2027-02-14': { answer: 'yes', people: 0 } } }), ['2027-02-14'])).toHaveProperty('error');
    expect(checkReply(form({ days: { '2027-02-14': { answer: 'maybe', people: 0 } } }), ['2027-02-14'])).toHaveProperty('error');
  });

  it('refuses a missing answer, a bad count, a missing name and no invited days', () => {
    expect(checkReply(form({ days: {} }), DAYS)).toHaveProperty('error');
    expect(checkReply(form({ days: 'yes' }), DAYS)).toHaveProperty('error');
    expect(checkReply(form({ days: { '2027-02-14': { answer: 'yes', people: 21 } } }), ['2027-02-14'])).toHaveProperty('error');
    expect(checkReply(form({ days: { '2027-02-14': { answer: 'yes', people: 1.5 } } }), ['2027-02-14'])).toHaveProperty('error');
    expect(checkReply(form({ name: '  ' }), DAYS)).toHaveProperty('error');
    expect(checkReply(form(), [])).toHaveProperty('error');
  });

  it('needs both dates or neither, with leaving after arriving', () => {
    expect(checkReply(form({ arrive_on: '2027-02-14' }), DAYS)).toHaveProperty('error');
    expect(checkReply(form({ arrive_on: '2027-02-15', leave_on: '2027-02-15' }), DAYS)).toHaveProperty('error');
    expect(checkReply(form({ arrive_on: '2027-02-31', leave_on: '2027-03-01' }), DAYS)).toHaveProperty('error');
  });
});

describe('checkReply with the room question (Pranjal\'s friends)', () => {
  const both = { '2027-02-14': { answer: 'yes', people: 2 }, '2027-02-15': { answer: 'yes', people: 2 } };
  const ask = (over: Record<string, unknown>, days = DAYS) => checkReply(form({ days: both, ...over }), days, { askRoom: true });

  it('turns the nights into arriving and leaving days', () => {
    const out = ask({ room: { need: 'yes', nights: ['2027-02-15', '2027-02-14'] } });
    expect(out).toMatchObject({ reply: { needs_room: true, room_share: null, arrive_on: '2027-02-14', leave_on: '2027-02-16' } });
    expect(ask({ room: { need: 'yes', nights: ['2027-02-15'] } })).toMatchObject({ reply: { arrive_on: '2027-02-15', leave_on: '2027-02-16' } });
  });

  it('records heading home, and ignores the old date pickers for these households', () => {
    const out = ask({ room: { need: 'no' }, arrive_on: '2027-02-14', leave_on: '2027-02-16' });
    expect(out).toMatchObject({ reply: { needs_room: false, room_share: null, arrive_on: null, leave_on: null } });
  });

  it('falls back to the dates when the form has no room question (an older copy of the site)', () => {
    expect(ask({ arrive_on: '2027-02-14', leave_on: '2027-02-16' })).toMatchObject({ reply: { needs_room: null, arrive_on: '2027-02-14', leave_on: '2027-02-16' } });
  });

  it('insists on an answer and at least one night', () => {
    expect(ask({ room: {} })).toHaveProperty('error');
    expect(ask({ room: null })).toHaveProperty('error');
    expect(ask({ room: { need: 'maybe' } })).toHaveProperty('error');
    expect(ask({ room: { need: 'yes', nights: [] } })).toHaveProperty('error');
  });

  it('keeps only nights on days they are coming, in a row', () => {
    const office = { '2027-02-15': { answer: 'yes', people: 1 } };
    expect(ask({ days: office, room: { need: 'yes', nights: ['2027-02-14'] } }, ['2027-02-15'])).toHaveProperty('error');
    const gap = checkReply(form({ days: both, room: { need: 'yes', nights: ['2027-02-14', '2027-02-16'] } }), DAYS, { askRoom: true });
    expect(gap).toMatchObject({ reply: { arrive_on: '2027-02-14', leave_on: '2027-02-15' } }); // 16 Feb is not a coming day
  });

  it('asks about sharing only when someone comes alone', () => {
    const alone = { '2027-02-14': { answer: 'yes', people: 1 }, '2027-02-15': { answer: 'maybe', people: 1 } };
    expect(ask({ days: alone, room: { need: 'yes', nights: ['2027-02-14'], share: true } })).toMatchObject({ reply: { room_share: true } });
    expect(ask({ days: alone, room: { need: 'yes', nights: ['2027-02-14'] } })).toMatchObject({ reply: { room_share: false } });
    expect(ask({ room: { need: 'yes', nights: ['2027-02-14'], share: true } })).toMatchObject({ reply: { room_share: null } });
  });

  it('skips the question when they cannot come at all', () => {
    const none = { '2027-02-14': { answer: 'no', people: 0 }, '2027-02-15': { answer: 'no', people: 0 } };
    expect(ask({ days: none })).toMatchObject({ reply: { needs_room: null, arrive_on: null, leave_on: null } });
  });
});

describe('invite kinds and room nights', () => {
  it('reads the card from the invited days and the part of 15 Feb', () => {
    expect(kindOf([{ event_date: '2027-02-14' }, { event_date: '2027-02-15', part: 'full' }])).toBe('both');
    expect(kindOf([{ event_date: '2027-02-15', part: 'full' }])).toBe('day2');
    expect(kindOf([{ event_date: '2027-02-15', part: 'wedding' }])).toBe('wedding');
    expect(kindOf([{ event_date: '2027-02-14' }])).toBe('day1');
    expect(kindOf([])).toBe('none');
  });

  it('offers both nights to two-day guests, the 15 Feb night to whole-day guests, and none to wedding-only guests', () => {
    expect(roomNights('both')).toEqual(['2027-02-14', '2027-02-15']);
    expect(roomNights('day2')).toEqual(['2027-02-15']);
    expect(roomNights('wedding')).toEqual([]);
    expect(roomNights('none')).toEqual([]);
  });

  it("asks Pranjal's guests and anyone invited to 15 Feb only", () => {
    expect(asksRoom('pranjal', 'both')).toBe(true);
    expect(asksRoom('papa', 'both')).toBe(false);
    expect(asksRoom('papa', 'wedding')).toBe(true);
    expect(asksRoom('puru', 'day2')).toBe(true);
  });

  it('keeps a 15 Feb guest to the night of 15 Feb even if 14 Feb is sent', () => {
    const d = { '2027-02-15': { answer: 'yes', people: 2 } };
    const out = checkReply(form({ days: d, room: { need: 'yes', nights: ['2027-02-14', '2027-02-15'] } }), ['2027-02-15'], { askRoom: true, nights: ['2027-02-15'] });
    expect(out).toMatchObject({ reply: { arrive_on: '2027-02-15', leave_on: '2027-02-16' } });
  });
});

describe('wedding-only guests and rooms', () => {
  it('records no room for a wedding-only reply, even if one is sent', () => {
    const d = { '2027-02-15': { answer: 'yes', people: 2 } };
    const sent = checkReply(form({ days: d, room: { need: 'yes', nights: ['2027-02-15'] } }), ['2027-02-15'], { askRoom: true, nights: [] });
    expect(sent).toMatchObject({ reply: { needs_room: null, arrive_on: null, leave_on: null } });
    const site = checkReply(form({ days: d }), ['2027-02-15'], { askRoom: true, nights: [] }); // the site sends no room field
    expect(site).toMatchObject({ reply: { needs_room: null, arrive_on: null, leave_on: null } });
  });
});

describe('request helpers', () => {
  it('accepts only real days and plain objects', () => {
    expect(isDay('2027-02-28')).toBe(true);
    expect(isDay('2027-02-30')).toBe(false);
    expect(isObject(null)).toBe(false);
    expect(isObject([])).toBe(false);
    expect(isObject({})).toBe(true);
  });

  it('prefers the address the proxy sets over one the caller can send', () => {
    expect(clientIp(headers({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.1.1.1');
    expect(clientIp(headers({ 'x-forwarded-for': '9.9.9.9, 2.2.2.2' }))).toBe('2.2.2.2');
    expect(clientIp(headers({}))).toBe('unknown');
  });
});

describe('code guessing limits', () => {
  // An in-memory stand-in for the hourly counters and the code table.
  const world = (real: string[] = []) => {
    const counts = new Map<string, number>();
    const deps: LookupDeps = {
      peek: async (b) => counts.get(b) ?? 0,
      hit: async (b) => {
        counts.set(b, (counts.get(b) ?? 0) + 1);
        return counts.get(b)!;
      },
      find: async (c) => (real.includes(c) ? { guest_id: 'g1', revoked_at: null } : null),
    };
    return { counts, deps };
  };

  it('takes the name before the trailing digits as the prefix', () => {
    expect(codePrefix('ASHA47283')).toBe('ASHA');
    expect(codePrefix('ASHA472')).toBe('ASHA');
    expect(codePrefix('K7M2QXAB')).toBe('K7M2QXAB');
    expect(codePrefix('222222')).toBe('222222');
  });

  it('accepts old and new code lengths', () => {
    for (const c of ['ASHA472', 'K7M2QXAB', 'ASHA47283', 'ANANDMOHA23456']) expect(CODE.test(c)).toBe(true);
    expect(CODE.test('ASHA47234567890'.replace(/0/g, '2'))).toBe(false);
  });

  it('locks a name prefix after 30 wrong codes within the hour, even from different addresses', async () => {
    const { deps } = world(['ASHA47283']);
    let last = 'closed';
    for (let i = 0; i < PER_PREFIX_MISS; i++) {
      const guess = 'ASHA' + (i + 8 ** 5).toString(8).split('').map((d) => String(Number(d) + 2)).join('').slice(-5); // a new address every time, so no single address is near its own limit
      const out = await guardedLookup(guess, 'ip' + i, deps);
      last = typeof out === 'string' ? out : 'ok';
    }
    expect(last).toBe('too_many'); // the 30th miss already locks
    // The lock covers the real code too, and any address.
    expect(await guardedLookup('ASHA47283', 'fresh-address', deps)).toBe('too_many');
    // Other names are not affected.
    expect(await guardedLookup('MEERA23456', 'fresh-address', deps)).toBe('closed');
  });

  it('answers wrong codes below the limit like a closed form', async () => {
    const { deps } = world();
    for (let i = 0; i < 5; i++) expect(await guardedLookup('ASHA2222' + (i + 2), 'ip1', deps)).toBe('closed');
  });

  it('stops one address after 10 misses, whatever the names', async () => {
    const { deps } = world();
    const names = ['ASHA', 'MEERA', 'RAVI', 'KIRAN', 'NEHA', 'ROHAN', 'PRIYA', 'ARUN', 'SITA', 'VIKRAM'];
    let last = '';
    for (const n of names) {
      const out = await guardedLookup(n + '22222', 'one-ip', deps);
      last = typeof out === 'string' ? out : 'ok';
    }
    expect(PER_IP_MISS).toBe(10);
    expect(last).toBe('too_many');
    expect(await guardedLookup('TARA22222', 'one-ip', deps)).toBe('too_many');
    expect(await guardedLookup('TARA22222', 'other-ip', deps)).toBe('closed');
  });

  it('lets a guest with the right code in, and counts nothing for it', async () => {
    const { deps, counts } = world(['ASHA47283']);
    const out = await guardedLookup('ASHA47283', 'ip1', deps);
    expect(out).toEqual({ link: { guest_id: 'g1', revoked_at: null } });
    expect(counts.size).toBe(0);
  });

  it('counts nothing when the lookup itself fails', async () => {
    const { deps, counts } = world(['ASHA47283']);
    deps.find = async () => {
      throw new Error('database unavailable');
    };
    await expect(guardedLookup('ASHA47283', 'ip1', deps)).rejects.toThrow('database unavailable');
    expect(counts.size).toBe(0);
  });

  it('treats a revoked code as a miss', async () => {
    const { deps } = world();
    deps.find = async () => ({ guest_id: 'g1', revoked_at: '2026-12-01T00:00:00Z' });
    expect(await guardedLookup('ASHA47283', 'ip1', deps)).toBe('closed');
  });
});

describe('greetingFor', () => {
  it('greets the family by the first part of the planner name, with ji', () => {
    expect(greetingFor('Mohan Sharma - Agra', 'papa')).toBe('Namaste Mohan Sharma ji');
    expect(greetingFor('Vinod / Sunil / Anil - Jhansi', 'papa')).toBe('Namaste Vinod ji');
    expect(greetingFor('Dr Kavita (Pinky)', 'papa')).toBe('Namaste Dr Kavita ji');
    expect(greetingFor('Ramesh Verma-Etawah', 'puru')).toBe('Namaste Ramesh Verma ji');
    expect(greetingFor('Narendra (Pappu)-Lucknow', 'papa')).toBe('Namaste Narendra ji');
  });

  it('does not add a second ji', () => {
    expect(greetingFor('Shyam Tiwari Guru Ji', 'papa')).toBe('Namaste Shyam Tiwari Guru Ji');
    expect(greetingFor('Guru Ji - Omkar Ji', 'papa')).toBe('Namaste Guru Ji');
  });

  it("greets Pranjal's friends by first name, skipping a title", () => {
    expect(greetingFor('Kabir Malhotra', 'pranjal')).toBe('Dear Kabir');
    expect(greetingFor('Dr Farhan Qureshi', 'pranjal')).toBe('Dear Farhan');
  });

  it('gives no greeting for a name that reads as a note, or no name', () => {
    expect(greetingFor("Neha's brother and Pooja - Banda", 'papa')).toBeNull();
    expect(greetingFor('Bank Wali Chachi', 'papa')).toBeNull();
    expect(greetingFor('', 'papa')).toBeNull();
    expect(greetingFor(null, 'pranjal')).toBeNull();
  });
});

describe('pageFields', () => {
  it('gives the page language and photo set, defaulting to English and all photos', async () => {
    const { pageFields } = await import('../../../../supabase/functions/invite-rsvp/rules');
    expect(pageFields({ invite_lang: 'hi', invite_photos: 'roka' })).toEqual({ lang: 'hi', photos: 'roka' });
    expect(pageFields({})).toEqual({ lang: 'en', photos: 'all' });
    expect(pageFields({ invite_lang: 'xx', invite_photos: null })).toEqual({ lang: 'en', photos: 'all' });
  });
});
