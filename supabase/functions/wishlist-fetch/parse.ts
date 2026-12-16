// Reading a product page for the wishlist's "fill from link". No imports, so the web test suite can run these.
// Everything here is best effort: stores often hide the price or block robots, and the planner then asks for the
// details by hand. What is found is only ever offered to the person adding the item, never saved on its own.

export const MAX_HTML = 1_500_000; // bytes read from a page
export const MAX_HOPS = 3; // redirects followed (short links like amzn.to and fkrt.cc redirect)
export const FETCH_TIMEOUT_MS = 8000; // the whole call, redirects and reading the page included

// Dotted IPv4 (already in the normal a.b.c.d form) to four numbers, or null.
function ipv4Parts(v: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] : null;
}

function privateV4(p: number[]): boolean {
  const [a, b, c] = p;
  if (p.some((n) => n > 255)) return true;
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) || a >= 224
  );
}

// An IPv6 address as eight 16-bit groups, or null when it does not parse. Handles "::" and a trailing dotted IPv4.
function ipv6Groups(v: string): number[] | null {
  v = v.split('%')[0];
  let tail: number[] = [];
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(v);
  if (dotted) {
    const p = ipv4Parts(dotted[1]);
    if (!p || p.some((n) => n > 255)) return null;
    tail = [(p[0] << 8) | p[1], (p[2] << 8) | p[3]];
    v = v.slice(0, v.length - dotted[1].length) + '0:0';
  }
  const halves = v.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string) => (s === '' ? [] : s.split(':'));
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const out = all.map((g) => parseInt(g, 16));
  if (tail.length) {
    out[6] = tail[0];
    out[7] = tail[1];
  }
  return out;
}

// An address a public web page can never legitimately live at: private, loopback, link-local, CGNAT, multicast,
// reserved, cloud metadata, and IPv6 unique-local / link-local / IPv4-mapped forms of any of these. Anything that
// does not parse as an address counts as private.
export function privateIp(ip: string): boolean {
  const v = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (v.includes(':')) {
    const g = ipv6Groups(v);
    if (!g) return true;
    const v4 = (hi: number, lo: number) => privateV4([hi >> 8, hi & 255, lo >> 8, lo & 255]);
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) return v4(g[6], g[7]); // ::ffff:a.b.c.d, ::a.b.c.d
    if (g.slice(0, 4).every((x) => x === 0) && g[4] === 0xffff && g[5] === 0) return v4(g[6], g[7]); // ::ffff:0:a.b.c.d
    if (g[0] === 0x64 && g[1] === 0xff9b) return v4(g[6], g[7]); // 64:ff9b::/96 NAT64
    if (g[0] === 0x2002) return v4(g[1], g[2]); // 6to4
    if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
    return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00 || (g[0] === 0x2001 && g[1] === 0xdb8);
  }
  const p = ipv4Parts(v);
  return p ? privateV4(p) : true;
}

const IP_LITERAL = /^(\d{1,3}\.){3}\d{1,3}$|:/;

// Only plain https addresses to public hosts on the default port. Returns the parsed address or why not. The URL
// parser has already turned decimal, octal and hex IPv4 forms (2130706433, 0177.0.0.1, 0x7f.1) into dotted form, and
// any all-digits or numeric-looking host that is not a valid address is rejected by it or caught below.
export function checkFetchUrl(raw: string): { url: URL } | { error: string } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { error: 'That does not look like a web address.' };
  }
  if (url.protocol !== 'https:') return { error: 'Only https addresses work.' };
  if (url.username || url.password) return { error: 'That address has a login in it.' };
  if (url.port && url.port !== '443') return { error: 'That address uses an unusual port.' };
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || (!host.includes('.') && !IP_LITERAL.test(host))) {
    return { error: 'That address is not a public website.' };
  }
  if (IP_LITERAL.test(host)) return privateIp(host) ? { error: 'That address is not a public website.' } : { url };
  // A name whose last part is all digits or hex-ish (e.g. 0x7f.1) is an IP in disguise: refuse.
  if (/^(0x[0-9a-f]*|\d+)$/i.test(host.split('.').pop() ?? '')) return { error: 'That address is not a public website.' };
  return { url };
}

// The next stop of a redirect, checked like a first address. Relative locations are resolved against the current page.
export function nextHop(location: string, from: URL): { url: URL } | { error: string } {
  let abs: string;
  try {
    abs = new URL(location, from).toString();
  } catch {
    return { error: 'That link redirects somewhere that is not a web address.' };
  }
  return checkFetchUrl(abs);
}

export function storeName(raw: string): string | null {
  let host: string;
  try {
    host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  const known: [RegExp, string][] = [
    [/(^|\.)amazon\.|(^|\.)amzn\./, 'Amazon'],
    [/(^|\.)flipkart\.com$|(^|\.)fkrt\./, 'Flipkart'],
    [/(^|\.)myntra\.com$/, 'Myntra'],
    [/(^|\.)ikea\./, 'IKEA'],
    [/(^|\.)pepperfry\.com$/, 'Pepperfry'],
    [/(^|\.)urbanladder\.com$/, 'Urban Ladder'],
    [/(^|\.)meesho\.com$/, 'Meesho'],
    [/(^|\.)croma\.com$/, 'Croma'],
    [/(^|\.)nykaa\.com$/, 'Nykaa'],
    [/(^|\.)ajio\.com$/, 'Ajio'],
    [/(^|\.)bigbasket\.com$/, 'BigBasket'],
    [/(^|\.)hometown\.in$/, 'HomeTown'],
    [/(^|\.)woodenstreet\.com$/, 'Wooden Street'],
  ];
  for (const [re, name] of known) if (re.test(host)) return name;
  return host || null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—' };
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
function safeChar(code: number) {
  return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
}

// The content of the first <meta> tag whose property, name or itemprop is one of `names` (any attribute order).
export function meta(html: string, names: string[]): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const name of names) {
    for (const tag of tags) {
      const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
      if (key !== name.toLowerCase()) continue;
      const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(tag);
      const value = (content?.[1] ?? content?.[2] ?? '').trim();
      if (value) return decodeEntities(value);
    }
  }
  return null;
}

// "₹1,299.00", "Rs. 1299", 1299 -> 1299 (whole rupees). Nothing usable -> null.
export function rupees(v: unknown): number | null {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '';
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(s.replace(/\s/g, ''));
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(/,/g, '')));
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? n : null;
}

// deno-lint-ignore no-explicit-any
type Json = any;

function* walk(node: Json): Generator<Json> {
  if (Array.isArray(node)) for (const n of node) yield* walk(n);
  else if (node && typeof node === 'object') {
    yield node;
    for (const v of Object.values(node)) if (v && typeof v === 'object') yield* walk(v);
  }
}

const list = (v: Json): Json[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const isProduct = (n: Json) => list(n?.['@type']).some((t) => /^Product$/i.test(String(t)));

function firstString(v: Json): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (Array.isArray(v)) for (const x of v) { const s = firstString(x); if (s) return s; }
  if (v && typeof v === 'object') return firstString(v.url ?? v.contentUrl);
  return null;
}

function offerPrices(offers: Json): { lo: number | null; hi: number | null } {
  let lo: number | null = null;
  let hi: number | null = null;
  for (const o of list(offers)) {
    const cur = String(o?.priceCurrency ?? 'INR').toUpperCase();
    if (cur !== 'INR') continue;
    for (const v of [o?.price, o?.lowPrice, o?.highPrice]) {
      const n = rupees(v);
      if (n == null) continue;
      lo = lo == null ? n : Math.min(lo, n);
      hi = hi == null ? n : Math.max(hi, n);
    }
  }
  return { lo, hi };
}

export type Found = { title: string | null; image: string | null; price_min: number | null; price_max: number | null };

// Light clean-up of store page titles: "Name : Amazon.in: Home & Kitchen" -> "Name".
export function cleanTitle(raw: string): string {
  let t = decodeEntities(raw).replace(/\s+/g, ' ').trim();
  t = t.replace(/\s*[:|–-]\s*(?:Amazon\.in|Flipkart\.com|Buy\b|Shop\b).*$/i, '').replace(/\s+(?:online at|at best price).*$/i, '');
  return t.slice(0, 160).trim();
}

export function parseProduct(html: string, pageUrl: string): Found {
  let title: string | null = null;
  let image: string | null = null;
  let lo: number | null = null;
  let hi: number | null = null;

  for (const block of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: Json;
    try {
      data = JSON.parse(block[1].trim());
    } catch {
      continue;
    }
    for (const node of walk(data)) {
      if (!isProduct(node)) continue;
      title ??= firstString(node.name);
      image ??= firstString(node.image);
      const p = offerPrices(node.offers);
      if (p.lo != null && lo == null) { lo = p.lo; hi = p.hi; }
    }
  }

  title ??= meta(html, ['og:title', 'twitter:title']);
  if (!title) {
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (t) title = decodeEntities(t[1]);
  }
  image ??= meta(html, ['og:image', 'og:image:secure_url', 'twitter:image', 'twitter:image:src']);

  if (lo == null) {
    const currency = (meta(html, ['product:price:currency', 'og:price:currency', 'priceCurrency']) ?? 'INR').toUpperCase();
    const amount = currency === 'INR' ? rupees(meta(html, ['product:price:amount', 'og:price:amount', 'price'])) : null;
    if (amount != null) { lo = amount; hi = amount; }
  }

  let abs: string | null = null;
  if (image) {
    try {
      const u = new URL(decodeEntities(image), pageUrl);
      if (u.protocol === 'https:' || u.protocol === 'http:') abs = u.toString();
    } catch {
      abs = null;
    }
  }
  return { title: title ? cleanTitle(title) || null : null, image: abs, price_min: lo, price_max: hi };
}
