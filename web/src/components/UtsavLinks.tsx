import { useLanguage } from '../hooks/useLanguage';
import { Button, CopyButton, Group, Stack, Text } from '@mantine/core';

const origin = 'https://paridhi-weds-pranjal.pages.dev';

export function UtsavLinks() {
  const { t } = useLanguage();
  return (
    <Stack gap="xs">
      <Text size="sm">
        {t(
          'Choose a Utsav invitation to copy its guest link. Reception replies appear on the Reception tab in Google Sheets.',
          'Utsav ka link copy karne ke liye nyota chunein. Reception ke jawaab Google Sheets mein Reception tab par hain.',
          'उत्सव का लिंक कॉपी करने के लिए न्योता चुनें। रिसेप्शन के जवाब Google Sheets के Reception टैब पर हैं।',
        )}
      </Text>
      {(['Paridhi', 'Pranjal'] as const).map((first) => {
        const links = [
          ['tilak', '14–15 Feb'],
          ['haldi', '15 Feb'],
          [
            'wedding',
            first === 'Paridhi' ? t('Varmala onwards', 'Varmala se', 'वरमाला से') : t('Baraat onwards', 'Baraat se', 'बारात से'),
          ],
        ];
        if (first === 'Paridhi') links.push(['reception', '26 Feb · Kolkata reception']);
        return (
          <Group key={first} gap="xs" role="group" aria-label={first + ' first'}>
            <Text size="sm" w={90}>
              {first} {t('first', 'pehle', 'पहले')}
            </Text>
            {links.map(([variant, label]) => (
              <CopyButton key={variant} value={`${origin}/utsav-${variant}-${first.toLowerCase()}/`}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" onClick={copy} aria-label={`Copy ${first} {t('first','pehle','पहले')} · ${label}`}>
                    {copied ? t('Copied', 'Copy ho gaya', 'कॉपी हुआ') : label}
                  </Button>
                )}
              </CopyButton>
            ))}
          </Group>
        );
      })}
    </Stack>
  );
}
