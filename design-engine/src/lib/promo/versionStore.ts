import { randomUUID } from 'node:crypto';
import { listArtworks } from './assets';
import type { PromoBaseType, PromoVersion, PromoVersionSummary } from './types';

/**
 * Storage for saved promo design versions.
 *
 * Every call is scoped to one owner (org + sales id), so a rep can only list,
 * open, rename or delete their own versions.
 *
 * - "supabase": table promo_design_versions (supabase/migrations/043_…),
 *   reached through PostgREST with the service role key, server side only.
 * - "memory": demo storage kept in this server process; lost on restart.
 */

export interface PromoOwner {
  org: string;
  salesId: string;
  salesName: string | null;
}

export interface NewPromoVersion {
  name: string;
  baseType: PromoBaseType;
  productSource: string | null;
  productId: string | null;
  baseImageUrl: string | null;
  baseWidth: number | null;
  baseHeight: number | null;
  design: unknown;
  thumbnailUrl: string | null;
}

export interface ListQuery {
  baseType: PromoBaseType;
  /** Required when baseType = product. */
  productSource?: string | null;
  productId?: string | null;
  /** Case-insensitive name search. */
  q?: string;
}

export interface PromoVersionStore {
  readonly kind: 'supabase' | 'memory';
  list(owner: PromoOwner, query: ListQuery): Promise<PromoVersionSummary[]>;
  get(owner: PromoOwner, id: string): Promise<PromoVersion | null>;
  create(owner: PromoOwner, input: NewPromoVersion): Promise<PromoVersion>;
  rename(owner: PromoOwner, id: string, name: string): Promise<boolean>;
  remove(owner: PromoOwner, id: string): Promise<boolean>;
}

const LIST_LIMIT = 200;

/* ──────────────────────────── Memory (demo) ──────────────────────────── */

interface MemoryRow extends Omit<PromoVersion, 'artworks'> {
  org: string;
  salesId: string;
}

const globalForPromo = globalThis as unknown as { __promoVersions?: MemoryRow[] };

class MemoryVersionStore implements PromoVersionStore {
  readonly kind = 'memory' as const;

  private get rows(): MemoryRow[] {
    if (!globalForPromo.__promoVersions) globalForPromo.__promoVersions = [];
    return globalForPromo.__promoVersions;
  }

  private owned(owner: PromoOwner) {
    return this.rows.filter((r) => r.org === owner.org && r.salesId === owner.salesId);
  }

  async list(owner: PromoOwner, query: ListQuery): Promise<PromoVersionSummary[]> {
    const q = query.q?.trim().toLowerCase();
    return this.owned(owner)
      .filter((r) => r.baseType === query.baseType)
      .filter((r) =>
        query.baseType === 'product'
          ? r.productSource === (query.productSource ?? null) && r.productId === (query.productId ?? null)
          : true,
      )
      .filter((r) => (q ? r.name.toLowerCase().includes(q) : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, LIST_LIMIT)
      .map(toSummary);
  }

  async get(owner: PromoOwner, id: string): Promise<PromoVersion | null> {
    const row = this.owned(owner).find((r) => r.id === id);
    return row ? stripOwner(row) : null;
  }

  async create(owner: PromoOwner, input: NewPromoVersion): Promise<PromoVersion> {
    const row: MemoryRow = {
      ...input,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      org: owner.org,
      salesId: owner.salesId,
    };
    this.rows.push(row);
    return stripOwner(row);
  }

  async rename(owner: PromoOwner, id: string, name: string): Promise<boolean> {
    const row = this.owned(owner).find((r) => r.id === id);
    if (!row) return false;
    row.name = name;
    return true;
  }

  async remove(owner: PromoOwner, id: string): Promise<boolean> {
    const idx = this.rows.findIndex((r) => r.id === id && r.org === owner.org && r.salesId === owner.salesId);
    if (idx === -1) return false;
    this.rows.splice(idx, 1);
    return true;
  }
}

function toSummary(v: Omit<PromoVersion, 'artworks'>): PromoVersionSummary {
  return {
    id: v.id,
    name: v.name,
    baseType: v.baseType,
    productSource: v.productSource,
    productId: v.productId,
    thumbnailUrl: v.thumbnailUrl,
    createdAt: v.createdAt,
  };
}

function stripOwner(row: MemoryRow): PromoVersion {
  const rest: Partial<MemoryRow> = { ...row };
  delete rest.org;
  delete rest.salesId;
  return { ...(rest as Omit<PromoVersion, 'artworks'>), artworks: listArtworks(row.design) };
}

/* ──────────────────────────── Supabase ──────────────────────────── */

const TABLE = 'promo_design_versions';
const SUMMARY_COLUMNS = 'id,name,base_type,product_source,product_id,thumbnail_url,created_at';
const FULL_COLUMNS = `${SUMMARY_COLUMNS},design,base_image_url,base_width,base_height`;

interface DbRow {
  id: string;
  name: string;
  base_type: PromoBaseType;
  product_source: string | null;
  product_id: string | null;
  thumbnail_url: string | null;
  created_at: string;
  design?: unknown;
  base_image_url?: string | null;
  base_width?: number | null;
  base_height?: number | null;
}

function fromDb(row: DbRow): PromoVersion {
  return {
    id: row.id,
    name: row.name,
    baseType: row.base_type,
    productSource: row.product_source,
    productId: row.product_id,
    thumbnailUrl: row.thumbnail_url,
    createdAt: row.created_at,
    design: row.design ?? null,
    baseImageUrl: row.base_image_url ?? null,
    baseWidth: row.base_width ?? null,
    baseHeight: row.base_height ?? null,
    artworks: listArtworks(row.design),
  };
}

/** PostgREST filter value: eq.<value>, URL-encoded. */
function eq(value: string): string {
  return `eq.${encodeURIComponent(value)}`;
}

class SupabaseVersionStore implements PromoVersionStore {
  readonly kind = 'supabase' as const;

  constructor(private readonly url: string, private readonly key: string) {}

  private async request(path: string, init: RequestInit & { prefer?: string } = {}): Promise<Response> {
    const { prefer, headers, ...rest } = init;
    const res = await fetch(`${this.url.replace(/\/$/, '')}/rest/v1/${path}`, {
      ...rest,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
        ...(headers as Record<string, string> | undefined),
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase ${res.status}: ${body.slice(0, 300)}`);
    }
    return res;
  }

  private ownerFilter(owner: PromoOwner): string {
    return `org=${eq(owner.org)}&sales_id=${eq(owner.salesId)}`;
  }

  async list(owner: PromoOwner, query: ListQuery): Promise<PromoVersionSummary[]> {
    const parts = [
      `select=${SUMMARY_COLUMNS}`,
      this.ownerFilter(owner),
      `base_type=${eq(query.baseType)}`,
      `order=created_at.desc`,
      `limit=${LIST_LIMIT}`,
    ];
    if (query.baseType === 'product') {
      parts.push(`product_source=${eq(query.productSource ?? '')}`, `product_id=${eq(query.productId ?? '')}`);
    }
    // Strip PostgREST pattern / list syntax from free text before ilike.
    const q = query.q?.replace(/[*,()%\\]/g, ' ').trim();
    if (q) parts.push(`name=ilike.${encodeURIComponent(`*${q}*`)}`);

    const res = await this.request(`${TABLE}?${parts.join('&')}`);
    const rows = (await res.json()) as DbRow[];
    return rows.map((r) => toSummary(fromDb(r)));
  }

  async get(owner: PromoOwner, id: string): Promise<PromoVersion | null> {
    if (!isUuid(id)) return null;
    const res = await this.request(
      `${TABLE}?select=${FULL_COLUMNS}&id=${eq(id)}&${this.ownerFilter(owner)}&limit=1`,
    );
    const rows = (await res.json()) as DbRow[];
    return rows[0] ? fromDb(rows[0]) : null;
  }

  async create(owner: PromoOwner, input: NewPromoVersion): Promise<PromoVersion> {
    const res = await this.request(`${TABLE}?select=${FULL_COLUMNS}`, {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({
        org: owner.org,
        sales_id: owner.salesId,
        sales_name: owner.salesName,
        name: input.name,
        base_type: input.baseType,
        product_source: input.productSource,
        product_id: input.productId,
        base_image_url: input.baseImageUrl,
        base_width: input.baseWidth,
        base_height: input.baseHeight,
        design: input.design,
        thumbnail_url: input.thumbnailUrl,
      }),
    });
    const rows = (await res.json()) as DbRow[];
    return fromDb(rows[0]);
  }

  async rename(owner: PromoOwner, id: string, name: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const res = await this.request(`${TABLE}?id=${eq(id)}&${this.ownerFilter(owner)}&select=id`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: JSON.stringify({ name, updated_at: new Date().toISOString() }),
    });
    return ((await res.json()) as unknown[]).length > 0;
  }

  async remove(owner: PromoOwner, id: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const res = await this.request(`${TABLE}?id=${eq(id)}&${this.ownerFilter(owner)}&select=id`, {
      method: 'DELETE',
      prefer: 'return=representation',
    });
    return ((await res.json()) as unknown[]).length > 0;
  }
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/* ──────────────────────────── Selection ──────────────────────────── */

let cached: PromoVersionStore | null = null;

/**
 * PROMO_VERSION_STORE=supabase|memory. When unset: Supabase if its URL and
 * service role key are present, otherwise the demo memory store.
 */
export function getPromoVersionStore(): PromoVersionStore {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const wanted = process.env.PROMO_VERSION_STORE?.toLowerCase();

  if (wanted === 'memory' || (!wanted && !(url && key))) {
    cached = new MemoryVersionStore();
  } else {
    if (!url || !key) {
      throw new Error('PROMO_VERSION_STORE=supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
    }
    cached = new SupabaseVersionStore(url, key);
  }
  return cached;
}
