"use client";
import Link from "next/link";
import { useState } from "react";
import { signup } from "@/actions/auth";

type MemberType = "merchant" | "creator";

const TYPE_COPY: Record<MemberType, { title: string; desc: string }> = {
  merchant: {
    title: "商家会员",
    desc: "门店 / 企业用户。发布达人招募、管理招募名额。需提交营业执照与身份证，人工核实后开通。",
  },
  creator: {
    title: "达人会员",
    desc: "在校学生。填姓名、手机号、身份证号、学校，传一张学生证照片，人工核实后开通。",
  },
};

export default function SignUpPage() {
  const [type, setType] = useState<MemberType | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // 报错就近显示：按关键词把服务端报错挂到对应字段下，匹配不上仍显示在表单底部。
  const errField = msg.includes("邮箱") ? "email" : msg.includes("密码") ? "password" : null;
  const errFor = (f: string) =>
    msg && errField === f ? (
      <p className="form-err" role="alert" style={{ display: "block" }}>
        {msg}
      </p>
    ) : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!type) {
      setMsg("请先选择会员类型");
      return;
    }
    setBusy(true);
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const str = (name: string) => String(fd.get(name) ?? "").trim();
    const file = (name: string) => {
      const f = fd.get(name);
      return f instanceof File && f.size > 0 ? f : null;
    };
    const fields =
      type === "merchant"
        ? {
            realName: str("realName"),
            phone: str("phone"),
            idCardNo: str("idCardNo"),
            businessName: str("businessName"),
            businessLicenseNo: str("businessLicenseNo"),
          }
        : {
            realName: str("realName"),
            phone: str("phone"),
            idCardNo: str("idCardNo"),
            school: str("school"),
            studentId: str("studentId"),
          };
    const files =
      type === "merchant"
        ? { license: file("license"), idFront: file("idFront"), idBack: file("idBack") }
        : { studentCard: file("studentCard"), idFront: file("idFront") };
    const res = await signup({
      email: str("email"),
      password: String(fd.get("password") ?? ""),
      nickname: str("nickname") || undefined,
      memberType: type,
      fields,
      files,
    });
    setBusy(false);
    if (res.ok) window.location.href = "/auth/verify-pending";
    else setMsg(res.error ?? "注册失败");
  }

  return (
    <div className="wrap">
      <div className="form-card" style={{ maxWidth: 460, margin: "40px auto 0" }}>
        <h1>注册</h1>
        <p className="fc-sub">
          浏览不用注册；互动（申请、报名）才需要账号。注册须实名，资料仅用于人工核实，不会公开。
        </p>
        {!type && (
          <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
            {(Object.keys(TYPE_COPY) as MemberType[]).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} className="type-card">
                <span className="tc-text">
                  <span className="tc-title">{TYPE_COPY[t].title}</span>
                  <span className="tc-desc">{TYPE_COPY[t].desc}</span>
                </span>
                <span className="tc-radio" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {type && (
          <form onSubmit={onSubmit} style={{ marginTop: 8 }}>
            <p style={{ fontSize: 14 }}>
              <button
                type="button"
                onClick={() => setType(null)}
                style={{
                  color: "var(--red)",
                  fontWeight: 600,
                  background: "none",
                  border: 0,
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                ← 换个类型
              </button>
              <span style={{ marginLeft: 8 }}>当前：{TYPE_COPY[type].title}</span>
            </p>
            <p className="form-sec">账号信息</p>
            <div className="field">
              <label htmlFor="email">
                邮箱 <span className="req">*</span>
              </label>
              <input name="email" type="email" required id="email" />
            </div>
            {errFor("email")}
            <div className="field">
              <label htmlFor="password">
                密码（至少 8 位） <span className="req">*</span>
              </label>
              <input name="password" type="password" required minLength={8} id="password" />
            </div>
            {errFor("password")}
            <div className="field">
              <label htmlFor="nickname">
                昵称 <span className="opt">选填</span>
              </label>
              <input name="nickname" id="nickname" />
            </div>
            <p className="form-sec">实名信息</p>
            <div className="field">
              <label htmlFor="realName">
                真实姓名 <span className="req">*</span>
              </label>
              <input name="realName" required id="realName" />
            </div>
            <div className="field">
              <label htmlFor="phone">
                手机号 <span className="req">*</span>
              </label>
              <input name="phone" type="tel" required id="phone" />
            </div>
            <div className="field">
              <label htmlFor="idCardNo">
                身份证号 <span className="req">*</span>
              </label>
              <input name="idCardNo" required inputMode="numeric" id="idCardNo" />
            </div>
            {type === "merchant" && (
              <>
                <div className="field">
                  <label htmlFor="businessName">
                    门店 / 企业名称 <span className="req">*</span>
                  </label>
                  <input name="businessName" required id="businessName" />
                </div>
                <div className="field">
                  <label htmlFor="businessLicenseNo">
                    营业执照号 <span className="req">*</span>
                  </label>
                  <input name="businessLicenseNo" required id="businessLicenseNo" />
                </div>
                <p className="form-sec">证件上传</p>
                <div className="field">
                  <label htmlFor="license">
                    营业执照图片 <span className="req">*</span>
                  </label>
                  <input name="license" type="file" accept="image/*" required id="license" />
                  <span className="fc-sub" style={{ fontSize: 12 }}>
                    仅图片（jpg/png/webp），单张 ≤5MB
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="idFront">
                    身份证正面图 <span className="req">*</span>
                  </label>
                  <input name="idFront" type="file" accept="image/*" required id="idFront" />
                </div>
                <div className="field">
                  <label htmlFor="idBack">
                    身份证反面图 <span className="req">*</span>
                  </label>
                  <input name="idBack" type="file" accept="image/*" required id="idBack" />
                </div>
              </>
            )}
            {type === "creator" && (
              <>
                <div className="field">
                  <label htmlFor="school">
                    学校 <span className="req">*</span>
                  </label>
                  <input name="school" required id="school" />
                </div>
                <div className="field">
                  <label htmlFor="studentId">
                    学号 <span className="opt">选填</span>
                  </label>
                  <input name="studentId" id="studentId" />
                </div>
                <p className="form-sec">证件上传</p>
                <div className="field">
                  <label htmlFor="studentCard">
                    学生证图片 <span className="req">*</span>
                  </label>
                  <input
                    name="studentCard"
                    type="file"
                    accept="image/*"
                    required
                    id="studentCard"
                  />
                  <span className="fc-sub" style={{ fontSize: 12 }}>
                    仅图片（jpg/png/webp），单张 ≤5MB
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="idFront">
                    身份证正面图 <span className="opt">选填</span>
                  </label>
                  <input name="idFront" type="file" accept="image/*" id="idFront" />
                  <span className="fc-sub" style={{ fontSize: 12 }}>
                    审核如需补充会单独通知
                  </span>
                </div>
              </>
            )}
            {msg && !errField && (
              <p className="form-err" role="alert" style={{ display: "block" }}>
                {msg}
              </p>
            )}
            <button type="submit" className="submit" disabled={busy}>
              {busy ? "提交中…" : "提交注册并等待核实"}
            </button>
          </form>
        )}
        <p style={{ marginTop: 16, fontSize: 14, color: "var(--gray)" }}>
          已有账号？
          <Link href="/auth/signin" style={{ color: "var(--red)", fontWeight: 600 }}>
            去登录
          </Link>
        </p>
      </div>
    </div>
  );
}
