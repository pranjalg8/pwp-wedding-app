// Editing Paridhi's instalments: the draft rows a form holds and the checks the database also makes.
export type PlanDraft = { on: string; amount: number | string }[];

// The same day in a later month, kept inside shorter months, as YYYY-MM-DD.
export function addMonthsIso(iso: string, k: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate());
  return `${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const planSum = (plan: PlanDraft) => plan.reduce((a, i) => a + (Number(i.amount) || 0), 0);
export const planValid = (plan: PlanDraft, share: number) =>
  plan.every((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.on) && Number(i.amount) > 0) && planSum(plan) <= share + 0.005;
