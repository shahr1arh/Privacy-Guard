/**
 * Legal document generators for CCPA/GDPR deletion requests
 * and Limited Power of Attorney (LPoA).
 */

export function generateLPoA(params: {
  userName: string;
  userEmail: string;
  signedAt: Date;
}): string {
  const dateStr = params.signedAt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `LIMITED POWER OF ATTORNEY FOR DATA PRIVACY ACTIONS

PRINCIPAL: ${params.userName} ("Principal")
EMAIL: ${params.userEmail}
AGENT: Privacy Guard Application ("Agent")

DATE OF EXECUTION: ${dateStr}

GRANT OF AUTHORITY

The Principal hereby grants to the Agent limited power of attorney to act on the Principal's behalf solely for the following purposes:

1. SCOPE OF AUTHORITY
   The Agent is authorized to:
   a) Submit data deletion requests to data brokers, people-search websites, and data aggregators under applicable privacy laws including but not limited to the California Consumer Privacy Act (CCPA, Cal. Civ. Code §1798.100 et seq.) and the General Data Protection Regulation (GDPR, Regulation (EU) 2016/679).
   b) Communicate with said entities regarding the status of deletion requests.
   c) Provide necessary identifying information of the Principal to verify identity for the purpose of processing deletion requests.
   d) Receive confirmations of data deletion on behalf of the Principal.

2. LIMITATIONS
   This power of attorney does NOT authorize the Agent to:
   a) Create new accounts in the Principal's name.
   b) Access, modify, or use the Principal's personal data for any purpose other than facilitating deletion requests.
   c) Enter into contracts or financial obligations on behalf of the Principal.
   d) Share the Principal's personal data with third parties except as necessary to fulfill deletion requests.

3. DURATION
   This power of attorney is effective from the date of execution and remains in effect until revoked in writing by the Principal. The Principal may revoke this authorization at any time by deleting their Privacy Guard account.

4. GOVERNING LAW
   This instrument shall be governed by the laws of the State of California and applicable federal law.

5. ACKNOWLEDGMENT
   By digitally signing below, the Principal acknowledges that they have read, understood, and agree to the terms of this Limited Power of Attorney.

DIGITALLY SIGNED: ${params.userName}
DATE: ${dateStr}
TIMESTAMP: ${params.signedAt.toISOString()}`;
}

export function generateCCPARequest(params: {
  userName: string;
  userEmail: string;
  brokerName: string;
  additionalInfo?: string;
}): string {
  return `To Whom It May Concern at ${params.brokerName},

I am a California resident writing to exercise my rights under the California Consumer Privacy Act (CCPA), Cal. Civ. Code §1798.100 et seq.

CONSUMER INFORMATION:
Name: ${params.userName}
Email: ${params.userEmail}
${params.additionalInfo ? `Additional Info: ${params.additionalInfo}` : ""}

REQUESTS:
Pursuant to CCPA §1798.105, I request that you:
1. Delete any and all personal information you have collected about me.
2. Direct any service providers with whom you have shared my personal information to delete my data.
3. Confirm deletion in writing within 45 calendar days.

Pursuant to CCPA §1798.106, I request that you correct any inaccurate personal information about me.

Pursuant to CCPA §1798.120, I opt out of the sale or sharing of my personal information.

This request is submitted by Privacy Guard as my Authorized Agent under a valid Limited Power of Attorney on file.

Failure to comply within the statutory 45-day period may result in a complaint to the California Attorney General.

Sincerely,
${params.userName}
via Privacy Guard (Authorized Agent)`;
}

export function generateGDPRRequest(params: {
  userName: string;
  userEmail: string;
  brokerName: string;
}): string {
  return `To the Data Protection Officer at ${params.brokerName},

I am writing to exercise my rights under the General Data Protection Regulation (GDPR), Regulation (EU) 2016/679.

DATA SUBJECT INFORMATION:
Name: ${params.userName}
Email: ${params.userEmail}

REQUESTS:
Pursuant to Article 17 (Right to Erasure), I request:
1. The complete erasure of all personal data you hold about me.
2. Notification to any third parties with whom you have shared my data to also erase it (Article 17(2)).
3. Written confirmation of erasure within 30 calendar days (Article 12(3)).

Pursuant to Article 21, I object to any processing of my personal data for direct marketing purposes.

This request is submitted by Privacy Guard as my authorized representative.

Failure to comply within the statutory 30-day period may result in a complaint to the relevant supervisory authority under Article 77.

Sincerely,
${params.userName}
via Privacy Guard (Authorized Agent)`;
}
