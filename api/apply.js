const BOT_TOKEN  = process.env.TELEGRAM_BOT_TOKEN;
const ADMIN_CHAT = process.env.TELEGRAM_ADMIN_CHAT_ID;

const hits = new Map();
const WINDOW_MS = 60000;
const MAX_REQ = 5;

function rateLimited(ip) {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.ts > WINDOW_MS) {
    hits.set(ip, { count: 1, ts: now });
    return false;
  }
  rec.count++;
  return rec.count > MAX_REQ;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!BOT_TOKEN || !ADMIN_CHAT) {
    return res.status(500).json({ error: "Server configuration missing" });
  }

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "Too many requests" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }

  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid body" });
  }

  const amount = Number(body.amount);
  const months = Number(body.months);

  if (!Number.isInteger(amount) || amount < 25000 || amount > 2500000) {
    return res.status(400).json({ error: "Invalid amount" });
  }
  if (!Number.isInteger(months) || months < 3 || months > 24) {
    return res.status(400).json({ error: "Invalid duration" });
  }

  const text = 
    "🔔 *Nouvelle demande de prêt*\n\n" +
    `💰 Montant : *${amount.toLocaleString("fr-FR")} XAF*\n` +
    `📅 Durée : *${months} mois*\n` +
    `🌐 IP : \`${String(ip).replace(/[^\d.:a-fA-F]/g, "").slice(0, 45)}\`\n` +
    `🕒 ${new Date().toISOString()}`;

  try {
    const tg = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: ADMIN_CHAT,
        text: text,
        parse_mode: "Markdown"
      })
    });

    if (!tg.ok) {
      console.error("Telegram error", await tg.text());
      return res.status(502).json({ error: "Telegram error" });
    }

    return res.status(200).json({ ok: true });

  } catch (err) {
    console.error("Fetch error", err);
    return res.status(500).json({ error: "Upstream error" });
  }
}
