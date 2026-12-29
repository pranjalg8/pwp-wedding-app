import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAll } from '../lib/fetchAll';
import { supabase } from '../lib/supabase';
import { useEditMode } from './useEditMode';
import { useLanguage } from './useLanguage';
import { useProfile } from './useProfile';
import { useRealtime } from './useRealtime';

export type FamilyActionInput = {
  kind: 'task' | 'outfit';
  person: string;
  title: string;
  function_id: string | null;
  notes: string | null;
  done: boolean;
};

export type FamilyAction = FamilyActionInput & { id: string; updated_at: string };

// The shared list is intentionally independent of the couple's tasks and options.
export function useFamilyActions() {
  const { t } = useLanguage();
  const { isUnlocked } = useEditMode();
  const { profile } = useProfile();
  const [actions, setActions] = useState<FamilyAction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  // A confirmation dialog can outlive the edit session, or a PIN prompt can
  // call a handler from a render before the user unlocked the planner.
  const unlocked = useRef(isUnlocked);
  useEffect(() => {
    unlocked.current = isUnlocked;
    return () => {
      unlocked.current = false;
    };
  }, [isUnlocked]);

  const load = useCallback(async (active: () => boolean) => {
    const ticket = ++sequence.current;
    try {
      const { data, error } = await fetchAll((from, to) =>
        supabase.from('family_actions').select('id,kind,person,title,function_id,notes,done,updated_at').order('id').range(from, to),
      );
      if (!active() || sequence.current !== ticket) return;
      if (!error) setActions((data ?? []) as FamilyAction[]);
      setFailed(!!error);
      setLoaded(true);
    } catch {
      if (!active() || sequence.current !== ticket) return;
      setFailed(true);
      setLoaded(true);
    }
  }, []);
  useRealtime(['family_actions'], load, { immediate: true });
  const reload = useCallback(() => load(() => true), [load]);
  const loadError = failed
    ? t(
        'Could not load the family list. Try again.',
        'Family ki list nahi mili. Phir koshish karein.',
        'परिवार की सूची नहीं मिली। फिर कोशिश करें।',
      )
    : null;

  async function write(input: FamilyActionInput | null, existing?: FamilyAction | null): Promise<string | null> {
    if (!unlocked.current) return t('Unlock editing to continue.', 'Pehle PIN daalein.', 'पहले पिन डालें।');
    if (!input && (!existing || profile?.role !== 'couple')) {
      return t('Only the couple can delete items.', 'Sirf couple hata sakte hain.', 'केवल दूल्हा-दुल्हन हटा सकते हैं।');
    }
    // Whitelist editable fields even when the caller spreads a full stored row.
    const values = input && {
      kind: input.kind,
      title: input.title.trim(),
      person: input.person.trim(),
      function_id: input.function_id || null,
      notes: input.notes?.trim() || null,
      done: input.done,
    };
    if (values && (!values.person || !values.title)) {
      return t('Enter a name and title.', 'Naam aur kaam likhein.', 'नाम और काम लिखें।');
    }
    const failedWrite = t(
      'Could not confirm the change. Refresh before retrying.',
      'Badlaav ki pushti nahi hui. Pehle refresh karein.',
      'बदलाव की पुष्टि नहीं हुई। दोबारा कोशिश से पहले पेज फिर खोलें।',
    );
    try {
      const table = supabase.from('family_actions');
      const query = existing
        ? (values ? table.update(values) : table.delete()).eq('id', existing.id).eq('updated_at', existing.updated_at)
        : table.insert(values!);
      const { data, error } = await query.select('id').single();
      if (error?.code === 'PGRST116') {
        await reload();
        return t(
          'This item changed. Reopen it to see the latest version.',
          'Badlaav hua hai. Dobara kholein.',
          'जानकारी बदल गई है। फिर से खोलें।',
        );
      }
      if (error || !data) return failedWrite;
      await reload();
      return null;
    } catch {
      return failedWrite;
    }
  }

  return {
    actions,
    loaded,
    loadError,
    reload,
    save: (input: FamilyActionInput, existing?: FamilyAction | null) => write(input, existing),
    remove: (existing: FamilyAction) => write(null, existing),
  };
}
