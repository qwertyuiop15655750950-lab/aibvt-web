"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import sidebar from "@/design/stitch-admin/sidebar.json";

const titles: Record<string, string> = {
  "/admin": "后台首页",
  "/admin/orders": "订单结算",
  "/admin/training": "培训报名",
  "/admin/videos": "上传视频",
  "/admin/video-library": "视频管理",
  "/admin/courses": "课程管理",
  "/admin/announcements": "公告管理",
  "/admin/carousel": "首页轮播",
  "/admin/influencers": "达人资料",
  "/admin/jobs": "招聘管理",
  "/admin/recruits": "招募管理",
  "/admin/users": "用户与角色",
  "/admin/verifications": "身份审核",
  "/admin/applications": "报名审核",
  "/admin/creator-contracts": "电子协议管理",
  "/admin/system": "系统管理",
};

export default function StitchShell({
  children,
  logout,
}: {
  children: React.ReactNode;
  logout: React.ReactNode;
}) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    nav.current?.querySelectorAll("a").forEach((a) => {
      const selected = a.getAttribute("href") === pathname;
      if (selected) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }, [pathname]);
  return (
    <div className="admin-shell stitch-admin bg-surface text-on-surface antialiased">
      <div className="min-h-screen flex bg-surface">
        {open && (
          <button
            aria-label="关闭导航"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-on-surface/40 z-30 lg:hidden"
          />
        )}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-[232px] shrink-0 bg-surface-container border-r border-outline-variant min-h-screen flex flex-col lg:translate-x-0 transition-transform ${open ? "translate-x-0" : "-translate-x-full"}`}
        >
          <div className="h-16 px-gutter-md border-b border-outline-variant flex items-center justify-between shrink-0">
            <div
              aria-label="红薯商书院与第一校长"
              style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/hongshu-business-school.png"
                alt="红薯商书院"
                style={{ width: 108, height: 40, objectFit: "contain" }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/first-headmaster-black.jpg"
                alt="第一校长"
                style={{ width: 80, height: 36, objectFit: "contain" }}
              />
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="关闭导航"
              className="lg:hidden w-8 h-8"
            >
              ×
            </button>
          </div>
          <nav
            ref={nav}
            aria-label="后台主导航"
            className="flex-1 overflow-y-auto px-gutter-sm py-gutter-md flex flex-col gap-gutter-lg"
            dangerouslySetInnerHTML={{ __html: sidebar }}
          />
        </aside>
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="h-16 bg-surface-container border-b border-outline-variant px-gutter-lg flex items-center justify-between shrink-0">
            <div className="flex items-center gap-gutter-sm">
              <button
                onClick={() => setOpen(true)}
                aria-label="打开导航菜单"
                className="lg:hidden w-9 h-9"
              >
                <span className="material-symbols-outlined">menu</span>
              </button>
              <h1 className="font-headline text-headline-md text-on-surface">
                {titles[pathname] || "后台管理"}
              </h1>
            </div>
            <div className="flex items-center gap-gutter-md">
              <span className="font-body text-body-md text-on-surface hidden sm:inline">
                管理员
              </span>
              {logout}
            </div>
          </header>
          <main
            className={`flex-1 p-gutter-lg ${pathname === "/admin/videos" ? "max-w-4xl" : "max-w-6xl"} w-full mx-auto flex flex-col gap-gutter-lg`}
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
