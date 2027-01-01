import { PDFDocument, PDFName, PDFString, PDFDict, PDFHexString } from 'pdf-lib';
import type { Lang } from './invites';
import { guestLinks, guestName, type Edition } from './pranjal';

// Browser shaping handles Hindi conjuncts. Only the greeting is rasterized.
function greeting(name: string, lang: Lang) {
  const canvas = document.createElement('canvas');
  canvas.width = 1310;
  canvas.height = 185;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#75143a';
  const text = (lang === 'hi' ? 'प्रिय ' : 'Dear ') + name;
  const max = 1280;
  ctx.font = '600 82px Georgia, "Kohinoor Devanagari", serif';
  if (ctx.measureText(text).width <= max) {
    ctx.fillText(text, 655, 97);
  } else {
    ctx.font = '600 65px Georgia, "Kohinoor Devanagari", serif';
    const parts = Array.from(new Intl.Segmenter(lang).segment(text), v => v.segment);
    const mid = parts.length / 2;
    const breaks = parts.map((v, i) => v === ' ' ? i : -1).filter(i => Math.abs(i - mid) < mid * 0.45);
    const split = breaks.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? Math.ceil(mid);
    ctx.fillText(parts.slice(0, split).join('').trim(), 655, 57, max);
    ctx.fillText(parts.slice(split).join('').trim(), 655, 138, max);
  }
  return canvas.toDataURL('image/png');
}

export async function namedCard(file: File, kind: Edition, lang: Lang, input: string) {
  const name = guestName(input);
  if (!name) return file;
  const { base, invite, reply } = guestLinks(kind, lang, name);
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const cover = doc.getPage(0);
  const label = await doc.embedPng(greeting(name, lang));
  const { width, height } = cover.getSize();
  // Leave space below the taller Devanagari lettering and above the painted birds.
  const labelHeight = lang === 'hi' ? 29 : 37;
  cover.drawImage(label, { x: (width - 262) / 2, y: height - 418, width: 262, height: labelHeight });
  // Only replace the cover and the matching RSVP actions. Keep map and other links intact.
  const changed = new Set<string>();
  for (const page of doc.getPages()) {
    for (const ref of page.node.Annots()?.asArray() ?? []) {
      const action = doc.context.lookup(ref, PDFDict).lookupMaybe(PDFName.of('A'), PDFDict);
      const uri = action?.lookup(PDFName.of('URI'));
      if (!action || !(uri instanceof PDFString || uri instanceof PDFHexString)) continue;
      const old = uri.decodeText();
      const next = old === base ? invite : old === guestLinks(kind, lang).reply ? reply : '';
      if (next) {
        action.set(PDFName.of('URI'), PDFString.of(next));
        changed.add(next);
      }
    }
  }
  if (changed.size !== 2) throw new Error('Check the invitation and RSVP destinations');
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], file.name.replace('.pdf', '-Personal.pdf'), { type: 'application/pdf' });
}
