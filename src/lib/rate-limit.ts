interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class MemoryTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxSize: number;
  private readonly ttlMs: number;

  constructor(maxSize = 300, ttlMs = 10 * 60 * 1000) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | null {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  set(key: string, value: T): void {
    if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

export class SlidingWindowLimiter {
  private readonly timestamps = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  allow(key: string): boolean {
    const now = Date.now();
    const list = (this.timestamps.get(key) ?? []).filter(
      (t) => now - t < this.windowMs
    );
    if (list.length >= this.limit) {
      this.timestamps.set(key, list);
      return false;
    }
    list.push(now);
    this.timestamps.set(key, list);
    return true;
  }
}

export class UpstreamMinIntervalGate {
  private lastRequestAt = 0;
  private readonly minIntervalMs: number;

  constructor(minIntervalMs = 1050) {
    this.minIntervalMs = minIntervalMs;
  }

  canCallNow(): boolean {
    const now = Date.now();
    if (now - this.lastRequestAt < this.minIntervalMs) {
      return false;
    }
    this.lastRequestAt = now;
    return true;
  }
}

