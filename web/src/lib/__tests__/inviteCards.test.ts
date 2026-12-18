import { describe, expect, it } from 'vitest';
import { cardDay, cardText } from '../inviteCards';

const BEFORE = new Date('2026-12-20T12:00:00+05:30');
const AFTER = new Date('2027-02-02T12:00:00+05:30');

describe('cardDay', () => {
  it('writes a date as its weekday and day, in either language', () => {
    expect(cardDay('2027-02-14', 'en')).toBe('Sunday 14 February');
    expect(cardDay('2027-02-13', 'hi')).toBe('शनिवार, 13 फ़रवरी');
  });
});

describe('cardText', () => {
  it('lists only the invited days, in order, and asks for a reply by the reply-by date', () => {
    const t = cardText({ lang: 'en', name: 'Sharma family', days: ['2027-02-15', '2027-02-14'], sender: 'papa', now: BEFORE });
    expect(t.days).toEqual(['Sunday 14 February', 'Monday 15 February']);
    expect(t.scan).toContain('by Tuesday 5 January');
  });

  it('drops the reply-by date once it has passed', () => {
    const t = cardText({ lang: 'hi', name: 'Sharma family', days: ['2027-02-14'], sender: 'papa', now: AFTER });
    expect(t.scan).not.toContain('जनवरी');
  });

  it('marks a wedding-only invite as from the Baraat', () => {
    const t = cardText({ lang: 'en', name: 'Gupta family', days: ['2027-02-15'], weddingOnly: true, sender: 'pranjal', now: BEFORE });
    expect(t.days).toEqual(['Monday 15 February (from the Baraat)']);
  });
});
