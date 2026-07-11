// Re-export Prisma enums for convenience
export type { RequestStatus, TargetType, RiskLevel, BreachSeverity } from "@prisma/client";

export interface DashboardStats {
  totalBrokers: number;
  requestsPending: number;
  requestsSent: number;
  requestsCompleted: number;
  requestsFailed: number;
  requestsVerification: number;
  breachesFound: number;
  privacyScore: number; // 0-100
}

export interface BrokerWithStatus {
  id: string;
  name: string;
  website: string;
  optOutUrl: string;
  category: string;
  riskLevel: string;
  submissionType: string;
  estimatedTime: string;
  requestStatus: string | null;
  requestId: string | null;
}
