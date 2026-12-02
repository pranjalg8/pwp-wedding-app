import { describe, expect, it } from 'vitest';
import { allocOf, papaByNight } from '../papaAlloc';
import type { StayNight, StaySite } from '../stay';

const site = (id: string, name: string) => ({ id, name }) as StaySite;
const sites = [site('sk', 'Shri Kanth Hotel'), site('rp', 'Royal Pepper'), site('hs', 'Hotel Sai, Bawal')];
const nights: StayNight[] = [
  { id: '1', site_id: 'sk', night: '2027-02-13', rooms: 2 },
  { id: '2', site_id: 'sk', night: '2027-02-14', rooms: 2 },
  { id: '3', site_id: 'rp', night: '2027-02-14', rooms: 5 },
];
const g = (id: string, name: string, a: unknown) => ({ id, name, extra: a === undefined ? {} : { papa_alloc_24nov: a } });

describe('papaByNight', () => {
  const guests = [
    g('a', 'Guru Ji', { people: 2, rooms: 1, shri_kanth: { '2027-02-13': 1 }, royal_pepper: { '2027-02-14': 1 } }),
    g('b', 'Dada Ji', { people: 1, rooms: 1, shri_kanth: { '2027-02-13': 1, '2027-02-14': 0.5 }, royal_pepper: {} }),
    g('c', 'Nani', { people: 2, rooms: 1, shri_kanth: { '2027-02-13': 1 }, royal_pepper: {} }),
    g('d', 'Not in the plan', undefined),
  ];
  const out = papaByNight(guests, sites, nights);

  it('lists the nights Papa uses, in order', () => {
    expect(out.map((n) => n.night)).toEqual(['2027-02-13', '2027-02-14']);
  });
  it('adds the rooms used per place and flags the rooms over what is booked', () => {
    const feb13 = out[0].sites.find((s) => s.key === 'shri_kanth')!;
    expect(feb13).toMatchObject({ used: 3, available: 2, over: 1 });
    const feb14 = out[1];
    expect(feb14.sites.find((s) => s.key === 'shri_kanth')).toMatchObject({ used: 0.5, available: 2, over: 0 });
    expect(feb14.sites.find((s) => s.key === 'royal_pepper')).toMatchObject({ used: 1, available: 5, over: 0 });
  });
  it('lists only households in the plan, with no booking known as null', () => {
    expect(out[0].households.map((h) => h.name)).toEqual(['Dada Ji', 'Guru Ji', 'Nani']);
    expect(out[0].sites.find((s) => s.key === 'royal_pepper')).toMatchObject({ used: 0, available: null });
  });
  it('reads nothing from a household without the plan', () => {
    expect(allocOf(guests[3])).toBeNull();
  });
});
