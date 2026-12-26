import { Button, CopyButton, Group, Stack, Text } from '@mantine/core';

const origin = 'https://paridhi-weds-pranjal.pages.dev';

export function UtsavLinks() {
  return (
    <Stack gap="xs">
      <Text size="sm">Choose a Utsav invitation to copy its guest link. Reception replies appear on the Reception tab in Google Sheets.</Text>
      {(['Paridhi', 'Pranjal'] as const).map(first => {
        const links = [
          ['tilak', '14–15 Feb'],
          ['haldi', '15 Feb'],
          ['wedding', first === 'Paridhi' ? 'Varmala onwards' : 'Baraat onwards'],
        ];
        if (first === 'Paridhi') links.push(['reception', '26 Feb · Kolkata reception']);
        return (
          <Group key={first} gap="xs" role="group" aria-label={first + ' first'}>
            <Text size="sm" w={90}>{first} first</Text>
            {links.map(([variant, label]) => (
              <CopyButton key={variant} value={`${origin}/utsav-${variant}-${first.toLowerCase()}/`}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" onClick={copy} aria-label={`Copy ${first} first · ${label}`}>
                    {copied ? 'Copied' : label}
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
