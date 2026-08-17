export type JobHandler<T> = (payload: T) => Promise<void>;

export class InMemoryQueue<T> {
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

export const gmailSyncQueue = new InMemoryQueue<{
  mailboxId: string;
  providerEventId: string;
  historyId?: string;
}>();

export const aiInsightQueue = new InMemoryQueue<{ ticketId: string }>();
