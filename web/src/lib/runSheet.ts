// Run sheet: the timed steps inside one function and who looks after each. Pure.
export type RunItem = {
  id: string;
  function_id: string;
  at: string | null; // "17:30" or "17:30:00"
  what: string;
  place: string | null;
  owner: string | null;
  photo: boolean; // the photographer should cover this
  notes: string | null;
  sort_order: number;
};

const clock = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

// Timed steps first, earliest first; steps with no time keep their order at the end.
export function sortRun<T extends Pick<RunItem, 'at' | 'sort_order'>>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.at && b.at) return a.at.slice(0, 5).localeCompare(b.at.slice(0, 5)) || a.sort_order - b.sort_order;
    if (a.at) return -1;
    if (b.at) return 1;
    return a.sort_order - b.sort_order;
  });
}

// The sort_order for a new step: after everything already there.
export const nextOrder = (items: Pick<RunItem, 'sort_order'>[]) => items.reduce((m, i) => Math.max(m, i.sort_order), 0) + 10;

// Plain text for WhatsApp or print. photoOnly keeps the steps marked for the photographer (the shot list).
export function runSheetText(
  fn: { name: string; dayText: string; venue: string | null },
  items: RunItem[],
  { photoOnly = false }: { photoOnly?: boolean } = {},
): string {
  const rows = sortRun(items).filter((i) => !photoOnly || i.photo);
  const head = [`${fn.name}${photoOnly ? ': shots to cover' : ': run sheet'}`, [fn.dayText, fn.venue].filter(Boolean).join(', ')];
  if (rows.length === 0) return [...head, '', photoOnly ? 'No steps are marked for the photographer yet.' : 'No steps yet.'].join('\n');
  const lines = [...head, ''];
  for (const i of rows) {
    lines.push(`${i.at ? clock(i.at) : 'Time to be set'} · ${i.what.trim()}${i.photo && !photoOnly ? ' (photo)' : ''}`);
    const where = [i.place?.trim() ? `At ${i.place.trim()}` : null, i.owner?.trim() ? `Looked after by ${i.owner.trim()}` : null].filter(Boolean).join('. ');
    if (where) lines.push(`  ${where}`);
    if (i.notes?.trim()) lines.push(`  ${i.notes.trim()}`);
  }
  return lines.join('\n');
}
