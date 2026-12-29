import { useHinglish } from '../hooks/useLanguage';
import { useState } from 'react';
import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core';
import { getDeviceNickname, setDeviceNickname } from '../lib/device';

export function DeviceNicknameModal({
  opened,
  onClose,
  onSaved,
}: {
  opened: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const hx = useHinglish();

  const [value, setValue] = useState(getDeviceNickname() ?? '');

  // Refresh the field each time the dialog opens (adjusting state while rendering, not in an effect).
  const [wasOpened, setWasOpened] = useState(opened);
  if (opened !== wasOpened) {
    setWasOpened(opened);
    if (opened) setValue(getDeviceNickname() ?? '');
  }

  function handleSave() {
    const name = value.trim();
    setDeviceNickname(name);
    onSaved(name);
    onClose();
  }

  return (
    <Modal opened={opened} onClose={onClose} title={hx("This device's name", 'Is device ka naam')} centered>
      <Stack>
        <Text size="sm" c="dimmed">
          {hx(
            'Shown in the Activity log next to any manual change made from this browser, e.g. "Pranjal\'s laptop" or "Paridhi\'s phone". Stored only in this browser.',
            'Is browser se kiye badlaav ke saath Activity mein dikhega. Jaise Pranjal ka laptop ya Paridhi ka phone. Naam isi browser mein rahega.',
          )}
        </Text>
        <TextInput
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
          aria-label={hx('Device name', 'Device ka naam')}
          placeholder={hx("e.g. Pranjal's laptop", 'Jaise Pranjal ka laptop')}
          data-autofocus
        />
        <Group justify="flex-end">
          <Button variant="subtle" onClick={onClose}>
            {hx('Cancel', 'Rehne dein')}
          </Button>
          <Button onClick={handleSave}>{hx('Save', 'Save karein')}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
