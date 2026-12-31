// By area as one spreadsheet: the total, each header (Gold, Wedding, Post-wedding), its areas and, opened, the
// payments in an area. A header's figures are the sum of its areas, and the total is the sum of the headers; the
// contingency buffer is listed after the total because it is kept outside the budget. In edit mode a budget cell can be
// changed in place: an area's budget in Together, and his budget for each header in Pranjal's view.
import { useMemo, useState } from 'react';
import { Button, Group, Text, UnstyledButton } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import type { CellEditRequestEvent, ColDef, ICellRendererParams, RowClassParams } from 'ag-grid-community';
import { shortDate, type AreaRow, type Side, type TopicRef } from '../lib/budgetPlan';
import type { Tree } from '../lib/budgetTree';
import { HEADER_FIELD, areaGridRows, areaKeys, parseBudget, type AreaGridRow } from '../lib/budgetGrid';
import { formatInr } from '../lib/topicMeta';
import { EditButton } from './EditButton';
import { Icon } from './Icon';
import { SheetGrid } from './SheetGrid';

const inr = (v: number | null | undefined) => (v === null || v === undefined ? '' : formatInr(Math.round(v)));
const START = ['wedding/hotels', 'total', 'gold', 'wedding', 'post_wedding', 'buffer'];

export function AreasGrid({
  tree,
  topics,
  areas,
  side,
  isUnlocked,
  onEditBudgets,
  onSaveArea,
  onSaveHeader,
}: {
  tree: Tree;
  topics: TopicRef[];
  areas: AreaRow[];
  side: Side;
  isUnlocked: boolean;
  onEditBudgets: () => void;
  onSaveArea: (topicId: string, allocation: number | null) => Promise<void>;
  onSaveHeader: (field: (typeof HEADER_FIELD)[keyof typeof HEADER_FIELD], value: number | null) => Promise<void>;
}) {
  // Headers start open and areas closed, so the first view is the roll-up of each header.
  const [open, setOpen] = useState<Set<string>>(() => new Set(START));
  const rows = useMemo(() => areaGridRows({ tree, topics, areas, side, open }), [tree, topics, areas, side, open]);
  const toggle = (key: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const allOpen = areaKeys(tree, rows).every((k) => open.has(k));

  const columns = useMemo((): ColDef<AreaGridRow>[] => {
    const money = (field: keyof AreaGridRow, header: string, extra: Partial<ColDef<AreaGridRow>> = {}): ColDef<AreaGridRow> => ({
      field,
      headerName: header,
      type: 'rightAligned',
      width: 140,
      cellDataType: false,
      valueFormatter: (p) => (p.data?.kind === 'label' ? '' : inr(p.value as number | null)),
      ...extra,
    });
    const cols: ColDef<AreaGridRow>[] = [
      {
        field: 'label',
        headerName: side === 'both' ? 'Area' : 'Header and area',
        pinned: 'left',
        minWidth: 220,
        flex: 1,
        cellDataType: false,
        cellRenderer: (p: ICellRendererParams<AreaGridRow>) => {
          const r = p.data;
          if (!r) return null;
          const pad = r.depth * 16;
          const text = r.kind === 'line' ? `${shortDate(r.date ?? '')}  ${r.label}${r.lineKind === 'paid' ? ' (paid)' : ''}` : r.label;
          return r.canOpen ? (
            <UnstyledButton onClick={() => toggle(r.rowId)} style={{ paddingLeft: pad, display: 'flex', alignItems: 'center', gap: 4, height: '100%' }} aria-expanded={r.open}>
              <span className="twist" data-open={r.open || undefined}><Icon name="down" size={14} /></span>
              <span>{text}</span>
            </UnstyledButton>
          ) : (
            <span style={{ paddingLeft: pad + 18 }}>{text}</span>
          );
        },
        tooltipValueGetter: (p) => p.data?.note ?? undefined,
      },
    ];
    if (side !== 'paridhi')
      cols.push(
        money('budget', 'Budget', {
          editable: (p) => isUnlocked && !!p.data?.budgetEditable,
          cellEditor: 'agNumberCellEditor',
          cellEditorParams: { min: 0 },
          cellClassRules: { 'sheet-formula': (p) => p.data?.kind === 'total' || (side === 'both' && p.data?.kind === 'header'), 'sheet-muted': (p) => p.value === null && (p.data?.kind === 'area' || p.data?.kind === 'header') },
          valueFormatter: (p) => (p.value === null ? (p.data?.budgetEditable ? 'Not set' : '') : inr(p.value as number)),
          tooltipValueGetter: (p) => (p.data?.kind === 'total' ? 'Sum of the headers' : side === 'both' && p.data?.kind === 'header' ? 'Sum of its areas' : undefined),
        }),
      );
    cols.push(
      money('paid', 'Paid'),
      money('pending', 'Still to pay', { cellClassRules: { 'sheet-estimate': (p) => !!p.data?.estimate && (p.data?.pending ?? 0) > 0 }, tooltipValueGetter: (p) => (p.data?.estimate && (p.data?.pending ?? 0) > 0 ? 'Includes estimates' : undefined) }),
      money('used', 'Paid + to pay', { cellClassRules: { 'sheet-formula': (p) => p.data?.kind !== 'label' } }),
    );
    if (side !== 'paridhi')
      cols.push(
        money('left', 'Left', {
          cellClassRules: { 'sheet-short': (p) => typeof p.value === 'number' && p.value < 0, 'sheet-formula': (p) => p.value !== null },
          valueFormatter: (p) => (p.value === null || p.value === undefined ? '' : (p.value as number) < 0 ? `${inr(-(p.value as number))} over` : inr(p.value as number)),
          tooltipValueGetter: (p) => (p.value !== null && p.value !== undefined ? 'Budget less paid and still to pay' : undefined),
        }),
      );
    if (side === 'both') cols.push({ field: 'note', headerName: 'Quotes', minWidth: 220, flex: 1, cellDataType: false, tooltipField: 'note', cellClass: 'sheet-note' });
    return cols;
  }, [side, isUnlocked]);

  async function cellEdit(e: CellEditRequestEvent<AreaGridRow>) {
    const r = e.data;
    if (!r?.budgetEditable || !isUnlocked) return;
    const res = parseBudget(e.newValue);
    if ('error' in res) {
      notifications.show({ color: 'red', title: 'Not changed', message: res.error });
      return;
    }
    if (r.budgetEditable === 'area' && r.topicId) await onSaveArea(r.topicId, res.value);
    else if (r.budgetEditable === 'header' && r.group && r.group !== 'buffer') await onSaveHeader(HEADER_FIELD[r.group], res.value);
  }

  return (
    <div>
      <Group justify="space-between" mb="xs" gap="xs">
        <Button size="compact-sm" variant="subtle" onClick={() => setOpen(allOpen ? new Set(START) : new Set(areaKeys(tree, rows)))}>
          {allOpen ? 'Show headers only' : 'Open every area'}
        </Button>
        {side === 'both' && (
          <EditButton size="sm" variant="light" onClick={onEditBudgets}>
            Set area budgets
          </EditButton>
        )}
      </Group>
      <SheetGrid<AreaGridRow>
        rowData={rows}
        columnDefs={columns}
        defaultColDef={{ sortable: false, resizable: true, suppressHeaderMenuButton: true }}
        getRowId={(p) => p.data.rowId}
        getRowClass={(p: RowClassParams<AreaGridRow>) => (p.data ? `sheet-${p.data.kind}` : undefined)}
        onCellEditRequest={(e) => void cellEdit(e)}
      />
      <Text size="xs" c="dimmed" mt={6}>
        {side === 'paridhi'
          ? 'Her share of what is paid and still to pay in each area. Budgets are for the wedding as a whole, so they show in Together.'
          : isUnlocked
            ? side === 'both'
              ? 'Double-click an area’s budget to change it; the header and total budgets add up from the areas.'
              : 'Double-click a header’s budget to change your budget for it; the total adds them up.'
            : 'Enter the PIN to change the budgets in the grid.'}
      </Text>
    </div>
  );
}
