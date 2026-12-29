import { useCallback, useRef, useState } from 'react';
import { fetchAll } from '../lib/fetchAll';
import { supabase } from '../lib/supabase';
import type { Journey, Pickup } from '../lib/transport';
import { useRealtime } from './useRealtime';

type Travel = { pickups: Pickup[]; journeys: Journey[] };

// Load both sources as one snapshot. A missing journeys table must not silently
// resurrect an older driver after the family has arranged separate journeys.
export function useLookupTravel() {
  const [travel, setTravel] = useState<Travel | null>(null);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const reload = useCallback(async (active: () => boolean = () => true) => {
    const id = ++sequence.current;
    const [p, j] = await Promise.all([
      fetchAll((from, to) => supabase.from('guest_pickups').select('*').order('guest_id').range(from, to)),
      fetchAll((from, to) => supabase.from('guest_journeys').select('*').eq('cancelled', false).order('id').range(from, to)),
    ]);
    if (!active() || sequence.current !== id) return;
    const error = !!(p.error || j.error);
    setFailed(error);
    setTravel(error ? null : { pickups: (p.data || []) as Pickup[], journeys: (j.data || []) as Journey[] });
  }, []);
  useRealtime(['guest_pickups', 'guest_journeys'], reload, { immediate: true });
  return { travel, failed, reload };
}
