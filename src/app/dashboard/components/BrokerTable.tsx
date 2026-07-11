"use client";

import { useState } from "react";
import {
  CheckCircle,
  Clock,
  Send,
  XCircle,
  Eye,
  Globe,
  Loader2,
  Zap,
  Mail,
  FileText,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import type { DeletionRequestRow } from "./types";

// ── Status config ───────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  string,
  {
    icon: typeof CheckCircle;
    color: string;
    bg: string;
    label: string;
    badgeVariant: "success" | "warning" | "danger" | "secondary" | "default";
  }
> = {
  PENDING: {
    icon: Clock,
    color: "text-slate-400",
    bg: "bg-slate-500/10",
    label: "Pending",
    badgeVariant: "secondary",
  },
  QUEUED_FOR_AUTOMATION: {
    icon: Clock,
    color: "text-violet-400",
    bg: "bg-violet-500/10",
    label: "Queued",
    badgeVariant: "secondary",
  },
  PROCESSING: {
    icon: Loader2,
    color: "text-sky-400",
    bg: "bg-sky-500/10",
    label: "Processing",
    badgeVariant: "default",
  },
  SENT: {
    icon: Send,
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    label: "Sent",
    badgeVariant: "default",
  },
  VERIFICATION_REQUIRED: {
    icon: Eye,
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    label: "Needs Verification",
    badgeVariant: "warning",
  },
  COMPLETED: {
    icon: CheckCircle,
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    label: "Deleted",
    badgeVariant: "success",
  },
  FAILED: {
    icon: XCircle,
    color: "text-red-400",
    bg: "bg-red-500/10",
    label: "Failed",
    badgeVariant: "danger",
  },
};

// ── Props ───────────────────────────────────────────────────────────

interface BrokerTableProps {
  requests: DeletionRequestRow[];
  isScanning: boolean;
  onScanBreaches: () => void;
  onRefresh: () => Promise<void>;
}

export function BrokerTable({
  requests,
  isScanning,
  onScanBreaches,
  onRefresh,
}: BrokerTableProps) {
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [verifyingRequest, setVerifyingRequest] =
    useState<DeletionRequestRow | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  async function handleTriggerSingle(requestId: string, method: string) {
    setTriggeringId(requestId);
    try {
      const endpoint =
        method === "FORM" ? "/api/automation" : "/api/deletion-requests";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      if (!res.ok) {
        console.error("Trigger request failed:", res.status);
      }
      await onRefresh();
    } catch (err) {
      console.error("Trigger request error:", err);
    } finally {
      setTriggeringId(null);
    }
  }

  async function handleUpdateStatus(requestId: string, newStatus: string) {
    try {
      const res = await fetch(`/api/deletion-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        console.error("Status update failed:", res.status);
      }
      await onRefresh();
    } catch (err) {
      console.error("Status update error:", err);
    }
  }

  async function handleVerificationConfirm() {
    if (!verifyingRequest) return;
    setIsConfirming(true);
    try {
      await handleUpdateStatus(verifyingRequest.id, "COMPLETED");
      setVerifyingRequest(null);
    } finally {
      setIsConfirming(false);
    }
  }

  if (requests.length === 0) {
    return (
      <Card className="border-slate-700/50 bg-slate-800/40">
        <CardContent className="py-12 text-center">
          <Globe className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-sm text-slate-500 mb-3">
            No deletion requests yet.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onScanBreaches}
            disabled={isScanning}
          >
            {isScanning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            )}
            Run Discovery
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="border-slate-700/50 bg-slate-800/40">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base text-white">
              Broker Management
            </CardTitle>
            <p className="text-xs text-slate-500">
              {requests.length} total requests
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Broker</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((req) => {
                const config =
                  STATUS_CONFIG[req.status] ?? STATUS_CONFIG.PENDING;
                const StatusIcon = config.icon;
                const isTriggering = triggeringId === req.id;

                return (
                  <TableRow key={req.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="font-medium text-white text-sm">
                          {req.broker.name}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        {req.method === "EMAIL" ? (
                          <Mail className="w-3 h-3" />
                        ) : (
                          <FileText className="w-3 h-3" />
                        )}
                        {req.method === "EMAIL" ? "Email" : "Form"}
                      </div>
                    </TableCell>

                    <TableCell>
                      <Badge variant={config.badgeVariant}>
                        <StatusIcon className="w-3 h-3 mr-1" />
                        {config.label}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-xs text-slate-500">
                      {req.sentAt
                        ? new Date(req.sentAt).toLocaleDateString()
                        : new Date(req.createdAt).toLocaleDateString()}
                    </TableCell>

                    <TableCell className="text-right">
                      {req.status === "PENDING" && (
                        <Button
                          size="sm"
                          onClick={() =>
                            handleTriggerSingle(req.id, req.method)
                          }
                          disabled={isTriggering}
                          className="bg-emerald-600 hover:bg-emerald-500 text-xs h-8"
                        >
                          {isTriggering ? (
                            <Loader2 className="w-3 h-3 animate-spin mr-1" />
                          ) : (
                            <Zap className="w-3 h-3 mr-1" />
                          )}
                          Trigger Removal
                        </Button>
                      )}
                      {req.status === "SENT" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleUpdateStatus(req.id, "COMPLETED")
                          }
                          className="text-xs h-8 border-slate-600"
                        >
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Mark Deleted
                        </Button>
                      )}
                      {req.status === "VERIFICATION_REQUIRED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setVerifyingRequest(req)}
                          className="text-xs h-8 border-amber-500/30 text-amber-400 hover:text-amber-300"
                        >
                          <Eye className="w-3 h-3 mr-1" />
                          Verify
                        </Button>
                      )}
                      {req.status === "FAILED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleUpdateStatus(req.id, "PENDING")
                          }
                          className="text-xs h-8 border-slate-600"
                        >
                          <RefreshCw className="w-3 h-3 mr-1" />
                          Retry
                        </Button>
                      )}
                      {req.status === "COMPLETED" && (
                        <span className="text-xs text-emerald-400/70 flex items-center justify-end gap-1">
                          <CheckCircle className="w-3 h-3" />
                          Done
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ── Verification Dialog ──────────────────────────────────── */}
      <Dialog
        open={!!verifyingRequest}
        onOpenChange={(open) => {
          if (!open) setVerifyingRequest(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <DialogTitle>Action Required</DialogTitle>
            </div>
            <DialogDescription>
              Human verification is needed to complete this removal.
            </DialogDescription>
          </DialogHeader>

          {verifyingRequest && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-amber-500/5 border border-amber-500/20">
                <p className="text-sm text-slate-300 leading-relaxed">
                  <strong className="text-white">
                    {verifyingRequest.broker.name}
                  </strong>{" "}
                  requires human verification. Please check your personal email
                  inbox (and spam folder) for an email from{" "}
                  <strong className="text-amber-400">
                    {verifyingRequest.broker.privacyEmail ||
                      verifyingRequest.broker.name}
                  </strong>
                  . Click the verification link they provided.
                </p>
              </div>

              <div className="text-xs text-slate-500 space-y-1">
                <p>Common actions they may require:</p>
                <ul className="list-disc list-inside ml-1 space-y-0.5">
                  <li>Click a confirmation link in the email</li>
                  <li>Reply to verify your identity</li>
                  <li>Upload a form of ID on their website</li>
                </ul>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setVerifyingRequest(null)}
                  className="text-xs border-slate-600"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleVerificationConfirm}
                  disabled={isConfirming}
                  className="bg-emerald-600 hover:bg-emerald-500 text-xs"
                >
                  {isConfirming ? (
                    <Loader2 className="w-3 h-3 animate-spin mr-1" />
                  ) : (
                    <CheckCircle className="w-3 h-3 mr-1" />
                  )}
                  I have clicked the link — Mark as Completed
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
