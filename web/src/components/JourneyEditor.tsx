import { useState } from 'react';
import { Alert, Button, Checkbox, Modal, Select, SimpleGrid, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useLanguage } from '../hooks/useLanguage';
import { supabase } from '../lib/supabase';
import { activeJourneys, MODE_LABEL, type Journey, type TransportGuest, type PickupMode } from '../lib/transport';
import { confirmDanger } from '../lib/confirm';

export type JourneyEdit = { guest: TransportGuest; direction: Journey['direction']; row?: Journey };

export function JourneyEditor({
  edit,
  journeys,
  close,
  saved,
}: {
  edit: JourneyEdit;
  journeys: Journey[];
  close: () => void;
  saved: () => void;
}) {
  const { guest, direction, row } = edit;
  const { t } = useLanguage();
  const arrival = direction === 'arrival';
  const others = activeJourneys(journeys, guest.id, direction).filter((j) => j.id !== row?.id);
  const available = guest.persons - others.reduce((n, j) => n + j.passengers, 0);
  const [name, setName] = useState(row?.group_name ?? '');
  const [count, setCount] = useState(String(row?.passengers ?? Math.max(1, available)));
  const [day, setDay] = useState(row?.journey_date ?? (arrival ? guest.arrive_on : guest.leave_on) ?? '');
  const [time, setTime] = useState(row?.journey_time?.slice(0, 5) ?? '');
  const [mode, setMode] = useState<string | null>(row?.mode ?? null);
  const [ref, setRef] = useState(row?.ref ?? '');
  const [place, setPlace] = useState(row?.place ?? '');
  const [needs, setNeeds] = useState(row?.needs_ride ?? true);
  const [driver, setDriver] = useState(row?.driver ?? '');
  const [phone, setPhone] = useState(row?.driver_phone ?? '');
  const [vehicle, setVehicle] = useState(row?.vehicle ?? '');
  const [notes, setNotes] = useState(row?.notes ?? '');
  const [done, setDone] = useState(row?.done ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const number = phone.replace(/[\s()-]/g, '');
  const phoneError = needs && !!number && !/^\+?[0-9]{7,15}$/.test(number);
  const badCount = !Number.isInteger(+count) || +count < 1 || +count > available;
  const duplicate = others.some((j) => j.group_name.toLowerCase() === name.trim().toLowerCase());
  const valid = !!day && !!name.trim() && !badCount && !phoneError && !duplicate;
  const cancel = t('Cancel journey', 'Safar radd karein', 'यात्रा रद्द करें');
  async function save(cancelled: boolean) {
    if (busy || (!cancelled && !valid)) return;
    if (
      cancelled &&
      !(await confirmDanger({
        title: cancel,
        message: others.length
          ? name
          : t(
              'This is the last group. The original household plan will be shown again.',
              'Aakhri group hatne par purana plan phir dikhega.',
              'अंतिम समूह हटने पर पुरानी योजना फिर दिखेगी।',
            ),
        confirmLabel: cancel,
      }))
    )
      return;
    setBusy(true);
    const values = {
      guest_id: guest.id,
      direction,
      group_name: name.trim(),
      passengers: +count,
      journey_date: day,
      journey_time: time || null,
      mode,
      ref: ref.trim() || null,
      place: place.trim() || null,
      needs_ride: needs,
      driver: needs ? driver.trim() || null : null,
      driver_phone: needs ? number || null : null,
      vehicle: needs ? vehicle.trim() || null : null,
      notes: notes.trim() || null,
      done: needs && done,
    };
    const table = supabase.from('guest_journeys');
    const op = row
      ? table
          .update(cancelled ? { cancelled: true } : values)
          .eq('id', row.id)
          .eq('updated_at', row.updated_at)
          .eq('cancelled', false)
      : table.insert(values);
    const result = await op.select('id').single();
    setBusy(false);
    if (result.error || !result.data) {
      setError(
        t(
          'Could not save. Refresh and check passenger counts and group names.',
          'Save nahi hua. Refresh karke log aur group ke naam check karein.',
          'सेव नहीं हुआ। पेज फिर खोलकर संख्या और समूह के नाम जाँचें।',
        ),
      );
      return;
    }
    notifications.show({ color: 'teal', message: t('Journey updated', 'Safar update ho gaya', 'यात्रा अपडेट हो गई') });
    saved();
    close();
  }
  return (
    <Modal
      opened
      size="lg"
      title={guest.name + ' · ' + (arrival ? t('Arrival', 'Aana', 'आगमन') : t('Departure', 'Jaana', 'वापसी'))}
      closeButtonProps={{ size: 'xl', 'aria-label': t('Close', 'Band karein', 'बंद करें') }}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <Stack>
        {!row && !others.length && (
          <Alert>
            {t(
              'For this direction only, groups replace the household estimate. Add a group for everyone travelling. Hotel dates stay unchanged.',
              'Is taraf ke liye purane andaaze ki jagah groups dikhenge. Sabhi ka group jodein. Hotel ki tareekh nahi badlegi.',
              'इस दिशा के लिए पुराने अनुमान की जगह समूह दिखेंगे। सभी यात्रियों का समूह जोड़ें। होटल की तारीख नहीं बदलेगी।',
            )}
          </Alert>
        )}
        <TextInput
          required
          label={t('Group name', 'Group ka naam', 'समूह का नाम')}
          placeholder={t('Parents', 'Mummy Papa', 'माता-पिता')}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          maxLength={80}
          error={duplicate ? t('Choose another name', 'Doosra naam likhein', 'दूसरा नाम लिखें') : null}
        />
        <TextInput
          required
          label={t('Passengers', 'Kitne log', 'यात्री')}
          type="number"
          min={1}
          max={available}
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(e.currentTarget.value)}
          error={badCount ? t('Maximum', 'Zyada se zyada', 'अधिकतम') + ' ' + available : null}
        />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            required
            type="date"
            label={t('Journey date', 'Safar ki tareekh', 'यात्रा की तारीख')}
            value={day}
            onChange={(e) => setDay(e.currentTarget.value)}
          />
          <TextInput type="time" label={t('Time', 'Samay', 'समय')} value={time} onChange={(e) => setTime(e.currentTarget.value)} />
          <Select
            label={t('Travel by', 'Kaise', 'यात्रा का साधन')}
            value={mode}
            onChange={setMode}
            data={(Object.keys(MODE_LABEL) as PickupMode[]).map((m) => ({
              value: m,
              label: t(
                MODE_LABEL[m],
                m === 'car' ? 'Apni gaadi' : MODE_LABEL[m],
                { train: 'ट्रेन', car: 'अपनी गाड़ी', bus: 'बस', flight: 'विमान', other: 'अन्य' }[m],
              ),
            }))}
          />
          <TextInput
            label={t('Train or flight number', 'Train ya flight number', 'ट्रेन या विमान संख्या')}
            value={ref}
            onChange={(e) => setRef(e.currentTarget.value)}
            maxLength={40}
          />
        </SimpleGrid>
        <TextInput
          label={
            arrival ? t('Pickup point', 'Kahan se lena hai', 'कहाँ से लेना है') : t('Destination', 'Kahan chhodna hai', 'कहाँ छोड़ना है')
          }
          value={place}
          onChange={(e) => setPlace(e.currentTarget.value)}
          maxLength={120}
        />
        <Checkbox
          size="md"
          label={t('Needs a ride', 'Gaadi chahiye', 'गाड़ी चाहिए')}
          checked={needs}
          onChange={(e) => setNeeds(e.currentTarget.checked)}
        />
        {needs && (
          <>
            <TextInput
              label={t('Driver name', 'Driver ka naam', 'ड्राइवर का नाम')}
              value={driver}
              onChange={(e) => setDriver(e.currentTarget.value)}
              maxLength={60}
            />
            <TextInput
              label={t('Driver phone', 'Driver ka number', 'ड्राइवर का फ़ोन')}
              description={t('Excluded from printed and copied lists', 'Print aur copy mein nahi dikhega', 'प्रिंट और कॉपी में नहीं दिखेगा')}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.currentTarget.value)}
              error={phoneError ? t('Enter 7–15 digits', '7–15 ank likhein', '7–15 अंक लिखें') : null}
            />
            <TextInput
              label={t('Vehicle', 'Gaadi', 'गाड़ी')}
              value={vehicle}
              onChange={(e) => setVehicle(e.currentTarget.value)}
              maxLength={60}
            />
            <Checkbox
              size="md"
              label={t('Ride complete', 'Safar poora', 'यात्रा पूरी')}
              checked={done}
              onChange={(e) => setDone(e.currentTarget.checked)}
            />
          </>
        )}
        <Textarea
          label={t('Driver notes (shared)', 'Driver note (share hoga)', 'ड्राइवर के लिए सूचना (साझा होगी)')}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          maxLength={300}
        />
        {error && (
          <Text c="red" role="alert">
            {error}
          </Text>
        )}
        <Button mih={48} loading={busy} disabled={!valid} onClick={() => void save(false)}>
          {t('Save journey', 'Safar save karein', 'यात्रा सेव करें')}
        </Button>
        {row && (
          <Button mih={48} variant="subtle" color="red" disabled={busy} onClick={() => void save(true)}>
            {cancel}
          </Button>
        )}
      </Stack>
    </Modal>
  );
}
