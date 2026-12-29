import { useState } from 'react';
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useEditMode } from '../hooks/useEditMode';
import { useLanguage } from '../hooks/useLanguage';
import { checkinLink } from '../lib/checkin';
import { loadQueue, saveQueue, type CheckinWrite } from '../lib/checkinQueue';
import { confirmDanger } from '../lib/confirm';

// Older offline entries lack both a user ID and a revision. Never attribute
// them to the current user or replay them over a newer attendance count.
function oldEntry(item: CheckinWrite) {
  return !('account' in item);
}
export function LegacyCheckins({ guests }: { guests: { id: string; name: string }[] }) {
  const [pending, setPending] = useState(() => loadQueue().filter(oldEntry));
  const [failed, setFailed] = useState(false);
  const { t } = useLanguage();
  const { isUnlocked, requestUnlock } = useEditMode();
  if (!pending.length) return null;
  const discard = t('Remove local copy', 'Phone se hataayein', 'फ़ोन से हटाएँ');
  async function remove(row: CheckinWrite) {
    if (
      !(await confirmDanger({
        title: discard + '?',
        message: t(
          'This only removes the old copy from this device. The saved count will not change.',
          'Sirf is phone ki purani copy hategi. Save ki hui ginti nahi badlegi.',
          'सिर्फ़ इस फ़ोन की पुरानी कॉपी हटेगी। सहेजी हुई गिनती नहीं बदलेगी।',
        ),
        confirmLabel: discard,
        cancelLabel: t('Cancel', 'Rehne dein', 'रद्द करें'),
      }))
    )
      return;
    const matches = (item: CheckinWrite) =>
      oldEntry(item) && item.guest_id === row.guest_id && item.event_date === row.event_date && item.people === row.people;
    saveQueue(loadQueue().filter((item) => !matches(item)));
    const latest = loadQueue().filter(oldEntry);
    setPending(latest);
    setFailed(latest.some(matches));
  }
  return (
    <Alert color="orange" title={t('Older unsent counts', 'Purani ginti bhejni baaki hai', 'पुरानी गिनती भेजना बाकी है')}>
      <Stack>
        <Text>
          {t(
            'Check each count against the saved list. Enter corrections manually before removing the old copy.',
            'Har ginti ko list se milaayein. Pehle zaroori badlaav save karein, phir purani copy hataayein.',
            'हर गिनती को सूची से मिलाएँ। पहले ज़रूरी बदलाव सहेजें, फिर पुरानी कॉपी हटाएँ।',
          )}
        </Text>
        {!isUnlocked ? (
          <Button onClick={() => requestUnlock()}>{t('Review with PIN', 'PIN daal kar dekhein', 'पिन डालकर देखें')}</Button>
        ) : (
          pending.map((row, i) => {
            const guest = guests.find((g) => g.id === row.guest_id);
            return (
              <Stack key={i} gap="xs">
                <Text>
                  {guest?.name ?? t('Unknown guest', 'Naam nahi mila', 'नाम नहीं मिला')} · {row.event_date} · {row.people}{' '}
                  {t('people', 'log', 'लोग')}
                </Text>
                <Group>
                  {guest && (
                    <Button variant="default" component={Link} to={checkinLink(row.event_date, row.guest_id)}>
                      {t('Compare', 'Ginti milaayein', 'गिनती मिलाएँ')}
                    </Button>
                  )}
                  <Button variant="default" onClick={() => void remove(row)}>
                    {discard}
                  </Button>
                </Group>
              </Stack>
            );
          })
        )}
        {failed && <Text role="alert">{t('Could not remove the copy.', 'Copy nahi hati.', 'कॉपी नहीं हटी।')}</Text>}
      </Stack>
    </Alert>
  );
}
