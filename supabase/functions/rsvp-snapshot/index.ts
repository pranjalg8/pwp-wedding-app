// rsvp-snapshot: a read-only JSON snapshot of invite replies for the private Google Sheet "PwP RSVP replies".
// The sheet's Apps Script pulls it every 30 minutes (tools/rsvp-sheet/).
//
//  * Auth: the shared secret RSVP_SHEET_TOKEN, sent in the x-sheet-token header, compared in constant time.
//    Anything else (no header, wrong token, secret not set) is a 401 with no detail. Deploy with --no-verify-jwt,
//    because the caller is Apps Script and has no Supabase login; the token is the only gate. It is a different
//    secret from SHEET_SYNC_TOKEN, so the budget sheet's token can never read guest replies.
//  * Reads only, with the service role inside the function (the invite tables are RLS-protected). Households with a
//    live invite link, their invited days, and their replies. No phone numbers, contacts, invite codes or logins.
//  * No CORS: a browser has no business calling this.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { RSVP_DAYS, shapeRsvpSnapshot, tokenMatches, type RsvpInput } from './rules.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });

Deno.serve(async (req) => {
  if (!(await tokenMatches(req.headers.get('x-sheet-token'), Deno.env.get('RSVP_SHEET_TOKEN')))) {
    return json({ error: 'unauthorized' }, 401);
  }
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'not_allowed' }, 405);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const links = await sb.from('invite_codes').select('guest_id').is('revoked_at', null);
  if (links.error) {
    console.error('rsvp-snapshot read failed', links.error.message);
    return json({ error: 'read_failed' }, 500);
  }
  const ids = links.data.map((l) => l.guest_id);

  const [households, invitedDays, responses] = ids.length
    ? await Promise.all([
        sb.from('guests').select('id, name, side, kind, handled_by, persons').in('id', ids),
        sb.from('guest_rsvps').select('guest_id, event_date, part').in('guest_id', ids).in('event_date', [...RSVP_DAYS]),
        sb
          .from('invite_responses')
          .select('guest_id, responder_name, answers, arrive_on, leave_on, travel, note, needs_room, room_share, submitted_at')
          .in('guest_id', ids)
          .neq('status', 'dismissed'),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];

  const failed = [households, invitedDays, responses].find((r) => r.error);
  if (failed) {
    console.error('rsvp-snapshot read failed', failed.error?.message);
    return json({ error: 'read_failed' }, 500);
  }

  const input = { households: households.data, invitedDays: invitedDays.data, responses: responses.data } as RsvpInput;
  return json(shapeRsvpSnapshot(input, new Date()));
});
