import { allocOf, SITE_NAME, type PapaSiteKey } from './papaAlloc';
import { householdsNeedingRooms, occupantsByRoom, roomIssues, isProblem, type StayRoom, type RoomStay } from './rooms';
import { guestNightsOf, type StaySite, type StayNight } from './stay';
import type { Invite } from './rsvp';
import type { Guest } from '../components/GuestEditor';
import { guestTravel } from './lookup';
import type { Journey, Pickup } from './transport';

export function readiness(
  guests: Guest[],
  invites: Invite[],
  sites: StaySite[],
  nights: StayNight[],
  rooms: StayRoom[],
  stays: RoomStay[],
  pickups: Pickup[],
  journeys: Journey[] = [],
) {
  const dates = guestNightsOf(nights, invites);
  const needs = householdsNeedingRooms(guests, invites, dates);
  const occupants = occupantsByRoom(stays, needs, guests, dates);
  return guests.map((g) => {
    const rows = invites.filter((i) => i.guest_id === g.id).sort((a, b) => a.event_date.localeCompare(b.event_date));
    const need = needs.find((h) => h.g.id === g.id);
    const plan = allocOf(g);
    const pickup = pickups.find((p) => p.guest_id === g.id);
    const travelDetails = guestTravel(g, pickup, journeys);
    const arrival = travelDetails.all[0]?.journey_date;
    const keys = Object.keys(SITE_NAME) as PapaSiteKey[];
    const assigned = rooms.flatMap((room) => {
      const all = occupants.get(room.id) ?? [];
      const site = sites.find((s) => s.id === room.site_id);
      return all
        .filter((o) => o.guest.id === g.id)
        .flatMap((o) =>
          o.nights.map((date) => {
            const here = all.filter((x) => x.nights.includes(date)).map((x) => ({ ...x, nights: [date] }));
            return {
              date,
              room,
              site,
              people: o.people,
              issue: !site || roomIssues(room, site, here, [date]).some(isProblem),
              shared: here.length > 1,
            };
          }),
        );
    });
    const days = [
      ...new Set([...(need?.nights ?? []), ...assigned.map((a) => a.date), ...keys.flatMap((k) => Object.keys(plan?.[k] ?? {}))]),
    ]
      .sort()
      .map((date) => {
        const board = assigned.filter((a) => a.date === date);
        const expected = keys.filter((k) => plan?.[k][date]);
        const required = need?.nights.includes(date) ? need : null;
        const gap = !!required && (board.length < required.roomsNeeded || board.reduce((n, x) => n + x.people, 0) < required.people);
        const differs =
          !!plan &&
          (keys.some((k) => Math.ceil(plan[k][date] ?? 0) !== board.filter((a) => SITE_NAME[k].test(a.site?.name ?? '')).length) ||
            board.some((a) => !expected.some((k) => SITE_NAME[k].test(a.site?.name ?? ''))) ||
            expected.some((k) => plan[k][date] % 1 !== 0 && !board.some((a) => a.shared && SITE_NAME[k].test(a.site?.name ?? ''))));
        return {
          date,
          required,
          board,
          gap,
          differs,
          reference: expected.map((k) => k.replace('_', ' ') + ' × ' + plan?.[k][date]).join(', '),
        };
      });
    const roomGap = (!!need && !need.nights.length) || days.some((d) => d.gap || d.board.some((a) => a.issue));
    const mismatch = !!plan && (plan.people !== (need?.people ?? g.persons) || days.some((d) => d.differs));
    const active = rows.some((r) => r.declined < g.persons);
    return {
      g,
      rows,
      days,
      plan,
      arrival,
      pickup,
      trips: travelDetails.all,
      roomGap,
      mismatch,
      noDates: rows.length === 0,
      unanswered: rows.some((r) => r.coming + r.declined + r.maybe < g.persons),
      uncertain: rows.some((r) => r.maybe > 0),
      travel: active && travelDetails.missingDate,
      food: active && !g.food,
      driver: travelDetails.missingDriver,
    };
  });
}

export function liquidity(
  opening: number | null,
  today: string,
  items: { due_date: string; amount: number; status: string }[],
  receipts: { date: string; amount: number }[],
) {
  const events = new Map<string, { due: number; credit: number }>();
  function at(date: string) {
    const key = date < today ? today : date;
    if (!events.has(key)) events.set(key, { due: 0, credit: 0 });
    return events.get(key)!;
  }
  for (const i of items) if (i.status === 'pending' && i.amount > 0) at(i.due_date).due += i.amount;
  for (const r of receipts) if (r.date >= today && r.amount > 0) at(r.date).credit += r.amount;
  let balance = opening,
    needed = 0;
  return [...events]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { due, credit }]) => {
      if (balance !== null) balance += credit - due;
      const extra = balance === null ? null : Math.max(0, -balance - needed);
      needed += extra ?? 0;
      return { date, due, credit, balance, extra, needed };
    });
}
