import { describe, expect, it } from 'vitest';
import { needsYou, type NeedTask } from '../needsYou';

const task = (id: string, over: Partial<NeedTask> = {}): NeedTask => ({ id, title: id, topic_id: null, owner: null, priority: null, due_date: null, sort_order: 0, ...over });
const daysTo = (iso: string) => Number(iso.slice(-2)) - 10; // "today" is the 10th

describe('needsYou', () => {
  it('lists a task once even when it is late and undecided', () => {
    const out = needsYou([task('a', { due_date: '2026-12-08' })], new Map([['a', 2]]), [], daysTo);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ days: -2, openOptions: 2 });
  });
  it('puts late work first, mixes in payments by date, then high priority decisions', () => {
    const out = needsYou(
      [task('low'), task('high', { priority: 'high' }), task('late', { due_date: '2026-12-09' }), task('far', { due_date: '2026-12-30' })],
      new Map([['low', 1], ['high', 1]]),
      [{ id: 'p', payee: 'Florist', amount: 5000, due_date: '2026-12-11', days: 1 }],
      daysTo
    );
    expect(out.map((n) => n.id)).toEqual(['t-late', 'p-p', 't-high', 't-low', 't-far']);
  });
  it('leaves out undated tasks with nothing to decide, and keeps every due task past the next five', () => {
    const due = Array.from({ length: 7 }, (_, i) => task(`d${i}`, { due_date: `2026-12-1${i}`, sort_order: i }));
    expect(needsYou([task('idle'), ...due], new Map(), [], daysTo)).toHaveLength(7);
  });
});
