/**
 * Playwright headless form automation service.
 *
 * Navigates to a broker's opt-out page, fills form fields using
 * generic selector heuristics (no hardcoded per-broker selectors),
 * takes a screenshot, and submits. Updates the DeletionRequest row
 * with execution status and logs at every step.
 */

import { prisma } from "@/lib/prisma";
import { decryptData } from "@/lib/crypto";

// ── Types ───────────────────────────────────────────────────────────

interface AutomationResult {
  success: boolean;
  screenshotBase64?: string;
  error?: string;
  duration: number;
}

interface FormFields {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: string;
}

function timestamp(): string {
  return `[${new Date().toISOString()}]`;
}

// ── Generic selector strategies ─────────────────────────────────────

const FIELD_SELECTORS = {
  firstName: [
    'input[name*="first" i][name*="name" i]',
    'input[id*="first" i][id*="name" i]',
    'input[placeholder*="first name" i]',
    'input[aria-label*="first name" i]',
  ],
  lastName: [
    'input[name*="last" i][name*="name" i]',
    'input[id*="last" i][id*="name" i]',
    'input[placeholder*="last name" i]',
    'input[aria-label*="last name" i]',
  ],
  fullName: [
    'input[name="name" i]',
    'input[name*="full" i][name*="name" i]',
    'input[id*="name" i]:not([id*="first" i]):not([id*="last" i]):not([id*="user" i])',
    'input[placeholder*="full name" i]',
    'input[placeholder*="your name" i]',
    'input[aria-label*="name" i]:not([aria-label*="first" i]):not([aria-label*="last" i])',
  ],
  email: [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[id*="email" i]',
    'input[placeholder*="email" i]',
    'input[aria-label*="email" i]',
  ],
  phone: [
    'input[type="tel"]',
    'input[name*="phone" i]',
    'input[id*="phone" i]',
    'input[placeholder*="phone" i]',
  ],
  address: [
    'input[name*="address" i]',
    'textarea[name*="address" i]',
    'input[placeholder*="address" i]',
    'textarea[placeholder*="address" i]',
  ],
};

const SUBMIT_SELECTORS = [
  'button:has-text("Submit")',
  'button:has-text("Opt Out")',
  'button:has-text("Remove")',
  'button:has-text("Delete")',
  'button:has-text("Request Removal")',
  'input[type="submit"]',
  'button[type="submit"]',
];

const CHECKBOX_SELECTORS = [
  'input[type="checkbox"][name*="confirm" i]',
  'input[type="checkbox"][name*="agree" i]',
  'input[type="checkbox"][name*="consent" i]',
  'input[type="checkbox"][name*="terms" i]',
];

// ── Core automation (real Playwright) ───────────────────────────────

async function runPlaywrightAutomation(
  optOutUrl: string,
  fields: FormFields,
  logs: string[]
): Promise<AutomationResult> {
  const start = Date.now();

  // Dynamic import — Playwright is only available in environments that
  // have it installed. The try/catch prevents build-time errors.
  let chromium: typeof import("playwright").chromium;
  try {
    const pw = await import("playwright");
    chromium = pw.chromium;
  } catch {
    return {
      success: false,
      error: "Playwright is not installed in this environment",
      duration: Date.now() - start,
    };
  }

  const browser = await chromium.launch({ headless: true });
  let screenshotBase64: string | undefined;

  // Hard timeout: force-close browser after 60s to prevent OOM leaks
  const killTimer = setTimeout(async () => {
    logs.push(`${timestamp()} TIMEOUT: Forcing browser close after 60s`);
    try { await browser.close(); } catch {}
  }, 60_000);

  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 720 },
    });

    const page = await context.newPage();

    // ── Navigate ──────────────────────────────────────────────────

    logs.push(`${timestamp()} Navigating to ${optOutUrl}`);
    await page.goto(optOutUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForTimeout(2000);
    logs.push(`${timestamp()} Page loaded`);

    // ── Helper: try selectors in order until one matches ─────────

    async function tryFill(
      selectorList: string[],
      value: string,
      label: string
    ): Promise<boolean> {
      for (const sel of selectorList) {
        const el = await page.$(sel);
        if (el) {
          await el.click();
          await el.fill(value);
          logs.push(`${timestamp()} Filled ${label} via "${sel}"`);
          return true;
        }
      }
      logs.push(`${timestamp()} WARN: ${label} field not found`);
      return false;
    }

    // ── Fill fields ──────────────────────────────────────────────

    // Try first+last name fields; fall back to single name field
    const filledFirst = await tryFill(
      FIELD_SELECTORS.firstName,
      fields.firstName,
      "first name"
    );
    const filledLast = await tryFill(
      FIELD_SELECTORS.lastName,
      fields.lastName,
      "last name"
    );

    if (!filledFirst && !filledLast) {
      await tryFill(FIELD_SELECTORS.fullName, fields.fullName, "full name");
    }

    await tryFill(FIELD_SELECTORS.email, fields.email, "email");

    if (fields.phone) {
      await tryFill(FIELD_SELECTORS.phone, fields.phone, "phone");
    }
    if (fields.address) {
      await tryFill(FIELD_SELECTORS.address, fields.address, "address");
    }

    // ── Check confirmation checkbox if present ───────────────────

    for (const sel of CHECKBOX_SELECTORS) {
      const cb = await page.$(sel);
      if (cb) {
        const checked = await cb.isChecked();
        if (!checked) {
          await cb.check();
          logs.push(`${timestamp()} Checked confirmation checkbox via "${sel}"`);
        }
        break;
      }
    }

    // ── Take pre-submit screenshot ───────────────────────────────

    const screenshotBuffer = await page.screenshot({ fullPage: true });
    screenshotBase64 = screenshotBuffer.toString("base64");
    logs.push(`${timestamp()} Captured pre-submit screenshot (${screenshotBuffer.length} bytes)`);

    // ── Submit ───────────────────────────────────────────────────

    let submitted = false;
    for (const sel of SUBMIT_SELECTORS) {
      const btn = await page.$(sel);
      if (btn) {
        await btn.click();
        logs.push(`${timestamp()} Clicked submit via "${sel}"`);
        submitted = true;
        break;
      }
    }

    if (!submitted) {
      logs.push(`${timestamp()} WARN: No submit button found`);
      await context.close();
      return {
        success: false,
        screenshotBase64,
        error: "Submit button not found on page",
        duration: Date.now() - start,
      };
    }

    // Wait for post-submit navigation/response
    await page.waitForTimeout(3000);

    // Post-submit screenshot (overwrite — we keep the latest)
    const postBuffer = await page.screenshot({ fullPage: true });
    screenshotBase64 = postBuffer.toString("base64");
    logs.push(`${timestamp()} Captured post-submit screenshot`);

    await context.close();

    return {
      success: true,
      screenshotBase64,
      duration: Date.now() - start,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown automation error";
    logs.push(`${timestamp()} ERROR: ${error}`);
    return {
      success: false,
      screenshotBase64,
      error,
      duration: Date.now() - start,
    };
  } finally {
    clearTimeout(killTimer);
    try { await browser.close(); } catch {}
  }
}

// ── Mock automation for local dev ───────────────────────────────────

async function runMockAutomation(
  optOutUrl: string,
  fields: FormFields,
  logs: string[]
): Promise<AutomationResult> {
  const start = Date.now();

  logs.push(`${timestamp()} MOCK: Simulating form automation for ${optOutUrl}`);
  logs.push(`${timestamp()} MOCK: Would fill name="${fields.fullName}", email="${fields.email}"`);

  if (fields.phone) {
    logs.push(`${timestamp()} MOCK: Would fill phone="${fields.phone}"`);
  }
  if (fields.address) {
    logs.push(`${timestamp()} MOCK: Would fill address="${fields.address}"`);
  }

  // Simulate processing time (1.5–3.5s)
  await new Promise((r) => setTimeout(r, 1500 + Math.random() * 2000));

  logs.push(`${timestamp()} MOCK: Form submitted successfully`);

  return {
    success: true,
    duration: Date.now() - start,
  };
}

// ── Public API ──────────────────────────────────────────────────────

/**
 * Submit a data broker opt-out form for a given DeletionRequest.
 *
 * 1. Loads the request + user + profile + broker from Prisma.
 * 2. Decrypts the user's PII.
 * 3. Launches headless Chromium (or mock in dev) and fills the form.
 * 4. Updates DeletionRequest with status, timestamps, and execution logs.
 */
export async function submitOptOutForm(
  requestId: string
): Promise<AutomationResult> {
  const logs: string[] = [];

  // ── 1. Load request graph ──────────────────────────────────────

  const deletionRequest = await prisma.deletionRequest.findUnique({
    where: { id: requestId },
    include: {
      user: { include: { profile: true } },
      broker: true,
    },
  });

  if (!deletionRequest) {
    return {
      success: false,
      error: `DeletionRequest ${requestId} not found`,
      duration: 0,
    };
  }

  const { user, broker } = deletionRequest;

  if (!user.profile) {
    return { success: false, error: "User profile not found", duration: 0 };
  }

  logs.push(`${timestamp()} Starting form automation for broker "${broker.name}"`);
  logs.push(`${timestamp()} Opt-out URL: ${broker.optOutUrl}`);

  // ── 2. Decrypt PII ─────────────────────────────────────────────

  const firstName = decryptData(user.profile.encryptedFirstName);
  const lastName = decryptData(user.profile.encryptedLastName);

  const fields: FormFields = {
    fullName: `${firstName} ${lastName}`,
    firstName,
    lastName,
    email: user.email,
    phone: user.profile.encryptedPhoneNumber
      ? decryptData(user.profile.encryptedPhoneNumber)
      : undefined,
    address: user.profile.encryptedPrimaryAddress
      ? decryptData(user.profile.encryptedPrimaryAddress)
      : undefined,
  };

  logs.push(`${timestamp()} Decrypted profile for ${fields.fullName}`);

  // ── 3. Run automation ──────────────────────────────────────────

  const IS_MOCK =
    !process.env.PLAYWRIGHT_HEADLESS || process.env.PLAYWRIGHT_HEADLESS === "mock";

  const result = IS_MOCK
    ? await runMockAutomation(broker.optOutUrl, fields, logs)
    : await runPlaywrightAutomation(broker.optOutUrl, fields, logs);

  logs.push(
    `${timestamp()} Automation ${result.success ? "completed" : "failed"} in ${result.duration}ms`
  );

  // ── 4. Persist result ──────────────────────────────────────────

  if (result.success) {
    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "SENT",
        sentAt: new Date(),
        rawLogs: logs.join("\n"),
      },
    });
  } else {
    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "FAILED",
        failureReason: result.error,
        retryCount: { increment: 1 },
        lastRetryAt: new Date(),
        rawLogs: logs.join("\n"),
      },
    });
  }

  return result;
}
