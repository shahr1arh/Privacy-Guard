import { Resend } from "resend";

const IS_MOCK = !process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "mock";

const resend = IS_MOCK ? null : new Resend(process.env.RESEND_API_KEY);

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
  attachments?: Array<{
    filename: string;
    content: string; // base64
  }>;
}

interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendEmail(params: SendEmailParams): Promise<SendResult> {
  const from = params.from || process.env.RESEND_FROM_EMAIL || "privacy@privacyguard.local";

  if (IS_MOCK) {
    console.log("[MOCK EMAIL]", {
      to: params.to,
      subject: params.subject,
      from,
      bodyPreview: params.html.substring(0, 200),
    });
    return {
      success: true,
      messageId: `mock_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    };
  }

  try {
    const { data, error } = await resend!.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      replyTo: params.replyTo,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, messageId: data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown email error";
    return { success: false, error: message };
  }
}

export function buildDeletionEmailHTML(params: {
  userName: string;
  userEmail: string;
  brokerName: string;
  regulation: "CCPA" | "GDPR" | "BOTH";
  lpoaText: string;
}): { subject: string; html: string } {
  const subject = `Data Deletion Request — ${params.regulation} — ${params.userName}`;

  const regulationText =
    params.regulation === "CCPA"
      ? "the California Consumer Privacy Act (CCPA), Cal. Civ. Code §1798.100 et seq."
      : params.regulation === "GDPR"
        ? "the General Data Protection Regulation (GDPR), Article 17"
        : "the California Consumer Privacy Act (CCPA) and the General Data Protection Regulation (GDPR), Article 17";

  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 700px;">
  <p>To Whom It May Concern at <strong>${params.brokerName}</strong>,</p>

  <p>I am writing to exercise my rights under ${regulationText} to request the complete deletion of all personal data you hold about me.</p>

  <h3 style="color: #1a1a1a;">Data Subject Information</h3>
  <ul>
    <li><strong>Full Name:</strong> ${params.userName}</li>
    <li><strong>Email:</strong> ${params.userEmail}</li>
  </ul>

  <h3 style="color: #1a1a1a;">Request Details</h3>
  <p>I request that you:</p>
  <ol>
    <li>Delete all personal information you have collected about me.</li>
    <li>Direct any service providers or third parties who have received my personal information to delete it.</li>
    <li>Confirm completion of this deletion in writing within the legally mandated timeframe (45 days under CCPA, 30 days under GDPR).</li>
  </ol>

  <p>This request is submitted on my behalf by Privacy Guard, acting as my Authorized Agent under the attached Limited Power of Attorney.</p>

  <h3 style="color: #1a1a1a;">Limited Power of Attorney</h3>
  <div style="background: #f5f5f5; padding: 16px; border-radius: 8px; border: 1px solid #e0e0e0; font-size: 13px; white-space: pre-wrap;">${params.lpoaText}</div>

  <p style="margin-top: 24px;">Please confirm deletion at your earliest convenience. Failure to comply within the statutory period may result in a complaint filed with the relevant supervisory authority.</p>

  <p>Sincerely,<br/><strong>${params.userName}</strong><br/>via Privacy Guard (Authorized Agent)</p>
</body>
</html>`.trim();

  return { subject, html };
}
