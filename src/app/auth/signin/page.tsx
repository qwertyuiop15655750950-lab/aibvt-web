"use client";
import { getSession, signIn } from "next-auth/react";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function SignInPage() {
  const [mode, setMode] = useState<"email" | "sms">("email");
  const [error, setError] = useState("");
  const [sendMsg, setSendMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("password")) {
      url.searchParams.delete("password");
      url.searchParams.delete("email");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, []);

  // 登录后去向：优先回跳 callbackUrl；管理员直接进后台，普通用户回首页。
  async function afterLogin() {
    const session = await getSession();
    const role = (session?.user as { role?: string } | undefined)?.role;
    const callback = new URLSearchParams(window.location.search).get("callbackUrl");
    if (callback?.startsWith("/") && !callback.startsWith("//")) window.location.href = callback;
    else window.location.href = role === "admin" || role === "super_admin" ? "/admin" : "/";
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loggingIn) return;
    const fd = new FormData(e.currentTarget);
    setLoggingIn(true);
    setError("");
    try {
      const res = await signIn("credentials", {
        email: fd.get("email"),
        password: fd.get("password"),
        redirect: false,
      });
      if (!res || res.error || !res.ok)
        setError("登录失败，请核对账号密码；若仍失败，请检查服务连接");
      else await afterLogin();
    } catch {
      setError("登录服务连接失败，请稍后重试");
    } finally {
      setLoggingIn(false);
    }
  }

  async function sendCode() {
    setSendMsg("");
    if (!/^1\d{10}$/.test(phone)) {
      setSendMsg("请输入 11 位手机号");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/v1/auth/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose: "login" }),
      });
      const body = await r.json().catch(() => null);
      setSendMsg(r.ok ? "验证码已发送" : (body?.message ?? "发送失败"));
    } catch {
      setSendMsg("发送失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  async function onSmsSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const res = await signIn("sms", { phone, code, redirect: false });
    if (res?.error) setError("验证码不正确或已过期");
    else await afterLogin();
  }

  return (
    <div className="wrap">
      <div className="form-card" style={{ maxWidth: 420, margin: "40px auto 0" }}>
        <h1>登录</h1>
        <p className="fc-sub">
          管理员用同一入口登录，成功后直接进后台；普通用户登录后可提交达人申请、查看进度。手机号与小程序通用同一账号。
        </p>
        <div style={{ display: "flex", gap: 8, margin: "12px 0 18px" }}>
          <button
            type="button"
            onClick={() => {
              setMode("email");
              setError("");
            }}
            className="btn"
            style={{
              flex: 1,
              background: mode === "email" ? "var(--red)" : "#fff",
              color: mode === "email" ? "#fff" : "var(--ink)",
              border: "1px solid var(--line)",
            }}
          >
            邮箱密码
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("sms");
              setError("");
            }}
            className="btn"
            style={{
              flex: 1,
              background: mode === "sms" ? "var(--red)" : "#fff",
              color: mode === "sms" ? "#fff" : "var(--ink)",
              border: "1px solid var(--line)",
            }}
          >
            手机验证码
          </button>
        </div>
        {mode === "email" ? (
          <form method="post" onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="email">
                邮箱 <span className="req">*</span>
              </label>
              <input name="email" type="email" required id="email" />
            </div>
            <div className="field">
              <label htmlFor="password">
                密码 <span className="req">*</span>
              </label>
              <input name="password" type="password" required id="password" />
            </div>
            {error && (
              <p className="form-err" role="alert" style={{ display: "block" }}>
                {error}
              </p>
            )}
            <button type="submit" className="submit" disabled={loggingIn}>
              {loggingIn ? "登录中…" : "登录"}
            </button>
          </form>
        ) : (
          <form method="post" onSubmit={onSmsSubmit}>
            <div className="field">
              <label htmlFor="phone">
                手机号 <span className="req">*</span>
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.trim())}
                placeholder="11 位手机号"
              />
            </div>
            <div className="field">
              <label htmlFor="code">
                验证码 <span className="req">*</span>
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="code"
                  name="code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim())}
                  placeholder="6 位验证码"
                />
                <button
                  type="button"
                  className="btn"
                  onClick={sendCode}
                  disabled={busy}
                  style={{
                    whiteSpace: "nowrap",
                    border: "1px solid var(--line)",
                    background: "#fff",
                  }}
                >
                  获取验证码
                </button>
              </div>
              {sendMsg && (
                <span className="fc-sub" style={{ fontSize: 12 }}>
                  {sendMsg}
                </span>
              )}
            </div>
            {error && (
              <p className="form-err" role="alert" style={{ display: "block" }}>
                {error}
              </p>
            )}
            <button type="submit" className="submit">
              登录
            </button>
          </form>
        )}
        <p style={{ marginTop: 16, fontSize: 14, color: "var(--gray)" }}>
          还没有账号？
          <Link href="/auth/signup" style={{ color: "var(--red)", fontWeight: 600 }}>
            去注册
          </Link>
        </p>
      </div>
    </div>
  );
}
