import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { dispatchDeletionEmail } from "@/lib/services/emailDispatcher";
import type { DashboardStats } from "@/types";

// ── GET: Fetch stats + requests for the dashboard ───────────────────

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: authUser.id },
      include: { profile: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const requests = await prisma.deletionRequest.findMany({
      where: { userId: dbUser.id, archived: false },
      include: {
        broker: {
          select: {
            name: true,
            domain: true,
            targetType: true,
            riskLevel: true,
            privacyEmail: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const totalBrokers = await prisma.dataBroker.count({
      where: { active: true },
    });
    const breachCount = await prisma.breachLog.count({
      where: { userId: dbUser.id },
    });

    const statusCounts = requests.reduce(
      (acc, r) => {
        acc[r.status] = (acc[r.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    const completed = statusCounts["COMPLETED"] || 0;
    const privacyScore =
      totalBrokers > 0 ? Math.round((completed / totalBrokers) * 100) : 0;

    const stats: DashboardStats = {
      totalBrokers,
      requestsPending: statusCounts["PENDING"] || 0,
      requestsSent: statusCounts["SENT"] || 0,
      requestsCompleted: completed,
      requestsFailed: statusCounts["FAILED"] || 0,
      requestsVerification: statusCounts["VERIFICATION_REQUIRED"] || 0,
      breachesFound: breachCount,
      privacyScore,
    };

    const mappedRequests = requests.map((r) => ({
      ...r,
      broker: {
        name: r.broker.name,
        website: `https://${r.broker.domain}`,
        submissionType: r.broker.targetType,
        riskLevel: r.broker.riskLevel,
        privacyEmail: r.broker.privacyEmail ?? null,
      },
    }));

    return NextResponse.json({ stats, requests: mappedRequests });
  } catch (err) {
    console.error("Deletion requests GET error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// ── POST: Dispatch email-based deletion requests ────────────────────

export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: authUser.id },
      include: { profile: true },
    });

    if (!dbUser?.profile?.hasSignedLPoA) {
      return NextResponse.json(
        { error: "Complete onboarding first" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { requestId } = body as { requestId?: string };

    // Find matching PENDING requests
    const whereClause = requestId
      ? { id: requestId, userId: dbUser.id, status: "PENDING" as const }
      : { userId: dbUser.id, status: "PENDING" as const, method: "EMAIL" as const };

    const pendingRequests = await prisma.deletionRequest.findMany({
      where: whereClause,
      include: { broker: true },
    });

    if (pendingRequests.length === 0) {
      return NextResponse.json(
        { error: "No pending email requests found" },
        { status: 404 }
      );
    }

    // Dispatch each request through the emailDispatcher service.
    // Stagger emails by 2s to avoid spam flagging from Resend and
    // receiving mail servers when batch-sending to many brokers.
    let sentCount = 0;
    let failedCount = 0;

    for (const req of pendingRequests) {
      if (req.broker.targetType === "EMAIL") {
        if (sentCount > 0) {
          await new Promise((r) => setTimeout(r, 2000));
        }

        const result = await dispatchDeletionEmail(req.id);
        if (result.success) {
          sentCount++;
        } else {
          failedCount++;
        }
      }
    }

    return NextResponse.json({
      processed: pendingRequests.length,
      sent: sentCount,
      failed: failedCount,
    });
  } catch (err) {
    console.error("Deletion requests POST error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
