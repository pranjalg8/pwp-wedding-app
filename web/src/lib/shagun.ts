export type Gift = {
  person: string;
  direction: 'given' | 'received';
  amount: number | null;
  gift: string | null;
  occasion: string | null;
};
export type Entry = Gift & { id: string; updated_at: string };

export function validGift(row: Gift) {
  const a = row.amount;
  return !!row.person.trim() && (a === null ? !!row.gift?.trim() : Number.isInteger(a) && a > 0 && a <= 2147483647);
}

export function giftTotals(rows: Gift[]) {
  const totals = { given: 0, received: 0 };
  for (const row of rows) totals[row.direction] += row.amount ?? 0;
  return totals;
}
