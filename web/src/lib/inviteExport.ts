// Exports are made from the visible, sorted tracker rows. Cells are strings, never formulas.
export type InviteExportRow = {
  name: string; side: string; group: string; people: number; owner: string; status: string;
  card: string; days: string; lastSent: string; channel: string; note: string;
};
export const inviteExportColumns: { key: keyof InviteExportRow; title: string; width: number }[] = [
  { key: 'name', title: 'Household', width: 28 }, { key: 'side', title: 'Side', width: 14 },
  { key: 'group', title: 'Group', width: 20 }, { key: 'people', title: 'People', width: 10 },
  { key: 'owner', title: 'Handled by', width: 16 }, { key: 'status', title: 'Status', width: 20 },
  { key: 'card', title: 'Invitation', width: 22 }, { key: 'days', title: 'Day responses', width: 42 },
  { key: 'lastSent', title: 'Last sent', width: 20 }, { key: 'channel', title: 'Channel', width: 16 },
  { key: 'note', title: 'Invitation note', width: 40 },
];
function safeCsv(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[\s]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}
export function inviteCsv(rows: InviteExportRow[]): string {
  return '\ufeff' + [inviteExportColumns.map((c) => c.title), ...rows.map((r) => inviteExportColumns.map((c) => r[c.key]))]
    .map((row) => row.map(safeCsv).join(',')).join('\r\n');
}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function downloadInviteCsv(rows: InviteExportRow[]) {
  download(new Blob([inviteCsv(rows)], { type: 'text/csv;charset=utf-8' }), 'invitation-tracker.csv');
}
export async function downloadInviteXlsx(rows: InviteExportRow[]) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook(), sheet = book.addWorksheet('Invitations', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = inviteExportColumns.map((c) => ({ header: c.title, key: c.key, width: c.width }));
  rows.forEach((r) => sheet.addRow(r));
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = { from: 'A1', to: `K${rows.length + 1}` };
  const buffer = await book.xlsx.writeBuffer();
  download(new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'invitation-tracker.xlsx');
}
