import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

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
    });

    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const brokers = await prisma.dataBroker.findMany({
      where: { active: true },
      include: {
        deletionRequests: {
          where: { userId: dbUser.id, archived: false },
          select: { id: true, status: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const brokersWithStatus = brokers.map((broker) => ({
      id: broker.id,
      name: broker.name,
      website: `https://${broker.domain}`,
      optOutUrl: broker.optOutUrl,
      category: broker.category,
      riskLevel: broker.riskLevel,
      submissionType: broker.targetType,
      estimatedTime: broker.estimatedTime,
      requestStatus: broker.deletionRequests[0]?.status ?? null,
      requestId: broker.deletionRequests[0]?.id ?? null,
    }));

    return NextResponse.json({ brokers: brokersWithStatus });
  } catch (err) {
    console.error("Brokers fetch error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
