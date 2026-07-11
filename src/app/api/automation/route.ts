import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

/**
 * Queues a FORM-based DeletionRequest for the standalone Playwright worker.
 *
 * Instead of running Playwright in-process (which would exceed serverless
 * timeouts), this route simply flips the request status to
 * QUEUED_FOR_AUTOMATION and returns immediately. The external worker
 * polls for this status and handles execution.
 */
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
    const { requestId } = body as { requestId: string };

    if (!requestId) {
      return NextResponse.json(
        { error: "requestId is required" },
        { status: 400 }
      );
    }

    const deletionRequest = await prisma.deletionRequest.findFirst({
      where: { id: requestId, userId: dbUser.id },
      include: { broker: true },
    });

    if (!deletionRequest) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      );
    }

    if (deletionRequest.broker.targetType !== "FORM") {
      return NextResponse.json(
        { error: "This broker uses email-based submissions, not form automation" },
        { status: 400 }
      );
    }

    // Queue for the external worker instead of running Playwright here
    await prisma.deletionRequest.update({
      where: { id: requestId },
      data: {
        status: "QUEUED_FOR_AUTOMATION",
        rawLogs: `[${new Date().toISOString()}] Queued for Playwright worker automation`,
      },
    });

    return NextResponse.json({
      success: true,
      status: "QUEUED_FOR_AUTOMATION",
      broker: deletionRequest.broker.name,
    });
  } catch (err) {
    console.error("Automation trigger error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
