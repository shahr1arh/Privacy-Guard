import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const deletionRequest = await prisma.deletionRequest.findFirst({
      where: { id: params.id, userId: authUser.id },
      include: { broker: true },
    });

    if (!deletionRequest) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ request: deletionRequest });
  } catch (err) {
    console.error("Get deletion request error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { status } = body as { status: string };

    const validStatuses = [
      "PENDING",
      "QUEUED_FOR_AUTOMATION",
      "PROCESSING",
      "SENT",
      "VERIFICATION_REQUIRED",
      "COMPLETED",
      "FAILED",
    ];

    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    // Fetch existing record to append logs instead of overwriting
    const existing = await prisma.deletionRequest.findFirst({
      where: { id: params.id, userId: authUser.id },
      select: { rawLogs: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      );
    }

    const newLog = `[${new Date().toISOString()}] Status manually updated to ${status}`;
    const rawLogs = existing.rawLogs
      ? `${existing.rawLogs}\n${newLog}`
      : newLog;

    const updated = await prisma.deletionRequest.updateMany({
      where: { id: params.id, userId: authUser.id },
      data: {
        status: status as any,
        completedAt: status === "COMPLETED" ? new Date() : undefined,
        respondedAt: status === "VERIFICATION_REQUIRED" ? new Date() : undefined,
        rawLogs,
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: "Request not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Update deletion request error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
