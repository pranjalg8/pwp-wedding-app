export function parseWeek(body: string) {
  let day = 0;
  const rows = [];
  for (const line of body.split('\n')) {
    const heading = line.match(/^## (\d+) Feb 2027$/);
    if (heading) {
      day = Number(heading[1]);
      continue;
    }
    if (!line.startsWith('- ')) continue;
    const [span, title, venue, source, flag, note] = line.slice(2).split(' | ');
    const [start, end] = span.split('–');
    if (
      !day ||
      !title ||
      !venue ||
      !source ||
      !(span === 'TBD' || /^\d\d:\d\d–\d\d:\d\d$/.test(span))
    )
      throw Error('Unexpected schedule format');
    rows.push({ day, start, end, title, venue, source, flag, note });
  }
  if (!rows.length) throw Error('Missing schedule');
  return rows;
}
