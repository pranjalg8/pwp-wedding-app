// One list of what to act on for Home: each task appears once, whatever put it there.
export type NeedTask = { id: string; title: string; topic_id: string | null; owner: string | null; priority: string | null; due_date: string | null; sort_order: number };
export type NeedPayment = { id: string; payee: string; amount: number | string; due_date: string | null; days: number };

export type Need =
  | { kind: 'task'; id: string; task: NeedTask; days: number | null; openOptions: number }
  | { kind: 'payment'; id: string; payment: NeedPayment; days: number };

const rank = (n: Need) => {
  if (n.days !== null && n.days <= 14) return 0; // late or close: by date
  if (n.kind === 'task' && n.openOptions > 0) return n.task.priority === 'high' ? 1 : 2;
  return 3;
};

/**
 * `tasks` are open tasks; `openOptions` counts live options for tasks still waiting on a choice; `payments` are the
 * ones due now. Includes everything late or due in two weeks, every undecided task, and the next five dated tasks.
 */
export function needsYou(tasks: NeedTask[], openOptions: Map<string, number>, payments: NeedPayment[], daysTo: (iso: string) => number): Need[] {
  const dated = tasks.filter((t) => t.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!) || a.sort_order - b.sort_order);
  const next = new Set(dated.slice(0, 5).map((t) => t.id));
  const out: Need[] = [];
  for (const t of tasks) {
    const days = t.due_date ? daysTo(t.due_date) : null;
    const opts = openOptions.get(t.id) ?? 0;
    if (opts > 0 || next.has(t.id) || (days !== null && days <= 14)) out.push({ kind: 'task', id: `t-${t.id}`, task: t, days, openOptions: opts });
  }
  for (const p of payments) out.push({ kind: 'payment', id: `p-${p.id}`, payment: p, days: p.days });
  const order = (n: Need) => (n.kind === 'task' ? n.task.sort_order : 0);
  return out.sort((a, b) => rank(a) - rank(b) || (a.days ?? 9999) - (b.days ?? 9999) || order(a) - order(b));
}
