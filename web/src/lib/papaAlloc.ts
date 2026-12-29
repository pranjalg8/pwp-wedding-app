import type { StayNight, StaySite } from './stay';

// Papa's room allocation of 24 Nov 2026, stored on each family household as `extra.papa_alloc_24nov`:
// the people he counts, the rooms he gives it, and the rooms it takes each night at Shri Kanth, Royal Pepper or Hotel Sai
// (half rooms are shared). It is read-only reference data: it does not place anyone on the room board.
export type PapaAlloc = {
  people: number;
  rooms: number;
  shri_kanth: Record<string, number>;
  hotel_sai: Record<string, number>;
  royal_pepper: Record<string, number>;
};

export type PapaGuest = { id: string; name: string; extra?: Record<string, unknown> | null };

export type PapaSiteKey = 'shri_kanth' | 'royal_pepper' | 'hotel_sai';

export const SITE_NAME: Record<PapaSiteKey, RegExp> = {
  shri_kanth: /shri\s*kanth/i,
  hotel_sai: /hotel\s*sai\b/i,
  royal_pepper: /royal\s*pepper/i,
};

const numbers = (o: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) if (Number.isFinite(Number(v)) && Number(v) !== 0) out[k] = Number(v);
  return out;
};

export function allocOf(g: PapaGuest): PapaAlloc | null {
  const a = g.extra?.papa_alloc_24nov;
  if (!a || typeof a !== 'object') return null;
  const r = a as Record<string, unknown>;
  return {
    people: Number(r.people) || 0,
    rooms: Number(r.rooms) || 0,
    shri_kanth: numbers(r.shri_kanth),
    hotel_sai: numbers(r.hotel_sai),
    royal_pepper: numbers(r.royal_pepper),
  };
}

export type PapaNight = {
  night: string;
  sites: { key: PapaSiteKey; siteId: string | null; used: number; available: number | null; over: number }[];
  households: { id: string; name: string; people: number; at: Record<PapaSiteKey, number> }[];
};

// Per night: the rooms Papa's plan uses at each place against the rooms booked there that night, and who is where.
export function papaByNight(guests: PapaGuest[], sites: StaySite[], nights: StayNight[]): PapaNight[] {
  const siteId = (key: PapaSiteKey) => sites.find((s) => SITE_NAME[key].test(s.name))?.id ?? null;
  const ids = { shri_kanth: siteId('shri_kanth'), hotel_sai: siteId('hotel_sai'), royal_pepper: siteId('royal_pepper') };
  const allocs = guests.map((g) => ({ g, a: allocOf(g) })).filter((x): x is { g: PapaGuest; a: PapaAlloc } => !!x.a);
  const dates = [
    ...new Set([
      ...allocs.flatMap(({ a }) => [...Object.keys(a.hotel_sai), ...Object.keys(a.shri_kanth), ...Object.keys(a.royal_pepper)]),
    ]),
  ].sort();
  return dates.map((night) => {
    const households = allocs
      .map(({ g, a }) => ({
        id: g.id,
        name: g.name,
        people: a.people,
        at: { hotel_sai: a.hotel_sai[night] ?? 0, shri_kanth: a.shri_kanth[night] ?? 0, royal_pepper: a.royal_pepper[night] ?? 0 },
      }))
      .filter((h) => h.at.hotel_sai > 0 || h.at.shri_kanth > 0 || h.at.royal_pepper > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
    const row = (key: PapaSiteKey) => {
      const used = households.reduce((s, h) => s + h.at[key], 0);
      const available = ids[key] ? (nights.find((n) => n.site_id === ids[key] && n.night === night)?.rooms ?? null) : null;
      return { key, siteId: ids[key], used, available, over: available == null ? 0 : Math.max(0, used - available) };
    };
    return { night, sites: [row('shri_kanth'), row('royal_pepper'), row('hotel_sai')], households };
  });
}
