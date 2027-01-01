import { cardPath, sharedInviteLink, type Lang } from './invites';

export const editions = {
  both: '14-15-Feb',
  day2: '15-Feb-Full',
  wedding: '15-Feb-Evening',
} as const;
export type Edition = keyof typeof editions;

export function guestName(input: string) {
  const name = input.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ').trim().replace(/\s+/g, ' ');
  return name.length <= 80 ? name : '';
}

// Names travel only in the fragment. Never put the planner's household IDs or contact data in a link.
export function guestLinks(kind: Edition, lang: Lang, input = '') {
  const base = sharedInviteLink(kind, 'groom')!;
  const name = guestName(input);
  const suffix = name ? '?guest=' + encodeURIComponent(name).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16)) : '';
  return {
    base,
    invite: base + (lang === 'hi' ? '#hi' : name ? '#invite' : '') + suffix,
    reply: base + (lang === 'hi' ? '#reply-hi' : '#reply') + suffix,
  };
}

export function cardForSide(kind: string, lang: Lang, side?: string) {
  const path = cardPath(kind, lang);
  if (!path || side === 'bride') return path;
  return 'pranjal-v1/' + path;
}

export function fileName(kind: Edition, lang: Lang) {
  return 'Pranjal-Paridhi-' + editions[kind] + '-' + lang.toUpperCase() + '.pdf';
}
