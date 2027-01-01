import { expect, it } from 'vitest';
import { guestLinks, cardForSide, guestName } from '../pranjal';

it.each([['both', 'tilak', 'f2day'], ['day2', 'haldi', 'f15day'], ['wedding', 'wedding', 'f15wed']] as const)(
  'keeps the link and attachment matched for %s', (edition, slug, folder) => {
    const base = 'https://paridhi-weds-pranjal.online/utsav-' + slug + '-pranjal/';
    expect(guestLinks(edition, 'en', '  ')).toEqual({base, invite: base, reply: base + '#reply'});
    expect(guestLinks(edition, 'hi').reply).toBe(base + '#reply-hi');
    for (const lang of ['en','hi'] as const) {
      expect(cardForSide(edition,lang,'bride')).toBe(folder + '/' + lang + '.pdf');
      expect(cardForSide(edition,lang,'groom')).toBe('pranjal-v1/' + folder + '/' + lang + '.pdf');
      const guest = 'परी & Dev + #1';
      const links = guestLinks(edition, lang, guest);
      for (const href of [links.invite, links.reply]) {
        const url = new URL(href);
        expect(url.search).toBe('');
        expect(new URLSearchParams(url.hash.split('?')[1]).get('guest')).toBe(guest);
      }
    }
  },
);
it('keeps unsupported days empty and rejects oversized names', () => {
  expect(cardForSide('day1','en')).toBeNull();
  expect(guestName('  A\n B  ')).toBe('A B');
  expect(guestName('a'.repeat(81))).toBe('');
});
