// The checks behind the invite-rsvp function. No imports, so the web test suite can run them.

// Name codes (ASHAK7M2QXAB: up to 6 letters of the name and 8 random characters) and the older random codes
// (K7M2QXAB) both match. Digits are 2-9 only.
export const CODE = /^[A-Z2-9]{6,14}$/;
// The old name codes, a name and then only 3 to 5 digits (512 or 32768 endings per name), were reissued by migration
// 0081. They are refused without a lookup and count as a miss, so a guesser gains nothing from that shape even if the
// function is deployed before the migration runs. Kept in step with isWeakCode in web/src/lib/replies.ts.
export const isWeakCode = (code: string) => /^[A-Z]{3,9}[2-9]{3,5}$/.test(code);
export const PER_IP = 60; // calls an hour
export const PER_CODE = 20; // calls an hour for one real code, from anywhere
// Misses (a well-formed code that is not a live invite) are counted apart from calls, so a guesser runs out sooner than
// a guest who mistypes once or twice. They are counted per visitor only: with 32^8 endings per name a guesser would need
// billions of addresses, and there is no shared per-name lock that a stranger could use to lock a household out.
export const PER_IP_MISS = 10;
export const MAX_PEOPLE = 20;

export const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// A real calendar day as YYYY-MM-DD: 2027-02-31 does not pass.
export function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// The visitor's address for the hourly limit. cf-connecting-ip is set by the platform's proxy; x-forwarded-for can
// start with whatever the caller sent, so it is only the fallback, and then its last entry is the one a proxy added.
export function clientIp(headers: { get(name: string): string | null }) {
  const direct = headers.get('cf-connecting-ip')?.trim();
  if (direct) return direct;
  const chain = (headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return chain[chain.length - 1] ?? 'unknown';
}

// The part of an address the limits count. One IPv6 connection usually gets a whole /64 to pick addresses from, so
// IPv6 is counted per /64 (its first four groups); IPv4 per address.
export function ipKey(ip: string) {
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

export type Reply = {
  responder_name: string;
  answers: Record<string, { answer: 'yes' | 'maybe' | 'no'; people: number }>;
  arrive_on: string | null;
  leave_on: string | null;
  travel: string | null;
  note: string | null;
  needs_room: boolean | null; // askRoom households only, worked out from the answers; null otherwise
  room_share: boolean | null; // no longer asked; always null for new replies
};

// The three printed cards. The kind follows from the invited days; 'part' on the 15 Feb row says whole day or wedding
// only (from the Baraat). Kept in step with inviteKind in web/src/lib/rsvp.ts.
export const DAY1 = '2027-02-14';
export const WEDDING_DAY = '2027-02-15';
export type Kind = 'both' | 'day2' | 'wedding' | 'day1' | 'none';

export function kindOf(rows: { event_date: string; part?: string | null }[]): Kind {
  const d1 = rows.some((r) => r.event_date === DAY1);
  const d2 = rows.find((r) => r.event_date === WEDDING_DAY);
  if (d1 && d2) return 'both';
  if (d2) return d2.part === 'wedding' ? 'wedding' : 'day2';
  return d1 ? 'day1' : 'none';
}

// The nights a household can ask a room for: both days can stay the night of 14 and 15 Feb; a 15 Feb whole-day invite
// the night of 15 Feb, since the wedding runs to midnight. Wedding-only guests are local and drive back, so they are
// offered no room (decided 25 Nov); the site then shows neither the room question nor the date pickers.
export const roomNights = (kind: Kind) =>
  kind === 'both' ? [DAY1, WEDDING_DAY] : kind === 'day1' ? [DAY1] : kind === 'day2' ? [WEDDING_DAY] : [];

// Who gets the plain room question instead of the arriving / leaving dates: Pranjal's own guests (Papa's room plan does
// not cover them) and anyone invited to 15 Feb only. For wedding-only guests roomNights is empty, so nothing is asked.
export const asksRoom = (handledBy: string | null | undefined, kind: Kind) => handledBy === 'pranjal' || kind === 'day2' || kind === 'wedding';

const nextDay = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);

// Room nights follow the days a household says yes to; guests do not pick them (decided 9 Dec 2026). Anyone at both
// 14 and 15 Feb keeps a room for both nights, even if they check out before or after the wedding (the luggage is in the
// room, so the property charges it); a whole-day 15 Feb guest has the night of 15 Feb; wedding-only guests none.
// The nights become arrive_on (first night) and leave_on (the morning after the last night). 'Not sure' gets no night
// until it turns into a yes. The share-a-room question was dropped (9 Dec 2026): room_share is always null.
export function nightsFor(answers: Reply['answers'], allowed: string[]): string[] {
  return Object.keys(answers).filter((d) => answers[d].answer === 'yes' && allowed.includes(d)).sort();
}

function roomAnswer(answers: Reply['answers'], allowed: string[]) {
  const coming = Object.keys(answers).filter((d) => answers[d].answer !== 'no' && allowed.includes(d));
  const nights = nightsFor(answers, allowed);
  if (nights.length === 0) return { needs_room: coming.length ? false : null, room_share: null, arrive_on: null, leave_on: null };
  return { needs_room: true, room_share: null, arrive_on: nights[0], leave_on: nextDay(nights[nights.length - 1]) };
}

// Checks a submitted form against the days the household is invited to. Only those days are kept.
export function checkReply(
  body: Record<string, unknown>,
  days: string[],
  opts: { askRoom?: boolean; nights?: string[] } = {},
): { reply: Reply } | { error: string } {
  const name = text(body.name, 80);
  if (!name) return { error: 'Please tell us your name.' };
  if (days.length === 0) return { error: 'We could not find your invitation days. Please tell a family member.' };

  const sent = isObject(body.days) ? body.days : {};
  const answers: Reply['answers'] = {};
  // The card days must be answered. A day off the card (13 Feb at Shri Kanth) is checked when sent, but an older copy
  // of the site does not ask it, so it may be left out.
  const card = days.filter((d) => d === DAY1 || d === WEDDING_DAY);
  const required = card.length ? card : days;
  for (const day of days) {
    const a = sent[day];
    if (a === undefined && !required.includes(day)) continue;
    if (!isObject(a) || (a.answer !== 'yes' && a.answer !== 'maybe' && a.answer !== 'no')) return { error: 'Please answer for each day.' };
    const people = a.answer === 'no' ? 0 : Number(a.people);
    if (!Number.isInteger(people) || people < 0 || people > MAX_PEOPLE) return { error: 'Please check how many people are coming.' };
    if (a.answer !== 'no' && people === 0) return { error: 'Please tell us how many people are coming.' };
    answers[day] = { answer: a.answer, people };
  }

  const base = { responder_name: name, answers, travel: text(body.travel, 120) || null, note: text(body.note, 300) || null };
  // Households that get the room line (Pranjal's friends, 15 Feb whole-day guests): the nights come from their answers,
  // whatever an older copy of the site sends (picked nights, need: 'no', or arrive / leave dates).
  if (opts.askRoom) return { reply: { ...base, ...roomAnswer(answers, opts.nights ?? days) } };

  const arrive = isDay(body.arrive_on) ? body.arrive_on : null;
  const leave = isDay(body.leave_on) ? body.leave_on : null;
  if (!arrive !== !leave) return { error: 'Please pick both the arriving and the leaving day, or neither.' };
  if (arrive && leave && leave <= arrive) return { error: 'The leaving day has to be after the arriving day.' };

  return { reply: { ...base, arrive_on: arrive, leave_on: leave, needs_room: null, room_share: null } };
}

export type CodeLink = { guest_id: string; revoked_at: string | null };
export type LookupDeps = {
  peek(bucket: string): Promise<number>; // this hour's count, without adding to it
  hit(bucket: string): Promise<number>; // add one and return the new count
  find(code: string): Promise<CodeLink | null>; // null only when there is no such code; throws if the lookup fails
};

// Looks a code up behind the per-visitor miss limit. 'closed' looks the same to the caller as a closed form;
// 'too_many' is a 429. Only misses are counted here, under the visitor, so made-up codes add at most one row an hour per
// visitor, never one per guess. The per-code limit on real codes is counted by the caller once the code is found.
export async function guardedLookup(code: string, ipBucket: string, deps: LookupDeps): Promise<{ link: CodeLink } | 'closed' | 'too_many'> {
  const ipMissBucket = 'ipmiss:' + ipBucket;
  if ((await deps.peek(ipMissBucket)) >= PER_IP_MISS) return 'too_many';
  const link = isWeakCode(code) ? null : await deps.find(code);
  if (link && !link.revoked_at) return { link };
  return (await deps.hit(ipMissBucket)) >= PER_IP_MISS ? 'too_many' : 'closed';
}

// The line the invite page greets a household with, built from the household's name in the planner. The planner's
// names are notes for the family ("Mohan Sharma - Agra", "Preetu (Dr Nitish)", "Vinod / Rakesh"), so only the
// first part is used, as the WhatsApp note does. Pranjal's own guests are friends and get their first name; everyone
// else gets "Namaste … ji". A name that reads as a description ("Neha's brother and Pooja", "Bank Wali Chachi") gets
// no greeting, and the page simply leaves the line out.
const TITLES = /^(dr|mr|mrs|ms|shri|smt)\.?$/i;
export function greetingFor(householdName: string | null | undefined, handledBy: string | null | undefined): string | null {
  const first = (householdName ?? '').split(/-|\(|\//)[0].trim();
  if (!first || first.length > 40 || /['’]s\b|\b(wali|wale|wala)\b|\d|@/i.test(first)) return null;
  if (handledBy === 'pranjal') {
    const word = first.split(/\s+/).find((w) => !TITLES.test(w));
    return word ? `Dear ${word}` : null;
  }
  return /\bji$/i.test(first) ? `Namaste ${first}` : `Namaste ${first} ji`;
}

// How the household's invite page looks: its language and photo set (guests.invite_lang / invite_photos, set in the
// planner's Send dialog). Anything unexpected falls back to English with all photos.
export function pageFields(g: { invite_lang?: string | null; invite_photos?: string | null }) {
  return { lang: g.invite_lang === 'hi' ? 'hi' : 'en', photos: g.invite_photos === 'roka' ? 'roka' : 'all' } as const;
}
