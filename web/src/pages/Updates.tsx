import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useEffect, useState } from 'react';
import { Badge, Card, Stack, Text } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { RELEASES, markUpdatesSeen, useUnseenUpdates, type ReleaseKind } from '../hooks/useUpdates';

const KIND: Record<ReleaseKind, { label: string; color: string }> = {
  new: { label: 'New', color: 'teal' },
  improved: { label: 'Improved', color: 'blue' },
  fix: { label: 'Fixed', color: 'orange' },
};

export function Updates() {
  const h = useHinglish();
  const unseen = useUnseenUpdates();
  // Remember which versions were new when the page opened, then mark them seen.
  const [newOnOpen] = useState(unseen);
  useEffect(() => {
    markUpdatesSeen();
  }, []);

  return (
    <Stack gap="md" maw={760} mx="auto">
      <PageHeader
        title={h("What's new", 'Kya naya hai')}
        subtitle={h(
          'Every version of the planner, newest first. The same list is in the CHANGELOG on GitHub.',
          'Planner ke saare version, sabse naya pehle. GitHub ke CHANGELOG mein bhi yahi list hai.',
        )}
      />
      {RELEASES.map((r, i) => (
        <Card key={r.version + r.title + i} withBorder p="lg">
          <Stack gap="xs">
            <div>
              <Text fw={600} fz="lg">
                {r.title}{' '}
                {i < newOnOpen && (
                  <Badge component="span" color="rose" size="sm" ml={4}>
                    {h('New', 'Naya')}
                  </Badge>
                )}
              </Text>
              <Text size="xs" c="dimmed">
                Version {r.version},{' '}
                {new Date(r.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
              </Text>
            </div>
            <Stack gap={6}>
              {r.items.map((item, j) => (
                <Text key={j} size="sm">
                  <Badge component="span" color={KIND[item.kind].color} variant="light" size="xs" mr={8}>
                    {plannerTerm(h, KIND[item.kind].label)}
                  </Badge>
                  {item.text}
                </Text>
              ))}
            </Stack>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
