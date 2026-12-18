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
const cardLabel: Record<string, string> = { both: '14–15 Feb', day2: '15 Feb · full day', wedding: '15 Feb · wedding', day1: '14 Feb', none: 'Not assigned' };
const statusLabel = (t: HouseholdTrack) => t.needsReminder ? 'Reminder due' : ({ not_sent: 'To send', sent: 'Waiting for reply', replied: 'Replied', not_invited: 'Not invited' }[t.stage]);
const daySummary = (t: HouseholdTrack) => t.days.map((d) => {
 const label = new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
 return `${label}: ${d.coming} yes, ${d.maybe} maybe, ${d.declined} no, ${d.noReply} waiting`;
}).join(' · ');
export function InvitationTable({ guests, tracks, unlocked, onSend, onMark, onAnswer, onRefresh }: {
 guests: TrackedGuest[]; tracks: Record<string, HouseholdTrack>; unlocked: boolean;
 onSend: (g: TrackedGuest) => void; onMark: (g: TrackedGuest) => void;
 onAnswer: (id: string) => void; onRefresh: () => Promise<void> | void;
}) {
 const api = useRef<GridApi<Row> | null>(null);
 const phone = useMediaQuery('(max-width: 48em)');
 const [saving, setSaving] = useState(false), [failure, setFailure] = useState('');
 const rows = useMemo((): Row[] => guests.map((g) => {
  const t = tracks[g.id], sent = t.lastInvite;
  return { id: g.id, guest: g, name: g.name, side: g.side === 'bride' ? 'Paridhi' : g.side === 'groom' ? 'Pranjal' : '', group: g.list_group ?? '', people: g.persons,
   ownerId: g.handled_by, owner: OWNER_LABEL[g.handled_by], status: statusLabel(t), card: cardLabel[t.kind] ?? t.kind, days: daySummary(t),
   lastSent: sent ? shortDate(sent.sent_at) : '', channel: sent ? CHANNEL_LABEL[sent.channel] : '', note: g.invite_note ?? '' };
 }), [guests, tracks]);
 async function save(e: CellEditRequestEvent<Row>) {
  if (!unlocked || !e.data || saving) return;
  const field = e.colDef.field;
  if (field !== 'note' && field !== 'ownerId') return;
  const value = String(e.newValue ?? '').trim();
  if (field === 'note' && value.length > 1000) { setFailure('Notes must be 1,000 characters or less.'); return; }
  if (field === 'ownerId' && !OWNERS.includes(value as Owner)) { setFailure('Choose a valid owner.'); return; }
  if (value === String(e.oldValue ?? '')) return;
  setSaving(true); setFailure('');
  const patch = field === 'note' ? { invite_note: value || null } : { handled_by: value };
  try {
   const { data, error } = await supabase.from('guests').update(patch).eq('id', e.data.id).select('id').single();
   if (error || !data) throw new Error(error?.message || 'No household was updated.');
   await onRefresh();
   notifications.show({ color: 'teal', message: field === 'note' ? 'Invitation note saved.' : 'Household owner updated.' });
  } catch (err) { setFailure(`Could not save: ${(err as Error).message}`); }
  finally { setSaving(false); }
 }
 const columns = useMemo((): ColDef<Row>[] => [
  { field: 'name', headerName: 'Household', pinned: 'left', width: phone ? 140 : 190, tooltip: (p) => p.value },
  { field: 'side', headerName: 'Side', width: 115 }, { field: 'group', headerName: 'Group', width: 145, tooltip: (p) => p.value },
  { field: 'people', headerName: 'People', width: 90 },
  { field: 'ownerId', headerName: 'Handled by', width: 135, editable: unlocked && !saving, cellEditor: 'agSelectCellEditor', cellEditorParams: { values: OWNERS }, valueFormatter: (p) => OWNER_LABEL[p.value as Owner] ?? '', tooltip: () => unlocked ? 'Double-click to change the owner' : 'Unlock editing to change the owner' },
  { field: 'status', headerName: 'Status', width: 150 },
  { field: 'note', headerName: 'Invitation note', width: 240, editable: unlocked && !saving, tooltip: (p) => p.value, cellEditor: 'agTextCellEditor', cellEditorParams: { maxLength: 1000 } },
  { field: 'card', headerName: 'Invitation', width: 145 },
  { field: 'days', headerName: 'Day responses', width: 260, tooltip: (p) => p.value },
  { field: 'lastSent', headerName: 'Last sent', width: 120 }, { field: 'channel', headerName: 'Channel', width: 120 },
  { headerName: 'Actions', width: 245, sortable: false, cellRenderer: (p: ICellRendererParams<Row>) => p.data ? <Group gap={4} wrap="nowrap"><Button size="compact-xs" variant="light" onClick={() => onSend(p.data!.guest)}>Message</Button><Button size="compact-xs" variant="default" onClick={() => onMark(p.data!.guest)}>Mark sent</Button>{unlocked && <Button size="compact-xs" variant="subtle" onClick={() => onAnswer(p.data!.id)}>Answers</Button>}</Group> : null },
 ], [unlocked, saving, phone, onSend, onMark, onAnswer]);
 const displayed = () => { const list: InviteExportRow[] = []; api.current?.forEachNodeAfterFilterAndSort((node) => { if (node.data) list.push(node.data); }); return list; };
 async function exportXlsx() { try { await downloadInviteXlsx(displayed()); } catch { setFailure('Could not create the Excel file. Please try CSV.'); } }
 return <Stack gap="sm">
  <Group justify="space-between" align="center"><Text size="sm" c="dimmed">{unlocked ? 'Double-click a note or owner to edit. Scroll sideways to see all columns.' : 'Unlock editing to change notes and owners.'}</Text>
   <Group gap="xs"><Button variant="default" size="xs" disabled={!rows.length} onClick={() => downloadInviteCsv(displayed())}>Export CSV</Button><Button variant="default" size="xs" disabled={!rows.length} onClick={() => void exportXlsx()}>Export Excel</Button></Group>
  </Group>
  {failure && <Alert color="red" title="Could not update tracker" withCloseButton onClose={() => setFailure('')}>{failure}</Alert>}
  <SheetGrid<Row> rowData={rows} columnDefs={columns} getRowId={(p) => p.data.id} defaultColDef={{ sortable: true, resizable: true }} onGridReady={(e) => { api.current = e.api; }} onCellEditRequest={(e) => void save(e)} />
 </Stack>;
}
