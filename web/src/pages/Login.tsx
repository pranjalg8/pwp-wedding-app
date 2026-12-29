import { useLanguage } from '../hooks/useLanguage';
import { ReadingMenu } from '../components/Language';
import { Names } from '../components/Names';
import { useState } from 'react';
import { Box, Button, Paper, Text, TextInput, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { isNoAccount } from '../lib/signIn';

export function Login() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);
    // shouldCreateUser: false — a sign-in link is only sent to an account that already exists, so a stranger cannot
    // make an account by typing their address here. New family members are added by the couple in the Supabase
    // dashboard (docs/security-fixes.md). An unknown address gets the same "check your email" reply as a known one,
    // so the form does not tell anyone which addresses have accounts.
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL, shouldCreateUser: false },
    });
    setSending(false);
    if (error && isNoAccount(error)) {
      setSent(true);
    } else if (error) {
      setError(error.message);
    } else {
      setSent(true);
    }
  }

  return (
    <Box className="brand-backdrop">
      <div className="brand-art" aria-hidden />
      <Paper className="brand-card" p={{ base: 24, sm: 32 }} maw={420} w="100%">
        <ReadingMenu />
        <Title order={1} ta="center" fw={400}>
          <Names large />
        </Title>
        <Text c="dimmed" size="sm" ta="center" mt="sm">
          {t(
            'Our wedding planner, 12 to 16 February 2027',
            'Hamari shaadi · 12 se 16 February 2027',
            'हमारी शादी · 12 से 16 फ़रवरी 2027',
          )}
        </Text>

        <Box mt="xl">
          {sent ? (
            <Text ta="center" role="status">
              {t(
                'Check your email for a sign-in link.',
                'Sign in karne ke liye apne email mein link dekhein.',
                'साइन इन करने का लिंक ईमेल में देखें।',
              )}
            </Text>
          ) : (
            <form onSubmit={handleSubmit}>
              <TextInput
                label={t('Email', 'Email', 'ईमेल')}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
              />
              {error && (
                <Text c="red" size="sm" mt="sm" role="alert">
                  {error}
                </Text>
              )}
              <Button type="submit" fullWidth mt="xl" loading={sending}>
                {t('Email me a sign-in link', 'Email par link bhejein', 'ईमेल पर लिंक भेजें')}
              </Button>
            </form>
          )}
        </Box>
      </Paper>
    </Box>
  );
}
