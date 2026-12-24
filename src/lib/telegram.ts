/** Kirim notifikasi ke Telegram bila diatur. Kegagalan tidak boleh menggagalkan pesanan. */
export async function notifyTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000) }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.error("telegram", res.status);
  } catch (e) {
    console.error("telegram", (e as Error).name);
  }
}
