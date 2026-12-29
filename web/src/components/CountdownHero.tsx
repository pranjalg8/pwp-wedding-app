import { useHinglish } from '../hooks/useLanguage';
import type { ReactNode } from 'react';
import { Box, Text } from '@mantine/core';
import { Rampart } from './Rampart';

export type CountdownHeroProps = {
  /** Small line above the number, usually the wedding dates. */
  eyebrow: ReactNode;
  /** Days left; negative values show as 0. */
  days: number;
  /** One line under the number. */
  note?: ReactNode;
  /** Tighter, for shared links. */
  compact?: boolean;
};

// The fort painting with the countdown in its empty sky.
export function CountdownHero({ eyebrow, days, note, compact }: CountdownHeroProps) {
  const hx = useHinglish();

  const n = Math.max(0, days);
  return (
    <Box className="fort-hero" data-compact={compact || undefined}>
      <div className="fort-hero-copy">
        <Text size="md" c="dimmed">
          {eyebrow}
        </Text>
        <Text component="p" className="fort-hero-count" m={0}>
          {n}{' '}
          <span>
            {n === 1 ? 'day' : 'days'} {hx('to go', 'baaki')}
          </span>
        </Text>
        {note && (
          <Text size="md" maw={380}>
            {note}
          </Text>
        )}
      </div>
      <div className="fort-hero-art" aria-hidden />
      <Rampart days={days} />
    </Box>
  );
}
