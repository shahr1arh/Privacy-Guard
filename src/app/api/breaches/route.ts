import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { checkEmailBreaches } from "@/lib/services/breachScanner";

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const breaches = await prisma.breachLog.findMany({
      where: { userId: authUser.id },
      orderBy: { breachDate: "desc" },
    });

    return NextResponse.json({ breaches });
  } catch (err) {
    console.error("Breach fetch error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const supabase = createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await prisma.user.upsert({
      where: { id: authUser.id },
      update: {},
      create: { id: authUser.id, email: authUser.email },
    });

    const results = await checkEmailBreaches(authUser.email);

    // Sequential upserts to avoid overwhelming the connection pool
    const upserted = [];
    for (const breach of results) {
      const row = await prisma.breachLog.upsert({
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
      upserted.push(row);
    }

    return NextResponse.json({
      found: upserted.length,
      breaches: upserted,
    });
  } catch (err) {
    console.error("Breach scan error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
