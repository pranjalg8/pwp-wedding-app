import { describe, expect, it } from 'vitest';
import { arrivalsByDay, driverList, howLabel, timeLabel, type Pickup } from '../transport';
import { enqueue, flush } from '../checkinQueue';

const g = (id: string, persons: number, arrive_on: string | null, needs_lift = false) => ({ id, name: id, persons, needs_lift, arrive_on });

describe('arrivalsByDay', () => {
  const pk = (guest_id: string, extra: Partial<Pickup> = {}): Pickup => ({
    guest_id, pickup: true, arrive_at: null, mode: null, ref: null, place: null, driver: null, vehicle: null, notes: null, done: false, ...extra,
  });
  it('groups by day, counts rides and vehicles from pickups, and counts undated households', () => {
    const { days, undated } = arrivalsByDay(
      [g('a', 3, '2027-02-13', true), g('b', 4, '2027-02-13'), g('c', 2, '2027-02-12', true), g('d', 5, null)],
      [{ guest_id: 'a', travel: ' Train 12951, 6am ' }, { guest_id: 'c', travel: null }],
      4,
      [pk('a', { arrive_at: '09:15:00' }), pk('b', { arrive_at: '06:40', driver: 'Anil' }), pk('c', { pickup: false })],
    );
    expect(undated).toBe(1);
    expect(days.map((d) => d.date)).toEqual(['2027-02-12', '2027-02-13']);
    const d13 = days[1];
    expect(d13.people).toBe(7);
    expect(d13.ridePeople).toBe(7);
    expect(d13.vehicles).toBe(2);
    expect(d13.unassigned).toBe(1);
    expect(d13.households.map((h) => h.id)).toEqual(['b', 'a']); // earliest first
    expect(d13.households[1].travel).toBe('Train 12951, 6am');
    expect(d13.households[1].stairs).toBe(true);
    // stairs alone no longer means a car
    expect(days[0].ridePeople).toBe(0);
    expect(days[0].vehicles).toBe(0);
  });
  it('guards a bad seat count', () => {
    expect(arrivalsByDay([g('a', 3, '2027-02-13')], [], 0, [pk('a')]).days[0].vehicles).toBe(3);
  });
  it('writes a driver list with only the rides, in time order', () => {
    const { days } = arrivalsByDay(
      [g('Sharma family', 4, '2027-02-13', true), g('Gupta family', 2, '2027-02-13'), g('Local family', 3, '2027-02-13')],
      [],
      4,
      [
        pk('Sharma family', { arrive_at: '07:30', mode: 'train', ref: '12951', place: 'Gurugram station', driver: 'Anil', vehicle: 'Innova', notes: 'Wheelchair' }),
        pk('Gupta family', { arrive_at: '06:05', mode: 'flight', ref: '6E 2134', place: 'Delhi airport' }),
      ],
    );
    expect(driverList(days[0], 'Sat 13 Feb')).toBe(
      [
        'Pickups, Sat 13 Feb',
        '2 households, 6 people',
        '',
        '6:05 am · Gupta family (2)',
        'Flight 6E 2134 to Delhi airport',
        'Driver: not assigned yet',
        '',
        '7:30 am · Sharma family (4)',
        'Train 12951 to Gurugram station',
        'Driver: Anil, Innova',
        'Note: cannot manage stairs; Wheelchair',
      ].join('\n'),
    );
  });
  it('labels times and travel', () => {
    expect(timeLabel('00:10:00')).toBe('12:10 am');
    expect(timeLabel('13:05')).toBe('1:05 pm');
    expect(timeLabel(null)).toBe('');
    expect(howLabel(null)).toBe('');
    expect(howLabel(pk('x', { mode: 'car' }))).toBe('Own car');
  });
});

describe('check-in queue', () => {
  it('keeps only the latest write per household and day', () => {
    let q = enqueue([], { guest_id: 'a', event_date: '2027-02-15', people: 2 });
    q = enqueue(q, { guest_id: 'a', event_date: '2027-02-15', people: 0 });
    q = enqueue(q, { guest_id: 'a', event_date: '2027-02-14', people: 1 });
    expect(q).toHaveLength(2);
    expect(q.find((w) => w.event_date === '2027-02-15')?.people).toBe(0);
  });
  it('flush keeps failures, including thrown ones', async () => {
    const q = [1, 2, 3].map((n) => ({ guest_id: `g${n}`, event_date: '2027-02-15', people: n }));
    const left = await flush(q, async (w) => {
      if (w.people === 2) return false;
      if (w.people === 3) throw new Error('offline');
      return true;
    });
    expect(left.map((w) => w.people)).toEqual([2, 3]);
  });
});
