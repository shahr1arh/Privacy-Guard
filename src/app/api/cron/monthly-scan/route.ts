/**
 * Monthly cron endpoint for continuous privacy monitoring.
 *
 * Designed to be triggered by an external scheduler (e.g., Vercel Cron,
 * GitHub Actions, or a system crontab) every 30 days.
 *
 * Two responsibilities:
 * 1. Re-scan every user's email for new breaches.
 * 2. Reset COMPLETED deletion requests older than 90 days back to
 *    PENDING to combat "Ghost Data" (brokers re-scraping data).
 *
 * Protected by CRON_SECRET in the Authorization header.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkEmailBreaches } from "@/lib/services/breachScanner";

// ── Constants ───────────────────────────────────────────────────────

const GHOST_DATA_THRESHOLD_DAYS = 90;

// ── Route handler ───────────────────────────────────────────────────

export async function GET(request: Request) {
  // ── Auth ────────────────────────────────────────────────────────

  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "");

  if (token !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  console.log("[cron:monthly-scan] Starting monthly scan...");

  // ── 1. Fetch all users with active profiles ────────────────────

  const users = await prisma.user.findMany({
    where: {
      profile: {
        hasSignedLPoA: true,
      },
    },
    select: {
      id: true,
      email: true,
    },
  });

  console.log(`[cron:monthly-scan] Found ${users.length} active users`);

  let totalNewBreaches = 0;
  let usersScanned = 0;
  let scanErrors = 0;

  // ── 2. Breach re-scan (sequential to avoid connection pool pressure) ─

  for (const user of users) {
    try {
      const breaches = await checkEmailBreaches(user.email);

      let newForUser = 0;

      for (const breach of breaches) {
        const existing = await prisma.breachLog.findUnique({
          where: {
            userId_breachName: {
              userId: user.id,
              breachName: breach.breachName,
            },
          },
        });

        if (!existing) {
          await prisma.breachLog.create({
            data: {
              userId: user.id,
              breachName: breach.breachName,
              breachDomain: breach.breachDomain,
              breachDate: breach.breachDate,
              exposedData: breach.exposedData,
              description: breach.description,
              severity: breach.severity,
            },
          });
          newForUser++;
        }
      }

      totalNewBreaches += newForUser;
      usersScanned++;

      if (newForUser > 0) {
        console.log(
          `[cron:monthly-scan] User ${user.id}: ${newForUser} new breaches found`
        );
      }
    } catch (err) {
      scanErrors++;
      console.error(
        `[cron:monthly-scan] Error scanning user ${user.id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  // ── 3. Ghost Data re-initiation ─────────────────────────────────
  // Instead of overwriting completed requests (which destroys the
  // audit trail), we archive the old row and create a fresh PENDING
  // request for the same broker. This preserves proof that a prior
  // deletion cycle was completed.

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - GHOST_DATA_THRESHOLD_DAYS);

  const staleRequests = await prisma.deletionRequest.findMany({
    where: {
      status: "COMPLETED",
      archived: false,
      completedAt: {
        lt: cutoffDate,
      },
    },
    select: { id: true, userId: true, brokerId: true, method: true },
  });

  let requestsReinitiated = 0;

  for (const stale of staleRequests) {
    try {
      await prisma.$transaction([
        // Archive the old record (preserves audit history)
        prisma.deletionRequest.update({
          where: { id: stale.id },
          data: { archived: true },
        }),
        // Create a fresh PENDING request for the next deletion cycle
        prisma.deletionRequest.create({
          data: {
            userId: stale.userId,
            brokerId: stale.brokerId,
            method: stale.method,
            status: "PENDING",
            rawLogs: `[${new Date().toISOString()}] Auto-created by monthly cron: previous deletion completed > ${GHOST_DATA_THRESHOLD_DAYS} days ago. Re-initiating deletion cycle to combat Ghost Data.`,
          },
        }),
      ]);
      requestsReinitiated++;
    } catch (err) {
      console.error(
        `[cron:monthly-scan] Error re-initiating request ${stale.id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  console.log(
    `[cron:monthly-scan] Complete. Users: ${usersScanned}, New breaches: ${totalNewBreaches}, Requests re-initiated: ${requestsReinitiated}, Errors: ${scanErrors}`
  );

  return NextResponse.json({
    success: true,
    usersScanned,
    newBreachesFound: totalNewBreaches,
    requestsReinitiated,
    scanErrors,
  });
}
