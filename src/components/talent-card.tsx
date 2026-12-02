import type { InfluencerView } from "@/lib/influencer-view";
import { PLATFORM_LABEL, TAG_LABEL, TRACK_LABEL } from "@/lib/utils";

// 与设计稿 talentCard 一致：58px 首字头像（小红书红底、抖音黑底）+ 平台角标，
// 名字 + 平台 pill，赛道 · 粉丝 · 城市，代表作（两行截断），来源行。
// 有来源链接时整卡可点（新窗口），无链接时为普通卡片。
function srcLabel(url: string): string {
  if (/douyin\.com\/(video|shipin)/.test(url)) return "原视频来源 ↗";
  if (/douyin\.com\/user/.test(url)) return "账号主页 ↗";
  return "来源页 ↗";
}

export default function TalentCard({
  t,
  headingLevel = 3,
}: {
  t: InfluencerView;
  headingLevel?: 2 | 3;
}) {
  // 标题层级随页面结构定：首页在 h2 板块下用 h3，达人库页 h1 之下用 h2（2026-11-17 审查建议）。
  const Heading = headingLevel === 2 ? "h2" : "h3";
  // 平台与赛道在库里是英文枚举（xiaohongshu/douyin、meiye/meizhuang/lvyou/shenghuo），
  // 前台只显示中文标签；小红书=红底头像+红角标，抖音=黑底头像+黑音符角标。
  const isXhs = t.platform === "xiaohongshu" || t.platform === "小红书";
  const platLabel = PLATFORM_LABEL[t.platform] ?? t.platform;
  const trackLabel = TRACK_LABEL[t.track] ?? t.track;
  const meta = `${trackLabel} · 粉丝 ${t.fansDisplay || "未公开"}${t.city ? ` · ${t.city}` : ""}`;
  const hasTag = (tag: string) => t.tags.includes(tag);
  const inner = (
    <>
      <span className="talent-left">
        <span className="avatar-wrap">
          <span className={`avatar${isXhs ? " red" : ""}`}>{t.name.charAt(0)}</span>
          {isXhs ? (
            <span className="avatar-badge xhs" title="小红书头像">
              红
            </span>
          ) : (
            <span className="avatar-badge dy" title="抖音头像">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16.5 3c.4 2.3 1.9 3.9 4.2 4.2v3c-1.6 0-3-.5-4.2-1.3v6.3c0 3.4-2.5 5.8-5.7 5.8A5.5 5.5 0 015.5 15c0-3.1 2.6-5.5 5.9-5.4v3.1c-1.5-.3-2.9.8-2.9 2.3 0 1.3 1 2.3 2.3 2.3 1.5 0 2.6-1.1 2.6-2.8V3h3.1z" />
              </svg>
            </span>
          )}
        </span>
        <span className="tag-dots">
          <span className={`tag-dot live ${hasTag("live") ? "on" : "off"}`} title="直播达人">
            直
          </span>
          <span className={`tag-dot camera ${hasTag("camera") ? "on" : "off"}`} title="出镜达人">
            镜
          </span>
          <span className={`tag-dot note ${hasTag("note") ? "on" : "off"}`} title="笔记达人">
            笔
          </span>
          <span className="sr-only">
            达人标签：
            {(["live", "camera", "note"] as const)
              .filter((t) => hasTag(t))
              .map((t) => TAG_LABEL[t])
              .join("、") || "无"}
          </span>
        </span>
      </span>
      <span>
        <Heading>
          {t.name}
          <span className={`plat${isXhs ? " xhs" : ""}`}>{platLabel}</span>
          {t.tier && <span className="plat">{t.tier.name}</span>}
        </Heading>
        <p className="meta">{meta}</p>
        {t.workTitle ? <p className="work">{t.workTitle}</p> : null}
        {t.hasSource && t.sourceUrl ? (
          <p className="src-line">{srcLabel(t.sourceUrl)}</p>
        ) : (
          <p className="src-line none">主页链接待 App 内补</p>
        )}
      </span>
    </>
  );

  if (t.hasSource && t.sourceUrl) {
    return (
      <a className="talent-card" href={t.sourceUrl} target="_blank" rel="noopener">
        {inner}
      </a>
    );
  }
  return <div className="talent-card">{inner}</div>;
}
