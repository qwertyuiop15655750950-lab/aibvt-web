import { publicContent } from "@/lib/content-guard";
import Link from "next/link";
import { db } from "@/lib/db";
import { submitApplication } from "@/actions/applications";
import { TAG_LABEL, TRACK_LABEL } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return pageMeta({
    title: "申请成为达人",
    description:
      "申请成为红薯商书院达人：联系方式必填，可选参加招募活动；登录后可在“我的申请”查看进度。",
    path: "/apply",
  });
}

// .field 只给 input/select 写了样式，textarea 用同一套内联样式补齐。
const TEXTAREA_STYLE: React.CSSProperties = {
  width: "100%",
  border: "1px solid var(--line)",
  borderRadius: 10,
  padding: "11px 13px",
  fontSize: 15,
  background: "var(--bg)",
  color: "var(--ink)",
  fontFamily: "inherit",
};

export default async function ApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ recruitId?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  let recruits: { id: string; title: string }[] = [];
  try {
    recruits = await db.recruit.findMany({
      where: { status: { in: ["open", "closing_soon"] } },
      orderBy: { eventAt: "asc" },
      take: 20,
    });
  } catch {
    recruits = [];
  }
  recruits = publicContent(recruits);
  if (sp.ok === "1") {
    return (
      <div className="wrap">
        <div
          className="form-card"
          style={{ maxWidth: 640, margin: "40px auto 0", textAlign: "center" }}
        >
          <h1>已提交，待审核</h1>
          <p className="fc-sub">
            我们会在审核后与你联系。提交时如未登录，注册后可用同一邮箱查询申请进度。
          </p>
          <p style={{ fontSize: 14 }}>
            <Link href="/my-applications" style={{ color: "var(--red)", fontWeight: 600 }}>
              查看我的申请 →
            </Link>{" "}
            ·{" "}
            <Link href="/my-contracts" style={{ color: "var(--red)" }}>
              我的协议
            </Link>
          </p>
          <p style={{ marginTop: 12 }}>
            <Link href="/" style={{ color: "var(--red)" }}>
              返回首页
            </Link>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="wrap">
      <form
        action={submitApplication}
        className="form-card"
        style={{ maxWidth: 640, margin: "40px auto 0" }}
      >
        <h2>申请成为达人</h2>
        <p className="fc-sub">
          联系资料仅用于站内审核；邮箱选填；账号链接与账号名称可不填。入驻申请审核前须完成达人实名认证；招募报名须先签署入驻协议。
          <Link href="/my-contracts" style={{ color: "var(--red)" }}>
            我的协议 →
          </Link>
        </p>
        <div className="field">
          <label htmlFor="contact">
            联系方式 <span className="req">*</span>
          </label>
          <input
            name="contact"
            required
            placeholder="仅用于站内审核，不在达人库公开"
            id="contact"
          />
        </div>
        <div className="field">
          <label htmlFor="email">
            邮箱 <span className="opt">选填</span>
          </label>
          <input name="email" type="email" id="email" />
        </div>
        <div className="field">
          <label htmlFor="city">
            所在城市 <span className="req">*</span>
          </label>
          <input name="city" required placeholder="如：无锡" id="city" />
        </div>
        <div className="field">
          <label htmlFor="track">
            赛道 <span className="req">*</span>
          </label>
          <select name="track" required id="track">
            {(["meiye", "meizhuang", "lvyou", "shenghuo"] as const).map((t) => (
              <option key={t} value={t}>
                {TRACK_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>
            达人标签 <span className="req">*</span> <span className="opt">可多选，至少选一个</span>
          </label>
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
            {(["note", "camera", "live"] as const).map((t) => (
              <label
                key={t}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 14.5,
                  fontWeight: 400,
                }}
              >
                <input type="checkbox" name="tags" value={t} /> {TAG_LABEL[t]}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="accountUrl">
            账号链接 <span className="opt">选填</span>
          </label>
          <input name="accountUrl" id="accountUrl" />
        </div>
        <div className="field">
          <label htmlFor="accountName">
            账号名称 <span className="opt">选填</span>
          </label>
          <input name="accountName" id="accountName" />
        </div>
        <div className="field">
          <label htmlFor="bio">
            个人简介 <span className="opt">选填</span>
          </label>
          <textarea name="bio" rows={3} style={TEXTAREA_STYLE} id="bio" />
        </div>
        <div className="field">
          <label htmlFor="recruitId">
            想参加的招募活动 <span className="opt">选填</span>
          </label>
          <select name="recruitId" defaultValue={sp.recruitId ?? ""} id="recruitId">
            <option value="">暂不参加具体活动</option>
            {recruits.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="submit">
          提交申请
        </button>
      </form>
    </div>
  );
}
