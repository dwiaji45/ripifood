export type FulfillmentMode = "Pickup" | "Delivery" | "Pre-Order";

export interface CheckoutItem {
  name: string;
  variant?: string;
  addons?: string[];
  unitPriceIdr: number;
  qty: number;
}

export interface CheckoutPayload {
  orderCode: string;
  customerName: string;
  customerPhone?: string;
  fulfillmentMode: FulfillmentMode;
  items: CheckoutItem[];
  packagingFeeIdr: number;
  deliveryFeeIdr: number;
  notes?: string;
  now?: Date;
}

export const RIPI_CONFIG = {
  brandName: "Es Teler Creamy Ripi",
  whatsappRaw: "083874105477",
  whatsappWaMe: "6283874105477",
  hoursLabel: "Setiap hari 10.00 - 17.00 WIB",
  openHourWib: 10,
  closeHourWib: 17,
  timeZone: "Asia/Jakarta",
  maxQtyPerItem: 50,
  maxNotesLength: 240,
};

export function formatIdr(amount: number): string {
  return "Rp " + Math.max(0, Math.round(amount)).toLocaleString("id-ID");
}

export function getKitchenStatusWib(now: Date = new Date()): {
  isOpen: boolean;
  localTimeLabel: string;
  note: string;
} {
  const localTimeLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: RIPI_CONFIG.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(now)
    .replace(":", ".");

  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: RIPI_CONFIG.timeZone,
      hour: "2-digit",
      hour12: false,
    }).format(now)
  );

  const isOpen = hour >= RIPI_CONFIG.openHourWib && hour < RIPI_CONFIG.closeHourWib;
  return {
    isOpen,
    localTimeLabel,
    note: isOpen
      ? `Dapur buka (${RIPI_CONFIG.hoursLabel})`
      : `Di luar jam buka (${RIPI_CONFIG.hoursLabel}) - otomatis dicatat sebagai Pre-Order`,
  };
}

function sanitizeText(input: string | undefined, maxLen: number): string {
  if (!input) return "";
  return input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function buildRipiWhatsAppCheckout(payload: CheckoutPayload): {
  url: string;
  message: string;
  effectiveMode: FulfillmentMode;
  subtotalIdr: number;
  totalIdr: number;
} {
  const kitchen = getKitchenStatusWib(payload.now);
  const effectiveMode: FulfillmentMode =
    !kitchen.isOpen && payload.fulfillmentMode !== "Pre-Order"
      ? "Pre-Order"
      : payload.fulfillmentMode;

  const safeItems = payload.items.map((item) => {
    const qty = Math.min(RIPI_CONFIG.maxQtyPerItem, Math.max(1, Math.floor(item.qty)));
    const unitPriceIdr = Math.max(0, Math.floor(item.unitPriceIdr));
    return {
      name: sanitizeText(item.name, 80),
      variant: sanitizeText(item.variant, 40),
      addons: (item.addons || []).map((a) => sanitizeText(a, 40)).filter(Boolean),
      unitPriceIdr,
      qty,
      lineTotalIdr: unitPriceIdr * qty,
    };
  });

  const subtotalIdr = safeItems.reduce((sum, i) => sum + i.lineTotalIdr, 0);
  const packagingFeeIdr =
    safeItems.length > 0 ? Math.max(0, Math.floor(payload.packagingFeeIdr)) : 0;
  const deliveryFeeIdr =
    safeItems.length > 0 && effectiveMode === "Delivery"
      ? Math.max(0, Math.floor(payload.deliveryFeeIdr))
      : 0;
  const totalIdr = subtotalIdr + packagingFeeIdr + deliveryFeeIdr;

  const customerName = sanitizeText(payload.customerName, 60) || "Pelanggan";
  const customerPhone = sanitizeText(payload.customerPhone, 25);
  const notes = sanitizeText(payload.notes, RIPI_CONFIG.maxNotesLength);

  const itemLines = safeItems
    .map((item, idx) => {
      const meta = [item.variant, ...item.addons].filter(Boolean).join(", ");
      const suffix = meta ? ` (${meta})` : "";
      return `${idx + 1}. ${item.name}${suffix} x${item.qty} = ${formatIdr(item.lineTotalIdr)}`;
    })
    .join("\n");

  const lines = [
    `Halo *${RIPI_CONFIG.brandName}*, saya mau pesan:`,
    `Kode Order: *${sanitizeText(payload.orderCode, 24)}*`,
    `Nama: ${customerName}`,
    customerPhone ? `No. HP: ${customerPhone}` : null,
    `Mode: *${effectiveMode}*`,
    `Waktu kirim (WIB): ${kitchen.localTimeLabel} (${kitchen.note})`,
    "",
    "Rincian Menu:",
    itemLines || "- (Keranjang kosong)",
    "",
    `Subtotal: ${formatIdr(subtotalIdr)}`,
    `Biaya Kemasan: ${formatIdr(packagingFeeIdr)}`,
    `Ongkir: ${formatIdr(deliveryFeeIdr)}`,
    `Total: *${formatIdr(totalIdr)}*`,
    notes ? `Catatan: ${notes}` : null,
  ].filter((line): line is string => line !== null);

  const message = lines.join("\n");
  const url = `https://wa.me/${RIPI_CONFIG.whatsappWaMe}?text=${encodeURIComponent(message)}`;

  return { url, message, effectiveMode, subtotalIdr, totalIdr };
}
