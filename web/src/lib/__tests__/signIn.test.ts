import { describe, expect, it } from 'vitest';
import { isNoAccount } from '../signIn';

describe('isNoAccount', () => {
  it('spots the replies Supabase gives for an address with no account', () => {
    expect(isNoAccount({ code: 'otp_disabled', message: 'Signups not allowed for otp' })).toBe(true);
    expect(isNoAccount({ message: 'Signups not allowed for this instance' })).toBe(true);
    expect(isNoAccount({ code: 'signup_disabled' })).toBe(true);
  });
  it('leaves other errors to be shown', () => {
    expect(isNoAccount({ code: 'over_email_send_rate_limit', message: 'Email rate limit exceeded' })).toBe(false);
    expect(isNoAccount({ message: 'Unable to validate email address: invalid format' })).toBe(false);
  });
});
