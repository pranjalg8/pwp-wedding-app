import { useHinglish } from '../hooks/useLanguage';
import { useMemo, useRef, useState } from 'react';
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMediaQuery } from '@mantine/hooks';
import type { CellEditRequestEvent, ColDef, GridApi, ICellRendererParams } from 'ag-grid-community';
import { supabase } from '../lib/supabase';
import { CHANNEL_LABEL, OWNER_LABEL, OWNERS, shortDate, type HouseholdTrack, type Owner } from '../lib/invites';
import { downloadInviteCsv, downloadInviteXlsx, type InviteExportRow } from '../lib/inviteExport';
import type { TrackedGuest } from './InviteTracker';
import { SheetGrid } from './SheetGrid';

type Row = InviteExportRow & { id: string; ownerId: Owner; guest: TrackedGuest };
export function InvitationTable({
  guests,
  tracks,
  unlocked,
  onSend,
  onMark,
  onAnswer,
  onRefresh,
}: {
  guests: TrackedGuest[];
  tracks: Record<string, HouseholdTrack>;
  unlocked: boolean;
  onSend: (g: TrackedGuest) => void;
  onMark: (g: TrackedGuest) => void;
  onAnswer: (id: string) => void;
  onRefresh: () => Promise<void> | void;
}) {
  const say = useHinglish();
  const api = useRef<GridApi<Row> | null>(null);
  const phone = useMediaQuery('(max-width: 48em)');
  const [saving, setSaving] = useState(false),
    [failure, setFailure] = useState('');
  const rows = useMemo((): Row[] => {
    const cardLabel: Record<string, string> = {
      both: '14–15 Feb',
      day2: say('15 Feb · full day', '15 Feb · poora din'),
      wedding: say('15 Feb · wedding', '15 Feb · shaadi'),
      day1: '14 Feb',
      none: say('Not assigned', 'Tay nahi'),
    };
    const statusLabel = (t: HouseholdTrack) =>
      t.needsReminder
        ? say('Reminder due', 'Yaad dilaayein')
        : {
            not_sent: say('To send', 'Bhejna baaki'),
            sent: say('Waiting for reply', 'Jawaab baaki'),
            replied: say('Replied', 'Jawaab aaya'),
            not_invited: say('Not invited', 'Nyota nahi'),
          }[t.stage];
    const daySummary = (t: HouseholdTrack) =>
      t.days
        .map((d) => {
          const label = new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
          return say(
            `${label}: ${d.coming} yes, ${d.maybe} maybe, ${d.declined} no, ${d.noReply} waiting`,
            `${label} · ${d.coming} haan, ${d.maybe} shaayad, ${d.declined} nahi, ${d.noReply} baaki`,
          );
        })
        .join(' · ');
    return guests.map((g) => {
      const t = tracks[g.id],
        sent = t.lastInvite;
      return {
        id: g.id,
        guest: g,
        name: g.name,
        side: g.side === 'bride' ? 'Paridhi' : g.side === 'groom' ? 'Pranjal' : '',
        group: g.list_group ?? '',
        people: g.persons,
        ownerId: g.handled_by,
        owner: OWNER_LABEL[g.handled_by],
        status: statusLabel(t),
        card: cardLabel[t.kind] ?? t.kind,
        days: daySummary(t),
        lastSent: sent ? shortDate(sent.sent_at) : '',
        channel: sent
          ? say(
              CHANNEL_LABEL[sent.channel],
              { whatsapp: 'WhatsApp', call: 'Phone par', in_person: 'Milkar', card: 'Card', other: 'Doosra' }[sent.channel],
            )
          : '',
        note: g.invite_note ?? '',
      };
    });
  }, [guests, tracks, say]);
  async function save(e: CellEditRequestEvent<Row>) {
    if (!unlocked || !e.data || saving) return;
    const field = e.colDef.field;
    if (field !== 'note' && field !== 'ownerId') return;
    const value = String(e.newValue ?? '').trim();
    if (field === 'note' && value.length > 1000) {
      setFailure(say('Notes must be 1,000 characters or less.', 'Note mein 1,000 se zyaada akshar nahi ho sakte.'));
      return;
    }
    if (field === 'ownerId' && !OWNERS.includes(value as Owner)) {
      setFailure(say('Choose a valid owner.', 'Zimmedaar vyakti chunein.'));
      return;
    }
    if (value === String(e.oldValue ?? '')) return;
    setSaving(true);
    setFailure('');
    const patch = field === 'note' ? { invite_note: value || null } : { handled_by: value };
    try {
      const { data, error } = await supabase.from('guests').update(patch).eq('id', e.data.id).select('id').single();
      if (error || !data) throw new Error(error?.message || say('No household was updated.', 'Koi parivaar update nahi hua.'));
      await onRefresh();
      notifications.show({
        color: 'teal',
        message:
          field === 'note'
            ? say('Invitation note saved.', 'Nyote ka note save hua.')
            : say('Household owner updated.', 'Zimmedaari badal gayi.'),
      });
    } catch (err) {
      setFailure(say(`Could not save: ${(err as Error).message}`, `Save nahi hua · ${(err as Error).message}`));
    } finally {
      setSaving(false);
    }
  }
  const columns = useMemo(
    (): ColDef<Row>[] => [
      { field: 'name', headerName: say('Household', 'Parivaar'), pinned: 'left', width: phone ? 128 : 190, tooltip: (p) => p.value },
      { field: 'side', headerName: say('Side', 'Kiski taraf'), width: 115 },
      { field: 'group', headerName: 'Group', width: 145, tooltip: (p) => p.value },
      { field: 'people', headerName: say('People', 'Log'), width: 90 },
      {
        field: 'ownerId',
        headerName: say('Handled by', 'Zimmedaari'),
        width: 135,
        editable: unlocked && !saving,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: OWNERS },
        valueFormatter: (p) => OWNER_LABEL[p.value as Owner] ?? '',
        tooltip: () =>
          unlocked
            ? say('Double-click to change the owner', 'Zimmedaari badalne ke liye do baar dabaayein')
            : say('Unlock editing to change the owner', 'Zimmedaari badalne ke liye PIN daalein'),
      },
      { field: 'status', headerName: say('Status', 'Haal'), width: 150 },
      {
        field: 'note',
        headerName: say('Invitation note', 'Nyote ka note'),
        width: 240,
        editable: unlocked && !saving,
        tooltip: (p) => p.value,
        cellEditor: 'agTextCellEditor',
        cellEditorParams: { maxLength: 1000 },
      },
      { field: 'card', headerName: say('Invitation', 'Nyota'), width: 145 },
      { field: 'days', headerName: say('Day responses', 'Har din ke jawaab'), width: 260, tooltip: (p) => p.value },
      { field: 'lastSent', headerName: say('Last sent', 'Kab bheja'), width: 120 },
      { field: 'channel', headerName: say('Channel', 'Kaise bheja'), width: 120 },
      {
        headerName: say('Actions', 'Kya karein'),
        width: 420,
        sortable: false,
        cellRenderer: (p: ICellRendererParams<Row>) =>
          p.data ? (
            <Group gap={4} wrap="nowrap">
              <Button size="sm" variant="light" onClick={() => onSend(p.data!.guest)}>
                {say('Message', 'Message karein')}
              </Button>
              <Button size="sm" variant="default" onClick={() => onMark(p.data!.guest)}>
                {say('Mark sent', 'Bheja darj karein')}
              </Button>
              {unlocked && (
                <Button size="sm" variant="subtle" onClick={() => onAnswer(p.data!.id)}>
                  {say('Answers', 'Jawaab')}
                </Button>
              )}
            </Group>
          ) : null,
      },
    ],
    [unlocked, saving, phone, onSend, onMark, onAnswer, say],
  );
  const displayed = () => {
    const list: InviteExportRow[] = [];
    api.current?.forEachNodeAfterFilterAndSort((node) => {
      if (node.data) list.push(node.data);
    });
    return list;
  };
  async function exportXlsx() {
    try {
      await downloadInviteXlsx(displayed());
    } catch {
      setFailure(say('Could not create the Excel file. Please try CSV.', 'Excel file nahi bani. CSV aazmaayein.'));
    }
  }
  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Text size="sm" c="dimmed">
          {unlocked
            ? say(
                'Double-click a note or owner to edit. Scroll sideways to see all columns.',
                'Note ya zimmedaari badalne ke liye do baar dabaayein. Baaki columns dekhne ke liye daayein scroll karein.',
              )
            : say('Unlock editing to change notes and owners.', 'Note ya zimmedaari badalne ke liye PIN daalein.')}
        </Text>
        <Group gap="xs">
          <Button variant="default" size="xs" disabled={!rows.length} onClick={() => downloadInviteCsv(displayed())}>
            {say('Export CSV', 'CSV download karein')}
          </Button>
          <Button variant="default" size="xs" disabled={!rows.length} onClick={() => void exportXlsx()}>
            {say('Export Excel', 'Excel download karein')}
          </Button>
        </Group>
      </Group>
      {failure && (
        <Alert
          color="red"
          title={say('Could not update tracker', 'List update nahi hui')}
          withCloseButton
          onClose={() => setFailure('')}
        >
          {failure}
        </Alert>
      )}
      <SheetGrid<Row>
        rowData={rows}
        columnDefs={columns}
        getRowId={(p) => p.data.id}
        defaultColDef={{ sortable: true, resizable: true }}
        onGridReady={(e) => {
          api.current = e.api;
        }}
        onCellEditRequest={(e) => void save(e)}
      />
    </Stack>
  );
}
