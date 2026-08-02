// ============================================================
// 调度器：URL 去重 + 队列 + 并发控制 + 限速（每域）
// 对应 Scrapy-mcp 的 scheduler.py / request.py / engine.py 核心
// ============================================================

import { sleep } from './downloader.js';

/** 域级限速状态 */
interface DomainState {
  /** 上次请求完成时间戳 */
  lastRequestAt: number;
  /** 请求计数（用于探测） */
  count: number;
}

export interface SchedulerOptions {
  /** 并发数（默认 4） */
  concurrency?: number;
  /** 每域请求间隔毫秒（默认 0，不限速） */
  delayPerDomainMs?: number;
  /** 全局限速：两次请求最小间隔毫秒（默认 0） */
  minIntervalMs?: number;
  /** 域名白名单（空=不限） */
  allowedDomains?: string[];
  /** 域名黑名单 */
  blockedDomains?: string[];
}

export class Scheduler {
  private queue: string[] = [];
  private seen = new Set<string>();
  private active = 0;
  private readonly options: Required<SchedulerOptions>;
  private readonly domains = new Map<string, DomainState>();
  private lastGlobalAt = 0;

  constructor(options: SchedulerOptions = {}) {
    this.options = {
      concurrency: options.concurrency ?? 4,
      delayPerDomainMs: options.delayPerDomainMs ?? 0,
      minIntervalMs: options.minIntervalMs ?? 0,
      allowedDomains: options.allowedDomains ?? [],
      blockedDomains: options.blockedDomains ?? [],
    };
  }

  private hostOf(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  }

  isAllowed(url: string): boolean {
    const host = this.hostOf(url);
    if (!host) return false;
    const { allowedDomains, blockedDomains } = this.options;
    if (blockedDomains.some(d => host === d || host.endsWith(`.${d}`))) return false;
    if (allowedDomains.length > 0 && !allowedDomains.some(d => host === d || host.endsWith(`.${d}`))) {
      return false;
    }
    return true;
  }

  /** 入队（自动去重 + 域名过滤），返回是否新加入 */
  push(url: string): boolean {
    if (this.seen.has(url)) return false;
    if (!this.isAllowed(url)) return false;
    this.seen.add(url);
    this.queue.push(url);
    return true;
  }

  get size(): number {
    return this.queue.length;
  }

  /** 等待限速条件满足 */
  private async throttle(url: string): Promise<void> {
    const host = this.hostOf(url);
    const { delayPerDomainMs, minIntervalMs } = this.options;

    if (delayPerDomainMs > 0 && host) {
      const st = this.domains.get(host);
      if (st) {
        const wait = st.lastRequestAt + delayPerDomainMs - Date.now();
        if (wait > 0) await sleep(wait);
      }
    }
    if (minIntervalMs > 0) {
      const wait = this.lastGlobalAt + minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
    }
  }

  /** 运行任务直到队列耗尽；返回每个任务结果（含错误标记） */
  async run<T>(worker: (url: string) => Promise<T>): Promise<{ url: string; ok: boolean; data?: T; error?: string }[]> {
    const results: { url: string; ok: boolean; data?: T; error?: string }[] = [];
    const { concurrency } = this.options;

    const pump = async () => {
      for (;;) {
        const url = this.queue.shift();
        if (url === undefined) return;
        this.active++;
        try {
          await this.throttle(url);
          const host = this.hostOf(url);
          const data = await worker(url);
          if (host) this.domains.set(host, { lastRequestAt: Date.now(), count: (this.domains.get(host)?.count ?? 0) + 1 });
          this.lastGlobalAt = Date.now();
          results.push({ url, ok: true, data });
        } catch (err) {
          results.push({ url, ok: false, error: err instanceof Error ? err.message : String(err) });
        } finally {
          this.active--;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, this.queue.length)) }, () => pump()));
    return results;
  }
}
