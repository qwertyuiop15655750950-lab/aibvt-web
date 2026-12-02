import type { Metadata } from "next";
import Image from "next/image";
import "./globals.css";
import { jsonLdString, pageMeta } from "@/lib/seo";
import SiteNav from "@/components/site-nav";

export const metadata: Metadata = pageMeta({
  title: "红薯商书院",
  description: "红薯商书院：面向大学生的小红书本地生活学习平台，公告、培训课程、爆文笔记与达人库。",
  path: "/",
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString("Organization", {}) }}
        />
      </head>
      <body className="min-h-screen bg-white text-neutral-900 antialiased">
        <SiteNav />
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <div className="foot-logos">
              <Image
                className="hs"
                src="/logos/hongshu-business-school.png"
                alt="红薯商书院"
                width={2889}
                height={1013}
              />
              <Image
                className="hm"
                src="/logos/first-headmaster-black.jpg"
                alt="第一校长 THE HEADMASTER"
                width={711}
                height={265}
              />
            </div>
            <div className="foot-note">
              <span>红薯商书院 · 小红书本地生活</span>
              <span>www.aibvt.com</span>
              <span>达人数据为公开榜单快照，卡片链接为来源页</span>
            </div>
            <p className="sr-only">
              关于本站：红薯商书院，小红书，本地生活，达人，大学生，培训课程，公告，爆文笔记，招聘，招募
            </p>
            <p className="mt-4 text-[13px] text-neutral-500">
              本站非小红书官方网站，与小红书官方无关。
            </p>
            <p className="text-[13px] text-neutral-500">© 2026 红薯商书院 · 内容转载请注明来源</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
