import { describe, expect, it } from 'vitest';
import { buildMessage, type OutboxRow } from '../../../../supabase/functions/send-notifications/messages';

// Made-up household; real guest names never go in the repo.
const reply = (days: { date: string; answer: string; people?: number }[]): OutboxRow => ({
  id: 'x',
  kind: 'rsvp_reply',
  recipient_profile_id: 'p',
  payload: { household: 'The Sharma family', days },
});
const subject = (days: { date: string; answer: string; people?: number }[]) =>
  buildMessage(reply(days), 'https://example.test').subject;

describe('RSVP reply alert subject', () => {
  it('counts the people coming', () => {
    expect(subject([{ date: '2027-02-14', answer: 'yes', people: 3 }, { date: '2027-02-15', answer: 'maybe', people: 3 }]))
      .toBe('RSVP from The Sharma family: 3 coming');
  });

  it('says not sure yet when every answer is maybe', () => {
    expect(subject([{ date: '2027-02-14', answer: 'maybe', people: 2 }, { date: '2027-02-15', answer: 'maybe', people: 2 }]))
      .toBe('RSVP from The Sharma family: not sure yet');
  });

  it('says not sure yet when some days are maybe and the rest no', () => {
    expect(subject([{ date: '2027-02-14', answer: 'no' }, { date: '2027-02-15', answer: 'maybe', people: 2 }]))
      .toBe('RSVP from The Sharma family: not sure yet');
  });

  it('says not coming only when every answer is no', () => {
    expect(subject([{ date: '2027-02-14', answer: 'no' }, { date: '2027-02-15', answer: 'no' }]))
      .toBe('RSVP from The Sharma family: not coming');
  });
});
