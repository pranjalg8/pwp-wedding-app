import { describe, expect, it } from 'vitest';
import { allowedOrigins, corsFor, corsHeaders } from '../../../../supabase/functions/_shared/cors';

const H = 'content-type, authorization';

describe('corsHeaders', () => {
  it('echoes the app and local dev origins', () => {
    for (const o of ['https://pranjalg8.github.io', 'http://localhost:5173']) {
      const h = corsHeaders(o, H);
      expect(h['Access-Control-Allow-Origin']).toBe(o);
      expect(h.Vary).toBe('Origin');
      expect(h['Access-Control-Allow-Headers']).toBe(H);
    }
  });
  it('sends no allow-origin for other, missing or look-alike origins', () => {
    for (const o of ['https://evil.example', 'null', '', null, undefined, 'https://pranjalg8.github.io.evil.example', 'http://pranjalg8.github.io', 'https://pranjalg8.github.io/', 'http://localhost:3000', '*']) {
      const h = corsHeaders(o, H);
      expect(h, String(o)).not.toHaveProperty('Access-Control-Allow-Origin');
      expect(h.Vary).toBe('Origin');
    }
  });
  it('adds APP_ORIGINS, ignoring blanks, trailing slashes and wildcards', () => {
    const extra = ' https://staging.example.org/ ,, * ,https://b.example.org';
    expect(allowedOrigins(extra)).toEqual(['https://pranjalg8.github.io', 'http://localhost:5173', 'https://staging.example.org', 'https://b.example.org']);
    expect(corsHeaders('https://staging.example.org', H, extra)['Access-Control-Allow-Origin']).toBe('https://staging.example.org');
    expect(corsHeaders('https://other.example.org', H, extra)).not.toHaveProperty('Access-Control-Allow-Origin');
    expect(corsHeaders('*', H, extra)).not.toHaveProperty('Access-Control-Allow-Origin');
  });
  it('is built per request', () => {
    const a = corsFor(new Request('https://x.test', { headers: { Origin: 'https://pranjalg8.github.io' } }), H);
    const b = corsFor(new Request('https://x.test', { headers: { Origin: 'https://evil.example' } }), H);
    expect(a['Access-Control-Allow-Origin']).toBe('https://pranjalg8.github.io');
    expect(b).not.toHaveProperty('Access-Control-Allow-Origin');
  });
});
