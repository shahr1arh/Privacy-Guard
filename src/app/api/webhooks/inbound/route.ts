/**
 * Inbound email webhook handler for Resend.
 *
 * When a data broker replies to our deletion email, Resend POSTs
 * the parsed inbound payload here. We classify the reply using
 * keyword analysis to determine whether the broker confirmed
 * deletion or is requesting human verification.
 *
 * No Supabase auth — this request comes from Resend's servers.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// ── Resend inbound payload types ────────────────────────────────────

interface ResendInboundPayload {
  type: string;
  data: {
    from: string;
    to: string[];
    subject: string;
    text?: string;
    html?: string;
    [key: string]: unknown;
  };
}

// ── Keyword classification ──────────────────────────────────────────

const SUCCESS_KEYWORDS = [
  "successfully deleted",
  "has been removed",
  "completed your request",
  "opt-out processed",
  "data has been erased",
  "removal is complete",
  "request has been fulfilled",
  "information has been deleted",
  "opted out successfully",
  "deletion confirmed",
];

const VERIFICATION_KEYWORDS = [
  "verify your identity",
  "click the link",
  "confirm your request",
  "upload id",
  "identity verification",
  "additional verification",
  "please confirm",
  "verification required",
  "proof of identity",
  "click here to confirm",
];

type Classification = "COMPLETED" | "VERIFICATION_REQUIRED";

function classifyReply(subject: string, text?: string): {
  status: Classification;
  reason: string;
} {
  const combined = `${subject} ${text ?? ""}`.toLowerCase();

  for (const kw of SUCCESS_KEYWORDS) {
    if (combined.includes(kw)) {
      return {
        status: "COMPLETED",
        reason: `Matched success keyword: "${kw}"`,
      };
    }
  }

  for (const kw of VERIFICATION_KEYWORDS) {
    if (combined.includes(kw)) {
      return {
        status: "VERIFICATION_REQUIRED",
        reason: `Matched verification keyword: "${kw}"`,
      };
    }
  }

  // Default to verification when we can't determine intent
  return {
    status: "VERIFICATION_REQUIRED",
    reason: "No keyword match — defaulting to human verification",
  };
}

// ── Helpers ─────────────────────────────────────────────────────────

/**
 * Extract the raw email address from a From header that may contain
 * a display name, e.g.:
 *   "Privacy Team <privacy@spokeo.com>" → "privacy@spokeo.com"
 *   "john@doe.com"                      → "john@doe.com"
 */
function extractEmailAddress(from: string): string | null {
  const angleMatch = from.match(/<([^>]+)>/);
  if (angleMatch) return angleMatch[1].toLowerCase();

  const bareMatch = from.match(/[\w.+-]+@[\w.-]+\.\w+/);
  if (bareMatch) return bareMatch[0].toLowerCase();

  return null;
}

function timestamp(): string {
  return `[${new Date().toISOString()}]`;
}

// ── Route handler ───────────────────────────────────────────────────

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ResendInboundPayload;

    // Acknowledge non-email events immediately so Resend doesn't retry
    if (body.type !== "email.received") {
      return NextResponse.json({ received: true, action: "ignored" });
    }

    const senderEmail = extractEmailAddress(body.data.from);

    if (!senderEmail) {
      console.warn(
        "[webhook:inbound] Could not extract email from 'from' field:",
        body.data.from
      );
      return NextResponse.json({ received: true, action: "no_sender" });
    }

    console.log(
      `[webhook:inbound] Received inbound reply from ${senderEmail} (subject: "${body.data.subject}")`
    );

    // ── Match sender to a data broker ────────────────────────────

    const broker = await prisma.dataBroker.findFirst({
      where: {
        privacyEmail: {
          equals: senderEmail,
          mode: "insensitive",
        },
      },
    });

    if (!broker) {
      console.log(
        `[webhook:inbound] No broker matched for sender ${senderEmail}`
      );
      return NextResponse.json({ received: true, action: "no_broker_match" });
    }

    // ── Find the most recent SENT request for this broker ────────

    const deletionRequest = await prisma.deletionRequest.findFirst({
      where: {
        brokerId: broker.id,
        status: "SENT",
      },
      orderBy: { sentAt: "desc" },
    });

    if (!deletionRequest) {
      console.log(
        `[webhook:inbound] No SENT request found for broker "${broker.name}"`
      );
      return NextResponse.json({
        received: true,
        action: "no_pending_request",
      });
    }

    // ── Classify the reply ───────────────────────────────────────

    const { status, reason } = classifyReply(
      body.data.subject,
      body.data.text
    );

    const existingLogs = deletionRequest.rawLogs || "";
    const newLog = `${timestamp()} Inbound reply from "${broker.name}" (${senderEmail}). Subject: "${body.data.subject}". Classification: ${status}. ${reason}.`;

    const updateData: Record<string, unknown> = {
      status,
      respondedAt: new Date(),
      rawLogs: existingLogs ? `${existingLogs}\n${newLog}` : newLog,
    };

    if (status === "COMPLETED") {
      updateData.completedAt = new Date();
    }

    await prisma.deletionRequest.update({
      where: { id: deletionRequest.id },
      data: updateData,
    });

    console.log(
      `[webhook:inbound] Request ${deletionRequest.id} → ${status} (${reason})`
    );

    return NextResponse.json({
      received: true,
      action: "updated",
      requestId: deletionRequest.id,
      broker: broker.name,
      classification: status,
    });
  } catch (err) {
    console.error("[webhook:inbound] Error:", err);
    // Always return 200 to prevent Resend from retrying on server errors
    return NextResponse.json({ received: true, error: "Internal error" });
  }
}
