import { useCallback, useRef, useState } from 'react';
import type { Guest } from '../components/GuestEditor';
import type { GuestContact } from '../components/HouseholdList';
import type { Invite } from '../lib/rsvp';
import { fetchAll } from '../lib/fetchAll';
import { supabase } from '../lib/supabase';
import { useRealtime } from './useRealtime';

type Roster = { guests: Guest[]; invites: Invite[]; contacts: GuestContact[] };

export function useCheckinRoster() {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const seq = useRef(0);
  const load = useCallback(async (active: () => boolean = () => true) => {
    const id = ++seq.current;
    const [g, i, c] = await Promise.all([
      fetchAll((a, b) => supabase.from('guests').select('*').order('id').range(a, b)),
      fetchAll((a, b) =>
        supabase.from('guest_rsvps').select('id, guest_id, event_date, coming, maybe, declined, part').order('id').range(a, b),
      ),
      fetchAll((a, b) => supabase.from('guest_contacts').select('id, guest_id, person, kind, value, rank').order('id').range(a, b)),
    ]);
    if (!active() || seq.current !== id) return;
    const error = g.error || i.error || c.error;
    setLoadError(error?.message ?? null);
    if (!error) setRoster({ guests: g.data as Guest[], invites: i.data as Invite[], contacts: c.data as GuestContact[] });
  }, []);
  const reload = useCallback(() => load(), [load]);
  useRealtime(['guests', 'guest_rsvps', 'guest_contacts'], load, { immediate: true });
  return {
    guests: roster?.guests ?? [],
    invites: roster?.invites ?? [],
    contacts: roster?.contacts ?? [],
    loaded: !!roster,
    loadError,
    reload,
  };
}
