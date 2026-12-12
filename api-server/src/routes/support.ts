import { randomUUID } from "node:crypto";
import { desc } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { requireAdmin } from "./admin.js";

const router: IRouter = Router();
const maxServiceLength = 120;
const maxWalletLength = 120;
const maxComplaintLength = 5000;

type SupportRequestRecord = {
  id: number | string;
  service: string;
  wallet: string | null;
  complaint: string;
  status: string;
  createdAt: Date;
};

function readText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function handleDatabaseError(
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction,
) {
  next(error);
}

async function sendTelegramNotification(
  request: Request,
  supportRequest: SupportRequestRecord,
) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    throw new Error(
      "Telegram notification is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.",
    );
  }

  const message = [
    "New ChainCore support complaint",
    "",
    `Service: ${supportRequest.service}`,
    `Wallet: ${supportRequest.wallet ?? "Not selected"}`,
    `Submitted: ${supportRequest.createdAt.toISOString()}`,
    "",
    "Complaint:",
    supportRequest.complaint.slice(0, 3500),
  ].join("\n");
  const copyText = supportRequest.complaint.slice(0, 256);

  const telegramResponse = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[{
          text: supportRequest.complaint.length > 256 ? "Copy first 256 characters" : "Copy complaint",
          copy_text: { text: copyText },
        }]],
      },
    }),
  });

  if (!telegramResponse.ok) {
    throw new Error(`Telegram returned HTTP ${telegramResponse.status}.`);
  }
}

async function createStoredSupportRequest(
  service: string,
  wallet: string | null,
  complaint: string,
): Promise<SupportRequestRecord> {
  if (!process.env.DATABASE_URL) {
    return {
      id: randomUUID(),
      service,
      wallet,
      complaint,
      status: "new",
      createdAt: new Date(),
    };
  }

  const { db, supportRequestsTable } = await import("@workspace/db");
  const [created] = await db
    .insert(supportRequestsTable)
    .values({ service, wallet, complaint })
    .returning({
      id: supportRequestsTable.id,
      service: supportRequestsTable.service,
      wallet: supportRequestsTable.wallet,
      complaint: supportRequestsTable.complaint,
      status: supportRequestsTable.status,
      createdAt: supportRequestsTable.createdAt,
    });

  if (!created) {
    throw new Error("The support request was not created.");
  }

  return created;
}

router.post("/support-requests", async (request, response, next) => {
  const service = readText(request.body?.service, maxServiceLength);
  const wallet = readText(request.body?.wallet, maxWalletLength) || null;
  const complaint = readText(request.body?.complaint, maxComplaintLength);

  if (!service || !complaint) {
    response.status(400).json({ error: "A service and complaint are required." });
    return;
  }

  try {
    const created = await createStoredSupportRequest(service, wallet, complaint);
    try {
      await sendTelegramNotification(request, created);
    } catch (error) {
      request.log.error({ err: error }, "Telegram notification failed.");
      response.status(502).json({
        error: "The complaint could not be sent to Telegram.",
      });
      return;
    }

    response.status(201).json({ request: created });
  } catch (error) {
    handleDatabaseError(error, request, response, next);
  }
});

router.get("/admin/support-requests", requireAdmin, async (request, response, next) => {
  if (!process.env.DATABASE_URL) {
    response.status(503).json({
      error: "Admin request history requires DATABASE_URL.",
    });
    return;
  }

  try {
    const { db, supportRequestsTable } = await import("@workspace/db");
    const requests = await db
      .select({
        id: supportRequestsTable.id,
        service: supportRequestsTable.service,
        wallet: supportRequestsTable.wallet,
        complaint: supportRequestsTable.complaint,
        status: supportRequestsTable.status,
        createdAt: supportRequestsTable.createdAt,
      })
      .from(supportRequestsTable)
      .orderBy(desc(supportRequestsTable.createdAt));

    response.json({ requests });
  } catch (error) {
    handleDatabaseError(error, request, response, next);
  }
});

export default router;