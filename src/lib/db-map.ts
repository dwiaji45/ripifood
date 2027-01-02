import type { MenuProduct, StoreSettings } from "./whatsapp-checkout";
import { DEFAULT_SETTINGS } from "./whatsapp-checkout";
import type { D1 } from "./db";

export function toProduct(r: Record<string, any>): MenuProduct {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    category: r.category,
    description: r.description,
    priceIdr: r.price_idr,
    jumboPriceIdr: r.jumbo_price_idr ?? undefined,
    imageUrl: r.image_url,
    variants: JSON.parse(r.variants || "[]"),
    addons: JSON.parse(r.addons || "[]"),
    available: Boolean(r.available),
  };
}

export const toOrder = (r: Record<string, any>) => ({
  ...r,
  is_preorder: Boolean(r.is_preorder),
  items: JSON.parse(r.items || "[]"),
});

export async function loadSettings(db: D1): Promise<StoreSettings> {
  const row = await db.prepare("SELECT data FROM settings WHERE id = 1").first<{ data: string }>();
  return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.data) : {}) };
}
