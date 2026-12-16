// CORS for the signed-in functions (budget-review, doc-extract, kb-chat, wishlist-fetch). No imports, so the web
// test suite can run it.
//
// The request's Origin is echoed back only when it is on the allow-list; otherwise no allow-origin header is sent
// and the browser blocks the reply. Headers are built per request, because the answer depends on who is asking.
// Allowed: the app's own address, the local dev server, and anything listed in the optional APP_ORIGINS secret
// (comma separated, e.g. "https://example.org,https://staging.example.org").
// The public functions (share, wishlist, invite-rsvp, invite-schedule) keep their own settings.

export const DEFAULT_ORIGINS = ['https://pranjalg8.github.io', 'http://localhost:5173'];

export function allowedOrigins(extra?: string | null): string[] {
  const more = (extra ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s && s !== '*');
  return [...DEFAULT_ORIGINS, ...more];
}

export function corsHeaders(origin: string | null | undefined, allowHeaders: string, extra?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Headers': allowHeaders,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  if (origin && allowedOrigins(extra).includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

// What the functions call: reads the Origin from the request and APP_ORIGINS from the environment.
export function corsFor(req: Request, allowHeaders: string): Record<string, string> {
  const extra = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get('APP_ORIGINS');
  return corsHeaders(req.headers.get('Origin'), allowHeaders, extra);
}
