import { useLanguage } from '../hooks/useLanguage';
import { Button, CopyButton, Group, Stack, Text } from '@mantine/core';
import { utsavLink } from '../lib/utsav';

export function UtsavLinks() {
  const { t } = useLanguage();
  return (
    <details>
      <summary style={{ cursor: 'pointer', paddingBlock: 10, fontWeight: 600 }}>
        {t('Copy invitation & RSVP links', 'Nyote aur jawaab ke link copy karein', 'न्योते और जवाब के लिंक कॉपी करें')}
      </summary>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {t(
            'Invite opens the seal. RSVP goes straight to the form.',
            'Nyota kholne ke liye Nyota chunein. Jawaab se seedha form khulega.',
            'न्योता खोलने के लिए न्योता चुनें। जवाब से सीधे फ़ॉर्म खुलेगा।',
          )}
        </Text>
        {(['paridhi', 'pranjal'] as const).map((side) => (
          <Stack gap={6} key={side}>
            <Text fw={700} tt="capitalize">
              {side} {t('first', 'pehle', 'पहले')}
            </Text>
            {(['tilak', 'haldi', 'wedding', 'reception'] as const).map((v) => {
              if (v === 'reception' && side === 'pranjal') return null;
              const label = {
                tilak: '14–15 Feb',
                haldi: '15 Feb · Holi',
                wedding: side === 'paridhi' ? 'Varmala' : 'Baraat',
                reception: '26 Feb · Kolkata',
              }[v];
              const url = utsavLink(v, side);
              return (
                <Group key={v} gap={6}>
                  <Text size="sm" flex={1} miw={70}>
                    {label}
                  </Text>
                  {['Invite', 'RSVP'].map((action) => (
                    <CopyButton key={action} value={url + (action === 'RSVP' ? '#reply' : '')}>
                      {({ copied, copy }) => (
                        <Button
                          h={44}
                          px={10}
                          variant={action === 'Invite' ? 'default' : 'light'}
                          onClick={copy}
                          aria-label={t(
                            `Copy ${side} ${label} ${action}`,
                            `${side} ${label} · ${action === 'Invite' ? 'Nyota' : 'Jawaab'} link copy karein`,
                            `${side} ${label} · ${action === 'Invite' ? 'न्योता' : 'जवाब'} लिंक कॉपी करें`,
                          )}
                        >
                          {copied
                            ? t('Copied', 'Copy hua', 'कॉपी हुआ')
                            : action === 'Invite'
                              ? t(action, 'Nyota', 'न्योता')
                              : t(action, 'Jawaab', 'जवाब')}
                        </Button>
                      )}
                    </CopyButton>
                  ))}
                </Group>
              );
            })}
          </Stack>
        ))}
      </Stack>
    </details>
  );
}
