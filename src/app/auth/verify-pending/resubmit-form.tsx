"use client";
import { useState } from "react";
import { resubmitVerification } from "@/actions/resubmit";

type MemberType = "merchant" | "creator";

/** 重新提交核实资料的表单（/auth/verify-pending 用）。字段与注册页同一套：按会员类型必填对应资料与证件图。已通过核实的用户重新提交前，页面上明示“重新提交将使当前核实失效，需重新审核”，提交时再弹一次确认。 */
export default function ResubmitForm({
  memberType,
  approved,
}: {
  memberType: MemberType;
  approved: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (approved && !window.confirm("重新提交将使当前核实失效，需重新审核。确定重新提交吗？"))
      return;
    setBusy(true);
    setMsg("");
    const res = await resubmitVerification(new FormData(e.currentTarget));
    setBusy(false);
    if (res.ok) window.location.href = "/auth/verify-pending?ok=1";
    else setMsg(res.error ?? "提交失败");
  }

  return (
    <form onSubmit={onSubmit} style={{ marginTop: 16 }}>
      <input type="hidden" name="memberType" value={memberType} />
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
        <input name="idCardNo" required id="idCardNo" />
      </div>
      {memberType === "merchant" && (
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
      {memberType === "creator" && (
        <>
          <div className="field">
            <label htmlFor="school">
              学校 <span className="req">*</span>
            </label>
            <input name="school" required id="school" />
          </div>
          <div className="field">
            <label htmlFor="studentId">
              学号 <span className="req">*</span>
            </label>
            <input name="studentId" required id="studentId" />
          </div>
          <div className="field">
            <label htmlFor="studentCard">
              学生证图片 <span className="req">*</span>
            </label>
            <input name="studentCard" type="file" accept="image/*" required id="studentCard" />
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
        </>
      )}
      {approved && (
        <p className="form-err" style={{ display: "block" }}>
          重新提交将使当前核实失效，需重新审核。
        </p>
      )}
      {msg && (
        <p className="form-err" role="alert" style={{ display: "block" }}>
          {msg}
        </p>
      )}
      <button type="submit" className="submit" disabled={busy}>
        {busy ? "提交中…" : "重新提交资料"}
      </button>
    </form>
  );
}
