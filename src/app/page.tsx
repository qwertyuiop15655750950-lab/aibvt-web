import { publicContent } from "@/lib/content-guard";
import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { getHomeSections } from "@/lib/home";
import { getHotNotesRanked } from "@/lib/hot-notes";
import { formatDate } from "@/lib/utils";
import { influencerCardView } from "@/lib/influencer-view";
import TalentCard from "@/components/talent-card";
import HeroCarousel from "@/components/hero-carousel";
import AnnouncementTabs from "@/components/announcement-tabs";
import { recruitSummary } from "@/lib/recruit";

export const dynamic = "force-dynamic"; // 作废后首页的人气达人也不能命中旧缓存。

// 首页结构：Hero、公告 tabs（新闻公告/最新政策）、培训课程、
// 招聘公告、达人招募、人气达人、爆文笔记、成为达人三步走 + CTA。
const EMPTY = {
  announcements: [],
  categories: [],
  influencers: [],
  jobs: [],
  recruits: [],
  hotNotes: [],
  influencerTotal: 0,
  influencerDy: 0,
  influencerXhs: 0,
  carouselSlides: [],
  newsAnnouncements: [],
  policyAnnouncements: [],
};

const JOB_CAT = { yunying: "运营岗", neirong: "内容岗", xiaoyuan: "校园岗" } as Record<
  string,
  string
>;
const RECRUIT_STATUS = {
  open: ["招募中", "open"],
  closing_soon: ["即将截止", "soon"],
  full: ["已招满", "full"],
} as Record<string, [string, string]>;

export default async function HomePage() {
  const s = publicContent(
    await getHomeSections(
      db as never,
      async () => (await getHotNotesRanked({ pageSize: 5 })).items,
    ).catch((e) => {
      // 数据库故障不再静默装空：记日志便于运维发现（页面仍以降级空态展示）——2026-11-17 审查建议。
      console.error("[home] getHomeSections failed", e);
      return EMPTY;
    }),
  );
  const categories = s.categories as { id: string; name: string; _count: { courses: number } }[];
  const influencers = s.influencers as {
    id: string;
    name: string;
    platform: string;
    track: string;
    city: string | null;
    followerText: string | null;
    workTitle: string | null;
    workUrl: string | null;
    isDirectLink: boolean;
  }[];
  const jobs = s.jobs as {
    id: string;
    title: string;
    category: string;
    headcount: number;
    location?: string;
    jobType?: string;
    experience?: string;
    hourlyPay?: number | null;
    monthlyPay?: number | null;
    isSample?: boolean;
  }[];
  const recruits = s.recruits as {
    id: string;
    title: string;
    city: string;
    place: string;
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
    isSample?: boolean;
  }[];
  const hotNotes = s.hotNotes as {
    id: string;
    title: string;
    creatorName: string;
    rank: number;
    score: number;
  }[];

  return (
    <>
      {/* Hero：红底 + 两栏 + 白色 LOGO 卡（设计稿） */}
      <div className="hero">
        <div className="wrap hero-in">
          <div>
            <h1>
              小红书本地生活
              <br />
              从这里学起
            </h1>
            <p>
              官方公告第一时间整理、全网小红书运营课程分类汇集、学长学姐达人现身说法——给在校大学生的一站式小红书学习站。
            </p>
            <div className="hero-btns">
              <Link href="/courses" className="btn btn-white">
                开始学习
              </Link>
              <Link href="/influencers" className="btn btn-ghost">
                看看达人库
              </Link>
            </div>
          </div>
          <div className="hero-logo">
            {(s.carouselSlides as { imageUrl: string; alt: string }[]).length > 0 ? (
              <HeroCarousel slides={s.carouselSlides as { imageUrl: string; alt: string }[]} />
            ) : (
              <Image
                src="/logos/aiduocheng-xiaohongshu-horizontal.png"
                alt="爱多橙 × 小红书"
                width={7928}
                height={2514}
                priority
              />
            )}
          </div>
        </div>
      </div>

      {/* 公告 tabs：新闻公告 / 最新政策合成一个区块，默认新闻公告 */}
      <AnnouncementTabs
        news={
          s.newsAnnouncements as {
            id: string;
            title: string;
            source: string;
            publishedAt: Date;
            category?: { name: string } | null;
          }[]
        }
        policy={
          s.policyAnnouncements as {
            id: string;
            title: string;
            source: string;
            publishedAt: Date;
            category?: { name: string } | null;
          }[]
        }
      />

      {/* 培训课程 */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>培训课程</h2>
            <Link className="more" href="/courses">
              More
            </Link>
          </div>
          <div className="grid4">
            {categories.map((c) => (
              <Link key={c.id} className="cat-card" href="/courses">
                <div className="ic">
                  <span style={{ color: "var(--red)", fontWeight: 700, fontSize: 20 }}>
                    {c.name.charAt(0)}
                  </span>
                </div>
                <h3>{c.name}</h3>
                <p>{c._count.courses} 门课程</p>
              </Link>
            ))}
            {categories.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
          </div>
        </div>
      </section>

      {/* 招聘公告 */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>招聘公告</h2>
            <Link className="more" href="/jobs">
              More
            </Link>
          </div>
          <p className="sec-sub">正式岗位与投递方式以书院发布为准。</p>
          <div className="grid3">
            {jobs.map((j) => (
              <Link key={j.id} className="job-card" href="/jobs">
                <div className="job-top">
                  <h3>
                    {j.isSample ? "" : ""}
                    {j.title}
                  </h3>
                  {(j.hourlyPay != null || j.monthlyPay != null) && (
                    <div className="job-pay">
                      {j.hourlyPay != null && <span className="pay-h">{j.hourlyPay} 元/小时</span>}
                      {j.monthlyPay != null && (
                        <span className="pay-m">
                          月薪 <b>{j.monthlyPay}</b> 元
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <p>
                  {JOB_CAT[j.category] ?? j.category} · 招 {j.headcount} 人
                </p>
                {(j.location || j.jobType || j.experience) && (
                  <p>{[j.location, j.jobType, j.experience].filter(Boolean).join(" · ")}</p>
                )}
              </Link>
            ))}
            {jobs.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
          </div>
        </div>
      </section>

      {/* 达人招募 */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>达人招募</h2>
            <Link className="more" href="/recruits">
              More
            </Link>
          </div>
          <p className="sec-sub">
            正在招募的线下活动：城市、地点、时间写清，每类达人需要多少位、已招募多少、还差多少、单人费用多少，一眼看清。费用仅在本版块按活动明示。
          </p>
          <div className="grid3">
            {recruits.map((r) => {
              const sum = recruitSummary(r as never);
              const [label, cls] = RECRUIT_STATUS[r.status] ?? ["招募中", "open"];
              const place = r.place && r.place !== "待发布" ? r.place : "线下活动";
              return (
                <Link key={r.id} className="rc-home-card" href={`/recruits/${r.id}`}>
                  <div className="rc-top">
                    <span className="rc-city">{r.city}</span>
                    <span className={`rc-status ${cls}`}>{label}</span>
                    <span className="rc-date">{formatDate(r.eventAt)}</span>
                  </div>
                  <h3>
                    {r.isSample ? "" : ""}
                    {r.title}
                  </h3>
                  <p>
                    {r.city} · {place}
                    {r.feePerPerson != null ? ` · 费用参考约 ${r.feePerPerson} 元/人` : ""}
                  </p>
                  <p className="rc-home-nums">
                    共需 <b>{sum.totalNeed}</b> 位 · 已招募 {sum.totalGot} 位 · 还差{" "}
                    <b>{sum.totalNeed - sum.totalGot}</b> 位
                  </p>
                </Link>
              );
            })}
            {recruits.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
          </div>
        </div>
      </section>

      {/* 人气达人 */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>人气达人</h2>
            <Link className="more" href="/influencers">
              More
            </Link>
          </div>
          <p className="sec-sub">
            美业 · 美妆 · 旅游 · 生活四个赛道，共 {s.influencerTotal} 位年轻博主（抖音{" "}
            {s.influencerDy} · 小红书 {s.influencerXhs}
            ）。卡片左上角为达人头像位：小红书达人放小红书头像（红色角标），抖音达人放抖音头像（黑色角标）；暂以名字首字占位，正式头像随账号主页在
            App
            内同步后替换。卡片链接为账号主页或公开榜单来源页，粉丝数为榜单快照，会随账号成长上下浮动。
          </p>
          <div className="grid3">
            {influencers.map((f) => (
              <TalentCard key={f.id} t={influencerCardView(f)} />
            ))}
            {influencers.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
          </div>
        </div>
      </section>

      {/* 爆文笔记 */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>爆文笔记</h2>
            <Link className="more" href="/creators">
              More
            </Link>
          </div>
          <p className="sec-sub">达人库里最火的笔记，按点赞 + 评论 + 转发 + 收藏排名。</p>
          <div>
            {hotNotes.map((n) => (
              <Link key={n.id} className="hot-row" href="/creators">
                <span className="rank">{n.rank}</span>
                <span className={`hot-title${n.rank <= 3 ? ` hot-t${n.rank}` : ""}`}>
                  {n.title}
                </span>
                <span className="hot-meta">
                  {n.creatorName} · 热度 {n.score.toLocaleString()}
                </span>
              </Link>
            ))}
            {hotNotes.length === 0 && <p className="text-sm text-neutral-500">内容待发布</p>}
          </div>
        </div>
      </section>

      {/* 成为达人，三步走 + CTA */}
      <section className="block">
        <div className="wrap">
          <div className="sec-head">
            <h2>成为达人，三步走</h2>
          </div>
          <div className="steps">
            <div className="step">
              <div className="num">01</div>
              <h3>学完基础课</h3>
              <p>先把规则、基础培训和运营技巧学完，知道什么能发、什么不能碰。</p>
            </div>
            <div className="step">
              <div className="num">02</div>
              <h3>选一个赛道</h3>
              <p>美业、美妆、旅游、生活，选你最有兴趣、最能坚持更新的一个方向。</p>
            </div>
            <div className="step">
              <div className="num">03</div>
              <h3>提交申请</h3>
              <p>填好城市、赛道和联系方式，书院老师会联系你，带你发出第一篇笔记。</p>
            </div>
          </div>
          <div className="cta-band">
            <div>
              <h2>准备好成为达人了吗？</h2>
              <p>浏览不用注册，填写申请时留下联系方式即可。</p>
            </div>
            <Link href="/apply" className="btn">
              申请成为达人
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
