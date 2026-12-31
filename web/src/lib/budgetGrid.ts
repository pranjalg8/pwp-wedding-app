import { hotelGroups } from './hotelGroups';
// The rows behind the Budget page's spreadsheet grids. Every figure comes from the same calculations as the rest of the
// page (buildPlan, buildTree, buildAreas), so the grids show the same totals; the grids only lay them out as rows,
// add the subtotal rows (AG Grid Community has no row grouping), and turn a cell edit into a database change.
import { formatInr, formatInrCompact } from './topicMeta';
import { lineAmount, monthLabel, shareOf, sum, type AreaRow, type PaidRow, type Plan, type Scheduled, type Side, type TopicRef } from './budgetPlan';
import { GROUP_LABEL, type Tree, type TreeGroupKey, type TreeNode } from './budgetTree';

// ---------------------------------------------------------------------------------------------------------------
// Payments still to make, month by month

export type PayRow = {
  rowId: string;
  kind: 'line' | 'subtotal';
  group: string; // 'overdue' or the month key
  payee: string;
  amount: number; // what this side pays (the whole payment in Together)
  // Lines only
  lineId?: string; // the stored payment_schedule row
  due_date?: string;
  late?: number; // days overdue
  topic_id?: string | null;
  quantity?: number | null;
  unit?: string | null;
  rate?: number | null;
  adjustment?: number | null;
  basis?: Scheduled['basis'];
  worked?: number | null; // quantity x rate +/- adjustment, when both are set
  whole?: number; // the full payment, when only one side's share is in `amount`
  paridhi?: number; // Together only: her share of the payment
  mine?: number; // Together only: Pranjal's share
  estimate?: boolean;
  note?: string | null;
  inflow?: boolean;
  editable: boolean;
  // Subtotals only
  balance?: number | null; // funds left after everything due up to then
  paidInMonth?: number;
  empty?: boolean; // a month with nothing due
};

const daysLate = (due: string, today: string) => Math.round((new Date(today + 'T00:00:00').getTime() - new Date(due + 'T00:00:00').getTime()) / 86_400_000);

function lineRow(p: Scheduled, side: Side, schedule: Scheduled[], group: string, today: string): PayRow {
  const stored = schedule.find((x) => x.id === (p.sourceId ?? p.id));
  const both = side === 'both';
  const paridhi = both ? Math.min(p.paridhi_amount, p.amount) : undefined;
  return {
    rowId: p.id,
    kind: 'line',
    group,
    lineId: p.sourceId ?? p.id,
    payee: p.payee,
    amount: p.amount,
    due_date: p.due_date,
    late: p.due_date < today ? daysLate(p.due_date, today) : undefined,
    topic_id: p.topic_id,
    quantity: p.quantity ?? null,
    unit: p.unit ?? null,
    rate: p.rate ?? null,
    adjustment: p.adjustment ?? null,
    basis: p.basis ?? null,
    worked: lineAmount(p.quantity, p.rate, p.adjustment ?? 0),
    whole: both ? undefined : stored?.amount,
    paridhi,
    mine: paridhi === undefined ? undefined : p.amount - paridhi,
    estimate: p.is_estimate,
    note: p.note,
    inflow: p.inflow,
    // Only Together shows the stored rows one to one; the other views split and move lines, so they are read-only.
    editable: both && !p.inflow && !!stored,
  };
}

function subtotal(group: string, payee: string, lines: PayRow[], amount: number, extra: Partial<PayRow> = {}): PayRow {
  const both = lines.every((l) => l.paridhi !== undefined);
  return {
    rowId: `sub:${group}`,
    kind: 'subtotal',
    group,
    payee,
    amount,
    paridhi: both && lines.length ? sum(lines.map((l) => l.paridhi ?? 0)) : undefined,
    mine: both && lines.length ? sum(lines.map((l) => l.mine ?? 0)) : undefined,
    editable: false,
    ...extra,
  };
}

// Overdue first, then each month: its payments followed by a subtotal row with what falls due and the funds left.
export function paymentRows(opts: { plan: Plan; side: Side; schedule: Scheduled[]; today: string }): PayRow[] {
  const { plan, side, schedule, today } = opts;
  const out: PayRow[] = [];
  if (plan.overdue.length) {
    const lines = plan.overdue.map((p) => lineRow(p, side, schedule, 'overdue', today));
    out.push(...lines, subtotal('overdue', 'Overdue', lines, plan.overdueTotal));
  }
  for (const m of plan.months) {
    const lines = m.items.map((p) => lineRow(p, side, schedule, m.key, today));
    out.push(...lines, subtotal(m.key, m.label, lines, m.due, { balance: m.balance, paidInMonth: m.paid, empty: lines.length === 0 }));
  }
  return out;
}

// The pinned rows under the payments: the sum of every line, what Pranjal collects back from Paridhi with no date
// (so his "still to pay" matches the summary), and the funds left after paying everything.
export function paymentTotals(opts: { rows: PayRow[]; plan: Plan; collect: number }): PayRow[] {
  const lines = opts.rows.filter((r) => r.kind === 'line');
  const all = sum(lines.map((l) => l.amount));
  const out: PayRow[] = [subtotal('all', 'All still to pay', lines, all)];
  if (opts.collect > 0.005) {
    out.push({ rowId: 'sub:collect', kind: 'subtotal', group: 'collect', payee: 'Less Paridhi’s share you collect later', amount: -opts.collect, editable: false });
    out.push({ rowId: 'sub:net', kind: 'subtotal', group: 'net', payee: 'Still to pay, yours', amount: opts.plan.pendingTotal, editable: false });
  }
  out.push({ rowId: 'sub:left', kind: 'subtotal', group: 'left', payee: 'Left after paying everything', amount: NaN, balance: opts.plan.leftAfterAll, editable: false });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Payments already made, month by month (newest first)

export type PaidGridRow = {
  rowId: string;
  kind: 'line' | 'subtotal';
  group: string; // the month key, or a total
  payee: string;
  amount: number; // what this side paid (the whole payment in Together)
  // Lines only
  paymentId?: string; // the stored payments row
  paid_on?: string;
  topic_id?: string | null;
  whole?: number; // the full payment, when only one side's share is in `amount`
  paridhi?: number; // Together only: her share of the payment
  mine?: number; // Together only: Pranjal's share
  verification?: 'receipt_checked' | 'chat_only' | null;
  method?: string | null;
  reference?: string | null;
  purpose?: string | null;
  editable: boolean;
  count?: number; // subtotals: how many payments
};

// Each month's payments, newest first, followed by a subtotal row. On Pranjal's or Paridhi's view a payment shows that
// person's share, and payments with no share for them are left out, the same way the summary's "paid" is counted.
export function paidRows(opts: { paid: PaidRow[]; side: Side }): PaidGridRow[] {
  const { paid, side } = opts;
  const both = side === 'both';
  const lines: PaidGridRow[] = [];
  for (const p of paid) {
    const share = shareOf(p.amount, p.paridhi_amount, side);
    if (!both && share <= 0.005) continue;
    const paridhi = both ? Math.min(p.paridhi_amount, p.amount) : undefined;
    lines.push({
      rowId: p.id,
      kind: 'line',
      group: p.paid_on.slice(0, 7),
      paymentId: p.id,
      payee: p.payee ?? '',
      amount: share,
      paid_on: p.paid_on,
      topic_id: p.topic_id,
      whole: both ? undefined : p.amount,
      paridhi,
      mine: paridhi === undefined ? undefined : p.amount - paridhi,
      verification: p.verification ?? null,
      method: p.method ?? null,
      reference: p.reference ?? null,
      purpose: p.purpose ?? null,
      // Only Together shows the stored payments one to one; the other views show a share, so they are read-only.
      editable: both,
    });
  }
  lines.sort((a, b) => (b.paid_on ?? '').localeCompare(a.paid_on ?? '') || a.payee.localeCompare(b.payee));
  const out: PaidGridRow[] = [];
  const months = [...new Set(lines.map((l) => l.group))];
  for (const key of months) {
    const inMonth = lines.filter((l) => l.group === key);
    out.push(...inMonth, paidSubtotal(key, monthLabel(key), inMonth));
  }
  return out;
}

function paidSubtotal(group: string, payee: string, lines: PaidGridRow[]): PaidGridRow {
  const both = lines.length > 0 && lines.every((l) => l.paridhi !== undefined);
  return {
    rowId: `sub:${group}`,
    kind: 'subtotal',
    group,
    payee,
    amount: sum(lines.map((l) => l.amount)),
    paridhi: both ? sum(lines.map((l) => l.paridhi ?? 0)) : undefined,
    mine: both ? sum(lines.map((l) => l.mine ?? 0)) : undefined,
    count: lines.length,
    editable: false,
  };
}

// The pinned rows under the payments made: everything paid (the summary's "paid"), and how much of it is checked
// against a receipt.
export function paidTotals(rows: PaidGridRow[]): PaidGridRow[] {
  const lines = rows.filter((r) => r.kind === 'line');
  const checked = lines.filter((l) => l.verification === 'receipt_checked');
  const out = [paidSubtotal('all', 'All paid', lines)];
  if (checked.length < lines.length) out.push({ ...paidSubtotal('checked', 'Of which checked against a receipt', checked), paridhi: undefined, mine: undefined });
  return out;
}

export type PaidField = 'paid_on' | 'payee' | 'topic_id' | 'amount' | 'paridhi_amount' | 'verification' | 'method' | 'reference' | 'purpose';
export type PaidPatch = Partial<Pick<PaidRow, PaidField>>;

// The change to save for one edited cell of a payment made: the amount must stay above 0, and Paridhi's share between
// 0 and the amount.
export function paidPatch(row: PaidRow, field: PaidField, value: unknown): { patch: PaidPatch } | { error: string } {
  const text = () => String(value ?? '').trim();
  switch (field) {
    case 'payee':
      return text() ? { patch: { payee: text() } } : { error: 'Paid to can’t be empty.' };
    case 'paid_on':
      return /^\d{4}-\d{2}-\d{2}$/.test(text()) ? { patch: { paid_on: text() } } : { error: 'Give the date paid as a date, for example 2026-12-14.' };
    case 'topic_id':
      return { patch: { topic_id: value ? String(value) : null } };
    case 'verification':
      return value === 'receipt_checked' || value === 'chat_only' ? { patch: { verification: value } } : { error: 'Pick Receipt checked or Not verified.' };
    case 'method':
    case 'reference':
    case 'purpose':
      return { patch: { [field]: text() || null } };
    case 'amount': {
      const n = toNumber(value);
      if (n === null || Number.isNaN(n) || n <= 0) return { error: 'The amount must be a number above 0.' };
      if (row.paridhi_amount > n + 0.005) return { error: `Paridhi’s share (${formatInr(row.paridhi_amount)}) would be more than the payment (${formatInr(n)}). Lower her share first.` };
      return { patch: { amount: r2(n) } };
    }
    case 'paridhi_amount': {
      const n = toNumber(value) ?? 0;
      if (Number.isNaN(n) || n < 0) return { error: 'Paridhi’s share must be a number, 0 or more.' };
      if (n > row.amount + 0.005) return { error: `Paridhi’s share (${formatInr(n)}) would be more than the payment (${formatInr(row.amount)}).` };
      return { patch: { paridhi_amount: r2(n) } };
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Turning a cell edit into a change to one payment_schedule row

export type LineField = 'payee' | 'due_date' | 'topic_id' | 'quantity' | 'unit' | 'rate' | 'adjustment' | 'amount' | 'paridhi_amount' | 'is_estimate' | 'note';
export type LinePatch = Partial<Pick<Scheduled, LineField | 'paridhi_plan'>>;

const toNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) ? n : NaN;
};
const r2 = (v: number) => Math.round(v * 100) / 100;

// The change to save for one edited cell, with the formulas applied: changing quantity, rate or the plus/minus
// recomputes the amount, and Paridhi's share can never be more than the amount or less than her dated instalments.
export function linePatch(line: Scheduled, field: LineField, value: unknown): { patch: LinePatch } | { error: string } {
  const planned = sum((line.paridhi_plan ?? []).map((i) => i.amount));
  const checkShare = (amount: number, share: number): string | null =>
    share > amount + 0.005 ? `Paridhi’s share (${formatInr(share)}) would be more than the payment (${formatInr(amount)}). Lower her share first.` : null;

  switch (field) {
    case 'payee': {
      const t = String(value ?? '').trim();
      return t ? { patch: { payee: t } } : { error: 'Pay to can’t be empty.' };
    }
    case 'due_date': {
      const t = String(value ?? '').trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(t) ? { patch: { due_date: t } } : { error: 'Give the due date as a date, for example 2027-01-15.' };
    }
    case 'topic_id':
      return { patch: { topic_id: value ? String(value) : null } };
    case 'unit': {
      const t = String(value ?? '').trim();
      return { patch: { unit: t ? t.slice(0, 30) : null } };
    }
    case 'note': {
      const t = String(value ?? '').trim();
      return { patch: { note: t || null } };
    }
    case 'is_estimate':
      return { patch: { is_estimate: value === true || value === 'true' } };
    case 'quantity':
    case 'rate':
    case 'adjustment': {
      const n = toNumber(value);
      if (Number.isNaN(n)) return { error: 'That isn’t a number.' };
      if (field !== 'adjustment' && n !== null && n < 0) return { error: `${field === 'quantity' ? 'Quantity' : 'Rate'} can’t be negative.` };
      if (field === 'quantity' && line.basis) return { error: 'This quantity follows the plan (rooms or people), so it changes there.' };
      const next = { quantity: line.quantity ?? null, rate: line.rate ?? null, adjustment: line.adjustment ?? 0, [field]: field === 'adjustment' ? (n ?? 0) : n };
      const worked = lineAmount(next.quantity, next.rate, next.adjustment);
      const patch: LinePatch = { [field]: field === 'adjustment' ? (n ?? 0) : n };
      if (worked !== null) {
        const bad = checkShare(worked, line.paridhi_amount);
        if (bad) return { error: bad };
        patch.amount = worked;
      }
      return { patch };
    }
    case 'amount': {
      const n = toNumber(value);
      if (n === null || Number.isNaN(n) || n < 0) return { error: 'The amount must be a number, 0 or more.' };
      if (lineAmount(line.quantity, line.rate, line.adjustment ?? 0) !== null) return { error: 'This amount is quantity × rate. Change those, or clear the rate to type an amount.' };
      const bad = checkShare(n, line.paridhi_amount);
      return bad ? { error: bad } : { patch: { amount: r2(n) } };
    }
    case 'paridhi_amount': {
      const n = toNumber(value) ?? 0;
      if (Number.isNaN(n) || n < 0) return { error: 'Paridhi’s share must be a number, 0 or more.' };
      const bad = checkShare(line.amount, n);
      if (bad) return { error: bad };
      if (planned > n + 0.005) return { error: `Her dated instalments add up to ${formatInr(planned)}. Change them in Edit first.` };
      return { patch: n > 0 ? { paridhi_amount: r2(n) } : { paridhi_amount: 0, paridhi_plan: [] } };
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// By area: headers, their areas, and the payments in each

export type AreaGridRow = {
  rowId: string;
  kind: 'total' | 'header' | 'area' | 'line' | 'label';
  depth: 0 | 1 | 2 | 3 | 4;
  label: string;
  group?: TreeGroupKey;
  topicId?: string | null; // areas only; null for Unassigned
  budget: number | null;
  budgetEditable: 'area' | 'header' | null;
  paid: number;
  pending: number;
  used: number;
  left: number | null;
  estimate: boolean;
  note: string | null;
  canOpen: boolean;
  open: boolean;
  date?: string; // lines only
  lineKind?: 'paid' | 'pending';
};

const HEADER_BUDGET: Record<Exclude<TreeGroupKey, 'buffer'>, true> = { gold: true, wedding: true, post_wedding: true };
const ORDER: TreeGroupKey[] = ['gold', 'wedding', 'post_wedding', 'buffer'];

// The note for an area: chosen quotes not on the schedule yet, and open quotes as a range (never added up).
export function areaNote(a: Pick<AreaRow, 'notScheduled' | 'openCount' | 'openLow' | 'openHigh'> | undefined): string | null {
  if (!a) return null;
  const parts: string[] = [];
  if (a.notScheduled > 0) parts.push(`${formatInr(a.notScheduled)} of chosen quotes not scheduled yet`);
  if (a.openCount > 0) parts.push(`${a.openCount} open quote${a.openCount === 1 ? '' : 's'}: ${a.openLow === a.openHigh ? formatInrCompact(a.openLow) : `${formatInrCompact(a.openLow)} to ${formatInrCompact(a.openHigh)}`}`);
  return parts.length ? parts.join('; ') : null;
}

// Rows for the areas grid. Together shows each area's budget (from Set area budgets) and adds them up per header;
// Pranjal's view shows his budget per header, as the tree did; Paridhi's view has no budgets. The contingency
// buffer is kept outside the budget, so the total leaves it out and it is listed after the total.
export function areaGridRows(opts: { tree: Tree; topics: TopicRef[]; areas: AreaRow[]; side: Side; open: Set<string> }): AreaGridRow[] {
  const { tree, topics, areas, side, open } = opts;
  const byKey = new Map(topics.map((t) => [t.key, t]));
  const areaOf = (topicId: string | null | undefined) => areas.find((a) => a.topic.id === topicId);

  // Areas with a budget or quotes but no payments yet still get a row, so their budget can be seen and changed.
  const groups = new Map<TreeGroupKey, TreeNode>(tree.groups.map((g) => [g.key as TreeGroupKey, g]));
  if (tree.outside) groups.set('buffer', tree.outside);
  if (side === 'both') {
    for (const a of areas) {
      if (a.allocation === null && !areaNote(a)) continue;
      const g = (a.topic.budget_group ?? 'wedding') as TreeGroupKey;
      const node = groups.get(g) ?? { key: g, label: GROUP_LABEL[g], paid: 0, pending: 0, budget: null, estimate: false, children: [], lines: [] };
      if (!node.children.some((c) => c.key === a.topic.key)) node.children = [...node.children, { key: a.topic.key, label: a.topic.label, paid: 0, pending: 0, budget: null, estimate: false, children: [], lines: [] }];
      groups.set(g, node);
    }
  }

  const rowsFor = (g: TreeNode): { header: AreaGridRow; kids: AreaGridRow[] } => {
    const gk = g.key as TreeGroupKey;
    const kids: AreaGridRow[] = [];
    const areaRows = g.children.map((a) => {
      const topic = byKey.get(a.key);
      const topicId = topic?.id ?? null;
      const ar = areaOf(topicId);
      const budget = side === 'both' ? (ar?.allocation ?? null) : null;
      const used = a.paid + a.pending;
      return { node: a, row: { rowId: `${gk}/${a.key}`, kind: 'area', depth: 2, label: a.label, group: gk, topicId, budget, budgetEditable: side === 'both' && topicId ? 'area' : null, paid: a.paid, pending: a.pending, used, left: budget === null ? null : budget - used, estimate: a.estimate, note: side === 'both' ? areaNote(ar) : null, canOpen: a.lines.length > 0, open: open.has(`${gk}/${a.key}`) } as AreaGridRow };
    });
    for (const { node, row } of areaRows) {
      kids.push(row);
      if (!row.open) continue;
      const hotel = node.key === 'hotels';
      for (const section of hotel ? hotelGroups(node.lines, side) : [node]) {
        if (hotel) {
          const paid = sum(section.lines.filter(l => l.kind === 'paid').map(l => l.amount));
          const pending = sum(section.lines.filter(l => l.kind === 'pending').map(l => l.amount));
          kids.push({ ...row, rowId: row.rowId + '/' + section.label, topicId: null, depth: 3, label: section.label,
            budget: null, budgetEditable: null, paid, pending, used: paid + pending, left: null, note: null,
            estimate: section.lines.some(l => l.estimate), canOpen: false, open: false });
        }
        kids.push(
          ...section.lines.map((l): AreaGridRow => ({ rowId: `${row.rowId}/${l.kind}/${l.id}`, kind: 'line', depth: hotel ? 4 : 3, label: l.label, group: gk, budget: null, budgetEditable: null, paid: l.kind === 'paid' ? l.amount : 0, pending: l.kind === 'pending' ? l.amount : 0, used: l.amount, left: null, estimate: l.estimate, note: null, canOpen: false, open: false, date: l.date, lineKind: l.kind })),
        );
      }
    }
    const setBudgets = areaRows.map((a) => a.row.budget).filter((b): b is number => b !== null);
    const budget = side === 'both' ? (setBudgets.length ? sum(setBudgets) : null) : side === 'pranjal' ? g.budget : null;
    const used = g.paid + g.pending;
    const header: AreaGridRow = { rowId: gk, kind: 'header', depth: 1, label: g.label, group: gk, budget, budgetEditable: side === 'pranjal' && gk in HEADER_BUDGET ? 'header' : null, paid: g.paid, pending: g.pending, used, left: budget === null ? null : budget - used, estimate: g.estimate, note: null, canOpen: g.children.length > 0, open: open.has(gk) };
    return { header, kids };
  };

  const built = ORDER.filter((k) => groups.has(k)).map((k) => ({ key: k, ...rowsFor(groups.get(k) as TreeNode) }));
  const inBudget = built.filter((b) => b.key !== 'buffer');
  const totalBudgetParts = inBudget.map((b) => b.header.budget).filter((b): b is number => b !== null);
  const totalBudget = side === 'pranjal' ? tree.total.budget : side === 'both' && totalBudgetParts.length ? sum(totalBudgetParts) : null;
  const totalUsed = tree.total.paid + tree.total.pending;
  const out: AreaGridRow[] = [
    { rowId: 'total', kind: 'total', depth: 0, label: 'All headers', budget: totalBudget, budgetEditable: null, paid: tree.total.paid, pending: tree.total.pending, used: totalUsed, left: totalBudget === null ? null : totalBudget - totalUsed, estimate: tree.total.estimate, note: null, canOpen: inBudget.length > 0, open: open.has('total') },
  ];
  if (open.has('total')) for (const b of inBudget) out.push(b.header, ...(b.header.open ? b.kids : []));
  const buffer = built.find((b) => b.key === 'buffer');
  if (buffer) {
    out.push({ rowId: 'label:outside', kind: 'label', depth: 0, label: 'Kept outside the budget', budget: null, budgetEditable: null, paid: 0, pending: 0, used: 0, left: null, estimate: false, note: null, canOpen: false, open: false });
    out.push(buffer.header, ...(buffer.header.open ? buffer.kids : []));
  }
  return out;
}

// Every key that can be opened, for Expand all.
export function areaKeys(tree: Tree, extra: AreaGridRow[] = []): string[] {
  const keys = new Set<string>(['total']);
  for (const g of [...tree.groups, ...(tree.outside ? [tree.outside] : [])]) {
    keys.add(g.key);
    for (const a of g.children) keys.add(`${g.key}/${a.key}`);
  }
  for (const r of extra) if (r.canOpen) keys.add(r.rowId);
  return [...keys];
}

// What a budget cell edit saves: an area budget (budget_areas) or one of Pranjal's header budgets (budget_settings).
export const HEADER_FIELD: Record<Exclude<TreeGroupKey, 'buffer'>, 'gold_budget' | 'total_budget' | 'post_wedding_budget'> = {
  gold: 'gold_budget',
  wedding: 'total_budget',
  post_wedding: 'post_wedding_budget',
};

export function parseBudget(value: unknown): { value: number | null } | { error: string } {
  const n = toNumber(value);
  if (n === null || n === 0) return { value: null };
  if (Number.isNaN(n) || n < 0) return { error: 'A budget must be a number, 0 or more. Clear it to remove the budget.' };
  return { value: r2(n) };
}

export const sideShare = shareOf;
