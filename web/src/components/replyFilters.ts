import type { Item } from './ReplyDetails';
export const collectionFor = (r: Item) =>
  r.data.card === 'reception' ? 'reception-rsvp' : 'wedding-rsvp';
export function onDay({ data: d }: Item, day: string) {
  if (day === 'all') return true;
  if (day === '26') return d.card === 'reception';
  if (d.card === 'reception') return false;
  if (d.answer === 'no') return day === '15' || d.card === 'both';
  return d.answer === 'both' || d.answer === day;
}
export function filterReplies(
  rows: Item[],
  side: string,
  day: string,
  state: string,
  card: string,
  search: string,
) {
  const q = search.trim().toLowerCase();
  return rows.filter((r) => {
    const d = r.data;
    return (
      (side === 'all' || d.order === side) &&
      onDay(r, day) &&
      (card === 'all' || d.card === card) &&
      (state === 'all' ||
        (state === 'declined'
          ? d.answer === 'no'
          : state === 'coming'
            ? d.answer !== 'no'
            : state === d.status)) &&
      [d.name, d.phone, d.note].some((v) => v?.toLowerCase().includes(q))
    );
  });
}
