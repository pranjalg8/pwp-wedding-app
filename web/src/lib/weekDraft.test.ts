import { expect, it } from 'vitest';
import { parseWeek } from './weekDraft';
it('keeps overnight events on their start date, with concurrent slots and untimed rituals', () => {
  const rows = parseWeek(
    '## 15 Feb 2027\n- 23:00–00:00 | Meal | Venue | Row 1 | Duration | Check end\n## 16 Feb 2027\n- 00:00–01:00 | Change | Venue | Row 2\n- 00:00–01:00 | Setup | Venue | Row 3\n- TBD | Ritual | Venue | Row 4',
  );
  expect(rows.map((x) => x.day)).toEqual([15, 16, 16, 16]);
  expect(rows[0]).toMatchObject({
    end: '00:00',
    flag: 'Duration',
    note: 'Check end',
  });
  expect(rows[3].start).toBe('TBD');
});
it('rejects a broken source instead of hiding events', () =>
  expect(() => parseWeek('- missing day')).toThrow());
