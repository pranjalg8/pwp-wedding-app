import { describe, it, expect } from 'vitest';
import { translate } from '../../hooks/useLanguage';
import { arrivalsByDay, departuresByDay, driverList, departureList, type Pickup } from '../transport';
const guests = [{ id: 'g', name: 'Demo', persons: 3, arrive_on: '2027-02-14', leave_on: '2027-02-16', needs_lift: true }];
const rides: Pickup[] = [
  {
    guest_id: 'g',
    pickup: true,
    dropoff: true,
    arrive_at: null,
    mode: 'car',
    ref: null,
    place: 'Gate 1',
    driver: null,
    vehicle: null,
    notes: 'Bag',
    done: false,
    venue_checkout_at: '09:30',
  },
];
describe('Transport handover language', () => {
  const arrival = arrivalsByDay(guests, [], 4, rides).days[0];
  const departure = departuresByDay(guests, rides)[0];
  it('translates pickup instructions with original names and notes', () => {
    const result = driverList(arrival, '14 Feb', translate('hinglish'));
    expect(result).toContain('Lene jaana hai, 14 Feb');
    expect(result).toContain('Samay pata nahi · Demo (3)');
    expect(result).toContain('Apni gaadi Gate 1 par');
    expect(result).toContain('Dhyaan dein: seedhiyan nahi chadh sakte; Bag');
    expect(result).toContain('Driver: abhi tay nahi');
  });
  it('translates drop-off and counts in Hinglish', () => {
    const result = departureList(departure, '16 Feb', translate('hinglish'));
    expect(result).toContain('Chhodne jaana hai, 16 Feb');
    expect(result).toContain('1 parivaar, 3 log');
    expect(result).toContain('Hotel chhodne ka samay: 9:30 am');
    expect(result).toContain('Jagah tay nahi');
  });
  it('translates both lists into Hindi', () => {
    expect(driverList(arrival, '14', translate('hi'))).toContain('लेने जाना है');
    expect(departureList(departure, '16', translate('hi'))).toContain('ड्राइवर: अभी तय नहीं');
  });
});
