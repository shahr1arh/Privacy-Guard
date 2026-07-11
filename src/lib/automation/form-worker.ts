/**
 * Playwright-based form automation worker.
 * Navigates to a broker's opt-out page, fills out the form, and submits.
 *
 * In production, this runs as a standalone worker process consuming
 * from a BullMQ queue. For MVP, it's invoked by the in-memory queue.
 *
 * Usage:
 *   import { chromium } from 'playwright';
 *   const browser = await chromium.launch({ headless: true });
 *   await fillOptOutForm(browser, { ... });
 *   await browser.close();
 */

interface FormAutomationParams {
  optOutUrl: string;
  formData: {
    fullName: string;
    email: string;
    phone?: string;
    address?: string;
  };
  /** CSS selectors for form fields — override per broker */
  selectors?: {
    nameField?: string;
    emailField?: string;
    phoneField?: string;
    addressField?: string;
    submitButton?: string;
    confirmCheckbox?: string;
  };
}

interface AutomationResult {
  success: boolean;
  screenshotPath?: string;
  error?: string;
  duration: number;
}

/**
 * Default selectors that work with common opt-out form patterns.
 * Broker-specific overrides can be passed in params.selectors.
 */
const DEFAULT_SELECTORS = {
  nameField:
    'input[name*="name" i], input[placeholder*="name" i], input[id*="name" i], input[aria-label*="name" i]',
  emailField:
    'input[type="email"], input[name*="email" i], input[placeholder*="email" i], input[id*="email" i]',
  phoneField:
    'input[type="tel"], input[name*="phone" i], input[placeholder*="phone" i]',
  addressField:
    'input[name*="address" i], textarea[name*="address" i], input[placeholder*="address" i]',
  submitButton:
    'button[type="submit"], input[type="submit"], button:has-text("Submit"), button:has-text("Remove"), button:has-text("Opt Out"), button:has-text("Delete")',
  confirmCheckbox:
    'input[type="checkbox"][name*="confirm" i], input[type="checkbox"][name*="agree" i], input[type="checkbox"][name*="consent" i]',
};

export async function fillOptOutForm(
  browser: any, // playwright Browser instance
  params: FormAutomationParams
): Promise<AutomationResult> {
  const start = Date.now();
  const selectors = { ...DEFAULT_SELECTORS, ...params.selectors };

  let page: any;

  try {
    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 720 },
    });

    page = await context.newPage();

    // Navigate to opt-out page
    console.log(`[Automation] Navigating to ${params.optOutUrl}`);
    await page.goto(params.optOutUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    // Wait for page to stabilize
    await page.waitForTimeout(2000);

    // Fill name field
    const nameInput = await page.$(selectors.nameField);
    if (nameInput) {
      await nameInput.click();
      await nameInput.fill(params.formData.fullName);
      console.log("[Automation] Filled name field");
    } else {
      console.warn("[Automation] Name field not found");
    }

    // Fill email field
    const emailInput = await page.$(selectors.emailField);
    if (emailInput) {
      await emailInput.click();
      await emailInput.fill(params.formData.email);
      console.log("[Automation] Filled email field");
    } else {
      console.warn("[Automation] Email field not found");
    }

    // Fill phone if available and field exists
    if (params.formData.phone) {
      const phoneInput = await page.$(selectors.phoneField);
      if (phoneInput) {
        await phoneInput.click();
        await phoneInput.fill(params.formData.phone);
        console.log("[Automation] Filled phone field");
      }
    }

    // Fill address if available and field exists
    if (params.formData.address) {
      const addressInput = await page.$(selectors.addressField);
      if (addressInput) {
        await addressInput.click();
        await addressInput.fill(params.formData.address);
        console.log("[Automation] Filled address field");
      }
    }

    // Check confirmation checkbox if present
    const checkbox = await page.$(selectors.confirmCheckbox);
    if (checkbox) {
      const isChecked = await checkbox.isChecked();
      if (!isChecked) {
        await checkbox.check();
        console.log("[Automation] Checked confirmation checkbox");
      }
    }

    // Take pre-submit screenshot
    const screenshotPath = `/tmp/optout_${Date.now()}.png`;
    await page.screenshot({ path: screenshotPath, fullPage: true });

    // Click submit
    const submitBtn = await page.$(selectors.submitButton);
    if (submitBtn) {
      await submitBtn.click();
      console.log("[Automation] Clicked submit button");

      // Wait for navigation or response
      await page.waitForTimeout(3000);

      // Take post-submit screenshot
      await page.screenshot({
        path: screenshotPath.replace(".png", "_done.png"),
        fullPage: true,
      });
    } else {
      console.warn("[Automation] Submit button not found");
      return {
        success: false,
        error: "Submit button not found on page",
        screenshotPath,
        duration: Date.now() - start,
      };
    }

    await context.close();

    return {
      success: true,
      screenshotPath,
      duration: Date.now() - start,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown automation error";
    console.error("[Automation] Error:", error);

    // Try to take error screenshot
    if (page) {
      try {
        await page.screenshot({
          path: `/tmp/optout_error_${Date.now()}.png`,
        });
      } catch {}
    }

    return {
      success: false,
      error,
      duration: Date.now() - start,
    };
  }
}

/**
 * Broker-specific selector configurations.
 * Add entries here as you test against real broker opt-out pages.
 */
export const BROKER_SELECTORS: Record<string, FormAutomationParams["selectors"]> = {
  Whitepages: {
    nameField: 'input[name="name"]',
    emailField: 'input[name="email"]',
    submitButton: 'button:has-text("Remove")',
  },
  Spokeo: {
    emailField: 'input[name="email"]',
    submitButton: 'button:has-text("Remove This Listing")',
    confirmCheckbox: 'input[name="confirm_optout"]',
  },
  BeenVerified: {
    nameField: '#firstName',
    emailField: '#email',
    submitButton: 'button[type="submit"]',
  },
};

/**
 * Mock automation for local development.
 * Simulates the form-filling process without a real browser.
 */
export async function mockFormAutomation(
  params: FormAutomationParams
): Promise<AutomationResult> {
  const start = Date.now();

  console.log("[MOCK Automation]", {
    url: params.optOutUrl,
    name: params.formData.fullName,
    email: params.formData.email,
  });

  // Simulate processing time
  await new Promise((r) => setTimeout(r, 1500 + Math.random() * 2000));

  // 90% success rate for mock
  const success = Math.random() > 0.1;

  return {
    success,
    error: success ? undefined : "Mock: Simulated form submission failure",
    duration: Date.now() - start,
  };
}
