// Food and kids per day, for the caterer. Pure.
export type Food = 'veg' | 'jain' | 'non_veg' | 'mixed' | 'no_onion_garlic';
export const FOOD_ORDER: Food[] = ['veg', 'jain', 'no_onion_garlic', 'non_veg', 'mixed'];
export const FOOD_LABEL: Record<Food, string> = {
  veg: 'Veg',
  jain: 'Jain',
  no_onion_garlic: 'No onion or garlic',
  non_veg: 'Non-veg',
  mixed: 'Mixed (some veg, some non-veg)',
};
export const FOOD_SHORT: Record<Food, string> = { veg: 'veg', jain: 'Jain', no_onion_garlic: 'no onion or garlic', non_veg: 'non-veg', mixed: 'mixed' };

export type FoodGuest = { id: string; food?: Food | null; kids?: number | null };
export type DayFood = { people: number; byFood: Record<Food, number>; notSaid: number; kids: number };

const empty = (): DayFood => ({ people: 0, byFood: { veg: 0, jain: 0, no_onion_garlic: 0, non_veg: 0, mixed: 0 }, notSaid: 0, kids: 0 });

// People confirmed for one day (coming), split by what their household eats. A household's kids count only up to the
// number of its people coming that day.
export function foodForDay(guests: FoodGuest[], invites: { guest_id: string; event_date: string; coming: number }[], date: string): DayFood {
  const byId = new Map(guests.map((g) => [g.id, g]));
  const out = empty();
  for (const inv of invites) {
    if (inv.event_date !== date || inv.coming <= 0) continue;
    const g = byId.get(inv.guest_id);
    out.people += inv.coming;
    if (g?.food) out.byFood[g.food] += inv.coming;
    else out.notSaid += inv.coming;
    out.kids += Math.min(Math.max(0, g?.kids ?? 0), inv.coming);
  }
  return out;
}

// "40 veg, 6 Jain, 12 not said yet · 5 kids"
export function foodLine(d: DayFood): string {
  const parts = FOOD_ORDER.filter((f) => d.byFood[f] > 0).map((f) => `${d.byFood[f]} ${FOOD_SHORT[f]}`);
  if (d.notSaid > 0) parts.push(`${d.notSaid} not said yet`);
  const food = parts.join(', ');
  return d.kids > 0 ? `${food} · ${d.kids} kid${d.kids === 1 ? '' : 's'}` : food;
}
