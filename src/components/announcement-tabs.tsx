"use client";
import Link from "next/link";
import { useState } from "react";
import { formatDate } from "@/lib/utils";

export type AnnouncementItem = {
  id: string;
  title: string;
  source: string;
  publishedAt: Date;
  category?: { name: string } | null;
};

// 公告 tabs（2026-11-10）：新闻公告 / 最新政策合成一个区块，标题行两个词都可点击切换。
// 默认显示新闻公告；激活态墨色加粗 + 红色下划线，未激活态灰色。
export default function AnnouncementTabs({ news, policy }: { news: AnnouncementItem[]; policy: AnnouncementItem[] }) {
  const [tab, setTab] = useState<"news" | "policy">("news");
  // WAI-ARIA Tabs 模式：左右方向键在两个 tab 间切换并移焦点（2026-11-17 审查建议）。
  const onTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tab === "news" ? "policy" : "news";
    setTab(next);
    document.getElementById(next === "news" ? "ann-tab-news" : "ann-tab-policy")?.focus();
  };
  const items = tab === "news" ? news : policy;
  return (
    <section className="block">
      <div className="wrap">
        <div className="sec-head">
          <div className="ann-tabs" role="tablist" aria-label="公告分类">
            <button
              type="button"
              role="tab"
              id="ann-tab-news"
              aria-selected={tab === "news"}
              aria-controls="ann-panel"
              className={`ann-tab${tab === "news" ? " active" : ""}`}
              onClick={() => setTab("news")}
              onKeyDown={onTabKeyDown}
            >
              新闻公告
            </button>
            <button
              type="button"
              role="tab"
              id="ann-tab-policy"
              aria-selected={tab === "policy"}
              aria-controls="ann-panel"
              className={`ann-tab${tab === "policy" ? " active" : ""}`}
              onClick={() => setTab("policy")}
              onKeyDown={onTabKeyDown}
            >
              最新政策
            </button>
          </div>
          <Link className="more" href="/announcements">
            More
          </Link>
        </div>
        <p className="sec-sub">官方公告第一时间整理，正式公告的标题与来源以官方原文为准。</p>
        <div
          className="notice-list"
          role="tabpanel"
          id="ann-panel"
          aria-labelledby={tab === "news" ? "ann-tab-news" : "ann-tab-policy"}
        >
          {items.map((a) => {
            const catName = a.category?.name ?? "公告";
            // 标签字色（2026-11-10 用户定）：新闻公告黑色，最新政策红色（含书院灰色不变）。
            const tagCls = catName === "新闻公告" ? " black" : catName.includes("书院") ? " gray" : "";
            const src = a.source && a.source !== "待发布" ? `来源：${a.source}` : formatDate(a.publishedAt);
            return (
              <Link key={a.id} className="notice" href={`/announcements/${a.id}`}>
                <span className={`tag${tagCls}`}>{catName}</span>
                <span className="n-title">{a.title}</span>
                <span className="n-src">{src}</span>
              </Link>
            );
          })}
          {items.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
        </div>
      </div>
    </section>
  );
}
