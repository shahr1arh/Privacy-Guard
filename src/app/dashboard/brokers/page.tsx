"use client";

import { useEffect, useState } from "react";
import {
  Globe,
  Mail,
  FileText,
  ExternalLink,
  Loader2,
  Send,
  CheckCircle,
  Clock,
  XCircle,
  Eye,
  Zap,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { BrokerWithStatus } from "@/types";

export default function BrokersPage() {
  const [brokers, setBrokers] = useState<BrokerWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  async function fetchBrokers() {
    try {
      const res = await fetch("/api/brokers");
      const data = await res.json();
      setBrokers(data.brokers || []);
    } catch (err) {
      console.error("Failed to fetch brokers:", err);
    } finally {
      setLoading(false);
    }
  }

  async function sendRequest(requestId: string, method: string) {
    setSendingId(requestId);
    try {
      const endpoint =
        method === "FORM" ? "/api/automation" : "/api/deletion-requests";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      if (!res.ok) {
        console.error("Send request failed:", res.status, await res.text());
      }
      await fetchBrokers();
    } catch (err) {
      console.error("Failed to send request:", err);
    } finally {
      setSendingId(null);
    }
  }

  async function updateStatus(requestId: string, status: string) {
    try {
      const res = await fetch(`/api/deletion-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        console.error("Status update failed:", res.status, await res.text());
      }
      await fetchBrokers();
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  }

  useEffect(() => {
    fetchBrokers();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
      </div>
    );
  }

  const filteredBrokers =
    filter === "all"
      ? brokers
      : brokers.filter((b) => b.requestStatus === filter);

  const statusConfig: Record<
    string,
    { icon: typeof CheckCircle; color: string; label: string; badgeVariant: "success" | "warning" | "danger" | "secondary" | "default" }
  > = {
    PENDING: { icon: Clock, color: "text-slate-400", label: "Pending", badgeVariant: "secondary" },
    QUEUED_FOR_AUTOMATION: { icon: Clock, color: "text-violet-400", label: "Queued", badgeVariant: "secondary" },
    PROCESSING: { icon: Loader2, color: "text-sky-400", label: "Processing", badgeVariant: "default" },
    SENT: { icon: Send, color: "text-blue-400", label: "Sent", badgeVariant: "default" },
    VERIFICATION_REQUIRED: { icon: Eye, color: "text-amber-400", label: "Verify", badgeVariant: "warning" },
    COMPLETED: { icon: CheckCircle, color: "text-emerald-400", label: "Deleted", badgeVariant: "success" },
    FAILED: { icon: XCircle, color: "text-red-400", label: "Failed", badgeVariant: "danger" },
  };

  const categoryLabels: Record<string, string> = {
    "people-search": "People Search",
    "data-aggregator": "Data Aggregator",
    "ad-tracking": "Ad Tracking",
    reputation: "Reputation",
  };

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Data Brokers</h1>
          <p className="text-slate-400 text-sm mt-1">
            {brokers.length} brokers tracked &middot;{" "}
            {brokers.filter((b) => b.requestStatus === "COMPLETED").length}{" "}
            deleted
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { value: "all", label: "All" },
          { value: "PENDING", label: "Pending" },
          { value: "QUEUED_FOR_AUTOMATION", label: "Queued" },
          { value: "PROCESSING", label: "Processing" },
          { value: "SENT", label: "Sent" },
          { value: "VERIFICATION_REQUIRED", label: "Needs Verification" },
          { value: "COMPLETED", label: "Completed" },
          { value: "FAILED", label: "Failed" },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filter === f.value
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-slate-800 text-slate-400 border border-slate-700 hover:text-white"
            }`}
          >
            {f.label}
            {f.value !== "all" && (
              <span className="ml-1.5 text-slate-500">
                {brokers.filter((b) =>
                  f.value === "all" ? true : b.requestStatus === f.value
                ).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Broker Grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredBrokers.map((broker) => {
          const config = statusConfig[broker.requestStatus || "PENDING"] || statusConfig.PENDING;
          const StatusIcon = config.icon;

          return (
            <Card
              key={broker.id}
              className="border-slate-700/50 bg-slate-800/40 hover:border-slate-600/50 transition-colors"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-slate-500" />
                    <h3 className="text-sm font-semibold text-white">
                      {broker.name}
                    </h3>
                  </div>
                  <Badge variant={config.badgeVariant}>
                    <StatusIcon className="w-3 h-3 mr-1" />
                    {config.label}
                  </Badge>
                </div>

                <div className="space-y-2 mb-4">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    {broker.submissionType === "EMAIL" ? (
                      <Mail className="w-3 h-3" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>
                      {broker.submissionType === "EMAIL"
                        ? "Email submission"
                        : "Form submission"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="w-3 h-3" />
                    <span>Est. {broker.estimatedTime}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                        broker.riskLevel === "HIGH"
                          ? "bg-red-500/10 text-red-400"
                          : broker.riskLevel === "MEDIUM"
                            ? "bg-amber-500/10 text-amber-400"
                            : "bg-emerald-500/10 text-emerald-400"
                      }`}
                    >
                      {broker.riskLevel} risk
                    </span>
                    <span className="text-xs text-slate-500">
                      {categoryLabels[broker.category] || broker.category}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  {broker.requestStatus === "PENDING" && broker.requestId && (
                    <Button
                      size="sm"
                      onClick={() =>
                        sendRequest(broker.requestId!, broker.submissionType)
                      }
                      disabled={sendingId === broker.requestId}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-xs"
                    >
                      {sendingId === broker.requestId ? (
                        <Loader2 className="w-3 h-3 animate-spin mr-1" />
                      ) : (
                        <Zap className="w-3 h-3 mr-1" />
                      )}
                      Send Request
                    </Button>
                  )}

                  {broker.requestStatus === "SENT" && broker.requestId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateStatus(broker.requestId!, "COMPLETED")
                      }
                      className="flex-1 text-xs border-slate-600"
                    >
                      <CheckCircle className="w-3 h-3 mr-1" />
                      Mark Deleted
                    </Button>
                  )}

                  {broker.requestStatus === "VERIFICATION_REQUIRED" &&
                    broker.requestId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateStatus(broker.requestId!, "COMPLETED")
                        }
                        className="flex-1 text-xs border-amber-500/30 text-amber-400"
                      >
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Confirm Verified
                      </Button>
                    )}

                  {broker.requestStatus === "FAILED" && broker.requestId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateStatus(broker.requestId!, "PENDING")
                      }
                      className="flex-1 text-xs border-slate-600"
                    >
                      <RefreshCw className="w-3 h-3 mr-1" />
                      Retry
                    </Button>
                  )}

                  <a
                    href={broker.optOutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-9 w-9 rounded-md border border-slate-600 text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

