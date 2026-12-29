import { it, expect } from 'vitest';
import { STAFF_GROUP, staffPlan, type Meal } from '../meals';

it('counts distinct services, rounds per meal, and flags only same-group overlaps', () => {
  const meal = { meal_date: '2027-02-14', meal: 'lunch', for_whom: STAFF_GROUP } as Meal;
  const plan = staffPlan([meal.meal_date, meal.meal_date, '2027-02-15'], ['lunch', 'lunch', 'dinner'], 3, 100.5, [
    meal,
    { ...meal, meal: 'dinner', for_whom: 'Everyone' },
  ]);
  expect(plan.rows).toHaveLength(4);
  expect(plan.plates).toBe(12);
  expect(plan.total).toBe(1208);
  expect(plan.conflicts).toEqual([plan.rows[0]]);
});
it('requires a selection, whole headcount and explicit rate, including free food', () => {
  expect(staffPlan([], ['lunch'], 4, 5, []).valid).toBe(false);
  for (const n of [0, null, -1, 1.2, 2001]) expect(staffPlan(['2027-02-13'], ['lunch'], n, 10, []).valid).toBe(false);
  for (const r of [-1, null, Infinity]) expect(staffPlan(['2027-02-13'], ['lunch'], 3, r, []).valid).toBe(false);
  expect(staffPlan(['2027-02-13'], ['lunch'], 4, 0, []).total).toBe(0);
});
