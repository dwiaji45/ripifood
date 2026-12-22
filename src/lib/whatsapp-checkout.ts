export type FulfillmentMode = "Pickup" | "Delivery" | "Pre-Order";

export interface MenuAddon {
  name: string;
  priceIdr: number;
}

export interface MenuProduct {
  id: string;
  name: string;
  category: "Best Seller" | "Signature" | "Bundle";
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
  hoursLabel: string;
  openHourWib: number;
  closeHourWib: number;
  packagingFeeIdr: number;
  deliveryFeeIdr: number;
}

export interface CheckoutItem {
  productId?: string;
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
  address?: string;
  fulfillmentMode: FulfillmentMode;
  items: CheckoutItem[];
  packagingFeeIdr: number;
  deliveryFeeIdr: number;
  notes?: string;
  now?: Date;
  settings?: Partial<StoreSettings>;
}

export const RIPI_CONFIG = {
  brandName: "Es Teler Creamy Ripi",
  logoUrl: "",
  whatsappRaw: "083874105477",
  whatsappWaMe: "6283874105477",
  hoursLabel: "Setiap hari 10.00 - 17.00 WIB",
  openHourWib: 10,
  closeHourWib: 17,
  packagingFeeIdr: 2000,
  deliveryFeeIdr: 10000,
  timeZone: "Asia/Jakarta",
  maxQtyPerItem: 50,
  maxNotesLength: 240,
};

export const DEFAULT_SETTINGS: StoreSettings = {
  brandName: RIPI_CONFIG.brandName,
  logoUrl: "",
  whatsappRaw: RIPI_CONFIG.whatsappRaw,
  hoursLabel: RIPI_CONFIG.hoursLabel,
  openHourWib: RIPI_CONFIG.openHourWib,
  closeHourWib: RIPI_CONFIG.closeHourWib,
  packagingFeeIdr: RIPI_CONFIG.packagingFeeIdr,
  deliveryFeeIdr: RIPI_CONFIG.deliveryFeeIdr,
};

export function normalizeWaMe(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return RIPI_CONFIG.whatsappWaMe;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return `62${digits}`;
}

function makeSvgDataUri(
  title: string,
  badge: string,
  bgStart: string,
  bgEnd: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="500" rx="28" fill="url(#g)"/>
    <circle cx="650" cy="110" r="140" fill="#ffffff" fill-opacity="0.10"/>
    <circle cx="140" cy="420" r="180" fill="#000000" fill-opacity="0.12"/>
    <rect x="48" y="46" width="170" height="40" rx="20" fill="#FAF7F2" fill-opacity="0.92"/>
    <text x="133" y="72" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#8B1E24" text-anchor="middle">${badge}</text>
    <text x="48" y="340" font-family="Georgia,serif" font-size="44" font-weight="700" fill="#FFFFFF">${title}</text>
    <text x="48" y="390" font-family="Arial,sans-serif" font-size="22" fill="#FAF7F2" fill-opacity="0.9">Es Teler Creamy Ripi • Freshly Made</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_MENU: MenuProduct[] = [
  {
    id: "es-teler-original",
    name: "Es Teler Creamy Original",
    category: "Best Seller",
    description:
      "Alpukat mentega, nangka manis, kelapa muda, dan kuah susu creamy dingin.",
    priceIdr: 18000,
    jumboPriceIdr: 25000,
    imageUrl: makeSvgDataUri(
      "Es Teler Original",
      "BEST SELLER",
      "#8B1E24",
      "#5A1216"
    ),
    variants: ["Cup Regular", "Cup Jumbo"],
    addons: [
      { name: "Extra Keju", priceIdr: 4000 },
      { name: "Extra Alpukat", priceIdr: 5000 },
    ],
    available: true,
  },
  {
    id: "es-teler-durian",
    name: "Es Teler Creamy Durian",
    category: "Signature",
    description:
      "Daging durian pilihan berpadu kuah creamy gurih dan topping melimpah.",
    priceIdr: 25000,
    jumboPriceIdr: 32000,
    imageUrl: makeSvgDataUri(
      "Es Teler Durian",
      "SIGNATURE",
      "#6E2B1D",
      "#3B1710"
    ),
    variants: ["Cup Regular", "Cup Jumbo"],
    addons: [
      { name: "Extra Keju", priceIdr: 4000 },
      { name: "Extra Durian", priceIdr: 8000 },
    ],
    available: true,
  },
  {
    id: "paket-duo-ripi",
    name: "Paket Duo Creamy Ripi",
    category: "Bundle",
    description:
      "2 cup Es Teler Original + gratis sendok & kemasan aman untuk sharing.",
    priceIdr: 34000,
    jumboPriceIdr: 42000,
    imageUrl: makeSvgDataUri(
      "Paket Duo Ripi",
      "BUNDLE",
      "#9A3412",
      "#6A1B1A"
    ),
    variants: ["2x Cup Regular", "2x Cup Jumbo"],
    addons: [{ name: "Extra Keju", priceIdr: 4000 }],
    available: true,
  },
];

export function formatIdr(amount: number): string {
  return "Rp " + Math.max(0, Math.round(amount)).toLocaleString("id-ID");
}

export function getKitchenStatusWib(
  now: Date = new Date(),
  hoursLabel: string = RIPI_CONFIG.hoursLabel,
  openHourWib: number = RIPI_CONFIG.openHourWib,
  closeHourWib: number = RIPI_CONFIG.closeHourWib
): {
  isOpen: boolean;
  localTimeLabel: string;
  note: string;
} {
  const localTimeLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: RIPI_CONFIG.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .replace(":", ".");

  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: RIPI_CONFIG.timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now)
  );

  const isOpen = hour >= openHourWib && hour < closeHourWib;
  return {
    isOpen,
    localTimeLabel,
    note: isOpen
      ? `Dapur buka (${hoursLabel})`
      : `Di luar jam buka (${hoursLabel}) - otomatis Pre-Order`,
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
  const brandName = payload.settings?.brandName || RIPI_CONFIG.brandName;
  const hoursLabel = payload.settings?.hoursLabel || RIPI_CONFIG.hoursLabel;
  const openHour = payload.settings?.openHourWib ?? RIPI_CONFIG.openHourWib;
  const closeHour = payload.settings?.closeHourWib ?? RIPI_CONFIG.closeHourWib;
  const waMe = normalizeWaMe(
    payload.settings?.whatsappRaw || RIPI_CONFIG.whatsappRaw
  );

  const kitchen = getKitchenStatusWib(
    payload.now,
    hoursLabel,
    openHour,
    closeHour
  );
  const effectiveMode: FulfillmentMode =
    !kitchen.isOpen && payload.fulfillmentMode !== "Pre-Order"
      ? "Pre-Order"
      : payload.fulfillmentMode;

  const safeItems = payload.items.map((item) => {
    const qty = Math.min(
      RIPI_CONFIG.maxQtyPerItem,
      Math.max(1, Math.floor(item.qty))
    );
    const unitPriceIdr = Math.max(0, Math.floor(item.unitPriceIdr));
    return {
      name: sanitizeText(item.name, 80),
      variant: sanitizeText(item.variant, 40),
      addons: (item.addons || [])
        .map((a) => sanitizeText(a, 40))
        .filter(Boolean),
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
  const address = sanitizeText(payload.address, 180);
  const notes = sanitizeText(payload.notes, RIPI_CONFIG.maxNotesLength);

  const itemLines = safeItems
    .map((item, idx) => {
      const meta = [item.variant, ...item.addons].filter(Boolean).join(", ");
      const suffix = meta ? ` (${meta})` : "";
      return `${idx + 1}. ${item.name}${suffix} x${item.qty} = ${formatIdr(item.lineTotalIdr)}`;
    })
    .join("\n");

  const lines = [
    `Halo *${brandName}*, saya mau pesan:`,
    `Kode Order: *${sanitizeText(payload.orderCode, 24)}*`,
    `Nama: ${customerName}`,
    customerPhone ? `No. HP: ${customerPhone}` : null,
    `Mode: *${effectiveMode}*`,
    effectiveMode === "Delivery" && address ? `Alamat: ${address}` : null,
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
  const url = `https://wa.me/${waMe}?text=${encodeURIComponent(message)}`;

  return { url, message, effectiveMode, subtotalIdr, totalIdr };
}
