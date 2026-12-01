import { summarizeMoney } from './topicMeta';

export type ShareInstalment = { on: string; amount: number };

export type Scheduled = {
  id: string;
  payee: string;
  amount: number;
  due_date: string; // YYYY-MM-DD
  topic_id: string | null;
  note: string | null;
  is_estimate: boolean;
  status: 'pending' | 'paid' | 'cancelled';
  paid_payment_id: string | null;
  paridhi_amount: number; // Paridhi's share of amount; Pranjal pays the rest
  paridhi_due_date: string | null; // when Paridhi pays her share, if not on the vendor's due date
  paridhi_plan: ShareInstalment[]; // dated instalments of her share; the rest falls on the due date
  vendor_id?: string | null; // who it is paid to
  quantity?: number | null; // how the amount is worked out: quantity x rate (per unit)
  unit?: string | null;
  rate?: number | null;
  in_budget?: boolean; // false: tracked, but paid by someone else; left out of the budget and the cash plan
  adjustment?: number | null; // added after quantity x rate; negative for an advance already paid
  basis?: 'room_nights' | 'meal_people' | null; // where the quantity comes from (see lineBasis.ts)
  basis_site_id?: string | null;
  basis_night?: string | null;
  basis_multiplier?: number | null;
  basis_extra?: number | null;
  sourceId?: string; // the stored payment a derived line comes from
  inflow?: boolean; // money coming back to Pranjal (Paridhi repaying a payment he covered); amount is negative
  repayment?: boolean; // Paridhi paying back a payment already made (from the ledger), not a line on the schedule
};

export type BudgetSettings = {
  total_budget: number | null;
  funds_available: number | null;
  funds_as_of: string | null; // the date the funds figure was true
  monthly_addition: number;
  paridhi_funds_available: number | null;
  paridhi_monthly_addition: number;
  post_wedding_budget?: number | null; // budget for the honeymoon and the new home, kept apart from the wedding's
  gold_budget?: number | null; // budget for the jewellery, kept apart from the wedding's
};

export type AreaBudget = { id: string; topic_id: string; allocation: number };
export type PaidRow = {
  id: string; paid_on: string; amount: number; topic_id: string | null; paridhi_amount: number; payee?: string | null; vendor_id?: string | null;
  // When Paridhi pays Pranjal back her share of a payment he made. Any part of her share not listed is taken as settled.
  paridhi_plan?: ShareInstalment[];
  // What the budget review reads to check a payment against its receipt.
  item_id?: string | null; method?: string | null; reference?: string | null; purpose?: string | null;
  verification?: 'receipt_checked' | 'chat_only' | null; verification_note?: string | null;
};
export type ItemMoney = { id?: string; title?: string; topic_id: string; status: string; amount: number | null; amount_kind: string | null; slug: string | null };
export type TopicRef = { id: string; key: string; label: string; budget_group?: 'wedding' | 'post_wedding' | 'gold' | 'buffer' };

export type Side = 'both' | 'pranjal' | 'paridhi';

// The three headers of the budget: gold (the jewellery), the wedding itself, and what comes after it (the honeymoon and the new home). The funds are one pool, so
// the funds figures always count everything; the scope only decides which payments are listed and totalled.
export type Scope = 'gold' | 'wedding' | 'post_wedding' | 'all';

export const SCOPE_LABEL: Record<Scope, string> = { gold: 'Gold', wedding: 'Wedding', post_wedding: 'Post-wedding', all: 'Everything' };

export const inScope = (topicId: string | null, topics: TopicRef[], scope: Scope) =>
  scope === 'all' || ((topics.find((t) => t.id === topicId)?.budget_group ?? 'wedding') === scope);

export const filterScope = <T extends { topic_id: string | null }>(rows: T[], topics: TopicRef[], scope: Scope): T[] =>
  scope === 'all' ? rows : rows.filter((r) => inScope(r.topic_id, topics, scope));

// A plan for one scope that keeps the funds picture of the full plan: balances, funds left and shortfalls are what is
// left after paying everything, wherever it falls, because the money is shared.
export function withFullFunds(scoped: Plan, full: Plan): Plan {
  const byKey = new Map(full.months.map((m) => [m.key, m]));
  return {
    ...scoped,
    months: scoped.months.map((m) => ({ ...m, balance: byKey.get(m.key)?.balance ?? m.balance, cumulativeDue: byKey.get(m.key)?.cumulativeDue ?? m.cumulativeDue })),
    fundsNow: full.fundsNow,
    leftAfterAll: full.leftAfterAll,
    firstShort: full.firstShort,
  };
}

export type Vendor = { id: string; name: string; kind: string; planning_item_id: string | null; notes: string | null };

// quantity x rate plus any adjustment, rounded to the rupee; null unless quantity and rate are both set.
export function lineAmount(quantity: number | null | undefined, rate: number | null | undefined, adjustment: number | null = 0) {
  if (quantity == null || rate == null || !Number.isFinite(quantity) || !Number.isFinite(rate)) return null;
  return Math.max(0, Math.round(quantity * rate + (adjustment ?? 0)));
}

// Lines that count in the budget and the cash plan, and the ones tracked outside it (paid by someone else).
export function splitByBudget<T extends { in_budget?: boolean }>(rows: T[]) {
  return { inBudget: rows.filter((r) => r.in_budget !== false), outside: rows.filter((r) => r.in_budget === false) };
}

// What a part payment leaves on a line. The money paid goes into the adjustment, so quantity x rate still describes
// the whole job and still adds up to what is left.
// Paridhi's instalments go with her share: the payment takes the earliest ones, the line keeps the rest (never more
// than her share of what is left, which the database checks).
export function afterPartPayment(
  p: Pick<Scheduled, 'amount' | 'paridhi_amount' | 'adjustment'> & { paridhi_plan?: ShareInstalment[] },
  paid: number,
): { amount: number; paridhi_amount: number; adjustment: number; paridhi_plan?: ShareInstalment[] } {
  const left = Math.round((p.amount - paid) * 100) / 100;
  const paridhi_amount = Math.round(p.paridhi_amount * (left / p.amount) * 100) / 100;
  const out = { amount: left, paridhi_amount, adjustment: (p.adjustment ?? 0) - paid };
  if (!p.paridhi_plan) return out;
  const [, rest] = takePlan(p.paridhi_plan, p.paridhi_amount - paridhi_amount);
  return { ...out, paridhi_plan: takePlan(rest, paridhi_amount)[0] };
}

// What each vendor has been paid and is still owed. Paid comes from the ledger, plus any line closed without a ledger
// entry (paid by someone else). Cancelled lines are left out.
export function vendorTotals(vendors: Vendor[], rows: Pick<Scheduled, 'vendor_id' | 'amount' | 'status' | 'paid_payment_id'>[], ledger: Pick<PaidRow, 'vendor_id' | 'amount'>[] = []) {
  return vendors
    .map((v) => {
      const mine = rows.filter((r) => r.vendor_id === v.id && r.status !== 'cancelled');
      return {
        vendor: v,
        lines: mine.length,
        paid: sum(ledger.filter((p) => p.vendor_id === v.id).map((p) => p.amount)) + sum(mine.filter((r) => r.status === 'paid' && !r.paid_payment_id).map((r) => r.amount)),
        pending: sum(mine.filter((r) => r.status === 'pending').map((r) => r.amount)),
      };
    })
    .sort((a, b) => b.paid + b.pending - (a.paid + a.pending) || a.vendor.name.localeCompare(b.vendor.name));
}

export const SIDE_LABEL: Record<Side, string> = { both: 'Together', pranjal: 'Pranjal', paridhi: 'Paridhi' };

// The amount of a payment that falls on one side. `amount` is the whole payment to the vendor.
export const shareOf = (amount: number, paridhi: number, side: Side) =>
  side === 'both' ? amount : side === 'paridhi' ? Math.min(paridhi, amount) : amount - Math.min(paridhi, amount);

// The same schedule, ledger and funds seen from one side. Payments that cost that side nothing are left out.
// Together adds the two sides' funds; a side whose funds are not set shows no funds at all.
export function forSide<T extends { amount: number; paridhi_amount: number }>(rows: T[], side: Side): T[] {
  if (side === 'both') return rows;
  return rows.map((r) => ({ ...r, amount: shareOf(r.amount, r.paridhi_amount, side) })).filter((r) => r.amount > 0.005);
}

// Paridhi's share as dated parts: her instalments, then whatever is left on her own date (or the due date).
export function paridhiParts(r: Scheduled): ShareInstalment[] {
  const plan = [...(r.paridhi_plan ?? [])].filter((i) => i.amount > 0.005).sort((a, b) => a.on.localeCompare(b.on));
  const left = Math.round((r.paridhi_amount - sum(plan.map((i) => i.amount))) * 100) / 100;
  return left > 0.005 ? [...plan, { on: r.paridhi_due_date ?? r.due_date, amount: left }] : plan;
}

// The schedule as one side sees it. Paridhi's share counts on her own dates. Any part of it that falls after the
// vendor's due date is covered by Pranjal on the due date and shown coming back as a negative line on her date, so
// his month-by-month balance follows his real cash.
export function scheduleForSide(rows: Scheduled[], side: Side): Scheduled[] {
  if (side === 'both') return rows;
  const out: Scheduled[] = [];
  for (const r of rows) {
    const parts = paridhiParts(r);
    if (side === 'paridhi') {
      parts.forEach((x, i) => out.push({ ...r, id: `${r.id}:p${i}`, sourceId: r.id, amount: x.amount, due_date: x.on }));
      continue;
    }
    const direct = sum(parts.filter((x) => x.on <= r.due_date).map((x) => x.amount));
    out.push({ ...r, sourceId: r.id, amount: r.amount - direct });
    parts
      .filter((x) => x.on > r.due_date)
      .forEach((x, i) => out.push({ ...r, id: `${r.id}:r${i}`, sourceId: r.id, payee: `Paridhi repays: ${r.payee}`, amount: -x.amount, due_date: x.on, inflow: true, note: null }));
  }
  return out.filter((r) => Math.abs(r.amount) > 0.005);
}

const paise = (x: number) => Math.round(x * 100) / 100;

// Splits a plan in date order: the earliest instalments up to `upTo` (the one that crosses it is cut in two), and the rest.
// Used when part of a scheduled payment is paid: the payment takes the first instalments, the line keeps the rest.
export function takePlan(plan: ShareInstalment[], upTo: number): [ShareInstalment[], ShareInstalment[]] {
  const taken: ShareInstalment[] = [];
  const rest: ShareInstalment[] = [];
  let left = paise(Math.max(0, upTo));
  for (const i of [...plan].filter((x) => x.amount > 0.005).sort((a, b) => a.on.localeCompare(b.on))) {
    const take = paise(Math.min(left, i.amount));
    if (take > 0.005) taken.push({ on: i.on, amount: take });
    if (i.amount - take > 0.005) rest.push({ on: i.on, amount: paise(i.amount - take) });
    left = paise(left - take);
  }
  return [taken, rest];
}

// Paridhi paying back her share of payments Pranjal has already made, from the ledger's plans. For Pranjal it is money
// coming in (negative, inflow); for Paridhi it is money she still has to pay. Together it is a transfer between them, so
// nothing. Instalments on or before `since` (the date the funds figure was true) are taken as already in the funds.
export function repaymentsForSide(paid: PaidRow[], side: Side, since: string | null): Scheduled[] {
  if (side === 'both') return [];
  const out: Scheduled[] = [];
  for (const p of paid) {
    (p.paridhi_plan ?? [])
      .filter((i) => i.amount > 0.005 && (!since || i.on > since))
      .forEach((i, k) =>
        out.push({
          id: `${p.id}:b${k}`,
          sourceId: p.id,
          payee: side === 'pranjal' ? `Paridhi repays: ${p.payee ?? 'payment'}` : `Repay Pranjal: ${p.payee ?? 'payment'}`,
          amount: side === 'pranjal' ? -i.amount : i.amount,
          due_date: i.on,
          topic_id: p.topic_id,
          note: null,
          is_estimate: false,
          status: 'pending',
          paid_payment_id: p.id,
          paridhi_amount: side === 'paridhi' ? i.amount : 0,
          paridhi_due_date: null,
          paridhi_plan: [],
          inflow: side === 'pranjal',
          repayment: true,
        }),
      );
  }
  return out;
}

export function settingsForSide(s: BudgetSettings | null, side: Side): BudgetSettings | null {
  if (!s) return s;
  if (side === 'pranjal') return s;
  if (side === 'paridhi')
    return { ...s, total_budget: null, funds_available: s.paridhi_funds_available, monthly_addition: s.paridhi_monthly_addition };
  const funds = s.funds_available === null && s.paridhi_funds_available === null ? null : (s.funds_available ?? 0) + (s.paridhi_funds_available ?? 0);
  return { ...s, funds_available: funds, monthly_addition: s.monthly_addition + s.paridhi_monthly_addition };
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const monthKey = (iso: string) => iso.slice(0, 7);
export const monthLabel = (key: string) => new Date(key + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const shortDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + (Number(key.slice(5, 7)) - 1);
const monthsBetween = (from: string, to: string) => monthIndex(to) - monthIndex(from);
function addMonths(key: string, n: number) {
  const i = monthIndex(key) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((new Date(toIso + 'T00:00:00').getTime() - new Date(fromIso + 'T00:00:00').getTime()) / 86_400_000);

export type MonthRow = {
  key: string;
  label: string;
  isCurrent: boolean;
  items: Scheduled[];
  due: number; // pending payments due this month
  paid: number; // payments made this month (from the ledger)
  paidCount: number;
  cumulativeDue: number; // everything still to pay up to and including this month, overdue included
  balance: number | null; // funds on hand after paying everything up to this month; null when funds are not set
};

export type Plan = {
  overdue: Scheduled[];
  overdueTotal: number;
  months: MonthRow[];
  pendingTotal: number;
  pendingCount: number;
  estimateTotal: number;
  paidTotal: number;
  fundsNow: number | null; // the funds figure less anything paid since it was set
  leftAfterAll: number | null;
  firstShort: MonthRow | null;
  next: Scheduled | null;
};

// The month-by-month picture. Funds are a figure as of a date; payments made after that date are taken off it,
// and the optional monthly addition is added at the start of each month after the as-of month.
// `incoming` is money expected back (Paridhi repaying payments already made, see repaymentsForSide): it counts in each
// month's balance but not in what is still to pay. Any that is late is expected this month.
export function buildPlan(opts: { pending: Scheduled[]; paid: PaidRow[]; settings: BudgetSettings | null; today: string; throughMonth: string; incoming?: Scheduled[] }): Plan {
  const { paid, settings, today, throughMonth } = opts;
  const byDate = (a: Scheduled, b: Scheduled) => a.due_date.localeCompare(b.due_date) || a.payee.localeCompare(b.payee);
  const pending = opts.pending.filter((p) => p.status === 'pending').sort(byDate);
  const curKey = monthKey(today);
  const overdue = pending.filter((p) => p.due_date < today);
  const owed = pending.filter((p) => p.due_date >= today);
  const incoming = (opts.incoming ?? []).filter((p) => p.status === 'pending');
  const upcoming = [...owed, ...incoming].sort(byDate);
  const overdueTotal = sum(overdue.map((p) => p.amount));
  const inMonth = (p: Scheduled) => (monthKey(p.due_date) < curKey ? curKey : monthKey(p.due_date));

  const lastDue = upcoming.length ? inMonth(upcoming[upcoming.length - 1]) : curKey;
  const endKey = [throughMonth, lastDue, curKey].sort().pop() as string;

  const fundsSet = settings?.funds_available ?? null;
  const asOf = settings?.funds_as_of ?? today;
  const fundsNow = fundsSet === null ? null : fundsSet - sum(paid.filter((p) => p.paid_on > asOf).map((p) => p.amount));

  const months: MonthRow[] = [];
  let cumulative = overdueTotal;
  for (let key = curKey; key <= endKey; key = addMonths(key, 1)) {
    const items = upcoming.filter((p) => inMonth(p) === key);
    const due = sum(items.map((p) => p.amount));
    cumulative += due;
    const madeThisMonth = paid.filter((p) => monthKey(p.paid_on) === key);
    const additions = fundsNow === null ? 0 : (settings?.monthly_addition ?? 0) * Math.max(0, monthsBetween(monthKey(asOf), key));
    months.push({
      key,
      label: monthLabel(key),
      isCurrent: key === curKey,
      items,
      due,
      paid: sum(madeThisMonth.map((p) => p.amount)),
      paidCount: madeThisMonth.length,
      cumulativeDue: cumulative,
      balance: fundsNow === null ? null : fundsNow + additions - cumulative,
    });
  }

  const pendingTotal = overdueTotal + sum(owed.map((p) => p.amount));
  return {
    overdue,
    overdueTotal,
    months,
    pendingTotal,
    pendingCount: pending.filter((p) => !p.inflow).length,
    estimateTotal: sum(pending.filter((p) => p.is_estimate && !p.inflow).map((p) => p.amount)),
    paidTotal: sum(paid.map((p) => p.amount)),
    fundsNow,
    // The balance after the last month, so it agrees with the month-by-month rows (monthly additions included).
    leftAfterAll: fundsNow === null ? null : (months.length > 0 ? months[months.length - 1].balance : fundsNow - pendingTotal),
    firstShort: months.find((m) => m.balance !== null && m.balance < 0) ?? null,
    next: pending.find((p) => !p.inflow) ?? null,
  };
}

export type TopUp = { by: string; amount: number };

// When more money has to be in place: each month where the balance dips further below zero, the extra needed and the
// first date that month a payment falls due.
export function topUps(plan: Plan): TopUp[] {
  const out: TopUp[] = [];
  let covered = 0;
  for (const m of plan.months) {
    if (m.balance === null || m.balance >= 0) continue;
    const short = -m.balance;
    if (short <= covered + 0.005) continue;
    const by = m.items.length ? m.items[0].due_date : `${m.key}-01`;
    out.push({ by, amount: short - covered });
    covered = short;
  }
  return out;
}

export type AreaRow = {
  topic: TopicRef;
  allocation: number | null;
  paid: number;
  pending: number;
  estimate: boolean; // some of what is still to pay is an estimate
  notScheduled: number; // chosen quotes that have no scheduled payment yet
  openLow: number;
  openHigh: number;
  openCount: number;
  left: number | null; // allocation less paid and still to pay
};

// Money by area. Paid comes from the ledger, still-to-pay from the schedule. Chosen quotes with nothing scheduled
// against them are shown separately as a nudge to schedule them, and open quotes are only a range, never added up.
// Shared planner facts (the honeymoon cap and the like) are not money to spend, so they are left out.
export function buildAreas(opts: { topics: TopicRef[]; items: ItemMoney[]; paid: PaidRow[]; pending: Scheduled[]; areas: AreaBudget[]; side?: Side }): AreaRow[] {
  const side = opts.side ?? 'both';
  return opts.topics.map((topic) => {
    const mine = opts.items.filter((i) => i.topic_id === topic.id && !i.slug);
    const money = summarizeMoney(mine.filter((i) => i.amount_kind !== 'paid'));
    const paid = sum(opts.paid.filter((p) => p.topic_id === topic.id).map((p) => shareOf(p.amount, p.paridhi_amount, side)));
    const pendingRows = opts.pending.filter((p) => p.status === 'pending' && p.topic_id === topic.id && shareOf(p.amount, p.paridhi_amount, side) > 0.005);
    const pending = sum(pendingRows.map((p) => shareOf(p.amount, p.paridhi_amount, side)));
    // Area budgets and the planner's quotes are for the wedding as a whole, so they only show in the Together view.
    const allocation = side === 'both' ? (opts.areas.find((a) => a.topic_id === topic.id)?.allocation ?? null) : null;
    return {
      topic,
      allocation,
      paid,
      pending,
      estimate: pendingRows.some((p) => p.is_estimate),
      notScheduled: side === 'both' ? Math.max(0, money.planned - pending) : 0,
      openLow: money.openLow,
      openHigh: money.openHigh,
      openCount: side === 'both' ? money.openCount : 0,
      left: allocation === null ? null : allocation - paid - pending,
    };
  });
}

export const hasMoney = (a: AreaRow) => a.allocation !== null || a.paid > 0 || a.pending > 0 || a.notScheduled > 0 || a.openCount > 0;
