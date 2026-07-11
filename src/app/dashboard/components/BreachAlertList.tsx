"use client";

import {
  Shield,
  AlertTriangle,
  Loader2,
  RefreshCw,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { BreachLogRow } from "./types";

const SEVERITY_STYLES: Record<string, string> = {
  CRITICAL: "text-red-400 bg-red-500/10 border-red-500/20",
  HIGH: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  MEDIUM: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  LOW: "text-slate-400 bg-slate-500/10 border-slate-500/20",
};

interface BreachAlertListProps {
  breaches: BreachLogRow[];
  isScanning: boolean;
  onScanBreaches: () => void;
}

export function BreachAlertList({
  breaches,
  isScanning,
  onScanBreaches,
}: BreachAlertListProps) {
  if (breaches.length === 0) {
    return (
      <Card className="border-slate-700/50 bg-slate-800/40">
        <CardContent className="py-12 text-center">
          <Shield className="w-8 h-8 text-emerald-400 mx-auto mb-3" />
          <p className="text-sm text-slate-400 mb-3">No breaches found yet.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onScanBreaches}
            disabled={isScanning}
          >
            {isScanning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            )}
            Scan Now
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* Alert banner */}
      <div className="mb-4 p-4 rounded-lg bg-red-500/5 border border-red-500/20 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium text-red-400">
            {breaches.length} breach{breaches.length !== 1 ? "es" : ""} detected
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Your email was found in the following data breaches. We recommend
            sending deletion requests to all tracked brokers.
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        {breaches.map((breach) => {
          const exposed: string[] = JSON.parse(breach.exposedData);
          const severityStyle =
            SEVERITY_STYLES[breach.severity] ?? SEVERITY_STYLES.MEDIUM;

          return (
            <Dialog key={breach.id}>
              <DialogTrigger asChild>
                <Card className="border-slate-700/50 bg-slate-800/40 cursor-pointer hover:border-slate-600/60 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                          <h3 className="text-sm font-semibold text-white truncate">
                            {breach.breachName}
                          </h3>
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium border ${severityStyle}`}
                          >
                            {breach.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mb-2">
                          {breach.breachDomain} &middot;{" "}
                          {new Date(breach.breachDate).toLocaleDateString(
                            "en-US",
                            {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {exposed.slice(0, 5).map((item) => (
                            <span
                              key={item}
                              className="text-xs bg-slate-700/50 text-slate-400 px-1.5 py-0.5 rounded"
                            >
                              {item}
                            </span>
                          ))}
                          {exposed.length > 5 && (
                            <span className="text-xs text-slate-500">
                              +{exposed.length - 5} more
                            </span>
                          )}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-600 shrink-0 mt-1" />
                    </div>
                  </CardContent>
                </Card>
              </DialogTrigger>

              <DialogContent>
                <DialogHeader>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-400" />
                    <DialogTitle>{breach.breachName}</DialogTitle>
                  </div>
                  <DialogDescription>
                    {breach.breachDomain} &middot; Breach date:{" "}
                    {new Date(breach.breachDate).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-slate-400 mb-1">
                      Severity
                    </p>
                    <span
                      className={`text-xs px-2 py-1 rounded-full font-medium border ${severityStyle}`}
                    >
                      {breach.severity}
                    </span>
                  </div>

                  {breach.description && (
                    <div>
                      <p className="text-xs font-medium text-slate-400 mb-1">
                        Description
                      </p>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {breach.description}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-medium text-slate-400 mb-2">
                      Exposed Data Types
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {exposed.map((item) => (
                        <span
                          key={item}
                          className="text-xs bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded-md"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          );
        })}
      </div>
    </>
  );
}
