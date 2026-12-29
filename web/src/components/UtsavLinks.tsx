import { Button, CopyButton, Group, Stack, Text } from '@mantine/core';
import { utsavLink } from '../lib/utsav';

export function UtsavLinks() {
  return (
    <details>
      <summary style={{ cursor: 'pointer', paddingBlock: 10, fontWeight: 600 }}>
        Copy invitation & RSVP links
      </summary>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Invite opens the seal. RSVP goes straight to the form.
        </Text>
        {(['paridhi', 'pranjal'] as const).map((side) => (
          <Stack gap={6} key={side}>
            <Text fw={700} tt="capitalize">
              {side} first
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
                    <CopyButton
                      key={action}
                      value={url + (action === 'RSVP' ? '#reply' : '')}
                    >
                      {({ copied, copy }) => (
                        <Button
                          h={44}
                          px={10}
                          variant={action === 'Invite' ? 'default' : 'light'}
                          onClick={copy}
                          aria-label={`Copy ${side} ${label} ${action}`}
                        >
                          {copied ? 'Copied' : action}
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
