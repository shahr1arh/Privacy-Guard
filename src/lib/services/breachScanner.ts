/**
 * XposedOrNot breach scanner service.
 *
 * Uses the free XposedOrNot breach-analytics API — no API key required.
 * https://xposedornot.com/api_doc
 *
 * When BREACH_SCANNER_MODE is "mock" or absent, returns realistic
 * simulated breach data for safe local development. Otherwise queries
 * the live XposedOrNot API and normalises the response to match our
 * Prisma BreachLog model shape for direct database insertion.
 */

import type { BreachSeverity } from "@prisma/client";

// ── Output type — mirrors BreachLog create input ────────────────────

export interface BreachRecord {
  breachName: string;
  breachDomain: string;
  breachDate: Date;
  exposedData: string; // JSON-serialised string[]
  description: string;
  severity: BreachSeverity;
}

// ── Raw XposedOrNot breach-analytics response shape ─────────────────

interface XONBreachDetail {
  breach: string;
  details: string;
  domain: string;
  industry: string;
  logo: string;
  password_risk: string;
  references: string;
  searchable: string;
  verified: string;
  xposed_data: string;      // semicolon-separated, e.g. "Usernames;Email addresses;Passwords"
  xposed_date: string;      // year string, e.g. "2015"
  xposed_records: number;
}

interface XONRiskInfo {
  risk_label: string;
  risk_score: number;
}

interface XONAnalyticsResponse {
  ExposedBreaches: {
    breaches_details: XONBreachDetail[];
  } | null;
  BreachMetrics: {
    risk: XONRiskInfo[];
    [key: string]: unknown;
  } | null;
  BreachesSummary: { site: string } | null;
  [key: string]: unknown;
}

// ── Severity classifier ─────────────────────────────────────────────

const CRITICAL_DATA_TYPES = [
  "Passwords",
  "Credit cards",
  "Bank account numbers",
  "Social security numbers",
  "Payment histories",
];

function classifySeverity(
  dataClasses: string[],
  recordCount: number,
  passwordRisk: string
): BreachSeverity {
  const hasCritical = dataClasses.some((dc) =>
    CRITICAL_DATA_TYPES.includes(dc)
  );
  if (passwordRisk === "plaintext") return "CRITICAL";
  if (hasCritical && recordCount > 100_000_000) return "CRITICAL";
  if (hasCritical || passwordRisk === "easytocrack") return "HIGH";
  if (recordCount > 50_000_000) return "MEDIUM";
  return "LOW";
}

// ── Mock data ───────────────────────────────────────────────────────

const MOCK_BREACHES: BreachRecord[] = [
  {
    breachName: "Canva",
    breachDomain: "canva.com",
    breachDate: new Date("2019-05-24"),
    exposedData: JSON.stringify([
      "Email addresses",
      "Usernames",
      "Names",
      "Passwords",
      "Geographic locations",
    ]),
    description:
      "In May 2019, the graphic design tool Canva suffered a data breach that exposed 137 million users. The exposed data included email addresses, usernames, names, cities of residence, and bcrypt password hashes.",
    severity: "HIGH",
  },
  {
    breachName: "Adobe",
    breachDomain: "adobe.com",
    breachDate: new Date("2013-10-04"),
    exposedData: JSON.stringify([
      "Email addresses",
      "Password hints",
      "Passwords",
      "Usernames",
    ]),
    description:
      "In October 2013, 153 million Adobe accounts were breached. Each record contained an internal ID, username, email, encrypted password, and a plaintext password hint.",
    severity: "CRITICAL",
  },
  {
    breachName: "LinkedIn",
    breachDomain: "linkedin.com",
    breachDate: new Date("2021-06-22"),
    exposedData: JSON.stringify([
      "Email addresses",
      "Phone numbers",
      "Names",
      "Geographic locations",
      "Job titles",
      "Genders",
    ]),
    description:
      "In June 2021, data associated with 700 million LinkedIn users was posted for sale. The scraped data included emails, phone numbers, geolocation records, genders, and professional details.",
    severity: "MEDIUM",
  },
];

// ── Public API ──────────────────────────────────────────────────────

const IS_MOCK =
  !process.env.BREACH_SCANNER_MODE || process.env.BREACH_SCANNER_MODE === "mock";

/**
 * Check an email address against XposedOrNot for known breaches.
 *
 * Uses the breach-analytics endpoint which returns detailed breach
 * metadata including domain, exposed data types, record counts, and
 * password risk — all without requiring an API key.
 *
 * Returns an array of `BreachRecord` objects whose shape maps directly
 * to the Prisma `BreachLog` model (minus `userId` and `id`), so the
 * caller can spread them into `prisma.breachLog.create({ data })`.
 *
 * Returns an empty array when the email has no known breaches.
 */
export async function checkEmailBreaches(
  email: string
): Promise<BreachRecord[]> {
  if (IS_MOCK) {
    console.log(
      `[breachScanner] MOCK MODE — returning ${MOCK_BREACHES.length} simulated breaches for ${email}`
    );
    await new Promise((r) => setTimeout(r, 600));
    return MOCK_BREACHES;
  }

  // ── Live XposedOrNot breach-analytics request ──────────────────

  const url = `https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "user-agent": "PrivacyGuard-MVP/1.0",
      Accept: "application/json",
    },
  });

  // 404 = email not found in any breach
  if (response.status === 404) return [];

  if (response.status === 429) {
    throw new Error(
      "XposedOrNot rate limit hit (2 req/s). Retry after a short delay."
    );
  }

  if (!response.ok) {
    throw new Error(
      `XposedOrNot API error: ${response.status} ${response.statusText}`
    );
  }

  const data: XONAnalyticsResponse = await response.json();

  // All-null response means no breaches found
  if (!data.ExposedBreaches?.breaches_details) return [];

  return data.ExposedBreaches.breaches_details.map((b) => {
    const dataClasses = b.xposed_data
      ? b.xposed_data.split(";").map((s) => s.trim()).filter(Boolean)
      : [];

    return {
      breachName: b.breach,
      breachDomain: b.domain,
      breachDate: new Date(`${b.xposed_date}-01-01`),
      exposedData: JSON.stringify(dataClasses),
      description: b.details,
      severity: classifySeverity(dataClasses, b.xposed_records, b.password_risk),
    };
  });
}
