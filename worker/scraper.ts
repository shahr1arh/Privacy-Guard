/**
 * Standalone Playwright worker — polls the database for
 * QUEUED_FOR_AUTOMATION jobs and executes them.
 *
 * Designed to run in a long-lived container (Render, Railway, Fly.io)
 * separate from the Next.js serverless deployment.
 *
 * Usage:
 *   npx tsx worker/scraper.ts
 *
 * Required env vars:
 *   DATABASE_URL          — PostgreSQL connection string
 *   DIRECT_URL            — Direct PostgreSQL connection (non-pooled)
 *   ENCRYPTION_KEY        — 64-char hex key for PII decryption
 *   PLAYWRIGHT_HEADLESS   — set to anything other than "mock" for real browsers
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const POLL_INTERVAL_MS = 15_000; // 15 seconds
const SHUTDOWN_GRACE_MS = 5_000;

let isShuttingDown = false;

// ── Logging ─────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(`[worker ${new Date().toISOString()}] ${msg}`);
}

function logError(msg: string, err?: unknown) {
  const detail = err instanceof Error ? err.message : String(err ?? "");
  console.error(`[worker ${new Date().toISOString()}] ERROR: ${msg}${detail ? ` — ${detail}` : ""}`);
}

// ── Form automation (inlined to avoid path alias issues) ────────────
// This duplicates the core logic from src/lib/services/formAutomation.ts
// because the worker runs outside Next.js and cannot use @/ path aliases.

import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;

function getKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length !== 64) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string");
  }
  return Buffer.from(key, "hex");
}

function decryptData(cipherText: string): string {
  const k = getKey();
  const [ivHex, authTagHex, encrypted] = cipherText.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, k, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// ── Selector strategies ─────────────────────────────────────────────

const FIELD_SELECTORS = {
  firstName: [
    'input[name*="first" i][name*="name" i]',
    'input[id*="first" i][id*="name" i]',
    'input[placeholder*="first name" i]',
  ],
  lastName: [
    'input[name*="last" i][name*="name" i]',
    'input[id*="last" i][id*="name" i]',
    'input[placeholder*="last name" i]',
  ],
  fullName: [
    'input[name="name" i]',
    'input[name*="full" i][name*="name" i]',
    'input[placeholder*="full name" i]',
    'input[placeholder*="your name" i]',
  ],
  email: [
    'input[type="email"]',
    'input[name*="email" i]',
    'input[id*="email" i]',
    'input[placeholder*="email" i]',
  ],
  phone: [
    'input[type="tel"]',
    'input[name*="phone" i]',
    'input[placeholder*="phone" i]',
  ],
  address: [
    'input[name*="address" i]',
    'textarea[name*="address" i]',
    'input[placeholder*="address" i]',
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
];

// ── Core automation ─────────────────────────────────────────────────

async function executeFormAutomation(requestId: string): Promise<void> {
  const logs: string[] = [];
  const ts = () => `[${new Date().toISOString()}]`;

  const request = await prisma.deletionRequest.findUnique({
    where: { id: requestId },
    include: {
      user: { include: { profile: true } },
      broker: true,
    },
  });

  if (!request) throw new Error(`Request ${requestId} not found`);
  if (!request.user.profile) throw new Error("User profile not found");

  const { user, broker } = request;
  const profile = user.profile;

  const firstName = decryptData(profile.encryptedFirstName);
  const lastName = decryptData(profile.encryptedLastName);
  const email = user.email;
  const phone = profile.encryptedPhoneNumber
    ? decryptData(profile.encryptedPhoneNumber)
    : undefined;
  const address = profile.encryptedPrimaryAddress
    ? decryptData(profile.encryptedPrimaryAddress)
    : undefined;
  const fullName = `${firstName} ${lastName}`;

  logs.push(`${ts()} Worker starting form automation for "${broker.name}"`);
  logs.push(`${ts()} URL: ${broker.optOutUrl}`);

  const IS_MOCK =
    !process.env.PLAYWRIGHT_HEADLESS || process.env.PLAYWRIGHT_HEADLESS === "mock";

  if (IS_MOCK) {
    logs.push(`${ts()} MOCK: Would fill name="${fullName}", email="${email}"`);
    await new Promise((r) => setTimeout(r, 2000));
    logs.push(`${ts()} MOCK: Form submitted successfully`);

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "SENT",
        sentAt: new Date(),
        rawLogs: logs.join("\n"),
      },
    });
    return;
  }

  // ── Real Playwright execution ──────────────────────────────────

  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });

  // Hard timeout: kill the browser if the entire session exceeds 60s.
  // Prevents hung pages from leaking Chromium processes and OOMing the container.
  const killTimer = setTimeout(async () => {
    logs.push(`${ts()} TIMEOUT: Forcing browser close after 60s`);
    try { await browser.close(); } catch {}
  }, 60_000);

  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();

    logs.push(`${ts()} Navigating...`);
    await page.goto(broker.optOutUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForTimeout(2000);
    logs.push(`${ts()} Page loaded`);

    // Helper: try selectors until one matches
    async function tryFill(
      sels: string[],
      value: string,
      label: string
    ): Promise<boolean> {
      for (const sel of sels) {
        const el = await page.$(sel);
        if (el) {
          await el.click();
          await el.fill(value);
          logs.push(`${ts()} Filled ${label}`);
          return true;
        }
      }
      logs.push(`${ts()} WARN: ${label} not found`);
      return false;
    }

    const filledFirst = await tryFill(FIELD_SELECTORS.firstName, firstName, "first name");
    const filledLast = await tryFill(FIELD_SELECTORS.lastName, lastName, "last name");
    if (!filledFirst && !filledLast) {
      await tryFill(FIELD_SELECTORS.fullName, fullName, "full name");
    }
    await tryFill(FIELD_SELECTORS.email, email, "email");
    if (phone) await tryFill(FIELD_SELECTORS.phone, phone, "phone");
    if (address) await tryFill(FIELD_SELECTORS.address, address, "address");

    // Checkbox
    for (const sel of CHECKBOX_SELECTORS) {
      const cb = await page.$(sel);
      if (cb && !(await cb.isChecked())) {
        await cb.check();
        logs.push(`${ts()} Checked consent checkbox`);
        break;
      }
    }

    // Screenshot
    await page.screenshot({ fullPage: true });
    logs.push(`${ts()} Captured pre-submit screenshot`);

    // Submit
    let submitted = false;
    for (const sel of SUBMIT_SELECTORS) {
      const btn = await page.$(sel);
      if (btn) {
        await btn.click();
        logs.push(`${ts()} Clicked submit`);
        submitted = true;
        break;
      }
    }

    if (!submitted) {
      throw new Error("Submit button not found on page");
    }

    await page.waitForTimeout(3000);
    logs.push(`${ts()} Post-submit wait complete`);

    await context.close();

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "SENT",
        sentAt: new Date(),
        rawLogs: logs.join("\n"),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logs.push(`${ts()} ERROR: ${message}`);

    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "FAILED",
        failureReason: message,
        retryCount: { increment: 1 },
        lastRetryAt: new Date(),
        rawLogs: logs.join("\n"),
      },
    });
  } finally {
    clearTimeout(killTimer);
    try { await browser.close(); } catch {}
  }
}

// ── Poll loop ───────────────────────────────────────────────────────

async function pollOnce(): Promise<void> {
  if (isShuttingDown) return;

  try {
    // Atomically claim the oldest queued job by updating its status
    // Use a transaction to prevent double-execution across workers
    const job = await prisma.$transaction(async (tx) => {
      const candidate = await tx.deletionRequest.findFirst({
        where: {
          status: "QUEUED_FOR_AUTOMATION",
          method: "FORM",
        },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      if (!candidate) return null;

      return tx.deletionRequest.update({
        where: { id: candidate.id },
        data: {
          status: "PROCESSING",
          rawLogs: `[${new Date().toISOString()}] Claimed by worker, starting Playwright execution`,
        },
        include: { broker: { select: { name: true } } },
      });
    });

    if (!job) return; // Nothing to do

    log(`Processing job ${job.id} for broker "${job.broker.name}"`);

    await executeFormAutomation(job.id);

    log(`Completed job ${job.id}`);
  } catch (err) {
    logError("Poll cycle failed", err);
  }
}

async function startPolling(): Promise<void> {
  log(`Worker started — polling every ${POLL_INTERVAL_MS / 1000}s`);

  // Initial poll
  await pollOnce();

  // Recurring poll
  const interval = setInterval(async () => {
    if (isShuttingDown) {
      clearInterval(interval);
      return;
    }
    await pollOnce();
  }, POLL_INTERVAL_MS);
}

// ── Graceful shutdown ───────────────────────────────────────────────

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log(`Received ${signal} — shutting down gracefully...`);

  // Give in-flight work a moment to finish
  await new Promise((r) => setTimeout(r, SHUTDOWN_GRACE_MS));
  await prisma.$disconnect();
  log("Worker stopped.");
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ── Entrypoint ──────────────────────────────────────────────────────

startPolling().catch((err) => {
  logError("Fatal startup error", err);
  process.exit(1);
});
