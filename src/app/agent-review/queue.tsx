"use client";

import { useEffect, useState } from "react";

const path = "/api/v1/agent/verifications";
type Row = {
  id: string;
  realName: string;
  businessName: string | null;
  school: string | null;
  files: { key: string; label: string }[];
};

export default function AgentQueue() {
  const [items, setItems] = useState<Row[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  async function load() {
    setBusy(true);
    setItems([]);
    try {
      const res = await fetch(path, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok || body.code !== 0) throw new Error(body.message);
      setItems(body.data.items);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "读取失败");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      {message && <p role="status">{message}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setMessage("");
          void load();
        }}
      >
        刷新申请
      </button>
      {!busy && !message && !items.length && <p>暂无待审申请</p>}
      {items.map((row) => (
        <article className="space-y-2 rounded-xl border p-4" key={row.id}>
          <h2>
            {row.realName} · {row.businessName || row.school}
          </h2>
          <p className="flex gap-3">
            {row.files.map((file) => (
              <a
                key={file.key}
                target="_blank"
                rel="noreferrer"
                href={`${path}?id=${encodeURIComponent(row.id)}&file=${encodeURIComponent(file.key)}`}
              >
                {file.label}
              </a>
            ))}
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setBusy(true);
              setMessage("");
              try {
                const res = await fetch(path, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    id: row.id,
                    decision: form.get("decision"),
                    note: form.get("note"),
                  }),
                });
                const body = await res.json();
                if (!res.ok || body.code !== 0) throw new Error(body.message);
                await load();
                setMessage("审核已保存");
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "审核失败");
                if (error instanceof Error && error.message.includes("无权限")) setItems([]);
              } finally {
                setBusy(false);
              }
            }}
          >
            <select name="decision" aria-label="审核结果">
              <option value="approved">通过</option>
              <option value="rejected">驳回</option>
              <option value="needs_info">补资料</option>
            </select>
            <input
              name="note"
              aria-label="审核备注"
              placeholder="驳回或补资料时必填"
              maxLength={500}
              className="rounded border px-2"
            />
            <button disabled={busy}>提交审核</button>
          </form>
        </article>
      ))}
    </>
  );
}
