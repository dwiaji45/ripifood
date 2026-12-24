import type { MenuProduct, StoreSettings } from "./whatsapp-checkout";
import { DEFAULT_SETTINGS } from "./whatsapp-checkout";
import { supabase } from "./supabase";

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
    variants: r.variants ?? [],
    addons: r.addons ?? [],
    available: r.available,
  };
}

export function fromProduct(p: MenuProduct) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    category: p.category,
    description: p.description,
    price_idr: p.priceIdr,
    jumbo_price_idr: p.jumboPriceIdr ?? null,
    image_url: p.imageUrl,
    variants: p.variants,
    addons: p.addons,
    available: p.available,
    updated_at: new Date().toISOString(),
  };
}

export async function loadSettings(): Promise<StoreSettings> {
  if (!supabase) return DEFAULT_SETTINGS;
  const { data, error } = await supabase.from("settings").select("data").eq("id", 1).maybeSingle();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_SETTINGS, ...(data?.data ?? {}) };
}
