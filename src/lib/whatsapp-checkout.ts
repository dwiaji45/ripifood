export type FulfillmentMode = "Datang" | "Pickup" | "Delivery";
export type PaymentMethod = "QRIS" | "Transfer" | "Cash";
export type ProductType = "Minuman" | "Makanan";
export type ProductCategory = "Best Seller" | "Signature" | "Bundle";

export const MODES: FulfillmentMode[] = ["Datang", "Pickup", "Delivery"];
export const PAYMENTS: PaymentMethod[] = ["QRIS", "Transfer", "Cash"];
export const PREORDER_MIN_QTY = 15;

export interface MenuAddon {
  name: string;
  priceIdr: number;
}

export interface MenuProduct {
  id: string;
  name: string;
  type: ProductType;
  category: ProductCategory;
  description: string;
  priceIdr: number;
  jumboPriceIdr?: number;
  imageUrl: string;
  variants: string[];
  addons: MenuAddon[];
  available: boolean;
}

export interface StoreSettings {
  brandName: string;
  logoUrl: string;
  whatsappRaw: string;
  instagram?: string;
  hoursLabel: string;
  openHourWib: number;
  closeHourWib: number;
  packagingFeeIdr: number;
  deliveryFeeIdr: number;
  qrisImageUrl?: string;
  bankInfo?: string;
  isClosed?: boolean;
  closedNote?: string;
}

export interface CheckoutItem {
  productId?: string;
  name: string;
  variant?: string;
  addons?: string[];
  unitPriceIdr: number;
  qty: number;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  brandName: "RiPi Food",
  logoUrl: "/logo.jpg",
  whatsappRaw: "083874105477",
  hoursLabel: "Setiap hari 10.00 - 20.00 WIB",
  openHourWib: 10,
  closeHourWib: 20,
  packagingFeeIdr: 2000,
  deliveryFeeIdr: 10000,
};

export function normalizeWaMe(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "6283874105477";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return `62${digits}`;
}

export function formatIdr(amount: number): string {
  return "Rp " + Math.max(0, Math.round(amount)).toLocaleString("id-ID");
}

const wibParts = (now: Date) => {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
  return { date, time, hour: Number(time.slice(0, 2)) };
};

export function getKitchenStatusWib(now: Date, hoursLabel: string, openHourWib: number, closeHourWib: number) {
  const { time, hour } = wibParts(now);
  const isOpen = hour >= openHourWib && hour < closeHourWib;
  const localTimeLabel = time.replace(":", ".");
  return {
    isOpen,
    localTimeLabel,
    note: isOpen ? `Dapur buka (${localTimeLabel} WIB)` : `Di luar jam buka (${hoursLabel})`,
  };
}

export function isKitchenOpen(settings: StoreSettings, now = new Date()): boolean {
  const { hour } = wibParts(now);
  return hour >= settings.openHourWib && hour < settings.closeHourWib;
}

/** Tanggal pre-order paling cepat: besok (WIB). */
export const earliestPreorderDate = (now = new Date()) => wibParts(new Date(now.getTime() + 86_400_000)).date;

export function checkSchedule(date: string, time: string, settings: StoreSettings): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return "Isi tanggal dan jam siap.";
  if (date < earliestPreorderDate()) return "Pre-Order paling cepat untuk besok (H-1).";
  const [h, m] = time.split(":").map(Number);
  const minutes = h * 60 + m;
  if (m > 59 || minutes < settings.openHourWib * 60 || minutes > settings.closeHourWib * 60) {
    return `Jam siap harus di antara jam buka (${settings.hoursLabel}).`;
  }
  return null;
}

const clean = (input: string | undefined, maxLen: number) =>
  (input || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  QRIS: "QRIS", Transfer: "Transfer Bank", Cash: "Cash / Tunai",
};

export function buildRipiWhatsAppCheckout(payload: {
  orderCode: string;
  customerName: string;
  customerPhone?: string;
  address?: string;
  notes?: string;
  fulfillmentMode: FulfillmentMode;
  payment: PaymentMethod;
  schedule?: { date: string; time: string }; // diisi = Pre-Order pesanan banyak
  items: CheckoutItem[];
  settings: StoreSettings;
  now?: Date;
}) {
  const { settings, schedule, fulfillmentMode: mode, payment } = payload;
  const maxQty = schedule ? 500 : 50;
  const items = payload.items.map((item) => {
    const qty = Math.min(maxQty, Math.max(1, Math.floor(item.qty)));
    const unit = Math.max(0, Math.floor(item.unitPriceIdr));
    return {
      name: clean(item.name, 80),
      detail: [item.variant, ...(item.addons || [])].map((v) => clean(v, 40)).filter(Boolean).join(", "),
      qty,
      total: unit * qty,
    };
  });

  const subtotalIdr = items.reduce((sum, i) => sum + i.total, 0);
  // Makan di tempat (Datang) tidak kena biaya kemasan.
  const packagingFeeIdr = items.length && mode !== "Datang" ? settings.packagingFeeIdr : 0;
  const deliveryFeeIdr = items.length && mode === "Delivery" ? settings.deliveryFeeIdr : 0;
  const totalIdr = subtotalIdr + packagingFeeIdr + deliveryFeeIdr;
  const dpIdr = schedule ? Math.ceil(totalIdr / 2) : 0;
  const isPreOrder = Boolean(schedule) || !isKitchenOpen(settings, payload.now);
  const now = wibParts(payload.now ?? new Date());
  const address = clean(payload.address, 180);
  const notes = clean(payload.notes, 240);
  const phone = clean(payload.customerPhone, 25);

  const message = [
    `Halo *${settings.brandName}*, saya mau ${schedule ? "Pre-Order pesanan banyak" : "pesan"}:`,
    `Kode Order: *${clean(payload.orderCode, 24)}*`,
    `Nama: ${clean(payload.customerName, 60) || "Pelanggan"}`,
    phone ? `No. WA: ${phone}` : null,
    `Layanan: *${mode}${isPreOrder ? " (Pre-Order)" : ""}*`,
    schedule ? `Jadwal siap: ${schedule.date} pukul ${clean(schedule.time, 5)} WIB` : null,
    mode === "Delivery" && address ? `Alamat: ${address}` : null,
    `Pembayaran: ${PAYMENT_LABEL[payment]}`,
    `Waktu pesan: ${now.date} ${now.time} WIB`,
    "",
    ...items.map((i, n) => `${n + 1}. ${i.name}${i.detail ? ` (${i.detail})` : ""} x${i.qty} = ${formatIdr(i.total)}`),
    "",
    `Subtotal: ${formatIdr(subtotalIdr)}`,
    packagingFeeIdr ? `Biaya kemasan: ${formatIdr(packagingFeeIdr)}` : null,
    deliveryFeeIdr ? `Ongkir: ${formatIdr(deliveryFeeIdr)}` : null,
    `Total: *${formatIdr(totalIdr)}*`,
    dpIdr ? `DP 50%: *${formatIdr(dpIdr)}*` : null,
    notes ? `Catatan: ${notes}` : null,
  ].filter((line): line is string => line !== null).join("\n");

  return {
    url: `https://wa.me/${normalizeWaMe(settings.whatsappRaw)}?text=${encodeURIComponent(message)}`,
    message, isPreOrder, subtotalIdr, packagingFeeIdr, deliveryFeeIdr, totalIdr, dpIdr,
  };
}
