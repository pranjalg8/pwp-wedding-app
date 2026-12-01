import { describe, expect, it, vi } from 'vitest';

// feed.ts imports the Supabase client, which needs env vars CI doesn't have; these tests are pure helpers.
vi.mock('../supabase', () => ({ supabase: {} }));
import { daysUntil, dueLabel, groupCards, isLive, nextQuietSlot, type FeedCard } from '../feed';

const at = (h: number, m = 0) => new Date(2026, 10, 23, h, m);

describe('nextQuietSlot', () => {
  it('lands on 8am before 8', () => expect(nextQuietSlot(at(6)).getHours()).toBe(8));
  it('lands on 5pm during the day', () => expect(nextQuietSlot(at(11)).getHours()).toBe(17));
  it('lands on tomorrow 8am in the evening', () => {
    const d = nextQuietSlot(at(21));
    expect([d.getDate(), d.getHours()]).toEqual([24, 8]);
  });
});

describe('due dates', () => {
  it('counts days from today', () => expect(daysUntil('2026-11-25', at(10))).toBe(2));
  it('labels overdue and today', () => {
    expect(dueLabel(null)).toBeNull();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(dueLabel(iso)?.text).toBe('Due today');
  });
});

describe('isLive', () => {
  const base = { status: 'open', snooze_until: null } as FeedCard;
  it('shows open cards', () => expect(isLive(base)).toBe(true));
  it('hides snoozed cards until their slot', () => {
    const now = Date.now();
    expect(isLive({ ...base, status: 'snoozed', snooze_until: new Date(now + 60000).toISOString() }, now)).toBe(false);
    expect(isLive({ ...base, status: 'snoozed', snooze_until: new Date(now - 60000).toISOString() }, now)).toBe(true);
  });
  it('hides done and waiting cards', () => {
    expect(isLive({ ...base, status: 'done' })).toBe(false);
    expect(isLive({ ...base, status: 'waiting' })).toBe(false);
  });
});

describe('groupCards', () => {
  const card = (id: string, domain: string | null, chat: string, kind: FeedCard['kind'], score: number, title = id) =>
    ({ id, domain, chat_name: chat, kind, score, title, body: null }) as FeedCard;
  const cards = [
    card('a', 'other', 'Flat', 'todo', 5),
    card('b', 'other', 'Flat', 'todo', 9, 'Fix the tap'),
    card('c', 'other', 'Work', 'question', 3),
    card('d', 'fam', 'Fam', 'todo', 7),
    card('e', null, 'Misc', 'date', 1),
  ];

  it('groups by domain then chat, biggest first, most urgent first', () => {
    const g = groupCards(cards);
    expect(g.map((x) => [x.domain, x.count])).toEqual([['other', 4], ['fam', 1]]);
    expect(g[0].chats.map((c) => c.chat)).toEqual(['Flat', 'Work', 'Misc']);
    expect(g[0].chats[0].cards.map((c) => c.id)).toEqual(['b', 'a']);
  });
  it('filters by kind and search text', () => {
    expect(groupCards(cards, '', ['todo']).reduce((n, x) => n + x.count, 0)).toBe(3);
    expect(groupCards(cards, 'TAP').flatMap((x) => x.chats.flatMap((c) => c.cards.map((k) => k.id)))).toEqual(['b']);
    expect(groupCards(cards, 'work').map((x) => x.domain)).toEqual(['other']);
  });
});
