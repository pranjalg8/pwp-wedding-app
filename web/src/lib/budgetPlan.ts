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
export function afterPartPayment(
  p: Pick<Scheduled, 'amount' | 'paridhi_amount' | 'adjustment'> & Partial<Pick<Scheduled, 'paridhi_plan'>>,
  paid: number,
  paridhiPaid?: number,
) {
  const round = (n: number) => Math.round(n * 100) / 100;
  const left = round(p.amount - paid);
  // An explicit ledger split, including zero, overrides the proportional estimate.
  const outstanding = paridhiPaid === undefined ? p.paridhi_amount * (left / p.amount) : p.paridhi_amount - paridhiPaid;
  const share = Math.max(0, Math.min(left, round(outstanding)));
  const patch = { amount: left, paridhi_amount: share, adjustment: round((p.adjustment ?? 0) - paid) };
  const parts = p.paridhi_plan ?? [];
  // Keep future instalments intact unless they exceed the remaining share.
  // Apply any excess to the earliest instalment first.
  let excess = round(parts.reduce((total, part) => total + Number(part.amount), 0) - share);
  if (excess <= 0) return patch;
  const paridhi_plan = [...parts].sort((a,b) => a.on.localeCompare(b.on)).flatMap(part => {
    const applied = Math.min(Number(part.amount), excess);
    excess = round(excess - applied);
    const amount = round(Number(part.amount) - applied);
    return amount > 0 ? [{...part, amount}] : [];
  });
  return { ...patch, paridhi_plan };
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

// The part of Paridhi's share with no date at all. Pranjal pays it to the vendor and collects it from her ad hoc, so his
// cash plan counts no date for it coming back.
export function undatedShare(r: Pick<Scheduled, 'paridhi_amount' | 'paridhi_due_date' | 'paridhi_plan'>): number {
  if (r.paridhi_due_date) return 0;
  const left = r.paridhi_amount - sum((r.paridhi_plan ?? []).map((i) => i.amount));
  return left > 0.005 ? Math.round(left * 100) / 100 : 0;
}

// What Paridhi will owe Pranjal, with no date, once he has paid everything pending.
export const toCollect = (rows: Scheduled[], side: Side) =>
  side === 'pranjal' ? sum(rows.filter((r) => r.status === 'pending').map(undatedShare)) : 0;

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
    const direct = sum(parts.filter((x) => x.on <= r.due_date).map((x) => x.amount)) - undatedShare(r);
    out.push({ ...r, sourceId: r.id, amount: r.amount - direct });
    parts
      .filter((x) => x.on > r.due_date)
      .forEach((x, i) => out.push({ ...r, id: `${r.id}:r${i}`, sourceId: r.id, payee: `Paridhi repays: ${r.payee}`, amount: -x.amount, due_date: x.on, inflow: true, note: null }));
  }
  return out.filter((r) => Math.abs(r.amount) > 0.005);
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
// `collect` (see toCollect) is paid out in the months but is not Pranjal's cost, so it is left out of pendingTotal.
// `cashPaid` is the ledger as money left the funds, when that differs from the side's own share in `paid`.
// Paridhi's repayments are not added to the funds: Pranjal keeps no separate fund for them (15 Dec 2026). They only
// lower what she owes (see paridhiShareSummary).
export function buildPlan(opts: { pending: Scheduled[]; paid: PaidRow[]; settings: BudgetSettings | null; today: string; throughMonth: string; collect?: number; cashPaid?: PaidRow[] }): Plan {
  const { paid, settings, today, throughMonth } = opts;
  const pending = opts.pending.filter((p) => p.status === 'pending').sort((a, b) => a.due_date.localeCompare(b.due_date) || a.payee.localeCompare(b.payee));
  const curKey = monthKey(today);
  const overdue = pending.filter((p) => p.due_date < today);
  const upcoming = pending.filter((p) => p.due_date >= today);
  const overdueTotal = sum(overdue.map((p) => p.amount));

  const lastDue = upcoming.length ? monthKey(upcoming[upcoming.length - 1].due_date) : curKey;
  const endKey = [throughMonth, lastDue, curKey].sort().pop() as string;

  const fundsSet = settings?.funds_available ?? null;
  const asOf = settings?.funds_as_of ?? today;
  const fundsNow = fundsSet === null ? null : fundsSet - sum((opts.cashPaid ?? paid).filter((p) => p.paid_on > asOf).map((p) => p.amount));

  const months: MonthRow[] = [];
  let cumulative = overdueTotal;
  for (let key = curKey; key <= endKey; key = addMonths(key, 1)) {
    const items = upcoming.filter((p) => monthKey(p.due_date) === key);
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

  const pendingTotal = overdueTotal + sum(upcoming.map((p) => p.amount)) - (opts.collect ?? 0);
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

// Money by area. Paid comes from the ledger, still-to-pay from the schedule. The part of a chosen quote that is
// neither paid nor scheduled is shown separately as a nudge to schedule it, and open quotes are only a range, never added up.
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
      notScheduled: side === 'both' ? Math.max(0, money.planned - paid - pending) : 0,
      openLow: money.openLow,
      openHigh: money.openHigh,
      openCount: side === 'both' ? money.openCount : 0,
      left: allocation === null ? null : allocation - paid - pending,
    };
  });
}

export const hasMoney = (a: AreaRow) => a.allocation !== null || a.paid > 0 || a.pending > 0 || a.notScheduled > 0 || a.openCount > 0;

// One amount Paridhi paid Pranjal back (table paridhi_settlements).
export type Settlement = { id: string; paid_on: string; amount: number; method: string | null; note: string | null };

// Paridhi's share as Pranjal sees it when he pays every vendor and collects her share from her.
export type ParidhiShareSummary = {
  paidShare: number; // her share of payments already made
  pendingShare: number; // her share of payments still to make
  totalShare: number;
  settled: number; // what she has paid him back so far
  settledCount: number;
  owedForPaid: number; // her share of payments made, less what she has paid back
  gapNow: number | null; // his "left after paying everything", counting her repayments so far
  gapIfPendingSettled: number | null; // ...once she pays him her share of everything still to pay
  gapIfAllSettled: number | null; // ...and also clears what she owes for payments already made
};

export function paridhiShareSummary(opts: { schedule: Scheduled[]; paid: PaidRow[]; settlements: Pick<Settlement, 'amount'>[]; leftAfterAll: number | null }): ParidhiShareSummary {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const share = (p: { amount: number; paridhi_amount: number }) => shareOf(p.amount, p.paridhi_amount, 'paridhi');
  const paidShare = r2(sum(opts.paid.map(share)));
  const pendingShare = r2(sum(opts.schedule.filter((s) => s.status === 'pending').map(share)));
  const settled = r2(sum(opts.settlements.map((s) => s.amount)));
  const owedForPaid = r2(Math.max(0, paidShare - settled));
  const g = opts.leftAfterAll;
  return {
    paidShare,
    pendingShare,
    totalShare: r2(paidShare + pendingShare),
    settled,
    settledCount: opts.settlements.length,
    owedForPaid,
    gapNow: g,
    gapIfPendingSettled: g === null ? null : r2(g + pendingShare),
    gapIfAllSettled: g === null ? null : r2(g + pendingShare + owedForPaid),
  };
}
