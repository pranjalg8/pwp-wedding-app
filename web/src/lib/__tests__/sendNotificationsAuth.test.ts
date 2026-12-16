import { describe, expect, it } from 'vitest';
import { bearer, isServiceCaller, sameSecret } from '../../../../supabase/functions/send-notifications/auth';

// A made-up token in JWT shape: header.payload.signature, with any signature the caller likes.
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const forged = (claims: Record<string, unknown>) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.not-a-real-signature`;

// Stands in for the real key, which is never in the repo.
const KEY = forged({ role: 'service_role', iss: 'supabase', ref: 'test' }).replace('not-a-real-signature', 'the-real-signature');

describe('send-notifications caller check', () => {
  it('accepts the service-role key itself', () => {
    expect(isServiceCaller(`Bearer ${KEY}`, KEY)).toBe(true);
    expect(isServiceCaller(`bearer ${KEY}`, KEY)).toBe(true);
  });

  it('refuses a token that only claims role=service_role (the old check let this through)', () => {
    expect(isServiceCaller(`Bearer ${forged({ role: 'service_role' })}`, KEY)).toBe(false);
    expect(isServiceCaller(`Bearer ${forged({ role: 'service_role', iss: 'supabase', ref: 'test' })}`, KEY)).toBe(false);
  });

  it('refuses the anon key, a user token, a missing header and a near miss', () => {
    expect(isServiceCaller(`Bearer ${forged({ role: 'anon' })}`, KEY)).toBe(false);
    expect(isServiceCaller(`Bearer ${forged({ role: 'authenticated', sub: 'x' })}`, KEY)).toBe(false);
    expect(isServiceCaller(null, KEY)).toBe(false);
    expect(isServiceCaller('', KEY)).toBe(false);
    expect(isServiceCaller(KEY, KEY)).toBe(false); // no "Bearer"
    expect(isServiceCaller(`Bearer ${KEY.slice(0, -1)}`, KEY)).toBe(false);
    expect(isServiceCaller(`Bearer ${KEY}x`, KEY)).toBe(false);
  });

  it('refuses everyone when the server has no key', () => {
    expect(isServiceCaller(`Bearer ${KEY}`, undefined)).toBe(false);
    expect(isServiceCaller('Bearer ', '')).toBe(false);
  });

  it('reads the bearer token and compares whole strings', () => {
    expect(bearer('Bearer abc')).toBe('abc');
    expect(bearer('Bearer a b')).toBe(null);
    expect(bearer('Basic abc')).toBe(null);
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abd')).toBe(false);
    expect(sameSecret('abc', 'abcd')).toBe(false);
    expect(sameSecret('', '')).toBe(true);
  });
});
