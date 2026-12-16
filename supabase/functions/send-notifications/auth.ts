// Who may call send-notifications. No imports, so the web test suite can run it.
//
// Only the project's own service-role key is accepted: the bearer token must be exactly the key Supabase injects as
// SUPABASE_SERVICE_ROLE_KEY. Reading the token's "role" claim is not enough, because anyone can write a token that
// claims role=service_role; only the key itself proves the caller holds it. The cron job (migration 0061) sends the
// key from the Vault secret 'service_role_key', so after rotating the key that Vault secret must be updated too.

// The token from an "Authorization: Bearer <token>" header, or null.
export function bearer(header: string | null | undefined): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '');
  return m ? m[1] : null;
}

// Compares in constant time for equal lengths, so the reply time does not reveal how much of a guess was right.
export function sameSecret(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

// True only when the caller sent the service-role key. A missing or empty key on the server refuses everyone.
export function isServiceCaller(authorization: string | null | undefined, serviceKey: string | null | undefined): boolean {
  const token = bearer(authorization);
  if (!token || !serviceKey) return false;
  return sameSecret(token, serviceKey);
}
