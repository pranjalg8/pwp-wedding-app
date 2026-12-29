import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { LanguageContext, translate } from '../hooks/useLanguage';
import { BottomNav } from './BottomNav';
import { Welcome } from './Welcome';

vi.mock('../hooks/usePlanFacts', () => ({
  usePlanFacts: () => ({ dates: { wedding: { start: new Date(0), end: new Date(86400000) } } }),
}));

for (const family of [true, false]) {
  it.each([
    ['en', 'Transport', 'Rooms'],
    ['hinglish', 'Gaadi', 'Kamre'],
    ['hi', 'गाड़ी', 'कमरे'],
  ] as const)(`keeps logistics one tap away for ${family ? 'family' : 'couple'} in %s`, (lang, ride, rooms) => {
    const render = (child: React.ReactNode) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <MantineProvider>
            <LanguageContext.Provider value={{ lang, size: 'extra', t: translate(lang), setLang: vi.fn(), setSize: vi.fn() }}>
              {child}
            </LanguageContext.Provider>
          </MantineProvider>
        </MemoryRouter>,
      );
    const home = render(<Welcome family={family} />);
    expect(home).toContain('href="/transport"');
    expect(home).toContain('href="/rooms"');
    expect(home).toContain('href="/functions?view=meals"');
    expect(home).toContain('href="/family-actions"');
    expect(home.includes('href="/shagun"')).toBe(!family);
    if (lang === 'hinglish') expect(home).toContain('Kaam aur kapde');
    expect(home).toContain('href="/check-in"');
    expect(home.indexOf('href="/rooms"')).toBeLessThan(home.indexOf('href="/check-in"'));
    if (lang === 'hinglish') expect(home).toContain('Kaun aa gaya?');
    expect(home).toContain(ride);
    expect(home).toContain(rooms);
    for (const feed of [true, false]) {
      const nav = render(<BottomNav family={family} showFeed={feed} />);
      expect(nav).toContain(ride);
      expect(Array.from(nav.matchAll(/href="([^"]+)"/g), (m) => m[1])).toEqual([
        '/',
        '/guests',
        '/transport',
        ...(family ? ['/rooms', '/menu'] : ['/budget']),
      ]);
    }
  });
}
