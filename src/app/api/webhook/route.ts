import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

/**
 * Webhook endpoint for broker response ingestion.
 * Brokers (or email parsing services) POST here when they respond
 * to a deletion request — typically to confirm deletion or request
 * human verification.
 *
 * In production, this would be called by:
 * 1. An inbound email parser (e.g., SendGrid Inbound Parse, Mailgun Routes)
 * 2. A custom scraper monitoring broker response pages
 * 3. Manual admin triggers
 */

const webhookSchema = z.object({
  requestId: z.string(),
  action: z.enum(["completed", "verification_required", "failed"]),
  verificationUrl: z.string().url().optional(),
  message: z.string().optional(),
  secret: z.string(), // Simple webhook auth
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = webhookSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { requestId, action, verificationUrl, message, secret } = parsed.data;

    // Simple webhook authentication
    const expectedSecret = process.env.WEBHOOK_SECRET || "dev-webhook-secret";
    if (secret !== expectedSecret) {
      return NextResponse.json({ error: "Invalid secret" }, { status: 403 });
    }

    const deletionRequest = await prisma.deletionRequest.findUnique({
      where: { id: requestId },
    });

    if (!deletionRequest) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      );
    }

    const statusMap: Record<string, string> = {
      completed: "COMPLETED",
      verification_required: "VERIFICATION_REQUIRED",
      failed: "FAILED",
    };

    const newLog = `[${new Date().toISOString()}] Webhook: ${action}${message ? ` — ${message}` : ""}`;
    const existingLogs = deletionRequest.rawLogs || "";

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: statusMap[action],
        verificationUrl: verificationUrl || null,
        respondedAt: new Date(),
        completedAt: action === "completed" ? new Date() : undefined,
        failureReason: action === "failed" ? (message || "Broker declined request") : undefined,
        rawLogs: existingLogs ? `${existingLogs}\n${newLog}` : newLog,
      },
    });

    console.log(
      `[Webhook] Request ${requestId} updated to ${statusMap[action]}`,
      message ? `— ${message}` : ""
    );

    return NextResponse.json({ success: true, status: statusMap[action] });
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
