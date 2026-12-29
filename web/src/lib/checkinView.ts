type DatedGuest = { guest_id: string; event_date: string };

// A linked date that no longer exists must never silently switch to a different day.
export function checkinDates(rows: DatedGuest[], guest: string | null, requested: string | null, now = new Date()) {
  const days = [...new Set(rows.map((r) => r.event_date))].sort();
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const specific = guest ? days.filter((day) => rows.some((r) => r.guest_id === guest && r.event_date === day)) : [];
  const choices = specific.length ? specific : days;
  const date = requested ? (days.includes(requested) ? requested : '') : choices.includes(today) ? today : (choices[0] ?? '');
  return { days, date };
}

export function newArrivalTotal(input: string, previous: number, capacity: number) {
  const raw = input.trim().replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966));
  if (!/^\d+$/.test(raw)) return null;
  const total = Number(raw);
  return Number.isSafeInteger(total) && total !== previous && total <= capacity ? total : null;
}
