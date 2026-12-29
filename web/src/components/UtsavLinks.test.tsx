import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { UtsavLinks } from './UtsavLinks';

vi.mock('@mantine/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mantine/core')>()),
  CopyButton: ({ value }: { value: string }) => <span data-url={value} />,
}));

it('offers both wedding orders and only the Paridhi reception', () => {
  const html = renderToStaticMarkup(
    <MantineProvider>
      <UtsavLinks />
    </MantineProvider>,
  );
  const links = Array.from(
    html.matchAll(/data-url="([^"]+)"/g),
    (match) => match[1],
  );
  expect(links).toEqual(
    [
      'tilak-paridhi',
      'haldi-paridhi',
      'wedding-paridhi',
      'reception-paridhi',
      'tilak-pranjal',
      'haldi-pranjal',
      'wedding-pranjal',
    ].flatMap((route) =>
      ['', '#reply'].map(
        (hash) =>
          'https://paridhi-weds-pranjal.online/utsav-' + route + '/' + hash,
      ),
    ),
  );
});
