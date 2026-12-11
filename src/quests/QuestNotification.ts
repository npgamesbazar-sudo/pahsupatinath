import type { QuestNotificationItem, QuestNotificationKind } from '../types/explorer';

export interface EmitNotificationInput {
  kind: QuestNotificationKind;
  title: string;
  subtitle: string;
  detail?: string;
  pointsDelta?: number;
  durationMs?: number;
  dedupeKey?: string;
}

export class QuestNotificationManager {
  private readonly queue: QuestNotificationItem[] = [];
  private active: QuestNotificationItem | null = null;
  private readonly seenDedupeKeys = new Set<string>();
  private seq = 0;

  public push(input: EmitNotificationInput, nowMs = Date.now()): QuestNotificationItem | null {
    if (input.dedupeKey && this.seenDedupeKeys.has(input.dedupeKey)) {
      return null;
    }
    if (input.dedupeKey) {
      this.seenDedupeKeys.add(input.dedupeKey);
    }

    const duration = input.durationMs ?? 4200;
    const item: QuestNotificationItem = {
      uid: `qn-${++this.seq}`,
      kind: input.kind,
      title: input.title,
      subtitle: input.subtitle,
      detail: input.detail,
      pointsDelta: input.pointsDelta,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + duration,
    };

    // High-priority quest/landmark notices replace stale low-priority notices cleanly or queue
    if (!this.active) {
      this.active = item;
    } else {
      this.queue.push(item);
      if (this.queue.length > 5) {
        this.queue.shift();
      }
    }

    return item;
  }

  public update(nowMs = Date.now()): QuestNotificationItem | null {
    if (this.active && nowMs >= this.active.expiresAtMs) {
      this.active = this.queue.shift() ?? null;
      if (this.active) {
        const span = Math.max(2600, this.active.expiresAtMs - this.active.createdAtMs);
        this.active = {
          ...this.active,
          createdAtMs: nowMs,
          expiresAtMs: nowMs + span,
        };
      }
    }
    return this.active;
  }

  public getActive(nowMs = Date.now()): QuestNotificationItem | null {
    return this.update(nowMs);
  }

  public dismissActive(nowMs = Date.now()): QuestNotificationItem | null {
    this.active = this.queue.shift() ?? null;
    if (this.active) {
      const span = Math.max(2600, this.active.expiresAtMs - this.active.createdAtMs);
      this.active = {
        ...this.active,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + span,
      };
    }
    return this.active;
  }

  public reset(): void {
    this.active = null;
    this.queue.length = 0;
    this.seenDedupeKeys.clear();
  }
}
