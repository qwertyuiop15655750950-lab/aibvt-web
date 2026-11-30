// 中文无分词：'simple' 配置把中文标题存为整词词素，plainto_tsquery 精确匹配不到。
// 改用前缀匹配 to_tsquery('simple', '词1:* & 词2:*')，仍走 searchVector 的 GIN 索引，不做 LIKE 全表扫。
function prefixTsQuery(q: string): string {
  const terms = q
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[^0-9A-Za-z\u4e00-\u9fff]+/g, ""))
    .filter(Boolean);
  return terms.map((t) => `${t}:*`).join(" & ") || "''";
}

export function buildSearchQuery(q: string): { sql: string; params: string[] } {
  const cleaned = q.trim().replace(/\s+/g, " ");
  const sql =
    `SELECT id, title, summary FROM "Announcement" ` +
    `WHERE status = 'published' AND "searchVector" @@ to_tsquery('simple', $1) ` +
    `ORDER BY ts_rank("searchVector", to_tsquery('simple', $1)) DESC LIMIT 20`;
  return { sql, params: [prefixTsQuery(cleaned)] };
}

export function buildCourseSearchQuery(q: string): { sql: string; params: string[] } {
  const cleaned = q.trim().replace(/\s+/g, " ");
  const sql =
    `SELECT id, title, summary FROM "Course" ` +
    `WHERE status = 'published' AND "searchVector" @@ to_tsquery('simple', $1) ` +
    `ORDER BY ts_rank("searchVector", to_tsquery('simple', $1)) DESC LIMIT 20`;
  return { sql, params: [prefixTsQuery(cleaned)] };
}
