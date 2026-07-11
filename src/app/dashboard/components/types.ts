/** Serialisable row types passed from the server component to clients. */

export interface BreachLogRow {
  id: string;
  breachName: string;
  breachDomain: string;
  breachDate: string;
  exposedData: string;
  severity: string;
  description: string | null;
}

export interface DeletionRequestRow {
  id: string;
  status: string;
  method: string;
  sentAt: string | null;
  completedAt: string | null;
  createdAt: string;
  broker: {
    name: string;
    website: string;
    submissionType: string;
    riskLevel: string;
    privacyEmail: string | null;
  };
}
