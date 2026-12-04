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
    <Modal opened={opened} onClose={onClose} title="This device's name" centered>
      <Stack>
        <Text size="sm" c="dimmed">
          Shown in the Activity log next to any manual change made from this browser, e.g. "Pranjal's laptop" or
          "Paridhi's phone". Stored only in this browser.
        </Text>
        <TextInput
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
          aria-label="Device name"
          placeholder="e.g. Pranjal's laptop"
          data-autofocus
        />
        <Group justify="flex-end">
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
