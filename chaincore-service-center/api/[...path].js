import { randomUUID } from "node:crypto";

const maxServiceLength = 120;
const maxWalletLength = 120;
const maxComplaintLength = 5000;

function readText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function readBody(request) {
  if (request.body && typeof request.body === "object") {
    return request.body;
  }

  if (typeof request.body === "string") {
    try {
      return JSON.parse(request.body);
    } catch {
      return {};
    }
  }

  return {};
}

function sendJson(response, status, body) {
  response.status(status).json(body);
}

export default async function handler(request, response) {
  const pathname = (request.url ?? "").split("?")[0].replace(/\/+$/, "");

  if (request.method === "GET" && pathname === "/api/healthz") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.method !== "POST" || pathname !== "/api/support-requests") {
    sendJson(response, 404, { error: "API route not found." });
    return;
  }

  const body = readBody(request);
  const service = readText(body.service, maxServiceLength);
  const wallet = readText(body.wallet, maxWalletLength) || null;
  const complaint = readText(body.complaint, maxComplaintLength);

  if (!service || !complaint) {
    sendJson(response, 400, {
      error: "A service and complaint are required.",
    });
    return;
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    sendJson(response, 503, {
      error: "Telegram notification is not configured.",
    });
    return;
  }

  const createdAt = new Date();
  const message = [
    "New ChainCore support complaint",
    "",
    `Service: ${service}`,
    `Wallet: ${wallet ?? "Not selected"}`,
    `Submitted: ${createdAt.toISOString()}`,
    "",
    "Complaint:",
    complaint.slice(0, 3500),
  ].join("\n");

  try {
    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [[{
              text: complaint.length > 256
                ? "Copy first 256 characters"
                : "Copy complaint",
              copy_text: { text: complaint.slice(0, 256) },
            }]],
          },
        }),
      },
    );

    if (!telegramResponse.ok) {
      sendJson(response, 502, {
        error: `Telegram returned HTTP ${telegramResponse.status}.`,
      });
      return;
    }
  } catch {
    sendJson(response, 502, {
      error: "The complaint could not be sent to Telegram.",
    });
    return;
  }

  sendJson(response, 201, {
    request: {
      id: randomUUID(),
      service,
      wallet,
      complaint,
      status: "new",
      createdAt: createdAt.toISOString(),
    },
  });
}