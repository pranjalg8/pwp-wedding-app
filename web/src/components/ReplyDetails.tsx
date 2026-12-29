import { useHinglish } from '../hooks/useLanguage';
export const cards = { reception: 'Kolkata reception', both: '14–15 Feb', '15feb': '15 Feb', baraat: 'Baraat onwards' } as const;
export const answers = { yes: '26 Feb', both: 'Both days', '14': '14 Feb', '15': '15 Feb', no: 'Declined' } as const;
export type Item = {
  id: string;
  createdAt: string;
  data: {
    name: string;
    phone?: string;
    arrivalDate?: string;
    arrivalTime?: string;
    card: keyof typeof cards;
    order: string;
    answer: keyof typeof answers;
    headcount: number;
    status: string;
    householdId?: string;
    note?: string;
  };
};
export function ReplyDetails({ data }: { data: Item['data'] }) {
  const say = useHinglish();
  return (
    <span>
      Phone: {data.phone || '—'} · {say('Arrival date:', 'Aane ki tareekh:')} {data.arrivalDate || '—'} ·{' '}
      {say('Arrival time:', 'Aane ka samay:')} {data.arrivalTime || '—'}
    </span>
  );
}
export function repliesCsv(visible: Item[], guests: readonly { id: string; name: string }[]) {
  const safe = (v: unknown) => {
    const raw = String(v ?? '');
    const guarded = /^\s*[=+@\-\t\r]/.test(raw) ? "'" + raw : raw;
    return '"' + guarded.replace(/"/g, '""') + '"';
  };
  const lines = [
    [
      'Name',
      'Invitation',
      'Name order',
      'Answer',
      'People',
      'Status',
      'Matched household',
      'Note',
      'Received',
      'Phone',
      'Arrival date',
      'Arrival time',
    ],
    ...visible.map((r) => [
      r.data.name,
      r.data.card === 'baraat' && r.data.order === 'paridhi' ? 'Varmala onwards' : cards[r.data.card],
      r.data.order,
      answers[r.data.answer],
      r.data.headcount,
      r.data.status,
      guests.find((g) => g.id === r.data.householdId)?.name ?? '',
      r.data.note ?? '',
      r.createdAt,
      r.data.phone,
      r.data.arrivalDate,
      r.data.arrivalTime,
    ]),
  ];
  return '\ufeff' + lines.map((row) => row.map(safe).join(',')).join('\r\n');
}
