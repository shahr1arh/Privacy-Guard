"use server";

import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { checkEmailBreaches } from "@/lib/services/breachScanner";

// ── Result types ────────────────────────────────────────────────────

type BreachScanResult =
  | { success: true; found: number; newBreaches: number }
  | { success: false; error: string };

type RequestInitResult =
  | { success: true; initialized: number }
  | { success: false; error: string };

// ── Helpers ─────────────────────────────────────────────────────────

async function getAuthUserId(): Promise<string | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

// ── Action: Breach Scan ─────────────────────────────────────────────

/**
 * Fetch the authenticated user's email from Supabase Auth, run the
 * XposedOrNot scanner, and upsert every discovered breach into BreachLog.
 */
export async function runBreachScan(): Promise<BreachScanResult> {
  const supabase = createClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser?.email) {
    return { success: false, error: "Unauthorized. Please sign in again." };
  }

  // Ensure User row exists (id = Supabase auth.uid())
  await prisma.user.upsert({
    where: { id: authUser.id },
    update: {},
    create: { id: authUser.id, email: authUser.email },
  });

  try {
    const breaches = await checkEmailBreaches(authUser.email);

    let newBreaches = 0;

    for (const breach of breaches) {
      const existing = await prisma.breachLog.findUnique({
        where: {
          userId_breachName: {
            userId: authUser.id,
            breachName: breach.breachName,
          },
        },
      });

      await prisma.breachLog.upsert({
        where: {
          userId_breachName: {
            userId: authUser.id,
            breachName: breach.breachName,
          },
        },
        update: {
          description: breach.description,
          exposedData: breach.exposedData,
          severity: breach.severity,
        },
        create: {
          userId: authUser.id,
          breachName: breach.breachName,
          breachDomain: breach.breachDomain,
          breachDate: breach.breachDate,
          exposedData: breach.exposedData,
          description: breach.description,
          severity: breach.severity,
        },
      });

      if (!existing) newBreaches++;
    }

    return { success: true, found: breaches.length, newBreaches };
  } catch (err) {
    console.error("[discovery:runBreachScan]", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Breach scan failed.",
    };
  }
}

// ── Action: Initialize Deletion Requests ────────────────────────────

/**
 * For every active DataBroker, create a PENDING DeletionRequest row
 * for the authenticated user. Uses skipDuplicates so it is safe to
 * call repeatedly without creating duplicate records.
 */
export async function initializeDeletionRequests(): Promise<RequestInitResult> {
  const userId = await getAuthUserId();

  if (!userId) {
    return { success: false, error: "Unauthorized." };
  }

  try {
    const brokers = await prisma.dataBroker.findMany({
      where: { active: true },
      select: { id: true, targetType: true },
    });

    if (brokers.length === 0) {
      return { success: true, initialized: 0 };
    }

    const result = await prisma.deletionRequest.createMany({
      data: brokers.map((broker) => ({
        userId,
        brokerId: broker.id,
        status: "PENDING" as const,
        method: broker.targetType,
      })),
      skipDuplicates: true,
    });

    return { success: true, initialized: result.count };
  } catch (err) {
    console.error("[discovery:initializeDeletionRequests]", err);
    return {
      success: false,
      error: "Failed to initialize deletion requests.",
    };
  }
}

// ── Action: Full Discovery (convenience combo) ──────────────────────

/**
 * Run breach scan + request initialization in one call.
 * Useful after onboarding or when the user clicks "Run Discovery".
 */
export async function runFullDiscovery(): Promise<{
  success: boolean;
  breachesFound?: number;
  requestsInitialized?: number;
  error?: string;
}> {
  const scan = await runBreachScan();
  if (!scan.success) {
    return { success: false, error: scan.error };
  }

  const init = await initializeDeletionRequests();
  if (!init.success) {
    return { success: false, error: init.error };
  }

  return {
    success: true,
    breachesFound: scan.found,
    requestsInitialized: init.initialized,
  };
}
