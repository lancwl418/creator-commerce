import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Product images the host passes in by URL (`product_image_url`), for
 * products that are not in our product source.
 *
 * Our server fetches these on the rep's behalf (the canvas needs them
 * same-origin), so the URL is checked before anything is fetched:
 *   - http(s) only, no user:password, no IP addresses or local names;
 *   - every address the host name resolves to must be public;
 *   - PROMO_IMAGE_HOSTS (space-separated host names, "*.example.com" allowed)
 *     limits it to the host's own image servers. Unset = any public https
 *     host (testing); set it before going live;
 *   - the answer must be a png / jpeg / webp / gif image, at most 15 MB.
 */

export const HOST_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

function allowedHosts(): string[] {
  return (process.env.PROMO_IMAGE_HOSTS ?? '')
    .split(/\s+/)
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function hostMatches(host: string, pattern: string): boolean {
  if (pattern.startsWith('*.')) return host.endsWith(pattern.slice(1)) && host.length > pattern.length - 1;
  return host === pattern;
}

/**
 * Checks that don't need the network. Returns the normalized URL, or an
 * error message fit to show the rep.
 */
export function checkHostImageUrl(raw: string | undefined | null): { ok: true; url: string } | { ok: false; error: string } {
  const value = raw?.trim() ?? '';
  if (!value) return { ok: false, error: 'Product image URL is empty' };
  if (value.length > 2000) return { ok: false, error: 'Product image URL is too long' };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: 'Product image URL is not a valid address' };
  }
  const hosts = allowedHosts();
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && hosts.length > 0)) {
    return { ok: false, error: 'Product image URL must start with https://' };
  }
  if (url.username || url.password) return { ok: false, error: 'Product image URL must not contain a login' };
  if (isIP(host) || host === 'localhost' || !host.includes('.') || /\.(local|internal|localhost)$/.test(host)) {
    return { ok: false, error: 'Product image URL must use a public host name' };
  }
  if (hosts.length > 0 && !hosts.some((p) => hostMatches(host, p))) {
    return { ok: false, error: `Product images from ${host} are not allowed` };
  }
  return { ok: true, url: url.toString() };
}

function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = address.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
  return (
    v6 === '::' || v6 === '::1' ||
    v6.startsWith('fc') || v6.startsWith('fd') ||
    v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb') ||
    v6.startsWith('ff')
  );
}

async function assertPublicHost(host: string): Promise<void> {
  const addresses = await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (addresses.length === 0) throw new HostImageError('Product image host could not be found', 404);
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new HostImageError('Product image URL must use a public host name', 400);
  }
}

export class HostImageError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Fetch a host product image after the checks above. Throws HostImageError. */
export async function fetchHostImage(raw: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  let current = raw;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const checked = checkHostImageUrl(current);
    if (!checked.ok) throw new HostImageError(checked.error, 400);
    const url = new URL(checked.url);
    await assertPublicHost(url.hostname);

    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'DesignEngine-Promo/1.0', Accept: 'image/*' },
    }).catch(() => {
      throw new HostImageError('Product image could not be downloaded', 502);
    });

    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      if (!next) throw new HostImageError('Product image could not be downloaded', 502);
      current = new URL(next, url).toString();
      continue;
    }
    if (!res.ok) throw new HostImageError(`Product image returned ${res.status}`, res.status === 404 ? 404 : 502);

    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(contentType)) {
      throw new HostImageError('Product image URL is not a PNG, JPEG, WebP or GIF image', 415);
    }
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > HOST_IMAGE_MAX_BYTES) throw new HostImageError('Product image is larger than 15 MB', 413);

    const reader = res.body?.getReader();
    if (!reader) throw new HostImageError('Product image could not be downloaded', 502);
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > HOST_IMAGE_MAX_BYTES) {
        await reader.cancel();
        throw new HostImageError('Product image is larger than 15 MB', 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { bytes, contentType };
  }
  throw new HostImageError('Product image URL redirects too many times', 502);
}
