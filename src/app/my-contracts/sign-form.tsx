"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent, FormEvent } from "react";

export default function SignForm({
  id,
  version,
  content,
}: {
  id: string;
  version: string;
  content: string;
}) {
  const router = useRouter();
  const agreement = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const [read, setRead] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [ink, setInk] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function checkEnd() {
    const box = agreement.current;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight <= 3) setRead(true);
  }
  useEffect(() => {
    checkEnd();
  }, []);

  function draw(e: PointerEvent<HTMLCanvasElement>, start = false) {
    if (busy || !agreed || (start ? pointer.current !== null : pointer.current !== e.pointerId))
      return;
    const surface = e.currentTarget;
    const ctx = surface.getContext("2d");
    if (!ctx) return;
    const rect = surface.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * surface.width) / rect.width;
    const y = ((e.clientY - rect.top) * surface.height) / rect.height;
    if (start) {
      pointer.current = e.pointerId;
      surface.setPointerCapture(e.pointerId);
      ctx.strokeStyle = "#1b1b1b";
      ctx.lineWidth = 4;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
      setInk(true);
    }
  }

  function clear() {
    const surface = canvas.current;
    if (surface) surface.getContext("2d")?.clearRect(0, 0, surface.width, surface.height);
    setInk(false);
  }

  async function request(action: "send_sms" | "sign") {
    if (busy || !agreed || (action === "sign" && (!ink || !/^\d{6}$/.test(code)))) return;
    setBusy(true);
    setMessage("");
    try {
      const payload =
        action === "sign"
          ? { agreed, code, signature: canvas.current?.toDataURL("image/png").split(",")[1] }
          : {};
      const response = await fetch("/api/v1/contracts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, version, action, ...payload }),
      });
      const data = await response.json();
      if (!response.ok || data.code !== 0) throw new Error(data.message || "操作失败");
      if (action === "sign") {
        setMessage("签署成功");
        router.refresh();
      } else {
        setMessage(
          data.data.testMode
            ? "开发/测试已生成验证码，不发送真实短信。"
            : "已发送到实名手机号，请在 5 分钟内输入。",
        );
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void request("sign");
      }}
    >
      <p id="contract-scroll-tip" className="text-sm">
        {read ? "已读至末尾，可勾选确认。" : "请将协议滚动至末尾。"}
      </p>
      <div
        ref={agreement}
        tabIndex={0}
        aria-label="协议全文"
        aria-describedby="contract-scroll-tip"
        onScroll={checkEnd}
        className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-[#fbfaf7] p-4 text-sm leading-7"
      >
        {content}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={agreed}
          disabled={!read || busy}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        我已阅读并同意《校园达人入驻合作协议》
      </label>
      <fieldset disabled={!agreed || busy} className="space-y-3 disabled:opacity-60">
        <legend className="mb-2 text-sm font-semibold">手写签名</legend>
        <canvas
          ref={canvas}
          width={640}
          height={220}
          aria-label="手写签名区，请用手指、触控笔或鼠标签名"
          className="block h-auto w-full touch-none rounded-md border bg-white"
          onPointerDown={(e) => draw(e, true)}
          onPointerMove={(e) => draw(e)}
          onLostPointerCapture={() => {
            pointer.current = null;
          }}
        />
        <button type="button" className="rounded border px-3 py-2 text-sm" onClick={clear}>
          清除签名
        </button>
        <div className="field">
          <label htmlFor="contract-code">实名手机号验证码</label>
          <div className="flex flex-wrap gap-2">
            <input
              id="contract-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              style={{ width: 150 }}
            />
            <button
              type="button"
              className="rounded border px-3 py-2 text-sm"
              onClick={() => void request("send_sms")}
            >
              发送验证码
            </button>
          </div>
        </div>
      </fieldset>
      <button
        className="submit disabled:opacity-50"
        disabled={!agreed || !ink || !/^\d{6}$/.test(code) || busy}
        type="submit"
      >
        {busy ? "处理中…" : "确认签署"}
      </button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  );
}
