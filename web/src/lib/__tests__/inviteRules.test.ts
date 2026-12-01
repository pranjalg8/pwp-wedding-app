import { describe, expect, it } from 'vitest';
import { asksRoom, checkReply, clientIp, isDay, isObject, kindOf, roomNights } from '../../../../supabase/functions/invite-rsvp/rules';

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
