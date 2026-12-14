import { describe, expect, it } from 'vitest';
import { nextOrder, runSheetText, sortRun, type RunItem } from '../runSheet';
import { foodForDay, foodLine } from '../food';

const item = (id: string, at: string | null, sort_order: number, extra: Partial<RunItem> = {}): RunItem => ({
  id, function_id: 'f', at, what: id, place: null, owner: null, photo: false, notes: null, sort_order, ...extra,
});

describe('run sheet', () => {
  it('puts timed steps first, earliest first, and untimed ones after in their order', () => {
    const out = sortRun([item('c', null, 20), item('b', '18:00:00', 10), item('a', '17:30', 30), item('d', null, 5)]);
    expect(out.map((i) => i.id)).toEqual(['a', 'b', 'd', 'c']);
  });
  it('gives a new step the next order', () => {
    expect(nextOrder([])).toBe(10);
    expect(nextOrder([item('a', null, 40), item('b', null, 10)])).toBe(50);
  });
  it('writes the whole sheet and the photographer shot list', () => {
    const items = [
      item('Varmala', '19:30', 10, { place: 'Main lawn', owner: 'Puru', photo: true }),
      item('Baraat starts', '17:30', 20, { owner: 'Band leader', notes: 'Horse at the gate' }),
      item('Vidaai', null, 30, { photo: true }),
    ];
    const fn = { name: 'Wedding', dayText: 'Mon 15 Feb', venue: 'Royal Pepper' };
    expect(runSheetText(fn, items)).toBe(
      [
        'Wedding: run sheet',
        'Mon 15 Feb, Royal Pepper',
        '',
        '5:30 pm · Baraat starts',
        '  Looked after by Band leader',
        '  Horse at the gate',
        '7:30 pm · Varmala (photo)',
        '  At Main lawn. Looked after by Puru',
        'Time to be set · Vidaai (photo)',
      ].join('\n'),
    );
    expect(runSheetText(fn, items, { photoOnly: true }).split('\n').filter((l) => l.includes('·'))).toEqual(['7:30 pm · Varmala', 'Time to be set · Vidaai']);
    expect(runSheetText({ ...fn, venue: null }, [], { photoOnly: true })).toBe('Wedding: shots to cover\nMon 15 Feb\n\nNo steps are marked for the photographer yet.');
  });
});

describe('food per day', () => {
  const guests = [
    { id: 'a', food: 'veg' as const, kids: 2 },
    { id: 'b', food: 'jain' as const, kids: 0 },
    { id: 'c', food: null, kids: 3 },
  ];
  const invites = [
    { guest_id: 'a', event_date: '2027-02-15', coming: 5 },
    { guest_id: 'b', event_date: '2027-02-15', coming: 2 },
    { guest_id: 'c', event_date: '2027-02-15', coming: 1 },
    { guest_id: 'a', event_date: '2027-02-14', coming: 0 },
    { guest_id: 'zz', event_date: '2027-02-15', coming: 2 },
  ];
  it('splits confirmed people by food and caps kids at those coming', () => {
    const d = foodForDay(guests, invites, '2027-02-15');
    expect(d.people).toBe(10);
    expect(d.byFood.veg).toBe(5);
    expect(d.byFood.jain).toBe(2);
    expect(d.notSaid).toBe(3);
    expect(d.kids).toBe(3); // 2 from a, 1 (capped) from c
    expect(foodLine(d)).toBe('5 veg, 2 Jain, 3 not said yet · 3 kids');
    expect(foodForDay(guests, invites, '2027-02-14').people).toBe(0);
  });
});
