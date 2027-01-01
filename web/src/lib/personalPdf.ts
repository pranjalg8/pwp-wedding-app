import { PDFDocument, PDFName, PDFString, PDFDict, PDFHexString } from 'pdf-lib';
import type { Lang } from './invites';
import { guestLinks, guestName, type Edition } from './pranjal';

// Browser shaping handles Hindi conjuncts. Only the greeting is rasterized.
function greeting(name: string, lang: Lang) {
  const canvas = document.createElement('canvas');
  canvas.width = 1450;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9c4';
  const text = (lang === 'hi' ? 'प्रिय ' : 'Dear ') + name.replace(/[,،，]$/, '') + ',';
  const max = 1420;
  ctx.font = '600 82px Georgia, "Kohinoor Devanagari", serif';
  if (ctx.measureText(text).width <= max) {
    ctx.fillText(text, 725, 110);
  } else {
    ctx.font = '600 65px Georgia, "Kohinoor Devanagari", serif';
    const parts = Array.from(new Intl.Segmenter(lang).segment(text), v => v.segment);
    const mid = parts.length / 2;
    const breaks = parts.map((v, i) => v === ' ' ? i : -1).filter(i => Math.abs(i - mid) < mid * 0.45);
    const split = breaks.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? Math.ceil(mid);
    ctx.fillText(parts.slice(0, split).join('').trim(), 725, 61, max);
    ctx.fillText(parts.slice(split).join('').trim(), 725, 159, max);
  }
  return canvas.toDataURL('image/png');
}

export async function namedCard(file: File, kind: Edition, lang: Lang, input: string) {
  const name = guestName(input);
  if (!name) return file;
  const { base, invite, reply } = guestLinks(kind, lang, name);
  const doc = await PDFDocument.load(await file.arrayBuffer());
  // Page two addresses the guests. Keep the cover exclusively for the couple.
  const page = doc.getPage(1);
  const { width, height } = page.getSize();
  const resources = page.node.Resources()?.clone(doc.context);
  const key = PDFName.of('XObject');
  const objects = resources?.lookupMaybe(key, PDFDict)?.clone(doc.context);
  const entries = objects?.entries().filter(([id]) => objects.has(id));
  if (!resources || !objects || entries?.length !== 1 ||
      Math.abs(width - 351) > 1 || height !== 624) throw new Error('Check the invitation layout');

  // These six templates paint one 161-point monogram on the invitation panel.
  // Scale it around its top centre, preserving the original image and page links.
  const [id, ref] = entries[0];
  const mark = doc.context.lookup(ref);
  if (!mark || !('dict' in mark) || !(mark.dict instanceof PDFDict) ||
      mark.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image') ||
      String(mark.dict.get(PDFName.of('Width'))) !== '805') throw new Error('Check the monogram');
  const frame = doc.context.flateStream('q 0.7 0 0 0.7 0.15 0.3 cm /Mark Do Q', {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], Resources: { XObject: { Mark: ref } },
  });
  objects.set(id, doc.context.register(frame));
  resources.set(key, objects);
  page.node.set(PDFName.of('Resources'), resources);
  const label = await doc.embedPng(greeting(name, lang));
  page.drawImage(label, { x: (width - 290) / 2, y: height - (lang === 'hi' ? 209 : 192), width: 290, height: 44 });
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
