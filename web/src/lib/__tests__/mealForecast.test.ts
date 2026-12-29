import { describe, expect, it } from 'vitest';
import { mealForecast, type MealEvent, type MealHousehold } from '../mealForecast';
import { WEDDING_DAY as date, type Invite } from '../rsvp';

const fn = (key: string, sort_order: number): MealEvent => ({
  key,
  sort_order,
  id: key,
  event_date: date,
  name: key,
  family_only: false,
});
const events = [fn('haldi', 1), fn('shaadi', 2), fn('late', 3)];
const guests: MealHousehold[] = [
  { id: 'a', persons: 6, kind: 'family', kids: 2, food: 'veg' },
  { id: 'b', persons: 4, kind: 'guest', food: 'mixed' },
  { id: 'c', persons: 3, kind: 'staff', food: 'jain' },
  { id: 'd', persons: 2 },
];
const rows: Invite[] = guests.map((g) => ({
  guest_id: g.id,
  id: g.id,
  event_date: date,
  part: g.id === 'b' ? 'wedding' : 'full',
  coming: g.id === 'a' ? 3 : 1,
  maybe: 1,
  declined: g.id === 'a' ? 1 : 0,
}));
const forecast = (event?: MealEvent) => mealForecast(date, events, guests, rows, event);
describe('Meal estimates from daily attendance', () => {
  it('counts guests once a day and keeps staff, uncertain guests and declines separate', () => {
    expect(forecast().people).toEqual({ yes: 5, maybe: 3, waiting: 3, no: 1, households: 3 });
    expect(forecast().maximum).toBe(11);
    expect(forecast().staff).toMatchObject({ yes: 1, maybe: 1, waiting: 1 });
  });
  it('limits wedding-only guests to Baraat and later', () => {
    expect(forecast(events[0]).people.yes).toBe(4);
    expect(forecast(events[1]).people.yes).toBe(5);
    expect(forecast(events[2]).people.yes).toBe(5);
  });
  it('separates private functions from general attendance', () => {
    const r = forecast({ ...events[0], family_only: true });
    expect(r.people.yes).toBe(3);
    expect(r.staff.households).toBe(0);
  });
  it('keeps mixed and unknown meals distinct, limits child counts to the RSVP and avoids inventing exact ages', () => {
    const r = forecast();
    expect(r.food.byFood).toMatchObject({ veg: 3, jain: 0, mixed: 1 });
    expect(r.food.notSaid).toBe(1);
    expect([r.kidsMin, r.food.kids]).toEqual([0, 2]);
    const all = mealForecast(date, events, guests, [{ ...rows[0], coming: 6, declined: 0, maybe: 0 }]);
    expect([all.kidsMin, all.food.kids]).toEqual([2, 2]);
  });
  it('distinguishes no data from a fully declined day and detects unmatched households', () => {
    expect(mealForecast('2027-02-14', events, guests, rows).people.households).toBe(0);
    expect(mealForecast(date, events, guests, [{ ...rows[3], coming: 0, declined: 2, maybe: 0 }]).people).toMatchObject({
      yes: 0,
      no: 2,
      households: 1,
    });
    expect(mealForecast(date, events, [], rows).missing).toBe(4);
  });
});
