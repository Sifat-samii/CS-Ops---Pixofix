import { BullMQJobQueue } from "./bullmq-queue";

export type JobHandler<T> = (payload: T) => Promise<void>;

export interface JobQueue<T> {
  enqueue(payload: T): Promise<void>;
  enqueueInBackground(payload: T): void;
  subscribe?(handler: JobHandler<T>): void;
  registerWorker?(handler: JobHandler<T>): void;
}

export class InMemoryQueue<T> implements JobQueue<T> {
  private readonly handlers: JobHandler<T>[] = [];
  readonly deadLetters: Array<{ payload: T; error: string }> = [];
  readonly processed: T[] = [];

  subscribe(handler: JobHandler<T>) {
    this.handlers.push(handler);
  }

  async enqueue(payload: T) {
    this.processed.push(payload);
    try {
      for (const handler of this.handlers) {
        await handler(payload);
      }
    } catch (error) {
      this.deadLetters.push({
        payload,
        error: error instanceof Error ? error.message : "unknown",
      });
      throw error;
    }
  }

  enqueueInBackground(payload: T) {
    void this.enqueue(payload).catch(() => undefined);
  }
}

const GMAIL_SYNC_QUEUE_NAME = "gmail-sync";
const AI_INSIGHT_QUEUE_NAME = "ai-insight";

export type GmailSyncJobPayload = {
  mailboxId: string;
  providerEventId: string;
  historyId?: string;
};

export type AiInsightJobPayload = {
  ticketId: string;
  force?: boolean;
};

export function isBullMQEnabled() {
  return Boolean(process.env.REDIS_URL?.trim());
}

function createJobQueue<T extends Record<string, unknown>>(
  name: string,
): JobQueue<T> {
  if (isBullMQEnabled()) {
    return new BullMQJobQueue<T>(name);
  }
  return new InMemoryQueue<T>();
}

let gmailSyncQueueInstance: JobQueue<GmailSyncJobPayload> | undefined;
let aiInsightQueueInstance: JobQueue<AiInsightJobPayload> | undefined;

export function getGmailSyncQueue() {
  gmailSyncQueueInstance ??= createJobQueue<GmailSyncJobPayload>(
    GMAIL_SYNC_QUEUE_NAME,
  );
  return gmailSyncQueueInstance;
}

export function getAiInsightQueue() {
  aiInsightQueueInstance ??= createJobQueue<AiInsightJobPayload>(
    AI_INSIGHT_QUEUE_NAME,
  );
  return aiInsightQueueInstance;
}

/** @deprecated Use getGmailSyncQueue() */
export const gmailSyncQueue = {
  enqueue(payload: GmailSyncJobPayload) {
    return getGmailSyncQueue().enqueue(payload);
  },
  enqueueInBackground(payload: GmailSyncJobPayload) {
    getGmailSyncQueue().enqueueInBackground(payload);
  },
  subscribe(handler: JobHandler<GmailSyncJobPayload>) {
    const queue = getGmailSyncQueue();
    if (queue instanceof InMemoryQueue) {
      queue.subscribe(handler);
    }
  },
};

/** @deprecated Use getAiInsightQueue() */
export const aiInsightQueue = {
  enqueue(payload: AiInsightJobPayload) {
    return getAiInsightQueue().enqueue(payload);
  },
  enqueueInBackground(payload: AiInsightJobPayload) {
    getAiInsightQueue().enqueueInBackground(payload);
  },
  subscribe(handler: JobHandler<AiInsightJobPayload>) {
    const queue = getAiInsightQueue();
    if (queue instanceof InMemoryQueue) {
      queue.subscribe(handler);
    }
  },
};

export function registerQueueWorkers(handlers: {
  gmailSync: JobHandler<GmailSyncJobPayload>;
  aiInsight: JobHandler<AiInsightJobPayload>;
}) {
  if (isBullMQEnabled()) {
    (getGmailSyncQueue() as BullMQJobQueue<GmailSyncJobPayload>).registerWorker(
      handlers.gmailSync,
    );
    (getAiInsightQueue() as BullMQJobQueue<AiInsightJobPayload>).registerWorker(
      handlers.aiInsight,
    );
    return;
  }
  (getGmailSyncQueue() as InMemoryQueue<GmailSyncJobPayload>).subscribe(
    handlers.gmailSync,
  );
  (getAiInsightQueue() as InMemoryQueue<AiInsightJobPayload>).subscribe(
    handlers.aiInsight,
  );
}
