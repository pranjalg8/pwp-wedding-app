import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useCallback, useState } from 'react';
import { useLoad } from '../hooks/useLoad';
import { Badge, Box, Table, Tabs, Text } from '@mantine/core';
import { EmptyState } from '../components/EmptyState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { PageHeader } from '../components/PageHeader';
import { supabase, type AuditEntry } from '../lib/supabase';
import { describeDevice } from '../lib/device';

function AuditTable({ entries, kind }: { entries: AuditEntry[]; kind: 'manual' | 'sync' | 'link' }) {
  const h = useHinglish();
  if (entries.length === 0) {
    return (
      <Box mt="md">
        <EmptyState
          compact
          icon="history"
          title={h('Nothing logged yet', 'Abhi koi record nahi')}
          hint={
            kind === 'link'
              ? h('Changes made through a shared link will show up here.', 'Share kiye link se hue badlaav yahaan dikhenge.')
              : h('Changes will show up here as they happen.', 'Badlaav hote hi yahaan dikhenge.')
          }
        />
      </Box>
    );
  }
  return (
    <Table.ScrollContainer minWidth={520} mt="md">
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{h('When', 'Kab')}</Table.Th>
            <Table.Th>{kind === 'manual' ? h('Who', 'Kisne') : kind === 'link' ? 'Link' : h('Source', 'Kahaan se')}</Table.Th>
            <Table.Th>{h('Table', 'List')}</Table.Th>
            <Table.Th>{h('Action', 'Kya hua')}</Table.Th>
            {kind === 'manual' && <Table.Th>Device</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {entries.map((e) => (
            <Table.Tr key={e.id}>
              <Table.Td>{new Date(e.created_at).toLocaleString()}</Table.Td>
              <Table.Td>{e.actor_name}</Table.Td>
              <Table.Td>{e.table_name.replaceAll('_', ' ')}</Table.Td>
              <Table.Td>
                <Badge variant="light" miw="max-content">
                  {plannerTerm(h, e.action)}
                </Badge>
              </Table.Td>
              {kind === 'manual' && (
                <Table.Td>
                  <Text size="xs" c="dimmed">
                    {[e.device_info?.nickname as string, describeDevice(e.device_info?.user_agent as string)]
                      .filter(Boolean)
                      .join(', ') || h('Not known', 'Pata nahi')}
                  </Text>
                </Table.Td>
              )}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

export function Activity() {
  const h = useHinglish();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    const { data, error } = await supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(500);
    if (!isActive()) return;
    // A failed load must not look like "nothing logged yet".
    setLoadError(error?.message ?? null);
    if (error) return;
    setEntries(data ?? []);
    setLoaded(true);
  }, []);

  useLoad(load);

  const manual = entries.filter((e) => e.actor_type === 'manual');
  const sync = entries.filter((e) => e.actor_type === 'sync');
  const viaLink = entries.filter((e) => e.actor_type === 'link');

  return (
    <>
      <PageHeader title={h('Activity', 'Badlaav')} mb="lg" />
      {loadError ? (
        <LoadError message={loadError} onRetry={() => void load()} />
      ) : !loaded ? (
        <PageSkeleton cards={3} />
      ) : (
        <Tabs defaultValue="manual">
          <Tabs.List>
            <Tabs.Tab value="manual">
              {h('Manual changes (', 'Khud kiye badlaav (')}
              {manual.length})
            </Tabs.Tab>
            <Tabs.Tab value="sync">
              {h('Automatic / Sync changes (', 'Apne aap hue badlaav (')}
              {sync.length})
            </Tabs.Tab>
            <Tabs.Tab value="link">
              {h('Shared links (', 'Share kiye link (')}
              {viaLink.length})
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="manual">
            <AuditTable entries={manual} kind="manual" />
          </Tabs.Panel>
          <Tabs.Panel value="sync">
            <AuditTable entries={sync} kind="sync" />
          </Tabs.Panel>
          <Tabs.Panel value="link">
            <AuditTable entries={viaLink} kind="link" />
          </Tabs.Panel>
        </Tabs>
      )}
    </>
  );
}
