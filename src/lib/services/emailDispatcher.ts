/**
 * Email-based deletion request dispatcher.
 *
 * Generates formal CCPA/GDPR deletion emails using decrypted user PII,
 * dispatches via Resend (or mock-logs in dev), and updates the
 * DeletionRequest row with send status and execution logs.
 */

import type { Profile, DataBroker } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptData } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { generateLPoA } from "@/lib/legal-templates";

// ── Types ───────────────────────────────────────────────────────────

interface DecryptedProfile {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
}

interface DispatchResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ── Helpers ─────────────────────────────────────────────────────────

function decryptProfile(profile: Profile, email: string): DecryptedProfile {
  const firstName = decryptData(profile.encryptedFirstName);
  const lastName = decryptData(profile.encryptedLastName);

  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    email,
    phone: profile.encryptedPhoneNumber
      ? decryptData(profile.encryptedPhoneNumber)
      : null,
    address: profile.encryptedPrimaryAddress
      ? decryptData(profile.encryptedPrimaryAddress)
      : null,
  };
}

function timestamp(): string {
  return `[${new Date().toISOString()}]`;
}

// ── Email body generator ────────────────────────────────────────────

/**
 * Generate a formal CCPA/GDPR deletion request email body.
 * Injects the user's real name, address, and phone from decrypted Profile.
 */
export function generateDeletionEmail(
  profile: DecryptedProfile,
  broker: DataBroker,
  lpoaText: string
): { subject: string; html: string } {
  const subject = `Data Deletion Request — CCPA/GDPR — ${profile.fullName}`;

  const contactBlock = [
    `<li><strong>Full Name:</strong> ${profile.fullName}</li>`,
    `<li><strong>Email:</strong> ${profile.email}</li>`,
    profile.phone
      ? `<li><strong>Phone:</strong> ${profile.phone}</li>`
      : null,
    profile.address
      ? `<li><strong>Address:</strong> ${profile.address}</li>`
      : null,
  ]
    .filter(Boolean)
    .join("\n      ");

  const html = `<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px;">
  <p>To Whom It May Concern at <strong>${broker.name}</strong>,</p>

  <p>I am writing to exercise my rights under the California Consumer Privacy Act (CCPA, Cal. Civ. Code §1798.100 et seq.) and the General Data Protection Regulation (GDPR, Article 17) to request the complete deletion of all personal data you hold about me.</p>

  <h3 style="color: #1a1a1a;">Data Subject Information</h3>
  <ul>
      ${contactBlock}
  </ul>

  <h3 style="color: #1a1a1a;">Request Details</h3>
  <p>I request that you:</p>
  <ol>
    <li>Delete any and all personal information you have collected about me, including but not limited to name, email address, phone number, physical address, and any records derived from this data.</li>
    <li>Direct any service providers or third parties who have received my personal information to delete it.</li>
    <li>Opt me out of any future sale or sharing of my personal information (CCPA §1798.120).</li>
    <li>Confirm completion of this deletion in writing within the legally mandated timeframe (45 days under CCPA, 30 days under GDPR).</li>
  </ol>

  <p>This request is submitted on my behalf by Privacy Guard, acting as my Authorized Agent under the attached Limited Power of Attorney.</p>

  <h3 style="color: #1a1a1a;">Limited Power of Attorney</h3>
  <div style="background: #f5f5f5; padding: 16px; border-radius: 8px; border: 1px solid #e0e0e0; font-size: 13px; white-space: pre-wrap;">${lpoaText}</div>

  <p style="margin-top: 24px;">Please confirm deletion at your earliest convenience. Failure to comply within the statutory period may result in a complaint filed with the relevant supervisory authority.</p>

  <p>Sincerely,<br/><strong>${profile.fullName}</strong><br/>via Privacy Guard (Authorized Agent)</p>
</body>
</html>`;

  return { subject, html };
}

// ── Dispatcher ──────────────────────────────────────────────────────

/**
 * End-to-end email deletion dispatch for a single DeletionRequest.
 *
 * 1. Loads the request + user + profile + broker from Prisma.
 * 2. Decrypts the user's PII.
 * 3. Generates the legal email body.
 * 4. Sends via Resend (or mock-logs when RESEND_API_KEY === "mock").
 * 5. Updates the DeletionRequest row with status, timestamps, and logs.
 */
export async function dispatchDeletionEmail(
  requestId: string
): Promise<DispatchResult> {
  const logs: string[] = [];

  // ── 1. Load the full request graph ──────────────────────────────

  const deletionRequest = await prisma.deletionRequest.findUnique({
    where: { id: requestId },
    include: {
      user: { include: { profile: true } },
      broker: true,
    },
  });

  if (!deletionRequest) {
    return { success: false, error: `DeletionRequest ${requestId} not found` };
  }

  const { user, broker } = deletionRequest;

  if (!user.profile) {
    return { success: false, error: "User profile not found" };
  }

  if (!user.profile.hasSignedLPoA) {
    return { success: false, error: "User has not signed LPoA" };
  }

  if (!broker.privacyEmail) {
    logs.push(`${timestamp()} ERROR: Broker "${broker.name}" has no privacyEmail`);
    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "FAILED",
        failureReason: `No privacy email configured for ${broker.name}`,
        rawLogs: logs.join("\n"),
      },
    });
    return { success: false, error: `No privacy email for ${broker.name}` };
  }

  logs.push(`${timestamp()} Starting email dispatch to ${broker.name} (${broker.privacyEmail})`);

  // ── 2. Decrypt PII ─────────────────────────────────────────────

  const decrypted = decryptProfile(user.profile, user.email);
  logs.push(`${timestamp()} Decrypted profile for ${decrypted.fullName}`);

  // ── 3. Generate email ──────────────────────────────────────────

  const lpoaText = generateLPoA({
    userName: decrypted.fullName,
    userEmail: decrypted.email,
    signedAt: user.profile.lpoaSignatureTimestamp!,
  });

  const { subject, html } = generateDeletionEmail(decrypted, broker, lpoaText);
  logs.push(`${timestamp()} Generated email: "${subject}"`);

  // ── 4. Send ────────────────────────────────────────────────────

  const IS_MOCK =
    !process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "mock";

  if (IS_MOCK) {
    console.log("[emailDispatcher] MOCK MODE — logging email payload:");
    console.log({
      to: broker.privacyEmail,
      from: process.env.RESEND_FROM_EMAIL || "privacy@privacyguard.local",
      subject,
      bodyLength: html.length,
      recipientBroker: broker.name,
    });

    // Simulate network delay
    await new Promise((r) => setTimeout(r, 2000));

    logs.push(`${timestamp()} MOCK: Email logged (not sent). Simulated 2s delay.`);

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "SENT",
        sentAt: new Date(),
        emailSubject: subject,
        emailBody: html,
        rawLogs: logs.join("\n"),
      },
    });

    return { success: true, messageId: `mock_${Date.now()}` };
  }

  // ── Live send via Resend ───────────────────────────────────────

  const result = await sendEmail({
    to: broker.privacyEmail,
    subject,
    html,
  });

  if (result.success) {
    logs.push(`${timestamp()} Email sent successfully (messageId: ${result.messageId})`);

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "SENT",
        sentAt: new Date(),
        emailSubject: subject,
        emailBody: html,
        rawLogs: logs.join("\n"),
      },
    });

    return { success: true, messageId: result.messageId };
  }

  // ── Failure ────────────────────────────────────────────────────

  logs.push(`${timestamp()} ERROR: ${result.error}`);

  await prisma.deletionRequest.update({
    where: { id: requestId },
    data: {
      status: "FAILED",
      failureReason: result.error,
      rawLogs: logs.join("\n"),
    },
  });

  return { success: false, error: result.error };
}
