import { useHinglish } from '../hooks/useLanguage';
// The payments still to make as one spreadsheet: each month's payments, then a total row for the month with the funds
// left after it, and the totals pinned at the bottom. In edit mode the cells of the Together view can be changed in
// place; the amount follows quantity x rate, your share follows the amount less Paridhi's, and every total on the page
// recomputes from the same calculations as before.
import { useCallback, useMemo, useState } from 'react';
import { Button, Group, Switch, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import type { CellEditRequestEvent, ColDef, ICellRendererParams, RowClassParams, ValueFormatterParams } from 'ag-grid-community';
import { shortDate, type Plan, type Scheduled, type Side, type TopicRef } from '../lib/budgetPlan';
import { linePatch, paymentRows, paymentTotals, type LineField, type LinePatch, type PayRow } from '../lib/budgetGrid';
import { formatInr } from '../lib/topicMeta';
import { EditButton } from './EditButton';
import { SheetGrid } from './SheetGrid';

const inr = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '' : formatInr(Math.round(v * 100) / 100);
const isLine = (r: PayRow | undefined) => r?.kind === 'line';
const canEdit = (r: PayRow | undefined, unlocked: boolean) => unlocked && !!r && r.kind === 'line' && r.editable;

export function PaymentsGrid({
  plan,
  side,
  schedule,
  topics,
  today,
  collect,
  isUnlocked,
  onAdd,
  onPaid,
  onSettle,
  onEdit,
  onSave,
}: {
  plan: Plan;
  side: Side;
  schedule: Scheduled[];
  topics: TopicRef[];
  today: string;
  collect: number;
  isUnlocked: boolean;
  onAdd: () => void;
  onPaid: (p: Scheduled) => void;
  onSettle: (p: Scheduled) => void;
  onEdit: (p: Scheduled) => void;
  onSave: (id: string, patch: LinePatch) => Promise<void>;
}) {
  const hx = useHinglish();

  const phone = useMediaQuery('(max-width: 48em)');
  const [working, setWorking] = useState(false);
  const rows = useMemo(() => paymentRows({ plan, side, schedule, today }), [plan, side, schedule, today]);
  const totals = useMemo(() => paymentTotals({ rows, plan, collect }), [rows, plan, collect]);
  const topicLabel = useMemo(() => new Map(topics.map((t) => [t.id, t.label])), [topics]);
  const stored = useCallback((r: PayRow) => schedule.find((x) => x.id === r.lineId), [schedule]);
  const both = side === 'both';

  const columns = useMemo((): ColDef<PayRow>[] => {
    const edit = (p: { data?: PayRow }) => canEdit(p.data, isUnlocked);
    const money = (field: keyof PayRow, header: string, extra: Partial<ColDef<PayRow>> = {}): ColDef<PayRow> => ({
      field,
      headerName: header,
      type: 'rightAligned',
      width: 130,
      cellDataType: false,
      valueFormatter: (p: ValueFormatterParams<PayRow>) =>
        p.data?.inflow && field === 'amount' ? `+${inr(-(p.value as number))}` : inr(p.value as number),
      ...extra,
    });
    const cols: ColDef<PayRow>[] = [
      {
        field: 'due_date',
        headerName: hx('Due', 'Kab dena hai'),
        width: 92,
        cellDataType: false,
        editable: edit,
        cellEditor: 'agDateStringCellEditor',
        valueFormatter: (p) => (isLine(p.data) && p.value ? shortDate(p.value as string) : ''),
        cellClassRules: { 'sheet-late': (p) => !!p.data?.late },
        tooltipValueGetter: (p) =>
          p.data?.late ? hx(`${p.data.late} day${p.data.late === 1 ? '' : 's'} overdue`, `${p.data.late} din der`) : undefined,
      },
      {
        field: 'payee',
        headerName: hx('Pay to', 'Kise dena hai'),
        pinned: 'left',
        width: phone ? 150 : 230,
        cellDataType: false,
        editable: edit,
        tooltipValueGetter: (p) => {
          const r = p.data;
          if (!r || r.kind !== 'line') return undefined;
          if (r.worked != null && Math.abs(r.worked - r.amount) > 0.5 && both)
            return hx(
              `The stored amount (${inr(r.amount)}) differs from quantity × rate (${inr(r.worked)}). Change a cell to recompute it.`,
              `Darj rakam (${inr(r.amount)}) ginti × dar (${inr(r.worked)}) se alag hai. Dobara jodne ke liye cell badlein.`,
            );
          return r.amount === 0 ? hx('Included, nothing to pay', 'Shaamil hai, kuch nahi dena') : r.payee;
        },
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
    ];
    if (working) {
      cols.push(
        {
          field: 'quantity',
          headerName: hx('Qty', 'Ginti'),
          type: 'rightAligned',
          width: 80,
          cellDataType: false,
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: 0 },
          editable: (p) => edit(p) && !p.data?.basis,
          tooltipValueGetter: (p) => (p.data?.basis ? hx('Follows the stay plan', 'Stay plan ke hisaab se') : undefined),
        },
        { field: 'unit', headerName: hx('Unit', 'Ikai'), width: 90, cellDataType: false, editable: edit },
        money('rate', hx('Rate', 'Dar'), {
          width: 110,
          editable: edit,
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: 0 },
        }),
        money('adjustment', '±', {
          width: 100,
          editable: edit,
          cellEditor: 'agNumberCellEditor',
          valueFormatter: (p) => (p.value ? inr(p.value as number) : ''),
        }),
      );
    }
    cols.push(
      money(
        'amount',
        both
          ? hx('Amount', 'Rakam')
          : hx(`${side === 'pranjal' ? 'Your' : 'Her'} share`, `${side === 'pranjal' ? 'Aapka' : 'Paridhi ka'} hissa`),
        {
          editable: (p) => edit(p) && p.data?.worked == null,
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: 0 },
          cellClassRules: {
            'sheet-inflow': (p) => !!p.data?.inflow,
            'sheet-formula': (p) => isLine(p.data) && p.data?.worked != null,
          },
          tooltipValueGetter: (p) =>
            isLine(p.data) && p.data?.worked != null ? hx('Quantity × rate ± adjustment', 'Ginti × dar ± badlaav') : undefined,
        },
      ),
    );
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
        field: 'estimate',
        headerName: hx('Estimate', 'Andaaza'),
        width: 96,
        cellDataType: false,
        editable: edit,
        cellEditor: 'agCheckboxCellEditor',
        valueGetter: (p) => (isLine(p.data) ? !!p.data?.estimate : null),
        cellRendererSelector: (p) => (isLine(p.data) ? { component: 'agCheckboxCellRenderer' } : undefined),
      },
      {
        field: 'note',
        headerName: hx('Note', 'Tippani'),
        minWidth: 200,
        flex: 1,
        cellDataType: false,
        editable: edit,
        tooltipField: 'note',
      },
      money('balance', hx('Left after', 'Baad mein bacha'), {
        headerTooltip: hx('Funds left after everything due up to then', 'Tab tak ki denadaari ke baad bache paise'),
        cellClassRules: { 'sheet-short': (p) => typeof p.value === 'number' && p.value < 0 },
      }),
    );
    if (isUnlocked) {
      cols.push({
        colId: 'actions',
        headerName: '',
        width: 170,
        sortable: false,
        cellRenderer: (p: ICellRendererParams<PayRow>) => {
          const r = p.data;
          const line = r && r.kind === 'line' && !r.inflow ? stored(r) : undefined;
          if (!line) return null;
          return (
            <Group gap={4} wrap="nowrap" h="100%" align="center">
              {line.amount === 0 ? (
                <Button size="compact-xs" variant="light" onClick={() => onSettle(line)}>
                  {hx('Mark done', 'Poora hua')}
                </Button>
              ) : (
                <Button size="compact-xs" variant="light" onClick={() => onPaid(line)}>
                  {hx('Mark paid', 'De diya')}
                </Button>
              )}
              <Button size="compact-xs" variant="subtle" onClick={() => onEdit(line)}>
                {hx('Edit', 'Badlein')}
              </Button>
            </Group>
          );
        },
      });
    }
    return cols;
  }, [hx, working, both, side, phone, isUnlocked, topics, topicLabel, stored, onPaid, onSettle, onEdit]);

  async function cellEdit(e: CellEditRequestEvent<PayRow>) {
    const r = e.data;
    const field = e.colDef.field as LineField | 'paridhi' | 'estimate' | undefined;
    if (!r || !field || !canEdit(r, isUnlocked)) return;
    const line = stored(r);
    if (!line) return;
    const key: LineField = field === 'paridhi' ? 'paridhi_amount' : field === 'estimate' ? 'is_estimate' : field;
    const res = linePatch(line, key, e.newValue);
    if ('error' in res) {
      notifications.show({ color: 'red', title: hx('Not changed', 'Nahi badla'), message: res.error });
      return;
    }
    await onSave(line.id, res.patch);
  }

  return (
    <div>
      <Group justify="space-between" mb="xs" gap="xs">
        <Switch
          size="sm"
          checked={working}
          onChange={(e) => setWorking(e.currentTarget.checked)}
          label={hx('Show quantity × rate', 'Ginti × dar dikhaayein')}
        />
        <EditButton size="sm" variant="light" onClick={onAdd}>
          {hx('Add a payment due', 'Baaki payment jodein')}
        </EditButton>
      </Group>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          {hx('Nothing left to pay.', 'Sab chuka diya.')}
        </Text>
      ) : (
        <SheetGrid<PayRow>
          rowData={rows}
          pinnedBottomRowData={totals}
          columnDefs={columns}
          defaultColDef={{ sortable: false, resizable: true, suppressHeaderMenuButton: true }}
          getRowId={(p) => p.data.rowId}
          getRowClass={(p: RowClassParams<PayRow>) =>
            p.data?.kind === 'subtotal' ? (p.data.empty ? 'sheet-subtotal sheet-empty' : 'sheet-subtotal') : undefined
          }
          onCellEditRequest={(e) => void cellEdit(e)}
        />
      )}
      <Text size="xs" c="dimmed" mt={6}>
        {isUnlocked
          ? both
            ? hx(
                'Double-click a cell to change it. Amounts worked out as quantity × rate change with those cells.',
                'Cell badalne ke liye do baar dabaayein. Ginti ya dar badalne par rakam badlegi.',
              )
            : hx(
                'Pick Together to change figures in the grid; this view splits payments into shares.',
                'Badalne ke liye Dono chunein. Abhi hisse dikh rahe hain.',
              )
          : hx('Enter the PIN to change figures in the grid.', 'Rakam badalne ke liye PIN daalein.')}
      </Text>
    </div>
  );
}
