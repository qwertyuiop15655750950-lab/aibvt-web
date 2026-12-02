import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { canApply, recruitSummary } from "@/lib/recruit";
import { formatDate } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const revalidate = 3600;

export async function generateStaticParams() {
  const rows = await db.recruit
    .findMany({
      where: { status: { in: ["open", "closing_soon", "full"] } },
      select: { id: true },
      take: 100,
    })
    .catch(() => []);
  return rows.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = publicContent(
    await db.recruit
      .findUnique({ where: { id, status: { in: ["open", "closing_soon", "full"] } } })
      .catch((e) => {
        console.error("[recruit detail] query failed", e);
        throw e;
      }),
  );
  return pageMeta({
    title: r?.title ?? "招募详情",
    description: r?.content?.slice(0, 100) ?? "招募详情",
    path: `/recruits/${id}`,
  });
}

const RECRUIT_STATUS = {
  open: ["招募中", "open"],
  closing_soon: ["即将截止", "soon"],
  full: ["已招满", "full"],
} as Record<string, [string, string]>;

export default async function RecruitDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // P0-5：招募只有 open/closing_soon/full 三态，均可公开；无草稿态可泄露。
  const r = publicContent(
    await db.recruit
      .findUnique({ where: { id, status: { in: ["open", "closing_soon", "full"] } } })
      .catch((e) => {
        console.error("[recruit detail] query failed", e);
        throw e;
      }),
  );
  if (!r) notFound();
  const s = recruitSummary(r as never);
  const open = canApply(r as never);
  const [label, cls] = RECRUIT_STATUS[r.status] ?? ["招募中", "open"];
  const pct = s.totalNeed ? Math.round((s.totalGot / s.totalNeed) * 100) : 0;
  const rows = [
    { key: "camera", label: "出镜达人", cls: "shoot", need: r.needCamera, got: r.gotCamera },
    { key: "live", label: "直播达人", cls: "live", need: r.needLive, got: r.gotLive },
    { key: "note", label: "笔记达人", cls: "note", need: r.needNote, got: r.gotNote },
    { key: "amateur", label: "笔记素人", cls: "plain", need: r.needAmateur, got: r.gotAmateur },
  ].filter((row) => row.need > 0);
  return (
    <article className="wrap">
      <div className="recruit-card" style={{ marginTop: 24 }}>
        <div className="rc-top">
          <span className="rc-city">{r.city}</span>
          <span className={`rc-status ${cls}`}>{label}</span>
          {r.isSample && <span className="demo-tag">示例</span>}
          <span className="rc-date">{formatDate(r.eventAt)}</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 18, lineHeight: 1.4 }}>
          {r.isSample ? "" : ""}
          {r.title}
        </h1>
        <div className="rc-meta">
          <span>
            <b>地点</b>
            <span>{r.place}</span>
          </span>
          <span>
            <b>时间</b>
            <span>{formatDate(r.eventAt)}</span>
          </span>
        </div>
        <p className="rc-desc">{r.content}</p>
        <div className="rc-total">
          共需 <strong>{s.totalNeed} 位</strong> · 已招募 <strong>{s.totalGot} 位</strong> ·{" "}
          <span className={`rc-need${s.isFull ? " done" : ""}`}>
            {s.isFull ? "已招满" : `还需要 ${s.totalNeed - s.totalGot} 位`}
          </span>
        </div>
        <div className="bar">
          <i className={s.isFull ? "full" : ""} style={{ width: `${pct}%` }} />
        </div>
        {rows.length > 0 && (
          <div className="rc-rows">
            {rows.map((row) => {
              const left = Math.max(0, row.need - row.got);
              const rowPct = row.need ? Math.round((row.got / row.need) * 100) : 0;
              return (
                <div key={row.key} className="rc-row">
                  <span className={`rc-type ${row.cls}`}>
                    <i />
                    {row.label}
                  </span>
                  <span className="rc-mid">
                    <span className="rc-nums">
                      需要 {row.need} 位 · 已招募 {row.got} 位 ·{" "}
                      {left > 0 ? (
                        <>
                          还差 <b>{left} 位</b>
                        </>
                      ) : (
                        <b className="done">已招满</b>
                      )}
                    </span>
                    <span className="rc-bar">
                      <i style={{ width: `${rowPct}%` }} />
                    </span>
                  </span>
                  {r.feePerPerson != null && (
                    <span className="rc-fee">
                      <strong>¥{r.feePerPerson}</strong>
                      <span>元 / 人</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="rc-foot">
          {r.feePerPerson != null && (
            <span className="rc-budget">
              本场费用合计 <strong>¥{(s.totalNeed * r.feePerPerson).toLocaleString()}</strong>
              （按需招满计）
            </span>
          )}
          {open ? (
            <Link
              href={`/apply?recruitId=${r.id}`}
              className="rc-apply"
              style={{ display: "inline-block", textDecoration: "none" }}
            >
              报名参加
            </Link>
          ) : (
            <button type="button" className="rc-apply" disabled>
              已招满
            </button>
          )}
        </div>
      </div>
      {r.feePerPerson != null && (
        <p style={{ marginTop: 16, fontSize: 13.5, color: "var(--gray)" }}>
          费用参考：约 {r.feePerPerson} 元/人（仅供参考，本站不做交易）
        </p>
      )}
      {!open && (
        <p style={{ marginTop: 8, fontSize: 14, color: "var(--gray)" }}>
          该场招募已招满，不可报名。
        </p>
      )}
      <p style={{ marginTop: 22 }}>
        <Link href="/recruits" style={{ fontSize: 14, color: "var(--red)" }}>
          ← 返回招募列表
        </Link>
      </p>
    </article>
  );
}
