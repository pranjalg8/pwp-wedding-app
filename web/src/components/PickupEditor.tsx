import { useLanguage } from '../hooks/useLanguage';
import { useState } from 'react';
import { Button, Checkbox, SimpleGrid, Modal, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { supabase } from '../lib/supabase';
import { MODE_LABEL, type Pickup, type PickupMode } from '../lib/transport';

const toTime = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');

// How one household arrives and who collects them. Saved as one guest_pickups row per household.
export function PickupEditor({
  guest,
  pickup,
  onClose,
  onSaved,
}: {
  guest: { id: string; name: string; persons: number; arrive_on?: string | null; leave_on?: string | null };
  pickup: Pickup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const [journey, setJourney] = useState(pickup?.journey_date ?? '');
  const [outbound, setOutbound] = useState(String(pickup?.passengers ?? ''));
  const [inbound, setInbound] = useState(String(pickup?.return_passengers ?? ''));
  const invalid = (v: string) => !!v && (!Number.isInteger(+v) || +v < 1 || +v > guest.persons);
  const [needs, setNeeds] = useState(pickup?.pickup ?? false);
  const [at, setAt] = useState(toTime(pickup?.arrive_at));
  const [mode, setMode] = useState<string | null>(pickup?.mode ?? null);
  const [ref, setRef] = useState(pickup?.ref ?? '');
  const [place, setPlace] = useState(pickup?.place ?? '');
  const [driver, setDriver] = useState(pickup?.driver ?? '');
  const [vehicle, setVehicle] = useState(pickup?.vehicle ?? '');
  const [notes, setNotes] = useState(pickup?.notes ?? '');
  const [done, setDone] = useState(pickup?.done ?? false);
  const [arrivalDay, setArrivalDay] = useState(guest.arrive_on ?? '');
  const [departureDay, setDepartureDay] = useState(guest.leave_on ?? '');
  const [checkin, setCheckin] = useState(toTime(pickup?.venue_checkin_at));
  const [checkout, setCheckout] = useState(toTime(pickup?.venue_checkout_at));
  const [departure, setDeparture] = useState(toTime(pickup?.departure_at));
  const [dropoff, setDropoff] = useState(pickup?.dropoff ?? false);
  const [destination, setDestination] = useState(pickup?.dropoff_place ?? '');
  const [returnDriver, setReturnDriver] = useState(pickup?.dropoff_driver ?? '');
  const [returnCar, setReturnCar] = useState(pickup?.dropoff_vehicle ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!!arrivalDay !== !!departureDay || (arrivalDay && departureDay <= arrivalDay)) {
      notifications.show({
        color: 'red',
        title: t('Check stay dates', 'Hotel ki tareekh check karein', 'होटल की तारीखें जाँचें'),
        message: t(
          'Enter both dates with checkout after check-in, or leave both blank.',
          'Hotel aane aur jaane ki tareekh daalein ya dono khaali chhodein. Jaane ki tareekh baad ki honi chahiye.',
          'होटल में आने और जाने की तारीख डालें या दोनों खाली छोड़ें। जाने की तारीख बाद की होनी चाहिए।',
        ),
      });
      return;
    }
    setSaving(true);
    if (arrivalDay !== (guest.arrive_on ?? '') || departureDay !== (guest.leave_on ?? '')) {
      const { error: dateError } = await supabase
        .from('guests')
        .update({ arrive_on: arrivalDay || null, leave_on: departureDay || null })
        .eq('id', guest.id);
      if (dateError) {
        setSaving(false);
        notifications.show({
          color: 'red',
          title: t('Could not save stay dates', 'Hotel ki tareekh save nahi hui', 'होटल की तारीखें सेव नहीं हुईं'),
          message: dateError.message,
        });
        return;
      }
    }
    const { error } = await supabase.from('guest_pickups').upsert(
      {
        guest_id: guest.id,
        journey_date: journey || null,
        passengers: Number(outbound) || null,
        return_passengers: Number(inbound) || null,
        pickup: needs,
        arrive_at: at || null,
        mode: mode || null,
        ref: ref.trim() || null,
        place: place.trim() || null,
        driver: needs ? driver.trim() || null : null,
        vehicle: needs ? vehicle.trim() || null : null,
        notes: notes.trim() || null,
        done: needs && done,
        venue_checkin_at: checkin || null,
        venue_checkout_at: checkout || null,
        departure_at: departure || null,
        dropoff,
        dropoff_place: destination.trim() || null,
        dropoff_driver: dropoff ? returnDriver.trim() || null : null,
        dropoff_vehicle: dropoff ? returnCar.trim() || null : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'guest_id' },
    );
    setSaving(false);
    if (error) {
      notifications.show({
        color: 'red',
        title: t('Could not save', 'Save nahi hua', 'सेव नहीं हुआ'),
        message:
          t(
            'Stay dates may have been saved. Transport details were not saved: ',
            'Hotel ki tareekh save ho sakti hain. Safar save nahi hua. ',
            'होटल की तारीखें सेव हो सकती हैं। यात्रा सेव नहीं हुई। ',
          ) + error.message,
      });
      return;
    }
    notifications.show({ color: 'teal', message: t('Transport saved', 'Safar save ho gaya', 'यात्रा सेव हो गई') });
    onSaved();
    onClose();
  }

  return (
    <Modal
      opened
      size="lg"
      closeButtonProps={{ size: 'xl', 'aria-label': t('Close', 'Band karein', 'बंद करें') }}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        <Text fw={600}>
          {t('Transport', 'Gaadi', 'गाड़ी')} · {guest.name} ({guest.persons})
        </Text>
      }
      centered
    >
      <Stack>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            size="md"
            type="date"
            label={t('Arrival / check-in date', 'Hotel aane ki tareekh', 'होटल आने की तारीख')}
            value={arrivalDay}
            onChange={(e) => setArrivalDay(e.currentTarget.value)}
          />
          <TextInput
            size="md"
            type="date"
            label={t('Departure / checkout date', 'Hotel chhodne ki tareekh', 'होटल छोड़ने की तारीख')}
            value={departureDay}
            onChange={(e) => setDepartureDay(e.currentTarget.value)}
          />
        </SimpleGrid>
        <TextInput
          size="md"
          type="date"
          label={t('Travel arrival date', 'Pahunchne ki tareekh', 'पहुँचने की तारीख')}
          description={t(
            'Leave blank to follow hotel check-in',
            'Hotel wali tareekh ho toh khaali chhodein',
            'होटल की तारीख ही हो तो खाली छोड़ें',
          )}
          value={journey}
          onChange={(e) => setJourney(e.currentTarget.value)}
        />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          {(
            [
              [outbound, setOutbound, t('Arriving passengers', 'Aane waale log', 'आने वाले यात्री')],
              [inbound, setInbound, t('Departing passengers', 'Jaane waale log', 'जाने वाले यात्री')],
            ] as const
          ).map(([v, set, label]) => (
            <TextInput
              size="md"
              key={String(label)}
              type="number"
              inputMode="numeric"
              min={1}
              max={guest.persons}
              label={String(label)}
              value={String(v)}
              placeholder={t('Automatic', 'Apne aap', 'अपने आप')}
              error={invalid(String(v)) ? t('Enter 1 to ', '1 se ', '1 से ') + guest.persons : null}
              onChange={(e) => set(e.currentTarget.value)}
            />
          ))}
        </SimpleGrid>
        <Checkbox
          size="md"
          mih={44}
          label={t('Needs to be collected', 'Lene jaana hai', 'लेने जाना है')}
          checked={needs}
          onChange={(e) => setNeeds(e.currentTarget.checked)}
        />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select
            label={t('Coming by', 'Kaise aayenge', 'कैसे आएँगे')}
            placeholder={t('Not known', 'Pata nahi', 'पता नहीं')}
            clearable
            size="md"
            rightSectionWidth={48}
            clearButtonProps={{ size: 'xl', 'aria-label': t('Clear travel mode', 'Safar ka tareeka hatayein', 'यात्रा का साधन हटाएँ') }}
            data={(Object.keys(MODE_LABEL) as PickupMode[]).map((m) => ({
              value: m,
              label: t(
                MODE_LABEL[m],
                m === 'car' ? 'Apni gaadi' : MODE_LABEL[m],
                { train: 'ट्रेन', flight: 'विमान', car: 'अपनी गाड़ी', bus: 'बस', other: 'अन्य' }[m],
              ),
            }))}
            value={mode}
            onChange={setMode}
          />
          <TextInput
            size="md"
            type="time"
            label={t('Reaches at', 'Aane ka samay', 'आने का समय')}
            value={at}
            onChange={(e) => setAt(e.currentTarget.value)}
          />
        </SimpleGrid>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            size="md"
            label={t('Train or flight number', 'Train ya flight number', 'ट्रेन या विमान संख्या')}
            placeholder="12951"
            value={ref}
            onChange={(e) => setRef(e.currentTarget.value)}
            maxLength={40}
          />
          <TextInput
            size="md"
            label={t('Station or airport', 'Station ya airport', 'स्टेशन या हवाई अड्डा')}
            placeholder={t('Gurugram station', 'Gurugram station', 'गुरुग्राम स्टेशन')}
            value={place}
            onChange={(e) => setPlace(e.currentTarget.value)}
            maxLength={80}
          />
        </SimpleGrid>
        {needs && (
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              size="md"
              label={t('Driver', 'Driver', 'ड्राइवर')}
              description={t('Name only, the list is shared', 'Sirf naam likhein, list share hogi', 'केवल नाम लिखें, सूची साझा होगी')}
              value={driver}
              onChange={(e) => setDriver(e.currentTarget.value)}
              maxLength={60}
            />
            <TextInput
              size="md"
              label={t('Car', 'Gaadi', 'गाड़ी')}
              placeholder={t('Innova 1', 'Innova 1', 'इनोवा 1')}
              value={vehicle}
              onChange={(e) => setVehicle(e.currentTarget.value)}
              maxLength={60}
            />
          </SimpleGrid>
        )}
        <Text fw={600} size="sm">
          {t('Venue and departure', 'Venue aur waapsi', 'स्थान और वापसी')}
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            size="md"
            type="time"
            label={t('Expected check-in', 'Hotel mein aane ka samay', 'होटल में आने का समय')}
            value={checkin}
            onChange={(e) => setCheckin(e.currentTarget.value)}
          />
          <TextInput
            size="md"
            type="time"
            label={t('Expected checkout', 'Hotel chhodne ka samay', 'होटल छोड़ने का समय')}
            value={checkout}
            onChange={(e) => setCheckout(e.currentTarget.value)}
          />
        </SimpleGrid>
        <Checkbox
          size="md"
          mih={44}
          label={t('Needs a drop-off', 'Chhodne jaana hai', 'छोड़ने जाना है')}
          checked={dropoff}
          onChange={(e) => setDropoff(e.currentTarget.checked)}
        />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            size="md"
            type="time"
            label={t('Leaves venue at', 'Nikalne ka samay', 'निकलने का समय')}
            value={departure}
            onChange={(e) => setDeparture(e.currentTarget.value)}
          />
          <TextInput
            size="md"
            label={t('Destination', 'Kahaan jaana hai', 'कहाँ जाना है')}
            value={destination}
            onChange={(e) => setDestination(e.currentTarget.value)}
            maxLength={80}
          />
        </SimpleGrid>
        {dropoff && (
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              size="md"
              label={t('Drop-off driver', 'Chhodne waale driver', 'छोड़ने वाले ड्राइवर')}
              value={returnDriver}
              onChange={(e) => setReturnDriver(e.currentTarget.value)}
              maxLength={60}
            />
            <TextInput
              size="md"
              label={t('Drop-off car', 'Chhodne waali gaadi', 'छोड़ने वाली गाड़ी')}
              value={returnCar}
              onChange={(e) => setReturnCar(e.currentTarget.value)}
              maxLength={60}
            />
          </SimpleGrid>
        )}
        <Textarea
          label={t('Note for the driver', 'Driver ke liye note', 'ड्राइवर के लिए सूचना')}
          placeholder={t('Wheelchair, lots of luggage', 'Wheelchair, zyada samaan', 'व्हीलचेयर, ज़्यादा सामान')}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          maxLength={300}
          autosize
          minRows={2}
        />
        {needs && (
          <Checkbox
            size="md"
            mih={44}
            label={t('Picked up', 'Pickup ho gaya', 'ले लिया गया')}
            checked={done}
            onChange={(e) => setDone(e.currentTarget.checked)}
          />
        )}
        <Button size="md" mih={48} disabled={invalid(outbound) || invalid(inbound)} onClick={() => void save()} loading={saving}>
          {t('Save', 'Save karein', 'सेव करें')}
        </Button>
      </Stack>
    </Modal>
  );
}
