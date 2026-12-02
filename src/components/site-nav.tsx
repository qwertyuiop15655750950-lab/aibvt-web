"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// 导航与设计稿一致：品牌 LOGO + 站名、胶囊导航（当前页黑底）、红色 CTA。
const NAV = [
  { href: "/", label: "书院首页" },
  { href: "/announcements", label: "公告中心" },
  { href: "/courses", label: "培训课程" },
  { href: "/creators", label: "爆文笔记" },
  { href: "/influencers", label: "人气达人" },
  { href: "/jobs", label: "企业招聘" },
  { href: "/recruits", label: "达人招募" },
];

export default function SiteNav() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
  const merchantActive = isActive("/merchant/recruits");
  // 已核实商家才显示“我的招募”：客户端拉取 /api/me/merchant-nav，
  // 根布局不读会话（公开页是 ISR，布局一旦读会话全站变动态）。
  const [showMerchantRecruits, setShowMerchantRecruits] = useState(false);
  const [showAgentReview, setShowAgentReview] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/me/merchant-nav", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setShowMerchantRecruits(!!d.showMerchantRecruits);
          setShowAgentReview(!!d.showAgentReview);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <header>
      <div className="wrap nav">
        <Link href="/" className="brand">
          <Image
            src="/logos/aiduocheng-xiaohongshu-wide.png"
            alt="小红书 · 爱多橙"
            width={1200}
            height={220}
            priority
          />
          <span className="brand-text">第一校长</span>
        </Link>
        <nav className="main" aria-label="主导航">
          {NAV.map((n) => {
            const active = isActive(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
              >
                {n.label}
              </Link>
            );
          })}
          {showMerchantRecruits && (
            <Link
              href="/merchant/recruits"
              className={merchantActive ? "active" : undefined}
              aria-current={merchantActive ? "page" : undefined}
            >
              我的招募
            </Link>
          )}
          {showAgentReview && (
            <Link
              href="/agent-review"
              aria-current={isActive("/agent-review") ? "page" : undefined}
            >
              代理商审核
            </Link>
          )}
          {/* 手机端 CTA：只在手机导航第二行第四格显示“成为达人”，顶栏六字按钮只给电脑端 */}
          <Link href="/apply" className="nav-cta-m">
            成为达人
          </Link>
        </nav>
        <Link href="/apply" className="nav-cta">
          申请成为达人
        </Link>
        <Link
          href="/my-contracts"
          className="whitespace-nowrap text-sm text-neutral-500 hover:text-[#ff2442]"
        >
          我的协议
        </Link>
        <Link
          href="/auth/signin"
          className="nav-login whitespace-nowrap text-sm text-neutral-500 hover:text-[#ff2442]"
        >
          登录
        </Link>
      </div>
    </header>
  );
}
