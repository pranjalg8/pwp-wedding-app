import type { Guest } from '../components/GuestEditor';
import type { GuestContact } from '../components/HouseholdList';

function normalize(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

// Normalize each phone separately so a search can't accidentally combine two people's numbers.
export function lookupIndex(guest: Guest, contacts: GuestContact[]) {
  const list = contacts.filter((c) => c.guest_id === guest.id);
  const names = [
    guest.name,
    guest.family_members,
    guest.list_group,
    guest.location,
    guest.relation,
    guest.extra?.nickname,
    guest.extra?.nicknames,
    guest.extra?.aliases,
    ...list.map((c) => c.person),
  ];
  const text = normalize(
    names
      .flat()
      .filter((v) => typeof v === 'string')
      .join(' '),
  );
  const phones = list.filter((c) => c.kind === 'phone').map((c) => normalize(c.value).replace(/\D/g, ''));
  return { text, phones };
}

export function lookupMatches(index: ReturnType<typeof lookupIndex>, query: string) {
  const q = normalize(query);
  if (!q) return !query.trim();
  if (/^[0-9 ]+$/.test(q)) return index.phones.some((number) => number.includes(q.replace(/ /g, '')));
  return q.split(' ').every((word) => index.text.includes(word) || (/^\d+$/.test(word) && index.phones.some((n) => n.includes(word))));
}
