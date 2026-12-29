import { useState } from 'react';
import { Button, Checkbox, Group, Modal, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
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
        title: 'Check stay dates',
        message: 'Enter both dates with checkout after check-in, or leave both blank.',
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
        notifications.show({ color: 'red', title: 'Could not save stay dates', message: dateError.message });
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
        title: 'Could not save',
        message: 'Stay dates may have been saved. Transport details were not saved: ' + error.message,
      });
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal
      opened
      onClose={onClose}
      title={
        <Text fw={600}>
          Arrival: {guest.name} ({guest.persons})
        </Text>
      }
      centered
    >
      <Stack>
        <Group grow>
          <TextInput
            type="date"
            label="Arrival / check-in date"
            value={arrivalDay}
            onChange={(e) => setArrivalDay(e.currentTarget.value)}
          />
          <TextInput
            type="date"
            label="Departure / checkout date"
            value={departureDay}
            onChange={(e) => setDepartureDay(e.currentTarget.value)}
          />
        </Group>
        <TextInput
          type="date"
          label="Travel arrival date"
          description="Leave blank to follow hotel check-in"
          value={journey}
          onChange={(e) => setJourney(e.currentTarget.value)}
        />
        <Group grow>
          {(
            [
              [outbound, setOutbound, 'Arriving passengers'],
              [inbound, setInbound, 'Departing passengers'],
            ] as const
          ).map(([v, set, label]) => (
            <TextInput
              key={String(label)}
              type="number"
              label={String(label)}
              value={String(v)}
              placeholder="Automatic"
              error={invalid(String(v)) ? 'Enter 1 to ' + guest.persons : null}
              onChange={(e) => set(e.currentTarget.value)}
            />
          ))}
        </Group>
        <Checkbox label="Needs to be collected" checked={needs} onChange={(e) => setNeeds(e.currentTarget.checked)} />
        <Group grow align="flex-start">
          <Select
            label="Coming by"
            placeholder="Not known"
            clearable
            data={(Object.keys(MODE_LABEL) as PickupMode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))}
            value={mode}
            onChange={setMode}
          />
          <TextInput type="time" label="Reaches at" value={at} onChange={(e) => setAt(e.currentTarget.value)} />
        </Group>
        <Group grow align="flex-start">
          <TextInput
            label="Train or flight number"
            placeholder="12951"
            value={ref}
            onChange={(e) => setRef(e.currentTarget.value)}
            maxLength={40}
          />
          <TextInput
            label="Station or airport"
            placeholder="Gurugram station"
            value={place}
            onChange={(e) => setPlace(e.currentTarget.value)}
            maxLength={80}
          />
        </Group>
        {needs && (
          <Group grow align="flex-start">
            <TextInput
              label="Driver"
              description="Name only, the list is shared"
              value={driver}
              onChange={(e) => setDriver(e.currentTarget.value)}
              maxLength={60}
            />
            <TextInput
              label="Car"
              placeholder="Innova 1"
              value={vehicle}
              onChange={(e) => setVehicle(e.currentTarget.value)}
              maxLength={60}
            />
          </Group>
        )}
        <Text fw={600} size="sm">
          Venue and departure
        </Text>
        <Group grow>
          <TextInput type="time" label="Expected check-in" value={checkin} onChange={(e) => setCheckin(e.currentTarget.value)} />
          <TextInput type="time" label="Expected checkout" value={checkout} onChange={(e) => setCheckout(e.currentTarget.value)} />
        </Group>
        <Checkbox label="Needs a drop-off" checked={dropoff} onChange={(e) => setDropoff(e.currentTarget.checked)} />
        <Group grow>
          <TextInput type="time" label="Leaves venue at" value={departure} onChange={(e) => setDeparture(e.currentTarget.value)} />
          <TextInput label="Destination" value={destination} onChange={(e) => setDestination(e.currentTarget.value)} maxLength={80} />
        </Group>
        {dropoff && (
          <Group grow>
            <TextInput
              label="Drop-off driver"
              value={returnDriver}
              onChange={(e) => setReturnDriver(e.currentTarget.value)}
              maxLength={60}
            />
            <TextInput label="Drop-off car" value={returnCar} onChange={(e) => setReturnCar(e.currentTarget.value)} maxLength={60} />
          </Group>
        )}
        <Textarea
          label="Note for the driver"
          placeholder="Wheelchair, lots of luggage"
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          maxLength={300}
          autosize
          minRows={2}
        />
        {needs && <Checkbox label="Picked up" checked={done} onChange={(e) => setDone(e.currentTarget.checked)} />}
        <Button disabled={invalid(outbound) || invalid(inbound)} onClick={() => void save()} loading={saving}>
          Save
        </Button>
      </Stack>
    </Modal>
  );
}
