import type { MenuProduct } from "./whatsapp-checkout";

// Hanya "(+Rp X)" yang dihitung sebagai tambahan harga. "(Rp X)" adalah label, bukan tambahan.
const EXTRA = /\(\+\s*Rp\s*([\d.]+)\)/i;

export const cleanVariant = (variant: string) => variant.replace(EXTRA, "").trim();

export function getVariantExtra(item: MenuProduct, variant: string): number {
  const match = variant.match(EXTRA);
  if (match) return Number(match[1].replace(/\./g, "")) || 0;
  if (/cup jumbo/i.test(variant) && item.jumboPriceIdr && item.jumboPriceIdr > item.priceIdr) {
    return item.jumboPriceIdr - item.priceIdr;
  }
  return 0;
}

export function getUnitPrice(item: MenuProduct, variant: string, addons: string[]): number {
  const extras = addons.reduce(
    (sum, name) => sum + (item.addons.find((a) => a.name === name)?.priceIdr ?? 0),
    0
  );
  return item.priceIdr + getVariantExtra(item, variant) + extras;
}
