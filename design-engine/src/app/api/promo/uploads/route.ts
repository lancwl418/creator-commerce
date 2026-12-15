import { authorize, promoError, promoJson } from '@/lib/promo/api';
import { ALLOWED_IMAGE_TYPES, storeImageBytes } from '@/lib/promo/assets';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * POST /api/promo/uploads (multipart, field "file") — store a rep's own
 * product image to design on. Returns its URL; it is only linked from that
 * rep's own versions, never from product management.
 */
export async function POST(req: Request) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return promoError('file field required', 400);
  if (!ALLOWED_IMAGE_TYPES.has(file.type) || file.type === 'image/svg+xml') {
    return promoError(`unsupported type: ${file.type || 'unknown'}`, 400);
  }
  if (file.size > MAX_BYTES) return promoError('file too large (max 10 MB)', 400);

  try {
    const url = await storeImageBytes(new Uint8Array(await file.arrayBuffer()), file.type, 'bases');
    return promoJson({ url });
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'upload failed', 500);
  }
}
