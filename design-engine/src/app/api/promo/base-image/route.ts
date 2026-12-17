import { NextResponse } from 'next/server';
import { fetchHostImage, HostImageError } from '@/lib/promo/hostImage';

/**
 * GET /api/promo/base-image?url=<host product image URL>
 *
 * Serves a product image that the host passed in (`product_image_url`) from
 * our own origin, so the canvas can draw and export it. The URL is checked
 * before it is fetched (see lib/promo/hostImage.ts): public http(s) hosts
 * only, PROMO_IMAGE_HOSTS when set, image types only, at most 15 MB.
 */
export async function GET(req: Request) {
  const url = new URL(req.url).searchParams.get('url');
  if (!url) return NextResponse.json({ error: 'url required' }, { status: 400 });
  try {
    const { bytes, contentType } = await fetchHostImage(url);
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    const status = err instanceof HostImageError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Product image could not be loaded';
    return NextResponse.json({ error: message }, { status });
  }
}
