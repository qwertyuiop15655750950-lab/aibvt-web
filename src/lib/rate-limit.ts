// 轻量进程内限流（单实例 systemd 部署适用，滑动窗口）。
// 用于免登录/写接口的基础防刷；与短信的 DB 级限流互补，不替代数据库唯一约束。
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const arr = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  // 防 Map 无限增长：条目过多时清理已过期桶。
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => t > cutoff)) buckets.delete(k);
    }
  }
  return true;
}
