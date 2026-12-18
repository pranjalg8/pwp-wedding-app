// A spreadsheet-style table for the Budget page, built on AG Grid Community (free, MIT). Only the modules the budget
// grids use are loaded, and the grid takes its colours and font from the app's theme, light or dark.
import { useMemo } from 'react';
import { useComputedColorScheme } from '@mantine/core';
import { AgGridProvider, AgGridReact, type AgGridReactProps } from 'ag-grid-react';
import {
  CellStyleModule,
  CheckboxEditorModule,
  ClientSideRowModelModule,
  ClientSideRowModelApiModule,
  DateEditorModule,
  NumberEditorModule,
  PinnedRowModule,
  RowStyleModule,
  SelectEditorModule,
  TextEditorModule,
  TooltipModule,
  ValidationModule,
  colorSchemeDark,
  colorSchemeLight,
  themeQuartz,
  type Module,
} from 'ag-grid-community';

const MODULES: Module[] = [
  ClientSideRowModelModule,
  ClientSideRowModelApiModule,
  PinnedRowModule,
  TextEditorModule,
  NumberEditorModule,
  DateEditorModule,
  SelectEditorModule,
  CheckboxEditorModule,
  CellStyleModule,
  RowStyleModule,
  TooltipModule,
  // Warnings about a wrong grid option, in development only.
  ...(import.meta.env.DEV ? [ValidationModule] : []),
];

const base = {
  fontFamily: 'inherit',
  fontSize: 14,
  accentColor: '#b03a68', // the app's rose
  borderRadius: 8,
  wrapperBorderRadius: 8,
  headerFontWeight: 600,
  rowHeight: 40,
  headerHeight: 40,
  cellHorizontalPadding: 10,
};
const LIGHT = themeQuartz.withPart(colorSchemeLight).withParams({ ...base, backgroundColor: '#ffffff', headerBackgroundColor: '#faf6f7', oddRowBackgroundColor: '#ffffff' });
const DARK = themeQuartz.withPart(colorSchemeDark).withParams({ ...base, backgroundColor: '#242424', headerBackgroundColor: '#2e2e2e', oddRowBackgroundColor: '#242424' });

export function SheetGrid<T>(props: AgGridReactProps<T>) {
  const scheme = useComputedColorScheme('light');
  const theme = useMemo(() => (scheme === 'dark' ? DARK : LIGHT), [scheme]);
  return (
    <AgGridProvider modules={MODULES}>
      <div className="sheet-grid">
        <AgGridReact<T>
          theme={theme}
          domLayout="autoHeight"
          readOnlyEdit
          singleClickEdit={false}
          stopEditingWhenCellsLoseFocus
          enterNavigatesVerticallyAfterEdit
          suppressMovableColumns
          tooltipShowDelay={300}
          {...props}
        />
      </div>
    </AgGridProvider>
  );
}
