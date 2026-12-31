import { expect, it } from 'vitest';
import { hotelGroups } from '../hotelGroups';
it('allocates breakfast once and preserves each side of a bundled payment', () => {
  for (const side of ['both','pranjal','paridhi'] as const) {
    const amount = side === 'both' ? 100 : 50;
    const groups = hotelGroups([{ id:'a', label:'Hotel', amount, kind:'pending', estimate:false, date:'', allocation:'Meals including GST: ₹30 total, ₹10 shared portion' }], side);
    const food = side === 'both' ? 30 : side === 'pranjal' ? 20 : 10;
    expect(groups.map(g => [g.label,g.lines[0].amount])).toEqual([['Room charges',amount-food],['Meals',food]]);
  }
});
