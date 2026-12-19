import { DAY1, WEDDING_DAY, type Invite } from './rsvp';

export type SharedAnswer = 'both' | '14' | '15' | 'no';
export type SharedCard = 'both' | '15feb' | 'baraat';
export type SharedSubmission = { card: SharedCard; answer: SharedAnswer; headcount: number };

/** Preserve the household's existing invitation days and part. Never infer a new invitation. */
export function planSharedReply(reply: SharedSubmission, householdSize: number, invites: Invite[]) {
  if (!Number.isInteger(householdSize) || householdSize < 1) throw new Error('The household needs a positive guest count.');
  if (!Number.isInteger(reply.headcount) || reply.headcount < 0 || reply.headcount > householdSize) throw new Error('The response count exceeds this household’s size. Update the household or choose another match.');
  if (reply.answer !== 'no' && reply.headcount < 1) throw new Error('An attending reply needs at least one person.');
  if (reply.card !== 'both' && (reply.answer === 'both' || reply.answer === '14')) throw new Error('This attendance choice is not valid for the invitation.');
  const eligible = reply.card === 'both' ? [DAY1, WEDDING_DAY] : [WEDDING_DAY];
  const rows = invites.filter(i => eligible.includes(i.event_date));
  if (rows.length !== eligible.length) throw new Error('This household is not invited on every day in this reply. Adjust its invitations first.');
  return rows.map(row => {
    const yes = reply.answer === 'both' || (reply.answer === '14' && row.event_date === DAY1) || (reply.answer === '15' && row.event_date === WEDDING_DAY);
    return { id: row.id, event_date: row.event_date, coming: yes ? reply.headcount : 0, maybe: 0, declined: yes ? 0 : householdSize };
  });
}
