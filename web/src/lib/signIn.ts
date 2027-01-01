// What Supabase answers to a code request (shouldCreateUser: false) for an address with no account.
export const isNoAccount = (e: { message?: string; code?: string }) =>
  e.code === 'otp_disabled' || e.code === 'signup_disabled' || /signups? not allowed/i.test(e.message ?? '');

// Keep leading zeroes and accept grouped codes pasted from mail.
export const normalizeCode = (value: string) =>
  value.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966)).replace(/[\s-]/g, '');
