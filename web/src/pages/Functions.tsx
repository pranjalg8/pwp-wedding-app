import { useLanguage } from '../hooks/useLanguage';
import type { ScheduleSite } from '../lib/schedule';
import { useState } from 'react';
import { useRealtime } from '../hooks/useRealtime';
import { MealForecast, MealLink } from '../components/MealForecast';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Divider, Group, Modal, Select, SimpleGrid, Stack, Switch, Text, TagsInput, Textarea, TextInput } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { LoadError, PageSkeleton } from '../components/PageSkeleton';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { useEditMode } from '../hooks/useEditMode';
import { useGuestInvites } from '../hooks/useGuestInvites';
import { FunctionCard, type OutfitOption, type WeddingFunction } from '../components/FunctionCard';
import { FUNCTION_STATUS_LABEL, tintFor } from '../lib/schedule';
import { MealsPlan } from '../components/MealsPlan';
import { RunSheet } from '../components/RunSheet';

export type Site = ScheduleSite;
const OTHER = 'other';
const toTime = (t: string | null) => (t ? t.slice(0, 5) : '');

function Editor({ fn, sites, onClose, onSaved }: { fn: WeddingFunction; sites: Site[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useLanguage();
  const STATUS_LABEL = {
    open: t(FUNCTION_STATUS_LABEL.open, 'Baaki', 'बाकी'),
    in_progress: t(FUNCTION_STATUS_LABEL.in_progress, 'Kaam chal raha hai', 'काम चल रहा है'),
    decided: t(FUNCTION_STATUS_LABEL.decided, 'Tay ho gaya', 'तय हो गया'),
  };
  const [theme, setTheme] = useState(fn.theme ?? '');
  const [colours, setColours] = useState(fn.colours);
  const [avoid, setAvoid] = useState(fn.avoid_colours);
  const [notes, setNotes] = useState(fn.notes ?? '');
  const [status, setStatus] = useState<string>(fn.status);
  const [start, setStart] = useState(toTime(fn.start_time));
  const [end, setEnd] = useState(toTime(fn.end_time));
  const [showTime, setShowTime] = useState(fn.show_time);
  const [venue, setVenue] = useState<string>(fn.venue_site_id ?? (fn.venue_text ? OTHER : ''));
  const [venueText, setVenueText] = useState(fn.venue_text ?? '');
  const [inviteName, setInviteName] = useState(fn.invite_name ?? '');
  const [invitePart, setInvitePart] = useState(fn.invite_part ?? '');
  const [blurb, setBlurb] = useState(fn.invite_blurb ?? '');
  const [dress, setDress] = useState(fn.dress ?? '');
  const [saving, setSaving] = useState(false);
  const timeProblem =
    end && !start
      ? t('Add a start time first', 'Pehle shuru hone ka samay daalein', 'पहले शुरू होने का समय डालें')
      : start && end && end <= start && end !== '00:00'
        ? t('Ends before it starts', 'Khatm hone ka samay shuru se pehle hai', 'समाप्ति का समय शुरुआत से पहले है')
        : null;

  async function save() {
    setSaving(true);
    const { error } = await supabase
      .from('wedding_functions')
      .update({
        theme: theme || null,
        colours,
        avoid_colours: avoid,
        notes: notes || null,
        status,
        start_time: start || null,
        end_time: (start && end) || null,
        show_time: Boolean(start) && showTime,
        venue_site_id: venue && venue !== OTHER ? venue : null,
        venue_text: venue === OTHER ? venueText.trim() || null : null,
        invite_name: inviteName.trim() || null,
        invite_part: invitePart.trim() || null,
        invite_blurb: blurb.trim() || null,
        dress: dress.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', fn.id);
    setSaving(false);
    if (error) {
      notifications.show({ color: 'red', title: t('Could not save', 'Save nahi hua', 'सहेजा नहीं गया'), message: error.message });
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal opened onClose={onClose} title={fn.name} centered>
      <Stack>
        <TextInput label={t('Theme', 'Theme', 'थीम')} value={theme} onChange={(e) => setTheme(e.currentTarget.value)} />
        <TagsInput
          label={t('Colours we want', 'Pasand ke rang', 'पसंदीदा रंग')}
          description={t('Press Enter after each colour', 'Har rang ke baad Enter dabaayein', 'हर रंग के बाद एंटर दबाएँ')}
          value={colours}
          onChange={setColours}
        />
        <TagsInput label={t('Colours to avoid', 'Kaun se rang na pehnein', 'कौन से रंग न पहनें')} value={avoid} onChange={setAvoid} />
        <Textarea
          label={t('Notes', 'Zaroori baatein', 'ज़रूरी बातें')}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          minRows={3}
        />
        <Select
          label={t('Status', 'Abhi ki sthiti', 'वर्तमान स्थिति')}
          data={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
          value={status}
          onChange={(v) => v && setStatus(v)}
          allowDeselect={false}
        />
        <Divider label={t('When and where', 'Kab aur kahaan', 'कब और कहाँ')} labelPosition="left" />
        <Group grow align="flex-start">
          <TextInput type="time" label={t('Starts', 'Shuru', 'शुरू')} value={start} onChange={(e) => setStart(e.currentTarget.value)} />
          <TextInput
            type="time"
            label={t('Ends', 'Khatm', 'समाप्त')}
            value={end}
            onChange={(e) => setEnd(e.currentTarget.value)}
            error={timeProblem}
          />
        </Group>
        <Select
          label={t('Venue', 'Jagah', 'स्थान')}
          placeholder={t('Not set', 'Tay nahi hua', 'तय नहीं हुआ')}
          data={[
            ...sites.map((s) => ({ value: s.id, label: s.name })),
            { value: OTHER, label: t('Somewhere else', 'Kahin aur', 'कहीं और') },
          ]}
          value={venue || null}
          onChange={(v) => setVenue(v ?? '')}
          clearable
        />
        {venue === OTHER && (
          <TextInput
            label={t('Where', 'Kahaan', 'कहाँ')}
            placeholder={t("The bride's home", 'Dulhan ka ghar', 'दुल्हन का घर')}
            value={venueText}
            onChange={(e) => setVenueText(e.currentTarget.value)}
            maxLength={120}
          />
        )}
        {!fn.family_only && (
          <>
            <Divider label={t('On the invite site', 'Nyote ki website par', 'न्योते की वेबसाइट पर')} labelPosition="left" />
            <Switch
              label={t('Show the time on the invite', 'Nyote par samay dikhaayein', 'न्योते पर समय दिखाएँ')}
              description={
                start
                  ? t('Leave off while the time is still being discussed.', 'Samay tay hone tak band rakhein.', 'समय तय होने तक बंद रखें।')
                  : t('Add a start time first.', 'Pehle shuru hone ka samay daalein.', 'पहले शुरू होने का समय डालें।')
              }
              checked={Boolean(start) && showTime}
              disabled={!start}
              onChange={(e) => setShowTime(e.currentTarget.checked)}
            />
            <TextInput
              label={t('Name guests see', 'Mehmaanon ko dikhne waala naam', 'मेहमानों को दिखने वाला नाम')}
              placeholder={fn.name}
              value={inviteName}
              onChange={(e) => setInviteName(e.currentTarget.value)}
              maxLength={80}
            />
            <TextInput
              label={t('Part of the day', 'Din ka hissa', 'दिन का हिस्सा')}
              description={t('Shown while the time is off the invite', 'Samay ki jagah nyote par dikhega', 'समय की जगह न्योते पर दिखेगा')}
              placeholder={fn.slot === 'first_half' ? t('Daytime', 'Din', 'दिन') : t('Evening', 'Shaam', 'शाम')}
              value={invitePart}
              onChange={(e) => setInvitePart(e.currentTarget.value)}
              maxLength={40}
            />
            <Textarea
              label={t('Short line', 'Chhoti si line', 'छोटी सी पंक्ति')}
              value={blurb}
              onChange={(e) => setBlurb(e.currentTarget.value)}
              maxLength={300}
              autosize
              minRows={2}
            />
            <TextInput
              label={t('Dress code', 'Kya pehnein', 'क्या पहनें')}
              value={dress}
              onChange={(e) => setDress(e.currentTarget.value)}
              maxLength={120}
            />
          </>
        )}
        <Button onClick={save} loading={saving} disabled={Boolean(timeProblem)}>
          {t('Save', 'Save karein', 'सहेजें')}
        </Button>
      </Stack>
    </Modal>
  );
}

export function Functions() {
  const { t, lang } = useLanguage();
  const { isUnlocked } = useEditMode();
  const [params] = useSearchParams();
  const { totals } = useGuestInvites();
  const [rows, setRows] = useState<WeddingFunction[]>([]);
  const [outfits, setOutfits] = useState<OutfitOption[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [editing, setEditing] = useState<WeddingFunction | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function load() {
    const [fns, opts, siteRows] = await Promise.all([
      supabase.from('wedding_functions').select('*').order('sort_order'),
      supabase.from('task_options').select('name, status, tasks!inner(title)').ilike('tasks.title', 'Groom outfits%'),
      supabase.from('stay_sites').select('id, name, maps_query, maps_url').order('sort_order'),
    ]);
    // A failed load must not look like "no functions": keep what is on screen and say so.
    setLoadError(fns.error?.message ?? siteRows.error?.message ?? null);
    if (fns.error || siteRows.error) return;
    setRows((fns.data ?? []) as WeddingFunction[]);
    setOutfits(((opts.data ?? []) as OutfitOption[]).map((o) => ({ name: o.name, status: o.status })));
    setSites((siteRows.data ?? []) as Site[]);
    setLoaded(true);
  }

  useRealtime(['wedding_functions', 'stay_sites'], load, { immediate: true });

  if (params.get('view') === 'meals') {
    if (loadError) return <LoadError message={loadError} onRetry={() => void load()} />;
    if (!loaded) return <PageSkeleton />;
    return (
      <Stack gap="xl">
        <MealForecast events={rows} />
        <MealsPlan sites={sites} />
      </Stack>
    );
  }

  const days = [...new Set(rows.map((r) => r.event_date))];
  const venueOf = (r: WeddingFunction) => (r.venue_site_id ? sites.find((s) => s.id === r.venue_site_id)?.name : r.venue_text) ?? null;

  return (
    <Stack gap="xl">
      <PageHeader
        title={t('Function schedule', 'Kab kya hoga?', 'कब क्या होगा?')}
        action={
          <Group gap="xs">
            <Button component={Link} to="/functions/results" variant="light" color="rose" size="sm">
              {t('Results', 'Nateeje', 'नतीजे')}
            </Button>
            <Button component={Link} to="/functions/swipe" color="rose" size="sm">
              {t('Pick looks together', 'Saath mein chunein', 'साथ में चुनें')}
            </Button>
          </Group>
        }
      />
      <MealLink />
      {days.map((d) => (
        <Stack key={d} gap="sm">
          <Text fw={600} c="dimmed" size="sm">
            {new Date(d + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
            {rows
              .filter((r) => r.event_date === d)
              .map((r) => (
                <FunctionCard
                  key={r.id}
                  fn={r}
                  tint={tintFor(rows.indexOf(r))}
                  outfits={outfits}
                  detailed
                  showRsvp={!r.family_only}
                  rsvp={totals[r.event_date]}
                  site={sites.find((s) => s.id === r.venue_site_id)}
                  onEdit={isUnlocked ? () => setEditing(r) : undefined}
                />
              ))}
          </SimpleGrid>
        </Stack>
      ))}
      {loadError && <LoadError message={loadError} onRetry={() => void load()} />}
      {!loaded && !loadError && <PageSkeleton cards={3} />}
      {loaded && !loadError && rows.length === 0 && (
        <EmptyState
          icon="functions"
          title={t('No functions yet', 'Abhi koi function nahi hai', 'अभी कोई कार्यक्रम नहीं है')}
          hint={t(
            'Dates, venues and replies will appear here.',
            'Tareekh, jagah aur jawaab yahaan dikhenge.',
            'तारीख, स्थान और जवाब यहाँ दिखेंगे।',
          )}
        />
      )}
      {loaded && rows.length > 0 && (
        <RunSheet
          fns={rows}
          venueOf={(id) => {
            const r = rows.find((x) => x.id === id);
            return r ? venueOf(r) : null;
          }}
        />
      )}
      {loaded && <MealsPlan sites={sites} />}
      {isUnlocked && editing && <Editor key={editing.id} fn={editing} sites={sites} onClose={() => setEditing(null)} onSaved={load} />}
    </Stack>
  );
}
