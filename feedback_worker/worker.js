// Cloudflare Worker: безопасный прокси обратной связи Dusk -> Telegram Bot
// Секреты (задаются в Cloudflare Dashboard -> Worker -> Settings -> Variables & Secrets):
//   TG_BOT_TOKEN  - токен бота от @BotFather
//   TG_CHAT_ID    - твой Telegram chat_id (узнать можно через @userinfobot)

const ALLOWED_CATEGORIES = new Set(["bug", "feature", "improve", "remove"]);
const CATEGORY_LABELS = {
  bug: "🐛 Баг / Ошибка",
  feature: "💡 Новая функция",
  improve: "✨ Улучшение",
  remove: "🗑 Убрать / Изменить",
};

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return jsonResp({ ok: true }, 204);
    }
    if (request.method !== "POST") {
      return jsonResp({ error: "Method not allowed" }, 405);
    }

    if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID) {
      return jsonResp({ error: "Worker secrets are not configured" }, 500);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResp({ error: "Invalid JSON" }, 400);
    }

    const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : "improve";
    const message = String(body.message || "").trim().slice(0, 2000);
    const contact = String(body.contact || "").trim().slice(0, 120);
    const version = String(body.version || "unknown").trim().slice(0, 32);
    const osInfo = String(body.os || "").trim().slice(0, 120);
    const logs = String(body.logs || "").trim().slice(0, 1200);

    if (message.length < 5) {
      return jsonResp({ error: "Message is too short" }, 400);
    }

    const lines = [
      `<b>Dusk Feedback</b> — ${CATEGORY_LABELS[category]}`,
      `<b>Версия:</b> <code>${escHtml(version)}</code>${osInfo ? ` • <code>${escHtml(osInfo)}</code>` : ""}`,
    ];
    if (contact) {
      lines.push(`<b>Контакт:</b> ${escHtml(contact)}`);
    }
    lines.push("", escHtml(message));
    if (logs) {
      lines.push("", "<b>Лог ошибок:</b>", `<pre>${escHtml(logs)}</pre>`);
    }

    const text = lines.join("\n").slice(0, 4000);

    const tgResp = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TG_CHAT_ID,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });

    if (!tgResp.ok) {
      return jsonResp({ error: "Telegram API error" }, 502);
    }

    return jsonResp({ ok: true });
  },
};
