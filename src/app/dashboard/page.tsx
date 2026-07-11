import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { DashboardClient } from "./components";
import type { DashboardStats } from "@/types";

/**
 * Dashboard page — React Server Component.
 *
 * Fetches all data server-side via Prisma (no API round-trips), then
 * hands serialisable props to DashboardClient for interactivity.
 */
export default async function DashboardPage() {
  // ── Auth check ──────────────────────────────────────────────────

  const supabase = createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    redirect("/auth/login");
  }

  // ── Fetch user + profile ────────────────────────────────────────

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    include: { profile: true },
  });

  if (!dbUser?.profile?.hasSignedLPoA) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <Shield className="w-12 h-12 text-slate-600" />
        <p className="text-slate-400">
          Complete onboarding to activate your dashboard.
        </p>
        <a
          href="/onboarding"
          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition-colors"
        >
          Start Onboarding
        </a>
      </div>
    );
  }

  // ── Fetch dashboard data ────────────────────────────────────────

  const [requests, breaches, totalBrokers] = await Promise.all([
    prisma.deletionRequest.findMany({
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
    }),
    prisma.breachLog.findMany({
      where: { userId: dbUser.id },
      orderBy: { breachDate: "desc" },
    }),
    prisma.dataBroker.count({ where: { active: true } }),
  ]);

  // ── Compute stats ──────────────────────────────────────────────

  const statusCounts = requests.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const completed = statusCounts["COMPLETED"] || 0;

  const stats: DashboardStats = {
    totalBrokers,
    requestsPending: statusCounts["PENDING"] || 0,
    requestsSent: statusCounts["SENT"] || 0,
    requestsCompleted: completed,
    requestsFailed: statusCounts["FAILED"] || 0,
    requestsVerification: statusCounts["VERIFICATION_REQUIRED"] || 0,
    breachesFound: breaches.length,
    privacyScore: totalBrokers > 0 ? Math.round((completed / totalBrokers) * 100) : 0,
  };

  // ── Serialise for client ────────────────────────────────────────

  const serialisedRequests = requests.map((r) => ({
    id: r.id,
    status: r.status,
    method: r.method,
    sentAt: r.sentAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    broker: {
      name: r.broker.name,
      website: `https://${r.broker.domain}`,
      submissionType: r.broker.targetType,
      riskLevel: r.broker.riskLevel,
      privacyEmail: r.broker.privacyEmail ?? null,
    },
  }));

  const serialisedBreaches = breaches.map((b) => ({
    id: b.id,
    breachName: b.breachName,
    breachDomain: b.breachDomain,
    breachDate: b.breachDate.toISOString(),
    exposedData: b.exposedData,
    severity: b.severity,
    description: b.description,
  }));

  // ── Render ──────────────────────────────────────────────────────

  return (
    <DashboardClient
      initialStats={stats}
      initialRequests={serialisedRequests}
      initialBreaches={serialisedBreaches}
    />
  );
}
