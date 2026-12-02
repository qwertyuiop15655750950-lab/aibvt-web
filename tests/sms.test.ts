import { afterAll, describe, expect, test, vi } from "vitest";
import { db } from "../src/lib/db";
import { sendSmsCode, verifySmsCode } from "../src/lib/sms";
import { POST } from "../src/app/api/v1/auth/sms/send/route";
import { createHmac } from "node:crypto";

const TAG = `sms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
// 11 位手机号：13 + 9 位
const phone = (n: number) => `13${String(900000000 + n)}`;

describe("短信验证码防刷与校验", () => {
  const P1 = phone(1);
  const P2 = phone(2);
  const IP = `10.${Math.floor(Math.random() * 200 + 1)}.${Math.floor(Math.random() * 200 + 1)}.${Math.floor(Math.random() * 200 + 1)}`;
  const ipPhones: string[] = [];

  afterAll(async () => {
    await db.smsCode.deleteMany({
      where: { OR: [{ phone: { in: [P1, P2, phone(889), ...ipPhones] } }, { ip: IP }] },
    });
    await db.$disconnect();
  });

  test("测试态发送成功但不返回验证码", async () => {
    const r = await sendSmsCode(P1, null);
    expect(r.ok).toBe(true);
    expect(r).not.toHaveProperty("code");
    expect((await db.smsCode.findFirst({ where: { phone: P1 } }))?.code).toMatch(/^\d{6}$/);
    expect(r.testMode).toBe(true);
  });

  test("同一手机号 60 秒内重发被拒（429）", async () => {
    const r = await sendSmsCode(P1, null);
    expect(r.ok).toBe(false);
    expect(r.status).toBe(429);
  });

  test("并发核销真实数据库里的同一验证码，只成功一次", async () => {
    const s = await sendSmsCode(P2, null);
    expect(s.ok).toBe(true);
    const code = (await db.smsCode.findFirstOrThrow({ where: { phone: P2 } })).code;
    const results = await Promise.all([verifySmsCode(P2, code), verifySmsCode(P2, code)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await verifySmsCode(P2, code)).ok).toBe(false);
  });

  test("错误验证码被拒", async () => {
    expect((await verifySmsCode(P2, "000000")).ok).toBe(false);
  });

  test("生产环境缺配置直接失败且不写入验证码", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALIYUN_ACCESS_KEY_ID", "");
    try {
      await expect(sendSmsCode(phone(888), null)).rejects.toThrow("短信服务未配置");
      expect(await db.smsCode.count({ where: { phone: phone(888) } })).toBe(0);
      const res = await POST(
        new Request("http://localhost/api/v1/auth/sms/send", {
          method: "POST",
          body: JSON.stringify({ phone: phone(888) }),
        }),
      );
      expect(res.status).toBe(500);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("生产环境使用签名请求阿里云且不返回验证码", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALIYUN_ACCESS_KEY_ID", "test-id");
    vi.stubEnv("ALIYUN_ACCESS_KEY_SECRET", "test-secret");
    vi.stubEnv("ALIYUN_SMS_SIGN_NAME", "测试签名");
    vi.stubEnv("ALIYUN_SMS_TEMPLATE_CODE", "SMS_test");
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const params = new URLSearchParams(String(init.body));
      const sig = params.get("Signature");
      params.delete("Signature");
      const enc = (s: string) =>
        encodeURIComponent(s).replace(
          /[!'()*]/g,
          (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
        );
      const query = [...params.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => `${enc(k)}=${enc(v)}`)
        .join("&");
      expect(sig).toBe(
        createHmac("sha1", "test-secret&")
          .update(`POST&%2F&${enc(query)}`)
          .digest("base64"),
      );
      expect(params.get("Action")).toBe("SendSms");
      return Response.json({ Code: "OK" });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const result = await sendSmsCode(phone(889), null);
      expect(result).not.toHaveProperty("code");
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  test("同一 IP 1 小时内限 10 次", async () => {
    for (let i = 0; i < 10; i++) {
      const p = phone(100 + i);
      ipPhones.push(p);
      await sendSmsCode(p, IP);
    }
    const r = await sendSmsCode(phone(500), IP);
    expect(r.ok).toBe(false);
    expect(r.status).toBe(429);
  });
});
