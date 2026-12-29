// A spreadsheet-style table for the Budget page, built on AG Grid Community (free, MIT). Only the modules the budget
// grids use are loaded, and the grid takes its colours and font from the app's theme, light or dark.
import { useLanguage } from '../hooks/useLanguage';
import { useMemo } from 'react';
import { useComputedColorScheme } from '@mantine/core';
import { AgGridProvider, AgGridReact, type AgGridReactProps } from 'ag-grid-react';
import {
  CellStyleModule,
  CheckboxEditorModule,
  ClientSideRowModelModule,
  ClientSideRowModelApiModule,
  LocaleModule,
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
  LocaleModule,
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
const LIGHT = themeQuartz
  .withPart(colorSchemeLight)
  .withParams({ ...base, backgroundColor: '#ffffff', headerBackgroundColor: '#faf6f7', oddRowBackgroundColor: '#ffffff' });
const DARK = themeQuartz
  .withPart(colorSchemeDark)
  .withParams({ ...base, backgroundColor: '#242424', headerBackgroundColor: '#2e2e2e', oddRowBackgroundColor: '#242424' });

export function SheetGrid<T>(props: AgGridReactProps<T>) {
  const { lang, size } = useLanguage();
  const scheme = useComputedColorScheme('light');
  const theme = useMemo(() => {
    const fontSize = { normal: 15, large: 17, extra: 19 }[size];
    return (scheme === 'dark' ? DARK : LIGHT).withParams({ fontSize, rowHeight: fontSize + 33, headerHeight: fontSize + 33 });
  }, [scheme, size]);
  return (
    <AgGridProvider modules={MODULES}>
      <div className="sheet-grid">
        <AgGridReact<T>
          theme={theme}
          key={lang}
          localeText={lang === 'hinglish' ? roman : undefined}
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

// AG Grid's locale is an initial setting, so switching languages recreates the grid.
const roman = {
  noRowsToShow: 'Abhi koi entry nahi hai',
  loadingOoo: 'Khul raha hai…',
  ariaSortAscending: 'Chhote se bade kram mein',
  ariaSortDescending: 'Bade se chhote kram mein',
  ariaSortNone: 'Kram tay nahi',
  ariaSortableColumn: 'Kram badalne ke liye Enter dabaayein',
  ariaColumnSelectAll: 'Sab chunein',
  ariaRowSelect: 'Yeh row chunne ke liye Space dabaayein',
  ariaRowDeselect: 'Is row ka chunaav hataane ke liye Space dabaayein',
  ariaInputEditor: 'Badlaav karein',
  ariaDropDownList: 'List kholein',
  ariaLabelSelectField: 'Chunein',
  ariaLabelColumn: 'Column',
  ariaLabelRow: 'Row',
};
