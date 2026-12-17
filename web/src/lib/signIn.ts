// What Supabase answers to a sign-in link request (shouldCreateUser: false) for an address with no account.
export const isNoAccount = (e: { message?: string; code?: string }) =>
  e.code === 'otp_disabled' || e.code === 'signup_disabled' || /signups? not allowed/i.test(e.message ?? '');
