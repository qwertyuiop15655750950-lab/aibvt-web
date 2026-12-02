import { publicText } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { publicInfluencerWhere } from "@/lib/creator-eligibility";
import { PLATFORM_LABEL, TAG_LABEL, TRACK_LABEL } from "@/lib/utils";
import { isPlatform, isTrack } from "@/lib/hot-notes";
import { influencerCardView } from "@/lib/influencer-view";
import TalentCard from "@/components/talent-card";
import PageHero from "@/components/page-hero";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export async function generateMetadata() {
  return pageMeta({
    title: "达人库",
    description: "红薯商书院达人库：美业、美妆、旅游、生活四大赛道大学生达人。",
    path: "/influencers",
  });
}

type FilterParams = { track?: string; platform?: string; kind?: string; city?: string };

function pageHref(sp: FilterParams, p: number) {
  const params = new URLSearchParams();
  if (sp.track) params.set("track", sp.track);
  if (sp.platform) params.set("platform", sp.platform);
  if (sp.kind) params.set("kind", sp.kind);
  if (sp.city) params.set("city", sp.city);
  if (p > 1) params.set("page", String(p));
  const qs = params.toString();
  return qs ? `/influencers?${qs}` : "/influencers";
}

const TRACKS = ["meiye", "meizhuang", "lvyou", "shenghuo"] as const;
const KINDS = ["live", "camera", "note"] as const;

export default async function InfluencersPage({
  searchParams,
}: {
  searchParams: Promise<FilterParams & { page?: string }>;
}) {
  const params = await searchParams;
  const sp = {
    track: isTrack(params.track ?? "") ? params.track : undefined,
    platform: isPlatform(params.platform ?? "") ? params.platform : undefined,
    city: typeof params.city === "string" ? publicText(params.city.trim().slice(0, 50)) : "",
    kind: params.kind,
  };
  const page = Math.min(Math.max(1, parseInt(params.page ?? "1", 10) || 1), 1_000_000);
  const kind = sp.kind && (KINDS as readonly string[]).includes(sp.kind) ? sp.kind : undefined;
  const fp = { ...sp, kind };
  // 素人（amateur）不在人气达人页显示；类型按多选标签命中（有该标签即算）。
  const where = {
    ...publicInfluencerWhere,
    ...(sp.track ? { track: sp.track as never } : {}),
    ...(sp.platform ? { platform: sp.platform as never } : {}),
    ...(kind ? { tags: { has: kind as never } } : {}),
    ...(sp.city ? { city: { contains: sp.city } } : {}),
  };
  let items: {
    id: string;
    name: string;
    platform: string;
    track: string;
    city: string | null;
    followerText: string | null;
    fansCount: number | null;
    workTitle: string | null;
    workUrl: string | null;
    isDirectLink: boolean;
    tags: string[];
  }[] = [];
  let filteredTotal = 0;
  let error = false;
  try {
    items = await db.influencer.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    });
    filteredTotal = await db.influencer.count({ where });
  } catch {
    error = true;
  }
  const totalPages = Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE));
  const chipHref = (patch: FilterParams) => pageHref({ ...fp, ...patch }, 1);

  return (
    <div className="wrap">
      <PageHero
        title="达人库"
        subLines={[
          "四个赛道大学生达人：美业 · 美妆 · 旅游 · 生活。",
          "看看他们怎么做账号，学完课程就可以提交申请。",
          "成为他们中的一员，从这里开始。",
        ]}
        sticker={{ src: "/stickers/influencers.png" }}
      />

      <div className="chips" style={{ marginTop: 14 }}>
        <Link href={chipHref({ platform: "" })} className={`chip${!sp.platform ? " active" : ""}`}>
          全部平台
        </Link>
        <Link
          href={chipHref({ platform: "douyin" })}
          className={`chip${sp.platform === "douyin" ? " active" : ""}`}
        >
          抖音
        </Link>
        <Link
          href={chipHref({ platform: "xiaohongshu" })}
          className={`chip${sp.platform === "xiaohongshu" ? " active" : ""}`}
        >
          小红书
        </Link>
        <Link
          href={chipHref({ platform: "shipinhao" })}
          className={`chip${sp.platform === "shipinhao" ? " active" : ""}`}
        >
          视频号
        </Link>
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        <Link href={chipHref({ kind: "" })} className={`chip${!kind ? " active" : ""}`}>
          全部达人
        </Link>
        {KINDS.map((k) => (
          <Link
            key={k}
            href={chipHref({ kind: k })}
            className={`chip${kind === k ? " active" : ""}`}
          >
            {TAG_LABEL[k]}
          </Link>
        ))}
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        <Link href={chipHref({ track: "" })} className={`chip${!sp.track ? " active" : ""}`}>
          全部赛道
        </Link>
        {TRACKS.map((t) => (
          <Link
            key={t}
            href={chipHref({ track: t })}
            className={`chip${sp.track === t ? " active" : ""}`}
          >
            {TRACK_LABEL[t]}
          </Link>
        ))}
      </div>

      <form
        action="/influencers"
        method="get"
        className="chips"
        style={{ marginTop: 10 }}
        key={sp.city}
      >
        {sp.track && <input type="hidden" name="track" value={sp.track} />}
        {sp.platform && <input type="hidden" name="platform" value={sp.platform} />}
        {kind && <input type="hidden" name="kind" value={kind} />}
        <input
          className="chip"
          name="city"
          aria-label="城市"
          placeholder="按城市筛选"
          maxLength={50}
          defaultValue={sp.city}
        />
        <button type="submit" className="chip">
          筛选
        </button>
        {sp.city && (
          <Link href={chipHref({ city: "" })} className="chip">
            清空城市
          </Link>
        )}
      </form>
      {!error && (
        <p className="count-line">
          共 <strong>{filteredTotal}</strong> 位
          {sp.track || sp.platform || kind || sp.city
            ? `（${sp.platform ? PLATFORM_LABEL[sp.platform] : "全部平台"} · ${kind ? TAG_LABEL[kind] : "全部达人"} · ${sp.track ? TRACK_LABEL[sp.track] : "全部赛道"}${sp.city ? " · " + sp.city : ""}）`
            : ""}
        </p>
      )}

      {error ? (
        <p role="alert">
          达人资料加载失败。<a href={pageHref(fp, page)}>重新加载</a>
        </p>
      ) : (
        <div className="grid3" style={{ marginTop: 16 }}>
          {items.map((f) => (
            <TalentCard key={f.id} t={influencerCardView(f)} headingLevel={2} />
          ))}
          {items.length === 0 && <p className="text-sm text-neutral-500">当前筛选暂无达人资料</p>}
        </div>
      )}

      <p style={{ fontSize: 13, color: "var(--gray-2)", marginTop: 16 }}>
        粉丝数为公开榜单快照，会随账号成长上下浮动，不按某个固定数字卡线；卡片链接中，部分为账号主页直链，其余为公开榜单、报道或视频来源页，没有链接的账号主页待
        App
        内补齐。卡片左上角为头像位：小红书达人放小红书头像、抖音达人放抖音头像，角标颜色区分平台；暂以名字首字占位，正式头像随账号主页在
        App 内同步后替换。
      </p>

      {!error && totalPages > 1 && (
        <div className="chips" style={{ marginTop: 20 }}>
          {page > 1 && (
            <Link href={pageHref(fp, page - 1)} className="chip">
              ← 上一页
            </Link>
          )}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={pageHref(fp, p)} className={`chip${p === page ? " active" : ""}`}>
              {p}
            </Link>
          ))}
          {page < totalPages && (
            <Link href={pageHref(fp, page + 1)} className="chip">
              下一页 →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
