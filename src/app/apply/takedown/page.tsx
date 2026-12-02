import Link from "next/link";
import { submitTakedown } from "@/actions/takedown";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return pageMeta({
    title: "申请下架内容",
    description:
      "申请下架本站转载的你的内容：填写内容与原因，提交后进入后台待办，不会公开你的联系方式。",
    path: "/apply/takedown",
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

export default async function TakedownPage({
  searchParams,
}: {
  searchParams: Promise<{ takedown?: string }>;
}) {
  const sp = await searchParams;
  if (sp.takedown === "1") {
    return (
      <div className="wrap">
        <div
          className="form-card"
          style={{ maxWidth: 640, margin: "40px auto 0", textAlign: "center" }}
        >
          <h1>下架申请已提交</h1>
          <p className="fc-sub">我们会在核实后处理，不会公开你的联系方式。</p>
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
      <section className="form-card" style={{ maxWidth: 640, margin: "40px auto 0" }}>
        <h2>申请下架内容</h2>
        <p className="fc-sub">
          如需下架本站转载的你的内容，请填写以下信息。提交后进入后台待办，不会公开你的联系方式。
        </p>
        <form action={submitTakedown}>
          <div className="field">
            <label htmlFor="targetType">
              内容类型 <span className="req">*</span>
            </label>
            <select name="targetType" required id="targetType">
              <option value="creator">博主</option>
              <option value="announcement">公告</option>
              <option value="course">课程</option>
              <option value="influencer">达人库</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="targetId">
              内容标题或链接 <span className="req">*</span>
            </label>
            <input name="targetId" required placeholder="如：博主姓名或内容链接" id="targetId" />
          </div>
          <div className="field">
            <label htmlFor="reason">
              下架原因 <span className="req">*</span>
            </label>
            <textarea name="reason" required rows={3} style={TEXTAREA_STYLE} id="reason" />
          </div>
          <div className="field">
            <label htmlFor="contact">
              联系方式 <span className="opt">选填</span>
            </label>
            <input name="contact" id="contact" />
          </div>
          <button type="submit" className="chip">
            提交下架申请
          </button>
        </form>
      </section>
    </div>
  );
}
