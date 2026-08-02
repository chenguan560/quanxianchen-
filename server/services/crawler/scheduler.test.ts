import { describe, it, expect, vi } from 'vitest';
import { Scheduler } from './scheduler.js';

describe('Scheduler.push 去重与域名过滤', () => {
  it('重复 URL 只入队一次', () => {
    const s = new Scheduler();
    expect(s.push('https://a.com/1')).toBe(true);
    expect(s.push('https://a.com/1')).toBe(false);
    expect(s.size).toBe(1);
    // URL 带不同查询参数视为不同 URL
    expect(s.push('https://a.com/1?a=1')).toBe(true);
    expect(s.size).toBe(2);
  });

  it('黑名单域名被拒绝', () => {
    const s = new Scheduler({ blockedDomains: ['ads.com'] });
    expect(s.push('https://ads.com/banner')).toBe(false);
    expect(s.push('https://tracker.ads.com/x')).toBe(false);
    expect(s.push('https://example.com/ok')).toBe(true);
  });

  it('白名单外的域名被拒绝', () => {
    const s = new Scheduler({ allowedDomains: ['example.com'] });
    expect(s.push('https://example.com/a')).toBe(true);
    expect(s.push('https://sub.example.com/a')).toBe(true); // 子域放行
    expect(s.push('https://other.com/a')).toBe(false);
    expect(s.push('https://notexample.com/a')).toBe(false); // 后缀相似但不匹配
    expect(s.size).toBe(2);
  });

  it('无域名 URL（非法 URL）被拒绝', () => {
    const s = new Scheduler();
    expect(s.push('not-a-url')).toBe(false);
    expect(s.push('')).toBe(false);
  });
});

describe('Scheduler.run', () => {
  it('空队列返回空数组', async () => {
    const s = new Scheduler();
    expect(await s.run(async url => url)).toEqual([]);
  });

  it('顺序收集每个任务的 {url, ok, data}', async () => {
    const s = new Scheduler({ concurrency: 2 });
    s.push('https://a.com/1');
    s.push('https://a.com/2');
    const results = await s.run(async url => `data:${url}`);
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({ url: 'https://a.com/1', ok: true, data: 'data:https://a.com/1' });
    expect(results[1]).toEqual({ url: 'https://a.com/2', ok: true, data: 'data:https://a.com/2' });
  });

  it('worker 抛错 → 对应任务 ok:false 且携带 error 信息', async () => {
    const s = new Scheduler();
    s.push('https://a.com/good');
    s.push('https://a.com/bad');
    const results = await s.run(async url => {
      if (url.includes('bad')) throw new Error('boom');
      return 42;
    });
    const good = results.find(r => r.url.includes('good'));
    const bad = results.find(r => r.url.includes('bad'));
    expect(good?.ok).toBe(true);
    expect(good?.data).toBe(42);
    expect(bad?.ok).toBe(false);
    expect(bad?.error).toBe('boom');
    expect(bad?.data).toBeUndefined();
  });

  it('并发数受 concurrency 限制，所有 URL 最终都被处理', async () => {
    const active = { n: 0, max: 0 };
    let gateResolve!: () => void;
    const gate = new Promise<void>(r => { gateResolve = r; });

    const s = new Scheduler({ concurrency: 2 });
    for (let i = 0; i < 5; i++) s.push(`https://a.com/${i}`);

    const runPromise = s.run(async () => {
      active.n++;
      active.max = Math.max(active.max, active.n);
      await gate; // 全部 worker 阻塞在同一门闩，便于观察并发上限
      active.n--;
      return 'ok';
    });

    // 只有 2 个 worker 会同时进入
    await vi.waitFor(() => expect(active.n).toBe(2));
    expect(active.max).toBe(2);

    gateResolve();
    const results = await runPromise;
    expect(results).toHaveLength(5);
    expect(results.every(r => r.ok)).toBe(true);
    expect(active.max).toBeLessThanOrEqual(2);
  });
});

describe('Scheduler 限速', () => {
  it('delayPerDomainMs：同域请求间隔受限，跨域不受该域限速影响', async () => {
    const times: number[] = [];
    const s = new Scheduler({ concurrency: 1, delayPerDomainMs: 80 });
    s.push('https://a.com/1');
    s.push('https://a.com/2');
    s.push('https://b.com/1');
    await s.run(async url => { times.push(Date.now()); return url; });

    // a.com 两个请求之间至少间隔约 80ms
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(70);
    // b.com 不受 a.com 的限速影响（紧随其后）
    expect(times[2] - times[1]).toBeLessThan(50);
  });

  it('minIntervalMs：所有请求全局最小间隔', async () => {
    const times: number[] = [];
    const s = new Scheduler({ concurrency: 1, minIntervalMs: 50 });
    s.push('https://a.com/1');
    s.push('https://b.com/1');
    s.push('https://c.com/1');
    await s.run(async url => { times.push(Date.now()); return url; });
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(45);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(45);
  });

  it('delayPerDomainMs 与 minIntervalMs 同时生效时取较严者', async () => {
    const times: number[] = [];
    const s = new Scheduler({ concurrency: 1, delayPerDomainMs: 120, minIntervalMs: 40 });
    s.push('https://a.com/1');
    s.push('https://a.com/2');
    await s.run(async url => { times.push(Date.now()); return url; });
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(110); // 120ms 域限速更严
  });
});
