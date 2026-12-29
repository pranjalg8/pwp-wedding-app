import { useState, useCallback, useRef, useEffect } from 'react';
import type { CheckinWrite } from '../lib/checkinQueue';
import { fetchAll } from '../lib/fetchAll';
import { supabase } from '../lib/supabase';
import { useEditMode } from './useEditMode';
import { useProfile } from './useProfile';
import { useLanguage } from './useLanguage';
import { useRealtime } from './useRealtime';

export type Checkin = CheckinWrite & { checked_at: string; actor: string | null; revision: number };
export type PendingCheckin = CheckinWrite & { expected_revision: number | null };

function same(a: CheckinWrite, b: CheckinWrite) {
  return a.guest_id === b.guest_id && a.event_date === b.event_date;
}

function readPending(key: string) {
  try {
    const items = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (
      Array.isArray(items) &&
      items.every(
        (x) =>
          x &&
          typeof x.guest_id === 'string' &&
          typeof x.event_date === 'string' &&
          Number.isInteger(x.people) &&
          x.people >= 0 &&
          x.people <= 999 &&
          (x.expected_revision === null || Number.isInteger(x.expected_revision)),
      )
    )
      return { key, items: items as PendingCheckin[], failed: false };
  } catch {
    /* Storage blocked. Keep unsent counts in memory and show a warning. */
  }
  return { key, items: [] as PendingCheckin[], failed: true };
}

export function useCheckins() {
  const { profile } = useProfile();
  const { isUnlocked } = useEditMode();
  const { t } = useLanguage();
  const key = profile ? 'pwp-checkin-pending:' + profile.id : '';
  const [pending, setPending] = useState(() => readPending(key));
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const sequence = useRef(0);
  const unlocked = useRef('');
  useEffect(() => {
    unlocked.current = isUnlocked ? key : '';
    return () => {
      unlocked.current = '';
    };
  }, [key, isUnlocked]);

  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key) setPending(readPending(key));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);
  if (pending.key !== key) setPending(readPending(key));
  const queued = pending.key === key ? pending.items : [];
  const storageError = pending.failed
    ? t(
        'Device storage unavailable. Keep this page open until all counts are saved.',
        'Phone par save nahi hua. Sab save hone tak page khula rakhein.',
        'फ़ोन पर सेव नहीं हुआ। सभी गिनतियाँ सेव होने तक पेज खुला रखें।',
      )
    : null;

  const load = useCallback(async (active: () => boolean) => {
    const ticket = ++sequence.current;
    try {
      const { data, error } = await fetchAll((from, to) =>
        supabase.from('guest_checkins').select('guest_id,event_date,people,checked_at,actor,revision').order('id').range(from, to),
      );
      if (!active() || ticket !== sequence.current) return;
      if (!error) setCheckins((data ?? []) as Checkin[]);
      setFailed(!!error);
      setLoaded(true);
    } catch {
      if (active() && ticket === sequence.current) {
        setFailed(true);
        setLoaded(true);
      }
    }
  }, []);
  useRealtime(['guest_checkins'], load, { immediate: true });
  const reload = useCallback(() => load(() => true), [load]);
  const loadError = failed
    ? t('Could not refresh arrivals. Try again.', 'Check-in nahi dikhe. Dobara koshish karein.', 'चेक-इन नहीं दिखे। दोबारा कोशिश करें।')
    : null;

  // Never replay in the background. Keep the original revision even after reconnect.
  function updateQueue(item: PendingCheckin, add: boolean) {
    const disk = readPending(key);
    const current = pending.failed || disk.failed ? queued : disk.items;
    const items = current.filter(
      (x) => !same(x, item) || (!add && (x.people !== item.people || x.expected_revision !== item.expected_revision)),
    );
    if (add) items.push(item);
    try {
      localStorage.setItem(key, JSON.stringify(items));
      setPending({ key, items, failed: false });
      return true;
    } catch {
      setPending({ key, items: add ? items : current, failed: true });
      return false;
    }
  }
  function dismiss(item: PendingCheckin) {
    if (!key || unlocked.current !== key) return t('Unlock editing to continue.', 'Pehle PIN daalein.', 'पहले पिन डालें।');
    if (busy.current) return t('Please wait.', 'Thoda rukein.', 'थोड़ा रुकें।');
    if (!updateQueue(item, false)) return t('Could not remove the local copy.', 'Phone se nahi hata.', 'फ़ोन से नहीं हटा।');
    return null;
  }

  async function submit(item: PendingCheckin, retrying: boolean): Promise<string | null> {
    if (!key || unlocked.current !== key) return t('Unlock editing to continue.', 'Pehle PIN daalein.', 'पहले पिन डालें।');
    if (busy.current) return t('Please wait.', 'Thoda rukein.', 'थोड़ा रुकें।');
    if (!retrying && queued.some((x) => same(x, item)))
      return t('Review the pending count first.', 'Pehle pending ginti dekhein.', 'पहले बाकी गिनती देखें।');
    busy.current = true;
    setSaving(true);
    const offline = () => {
      if (!retrying && !updateQueue(item, true))
        return t(
          'Only held on this page. Stay here and retry when connected.',
          'Sirf is page par hai. Yahin rukkar internet aane par dobara koshish karein.',
          'केवल इस पेज पर है। यहीं रुकें और इंटरनेट आने पर दोबारा कोशिश करें।',
        );
      return t(
        'Not confirmed. Retry the pending count when connected.',
        'Save confirm nahi hua. Internet aane par phir koshish karein.',
        'सेव की पुष्टि नहीं हुई। इंटरनेट आने पर दोबारा कोशिश करें।',
      );
    };
    try {
      if (navigator.onLine === false) return offline();
      const { error, status, data } = await supabase.rpc('save_checkin', {
        p_guest_id: item.guest_id,
        p_event_date: item.event_date,
        p_people: item.people,
        p_expected_revision: item.expected_revision,
      });
      if (error) {
        if (status === 0 || status >= 500 || status === 408 || status === 429) return offline();
        if (error.code === 'P0001') {
          await reload();
          return t(
            'This count changed. Review the latest count before editing.',
            'Ginti badal gayi. Pehle nayi ginti dekhein.',
            'गिनती बदल गई। पहले नई गिनती देखें।',
          );
        }
        return t(
          'Could not save. Check the date, count and access.',
          'Save nahi hua. Tareekh, ginti aur access dekhein.',
          'सेव नहीं हुआ। तारीख़, गिनती और अनुमति जाँचें।',
        );
      }
      const row: Checkin = Array.isArray(data) ? data[0] : data;
      if (!row || !same(row, item) || row.people !== item.people || !Number.isInteger(row.revision)) return offline();
      if (retrying) updateQueue(item, false);
      setCheckins((rows) =>
        rows.some((x) => same(x, row) && x.revision > row.revision) ? rows : [...rows.filter((x) => !same(x, row)), row],
      );
      await reload();
      return null;
    } catch {
      return offline();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function save(write: CheckinWrite, existing: Checkin | null) {
    const { guest_id, event_date, people } = write;
    return submit({ guest_id, event_date, people, expected_revision: existing?.revision ?? null }, false);
  }
  return {
    checkins,
    loaded,
    loadError,
    reload,
    saving,
    save,
    queued,
    retry: (item: PendingCheckin) => submit(item, true),
    dismiss,
    storageError,
  };
}
