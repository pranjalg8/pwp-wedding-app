import { Names } from '../components/Names';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Paper, Text, TextInput, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { isNoAccount, normalizeCode } from '../lib/signIn';

export function Login() {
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
        <Title order={1} ta="center" fw={400}>
          <Names large />
        </Title>
        <Text c="dimmed" size="sm" ta="center" mt="sm">
          Our wedding planner, 12 to 16 February 2027
        </Text>

        <Box mt="xl">
          <form onSubmit={submit}>
            {enteringCode ? (
              <>
                <Text size="sm" role="status" mb="sm" style={{ overflowWrap: 'anywhere' }}>
                  {'Check your email for an 8-digit code.'}
                  <br />
                  {email.trim()}
                </Text>
                <TextInput
                  ref={input}
                  label={'Sign-in code'}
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
                label={'Email'}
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
                  ? 'Please wait a minute before trying again.'
                  : error === 'invalid'
                    ? 'Check the latest 8-digit code or request a new one.'
                    : 'Couldn’t connect. Please try again.'}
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
              {enteringCode ? 'Sign in' : 'Email me a code'}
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
                {'I already have a code'}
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
                  {'Resend code'}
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
                  {'Change email'}
                </Button>
              </>
            )}
          </form>
        </Box>
      </Paper>
    </Box>
  );
}
