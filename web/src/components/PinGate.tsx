import { useLanguage } from '../hooks/useLanguage';
import { useRef, useState } from 'react';
import { ActionIcon, Button, Group, Modal, PinInput, Text, Tooltip } from '@mantine/core';
import { Icon } from './Icon';
import { useEditMode } from '../hooks/useEditMode';

const LOCK_HINT = 'Edit mode stays on across refreshes and pages, and switches off after 30 minutes without activity';

// The PIN dialog. EditModeProvider renders one of these for the whole app; open it with requestUnlock().
export function PinModal({ opened, onClose, onUnlocked }: { opened: boolean; onClose: () => void; onUnlocked: () => void }) {
  const { t } = useLanguage();
  const { unlock } = useEditMode();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  function close() {
    setPin('');
    setError(null);
    onClose();
  }

  async function submit(value: string) {
    // onComplete and Enter can both fire for the same PIN; only send it once.
    if (value.length < 4 || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const result = await unlock(value);
    busyRef.current = false;
    setBusy(false);
    if (result === 'ok') {
      setPin('');
      setError(null);
      onUnlocked();
    } else {
      setError(
        result === 'locked'
          ? t(
              'Too many wrong PINs. Please wait 15 minutes and try again.',
              '15 minute baad dobara koshish karein.',
              '15 मिनट बाद फिर कोशिश करें।',
            )
          : t('Incorrect PIN, try again', 'PIN galat hai. Phir koshish karein.', 'गलत पिन। फिर कोशिश करें।'),
      );
      setPin('');
      // Put the cursor back in the first box so the next try can start straight away.
      requestAnimationFrame(() => boxRef.current?.querySelector('input')?.focus());
    }
  }

  return (
    <Modal
      closeButtonProps={{ size: 'xl', 'aria-label': t('Close', 'Band karein', 'बंद करें') }}
      opened={opened}
      onClose={close}
      title={t('Enter admin PIN', 'Badlaav ke liye PIN daalein', 'बदलाव के लिए पिन डालें')}
      centered
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(pin);
        }}
      >
        <Group justify="center" mb="sm" ref={boxRef}>
          <PinInput
            length={4}
            value={pin}
            onChange={(v) => {
              setPin(v);
              if (error) setError(null);
            }}
            onComplete={(v) => void submit(v)}
            type="number"
            aria-label={t('PIN digit', 'PIN ka ank', 'पिन का अंक')}
            inputMode="numeric"
            autoFocus
            error={!!error}
            getInputProps={(index) => (index === 0 ? { 'data-autofocus': true } : {})}
          />
        </Group>
        {error && (
          <Text c="red" size="sm" ta="center" mb="sm" role="alert">
            {error}
          </Text>
        )}
        <Button type="submit" fullWidth loading={busy} disabled={pin.length < 4}>
          {t('Unlock', 'Lock kholein', 'लॉक खोलें')}
        </Button>
      </form>
    </Modal>
  );
}

export function PinGateButton() {
  const { t } = useLanguage();
  const { isUnlocked, lock, requestUnlock } = useEditMode();

  if (isUnlocked) {
    return (
      <Button color="red" variant="light" onClick={lock} title={LOCK_HINT}>
        {t('Lock edit mode', 'Editing band karein', 'बदलाव बंद करें')}
      </Button>
    );
  }

  return (
    <Button variant="light" onClick={() => requestUnlock()}>
      {t('Unlock edit mode', 'Badlaav ke liye PIN daalein', 'बदलाव के लिए पिन डालें')}
    </Button>
  );
}

// A compact lock / unlock toggle for the phone header, so edit mode is always visible.
export function PinGateIcon() {
  const { t } = useLanguage();
  const { isUnlocked, lock, requestUnlock } = useEditMode();
  const label = isUnlocked
    ? t('Lock edit mode', 'Editing band karein', 'बदलाव बंद करें')
    : t('Unlock edit mode', 'Badlaav ke liye PIN daalein', 'बदलाव के लिए पिन डालें');
  return (
    <Tooltip
      label={isUnlocked ? `Editing on. ${LOCK_HINT}` : label}
      multiline
      w={240}
      events={{ hover: true, focus: false, touch: false }}
    >
      <ActionIcon
        size={40}
        radius="xl"
        variant={isUnlocked ? 'filled' : 'light'}
        color={isUnlocked ? 'rose' : 'gray'}
        onClick={() => (isUnlocked ? lock() : requestUnlock())}
        aria-label={label}
        aria-pressed={isUnlocked}
      >
        <Icon name={isUnlocked ? 'unlock' : 'lock'} />
      </ActionIcon>
    </Tooltip>
  );
}
