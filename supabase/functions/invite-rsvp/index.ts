// Public endpoint behind the invite site's reply form. A household sends the code from its personal link.
//   GET  ?code=K7M2QX  -> { open, days: ["2027-02-14", ...], max, kind, room, nights, extra, greeting }
//        kind: 'both' | 'day2' (15 Feb, whole day) | 'wedding' (15 Feb from the Baraat); room: whether to ask about a
//        room; nights: the nights it may ask for; lang ('en'|'hi') and photos ('all'|'roka'): how the page looks; extra: the schedule of invited days that are not on the printed cards
//        (13 Feb at Shri Kanth), in the shape invite-schedule uses. The public schedule never lists those days.
//        greeting: the line the page greets the household with ("Namaste Mohan ji", "Dear Kabir"), or null.
//   POST { code, name, days, arrive_on, leave_on, travel, note, room? }  -> { ok: true }
// For Pranjal's own guests and anyone invited to 15 Feb only (room: true) the room nights are worked out from the days
// they say yes to (rules.ts nightsFor) and stored as arrive_on / leave_on; anything a form sends for nights is ignored,
// and room.share is no longer read (dropped 9 Dec 2026; room_share is stored as null). Everyone else answers with arrive_on / leave_on (travel plans).
// Replies are only stored (append only) for the couple to review in the planner; nothing here changes the guest list.
// While replies are closed (invite_settings.open = false) both calls answer { open: false } and nothing at all is
// written. An unknown or revoked code looks the same as a closed form: no hint about which codes exist. The answer
// never includes other households, or anything beyond the household's own days, size and the greeting built from its
// own name (the first part only, never the planner's notes after it). While open, each call
// counts against a per-IP limit (IPv6 per /64), a wrong code against a per-IP miss limit, and a real code against a
// per-code limit. Old weak name codes (rules.ts isWeakCode) are refused like a wrong code. If the limit cannot be checked the call is
// refused rather than let through.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { CODE, PER_CODE, PER_IP, asksRoom, greetingFor, checkReply, clientIp, guardedLookup, ipKey, isObject, kindOf, pageFields, roomNights, text } from './rules.ts';
import { CARD_DAYS, publicSchedule, type FunctionRow, type PublicDay, type SiteRow } from '../invite-schedule/rules.ts';

// INVITE_ORIGIN is the invite site's address and must be set; there is no wildcard fallback.
const ORIGIN = Deno.env.get('INVITE_ORIGIN');
const CORS = {
  'Access-Control-Allow-Origin': ORIGIN ?? '',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
const closed = () => json({ open: false });
const busy = () => json({ error: 'Please try again in a little while.' }, 503);
const tooMany = () => json({ error: 'Too many tries. Please wait an hour and try again.' }, 429);

async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (!ORIGIN) return new Response(JSON.stringify({ error: 'not_configured' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'not_allowed' }, 405);

  let body: Record<string, unknown> = {};
  if (req.method === 'POST') {
    const parsed = await req.json().catch(() => null);
    if (!isObject(parsed)) return json({ error: 'Please send the form again.' }, 400);
    body = parsed;
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
    global: { headers: { 'x-actor': 'Invite reply' } },
  });

  const { data: settings } = await sb.from('invite_settings').select('open').maybeSingle();
  if (!settings?.open) return closed();

  const ipBucket = 'ip:' + (await sha256Hex(ipKey(clientIp(req.headers)) + (Deno.env.get('INVITE_RATE_SALT') ?? '')));
  const ipHits = await sb.rpc('invite_rate_hit', { p_bucket: ipBucket });
  if (ipHits.error) return busy();
  if (Number(ipHits.data) > PER_IP) return tooMany();

  // Old counters are of no use after the hour they count; clear them now and then.
  if (Math.random() < 0.02) await sb.from('invite_rate').delete().lt('hour', new Date(Date.now() - 2 * 86_400_000).toISOString());

  const code = text(req.method === 'GET' ? new URL(req.url).searchParams.get('code') : body.code, 14).toUpperCase();
  if (!CODE.test(code)) return closed();
  let looked;
  try {
    looked = await guardedLookup(code, ipBucket, {
      peek: async (bucket) => {
        const r = await sb.rpc('invite_rate_peek', { p_bucket: bucket });
        if (r.error) throw r.error;
        return Number(r.data) || 0;
      },
      hit: async (bucket) => {
        const r = await sb.rpc('invite_rate_hit', { p_bucket: bucket });
        if (r.error) throw r.error;
        return Number(r.data);
      },
      find: async (c) => {
        // A failed query must not count as a wrong code, or a database hiccup could lock a name for the hour.
        const r = await sb.from('invite_codes').select('guest_id, revoked_at').eq('code', c).maybeSingle();
        if (r.error) throw r.error;
        return r.data;
      },
    });
  } catch {
    return busy(); // the limit cannot be checked: refuse rather than let the guess through
  }
  if (looked === 'too_many') return tooMany();
  if (looked === 'closed') return closed();
  const link = looked.link;

  // Counted only for real codes, so made-up codes cannot fill the table.
  const codeHits = await sb.rpc('invite_rate_hit', { p_bucket: 'code:' + code });
  if (codeHits.error) return busy();
  if (Number(codeHits.data) > PER_CODE) return tooMany();

  // invite_lang / invite_photos come with migration 0077. If this function is deployed first, the select without them
  // keeps every link working (the page then shows English with all photos).
  const loadGuest = async () => {
    const r = await sb.from('guests').select('name, persons, handled_by, invite_lang, invite_photos').eq('id', link.guest_id).maybeSingle();
    if (r.error?.code !== '42703') return r;
    return await sb.from('guests').select('name, persons, handled_by').eq('id', link.guest_id).maybeSingle();
  };
  const [{ data: guest }, { data: rsvps }] = await Promise.all([
    loadGuest(),
    sb.from('guest_rsvps').select('event_date, part').eq('guest_id', link.guest_id).order('event_date'),
  ]);
  if (!guest) return closed();
  const days = (rsvps ?? []).map((r: { event_date: string }) => r.event_date);

  const kind = kindOf(rsvps ?? []);
  const askRoom = asksRoom(guest.handled_by, kind);
  const nights = roomNights(kind);
  if (req.method === 'GET') {
    const offCard = days.filter((d: string) => !CARD_DAYS.includes(d));
    let extra: PublicDay[] = [];
    if (offCard.length) {
      const [fns, sites] = await Promise.all([
        sb
          .from('wedding_functions')
          .select('key, name, event_date, slot, sort_order, family_only, start_time, end_time, show_time, venue_site_id, venue_text, invite_name, invite_part, invite_blurb, dress')
          .in('event_date', offCard)
          .eq('family_only', false),
        sb.from('stay_sites').select('id, name, maps_query, maps_url'),
      ]);
      if (!fns.error && !sites.error) extra = publicSchedule(fns.data as FunctionRow[], sites.data as SiteRow[], offCard);
    }
    return json({ open: true, days, max: Math.max(1, Number(guest.persons) || 1), kind, room: askRoom, nights, extra, greeting: greetingFor(guest.name, guest.handled_by), ...pageFields(guest as { invite_lang?: string | null; invite_photos?: string | null }) });
  }

  if (typeof body.website === 'string' && body.website !== '') return json({ ok: true }); // honeypot: pretend it worked
  const checked = checkReply(body, days, { askRoom, nights });
  if ('error' in checked) return json({ error: checked.error }, 400);

  const { error } = await sb.from('invite_responses').insert({ guest_id: link.guest_id, code, ...checked.reply });
  if (error) return json({ error: 'Something went wrong. Please try again.' }, 500);
  return json({ ok: true });
});
