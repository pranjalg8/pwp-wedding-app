import { useLanguage } from '../hooks/useLanguage';
import { ReadingMenu } from '../components/Language';
import { Names } from '../components/Names';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Paper, Text, TextInput, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { isNoAccount, normalizeCode } from '../lib/signIn';

export function Login() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [enteringCode, setEnteringCode] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [error, setError] = useState<'invalid' | 'rate' | 'retry' | null>(null);
  const [seconds, setSeconds] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  function startCooldown() {
    window.clearInterval(timer.current);
    const until = Date.now() + 60_000;
    setSeconds(60);
    timer.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) window.clearInterval(timer.current);
    }, 1000);
  }

  async function send() {
    if (busy || (enteringCode && seconds)) return;
    setBusy('send');
    setError(null);
    try {
      // Only existing accounts can sign in. Give unknown addresses the same next step.
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL, shouldCreateUser: false },
      });
      if (error && !isNoAccount(error) && error.status !== 429) {
        setError('retry');
        return;
      }
      if (error?.status === 429) setError('rate');
      startCooldown();
      setEnteringCode(true);
      setCode('');
      input.current?.focus();
    } catch {
      setError('retry');
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!enteringCode) return send();
    if (busy) return;
    if (!/^\d{8}$/.test(code)) {
      setError('invalid');
      input.current?.focus();
      return;
    }
    setBusy('verify');
    setError(null);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
      if (error) {
        setError(error.status === 429 ? 'rate' : !error.status || error.status >= 500 ? 'retry' : 'invalid');
        input.current?.select();
      }
    } catch {
      setError('retry');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Box className="brand-backdrop">
      <div className="brand-art" aria-hidden />
      <Paper className="brand-card login-card" p={{ base: 24, sm: 32 }} maw={420} w="100%">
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
          <form onSubmit={submit}>
            {enteringCode ? (
              <>
                <Text size="sm" role="status" mb="sm" style={{ overflowWrap: 'anywhere' }}>
                  {t(
                    'Check your email for an 8-digit code.',
                    'Email mein 8 digit ka code dekhein.',
                    'ईमेल में 8 अंकों का कोड देखें।',
                  )}
                  <br />
                  {email.trim()}
                </Text>
                <TextInput
                  ref={input}
                  label={t('Sign-in code', 'Sign-in code', 'साइन इन कोड')}
                  autoFocus
                  name="otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  autoCapitalize="none"
                  spellCheck={false}
                  type="text"
                  size="md"
                  styles={{ input: { letterSpacing: '0.2em', fontVariantNumeric: 'tabular-nums' } }}
                  required
                  readOnly={!!busy}
                  value={code}
                  onChange={(e) => {
                    setCode(normalizeCode(e.currentTarget.value));
                    setError(null);
                  }}
                />
              </>
            ) : (
              <TextInput
                label={t('Email', 'Email', 'ईमेल')}
                type="email"
                size="md"
                autoComplete="email"
                placeholder="you@example.com"
                required
                readOnly={!!busy}
                value={email}
                onChange={(e) => {
                  setEmail(e.currentTarget.value);
                  setError(null);
                }}
              />
            )}
            {error && (
              <Text c="red" size="sm" mt="sm" role="alert">
                {error === 'rate'
                  ? t(
                      'Please wait a minute before trying again.',
                      'Ek minute baad phir koshish karein.',
                      'एक मिनट बाद फिर कोशिश करें।',
                    )
                  : error === 'invalid'
                    ? t(
                        'Check the latest 8-digit code or request a new one.',
                        'Latest 8 digit ka code dekhein ya naya mangayein.',
                        'नया 8 अंकों का कोड जाँचें या दोबारा मँगाएँ।',
                      )
                    : t(
                        'Couldn’t connect. Please try again.',
                        'Connection nahi hua. Phir koshish karein.',
                        'कनेक्ट नहीं हो पाया। फिर कोशिश करें।',
                      )}
              </Text>
            )}
            <Button
              type="submit"
              fullWidth
              mt="lg"
              mih={46}
              loading={busy === (enteringCode ? 'verify' : 'send')}
              disabled={!!busy}
            >
              {enteringCode
                ? t('Sign in', 'Sign in', 'साइन इन करें')
                : t('Email me a code', 'Email par code bhejein', 'ईमेल पर कोड भेजें')}
            </Button>
            {!enteringCode && (
              <Button
                type="button"
                variant="subtle"
                fullWidth
                mt="xs"
                mih={44}
                disabled={!!busy}
                onClick={(event) => {
                  if (!event.currentTarget.form?.reportValidity()) return;
                  setError(null);
                  setEnteringCode(true);
                }}
              >
                {t('I already have a code', 'Mere paas code hai', 'मेरे पास कोड है')}
              </Button>
            )}
            {enteringCode && (
              <>
                <Button
                  type="button"
                  variant="light"
                  fullWidth
                  mt="sm"
                  mih={44}
                  disabled={!!busy || seconds > 0}
                  loading={busy === 'send'}
                  onClick={send}
                >
                  {t('Resend code', 'Phir bhejein', 'फिर भेजें')}
                  {seconds > 0 && ` (${seconds}s)`}
                </Button>
                <Button
                  type="button"
                  variant="subtle"
                  fullWidth
                  mt={4}
                  mih={44}
                  disabled={!!busy}
                  onClick={() => {
                    setEnteringCode(false);
                    setCode('');
                    setError(null);
                  }}
                >
                  {t('Change email', 'Email badlein', 'ईमेल बदलें')}
                </Button>
              </>
            )}
          </form>
        </Box>
      </Paper>
    </Box>
  );
}
