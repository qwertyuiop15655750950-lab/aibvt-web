import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { canApply, recruitSummary } from "@/lib/recruit";
import { formatDate } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";
import PageHero from "@/components/page-hero";

export const revalidate = 3600;

export async function generateMetadata() {
  return pageMeta({
    title: "达人招募",
    description: "红薯商书院达人招募：出镜、直播、笔记达人与笔记素人招募活动。",
    path: "/recruits",
  });
}

const RECRUIT_STATUS = {
  open: ["招募中", "open"],
  closing_soon: ["即将截止", "soon"],
  full: ["已招满", "full"],
} as Record<string, [string, string]>;

const TYPE_ROWS = [
  { key: "camera", label: "出镜达人", cls: "shoot" },
  { key: "live", label: "直播达人", cls: "live" },
  { key: "note", label: "笔记达人", cls: "note" },
  { key: "amateur", label: "笔记素人", cls: "plain" },
] as const;

export default async function RecruitsPage() {
  let items: {
    id: string;
    title: string;
    city: string;
    place: string;
    content: string;
    eventAt: Date;
    status: string;
    needCamera: number;
    gotCamera: number;
    needLive: number;
    gotLive: number;
    needNote: number;
    gotNote: number;
    needAmateur: number;
    gotAmateur: number;
    feePerPerson: number | null;
    isSample: boolean;
  }[] = [];
  try {
    items = await db.recruit.findMany({
      where: { status: { in: ["open", "closing_soon", "full"] } },
      orderBy: { eventAt: "asc" },
      take: 20,
    });
  } catch {
    items = [];
  }
  items = publicContent(items);
  return (
    <div className="wrap">
      <PageHero
        title="达人招募"
        subLines={[
          "线下活动达人招募统一在这里发布：哪座城市、哪个地点、什么时间、什么活动，需要多少位达人。",
          "出镜达人、直播达人、笔记达人、笔记素人分开招募。",
          "每条都写清已招募多少位、还需要多少位，以及每类达人的费用。",
        ]}
        sticker={{ src: "/stickers/recruits.png" }}
      />
      <div className="rc-grid">
        {items.map((r) => {
          const s = recruitSummary(r as never);
          const open = canApply(r as never);
          const [label, cls] = RECRUIT_STATUS[r.status] ?? ["招募中", "open"];
          const pct = s.totalNeed ? Math.round((s.totalGot / s.totalNeed) * 100) : 0;
          const needs: Record<string, number> = {
            camera: r.needCamera,
            live: r.needLive,
            note: r.needNote,
            amateur: r.needAmateur,
          };
          const gots: Record<string, number> = {
            camera: r.gotCamera,
            live: r.gotLive,
            note: r.gotNote,
            amateur: r.gotAmateur,
          };
          const rows = TYPE_ROWS.map((t) => ({
            ...t,
            need: needs[t.key],
            got: gots[t.key],
          })).filter((row) => row.need > 0);
          return (
            <article key={r.id} className="recruit-card">
              <div className="rc-top">
                <span className="rc-city">{r.city}</span>
                <span className={`rc-status ${cls}`}>{label}</span>
                {r.isSample && <span className="demo-tag">示例</span>}
                <span className="rc-date">{formatDate(r.eventAt)}</span>
              </div>
              <h2>
                <Link href={`/recruits/${r.id}`}>{r.title}</Link>
              </h2>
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
                    我要报名
                  </Link>
                ) : (
                  <button type="button" className="rc-apply" disabled>
                    已招满
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
      </div>
      <p style={{ fontSize: 13, color: "var(--gray-2)", marginTop: 16 }}>
        想报名：点活动卡上的「我要报名」会跳到达人库的申请表单，并自动选好这场活动，再填城市、赛道和联系方式即可。
      </p>
    </div>
  );
}
