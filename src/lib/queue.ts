/**
 * In-memory job queue that mimics BullMQ interface.
 * Replace with real BullMQ + Redis for production.
 */

type JobHandler<T = unknown> = (data: T) => Promise<void>;

interface Job<T = unknown> {
  id: string;
  name: string;
  data: T;
  status: "waiting" | "active" | "completed" | "failed";
  createdAt: Date;
  processedAt?: Date;
  failedReason?: string;
  attempts: number;
}

class InMemoryQueue<T = unknown> {
  private jobs: Map<string, Job<T>> = new Map();
  private handlers: Map<string, JobHandler<T>> = new Map();
  private processing = false;

  constructor(public name: string) {}

  async add(jobName: string, data: T): Promise<Job<T>> {
    const job: Job<T> = {
      id: `${this.name}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: jobName,
      data,
      status: "waiting",
      createdAt: new Date(),
      attempts: 0,
    };

    this.jobs.set(job.id, job);
    console.log(`[Queue:${this.name}] Added job ${job.id} (${jobName})`);

    // Process async
    this.processNext();
    return job;
  }

  process(jobName: string, handler: JobHandler<T>): void {
    this.handlers.set(jobName, handler);
  }

  private async processNext(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    for (const [, job] of this.jobs) {
      if (job.status !== "waiting") continue;

      const handler = this.handlers.get(job.name);
      if (!handler) {
        console.warn(`[Queue:${this.name}] No handler for job type: ${job.name}`);
        continue;
      }

      job.status = "active";
      job.attempts++;
      job.processedAt = new Date();

      try {
        await handler(job.data);
        job.status = "completed";
        console.log(`[Queue:${this.name}] Completed job ${job.id}`);
      } catch (err) {
        job.status = "failed";
        job.failedReason = err instanceof Error ? err.message : "Unknown error";
        console.error(`[Queue:${this.name}] Failed job ${job.id}:`, job.failedReason);
      }
    }

    this.processing = false;
  }

  getJob(id: string): Job<T> | undefined {
    return this.jobs.get(id);
  }

  getJobs(status?: Job<T>["status"]): Job<T>[] {
    const all = Array.from(this.jobs.values());
    return status ? all.filter((j) => j.status === status) : all;
  }
}

// Singleton queues
export interface EmailJobData {
  userId: string;
  brokerId: string;
  requestId: string;
}

export interface FormJobData {
  userId: string;
  brokerId: string;
  requestId: string;
  optOutUrl: string;
  formData: Record<string, string>;
}

export const emailQueue = new InMemoryQueue<EmailJobData>("email-deletion");
export const formQueue = new InMemoryQueue<FormJobData>("form-optout");
