import { authorize, promoError, promoJson } from '@/lib/promo/api';
import { getPromoVersionStore } from '@/lib/promo/versionStore';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/promo/versions/:id — one of the rep's own versions, with its design. */
export async function GET(req: Request, { params }: Ctx) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    const version = await getPromoVersionStore().get(auth.owner, id);
    if (!version) return promoError('not found', 404);
    return promoJson({ version });
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'load failed', 500);
  }
}

/** PATCH /api/promo/versions/:id { name } — rename. */
export async function PATCH(req: Request, { params }: Ctx) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 200) : '';
  if (!name) return promoError('name required', 400);
  try {
    const ok = await getPromoVersionStore().rename(auth.owner, id, name);
    return ok ? promoJson({ ok: true }) : promoError('not found', 404);
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'rename failed', 500);
  }
}

/** DELETE /api/promo/versions/:id */
export async function DELETE(req: Request, { params }: Ctx) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    const ok = await getPromoVersionStore().remove(auth.owner, id);
    return ok ? promoJson({ ok: true }) : promoError('not found', 404);
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'delete failed', 500);
  }
}
