import { supabase } from './supabase';
import { CARD_BUCKET } from './invites';

export async function loadCard(path: string, name: string): Promise<File> {
  const { data, error } = await supabase.storage.from(CARD_BUCKET).download(path);
  if (error || !data || await data.slice(0, 5).text() !== '%PDF-') throw new Error('Card unavailable');
  return new File([data], name, { type: 'application/pdf' });
}

export function downloadCard(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
