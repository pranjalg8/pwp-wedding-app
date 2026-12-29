import { useHinglish } from '../hooks/useLanguage';
// The payments already made as one spreadsheet, in the same style as the payments still to make: each month's
// payments (newest first), a total row for the month, and the totals pinned at the bottom. In edit mode the cells of
// the Together view can be changed in place, and every total on the page recomputes.
import { useCallback, useMemo } from 'react';
import { Button, Group, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import type { CellEditRequestEvent, ColDef, ICellRendererParams, RowClassParams, ValueFormatterParams } from 'ag-grid-community';
import { shortDate, type PaidRow, type Side, type TopicRef } from '../lib/budgetPlan';
import { paidPatch, paidRows, paidTotals, type PaidField, type PaidGridRow, type PaidPatch } from '../lib/budgetGrid';
import { formatInr } from '../lib/topicMeta';
import { EditButton } from './EditButton';
import { SheetGrid } from './SheetGrid';

const inr = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '' : formatInr(Math.round(v * 100) / 100);
const isLine = (r: PaidGridRow | undefined) => r?.kind === 'line';
const canEdit = (r: PaidGridRow | undefined, unlocked: boolean) => unlocked && !!r && r.kind === 'line' && r.editable;

export function PaidGrid({
  paid,
  side,
  topics,
  isUnlocked,
  onAdd,
  onEdit,
  onSave,
}: {
  paid: PaidRow[];
  side: Side;
  topics: TopicRef[];
  isUnlocked: boolean;
  onAdd: () => void;
  onEdit: (p: PaidRow) => void;
  onSave: (id: string, patch: PaidPatch) => Promise<void>;
}) {
  const hx = useHinglish();

  const phone = useMediaQuery('(max-width: 48em)');
  const rows = useMemo(() => paidRows({ paid, side }), [paid, side]);
  const totals = useMemo(() => paidTotals(rows), [rows]);
  const topicLabel = useMemo(() => new Map(topics.map((t) => [t.id, t.label])), [topics]);
  const stored = useCallback((r: PaidGridRow) => paid.find((x) => x.id === r.paymentId), [paid]);
  const both = side === 'both';

  const columns = useMemo((): ColDef<PaidGridRow>[] => {
    const PROOF: Record<string, string> = {
      receipt_checked: hx('Receipt checked', 'Raseed jaanchi'),
      chat_only: hx('Not verified', 'Jaanch baaki'),
    };
    const edit = (p: { data?: PaidGridRow }) => canEdit(p.data, isUnlocked);
    const money = (field: keyof PaidGridRow, header: string, extra: Partial<ColDef<PaidGridRow>> = {}): ColDef<PaidGridRow> => ({
      field,
      headerName: header,
      type: 'rightAligned',
      width: 130,
      cellDataType: false,
      valueFormatter: (p: ValueFormatterParams<PaidGridRow>) => inr(p.value as number),
      ...extra,
    });
    const cols: ColDef<PaidGridRow>[] = [
      {
        field: 'paid_on',
        headerName: hx('Paid on', 'Kab diya'),
        width: 92,
        cellDataType: false,
        editable: edit,
        cellEditor: 'agDateStringCellEditor',
        valueFormatter: (p) => (isLine(p.data) && p.value ? shortDate(p.value as string) : ''),
      },
      {
        field: 'payee',
        headerName: hx('Paid to', 'Kise diya'),
        pinned: 'left',
        width: phone ? 150 : 230,
        cellDataType: false,
        editable: edit,
        valueFormatter: (p) =>
          p.data?.kind === 'subtotal' && p.data.count !== undefined && p.data.group !== 'all' && p.data.group !== 'checked'
            ? `${p.value as string} (${p.data.count})`
            : (p.value as string),
        tooltipValueGetter: (p) => (isLine(p.data) ? p.data?.payee : undefined),
      },
      {
        field: 'topic_id',
        headerName: hx('Area', 'Mad'),
        width: 150,
        cellDataType: false,
        editable: edit,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: ['', ...topics.map((t) => t.id)] },
        valueFormatter: (p) =>
          isLine(p.data) ? (p.value ? (topicLabel.get(p.value as string) ?? '') : hx('Unassigned', 'Koi tay nahi')) : '',
      },
      money(
        'amount',
        both
          ? hx('Amount', 'Rakam')
          : hx(`${side === 'pranjal' ? 'Your' : 'Her'} share`, `${side === 'pranjal' ? 'Aapka' : 'Paridhi ka'} hissa`),
        { editable: edit, cellEditor: 'agNumberCellEditor', cellEditorParams: { min: 0 } },
      ),
    ];
    if (both) {
      cols.push(
        money('paridhi', hx('Paridhi’s share', 'Paridhi ka hissa'), {
          editable: edit,
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: 0 },
        }),
        money('mine', hx('Your share', 'Aapka hissa'), {
          cellClassRules: { 'sheet-formula': (p) => isLine(p.data) },
          tooltipValueGetter: (p) => (isLine(p.data) ? hx('Amount less Paridhi’s share', 'Paridhi ka hissa ghataakar') : undefined),
        }),
      );
    } else {
      cols.push(
        money('whole', hx('Whole payment', 'Poori payment'), {
          valueFormatter: (p) =>
            p.data && p.value !== undefined && (p.value as number) - p.data.amount > 0.005 ? inr(p.value as number) : '',
        }),
      );
    }
    cols.push(
      {
        field: 'verification',
        headerName: hx('Proof', 'Saboot'),
        width: 140,
        cellDataType: false,
        editable: edit,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: ['receipt_checked', 'chat_only'] },
        valueFormatter: (p) => (isLine(p.data) ? (PROOF[p.value as string] ?? hx('Not verified', 'Jaanch baaki')) : ''),
        cellClassRules: { 'sheet-estimate': (p) => isLine(p.data) && p.value !== 'receipt_checked' },
      },
      { field: 'method', headerName: hx('Method', 'Tareeka'), width: 110, cellDataType: false, editable: edit },
      {
        field: 'reference',
        headerName: hx('Reference', 'Reference'),
        width: 140,
        cellDataType: false,
        editable: edit,
        tooltipField: 'reference',
      },
      {
        field: 'purpose',
        headerName: hx('For', 'Kis liye'),
        minWidth: 200,
        flex: 1,
        cellDataType: false,
        editable: edit,
        tooltipField: 'purpose',
      },
    );
    if (isUnlocked) {
      cols.push({
        colId: 'actions',
        headerName: '',
        width: 80,
        sortable: false,
        cellRenderer: (p: ICellRendererParams<PaidGridRow>) => {
          const r = p.data;
          const row = r && r.kind === 'line' ? stored(r) : undefined;
          if (!row) return null;
          return (
            <Group gap={4} wrap="nowrap" h="100%" align="center">
              <Button size="compact-xs" variant="subtle" onClick={() => onEdit(row)}>
                {hx('Edit', 'Badlein')}
              </Button>
            </Group>
          );
        },
      });
    }
    return cols;
  }, [hx, both, side, phone, isUnlocked, topics, topicLabel, stored, onEdit]);

  async function cellEdit(e: CellEditRequestEvent<PaidGridRow>) {
    const r = e.data;
    const field = e.colDef.field as PaidField | 'paridhi' | undefined;
    if (!r || !field || !canEdit(r, isUnlocked)) return;
    const row = stored(r);
    if (!row) return;
    const key: PaidField = field === 'paridhi' ? 'paridhi_amount' : field;
    const res = paidPatch(row, key, e.newValue);
    if ('error' in res) {
      notifications.show({ color: 'red', title: hx('Not changed', 'Nahi badla'), message: res.error });
      return;
    }
    await onSave(row.id, res.patch);
  }

  return (
    <div>
      <Group justify="flex-end" mb="xs" gap="xs">
        <EditButton size="sm" variant="light" onClick={onAdd}>
          {hx('Add a payment made', 'Di hui payment jodein')}
        </EditButton>
      </Group>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          {hx('No payments made yet.', 'Abhi kuch nahi diya.')}
        </Text>
      ) : (
        <SheetGrid<PaidGridRow>
          rowData={rows}
          pinnedBottomRowData={totals}
          columnDefs={columns}
          defaultColDef={{ sortable: false, resizable: true, suppressHeaderMenuButton: true }}
          getRowId={(p) => p.data.rowId}
          getRowClass={(p: RowClassParams<PaidGridRow>) => (p.data?.kind === 'subtotal' ? 'sheet-subtotal' : undefined)}
          onCellEditRequest={(e) => void cellEdit(e)}
        />
      )}
      <Text size="xs" c="dimmed" mt={6}>
        {isUnlocked
          ? both
            ? hx(
                'Double-click a cell to change it. Your share follows the amount less Paridhi’s share.',
                'Badalne ke liye do baar dabaayein. Paridhi ka hissa ghataakar aapka hissa dikhega.',
              )
            : hx(
                'Pick Together to change figures in the grid; this view shows one person’s share of each payment.',
                'Rakam badalne ke liye Dono chunein. Abhi ek vyakti ka hissa dikh raha hai.',
              )
          : hx('Enter the PIN to change figures in the grid.', 'Rakam badalne ke liye PIN daalein.')}
      </Text>
    </div>
  );
}
