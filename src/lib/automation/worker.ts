/**
 * Background worker that processes queued jobs.
 * Connects email queue and form queue handlers.
 *
 * In production, run this as a separate process:
 *   tsx src/lib/automation/worker.ts
 *
 * For MVP with in-memory queue, handlers are registered at import time.
 */

import { prisma } from "@/lib/prisma";
import { sendEmail, buildDeletionEmailHTML } from "@/lib/email";
import { generateLPoA } from "@/lib/legal-templates";
import { decryptData } from "@/lib/crypto";
import { emailQueue, formQueue, type EmailJobData, type FormJobData } from "@/lib/queue";
import { mockFormAutomation } from "./form-worker";

// Register email deletion handler
emailQueue.process("process-deletion", async (data: EmailJobData) => {
  const { userId, brokerId, requestId } = data;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  });
  const broker = await prisma.dataBroker.findUnique({ where: { id: brokerId } });

  if (!user?.profile || !broker) {
    throw new Error(`User/profile or broker not found: ${userId}, ${brokerId}`);
  }

  if (!broker.privacyEmail) {
    throw new Error(`Broker ${broker.name} has no privacy email configured`);
  }

  const firstName = decryptData(user.profile.encryptedFirstName);
  const lastName = decryptData(user.profile.encryptedLastName);
  const fullName = `${firstName} ${lastName}`;

  const lpoaText = generateLPoA({
    userName: fullName,
    userEmail: user.email,
    signedAt: user.profile.lpoaSignatureTimestamp!,
  });

  const { subject, html } = buildDeletionEmailHTML({
    userName: fullName,
    userEmail: user.email,
    brokerName: broker.name,
    regulation: "BOTH",
    lpoaText,
  });

  const result = await sendEmail({
    to: broker.privacyEmail,
    subject,
    html,
  });

  await prisma.deletionRequest.update({
    where: { id: requestId },
    data: {
      status: result.success ? "SENT" : "FAILED",
      emailSubject: subject,
      emailBody: html,
      sentAt: result.success ? new Date() : undefined,
      failureReason: result.error,
      rawLogs: `[${new Date().toISOString()}] Worker: email ${result.success ? "sent" : "failed"} to ${broker.privacyEmail}`,
      retryCount: { increment: 1 },
      lastRetryAt: new Date(),
    },
  });

  if (!result.success) {
    throw new Error(result.error);
  }
});

// Register form automation handler
formQueue.process("fill-optout-form", async (data: FormJobData) => {
  const { requestId, optOutUrl, formData } = data;

  const result = await mockFormAutomation({
    optOutUrl,
    formData,
  });

  await prisma.deletionRequest.update({
    where: { id: requestId },
    data: {
      status: result.success ? "SENT" : "FAILED",
      sentAt: result.success ? new Date() : undefined,
      failureReason: result.error,
      rawLogs: `[${new Date().toISOString()}] Worker: form automation ${result.success ? "completed" : "failed"} (${result.duration}ms)`,
      retryCount: { increment: 1 },
      lastRetryAt: new Date(),
    },
  });

  if (!result.success) {
    throw new Error(result.error);
  }
});

console.log("[Worker] Email and form automation handlers registered");
