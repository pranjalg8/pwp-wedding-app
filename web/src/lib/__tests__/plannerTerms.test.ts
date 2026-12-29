import { expect, it } from 'vitest';
import { plannerTerm } from '../plannerTerms';

const roman = (_english: string, hinglish: string) => hinglish;
const english = (original: string) => original;
it('localises labels while preserving the original English vocabulary', () => {
  for (const [original, local] of [
    ['Waiting', 'Intezaar'],
    ['Open', 'Baaki'],
    ['Overdue 3 days', '3 din ki deri'],
    ['Due in 4 d (8 Feb)', '4 din mein (8 Feb)'],
    ['Due tomorrow', 'Kal tak'],
    ['Unknown', 'Unknown'],
  ]) {
    expect(plannerTerm(roman, original)).toBe(local);
    expect(plannerTerm(english, original)).toBe(original);
  }
});
