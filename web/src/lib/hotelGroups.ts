import type { TreeLine } from './budgetTree';
import { shareOf, type Side } from './budgetPlan';

const sections = ['Room charges', 'Extra beds', 'Meals', 'Hall rentals', 'Package balance'] as const;

export function hotelGroups(lines: TreeLine[], side: Side) {
  const groups = sections.map(label => ({ label, lines: [] as TreeLine[] }));
  for (const line of lines) {
    // A package can contain meals without generating a second payable.
    const split = line.allocation?.match(/Meals including GST: ₹([\d,]+) total, ₹([\d,]+) shared portion/i);
    if (split) {
      const portion = shareOf(Number(split[1].replaceAll(',', '')), Number(split[2].replaceAll(',', '')), side);
      if (portion > 0 && portion <= line.amount) {
        groups[2].lines.push({ ...line, id: line.id + '-meal', label: line.label + ' · breakfast', amount: portion });
        if (portion < line.amount) groups[0].lines.push({ ...line, label: line.label + ' · rooms', amount: line.amount - portion });
        continue;
      }
    }
    const label = line.label;
    const index = /extra bed/i.test(label) ? 1 : /breakfast|lunch|dinner|meals/i.test(label) ? 2 :
      /hall rent/i.test(label) ? 3 : /package|pending balance/i.test(label) ? 4 : 0;
    groups[index].lines.push(line);
  }
  return groups.filter(g => g.lines.length);
}
