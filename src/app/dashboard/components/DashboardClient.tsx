"use client";

import { useState, useTransition } from "react";
import {
  Shield,
  AlertTriangle,
  CheckCircle,
  Clock,
  Send,
  Globe,
  Loader2,
  Zap,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { runBreachScan, initializeDeletionRequests } from "@/app/actions/discovery";
import { BrokerTable } from "./BrokerTable";
import { BreachAlertList } from "./BreachAlertList";
import type { DashboardStats } from "@/types";
import type { BreachLogRow, DeletionRequestRow } from "./types";

interface DashboardClientProps {
  initialStats: DashboardStats;
  initialRequests: DeletionRequestRow[];
  initialBreaches: BreachLogRow[];
}

export default function DashboardClient({
  initialStats,
  initialRequests,
  initialBreaches,
}: DashboardClientProps) {
  const [stats, setStats] = useState(initialStats);
  const [requests, setRequests] = useState(initialRequests);
  const [breaches, setBreaches] = useState(initialBreaches);

  const [isScanning, startScan] = useTransition();
  const [isSending, startSend] = useTransition();

  // ── Re-fetch via API after mutations ────────────────────────────

  async function refreshData() {
    try {
      const [reqRes, breachRes] = await Promise.all([
        fetch("/api/deletion-requests"),
        fetch("/api/breaches"),
      ]);

      if (!reqRes.ok || !breachRes.ok) {
        console.error("Dashboard refresh failed:", reqRes.status, breachRes.status);
        return;
      }

      const reqData = await reqRes.json();
      const breachData = await breachRes.json();

      setStats(reqData.stats ?? stats);
      setRequests(reqData.requests ?? []);
      setBreaches(breachData.breaches ?? []);
    } catch (err) {
      console.error("Dashboard refresh error:", err);
    }
  }

  function handleScanBreaches() {
    startScan(async () => {
      await runBreachScan();
      await initializeDeletionRequests();
      await refreshData();
    });
  }

  function handleSendAllPending() {
    startSend(async () => {
      await fetch("/api/deletion-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      await refreshData();
    });
  }

  const pendingCount = stats.requestsPending;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Privacy Dashboard</h1>
          <p className="text-slate-400 text-sm mt-1">
            Your data protection command center
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="secondary"
            onClick={handleScanBreaches}
            disabled={isScanning}
            className="text-sm"
          >
            {isScanning ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <RefreshCw className="w-4 h-4 mr-2" />
            )}
            Scan Breaches
          </Button>
          <Button
            onClick={handleSendAllPending}
            disabled={isSending || pendingCount === 0}
            className="bg-emerald-600 hover:bg-emerald-500 text-sm"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Zap className="w-4 h-4 mr-2" />
            )}
            Send All ({pendingCount})
          </Button>
        </div>
      </div>

      {/* ── Privacy Score + Metric Cards ──────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="border-slate-700/50 bg-slate-800/40 lg:row-span-2">
          <CardContent className="p-6 flex flex-col items-center justify-center h-full">
            <div className="relative w-32 h-32 mb-4">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-700/50"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${(stats.privacyScore / 100) * 327} 327`}
                  className="text-emerald-500 transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold text-white">
                  {stats.privacyScore}
                </span>
                <span className="text-xs text-slate-500">/ 100</span>
              </div>
            </div>
            <p className="text-sm font-medium text-slate-300">Privacy Score</p>
            <p className="text-xs text-slate-500 mt-1 text-center">
              {stats.requestsCompleted} of {stats.totalBrokers} brokers confirmed
              deleted
            </p>
          </CardContent>
        </Card>

        {[
          {
            label: "Total Exposed Brokers",
            value: stats.totalBrokers,
            icon: Globe,
            color: "text-blue-400",
            bg: "bg-blue-500/10",
          },
          {
            label: "Removals Completed",
            value: stats.requestsCompleted,
            icon: CheckCircle,
            color: "text-emerald-400",
            bg: "bg-emerald-500/10",
          },
          {
            label: "Requests Pending",
            value: stats.requestsPending,
            icon: Clock,
            color: "text-amber-400",
            bg: "bg-amber-500/10",
          },
          {
            label: "Breaches Found",
            value: stats.breachesFound,
            icon: AlertTriangle,
            color: "text-red-400",
            bg: "bg-red-500/10",
          },
        ].map((metric) => (
          <Card
            key={metric.label}
            className="border-slate-700/50 bg-slate-800/40"
          >
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 mb-1">{metric.label}</p>
                  <p className="text-2xl font-bold text-white">{metric.value}</p>
                </div>
                <div
                  className={`w-10 h-10 rounded-lg ${metric.bg} flex items-center justify-center`}
                >
                  <metric.icon className={`w-5 h-5 ${metric.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Tabbed Content ───────────────────────────────────────── */}
      <Tabs defaultValue="requests" className="mt-8">
        <TabsList>
          <TabsTrigger value="requests">
            <Send className="w-3.5 h-3.5 mr-1.5" />
            Deletion Requests
          </TabsTrigger>
          <TabsTrigger value="breaches">
            <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
            Breach Alerts ({breaches.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="requests">
          <BrokerTable
            requests={requests}
            isScanning={isScanning}
            onScanBreaches={handleScanBreaches}
            onRefresh={refreshData}
          />
        </TabsContent>

        <TabsContent value="breaches">
          <BreachAlertList
            breaches={breaches}
            isScanning={isScanning}
            onScanBreaches={handleScanBreaches}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
